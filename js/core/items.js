/**
 * @typedef {{id: string, categoryId: string, order?: number}} Item
 * @typedef {Item & {name: string, url: string, icon?: string}} Shortcut
 * @typedef {{id: string, text: string, done: boolean, archived?: boolean, scope?: 'today'|'week'}} Todo
 * @typedef {Item & {title?: string, size?: number|string} & (
 *   {type: 'note', data: {content: string, pinned?: boolean}} |
 *   {type: 'todo', data: {items: Todo[], hideCompleted?: boolean}} |
 *   {type: 'weather', data: {city: string, last?: {temp: number, code?: number}|null, lastFetched?: number|null}} |
 *   {type: 'calendar', data: object}
 * )} Widget
 * @typedef {{shortcuts: Shortcut[], widgets: Widget[]}} Collection
 */
const Items = {
    /**
     * 保留历史备份中的图标字符串。未指定时自动查找，内置图标用资源名，
     * 上传图片用 IndexedDB 键，自定义图片用网址，其余内容按表情文本显示。
     * @param {string} [icon]
     * @returns {'auto'|'builtin'|'upload'|'custom'|'emoji'}
     */
    iconType(icon) {
        if (!icon || icon === 'auto') return 'auto';
        if (icon.startsWith('builtin:')) return 'builtin';
        if (icon.startsWith('local-')) return 'upload';
        if (icon.startsWith('http')) return 'custom';
        return 'emoji';
    },

    /** @param {Collection} data @returns {Map<string, number>} */
    counts(data) {
        const counts = new Map();
        for (const { categoryId } of [...data.shortcuts, ...data.widgets]) {
            counts.set(categoryId, (counts.get(categoryId) || 0) + 1);
        }
        return counts;
    },

    /** 显示、拖拽和删除分类共用同一顺序。只排序新数组，条目仍指向传入的快照。
     * @param {Collection} data
     * @param {string} categoryId
     */
    inCategory(data, categoryId) {
        const inCategory = item => item.categoryId === categoryId;
        const shortcuts = data.shortcuts.filter(inCategory);
        const widgets = data.widgets.filter(inCategory);
        const merged = [
            ...shortcuts.map(s => ({ kind: 'shortcut', item: s })),
            ...widgets.map(w => ({ kind: 'widget', item: w })),
        ];
        const pinned = entry =>
            entry.kind === 'widget' && entry.item.type === 'note' && entry.item.data.pinned === true;
        return merged.sort(
            (a, b) => Number(pinned(b)) - Number(pinned(a)) || (a.item.order ?? 0) - (b.item.order ?? 0)
        );
    },

    // 表单仅提交标量字段，不把后台刷新的缓存或待办一起写回。
    changes(before, draft) {
        return Object.fromEntries(Object.entries(draft).filter(([key, value]) => before[key] !== value));
    },

    conflicts(expected, current, changes) {
        return Object.keys(changes).filter(
            key => current[key] !== expected[key] && current[key] !== changes[key]
        );
    },

    // 只比较表单可编辑的标量，待办列表和天气缓存始终沿用锁内读到的版本。
    widgetFields(widget) {
        const values = { title: widget.title || '', size: String(widget.size || 8) };
        if (widget.type === 'note') {
            values.content = widget.data.content;
            values.pinned = !!widget.data.pinned;
        } else if (widget.type === 'weather') {
            values.city = widget.data.city;
        }
        return values;
    },

    applyWidgetChanges(widget, patch) {
        if ('title' in patch) widget.title = patch.title;
        if ('size' in patch) widget.size = patch.size;
        if ('content' in patch) widget.data.content = patch.content;
        if ('pinned' in patch) widget.data.pinned = patch.pinned;
        if ('city' in patch && patch.city !== widget.data.city) {
            widget.data = { city: patch.city, last: null, lastFetched: null };
        }
    },
};
