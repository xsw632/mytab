/**
 * @typedef {{version: 1|2, data: MyTabData, exportedAt?: string, localIcons?: Record<string,string>}} BackupFile
 * 第 1 版保留本地图片键，第 2 版同时保存对应图片的 data URL。
 */
const Backup = {
    async exportData() {
        try {
            const backup = await Storage.withLock(async () => {
                const data = await Storage.getAll();
                const localIcons = {};
                await Promise.all(
                    [...Storage.localIconKeys(data)].map(async key => {
                        try {
                            const blob = await ImageDB.getImage(key);
                            if (!blob) return;
                            localIcons[key] = await new Promise((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(reader.result);
                                reader.onerror = () => reject(reader.error);
                                reader.readAsDataURL(blob);
                            });
                        } catch (error) {
                            console.warn('Local icon unavailable for backup', error);
                        }
                    })
                );
                return { version: 2, exportedAt: new Date().toISOString(), data, localIcons };
            });
            // 仅调整备份快照，保留原始引用以便图片库恢复后继续使用。
            const missing = backup.data.shortcuts.filter(
                s => Items.iconType(s.icon) === 'upload' && !Object.hasOwn(backup.localIcons, s.icon)
            );
            if (missing.length) {
                const names = missing.map(s => s.name).join('\n');
                if (!confirm(I18N.t('exportMissingIcons') + '\n\n' + names)) return;
                for (const shortcut of missing) shortcut.icon = 'auto';
            }
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const now = new Date();
            const pad = n => String(n).padStart(2, '0');
            a.href = url;
            a.download = `mytab-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            console.error('Backup failed', error);
            alert(I18N.t('exportDataFailed'));
        }
    },

    /** @param {BackupFile} backup */
    isValidBackup(backup) {
        if (![1, 2].includes(backup?.version) || !Storage.isValidData(backup.data)) return false;
        const { data, localIcons } = backup;
        if (
            !data.shortcuts.every(s => {
                try {
                    return ['https:', 'http:', 'file:'].includes(new URL(s.url).protocol);
                } catch {
                    return false;
                }
            })
        )
            return false;
        if (backup.version === 1) return true;
        if (!localIcons || typeof localIcons !== 'object' || Array.isArray(localIcons)) return false;
        const keys = Storage.localIconKeys(data);
        return (
            keys.size === Object.keys(localIcons).length &&
            [...keys].every(
                key =>
                    typeof localIcons[key] === 'string' &&
                    /^data:image\/[\w.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/i.test(localIcons[key])
            )
        );
    },

    async importData(file) {
        let backup;
        const images = new Map();
        try {
            backup = JSON.parse(await file.text());
            if (!Backup.isValidBackup(backup)) throw new Error('Invalid backup');
            if (backup.version === 2) {
                for (const [key, url] of Object.entries(backup.localIcons)) {
                    const image = new Image();
                    image.src = url;
                    await image.decode();
                    const [header, encoded] = url.split(',');
                    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
                    images.set(key, new Blob([bytes], { type: header.slice(5, -7) }));
                }
            }
        } catch {
            alert(I18N.t('importInvalid'));
            return;
        }
        let message = I18N.t('importConfirm');
        // 旧版备份只有图片键。同一台设备上沿用原图，跨设备缺失时改用自动图标。
        if (backup.version === 1) {
            try {
                const missing = new Set();
                for (const key of Storage.localIconKeys(backup.data)) {
                    if (!(await ImageDB.getImage(key))) missing.add(key);
                }
                if (missing.size) {
                    for (const shortcut of backup.data.shortcuts) {
                        if (missing.has(shortcut.icon)) shortcut.icon = 'auto';
                    }
                    message += '\n' + I18N.t('legacyIconsMissing');
                }
            } catch (error) {
                console.error('Local icon check failed', error);
                alert(I18N.t('saveDataFailed'));
                return;
            }
        }
        if (!confirm(message)) return;

        const staged = new Map();
        try {
            await Storage.withLock(async () => {
                // 损坏的存储也必须能从备份恢复，此时不猜测哪些旧图可删除。
                let previousKeys;
                try {
                    previousKeys = Storage.localIconKeys(await Storage.getAll());
                } catch (error) {
                    console.warn('Skipping cleanup of unreadable data', error);
                }
                // 使用新键暂存，导入失败时旧记录引用的图片不会被改动。
                for (const [key, blob] of images) {
                    const id = 'local-' + Storage.generateId();
                    await ImageDB.saveImage(id, blob);
                    staged.set(key, id);
                }
                const data = backup.data;
                for (const shortcut of data.shortcuts) {
                    if (staged.has(shortcut.icon)) shortcut.icon = staged.get(shortcut.icon);
                }
                await Storage.write({
                    settings: { ...Storage.defaults.settings, ...data.settings },
                    categories: data.categories,
                    shortcuts: data.shortcuts,
                    widgets: data.widgets,
                    currentCategory: data.currentCategory,
                });
                if (previousKeys?.size) await ImageDB.releaseUnused(previousKeys, data);
            });
        } catch (error) {
            await Promise.allSettled([...staged.values()].map(id => ImageDB.deleteImage(id)));
            console.error('Import failed', error);
            alert(I18N.t('saveDataFailed'));
            return;
        }
        location.reload();
    },
};
