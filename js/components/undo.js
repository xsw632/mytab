/** 仅在删除页临时保留撤销操作，重放时基于最新数据逐项恢复。 */
const Undo = {
    offer(name, restore) {
        const stack = document.getElementById('undoStack');
        const notice = document.createElement('div');
        const message = document.createElement('span');
        message.textContent = I18N.format('deletedItem', { name });
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = I18N.t('undo');
        notice.append(message, button);
        stack.append(notice);
        const expire = () => notice.remove();
        const timer = setTimeout(expire, 15000);
        button.addEventListener('click', async () => {
            clearTimeout(timer);
            button.disabled = true;
            if (await restore()) return expire();
            message.textContent = I18N.t('undoFailed');
            button.disabled = false;
            setTimeout(expire, 5000);
        });
    },

    async deleteItem(key, id, name) {
        let removed, index, blob;
        const saved = await App.commit([key], async data => {
            index = data[key].findIndex(item => item.id === id);
            if (index === -1) return false;
            [removed] = data[key].splice(index, 1);
            if (key === 'shortcuts' && Items.iconType(removed.icon) === 'upload') {
                // 保留内存中的 Blob，数据库仍按引用计数立即回收。
                blob = await ImageDB.getImage(removed.icon).catch(() => null);
            }
        });
        if (!saved) return;
        this.offer(name, async () => {
            let staged;
            const ok = await App.commit([key], async data => {
                if (
                    data[key].some(item => item.id === id) ||
                    !data.categories.some(c => c.id === removed.categoryId)
                )
                    return false;
                if (blob && !(await ImageDB.getImage(removed.icon))) {
                    await ImageDB.saveImage(removed.icon, blob);
                    staged = removed.icon;
                }
                data[key].splice(index, 0, removed);
            });
            if (!ok && staged) {
                await Storage.withLock(async () =>
                    ImageDB.releaseUnused(new Set([staged]), await Storage.getAll())
                ).catch(error => console.warn('清理撤销暂存图标失败', error));
            }
            return ok;
        });
    },
};
