/** 只提交单个待办的改动。管理面板在卡片刷新时保持打开，编辑草稿独立于存储快照。 */
const TodoManager = {
    bind(container) {
        const modal = document.getElementById('todoManager');
        this.modal = modal;
        this.hide = document.getElementById('hideCompleted');
        this.archive = document.getElementById('archiveDone');
        const close = modal.querySelector('.btn-close');
        container.addEventListener('click', e => {
            const button = e.target.closest('.manage-todos');
            if (!button) return;
            this.id = button.closest('.widget-card').dataset.id;
            this.editing = null;
            this.refresh();
            document.getElementById('todoArchive').open = false;
            modal.append(document.getElementById('undoStack'));
            Modal.open(modal, this.hide);
        });
        close.addEventListener('click', () => {
            document.body.append(document.getElementById('undoStack'));
            this.id = null;
            this.editing = null;
            Modal.close(modal);
        });
        this.hide.addEventListener('change', async () => {
            const hidden = this.hide.checked;
            if (
                !(await this.change(this.id, data => {
                    data.hideCompleted = hidden;
                }))
            )
                this.refresh();
        });
        this.archive.addEventListener('click', () => {
            const completed = new Set(
                this.current()
                    .data.items.filter(item => item.done)
                    .map(item => item.id)
            );
            this.change(this.id, data => {
                for (const item of data.items) if (item.done && completed.has(item.id)) item.archived = true;
            });
        });
    },

    current() {
        return Shortcuts.widgets.find(widget => widget.id === this.id && widget.type === 'todo');
    },

    change(widgetId, update) {
        return App.commit(
            ['widgets'],
            data => {
                const todo = data.widgets.find(widget => widget.id === widgetId && widget.type === 'todo');
                if (!todo) return false;
                return update(todo.data);
            },
            { widgetId }
        );
    },

    refresh() {
        if (!this.id || this.editing) return;
        const widget = this.current();
        if (!widget) return this.modal.querySelector('.btn-close').click();
        document.getElementById('todoHeading').textContent = widget.title || I18N.t('widgetDefaultTodo');
        const active = widget.data.items.filter(i => !i.archived);
        const archived = widget.data.items.filter(i => i.archived);
        this.hide.checked = !!widget.data.hideCompleted;
        this.hide.disabled = false;
        this.archive.disabled = !active.some(i => i.done);
        document.getElementById('archiveCount').textContent = '(' + archived.length + ')';
        for (const [id, list] of [
            ['activeTodos', active],
            ['archivedTodos', archived],
        ]) {
            const section = document.getElementById(id);
            section.replaceChildren(...list.map(item => this.row(item)));
            if (!list.length) section.textContent = I18N.t('todoNone');
        }
    },

    row(item) {
        const row = document.createElement('div');
        row.className = 'task-row';
        const text = document.createElement('span');
        text.textContent = item.text;
        if (item.done) text.className = 'completed';
        const scope = document.createElement('small');
        scope.textContent = item.scope === 'week' ? I18N.t('todoWeek') : I18N.t('todoToday');
        row.append(scope, text);
        const action = (label, handler) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', handler);
            row.append(button);
            return button;
        };
        const widgetId = this.id;
        if (item.archived)
            action(I18N.t('restoreTodo'), () =>
                this.change(widgetId, data => {
                    const current = data.items.find(i => i.id === item.id);
                    if (!current?.archived) return false;
                    delete current.archived;
                    current.done = false;
                })
            );
        else
            action(I18N.t('contextEdit'), () => {
                const input = document.createElement('input');
                input.maxLength = 200;
                input.value = item.text;
                input.setAttribute('aria-label', I18N.t('contextEdit'));
                this.editing = input;
                for (const button of this.modal.querySelectorAll(
                    '.task-row button,#hideCompleted,#archiveDone'
                ))
                    button.disabled = true;
                row.replaceChildren(input);
                const finish = () => {
                    if (this.editing !== input) return;
                    this.editing = null;
                    this.refresh();
                };
                const save = action(I18N.t('save'), async () => {
                    if (!input.value.trim()) return input.focus();
                    save.disabled = true;
                    if (await this.edit(widgetId, item, input.value.trim())) finish();
                    else save.disabled = false;
                });
                action(I18N.t('cancel'), finish);
                input.addEventListener('keydown', e => {
                    if (e.isComposing) return;
                    if (e.key === 'Enter') save.click();
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        finish();
                    }
                });
                input.select();
            });
        action(I18N.t('contextDelete'), async () => {
            let index, removed;
            const saved = await this.change(widgetId, data => {
                index = data.items.findIndex(i => i.id === item.id);
                if (index < 0) return false;
                [removed] = data.items.splice(index, 1);
            });
            if (saved)
                Undo.offer(removed.text, () =>
                    this.change(widgetId, data => {
                        if (data.items.some(i => i.id === removed.id)) return false;
                        data.items.splice(index, 0, removed);
                    })
                );
        }).className = 'task-delete';
        return row;
    },

    async edit(widgetId, item, text) {
        let expected = item.text;
        while (true) {
            let conflict;
            const saved = await this.change(widgetId, data => {
                const current = data.items.find(i => i.id === item.id);
                if (!current || current.archived) throw new Error('Todo unavailable');
                if (current.text !== expected && current.text !== text) {
                    conflict = current.text;
                    return false;
                }
                current.text = text;
            });
            if (!conflict || !confirm(I18N.t('editConflict') + '\n\n' + conflict)) return saved;
            expected = conflict;
        }
    },
};
