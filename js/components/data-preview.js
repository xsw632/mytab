/** 数据写入前的共用预览。外部文件名、地址和统计值只作为文本。 */
const DataPreview = {
    summary(backup) {
        const { categories, shortcuts, widgets } = backup.data;
        return [
            [I18N.t('countCategories'), categories.length],
            [I18N.t('countShortcuts'), shortcuts.length],
            [I18N.t('countWidgets'), widgets.length],
            [I18N.t('countImages'), Object.keys(backup.localIcons || {}).length],
        ];
    },

    show({ title, source, counts, detail, actions, canExport = true }) {
        const modal = document.getElementById('dataPreview');
        if (modal.open) return Promise.resolve(null);
        const close = modal.querySelector('.btn-close');
        document.getElementById('previewHeading').textContent = title;
        document.getElementById('previewSource').textContent = source;
        document.getElementById('previewDetail').textContent = detail;
        const list = document.getElementById('previewCounts');
        list.replaceChildren(
            ...counts.map(([label, value]) => {
                const group = document.createElement('div');
                const key = document.createElement('dt');
                const amount = document.createElement('dd');
                key.textContent = label;
                amount.textContent = value;
                group.append(key, amount);
                return group;
            })
        );
        const save = document.getElementById('exportCurrent');
        save.hidden = !canExport;
        save.onclick = async () => {
            save.disabled = true;
            try {
                await Backup.exportData();
            } finally {
                save.disabled = false;
            }
        };
        return new Promise(resolve => {
            const finish = choice => {
                Modal.close(modal);
                resolve(choice);
            };
            close.onclick = () => finish(null);
            const buttons = [['cancel', I18N.t('cancel')], ...actions].map(([id, label, primary]) => {
                const button = document.createElement('button');
                button.className = primary ? 'btn-primary' : 'btn-secondary';
                button.dataset.action = id;
                button.textContent = label;
                button.onclick = () => finish(id === 'cancel' ? null : id);
                return button;
            });
            document.getElementById('previewActions').replaceChildren(...buttons);
            Modal.open(modal, buttons[0]);
        });
    },
};
