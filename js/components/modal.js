/** 共用原生对话框的焦点恢复、Tab 循环和取消行为。 */
const Modal = {
    open(modal, initialFocus) {
        // 原生对话框使背景不可交互。保存入口 ID，网格重建后仍能找到同一按钮。
        modal.dataset.opener = document.activeElement.id;
        modal.classList.add('show');
        modal.showModal();
        initialFocus.focus();
    },

    close(modal) {
        modal.classList.remove('show');
        modal.close();
        if (modal.dataset.opener) document.getElementById(modal.dataset.opener)?.focus();
    },

    bindEvents() {
        // 通过关闭按钮统一清理弹窗状态，包括仍在加载的图标候选。
        document.querySelectorAll('dialog.modal-overlay').forEach(modal => {
            modal.addEventListener('cancel', e => {
                e.preventDefault();
                modal.querySelector('.btn-close').click();
            });
            modal.addEventListener('keydown', e => {
                if (e.key !== 'Tab') return;
                const focusable = [
                    ...modal.querySelectorAll('button, input, textarea, select, [tabindex]'),
                ].filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
                const first = focusable[0];
                const last = focusable.at(-1);
                if (e.target === (e.shiftKey ? first : last)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus();
                }
            });
        });
    },
};
