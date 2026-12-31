/**
 * App Module - 主应用逻辑
 */

// chrome.storage 可能改变字段的枚举顺序。比较实际值，避免重复渲染同一次写入。
function sameData(left, right) {
    if (left === right) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length
        && keys.every(key => Object.hasOwn(right, key) && sameData(left[key], right[key]));
}

const App = {
    contextTarget: null,

    async init() {
        // 图片库只是可选资源，打开失败或被阻塞不应影响首页和恢复入口。
        ImageDB.init().then(() => ImageDB.migrateExistingIcons())
            .catch(error => console.warn('MyTab image cache unavailable', error));
        let data;
        try {
            data = await Storage.getAll();
        } catch (error) {
            // 保留损坏的原始存储，仍提供可用的设置和备份恢复入口。
            console.error('MyTab data unavailable', error);
            data = structuredClone(Storage.defaults);
            alert(I18N.t('readDataFailed'));
        }
        Settings.settings = data.settings;
        I18N.apply(data.settings.language);
        Settings.applyWallpaper();
        await Categories.init(data);
        await Shortcuts.init(data);
        await Settings.init(data, { skipWallpaper: true });

        this.updateClock();
        document.addEventListener('visibilitychange', () => this.updateClock(true));
        window.addEventListener('pageshow', event => {
            if (event.persisted) this.updateClock(true);
        });
        this.bindEvents();
        Storage.watch(latest => this.sync(latest));
    },

    // 写入成功才更新界面。发生错误时保留编辑框，让用户能继续修改或重试。
    async commit(keys, change, { widgetId, background = false } = {}) {
        let data;
        try {
            data = await Storage.update(keys, change);
        } catch (error) {
            console.error('MyTab save failed', error);
            if (!background) alert(I18N.t('saveDataFailed'));
            return false;
        }
        if (!data) return false;
        this.sync(data, keys.length === 1 && keys[0] === 'currentCategory', widgetId);
        return true;
    },

    // 只提交用户实际改动的字段。确认框在释放写锁后显示，确认后重新检查最新值。
    async commitEdit(key, original, draft, { fields = item => item, apply = Object.assign } = {}) {
        const before = fields(original);
        const changes = Object.fromEntries(Object.entries(draft).filter(([k, value]) => value !== before[k]));
        let expected = before;
        while (true) {
            let conflict;
            const saved = await this.commit([key], data => {
                const item = data[key].find(entry => entry.id === original.id);
                if (!item || item.type !== original.type || (key === 'categories' && item.isDefault)) {
                    throw new Error('Edited item unavailable');
                }
                const current = fields(item);
                const conflicts = Object.keys(changes).filter(k =>
                    current[k] !== expected[k] && current[k] !== changes[k]);
                if (conflicts.length) {
                    conflict = { current, values: conflicts.map(k => current[k]) };
                    return false;
                }
                apply(item, changes);
            });
            if (!conflict) return saved;
            if (!confirm(I18N.t('editConflict') + '\n\n' + conflict.values.join('\n'))) return false;
            expected = conflict.current;
        }
    },

    sync(data, selectCategory = false, widgetId = null) {
        const languageChanged = Settings.settings.language !== data.settings.language;
        const categoriesChanged = !sameData(Categories.categories, data.categories);
        const shortcutsChanged = !sameData(Shortcuts.shortcuts, data.shortcuts);
        const widgetsChanged = !sameData(Shortcuts.widgets, data.widgets);
        const singleCard = widgetId && data.widgets.length === Shortcuts.widgets.length
            && data.widgets.every((widget, index) => widget.id === widgetId || sameData(widget, Shortcuts.widgets[index]));
        // 不让其他标签页的切换操作打断当前视图。
        const category = selectCategory || !data.categories.some(c => c.id === Categories.currentCategory)
            ? data.currentCategory : Categories.currentCategory;
        const categoryChanged = Categories.currentCategory !== category;

        if (!sameData(Settings.settings, data.settings)) {
            const sameWallpaper = Settings.settings.wallpaper === data.settings.wallpaper
                && Settings.settings.customWallpaper === data.settings.customWallpaper;
            Settings.settings = data.settings;
            if (languageChanged) I18N.apply(data.settings.language);
            Settings.applySettings({ skipWallpaper: sameWallpaper });
            if (languageChanged || !sameWallpaper) Settings.renderWallpaperGrid();
            this.updateClock();
        }
        if (categoriesChanged) Categories.categories = data.categories;
        if (shortcutsChanged) Shortcuts.shortcuts = data.shortcuts;
        if (widgetsChanged) Shortcuts.widgets = data.widgets;
        Categories.currentCategory = category;

        if (languageChanged || categoryChanged || categoriesChanged) Categories.render();
        if (languageChanged || categoryChanged || shortcutsChanged || (widgetsChanged && !singleCard)) {
            Shortcuts.render();
        } else if (widgetsChanged) {
            Shortcuts.updateWidgetCard(Shortcuts.widgets.find(w => w.id === widgetId));
        }
    },

    /**
     * 更新时钟显示
     */
    updateClock(resumed = false) {
        clearTimeout(this.clockTimer);
        if (document.hidden) return;
        const now = new Date();
        const day = now.toDateString();
        const minute = Math.floor(now.getTime() / 60000);
        if (resumed || (this.clockDay && (day !== this.clockDay || minute !== this.clockMinute))) {
            Shortcuts.refreshTimeWidgets(day !== this.clockDay);
        }
        this.clockDay = day;
        this.clockMinute = minute;
        // 对齐下一秒或下一分钟，不在后台标签页轮询。
        const interval = Settings.settings.showClock && Settings.settings.showSeconds ? 1000 : 60000;
        this.clockTimer = setTimeout(() => this.updateClock(), interval - now.getTime() % interval);

        const timeEl = document.getElementById('time');
        const greetingEl = document.getElementById('greeting');
        const dateEl = document.getElementById('date');

        const hours = now.getHours();
        const minutes = now.getMinutes();
        const seconds = now.getSeconds();

        // 格式化时间
        let timeStr;
        if (Settings.settings.clockFormat === '12') {
            const h = hours % 12 || 12;
            const ampm = hours >= 12 ? 'PM' : 'AM';
            if (Settings.settings.showSeconds) {
                timeStr = `${h}:${this.pad(minutes)}:${this.pad(seconds)} ${ampm}`;
            } else {
                timeStr = `${h}:${this.pad(minutes)} ${ampm}`;
            }
        } else {
            if (Settings.settings.showSeconds) {
                timeStr = `${this.pad(hours)}:${this.pad(minutes)}:${this.pad(seconds)}`;
            } else {
                timeStr = `${this.pad(hours)}:${this.pad(minutes)}`;
            }
        }

        if (timeEl) timeEl.textContent = timeStr;

        // 问候语
        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;
        let greeting;
        if (hours >= 5 && hours < 12) {
            greeting = `${t('greetingMorning', '早上好')} ☀️`;
        } else if (hours >= 12 && hours < 18) {
            greeting = `${t('greetingAfternoon', '下午好')} 🌤️`;
        } else if (hours >= 18 && hours < 22) {
            greeting = `${t('greetingEvening', '晚上好')} 🌙`;
        } else {
            greeting = `${t('greetingNight', '夜深了')} 🌟`;
        }

        if (greetingEl) greetingEl.textContent = greeting;

        // 日期
        const options = {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        };
        const locale = window.I18N ? I18N.locale() : 'zh-CN';
        if (dateEl) dateEl.textContent = now.toLocaleDateString(locale, options);
    },

    /**
     * 数字补零
     */
    pad(num) {
        return num.toString().padStart(2, '0');
    },

    openModal(modal, initialFocus) {
        // 原生对话框使背景不可交互。保存入口 ID，网格重建后仍能找到同一按钮。
        modal.dataset.opener = document.activeElement.id;
        modal.classList.add('show');
        modal.showModal();
        initialFocus.focus();
    },

    closeModal(modal) {
        modal.classList.remove('show');
        modal.close();
        if (modal.dataset.opener) document.getElementById(modal.dataset.opener)?.focus();
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        const getEl = (id) => document.getElementById(id);
        const searchInput = getEl('searchInput');
        const searchBtn = getEl('searchBtn');
        const searchEngineSelector = getEl('searchEngineSelector');
        const searchEngineDropdown = getEl('searchEngineDropdown');
        const toggleSidebar = getEl('toggleSidebar');
        const contextMenu = getEl('contextMenu');
        const editItem = getEl('editItem');
        const deleteItem = getEl('deleteItem');
        const sidebar = getEl('sidebar');
        const hideMenus = () => {
            this.contextTarget = null;
            searchEngineDropdown?.classList.remove('show');
            contextMenu?.classList.remove('show');
        };

        // 搜索功能
        searchInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
                this.doSearch();
            }
        });

        searchBtn?.addEventListener('click', () => this.doSearch());

        // 搜索引擎选择器
        searchEngineSelector?.addEventListener('click', (e) => {
            e.stopPropagation();
            searchEngineDropdown.classList.toggle('show');
        });

        // 键盘无障碍：Enter/Space 等效点击（选择器与下拉选项均为 div[role=button]）
        searchEngineSelector?.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            searchEngineSelector.click();
        });
        searchEngineDropdown?.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const option = e.target.closest('.search-engine-option');
            if (!option) return;
            e.preventDefault();
            option.click();
        });

        // 搜索引擎选项
        searchEngineDropdown?.addEventListener('click', async (e) => {
            const option = e.target.closest('.search-engine-option');
            if (!option) return;
            const engine = option.dataset.engine;
            await Settings.change({ searchEngine: engine });
            searchEngineDropdown.classList.remove('show');
        });

        // 切换侧边栏
        toggleSidebar?.addEventListener('click', async () => {
            await Settings.change({ showSidebar: sidebar.classList.contains('collapsed') });
        });

        // 点击其他地方关闭下拉菜单和右键菜单
        document.addEventListener('click', hideMenus);
        document.addEventListener('contextmenu', hideMenus, true);

        // 右键菜单处理
        editItem?.addEventListener('click', () => {
            const target = this.contextTarget;
            if (target) {
                if (target.type === 'category') {
                    Categories.edit(target.id);
                } else if (target.type === 'shortcut') {
                    Shortcuts.edit(target.id);
                } else if (target.type === 'widget') {
                    Shortcuts.editWidget(target.id);
                }
            }
            hideMenus();
        });

        deleteItem?.addEventListener('click', () => {
            const target = this.contextTarget;
            if (target) {
                if (target.type === 'category') {
                    Categories.delete(target.id);
                } else if (target.type === 'shortcut') {
                    Shortcuts.delete(target.id);
                } else if (target.type === 'widget') {
                    Shortcuts.deleteWidget(target.id);
                }
            }
            hideMenus();
        });

        // 通过关闭按钮统一清理弹窗状态，包括仍在加载的图标候选。
        document.querySelectorAll('dialog.modal-overlay').forEach(modal => {
            modal.addEventListener('cancel', e => {
                e.preventDefault();
                modal.querySelector('.btn-close').click();
            });
            modal.addEventListener('keydown', e => {
                if (e.key !== 'Tab') return;
                const focusable = [...modal.querySelectorAll('button, input, textarea, select, [tabindex]')]
                    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
                const first = focusable[0];
                const last = focusable.at(-1);
                if (e.target === (e.shiftKey ? first : last)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus();
                }
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !e.isComposing) hideMenus();
        });
    },

    /**
     * 执行搜索
     */
    doSearch() {
        const searchInput = document.getElementById('searchInput');
        const query = searchInput.value.trim();

        if (query) {
            const engine = Settings.searchEngines[Settings.settings.searchEngine] || Settings.searchEngines.google;
            window.location.href = engine.url + encodeURIComponent(query);
        }
    },

    /**
     * 显示右键菜单
     */
    showContextMenu(x, y, target) {
        this.contextTarget = target;
        const contextMenu = document.getElementById('contextMenu');

        // 确保菜单不超出视口
        const menuWidth = 160;
        const menuHeight = 80;

        if (x + menuWidth > window.innerWidth) {
            x = window.innerWidth - menuWidth - 10;
        }
        if (y + menuHeight > window.innerHeight) {
            y = window.innerHeight - menuHeight - 10;
        }

        contextMenu.style.left = x + 'px';
        contextMenu.style.top = y + 'px';
        contextMenu.classList.add('show');
    }
};

// 启动应用
document.addEventListener('DOMContentLoaded', async () => {
    await App.init();
    // 移除 preload 类，启用动画
    requestAnimationFrame(() => {
        document.body.classList.remove('preload');
    });
});
