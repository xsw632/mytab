/** 手动同步。地址和账号仅存在当前标签页，口令在开始预览或离开设置时清空。 */
const SyncPanel = {
    bind(settings) {
        const password = document.getElementById('syncPassword');
        const button = document.getElementById('previewSync');
        const fields = [document.getElementById('syncUrl'), document.getElementById('syncUser'), password];
        const status = document.getElementById('syncStatus');
        document.getElementById('syncSettings').addEventListener('toggle', e => {
            if (!e.target.open) password.value = '';
        });
        settings.addEventListener('close', () => {
            this.session = null;
            password.value = '';
            status.textContent = '';
        });
        button.addEventListener('click', async () => {
            const session = {};
            this.session = session;
            const [address, user, secret] = fields.map(field => field.value);
            password.value = '';
            for (const input of [...fields, button]) input.disabled = true;
            status.dataset.error = 'false';
            status.textContent = I18N.t('syncReading');
            try {
                const client = WebDav.connect(address.trim(), user.trim(), secret);
                const remote = await client.read();
                const local = await Backup.snapshot();
                if (this.session !== session || !settings.open) return;
                const { choice, combined } = await this.preview(client, remote, local);
                if (!choice || this.session !== session || !settings.open) {
                    status.textContent = '';
                    return;
                }
                const message =
                    choice === 'download'
                        ? I18N.t('importConfirm')
                        : choice === 'upload'
                          ? I18N.t('syncConfirmUpload')
                          : I18N.t('syncConfirmBoth');
                if (!confirm(message + '\n\n' + client.address)) {
                    status.textContent = '';
                    return;
                }
                status.textContent = I18N.t('syncSending');
                await WebDav.commit(client, remote, local, choice, combined);
                if (choice === 'upload') status.textContent = I18N.t('syncUploaded');
                else location.reload();
            } catch (error) {
                if (this.session !== session) return;
                const known = [
                    'syncBadUrl',
                    'syncAuthFailed',
                    'syncConflict',
                    'syncInvalid',
                    'syncIncomplete',
                    'syncReadOnly',
                    'syncPartial',
                ];
                const key =
                    error.message === 'Data changed'
                        ? 'dataChanged'
                        : known.includes(error.message)
                          ? error.message
                          : 'syncNetworkError';
                status.dataset.error = 'true';
                status.textContent = I18N.t(key);
            } finally {
                this.session = null;
                for (const input of [...fields, button]) input.disabled = false;
            }
        });
    },

    async preview(client, remote, local) {
        const detail = [];
        const actions = [];
        const valid = Backup.isValidBackup(local);
        let combined;
        if (!valid) detail.push(I18N.t('syncIncomplete'));
        if (remote.missing) detail.push(I18N.t('syncCreate'));
        else {
            detail.push(I18N.t('syncRemote'));
            if (remote.prepared.missing.size) detail.push(I18N.t('legacyIconsMissing'));
            actions.push(['download', I18N.t('replaceData')]);
            if (!remote.etag) detail.push(I18N.t('syncReadOnly'));
        }
        if (valid && (remote.missing || remote.etag)) {
            actions.push(['upload', I18N.t('syncUpload'), !!remote.missing]);
            if (!remote.missing && remote.prepared.backup.version === 2) {
                combined = WebDav.combine(local, remote.prepared);
                detail.push(I18N.t('syncMergeHint'), I18N.format('mergeCounts', combined.added));
                actions.push(['both', I18N.t('syncBoth'), true]);
            }
        }
        const choice = await DataPreview.show({
            title: I18N.t('syncTitle'),
            source: client.address,
            counts: DataPreview.summary(remote.missing ? local : remote.prepared.backup),
            detail: detail.join('\n'),
            actions,
        });
        return { choice, combined };
    },
};
