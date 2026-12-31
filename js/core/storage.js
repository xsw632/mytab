/**
 * Storage Module - 数据存储管理
 * 使用 Chrome Storage API 进行数据持久化
 */

const STORAGE_KEYS = ['settings', 'categories', 'shortcuts', 'widgets', 'currentCategory'];
const LOCAL_FALLBACK_KEYS = {
    settings: 'mytab_settings',
    categories: 'mytab_categories',
    shortcuts: 'mytab_shortcuts',
    widgets: 'mytab_widgets',
    currentCategory: 'mytab_currentCategory',
};

const hasChromeStorage = () => typeof chrome !== 'undefined' && !!chrome?.storage?.local;

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && !!value.trim();

function validList(items, validate) {
    if (!Array.isArray(items)) return false;
    const ids = new Set();
    return items.every(item => {
        if (!isRecord(item) || !isText(item.id) || ids.has(item.id)) return false;
        ids.add(item.id);
        return validate(item);
    });
}

function validWidget(widget) {
    if (widget.title != null && typeof widget.title !== 'string') return false;
    if (widget.size != null && ![4, 8, '4', '8'].includes(widget.size)) return false;
    const data = widget.data;
    if (!isRecord(data)) return false;
    switch (widget.type) {
        case 'note':
            return (
                typeof data.content === 'string' && (data.pinned == null || typeof data.pinned === 'boolean')
            );
        case 'calendar':
            return true;
        case 'todo':
            if (data.hideCompleted != null && typeof data.hideCompleted !== 'boolean') return false;
            return validList(
                data.items,
                item =>
                    isText(item.text) &&
                    typeof item.done === 'boolean' &&
                    (item.archived == null ||
                        (typeof item.archived === 'boolean' && (!item.archived || item.done))) &&
                    (item.scope == null || ['today', 'week'].includes(item.scope))
            );
        case 'weather':
            return (
                isText(data.city) &&
                (data.last == null || Number.isFinite(data.last.temp)) &&
                (data.lastFetched == null || Number.isFinite(data.lastFetched))
            );
        default:
            return false;
    }
}

/**
 * @typedef {Collection & {
 *   settings: object,
 *   categories: Array<{id: string, name: string, icon: string, isDefault?: boolean}>,
 *   currentCategory: string
 * }} MyTabData
 */
const Storage = {
    // 默认数据
    defaults: {
        settings: {
            searchEngine: 'google',
            clockFormat: '24',
            showSeconds: false,
            language: 'zh_CN',
            theme: 'system',
            wallpaperShade: 'medium',
            showSidebar: true,
            showClock: true,
            showSearch: true,
            wallpaper: 'none',
            customWallpaper: '',
        },
        categories: [{ id: 'home', name: '首页', icon: '🏠', isDefault: true }],
        shortcuts: [
            {
                id: '1',
                name: 'Google',
                url: 'https://www.google.com',
                icon: 'builtin:google',
                categoryId: 'home',
            },
            {
                id: '2',
                name: 'GitHub',
                url: 'https://github.com',
                icon: 'builtin:github',
                categoryId: 'home',
            },
            {
                id: '3',
                name: 'YouTube',
                url: 'https://www.youtube.com',
                icon: 'builtin:youtube',
                categoryId: 'home',
            },
            { id: '4', name: 'Twitter', url: 'https://twitter.com', icon: 'builtin:x', categoryId: 'home' },
            {
                id: '5',
                name: '知乎',
                url: 'https://www.zhihu.com',
                icon: 'builtin:zhihu',
                categoryId: 'home',
            },
            {
                id: '6',
                name: '哔哩哔哩',
                url: 'https://www.bilibili.com',
                icon: 'builtin:bilibili',
                categoryId: 'home',
            },
        ].map((shortcut, order) => ({ ...shortcut, order })),
        widgets: [],
        currentCategory: 'home',
    },

    isValidData(data) {
        if (!isRecord(data) || !isRecord(data.settings)) return false;
        if ('theme' in data.settings && !['system', 'light', 'dark'].includes(data.settings.theme))
            return false;
        if (
            'wallpaperShade' in data.settings &&
            !['low', 'medium', 'high'].includes(data.settings.wallpaperShade)
        )
            return false;
        for (const [key, value] of Object.entries(this.defaults.settings)) {
            if (key in data.settings && typeof data.settings[key] !== typeof value) return false;
        }
        if (
            !validList(
                data.categories,
                cat =>
                    isText(cat.name) &&
                    typeof cat.icon === 'string' &&
                    (cat.id === 'home' ? cat.isDefault === true : !cat.isDefault)
            )
        )
            return false;
        const categories = new Set(data.categories.map(cat => cat.id));
        const validItem = item =>
            categories.has(item.categoryId) && (item.order == null || Number.isFinite(item.order));
        return (
            categories.has('home') &&
            categories.has(data.currentCategory) &&
            validList(
                data.shortcuts,
                s =>
                    validItem(s) &&
                    isText(s.name) &&
                    isText(s.url) &&
                    (s.icon == null || typeof s.icon === 'string')
            ) &&
            validList(data.widgets, w => validItem(w) && validWidget(w))
        );
    },

    /** @returns {Promise<MyTabData>} */
    async getAll() {
        const data = structuredClone(this.defaults);
        if (hasChromeStorage()) {
            Object.assign(data, await chrome.storage.local.get(STORAGE_KEYS));
        } else {
            for (const key of STORAGE_KEYS) {
                const raw = localStorage.getItem(LOCAL_FALLBACK_KEYS[key]);
                if (raw !== null) data[key] = key === 'currentCategory' ? raw : JSON.parse(raw);
            }
        }
        // 兼容旧版本缺少的设置和已删除的当前分类，读取时不覆盖原始数据。
        if (isRecord(data.settings)) data.settings = { ...this.defaults.settings, ...data.settings };
        if (!Array.isArray(data.categories) || !data.categories.some(c => c?.id === data.currentCategory)) {
            data.currentCategory = 'home';
        }
        if (!this.isValidData(data)) throw new Error('Invalid MyTab data');
        const items = [...data.shortcuts, ...data.widgets];
        const next = new Map();
        for (const { categoryId, order } of items) {
            if (Number.isFinite(order)) next.set(categoryId, Math.max(next.get(categoryId) || 0, order + 1));
        }
        for (const item of items) {
            if (Number.isFinite(item.order)) continue;
            item.order = next.get(item.categoryId) || 0;
            next.set(item.categoryId, item.order + 1);
        }
        return data;
    },

    nextOrder(data, categoryId) {
        let next = 0;
        for (const item of [...data.shortcuts, ...data.widgets]) {
            if (item.categoryId === categoryId && Number.isFinite(item.order))
                next = Math.max(next, item.order + 1);
        }
        return next;
    },

    // 扩展弹窗和所有新标签页共用同一把锁。持锁期间读取最新快照并应用本次操作。
    async withLock(task) {
        return navigator.locks.request('mytab-data', task);
    },

    localIconKeys(data) {
        return new Set(data.shortcuts.map(s => s.icon).filter(key => Items.iconType(key) === 'upload'));
    },

    async update(keys, change) {
        return this.withLock(async () => {
            const data = await this.getAll();
            // popup 只新增快捷方式，未加载 ImageDB。
            const previousKeys = keys.includes('shortcuts') && globalThis.ImageDB && this.localIconKeys(data);
            // 恢复已删除的快捷方式时，先在同一写锁内恢复它的本地图标。
            if ((await change(data)) === false) return null;
            const values = Object.fromEntries(keys.map(key => [key, data[key]]));
            await this.write(values);
            if (previousKeys?.size) await ImageDB.releaseUnused(previousKeys, data);
            return data;
        });
    },

    // 仅在持有写锁时调用。MV3 Promise 接口会将配额等错误传给调用方。
    async write(values) {
        if (hasChromeStorage()) {
            await chrome.storage.local.set(values);
            return;
        }
        // 本地预览环境没有批量写入，发生异常时撤销已经写入的键。
        const undo = [];
        try {
            for (const [key, value] of Object.entries(values)) {
                const localKey = LOCAL_FALLBACK_KEYS[key];
                const previous = localStorage.getItem(localKey);
                localStorage.setItem(localKey, key === 'currentCategory' ? value : JSON.stringify(value));
                undo.push([localKey, previous]);
            }
        } catch (error) {
            for (const [key, previous] of undo.reverse()) {
                if (previous === null) localStorage.removeItem(key);
                else localStorage.setItem(key, previous);
            }
            throw error;
        }
    },

    watch(refresh) {
        // 等待本次写入完成后再同步，合并同一批次的多条 storage 事件。
        let timer;
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(
                () =>
                    this.withLock(async () => refresh(await this.getAll())).catch(error =>
                        console.warn('MyTab refresh failed', error)
                    ),
                0
            );
        };
        if (hasChromeStorage()) {
            chrome.storage.onChanged.addListener((changes, area) => {
                if (area === 'local' && STORAGE_KEYS.some(key => key in changes && key !== 'currentCategory'))
                    schedule();
            });
        } else {
            window.addEventListener('storage', event => {
                if (Object.values(LOCAL_FALLBACK_KEYS).includes(event.key)) schedule();
            });
        }
        window.addEventListener('pageshow', event => {
            if (event.persisted) schedule();
        });
    },

    /**
     * 生成唯一 ID
     */
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },
};
