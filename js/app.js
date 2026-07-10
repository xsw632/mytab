/**
 * App Module - 主应用逻辑
 */

const App = {
    /**
     * 初始化应用
     */
    async init() {
        // 启动只读一次存储，壁纸提前应用与各模块初始化共用同一份数据
        const dataPromise = Storage.getAll();

        // 提前应用壁纸：不等待快捷方式渲染，与其他初始化并行（fire-and-forget）
        (async () => {
            try {
                const data = await dataPromise;
                Settings.settings = data.settings;
                await Settings.applyWallpaper();
            } catch (e) {
                console.warn('[App] Early wallpaper apply failed:', e);
            }
        })();

        // 初始化 DB
        if (window.ImageDB) {
            await ImageDB.init();
            // 迁移：缓存现有快捷方式的图标（只运行一次）
            ImageDB.migrateExistingIcons();
        }

        // 初始化各模块（壁纸已提前应用，Settings 跳过重复应用）
        const data = await dataPromise;
        await Categories.init(data);
        await Shortcuts.init(data);
        await Settings.init(data, { skipWallpaper: true });

        // 初始化时钟
        this.updateClock();
        setInterval(() => this.updateClock(), 1000);

        // 绑定事件
        this.bindEvents();
    },

    /**
     * 更新时钟显示
     */
    updateClock() {
        const timeEl = document.getElementById('time');
        const greetingEl = document.getElementById('greeting');
        const dateEl = document.getElementById('date');

        const now = new Date();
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
        const showSidebarCheckbox = getEl('showSidebar');
        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;
        const getContextTarget = () => Categories.contextTarget || Shortcuts.contextTarget;
        const saveSettings = () => Storage.saveSettings(Settings.settings);
        const hideMenus = () => {
            searchEngineDropdown?.classList.remove('show');
            contextMenu?.classList.remove('show');
        };

        // 搜索功能
        searchInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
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
            Settings.settings.searchEngine = engine;
            await saveSettings();
            Settings.updateSearchEngineIcon();
            searchEngineDropdown.classList.remove('show');
        });

        // 切换侧边栏
        toggleSidebar?.addEventListener('click', async () => {
            const isCollapsed = sidebar.classList.toggle('collapsed');
            toggleSidebar.title = isCollapsed ? t('toggleSidebarExpand', '展开侧边栏') : t('toggleSidebarCollapse', '收起侧边栏');
            Settings.settings.showSidebar = !isCollapsed;
            await saveSettings();
            showSidebarCheckbox.checked = !isCollapsed;
        });

        // 点击其他地方关闭下拉菜单和右键菜单
        document.addEventListener('click', hideMenus);

        // 右键菜单处理
        editItem?.addEventListener('click', () => {
            const target = getContextTarget();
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
            const target = getContextTarget();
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

        // ESC 关闭模态框、搜索引擎下拉和右键菜单
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay.show').forEach(modal => {
                    modal.classList.remove('show');
                });
                hideMenus();
            }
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
    showContextMenu(x, y) {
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
