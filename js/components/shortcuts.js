/** 网格协调入口。各模块分别负责表单、拖放、图标和小组件的渲染。 */
const Shortcuts = {
    shortcuts: [],
    widgets: [],

    get isSaving() {
        return ItemEditor.isSaving;
    },
    getIconCacheKey: IconService.getIconCacheKey.bind(IconService),
    getIconFallbackUrls: IconService.getIconFallbackUrls.bind(IconService),
    updateIconCandidates: IconPicker.updateIconCandidates.bind(IconPicker),
    fetchAndApplyIcon: IconView.fetchAndApplyIcon.bind(IconView),
    fetchWeatherByCity: WeatherService.fetchWeatherByCity,

    /**
     * 初始化快捷方式模块
     */
    async init(data) {
        data = data || (await Storage.getAll());
        this.shortcuts = data.shortcuts;
        this.widgets = data.widgets || [];
        this.bindEvents();
        this.render();
    },

    getCurrentWidgets() {
        return this.widgets.filter(w => w.categoryId === Categories.currentCategory);
    },

    // 先同步渲染可用的卡片，再补缓存和网络图标。任何一次图片读取都不能阻塞下一次切换。
    render() {
        const container = document.getElementById('shortcutsGrid');
        if (!container) return;

        const widgets = this.getCurrentWidgets();
        const items = Items.inCategory(this, Categories.currentCategory);

        const itemsHtml = items
            .map(({ kind, item }) => {
                if (kind === 'shortcut') {
                    const shortcut = item;
                    const iconHtml = IconView.getIconHtml(shortcut);
                    return `
        <a class="shortcut-card" href="${Dom.escapeHtml(shortcut.url)}"
           data-kind="shortcut"
           data-id="${Dom.escapeHtml(shortcut.id)}" title="${Dom.escapeHtml(shortcut.name)}"
           draggable="true">
          <div class="shortcut-icon" id="icon-${Dom.escapeHtml(shortcut.id)}">
            ${iconHtml}
          </div>
          <span class="shortcut-name">${Dom.escapeHtml(shortcut.name)}</span>
        </a>
      `;
                }

                const widget = item;
                return WidgetCards.getWidgetCardHtml(widget);
            })
            .join('');

        const addLabel = window.I18N ? I18N.t('addShortcut') : '添加快捷';
        const addBtnHtml = `
      <button type="button" class="shortcut-card btn-add-shortcut" id="addShortcutBtn">
        <span class="shortcut-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="opacity: 0.5;">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <span class="shortcut-name">${Dom.escapeHtml(addLabel)}</span>
      </button>
    `;

        container.innerHTML = itemsHtml + addBtnHtml;

        if (!document.hidden && navigator.onLine) {
            widgets.filter(w => w.type === 'weather').forEach(w => this.maybeRefreshWeather(w));
        }

        const shortcuts = items.filter(entry => entry.kind === 'shortcut').map(entry => entry.item);
        return IconView.resolveIcons(shortcuts, this.fetchAndApplyIcon).catch(error =>
            console.warn('Icon loading failed', error)
        );
    },

    maybeRefreshWeather(widget, force = false) {
        return WeatherService.refresh(widget, force, this.fetchWeatherByCity);
    },

    refreshTimeWidgets(dayChanged) {
        WidgetCards.refreshTimeWidgets(this.getCurrentWidgets(), dayChanged, widget =>
            this.maybeRefreshWeather(widget)
        );
    },

    bindEvents() {
        const container = document.getElementById('shortcutsGrid');
        ItemEditor.bindEvents();
        TodoWidget.bind(container);
        IconView.bind(container);
        GridDrag.bind(container);

        container?.addEventListener('click', e => {
            const todoAdd = e.target.closest('.widget-todo-add');
            if (todoAdd) {
                e.preventDefault();
                e.stopPropagation();

                const widget = this.widgets.find(w => w.id === todoAdd.dataset.id);
                if (!widget || widget.type !== 'todo') return;

                const scope = todoAdd.dataset.scope === 'week' ? 'week' : 'today';
                TodoWidget.showTodoInlineInput(todoAdd, widget, scope);
                return;
            }

            const refreshBtn = e.target.closest('.widget-weather-refresh');
            if (refreshBtn) {
                e.preventDefault();
                e.stopPropagation();
                const widget = this.widgets.find(w => w.id === refreshBtn.dataset.id);
                if (widget) this.maybeRefreshWeather(widget, true);
                return;
            }

            if (e.target.closest('.widget-action')) {
                return;
            }

            if (e.target.closest('.todo-item')) {
                return;
            }

            const widgetCard = e.target.closest('.widget-card');
            if (widgetCard && !e.target.closest('a')) {
                const id = widgetCard.dataset.id;
                if (id) this.editWidget(id);
                return;
            }

            const addBtn = e.target.closest('#addShortcutBtn');
            if (addBtn) {
                ItemEditor.showModal();
            }
        });

        container.addEventListener('contextmenu', e => {
            const card = e.target.closest('.shortcut-card:not(.btn-add-shortcut)');
            if (card) {
                e.preventDefault();
                App.showContextMenu(e.clientX, e.clientY, {
                    type: card.dataset.kind === 'widget' ? 'widget' : 'shortcut',
                    id: card.dataset.id,
                });
            }
        });
    },

    edit(id) {
        const shortcut = this.shortcuts.find(item => item.id === id);
        if (shortcut) ItemEditor.showModal({ shortcut });
    },

    editWidget(id) {
        const widget = this.widgets.find(item => item.id === id);
        if (widget) ItemEditor.showModal({ widget });
    },

    /**
     * 删除快捷方式
     */
    async delete(id) {
        const shortcut = this.shortcuts.find(s => s.id === id);
        const msg = window.I18N
            ? I18N.format('confirmDeleteShortcut', { name: shortcut?.name || '' })
            : `确定要删除 "${shortcut?.name}" 吗？`;
        if (confirm(msg)) {
            await App.commit(['shortcuts'], data => {
                data.shortcuts = data.shortcuts.filter(s => s.id !== id);
            });
        }
    },

    async deleteWidget(id) {
        const widget = this.widgets.find(w => w.id === id);
        const widgetName = widget?.title || WidgetCards.getDefaultWidgetTitle(widget?.type);
        const msg = window.I18N
            ? I18N.format('confirmDeleteWidget', { name: widgetName })
            : `确定要删除 "${widget?.title || '小组件'}" 吗？`;
        if (confirm(msg)) {
            await App.commit(['widgets'], data => {
                data.widgets = data.widgets.filter(w => w.id !== id);
            });
        }
    },
};

window.Shortcuts = Shortcuts;
