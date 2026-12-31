/**
 * @typedef {{version: 1|2, data: MyTabData, exportedAt?: string, localIcons?: Record<string,string>}} BackupFile
 * 第 1 版保留本地图片键，第 2 版同时保存对应图片的 data URL。
 */
const Backup = {
    async snapshot() {
        return Storage.withLock(async () => {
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
    },

    async exportData() {
        try {
            const backup = await Backup.snapshot();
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
            BackupReminder.save({ last: Date.now(), snooze: 0 });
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

    // 文件及远端快照使用相同的校验、图片解码和旧版兼容流程。
    async prepare(backup) {
        if (!Backup.isValidBackup(backup)) throw new Error('Invalid backup');
        const images = new Map();
        const missing = new Set();
        if (backup.version === 2) {
            for (const [key, url] of Object.entries(backup.localIcons)) {
                const image = new Image();
                image.src = url;
                await image.decode();
                const [header, encoded] = url.split(',');
                const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
                images.set(key, new Blob([bytes], { type: header.slice(5, -7) }));
            }
        } else {
            for (const key of Storage.localIconKeys(backup.data)) {
                if (!(await ImageDB.getImage(key))) missing.add(key);
            }
            for (const shortcut of backup.data.shortcuts) {
                if (missing.has(shortcut.icon)) shortcut.icon = 'auto';
            }
        }
        return { backup, images, missing };
    },

    // 预览之后再次在锁内核对本地版本，避免无意覆盖其他标签页的改动。
    async restore(prepared, mode, expected) {
        const { backup, images } = prepared;
        const staged = new Map();
        try {
            await Storage.withLock(async () => {
                let current = null;
                try {
                    current = await Storage.getAll();
                } catch (error) {
                    // 仅当原数据结构损坏时允许覆盖恢复。读取故障不能当作空数据。
                    if (error.message !== 'Invalid MyTab data' && !(error instanceof SyntaxError))
                        throw error;
                }
                if (expected !== undefined && !sameData(current, expected)) throw new Error('Data changed');
                const { data, newShortcuts } =
                    mode === 'merge'
                        ? DataMerge.combine(current, backup.data)
                        : { data: structuredClone(backup.data), newShortcuts: null };
                // 仅为真正新增的快捷方式分配图片键，不能改写本地同名键或暂存被跳过的图片。
                for (const shortcut of newShortcuts || data.shortcuts) {
                    const key = shortcut.icon;
                    if (!images.has(key)) continue;
                    if (!staged.has(key)) {
                        const id = 'local-' + Storage.generateId();
                        await ImageDB.saveImage(id, images.get(key));
                        staged.set(key, id);
                    }
                    shortcut.icon = staged.get(key);
                }
                if (!Storage.isValidData(data)) throw new Error('Invalid merged data');
                await Storage.write({
                    settings: { ...Storage.defaults.settings, ...data.settings },
                    categories: data.categories,
                    shortcuts: data.shortcuts,
                    widgets: data.widgets,
                    currentCategory: data.currentCategory,
                });
                // 数据已提交。后续旧图片的回收故障不能回滚正在使用的新图片。
                staged.clear();
                if (current)
                    await ImageDB.releaseUnused(Storage.localIconKeys(current), data).catch(error =>
                        console.warn('回收旧图片失败', error)
                    );
            });
        } catch (error) {
            await Promise.allSettled([...staged.values()].map(id => ImageDB.deleteImage(id)));
            throw error;
        }
    },

    async importData(file, { preview = false } = {}) {
        let prepared;
        try {
            prepared = await Backup.prepare(JSON.parse(await file.text()));
        } catch {
            alert(I18N.t('importInvalid'));
            return;
        }
        const { backup, missing } = prepared;
        const warning = missing.size ? '\n' + I18N.t('legacyIconsMissing') : '';
        let mode = 'replace',
            expected;
        if (preview) {
            expected = await Storage.getAll().catch(() => null);
            const actions = [['replace', I18N.t('replaceData')]];
            let detail = I18N.t('importConfirm');
            if (expected) {
                const { added } = DataMerge.combine(expected, backup.data);
                detail = I18N.t('mergeHint') + '\n' + I18N.format('mergeCounts', added);
                actions.push(['merge', I18N.t('mergeData'), true]);
            }
            const date = new Date(backup.exportedAt);
            mode = await DataPreview.show({
                title: I18N.t('previewBackup'),
                source:
                    file.name +
                    (Number.isFinite(date.getTime()) ? ' · ' + date.toLocaleString(I18N.locale()) : ''),
                counts: DataPreview.summary(backup),
                detail: detail + warning,
                actions,
                canExport: !!expected,
            });
            if (!mode) return;
        }
        if (mode === 'replace' && !confirm(I18N.t('importConfirm') + warning)) return;
        try {
            await Backup.restore(prepared, mode, expected);
        } catch (error) {
            alert(I18N.t(error.message === 'Data changed' ? 'dataChanged' : 'saveDataFailed'));
            return;
        }
        location.reload();
    },
};
