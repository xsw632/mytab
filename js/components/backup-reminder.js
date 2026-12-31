/** 本机的导出提醒独立于用户备份。记录发起下载的时间，无法得知下载最终是否被取消。 */
const BackupReminder = {
    key: 'mytab_reminder',
    day: 86400000,

    read() {
        try {
            return JSON.parse(localStorage.getItem(this.key)) || {};
        } catch {
            return {};
        }
    },
    save(patch) {
        try {
            localStorage.setItem(this.key, JSON.stringify({ ...this.read(), ...patch }));
        } catch {
            if (patch.days !== undefined) alert(I18N.t('saveDataFailed'));
        }
        this.refresh();
    },
    refresh() {
        const { days = 0, last = 0, snooze = 0 } = this.read();
        const now = Date.now();
        const notice = document.getElementById('backupNotice');
        notice.hidden = !(days && now >= snooze && (!last || now - last >= days * this.day));
        document.getElementById('reminderDays').value = String(days);
        document.getElementById('lastBackup').textContent = last
            ? I18N.format('lastBackup', { date: new Date(last).toLocaleString(I18N.locale()) })
            : I18N.t('backupLocalHint');
    },
    bind() {
        const select = document.getElementById('reminderDays');
        select.addEventListener('change', () => this.save({ days: Number(select.value), snooze: 0 }));
        document.getElementById('backupNow').addEventListener('click', () => Backup.exportData());
        document
            .getElementById('snoozeBackup')
            .addEventListener('click', () => this.save({ snooze: Date.now() + this.day }));
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) this.refresh();
        });
        window.addEventListener('storage', event => {
            if (event.key === this.key) this.refresh();
        });
        this.refresh();
    },
};
