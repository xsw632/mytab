/** 待办列表及卡片内的添加、勾选交互。 */
const TodoWidget = {
    render(widget, title) {
        const items = widget.data.items.filter(item => !item.archived);
        const today = items.filter(i => i.scope !== 'week');
        const week = items.filter(i => i.scope === 'week');
        const countLine = `${I18N.t('todoToday')} ${today.filter(i => i.done).length}/${today.length} · ${I18N.t('todoWeek')} ${week.filter(i => i.done).length}/${week.length}`;

        const renderTodoItem = item => {
            if (item.done && widget.data.hideCompleted) return '';
            const checked = item.done ? 'checked' : '';
            return `<label class="todo-item"><input type="checkbox" class="widget-todo-toggle" data-widget="${Dom.escapeHtml(widget.id)}" data-item="${Dom.escapeHtml(item.id)}" ${checked}><span>${Dom.escapeHtml(item.text || '')}</span></label>`;
        };

        return {
            title,
            badgeHtml: `<button class="widget-action manage-todos" id="tasks-${Dom.escapeHtml(widget.id)}">${Dom.escapeHtml(I18N.t('manageTodos'))}</button>`,
            bodyHtml: `
                <div class="todo-count">${Dom.escapeHtml(countLine)}</div>
                <div class="todo-list">
                  <div class="todo-group" data-scope="today">
                    <div class="todo-title">${Dom.escapeHtml(I18N.t('todoToday'))}</div>
                    ${today.map(renderTodoItem).join('') || `<div class="todo-empty">${Dom.escapeHtml(I18N.t('todoNone'))}</div>`}
                  </div>
                  <div class="todo-group" data-scope="week">
                    <div class="todo-title">${Dom.escapeHtml(I18N.t('todoWeek'))}</div>
                    ${week.map(renderTodoItem).join('') || `<div class="todo-empty">${Dom.escapeHtml(I18N.t('todoNone'))}</div>`}
                  </div>
                </div>
                <div class="todo-actions">
                  <button class="widget-action widget-todo-add" data-id="${Dom.escapeHtml(widget.id)}" data-scope="today" title="${Dom.escapeHtml(I18N.t('todoAddTodayTitle'))}">${Dom.escapeHtml(I18N.t('todoAddTodayButton'))}</button>
                  <button class="widget-action widget-todo-add" data-id="${Dom.escapeHtml(widget.id)}" data-scope="week" title="${Dom.escapeHtml(I18N.t('todoAddWeekTitle'))}">${Dom.escapeHtml(I18N.t('todoAddWeekButton'))}</button>
                </div>
            `,
        };
    },

    /**
     * 在待办组内显示内联输入框：回车提交，Esc/失焦取消，空输入不添加
     */
    showTodoInlineInput(button, widget, scope) {
        const card = button.closest('.widget-card');
        const group = card?.querySelector(`.todo-group[data-scope="${scope}"]`);
        if (!group) return;

        // 该组已有输入框则直接聚焦
        const existing = group.querySelector('.todo-inline-input');
        if (existing) {
            existing.focus();
            return;
        }

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'todo-inline-input';
        input.maxLength = 200;
        input.placeholder = scope === 'week' ? I18N.t('todoAddWeekTitle') : I18N.t('todoAddTodayTitle');
        group.appendChild(input);
        input.focus();

        let finished = false;
        const finish = async commit => {
            if (finished) return;
            finished = true;
            const text = input.value.trim();
            if (!commit || !text) {
                input.remove();
                return;
            }

            const saved = await App.commit(
                ['widgets'],
                data => {
                    const todo = data.widgets.find(w => w.id === widget.id && w.type === 'todo');
                    if (!todo) throw new Error('Todo unavailable');
                    todo.data.items.push({ id: Storage.generateId(), text, done: false, scope });
                },
                { widgetId: widget.id }
            );
            if (!saved) {
                finished = false;
                input.focus();
            } else {
                const next = document.querySelector(
                    `.widget-card[data-id="${CSS.escape(widget.id)}"] .todo-list`
                );
                if (next) next.scrollTop = next.scrollHeight;
            }
        };

        input.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.isComposing) return;
            if (e.key === 'Enter') {
                finish(true);
            } else if (e.key === 'Escape') {
                finish(false);
            }
        });
        input.addEventListener('blur', () => finish(false));
        // 阻止点击输入框冒泡成卡片点击（会打开小组件编辑弹窗）
        input.addEventListener('click', e => e.stopPropagation());
    },

    bind(container) {
        TodoManager.bind(container);
        container?.addEventListener('change', e => {
            const checkbox = e.target.closest('.widget-todo-toggle');
            if (!checkbox) return;

            const widgetId = checkbox.dataset.widget;
            const itemId = checkbox.dataset.item;
            const checked = checkbox.checked;
            App.commit(
                ['widgets'],
                data => {
                    const widget = data.widgets.find(w => w.id === widgetId && w.type === 'todo');
                    const item = widget?.data.items.find(i => i.id === itemId);
                    if (!item || item.archived) throw new Error('Todo unavailable');
                    item.done = checked;
                },
                { widgetId }
            ).then(saved => {
                if (!saved) checkbox.checked = !checked;
            });
        });
    },
};
