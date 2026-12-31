/** 合并只追加数据。保留本机设置、已有排序和重复网址的本机记录。 */
const DataMerge = {
    urlKey(url) {
        try {
            const parsed = new URL(url);
            return ['http:', 'https:', 'file:'].includes(parsed.protocol) ? parsed.href : null;
        } catch {
            return null;
        }
    },

    // 不把缓存、顺序和临时生成的 ID 当成小组件内容。
    widgetKey(widget) {
        const { type, categoryId, title, size, data } = widget;
        let content;
        if (type === 'note') content = [data.content, !!data.pinned];
        if (type === 'weather') content = data.city.trim();
        if (type === 'todo')
            content = [
                !!data.hideCompleted,
                data.items.map(i => [i.text, i.scope || 'today', i.done, !!i.archived]),
            ];
        return JSON.stringify([categoryId, type, title || '', Number(size || 8), content]);
    },

    /** @param {MyTabData} current @param {MyTabData} incoming */
    combine(current, incoming) {
        const data = structuredClone(current);
        const ids = new Set([...data.categories, ...data.shortcuts, ...data.widgets].map(i => i.id));
        const unique = id => {
            while (ids.has(id)) id = Storage.generateId();
            ids.add(id);
            return id;
        };
        const nameKey = name => name.trim().normalize('NFC').toLowerCase();
        const categories = new Map(
            data.categories.filter(c => !c.isDefault).map(c => [nameKey(c.name), c.id])
        );
        const mapping = new Map([['home', 'home']]);
        for (const source of incoming.categories) {
            if (source.id === 'home') continue;
            const key = nameKey(source.name);
            if (!categories.has(key)) {
                const category = { ...source, id: unique(source.id) };
                categories.set(key, category.id);
                data.categories.push(category);
            }
            mapping.set(source.id, categories.get(key));
        }
        const urls = new Set(data.shortcuts.map(s => this.urlKey(s.url)));
        const widgets = new Set(data.widgets.map(w => this.widgetKey(w)));
        const next = new Map();
        for (const item of [...data.shortcuts, ...data.widgets]) {
            const previous = next.get(item.categoryId) || 0;
            next.set(item.categoryId, Math.max(previous, (item.order ?? 0) + 1));
        }
        const newShortcuts = [];
        const items = [
            ...incoming.shortcuts.map(item => ({ key: 'shortcuts', item })),
            ...incoming.widgets.map(item => ({ key: 'widgets', item })),
        ];
        items.sort((a, b) => (a.item.order ?? 0) - (b.item.order ?? 0));
        for (const { key, item } of items) {
            const categoryId = mapping.get(item.categoryId);
            const copy = { ...structuredClone(item), categoryId };
            if (key === 'shortcuts') {
                const url = this.urlKey(copy.url);
                if (!url || urls.has(url)) continue;
                urls.add(url);
                newShortcuts.push(copy);
            } else {
                const tag = this.widgetKey(copy);
                if (widgets.has(tag)) continue;
                widgets.add(tag);
            }
            copy.id = unique(copy.id);
            copy.order = next.get(categoryId) || 0;
            next.set(categoryId, copy.order + 1);
            data[key].push(copy);
        }
        return {
            data,
            newShortcuts,
            added: {
                categories: data.categories.length - current.categories.length,
                shortcuts: newShortcuts.length,
                widgets: data.widgets.length - current.widgets.length,
            },
        };
    },
};
