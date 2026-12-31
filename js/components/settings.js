/**
 * Settings Module - 设置管理
 */

const Settings = {
    settings: {},
    wallpaperRequest: 0,

    async change(patch) {
        const saved = await App.commit(['settings'], data => Object.assign(data.settings, patch));
        if (!saved) this.updateSettingsForm();
        return saved;
    },

    // 壁纸列表
    wallpapers: [
        { id: 'none', url: '' },
        // 渐变背景
        { id: 'gradient1', url: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
        { id: 'gradient2', url: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' },
        { id: 'gradient3', url: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)' },
        { id: 'gradient4', url: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)' },
        { id: 'gradient5', url: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' },
        { id: 'gradient6', url: 'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)' },
        { id: 'gradient7', url: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)' },
        // 风景图片 - 使用 &amp; 避免 HTML 解析问题
        { id: 'landscape1', url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1920&q=80' },
        { id: 'landscape2', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1920&q=80' },
        { id: 'landscape3', url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?w=1920&q=80' },
        { id: 'landscape4', url: 'https://images.unsplash.com/photo-1439066615861-d1af74d74000?w=1920&q=80' },
        { id: 'landscape5', url: 'https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?w=1920&q=80' },
        { id: 'landscape6', url: 'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?w=1920&q=80' },
        { id: 'landscape7', url: 'https://images.unsplash.com/photo-1522383225653-ed111181a951?w=1920&q=80' },
        { id: 'landscape8', url: 'https://images.unsplash.com/photo-1483921020237-2ff51e8e4b22?w=1920&q=80' },
        { id: 'landscape9', url: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?w=1920&q=80' },
        {
            id: 'landscape10',
            url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?w=1920&q=80',
        },
        {
            id: 'landscape11',
            url: 'https://images.unsplash.com/photo-1511497584788-876760111969?w=1920&q=80',
        },
        { id: 'landscape12', url: 'https://images.unsplash.com/photo-1559128010-7c1ad6e1b6a5?w=1920&q=80' },
        {
            id: 'landscape13',
            url: 'https://images.unsplash.com/photo-1507371341162-fe63244634c5?w=1920&q=80',
        },
    ],

    // 搜索引擎配置
    searchEngines: {
        google: {
            name: 'Google',
            url: 'https://www.google.com/search?q=',
            icon: 'images/builtin/google.svg',
        },
        bing: {
            name: 'Bing',
            url: 'https://www.bing.com/search?q=',
            icon: 'images/builtin/bing.svg',
        },
        baidu: {
            name: '百度',
            url: 'https://www.baidu.com/s?wd=',
            icon: 'images/builtin/baidu.svg',
        },
        duckduckgo: {
            name: 'DuckDuckGo',
            url: 'https://duckduckgo.com/?q=',
            icon: 'images/builtin/duckduckgo.svg',
        },
    },

    /**
     * 初始化设置模块
     */
    async init(data, { skipWallpaper = false } = {}) {
        Log.debug('Settings.init() called');
        data = data || (await Storage.getAll());
        this.settings = data.settings;
        Log.debug('Loaded settings:', this.settings);
        this.applySettings({ skipWallpaper });
        for (const option of document.querySelectorAll('.search-engine-option')) {
            option.querySelector('img').src = this.searchEngines[option.dataset.engine].icon;
        }
        this.bindEvents();
        Log.debug('Settings initialized');
    },

    /**
     * 应用设置
     */
    applySettings({ skipWallpaper = false } = {}) {
        Theme.apply(this.settings);
        // 应用壁纸（启动时 App.init 已提前应用则跳过，避免重复）
        if (!skipWallpaper) {
            this.applyWallpaper();
        }

        // 应用搜索引擎图标
        this.updateSearchEngineIcon();

        // 应用显示设置
        const sidebar = document.getElementById('sidebar');
        const clockSection = document.querySelector('.clock-section');
        const searchSection = document.querySelector('.search-section');
        const setSectionVisible = (el, isVisible) => {
            if (el) el.style.display = isVisible ? '' : 'none';
        };

        if (sidebar) {
            sidebar.classList.toggle('collapsed', !this.settings.showSidebar);
        }
        const toggleSidebarBtn = document.getElementById('toggleSidebar');
        if (toggleSidebarBtn) {
            const t = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);
            const isCollapsed = sidebar?.classList.contains('collapsed');
            toggleSidebarBtn.title = isCollapsed
                ? t('toggleSidebarExpand', '展开侧边栏')
                : t('toggleSidebarCollapse', '收起侧边栏');
        }
        setSectionVisible(clockSection, this.settings.showClock);
        setSectionVisible(searchSection, this.settings.showSearch);

        // 更新设置表单
        this.updateSettingsForm();
    },

    /**
     * 应用壁纸
     */
    async applyWallpaper() {
        const wallpaperEl = document.getElementById('wallpaper');

        if (!wallpaperEl) return;

        const request = ++this.wallpaperRequest;
        const wpId = this.settings.wallpaper || 'none';
        const customWp = this.settings.customWallpaper;
        const wp = this.wallpapers.find(w => w.id === wpId);
        const wpUrl = customWp || (wp ? wp.url : '');
        document.body.classList.toggle('has-wallpaper', !!wpUrl);

        Log.debug('Applying wallpaper:', wpId);

        // 重置样式
        wallpaperEl.style.cssText = '';

        if (!wpUrl) return;

        if (wpUrl.startsWith('linear-gradient') || wpUrl.startsWith('radial-gradient')) {
            // 渐变
            wallpaperEl.style.background = wpUrl;
        } else {
            // 图片处理逻辑
            let finalUrl = wpUrl;

            // 尝试从缓存获取 Blob
            if (window.ImageDB) {
                try {
                    const blob = await ImageDB.getImage(wpUrl);
                    if (request !== this.wallpaperRequest) return;
                    if (blob) {
                        Log.debug('Wallpaper cache hit');
                        finalUrl = ImageDB.getObjectUrl(wpUrl, blob);
                    } else if (
                        wpUrl.startsWith('http') &&
                        navigator.onLine &&
                        ImageDB.isCacheableUrl(wpUrl)
                    ) {
                        // 没有缓存且联网：先用原始 URL 立即显示，后台下载缓存供下次使用
                        Log.debug('Wallpaper cache miss, caching in background...');
                        ImageDB.saveFromUrl(wpUrl);
                    } else if (!navigator.onLine) {
                        // 离线且没有缓存，使用默认背景
                        Log.debug('Offline and no cached wallpaper, using default');
                        document.body.classList.remove('has-wallpaper');
                        return;
                    }
                } catch (e) {
                    console.error('Wallpaper cache check failed:', e);
                }
            }

            if (request !== this.wallpaperRequest) return;
            // 使用拆分属性确保渲染正确
            wallpaperEl.style.backgroundImage = `url('${finalUrl}')`;
            wallpaperEl.style.backgroundSize = 'cover';
            wallpaperEl.style.backgroundPosition = 'center center';
            wallpaperEl.style.backgroundRepeat = 'no-repeat';
            wallpaperEl.style.backgroundAttachment = 'fixed';
        }
    },

    // 备份入口也可由设置面板外的恢复流程调用。
    exportData: Backup.exportData,
    importData: Backup.importData,
    isValidBackup: Backup.isValidBackup,

    /**
     * 更新搜索引擎图标
     */
    updateSearchEngineIcon() {
        const iconEl = document.getElementById('searchEngineIcon');
        const engine = this.searchEngines[this.settings.searchEngine] || this.searchEngines.google;
        if (iconEl) {
            iconEl.src = engine.icon;
            iconEl.alt = engine.name;
        }
    },

    /**
     * 更新设置表单
     */
    updateSettingsForm() {
        document.getElementById('themeSelect').value = this.settings.theme || 'system';
        document.getElementById('wallpaperShade').value = this.settings.wallpaperShade || 'medium';
        const clockFormat = document.getElementById('clockFormat');
        const showSeconds = document.getElementById('showSeconds');
        const defaultEngine = document.getElementById('defaultSearchEngine');
        const languageSelect = document.getElementById('languageSelect');
        const showSidebar = document.getElementById('showSidebar');
        const showClock = document.getElementById('showClock');
        const showSearch = document.getElementById('showSearch');

        if (clockFormat) clockFormat.value = this.settings.clockFormat || '24';
        if (showSeconds) showSeconds.checked = this.settings.showSeconds || false;
        if (defaultEngine) defaultEngine.value = this.settings.searchEngine || 'google';
        if (languageSelect) languageSelect.value = this.settings.language || 'zh_CN';
        if (showSidebar) showSidebar.checked = this.settings.showSidebar !== false;
        if (showClock) showClock.checked = this.settings.showClock !== false;
        if (showSearch) showSearch.checked = this.settings.showSearch !== false;
    },

    /**
     * 渲染壁纸网格
     */
    renderWallpaperGrid() {
        const container = document.getElementById('wallpaperGrid');
        if (!container?.closest('dialog[open]')) return;

        // 首次打开才创建缩略图。语言和选中状态变化时复用节点，避免重复请求和焦点丢失。
        if (!container.childElementCount) {
            for (const wp of this.wallpapers) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'wallpaper-option';
                button.dataset.id = wp.id;
                if (wp.id === 'none') button.classList.add('none');
                else if (wp.url.startsWith('linear-gradient')) button.style.backgroundImage = wp.url;
                else {
                    const thumb = new URL(wp.url);
                    thumb.searchParams.set('w', '300');
                    button.style.backgroundImage = `url("${thumb}")`;
                }
                container.append(button);
            }
        }
        for (const button of container.children) {
            const id = button.dataset.id;
            const active = id === this.settings.wallpaper && !this.settings.customWallpaper;
            const name =
                id === 'none'
                    ? I18N.t('popupWallpaperNone')
                    : id.startsWith('gradient')
                      ? I18N.format('gradientName', { n: id.slice(8) })
                      : I18N.t(id);
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
            button.title = name;
            if (id === 'none') button.textContent = name;
        }
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        const settingsBtn = document.getElementById('settingsBtn');
        const settingsModal = document.getElementById('settingsModal');
        const closeBtn = document.getElementById('closeSettings');
        const wallpaperGrid = document.getElementById('wallpaperGrid');
        const customWallpaperUrl = document.getElementById('customWallpaperUrl');
        const applyCustomWallpaper = document.getElementById('applyCustomWallpaper');
        // 打开设置
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => {
                Modal.open(settingsModal, closeBtn);
                this.renderWallpaperGrid();
            });
        }

        // 关闭设置
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                Modal.close(settingsModal);
            });
        }

        // 点击遮罩关闭
        if (settingsModal) {
            settingsModal.addEventListener('click', e => {
                if (e.target === settingsModal) {
                    Modal.close(settingsModal);
                }
            });
        }

        wallpaperGrid?.addEventListener('click', async e => {
            const option = e.target.closest('.wallpaper-option');
            if (option && (await this.change({ wallpaper: option.dataset.id, customWallpaper: '' }))) {
                customWallpaperUrl.value = '';
            }
        });

        applyCustomWallpaper?.addEventListener('click', () => {
            const url = customWallpaperUrl.value.trim();
            if (url) this.change({ customWallpaper: url });
        });

        const fields = {
            themeSelect: 'theme',
            wallpaperShade: 'wallpaperShade',
            clockFormat: 'clockFormat',
            showSeconds: 'showSeconds',
            defaultSearchEngine: 'searchEngine',
            languageSelect: 'language',
            showSidebar: 'showSidebar',
            showClock: 'showClock',
            showSearch: 'showSearch',
        };
        for (const [id, key] of Object.entries(fields)) {
            const input = document.getElementById(id);
            input?.addEventListener('change', () => {
                this.change({ [key]: input.type === 'checkbox' ? input.checked : input.value });
            });
        }

        // 备份与恢复
        BackupReminder.bind();
        BookmarkImport.bind();
        SyncPanel.bind(settingsModal);
        const exportBtn = document.getElementById('exportDataBtn');
        exportBtn?.addEventListener('click', () => this.exportData());

        const importBtn = document.getElementById('importDataBtn');
        const importInput = document.getElementById('importFileInput');
        importBtn?.addEventListener('click', () => importInput?.click());
        importInput?.addEventListener('change', async () => {
            const file = importInput.files?.[0];
            importInput.value = '';
            if (file) await Backup.importData(file, { preview: true });
        });
    },
};
