/** 小组件的共同卡片外观和局部刷新。 */
const WidgetCards = {
    views: { note: NoteWidget, todo: TodoWidget, calendar: CalendarWidget, weather: WeatherWidget },

    getDefaultWidgetTitle(type) {
        if (type === 'todo') return I18N.t('widgetDefaultTodo');
        if (type === 'calendar') return I18N.t('widgetDefaultCalendar');
        if (type === 'weather') return I18N.t('widgetDefaultWeather');
        return I18N.t('widgetDefaultNote');
    },

    getWidgetCardHtml(widget) {
        const title = widget.title || this.getDefaultWidgetTitle(widget.type);
        const display = this.views[widget.type].render(widget, title);
        const size = widget?.size === '4' || widget?.size === 4 ? '4' : '8';

        return `
        <div class="shortcut-card widget-card widget-size-${size}"
             data-kind="widget"
             data-type="${Dom.escapeHtml(widget.type || '')}"
             data-id="${Dom.escapeHtml(widget.id)}"
             title="${Dom.escapeHtml(display.title)}"
             draggable="true">
          <div class="widget-header">
            <div class="widget-title">${Dom.escapeHtml(display.title)}</div>
            <div class="widget-badge" aria-hidden="true">${display.badgeHtml}</div>
          </div>
          <div class="widget-body">
            ${display.bodyHtml}
          </div>
        </div>
      `;
    },

    /**
     * 只重建单个小组件卡片（待办勾选/添加、天气刷新用），避免整格重渲染导致其他卡片闪烁。
     * 卡片不在当前分类视图时静默跳过；事件全部委托在网格容器上，替换节点无需重新绑定。
     */
    updateWidgetCard(widget) {
        if (!widget) return;
        const container = document.getElementById('shortcutsGrid');
        const card = container?.querySelector(`.widget-card[data-id="${CSS.escape(widget.id)}"]`);
        if (!card) return;

        const tmp = document.createElement('div');
        tmp.innerHTML = this.getWidgetCardHtml(widget);
        const next = tmp.firstElementChild;
        if (next) {
            const scrollTop = card.querySelector('.todo-list')?.scrollTop;
            card.replaceWith(next);
            if (scrollTop) next.querySelector('.todo-list').scrollTop = scrollTop;
        }
    },

    // 不重建整个网格，保留待办草稿、当前焦点和滚动位置。
    refreshTimeWidgets(widgets, dayChanged, refreshWeather) {
        for (const widget of widgets) {
            if (widget.type === 'calendar' && dayChanged) this.updateWidgetCard(widget);
            if (widget.type !== 'weather') continue;
            if (widget.data.last) {
                const meta = document.querySelector(
                    `.widget-card[data-id="${CSS.escape(widget.id)}"] .wx-meta`
                );
                if (meta) meta.textContent = WeatherWidget.weatherAge(widget.data.lastFetched);
            }
            if (navigator.onLine) refreshWeather(widget);
        }
    },
};
