/**
 * Shortcuts Module - 快捷方式管理
 */

const Shortcuts = {
    shortcuts: [],
    widgets: [],
    contextTarget: null,
    isSaving: false,
    isRendering: false,
    renderPending: false,
    iconLoadGeneration: 0,
    iconCandidateRequestId: 0,
    draggingItem: null,
    weatherCache: new Map(),
    activeAddTab: 'shortcut',
    gridDnDBound: false,
    emojis: {
        common: ['⭐', '🔥', '❤️', '📍', '🏠', '💻', '🎮', '💡', '📌', '📎', '📁', '📦', '🚀', '🛠️', '⚙️', '💬'],
        smileys: ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃', '😺'],
        nature: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐽', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🦟', '🦗', '🕷', '🕸', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍', '🦧', '🐘', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🐃', '🐂', '🐄', '🐎', '🐖', '🐏', '🐑', '🐐', '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈', '🐈‍⬛', '🐓', '🦃', '🦚', '🦜', '🦢', '🦩', '🕊', '🐇', '🦝', '🦨', '🦡', '🦦', '🦥', '🐁', '🐀', '🐿', '🦔'],
        objects: ['⌚', '📱', '📲', '💻', '⌨️', '🖱️', '🖲️', '🕹️', '🗜️', '💽', '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥', '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️', '🎚️', '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋', '🔌', '💡', '🔦', '🕯️', '🧯', '💸', '💵', '💰', '💳', '💎', '⚖️', '🧰', '🔧', '🔨', '⚒️', '🛠️', '⛏️', '🔩', '⚙️', '🧲', '🧨', '🛡️', '🔮', '🧿', '🔭', '🔬', '💊', '💉', '🧬', '🌡️', '🧹', '🧺', '🧻', '🧼', '🧽', '🪣', '🔑', '🗝️', '🚪', '🪑', '🛋️', '🛏️', '🧸', '🖼️', '🛍️', '🛒', '🎁', '🎈', '🎏', '🎀', '🎊', '🎉', '🏮', '🧧', '✉️', '📩', '📨', '📧', '💌', '📥', '📤', '📦', '🏷️', '📁', '📂', '📅', '📆', '🗒️', '🗓️', '📇', '📈', '📉', '📊', '📋', '📌', '📍', '📎', '🖇️', '📏', '📐', '✂️', '🗃️', '🗄️', '🗑️', '🔒', '🔓', '🔏', '🔐', '⛓️', '🪜', '⚗️', '🧪', '🧫', '🛎️', '🧳']
    },

    /**
     * 初始化快捷方式模块
     */
    async init(data) {
        data = data || await Storage.getAll();
        this.shortcuts = data.shortcuts;
        this.widgets = data.widgets || [];
        const changed = this.ensureItemOrder();
        if (changed) {
            await Promise.all([
                Storage.saveShortcuts(this.shortcuts),
                Storage.saveWidgets(this.widgets)
            ]);
        }
        // Ensure DB is ready before render if possible
        if (window.ImageDB) await ImageDB.init();
        await this.render();
        this.bindEvents();
    },

    ensureItemOrder() {
        let changed = false;

        const ensureOrders = (items) => {
            const byCategory = new Map();
            items.forEach(item => {
                const categoryId = item.categoryId || 'home';
                if (!byCategory.has(categoryId)) byCategory.set(categoryId, []);
                byCategory.get(categoryId).push(item);
            });

            for (const list of byCategory.values()) {
                const ordered = list.filter(i => Number.isFinite(i.order));
                const unordered = list.filter(i => !Number.isFinite(i.order));
                if (!unordered.length) continue;

                if (!ordered.length) {
                    list.forEach((item, index) => {
                        item.order = index;
                        changed = true;
                    });
                    continue;
                }

                let next = Math.max(...ordered.map(i => i.order)) + 1;
                unordered.forEach(item => {
                    item.order = next++;
                    changed = true;
                });
            }
        };

        ensureOrders(this.shortcuts);
        ensureOrders(this.widgets);
        return changed;
    },

    /**
     * Helper: Generate consistent cache key for a shortcut
     * 规范化 hostname，确保缓存 key 一致
     */
    getIconCacheKey(shortcut) {
        if (shortcut.icon === 'auto' || !shortcut.icon) {
            try {
                // Ensure valid URL before parsing
                let urlStr = shortcut.url;
                if (!urlStr.startsWith('http')) urlStr = 'https://' + urlStr;
                const u = new URL(urlStr);
                // 规范化：保留原始 hostname（包括 www.）
                // 用户输入的 URL 是什么就用什么
                return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=128`;
            } catch (e) {
                console.warn('[Shortcuts] Invalid URL for key generation:', shortcut.url);
                return null;
            }
        }
        return shortcut.icon; // Custom URL or local-ID
    },

    /**
     * 尝试多种 key 格式查找缓存
     */
    async findCachedIcon(shortcut) {
        if (typeof ImageDB === 'undefined') return null;

        // 确保 ImageDB 已初始化
        await ImageDB.init();

        const primaryKey = this.getIconCacheKey(shortcut);
        if (!primaryKey) return null;

        // 跳过非网络图标
        if (!primaryKey.startsWith('http')) {
            // local- 图标直接查找
            if (primaryKey.startsWith('local-')) {
                const blob = await ImageDB.getImage(primaryKey);
                return blob ? { blob, key: primaryKey } : null;
            }
            return null;
        }

        // 尝试主 key
        let blob = await ImageDB.getImage(primaryKey);
        if (blob) return { blob, key: primaryKey };

        // 尝试添加/移除 www. 前缀
        try {
            const url = new URL(primaryKey);
            const domain = url.searchParams.get('domain');
            if (domain) {
                let altDomain;
                if (domain.startsWith('www.')) {
                    altDomain = domain.substring(4); // 移除 www.
                } else {
                    altDomain = 'www.' + domain; // 添加 www.
                }
                const altKey = `https://www.google.com/s2/favicons?domain=${altDomain}&sz=128`;
                blob = await ImageDB.getImage(altKey);
                if (blob) {
                    console.log(`[Shortcuts] Found cache with alt key: ${altKey}`);
                    return { blob, key: altKey };
                }
            }
        } catch (e) {
            console.warn('[Shortcuts] Error trying alt keys:', e);
        }

        return null;
    },

    /**
     * 获取当前分类的快捷方式
     */
    getCurrentShortcuts() {
        return this.shortcuts
            .filter(s => s.categoryId === Categories.currentCategory)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },

    getCurrentWidgets() {
        return this.widgets
            .filter(w => w.categoryId === Categories.currentCategory)
            .sort((a, b) => {
                const pinnedA = wIsPinned(a) ? 1 : 0;
                const pinnedB = wIsPinned(b) ? 1 : 0;
                if (pinnedA !== pinnedB) return pinnedB - pinnedA;
                return (a.order ?? 0) - (b.order ?? 0);
            });

        function wIsPinned(widget) {
            return widget?.type === 'note' && widget?.data?.pinned === true;
        }
    },

    getCurrentItems() {
        const shortcuts = this.getCurrentShortcuts().map(s => ({ kind: 'shortcut', item: s }));
        const widgets = this.getCurrentWidgets().map(w => ({ kind: 'widget', item: w }));
        const merged = [...shortcuts, ...widgets];
        merged.sort((a, b) => {
            const isPinned = (entry) => entry.kind === 'widget' && entry.item?.type === 'note' && entry.item?.data?.pinned === true;
            const pinnedA = isPinned(a) ? 1 : 0;
            const pinnedB = isPinned(b) ? 1 : 0;
            if (pinnedA !== pinnedB) return pinnedB - pinnedA;
            return (a.item.order ?? 0) - (b.item.order ?? 0);
        });
        return merged;
    },

    /**
     * 获取指定分类的快捷方式数量
     */
    getCountByCategory(categoryId) {
        const shortcuts = this.shortcuts.filter(s => s.categoryId === categoryId).length;
        const widgets = this.widgets.filter(w => w.categoryId === categoryId).length;
        return shortcuts + widgets;
    },

    /**
     * 渲染快捷方式网格（带重入保护：渲染中再次调用则合并为一次补渲染）
     */
    async render() {
        if (this.isRendering) {
            this.renderPending = true;
            return;
        }
        this.isRendering = true;
        try {
            await this.renderNow();
        } finally {
            this.isRendering = false;
            if (this.renderPending) {
                this.renderPending = false;
                this.render();
            }
        }
    },

    async renderNow() {
        const container = document.getElementById('shortcutsGrid');
        if (!container) return;

        const shortcuts = this.getCurrentShortcuts();
        const widgets = this.getCurrentWidgets();
        const items = this.getCurrentItems();

        // 1. Pre-resolve cached icons - 使用 findCachedIcon 尝试多种 key 格式
        const cachedIcons = {};
        let needsSave = false;

        if (window.ImageDB) {
            // 确保 ImageDB 初始化完成
            await ImageDB.init();
            console.log('[Shortcuts] Checking cached icons...');
            await Promise.all(shortcuts.map(async (s) => {
                const cacheKey = this.getIconCacheKey(s);
                if (!cacheKey) return;

                // Skip emojis
                if (!cacheKey.startsWith('http') && !cacheKey.startsWith('local-')) return;

                try {
                    // 使用 findCachedIcon 尝试多种 key
                    const result = await this.findCachedIcon(s);
                    if (result) {
                        const blob = result.blob || result;
                        cachedIcons[s.id] = ImageDB.getObjectUrl(result.key || cacheKey, blob);
                        if (!s.iconCached) {
                            s.iconCached = true;
                            needsSave = true;
                            console.log(`[Shortcuts] Marked ${s.name} as cached`);
                        }
                    } else if (s.iconCached) {
                        s.iconCached = false;
                        needsSave = true;
                        console.log(`[Shortcuts] Cache missing for ${s.name}, cleared flag`);
                    }
                } catch (e) {
                    console.warn('[Shortcuts] Cache check failed for', s.name, e);
                }
            }));

            if (needsSave) {
                await Storage.saveShortcuts(this.shortcuts);
            }
        }

        // 2. Generate HTML with pre-resolved icons
        const itemsHtml = items.map(({ kind, item }) => {
            if (kind === 'shortcut') {
                const shortcut = item;
                const iconHtml = this.getIconHtml(shortcut, cachedIcons[shortcut.id]);
                return `
        <a class="shortcut-card" href="${this.escapeHtml(shortcut.url)}" 
           data-kind="shortcut"
           data-id="${shortcut.id}" title="${this.escapeHtml(shortcut.name)}"
           draggable="true">
          <div class="shortcut-icon" id="icon-${shortcut.id}" data-rendering-finished="false">
            ${iconHtml}
          </div>
          <span class="shortcut-name">${this.escapeHtml(shortcut.name)}</span>
        </a>
      `;
            }

            const widget = item;
            return this.getWidgetCardHtml(widget);
        }).join('');

        const addLabel = window.I18N ? I18N.t('addShortcut') : '添加快捷';
        const addBtnHtml = `
      <div class="shortcut-card btn-add-shortcut" id="addShortcutBtn">
        <div class="shortcut-icon" style="border: 2px dashed rgba(255,255,255,0.2); background: transparent;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="opacity: 0.5;">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </div>
        <span class="shortcut-name">${this.escapeHtml(addLabel)}</span>
      </div>
    `;

        container.innerHTML = itemsHtml + addBtnHtml;

        // 3. Mark as finished rendering to allow secondary cache logic if needed
        container.querySelectorAll('.shortcut-icon').forEach(el => {
            el.dataset.renderingFinished = 'true';
        });

        // Item/grid interactions are bound once in bindEvents()

        // 4. 异步加载未缓存的图标（只在联网时；不 await，渲染锁只保护 DOM 重建，
        //    否则网络请求挂起期间切分类无法渲染）
        if (window.ImageDB && navigator.onLine) {
            this.loadPendingIcons(shortcuts);
        } else if (!navigator.onLine) {
            // 离线时，对未缓存的图标显示文字回退
            for (const shortcut of shortcuts) {
                const iconContainer = document.getElementById(`icon-${shortcut.id}`);
                const img = iconContainer?.querySelector('img');
                if (img && img.dataset.needFetch === 'true') {
                    console.log(`[Shortcuts] Offline, showing fallback for: ${shortcut.name}`);
                    this.showTextFallback(img);
                }
            }
        }

        // 5. Widgets post-render (weather refresh)
        if (navigator.onLine) {
            widgets
                .filter(w => w.type === 'weather')
                .forEach(w => this.maybeRefreshWeather(w));
        }

        Categories.render();
    },

    async reorderInCurrentCategory(dragKind, dragId, targetKind, targetId, isAfter = false) {
        const items = this.getCurrentItems();
        const draggedIndex = items.findIndex(x => x.kind === dragKind && x.item.id === dragId);
        if (draggedIndex === -1) return;

        const dragged = items.splice(draggedIndex, 1)[0];

        let insertIndex = items.length;
        if (targetId) {
            const targetIndex = items.findIndex(x => x.kind === targetKind && x.item.id === targetId);
            if (targetIndex !== -1) insertIndex = targetIndex + (isAfter ? 1 : 0);
        }

        items.splice(insertIndex, 0, dragged);

        // Assign new order in current category (keep pinned notes pinned via sort rules)
        items.forEach((entry, index) => {
            entry.item.order = index;
            if (entry.kind === 'shortcut') {
                const s = this.shortcuts.find(x => x.id === entry.item.id);
                if (s) s.order = index;
            } else {
                const w = this.widgets.find(x => x.id === entry.item.id);
                if (w) w.order = index;
            }
        });

        await Promise.all([
            Storage.saveShortcuts(this.shortcuts),
            Storage.saveWidgets(this.widgets)
        ]);

        await this.render();
    },

    /**
     * 消费当前视图中待加载的网络图标（worker 模式 3 并发）。
     * 每次渲染递增代际计数：新一轮渲染开始后，旧队列剩余任务作废，
     * 避免往已脱离 DOM 的 img 上写以及重复请求。
     */
    loadPendingIcons(shortcuts) {
        const generation = ++this.iconLoadGeneration;
        const queue = [];
        for (const shortcut of shortcuts) {
            const img = document.getElementById(`icon-${shortcut.id}`)?.querySelector('img');
            if (img && img.dataset.needFetch === 'true') {
                queue.push({ shortcut, img });
            }
        }
        if (!queue.length) return;

        const worker = async () => {
            while (queue.length) {
                if (generation !== this.iconLoadGeneration) return;
                const task = queue.shift();
                if (!task) return;
                if (!task.img.isConnected) continue;
                await this.fetchAndApplyIcon(task.shortcut, task.img);
            }
        };

        Promise.all(Array.from({ length: Math.min(3, queue.length) }, () => worker()))
            .then(() => {
                // 队列被新一轮作废时不保存，缓存标记交给新一轮队列结束时统一保存
                if (generation === this.iconLoadGeneration) {
                    return Storage.saveShortcuts(this.shortcuts);
                }
            })
            .catch(e => console.warn('[Shortcuts] Icon load queue failed:', e));
    },

    /**
     * 图标源降级链：目标站自己的 favicon.ico → google favicon → duckduckgo。
     * 国内网络下 google/duckduckgo 源常年不通（每个白等 4 秒超时），
     * 目标站能打开则它自己的 favicon 必然可达，所以排最前。
     * 非 google favicon 的自定义 URL 没有降级链，只返回自身。
     */
    getIconFallbackUrls(primaryUrl) {
        const urls = [primaryUrl];
        try {
            const u = new URL(primaryUrl);
            if (u.hostname === 'www.google.com' && u.pathname === '/s2/favicons') {
                const domain = u.searchParams.get('domain') || '';
                if (!domain) return urls;
                const parts = domain.split('.');
                const base = parts.length > 2 ? parts.slice(-2).join('.') : domain;
                urls.length = 0;
                urls.push(`https://${domain}/favicon.ico`);
                if (base !== domain) {
                    urls.push(`https://${base}/favicon.ico`);
                }
                urls.push(primaryUrl);
                if (base !== domain) {
                    urls.push(`https://www.google.com/s2/favicons?domain=${base}&sz=128`);
                }
                urls.push(`https://icons.duckduckgo.com/ip3/${domain}.ico`);
                if (base !== domain) {
                    urls.push(`https://icons.duckduckgo.com/ip3/${base}.ico`);
                }
            }
        } catch (e) {
            // ignore
        }
        return urls;
    },

    /**
     * 网络加载单个图标并写入缓存：按降级链依次 fetch，成功的 blob 同时用于显示和落库
     * （统一存到主缓存 key 下，下次渲染直接命中），保证"显示成功"必然伴随"已缓存"。
     * 全部失败才把原 URL 交给 <img> 的 error 降级链兜底（如 fetch 受 CORS 限制的非扩展环境）。
     */
    async fetchAndApplyIcon(shortcut, img) {
        const url = img.getAttribute('data-src');
        if (!url) return;

        if (url.startsWith('local-')) {
            // 本地图标应该已经从缓存加载，如果到这里说明缓存丢失
            console.warn(`[Shortcuts] Local icon missing from cache: ${url}`);
            this.showTextFallback(img);
            return;
        }

        if (!ImageDB.isCacheableUrl(url)) {
            img.src = url;
            delete img.dataset.needFetch;
            return;
        }

        const tryApply = async (candidate) => {
            // 超时中断，避免不可达的图标源（如被墙的 google favicon）挂起 worker 几十秒
            const response = await fetch(candidate, { signal: AbortSignal.timeout(4000) });
            if (!response.ok) return false;
            const blob = await response.blob();
            // 防御被劫持网络（如认证门户）返回 200 + HTML 页面污染缓存
            if (!blob.size || blob.type.startsWith('text/')) return false;

            await ImageDB.saveImage(url, blob);
            shortcut.iconCached = true;
            img.src = ImageDB.getObjectUrl(url, blob);
            img.dataset.cached = 'true';
            delete img.dataset.needFetch;

            console.log(`[Shortcuts] Icon fetched and cached: ${shortcut.name} (via ${candidate})`);
            return true;
        };

        for (const candidate of this.getIconFallbackUrls(url)) {
            try {
                if (await tryApply(candidate)) return;
            } catch (e) {
                console.warn(`[Shortcuts] Icon source failed: ${candidate}`, e?.message || e);
            }
        }

        // 兜底：抓站点首页解析 <link rel="icon"> 声明的图标地址
        // （部分站点图标不在 /favicon.ico，如 favicon.png 等非标准路径）
        try {
            const declared = await this.findDeclaredIconUrl(url);
            if (declared && await tryApply(declared)) return;
        } catch (e) {
            console.warn('[Shortcuts] Page icon fallback failed:', e?.message || e);
        }

        // 所有源的 fetch 都失败，交给 <img> 直接加载，失败会走 error 降级链
        img.src = url;
        delete img.dataset.needFetch;
    },

    /**
     * 抓取站点首页 HTML，解析 <link rel=...icon...> 声明的图标 URL（相对路径按页面地址解析）。
     * 仅对 auto 图标（google favicon key）生效；解析不到返回 null。
     */
    async findDeclaredIconUrl(primaryUrl) {
        const u = new URL(primaryUrl);
        if (u.hostname !== 'www.google.com' || u.pathname !== '/s2/favicons') return null;
        const domain = u.searchParams.get('domain');
        if (!domain) return null;

        const pageUrl = `https://${domain}/`;
        const resp = await fetch(pageUrl, { signal: AbortSignal.timeout(4000) });
        if (!resp.ok) return null;
        const html = await resp.text();

        const linkTag = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i);
        if (!linkTag) return null;
        const href = linkTag[0].match(/href=["']([^"']+)["']/i);
        if (!href || !href[1]) return null;

        return new URL(href[1], resp.url || pageUrl).href;
    },

    /**
     * Show text fallback for a failed image
     */
    showTextFallback(img) {
        const parent = img.parentElement;
        if (!parent) return;
        const shortcutId = parent.id.replace('icon-', '');
        const shortcut = this.shortcuts.find(s => s.id === shortcutId);

        if (shortcut) {
            img.style.display = 'none';
            parent.innerHTML = `<span class="emoji">${this.escapeHtml(shortcut.name.charAt(0).toUpperCase())}</span>`;
        }
    },

    /**
     * 获取图标 HTML
     * @param {Object} shortcut - 快捷方式对象
     * @param {string|null} preResolvedUrl - 预解析的 blob URL (来自缓存)
     */
    getIconHtml(shortcut, preResolvedUrl = null) {
        const isCached = !!preResolvedUrl;

        if (shortcut.icon === 'auto' || !shortcut.icon) {
            // 自动 favicon
            const cacheKey = this.getIconCacheKey(shortcut);
            if (isCached) {
                // 有缓存，直接使用 blob URL
                return `<img src="${preResolvedUrl}" data-src="${this.escapeHtml(cacheKey)}" data-cached="true" alt="${this.escapeHtml(shortcut.name)}">`;
            } else {
                // 没有缓存，使用占位符，等待后续异步加载
                // 不直接使用网络 URL，避免离线时报错
                return `<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-src="${this.escapeHtml(cacheKey)}" data-cached="false" data-need-fetch="true" alt="${this.escapeHtml(shortcut.name)}">`;
            }
        } else if (shortcut.icon.startsWith('http')) {
            // 自定义 URL 图标
            if (isCached) {
                return `<img src="${preResolvedUrl}" data-src="${this.escapeHtml(shortcut.icon)}" data-cached="true" alt="${this.escapeHtml(shortcut.name)}">`;
            } else {
                // 没有缓存，使用占位符
                return `<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-src="${this.escapeHtml(shortcut.icon)}" data-cached="false" data-need-fetch="true" alt="${this.escapeHtml(shortcut.name)}">`;
            }
        } else if (shortcut.icon.startsWith('local-')) {
            // 本地上传图标
            if (isCached) {
                return `<img src="${preResolvedUrl}" data-src="${this.escapeHtml(shortcut.icon)}" data-cached="true" alt="${this.escapeHtml(shortcut.name)}">`;
            } else {
                // 本地图标必须从缓存加载，使用占位符
                return `<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-src="${this.escapeHtml(shortcut.icon)}" data-cached="false" data-need-fetch="true" alt="${this.escapeHtml(shortcut.name)}">`;
            }
        } else if (shortcut.icon.startsWith('builtin:')) {
            const url = this.getBuiltinIconUrl(shortcut.icon);
            return `<img src="${this.escapeHtml(url)}" data-src="${this.escapeHtml(shortcut.icon)}" data-cached="true" alt="${this.escapeHtml(shortcut.name)}">`;
        } else {
            // Emoji
            return `<span class="emoji">${this.escapeHtml(shortcut.icon)}</span>`;
        }
    },

    getBuiltinIconUrl(icon) {
        const id = String(icon || '').replace(/^builtin:/, '').trim();
        const rel = `images/builtin/${encodeURIComponent(id)}.svg`;
        try {
            if (typeof chrome !== 'undefined' && chrome?.runtime?.getURL) {
                return chrome.runtime.getURL(rel);
            }
        } catch (e) {
            // ignore
        }
        return rel;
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

        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'todo-inline-input';
        input.maxLength = 200;
        input.placeholder = scope === 'week'
            ? t('todoAddWeekTitle', '添加本周待办')
            : t('todoAddTodayTitle', '添加今天待办');
        group.appendChild(input);
        input.focus();

        let finished = false;
        const finish = (commit) => {
            if (finished) return;
            finished = true;
            const text = input.value.trim();
            input.remove();
            if (!commit || !text) return;

            if (!widget.data) widget.data = { items: [] };
            if (!Array.isArray(widget.data.items)) widget.data.items = [];
            widget.data.items.push({
                id: Storage.generateId(),
                text,
                done: false,
                scope
            });
            Storage.saveWidgets(this.widgets).then(() => this.updateWidgetCard(widget));
        };

        input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                finish(true);
            } else if (e.key === 'Escape') {
                finish(false);
            }
        });
        input.addEventListener('blur', () => finish(false));
        // 阻止点击输入框冒泡成卡片点击（会打开小组件编辑弹窗）
        input.addEventListener('click', (e) => e.stopPropagation());
    },

    getWidgetCardHtml(widget) {
        const display = this.getWidgetDisplayV2(widget);
        const size = (widget?.size === '4' || widget?.size === 4) ? '4' : '8';

        return `
        <div class="shortcut-card widget-card widget-size-${size}"
             data-kind="widget"
             data-type="${this.escapeHtml(widget.type || '')}"
             data-id="${this.escapeHtml(widget.id)}"
             title="${this.escapeHtml(display.title)}"
             draggable="true">
          <div class="widget-header">
            <div class="widget-title">${this.escapeHtml(display.title)}</div>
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
        if (next) card.replaceWith(next);
    },

    getWidgetDisplayV2(widget) {
        const type = widget?.type || 'note';
        const title = widget?.title || this.getDefaultWidgetTitle(type);
        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;

        if (type === 'todo') {
            const items = Array.isArray(widget?.data?.items) ? widget.data.items : [];
            const today = items.filter(i => i.scope !== 'week');
            const week = items.filter(i => i.scope === 'week');
            const countLine = `${t('todoToday', '今天')} ${today.filter(i => i.done).length}/${today.length} · ${t('todoWeek', '本周')} ${week.filter(i => i.done).length}/${week.length}`;

            const renderTodoItem = (item) => {
                const checked = item.done ? 'checked' : '';
                return `<label class="todo-item"><input type="checkbox" class="widget-todo-toggle" data-widget="${this.escapeHtml(widget.id)}" data-item="${this.escapeHtml(item.id)}" ${checked}><span>${this.escapeHtml(item.text || '')}</span></label>`;
            };

            return {
                title,
                badgeHtml: '✅',
                bodyHtml: `
                    <div class="todo-count">${this.escapeHtml(countLine)}</div>
                    <div class="todo-list">
                      <div class="todo-group" data-scope="today">
                        <div class="todo-title">${this.escapeHtml(t('todoToday', '今天'))}</div>
                        ${today.slice(0, 4).map(renderTodoItem).join('') || `<div class="todo-empty">${this.escapeHtml(t('todoNone', '暂无'))}</div>`}
                      </div>
                      <div class="todo-group" data-scope="week">
                        <div class="todo-title">${this.escapeHtml(t('todoWeek', '本周'))}</div>
                        ${week.slice(0, 4).map(renderTodoItem).join('') || `<div class="todo-empty">${this.escapeHtml(t('todoNone', '暂无'))}</div>`}
                      </div>
                    </div>
                    <div class="todo-actions">
                      <button class="widget-action widget-todo-add" data-id="${this.escapeHtml(widget.id)}" data-scope="today" title="${this.escapeHtml(t('todoAddTodayTitle', '添加今天待办'))}">${this.escapeHtml(t('todoAddTodayButton', '+今天'))}</button>
                      <button class="widget-action widget-todo-add" data-id="${this.escapeHtml(widget.id)}" data-scope="week" title="${this.escapeHtml(t('todoAddWeekTitle', '添加本周待办'))}">${this.escapeHtml(t('todoAddWeekButton', '+本周'))}</button>
                    </div>
                `
            };
        }

        if (type === 'calendar') {
            const now = new Date();
            const year = now.getFullYear();
            const monthIndex = now.getMonth();
            const today = now.getDate();

            const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
            const firstDay = new Date(year, monthIndex, 1).getDay();
            const weekHeaders = window.I18N ? I18N.weekHeaders() : ['日', '一', '二', '三', '四', '五', '六'];

            const cells = [];
            for (let i = 0; i < firstDay; i++) cells.push('');
            for (let d = 1; d <= daysInMonth; d++) cells.push(String(d));
            while (cells.length % 7 !== 0) cells.push('');

            const gridHtml = `
              <div class="cal-grid">
                ${weekHeaders.map(w => `<div class="cal-head">${w}</div>`).join('')}
                ${cells.map(v => {
                    if (!v) return `<div class="cal-cell empty"></div>`;
                    const isToday = Number(v) === today;
                    return `<div class="cal-cell ${isToday ? 'today' : ''}">${v}</div>`;
                }).join('')}
              </div>
            `;

            return {
                title,
                badgeHtml: '📅',
                bodyHtml: `
                  <div class="cal-meta">${this.escapeHtml(now.toLocaleDateString(window.I18N ? I18N.locale() : 'zh-CN', { year: 'numeric', month: 'long' }))}</div>
                  ${gridHtml}
                `
            };
        }

        if (type === 'weather') {
            const city = (widget?.data?.city || '').trim();
            const last = widget?.data?.last;
            const lastFetched = widget?.data?.lastFetched;
            const ageMin = Number.isFinite(lastFetched) ? Math.floor((Date.now() - lastFetched) / 60000) : null;
            const ageStr = ageMin === null ? '' : (window.I18N ? I18N.format('minutesAgo', { minutes: ageMin }) : `${ageMin} 分钟前`);

            if (last && typeof last.temp === 'number') {
                return {
                    title,
                    badgeHtml: '🌦️',
                    bodyHtml: `
                      <div class="wx-row">
                        <div class="wx-city">${this.escapeHtml(city || t('weatherLabel', '天气'))}</div>
                        <button class="widget-action widget-weather-refresh" data-id="${this.escapeHtml(widget.id)}" title="${this.escapeHtml(t('weatherRefresh', '刷新'))}">${this.escapeHtml(t('weatherRefresh', '刷新'))}</button>
                      </div>
                      <div class="wx-temp">${last.temp}<span class="wx-unit">°C</span></div>
                      <div class="wx-meta">${this.escapeHtml(ageStr)}</div>
                    `
                };
            }

            return {
                title,
                badgeHtml: '🌦️',
                bodyHtml: `
                  <div class="wx-row">
                    <div class="wx-city">${this.escapeHtml(city || t('weatherNotSetCity', '未设置城市'))}</div>
                    <button class="widget-action widget-weather-refresh" data-id="${this.escapeHtml(widget.id)}" title="${this.escapeHtml(t('weatherRefresh', '刷新'))}">${this.escapeHtml(t('weatherGet', '获取'))}</button>
                  </div>
                  <div class="wx-meta">${this.escapeHtml(t('weatherHint', '请输入城市后点击保存，再点获取'))}</div>
                `
            };
        }

        const pinned = widget?.data?.pinned === true;
        const content = typeof widget?.data?.content === 'string' ? widget.data.content : '';
        return {
            title,
            badgeHtml: pinned ? '📌' : '📝',
            bodyHtml: `<div class="note-content">${content.trim() ? this.renderSimpleMarkdown(content.trim()) : `<span class="note-placeholder">${this.escapeHtml(t('noteClickToEditContent', '点击编辑内容...'))}</span>`}</div>`
        };
    },

    getDefaultWidgetTitle(type) {
        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;
        if (type === 'todo') return t('widgetDefaultTodo', '待办');
        if (type === 'calendar') return t('widgetDefaultCalendar', '日历');
        if (type === 'weather') return t('widgetDefaultWeather', '天气');
        return t('widgetDefaultNote', '便签');
    },

    getNextOrderForCategory(categoryId) {
        const orders = [];
        this.shortcuts.forEach(s => {
            if (s.categoryId === categoryId && Number.isFinite(s.order)) orders.push(s.order);
        });
        this.widgets.forEach(w => {
            if (w.categoryId === categoryId && Number.isFinite(w.order)) orders.push(w.order);
        });
        if (!orders.length) return 0;
        return Math.max(...orders) + 1;
    },

    renderSimpleMarkdown(text) {
        const escaped = this.escapeHtml(text || '');
        return escaped
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(/\n/g, '<br>');
    },

    async maybeRefreshWeather(widget, force = false) {
        if (!widget || widget.type !== 'weather') return;
        const city = (widget?.data?.city || '').trim();
        if (!city) return;

        if (!widget.data) widget.data = {};
        const lastFetched = widget.data.lastFetched;
        const isFresh = Number.isFinite(lastFetched) && (Date.now() - lastFetched) < 30 * 60 * 1000;
        if (!force && isFresh) return;

        const cached = this.weatherCache.get(city);
        if (!force && cached && (Date.now() - cached.fetchedAt) < 30 * 60 * 1000) {
            widget.data.last = cached.last;
            widget.data.lastFetched = cached.fetchedAt;
            await Storage.saveWidgets(this.widgets);
            this.updateWidgetCard(widget);
            return;
        }

        try {
            const weather = await this.fetchWeatherByCity(city);
            if (!weather) return;

            widget.data.last = weather.last;
            widget.data.lastFetched = weather.fetchedAt;
            this.weatherCache.set(city, weather);

            await Storage.saveWidgets(this.widgets);
            this.updateWidgetCard(widget);
        } catch (e) {
            console.warn('[Widgets] Weather fetch failed:', e?.message || e);
        }
    },

    async fetchWeatherByCity(city) {
        const timeoutFetchJson = async (url, timeoutMs = 4000) => {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
            try {
                const res = await fetch(url, { signal: controller.signal });
                if (!res.ok) return null;
                return await res.json();
            } finally {
                clearTimeout(timeoutId);
            }
        };

        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`;
        const geo = await timeoutFetchJson(geoUrl, 4000);
        const first = geo?.results?.[0];
        if (!first) return null;

        const lat = first.latitude;
        const lon = first.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

        const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
        const wx = await timeoutFetchJson(wxUrl, 4000);
        const temp = wx?.current?.temperature_2m;
        const code = wx?.current?.weather_code;
        if (!Number.isFinite(temp)) return null;

        const fetchedAt = Date.now();
        return {
            fetchedAt,
            last: { temp: Math.round(temp), code: Number.isFinite(code) ? code : null }
        };
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        const getEl = (id) => document.getElementById(id);
        const container = getEl('shortcutsGrid');
        const closeBtn = getEl('closeShortcutModal');
        const cancelBtn = getEl('cancelShortcut');
        const saveBtn = getEl('saveShortcut');
        const modalTitle = getEl('shortcutModalTitle');
        const addTabShortcut = getEl('addTabShortcut');
        const addTabWidget = getEl('addTabWidget');
        const widgetType = getEl('widgetType');
        const widgetTitle = getEl('widgetTitle');
        const iconOptions = document.querySelectorAll('.icon-option');
        const iconInput = getEl('shortcutIcon');
        const emojiPicker = getEl('emojiPicker');
        const shortcutUrlInput = getEl('shortcutUrl');
        const iconCandidates = getEl('iconCandidates');
        const iconUploadInput = getEl('iconUploadInput');
        const uploadPreview = getEl('uploadPreview');

        addTabShortcut?.addEventListener('click', () => {
            this.setAddItemTab('shortcut');
            if (modalTitle) modalTitle.textContent = window.I18N ? I18N.t('addShortcutTitle') : '添加快捷方式';
            getEl('shortcutName')?.focus();
        });

        addTabWidget?.addEventListener('click', () => {
            this.setAddItemTab('widget');
            if (modalTitle) modalTitle.textContent = window.I18N ? I18N.t('addWidgetTitle') : '添加小组件';
            widgetTitle?.focus();
        });

        widgetType?.addEventListener('change', () => {
            this.updateWidgetFieldVisibility(widgetType.value);
            if (this.activeAddTab === 'widget' && widgetTitle && !widgetTitle.value.trim()) {
                widgetTitle.value = this.getDefaultWidgetTitle(widgetType.value);
            }
        });

        // Icon options switching
        iconOptions.forEach(option => {
            option.addEventListener('click', () => {
                iconOptions.forEach(opt => opt.classList.remove('active'));
                option.classList.add('active');

                const type = option.getAttribute('data-type');
                iconInput.style.display = (type === 'custom' || type === 'emoji') ? 'block' : 'none';
                emojiPicker.style.display = (type === 'emoji') ? 'block' : 'none';

                if (type === 'upload') {
                    iconUploadInput.click();
                } else {
                    uploadPreview.style.display = 'none';
                }

                if (type === 'auto') {
                    iconInput.placeholder = '';
                    const url = shortcutUrlInput.value.trim();
                    if (url) this.updateIconCandidates(url);
                } else if (type === 'custom') {
                    iconInput.placeholder = window.I18N ? I18N.t('iconPlaceholderUrl') : '输入图片 URL...';
                    iconCandidates.style.display = 'none';
                } else if (type === 'emoji') {
                    iconInput.placeholder = window.I18N ? I18N.t('iconPlaceholderEmoji') : '输入或选择表情符号...';
                    this.renderEmojiGrid('common');
                    iconCandidates.style.display = 'none';
                } else {
                    iconCandidates.style.display = 'none';
                }
            });
        });

        // URL input change to trigger icon candidates
        shortcutUrlInput?.addEventListener('blur', (e) => {
            const activeOption = document.querySelector('.icon-option.active');
            if (activeOption && activeOption.dataset.type === 'auto') {
                const url = e.target.value.trim();
                if (url) this.updateIconCandidates(url);
            }
        });

        // Icon candidate selection
        iconCandidates?.addEventListener('click', (e) => {
            const candidate = e.target.closest('.icon-candidate');
            if (candidate) {
                document.querySelectorAll('.icon-candidate').forEach(c => c.classList.remove('active'));
                candidate.classList.add('active');
                iconInput.value = candidate.dataset.url;
            }
        });

        // File upload handling
        const uploadInput = iconUploadInput;
        const previewImg = uploadPreview?.querySelector('img');

        const removeUpload = getEl('removeUpload');

        uploadInput?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    if (previewImg) previewImg.src = event.target.result;
                    if (uploadPreview) uploadPreview.style.display = 'flex';
                };
                reader.readAsDataURL(file);
            }
        });

        removeUpload?.addEventListener('click', () => {
            if (uploadInput) uploadInput.value = '';
            if (uploadPreview) uploadPreview.style.display = 'none';
            if (previewImg) previewImg.src = '';
        });

        // Emoji category switching
        const emojiCatBtns = document.querySelectorAll('.emoji-cat-btn');
        emojiCatBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                emojiCatBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.renderEmojiGrid(btn.getAttribute('data-cat'));
            });
        });

        // Emoji selection via delegation
        const emojiGrid = getEl('emojiGrid');
        emojiGrid?.addEventListener('click', (e) => {
            const item = e.target.closest('.emoji-item');
            if (item) {
                iconInput.value = item.textContent;
            }
        });

        // Open Add Modal use delegation
        container?.addEventListener('click', (e) => {
            const todoAdd = e.target.closest('.widget-todo-add');
            if (todoAdd) {
                e.preventDefault();
                e.stopPropagation();

                const widget = this.widgets.find(w => w.id === todoAdd.dataset.id);
                if (!widget || widget.type !== 'todo') return;

                const scope = todoAdd.dataset.scope === 'week' ? 'week' : 'today';
                this.showTodoInlineInput(todoAdd, widget, scope);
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

            if (e.target.closest('.widget-todo-toggle')) {
                return;
            }

            const widgetCard = e.target.closest('.widget-card');
            if (widgetCard && !e.target.closest('a')) {
                const id = widgetCard.dataset.id;
                if (id) this.showModal({ kind: 'widget', id });
                return;
            }

            const addBtn = e.target.closest('#addShortcutBtn');
            if (addBtn) {
                this.showModal();
            }
        });

        container?.addEventListener('change', (e) => {
            const checkbox = e.target.closest('.widget-todo-toggle');
            if (!checkbox) return;

            const widgetId = checkbox.dataset.widget;
            const itemId = checkbox.dataset.item;
            const widget = this.widgets.find(w => w.id === widgetId);
            if (!widget || widget.type !== 'todo' || !Array.isArray(widget.data?.items)) return;

            const item = widget.data.items.find(i => i.id === itemId);
            if (!item) return;
            item.done = checkbox.checked;

            Storage.saveWidgets(this.widgets).then(() => this.updateWidgetCard(widget));
        });

        // Close Modal
        closeBtn?.addEventListener('click', () => this.hideModal());
        cancelBtn?.addEventListener('click', () => this.hideModal());

        // Save
        saveBtn?.addEventListener('click', () => {
            if (this.activeAddTab === 'widget') {
                this.saveWidget();
            } else {
                this.save();
            }
        });

        // Context Menu
        if (container) {
            container.addEventListener('contextmenu', (e) => {
                const card = e.target.closest('.shortcut-card:not(.btn-add-shortcut)');
                if (card) {
                    e.preventDefault();
                    this.contextTarget = {
                        type: (card.dataset.kind === 'widget') ? 'widget' : 'shortcut',
                        id: card.dataset.id
                    };
                    App.showContextMenu(e.clientX, e.clientY);
                }
            });
        }

        // Grid drag & drop + image error handling (bind once)
        if (container && !this.gridDnDBound) {
            this.gridDnDBound = true;
            let dragOverCard = null;

            // Capture image load errors from dynamic DOM (error doesn't bubble)
            container.addEventListener('error', (e) => {
                const target = e.target;
                if (!target || target.tagName !== 'IMG') return;
                if (!target.closest('.shortcut-icon')) return;

                const src = target.src;

                // If it's a blob URL, it means the local storage failed to load a valid image
                if (src.startsWith('blob:')) {
                    this.showTextFallback(target);
                    return;
                }

                try {
                    const iconUrl = new URL(src);
                    let hostname = '';

                    const getBaseDomain = (host) => {
                        const parts = host.split('.');
                        if (parts.length > 2) return parts.slice(-2).join('.');
                        return host;
                    };

                    if (src.includes('google.com') && src.includes('sz=128')) {
                        hostname = iconUrl.searchParams.get('domain');
                        const baseDomain = getBaseDomain(hostname);
                        if (hostname && baseDomain !== hostname) {
                            target.src = `https://www.google.com/s2/favicons?domain=${baseDomain}&sz=128`;
                            return;
                        }
                        target.src = `https://icons.duckduckgo.com/ip3/${hostname}.ico`;
                        return;
                    }

                    if (src.includes('duckduckgo.com')) {
                        const pathParts = iconUrl.pathname.split('/');
                        hostname = pathParts[pathParts.length - 1].replace('.ico', '');
                        const baseDomain = getBaseDomain(hostname);
                        if (hostname && baseDomain !== hostname) {
                            target.src = `https://icons.duckduckgo.com/ip3/${baseDomain}.ico`;
                            return;
                        }
                    }
                } catch (err) { }

                this.showTextFallback(target);
            }, true);

            // Persist whatever icon finally loaded (including error-fallback URLs)
            // under the shortcut's cache key, so next open hits the cache
            container.addEventListener('load', (e) => {
                const target = e.target;
                if (!target || target.tagName !== 'IMG') return;
                if (!target.closest('.shortcut-icon')) return;
                if (target.dataset.cached === 'true') return;

                const src = target.src;
                const cacheKey = target.dataset.src;
                if (!src.startsWith('http') || !cacheKey) return;
                if (!window.ImageDB || !ImageDB.isCacheableUrl(cacheKey)) return;

                target.dataset.cached = 'true';
                fetch(src)
                    .then(r => r.ok ? r.blob() : Promise.reject(new Error(`status ${r.status}`)))
                    .then(blob => ImageDB.saveImage(cacheKey, blob))
                    .catch(err => {
                        target.dataset.cached = 'false';
                        console.warn('[Shortcuts] Failed to cache loaded icon:', err);
                    });
            }, true);

            container.addEventListener('dragstart', (e) => {
                const card = e.target.closest('.shortcut-card:not(.btn-add-shortcut)');
                if (!card) return;

                const kind = card.getAttribute('data-kind') || 'shortcut';
                const id = card.getAttribute('data-id');
                this.draggingItem = { kind, id };

                if (kind === 'shortcut') {
                    e.dataTransfer.setData('shortcutId', id);
                }
                e.dataTransfer.setData('mytabItem', JSON.stringify({ kind, id }));

                card.classList.add('dragging');
                setTimeout(() => card.style.opacity = '0.5', 0);
            });

            container.addEventListener('dragend', () => {
                const card = container.querySelector('.shortcut-card.dragging');
                if (card) {
                    card.classList.remove('dragging');
                    card.style.opacity = '1';
                }
                this.draggingItem = null;

                document.querySelectorAll('.category-item').forEach(item => {
                    item.classList.remove('drag-over');
                });
                container.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
                dragOverCard = null;
            });

            container.addEventListener('dragover', (e) => {
                if (!this.draggingItem) return;
                e.preventDefault();

                const card = e.target.closest('.shortcut-card:not(.btn-add-shortcut)');
                if (!card) {
                    if (dragOverCard) {
                        dragOverCard.classList.remove('drag-over');
                        dragOverCard = null;
                    }
                    return;
                }

                if (dragOverCard && dragOverCard !== card) {
                    dragOverCard.classList.remove('drag-over');
                }
                card.classList.add('drag-over');
                dragOverCard = card;
            });

            container.addEventListener('dragleave', (e) => {
                if (!this.draggingItem) return;
                const related = e.relatedTarget;
                if (related && container.contains(related)) return;
                if (dragOverCard) {
                    dragOverCard.classList.remove('drag-over');
                    dragOverCard = null;
                }
            });

            container.addEventListener('drop', async (e) => {
                const raw = e.dataTransfer?.getData('mytabItem');
                if (!raw) return;
                e.preventDefault();

                let dragged;
                try { dragged = JSON.parse(raw); } catch (err) { return; }
                if (!dragged?.id) return;

                const card = e.target.closest('.shortcut-card:not(.btn-add-shortcut)');
                if (!card) {
                    await this.reorderInCurrentCategory(dragged.kind, dragged.id, null, null);
                    return;
                }

                card.classList.remove('drag-over');
                if (dragOverCard === card) dragOverCard = null;

                const targetKind = card.getAttribute('data-kind') || 'shortcut';
                const targetId = card.getAttribute('data-id');
                if (!targetId) return;

                const rect = card.getBoundingClientRect();
                const midX = rect.left + rect.width / 2;
                const midY = rect.top + rect.height / 2;
                const dx = e.clientX - midX;
                const dy = e.clientY - midY;
                const useX = Math.abs(dx) > Math.abs(dy);
                const isAfter = useX ? (e.clientX > midX) : (e.clientY > midY);

                await this.reorderInCurrentCategory(dragged.kind, dragged.id, targetKind, targetId, isAfter);
            });
        }
    },

    /**
     * 渲染表情网格
     */
    renderEmojiGrid(category) {
        const getEl = (id) => document.getElementById(id);
        const grid = getEl('emojiGrid');
        if (!grid) return;

        const emojis = this.emojis[category] || [];
        grid.innerHTML = emojis.map(emoji => `
            <div class="emoji-item">${emoji}</div>
        `).join('');
    },

    /**
     * 保存快捷方式
     */
    async save() {
        if (this.isSaving) return;

        const getEl = (id) => document.getElementById(id);
        const idInput = getEl('editShortcutId');
        const nameInput = getEl('shortcutName');
        const urlInput = getEl('shortcutUrl');
        const iconInput = getEl('shortcutIcon');
        const uploadInput = getEl('iconUploadInput');
        const saveBtn = getEl('saveShortcut');

        this.isSaving = true;
        if (saveBtn) saveBtn.disabled = true;

        try {
            const name = nameInput.value.trim();
            let url = urlInput.value.trim();
            const activeOption = document.querySelector('.icon-option.active');
            const type = activeOption ? activeOption.dataset.type : 'auto';

            let icon = iconInput.value.trim();
            if (type === 'auto' && !icon) icon = 'auto';

            if (!name) {
                nameInput.focus();
                return;
            }

            if (!url) {
                urlInput.focus();
                return;
            }

            if (!url.startsWith('http://') && !url.startsWith('https://')) {
                url = 'https://' + url;
            }

            let iconCached = type === 'upload' || (type === 'auto' && icon && icon !== 'auto');

            if (type === 'upload' && uploadInput?.files[0]) {
                const file = uploadInput.files[0];
                console.log(`[Shortcuts] User selected file to upload: ${file.name}, size: ${file.size}, type: ${file.type}`);
                const iconId = `local-${Date.now()}`;
                try {
                    await ImageDB.saveImage(iconId, file);
                    console.log(`[Shortcuts] Saved local icon as ${iconId}`);
                    icon = iconId;
                } catch (e) {
                    console.error('[Shortcuts] Failed to save local icon:', e);
                    alert(window.I18N ? I18N.t('saveImageFailed') : '保存图片失败，请重试');
                    return;
                }
            } else if (type === 'upload') {
                const id = idInput.value;
                if (id) {
                    const existing = this.shortcuts.find(s => s.id === id);
                    if (existing && existing.icon.startsWith('local-')) {
                        icon = existing.icon;
                    }
                }
            }

            if (type === 'emoji') iconCached = true;

            if (idInput.value) {
                const index = this.shortcuts.findIndex(s => s.id === idInput.value);
                if (index !== -1) {
                    const existing = this.shortcuts[index];
                    const oldIcon = existing.icon;
                    if (oldIcon.startsWith('local-') && oldIcon !== icon) {
                        ImageDB.deleteImage(oldIcon).catch(console.error);
                    }

                    if ((type === 'auto' || type === 'custom') && oldIcon === icon && existing.url === url) {
                        iconCached = existing.iconCached === true;
                    }

                    existing.name = name;
                    existing.url = url;
                    existing.icon = icon;
                    existing.iconCached = iconCached;
                }
            } else {
                const order = this.getNextOrderForCategory(Categories.currentCategory);
                this.shortcuts.push({
                    id: Storage.generateId(),
                    name,
                    url,
                    icon,
                    iconCached,
                    order,
                    categoryId: Categories.currentCategory
                });
            }

            await Storage.saveShortcuts(this.shortcuts);
            this.render();
            this.hideModal();
        } finally {
            this.isSaving = false;
            if (saveBtn) saveBtn.disabled = false;
        }
    },

    /**
     * 编辑快捷方式
     */
    edit(id) {
        this.showModal(id);
    },

    /**
     * 删除快捷方式
     */
    async delete(id) {
        const shortcut = this.shortcuts.find(s => s.id === id);
        const msg = window.I18N ? I18N.format('confirmDeleteShortcut', { name: shortcut?.name || '' }) : `确定要删除 "${shortcut?.name}" 吗？`;
        if (confirm(msg)) {
            this.shortcuts = this.shortcuts.filter(s => s.id !== id);
            await Storage.saveShortcuts(this.shortcuts);
            this.render();
        }
    },

    async deleteWidget(id) {
        const widget = this.widgets.find(w => w.id === id);
        const widgetName = widget?.title || (window.I18N ? I18N.t('widgetDefaultNote') : '小组件');
        const msg = window.I18N ? I18N.format('confirmDeleteWidget', { name: widgetName }) : `确定要删除 "${widget?.title || '小组件'}" 吗？`;
        if (confirm(msg)) {
            this.widgets = this.widgets.filter(w => w.id !== id);
            await Storage.saveWidgets(this.widgets);
            this.render();
        }
    },

    editWidget(id) {
        this.showModal({ kind: 'widget', id });
    },

    async saveWidget() {
        if (this.isSaving) return;

        const idInput = document.getElementById('editWidgetId');
        const typeEl = document.getElementById('widgetType');
        const sizeEl = document.getElementById('widgetSize');
        const titleEl = document.getElementById('widgetTitle');
        const noteEl = document.getElementById('widgetNoteContent');
        const notePinnedEl = document.getElementById('widgetNotePinned');
        const cityEl = document.getElementById('widgetWeatherCity');
        const saveBtn = document.getElementById('saveShortcut');

        this.isSaving = true;
        if (saveBtn) saveBtn.disabled = true;

        try {
            const type = typeEl?.value || 'note';
            const size = (sizeEl?.value === '4') ? '4' : '8';
            const title = (titleEl?.value || '').trim() || this.getDefaultWidgetTitle(type);

            let data = {};
            if (type === 'note') {
                data = {
                    content: noteEl?.value || '',
                    pinned: notePinnedEl?.checked === true
                };
            } else if (type === 'todo') {
                data = { items: [] };
            } else if (type === 'calendar') {
                data = {};
            } else if (type === 'weather') {
                const city = (cityEl?.value || '').trim();
                if (!city) {
                    alert(window.I18N ? I18N.t('fillCityFirst') : '请先填写城市');
                    cityEl?.focus();
                    return;
                }
                data = {
                    city,
                    last: null,
                    lastFetched: null
                };
            }

            if (idInput?.value) {
                const index = this.widgets.findIndex(w => w.id === idInput.value);
                if (index !== -1) {
                    const existing = this.widgets[index];

                    if (existing.type === type) {
                        if (type === 'todo' || type === 'calendar') {
                            data = existing.data || data;
                        }
                        if (type === 'weather') {
                            const nextCity = data.city || '';
                            const oldCity = existing.data?.city || '';
                            data.last = existing.data?.last || null;
                            data.lastFetched = existing.data?.lastFetched || null;
                            if (nextCity && oldCity && nextCity !== oldCity) {
                                data.last = null;
                                data.lastFetched = null;
                            }
                        }
                    }

                    existing.type = type;
                    existing.size = size;
                    existing.title = title;
                    existing.data = data;
                }
            } else {
                const order = this.getNextOrderForCategory(Categories.currentCategory);
                this.widgets.push({
                    id: Storage.generateId(),
                    type,
                    size,
                    title,
                    data,
                    order,
                    categoryId: Categories.currentCategory
                });
            }

            await Storage.saveWidgets(this.widgets);
            await this.render();
            this.hideModal();

            // Best-effort: auto refresh weather after creation
            if (type === 'weather') {
                const widget = this.widgets.find(w => w.id === (idInput?.value || this.widgets[this.widgets.length - 1]?.id));
                if (widget) this.maybeRefreshWeather(widget, true);
            }
        } finally {
            this.isSaving = false;
            if (saveBtn) saveBtn.disabled = false;
        }
    },

    async moveWidgetToCategory(widgetId, categoryId) {
        const index = this.widgets.findIndex(w => w.id === widgetId);
        if (index === -1) return;
        if (this.widgets[index].categoryId === categoryId) return;

        this.widgets[index].categoryId = categoryId;
        this.widgets[index].order = this.getNextOrderForCategory(categoryId);
        await Storage.saveWidgets(this.widgets);

        this.render();
        Categories.render();
    },

    async moveCategoryItemsToHome(categoryId) {
        let changed = false;
        this.shortcuts.forEach(s => {
            if (s.categoryId === categoryId) {
                s.categoryId = 'home';
                changed = true;
            }
        });
        this.widgets.forEach(w => {
            if (w.categoryId === categoryId) {
                w.categoryId = 'home';
                changed = true;
            }
        });
        if (!changed) return;
        await Promise.all([
            Storage.saveShortcuts(this.shortcuts),
            Storage.saveWidgets(this.widgets)
        ]);
    },

    /**
     * 显示模态框
     */
    showModal(arg = null) {
        const getEl = (id) => document.getElementById(id);
        const modal = getEl('shortcutModal');
        const title = getEl('shortcutModalTitle');
        const nameInput = getEl('shortcutName');
        const urlInput = getEl('shortcutUrl');
        const iconInput = getEl('shortcutIcon');
        const idInput = getEl('editShortcutId');
        const iconOptions = document.querySelectorAll('.icon-option');
        const emojiPicker = getEl('emojiPicker');

        const uploadInput = getEl('iconUploadInput');
        const uploadPreview = getEl('uploadPreview');
        const previewImg = uploadPreview?.querySelector('img');

        const widgetIdInput = getEl('editWidgetId');
        const widgetType = getEl('widgetType');
        const widgetSize = getEl('widgetSize');
        const widgetTitle = getEl('widgetTitle');
        const widgetNote = getEl('widgetNoteContent');
        const widgetPinned = getEl('widgetNotePinned');
        const widgetCity = getEl('widgetWeatherCity');

        let kind = 'shortcut';
        let id = arg;
        if (arg && typeof arg === 'object') {
            kind = arg.kind || 'shortcut';
            id = arg.id || null;
        }

        this.setAddItemTab(kind === 'widget' ? 'widget' : 'shortcut');

        // reset widget form
        if (widgetIdInput) widgetIdInput.value = '';
        if (widgetType) widgetType.value = 'note';
        if (widgetSize) widgetSize.value = '8';
        if (widgetTitle) widgetTitle.value = '';
        if (widgetNote) widgetNote.value = '';
        if (widgetPinned) widgetPinned.checked = false;
        if (widgetCity) widgetCity.value = '';
        this.updateWidgetFieldVisibility('note');

        nameInput.value = '';
        urlInput.value = '';
        iconInput.value = '';
        idInput.value = '';
        if (uploadInput) uploadInput.value = '';
        if (uploadPreview) uploadPreview.style.display = 'none';
        if (previewImg) previewImg.src = '';

        iconOptions.forEach(opt => opt.classList.remove('active'));
        document.querySelector('.icon-option[data-type="auto"]').classList.add('active');
        iconInput.style.display = 'none';
        emojiPicker.style.display = 'none';

        // Clear icon candidates from previous dialog
        const iconCandidates = getEl('iconCandidates');
        if (iconCandidates) {
            iconCandidates.innerHTML = '';
            iconCandidates.style.display = 'none';
        }

        if (kind === 'widget') {
            if (id) {
                const widget = this.widgets.find(w => w.id === id);
                if (widget) {
                    title.textContent = window.I18N ? I18N.t('editWidgetTitle') : '编辑小组件';
                    if (widgetIdInput) widgetIdInput.value = widget.id;
                    if (widgetType) widgetType.value = widget.type || 'note';
                    if (widgetSize) widgetSize.value = (widget.size === '4' || widget.size === 4) ? '4' : '8';
                    if (widgetTitle) widgetTitle.value = widget.title || this.getDefaultWidgetTitle(widget.type);

                    this.updateWidgetFieldVisibility(widget.type || 'note');
                    if (widget.type === 'note') {
                        if (widgetNote) widgetNote.value = widget.data?.content || '';
                        if (widgetPinned) widgetPinned.checked = widget.data?.pinned === true;
                    } else if (widget.type === 'weather') {
                        if (widgetCity) widgetCity.value = widget.data?.city || '';
                    }
                }
            } else {
                title.textContent = window.I18N ? I18N.t('addWidgetTitle') : '添加小组件';
                if (widgetTitle && widgetType) widgetTitle.value = this.getDefaultWidgetTitle(widgetType.value || 'note');
            }

            modal.classList.add('show');
            widgetTitle?.focus();
            return;
        }

        if (id) {
            const shortcut = this.shortcuts.find(s => s.id === id);
            if (shortcut) {
                title.textContent = window.I18N ? I18N.t('editShortcutTitle') : '编辑快捷方式';
                nameInput.value = shortcut.name;
                urlInput.value = shortcut.url;
                idInput.value = shortcut.id;

                iconOptions.forEach(opt => opt.classList.remove('active'));
                if (shortcut.icon === 'auto' || !shortcut.icon) {
                    document.querySelector('.icon-option[data-type="auto"]').classList.add('active');
                    iconInput.style.display = 'none';
                    emojiPicker.style.display = 'none';
                } else if (shortcut.icon.startsWith('http')) {
                    document.querySelector('.icon-option[data-type="custom"]').classList.add('active');
                    iconInput.value = shortcut.icon;
                    iconInput.style.display = 'block';
                    emojiPicker.style.display = 'none';
                } else if (shortcut.icon.startsWith('local-')) {
                    document.querySelector('.icon-option[data-type="upload"]').classList.add('active');
                    iconInput.style.display = 'none';
                    emojiPicker.style.display = 'none';
                    if (uploadPreview && previewImg) {
                        uploadPreview.style.display = 'flex';
                        ImageDB.getImage(shortcut.icon).then(blob => {
                            if (blob) previewImg.src = ImageDB.getObjectUrl(shortcut.icon, blob);
                        });
                    }
                } else {
                    document.querySelector('.icon-option[data-type="emoji"]').classList.add('active');
                    iconInput.value = shortcut.icon;
                    iconInput.style.display = 'block';
                    emojiPicker.style.display = 'block';
                    this.renderEmojiGrid('common');
                }
            }
        } else {
            title.textContent = window.I18N ? I18N.t('addShortcutTitle') : '添加快捷方式';
            idInput.value = '';
            nameInput.value = '';
            urlInput.value = '';

            iconOptions.forEach(opt => opt.classList.remove('active'));
            document.querySelector('.icon-option[data-type="auto"]').classList.add('active');
            iconInput.style.display = 'none';
            iconInput.value = '';
        }

        modal.classList.add('show');
        nameInput.focus();
    },

    setAddItemTab(tab) {
        const tabShortcut = document.getElementById('addTabShortcut');
        const tabWidget = document.getElementById('addTabWidget');
        const panelShortcut = document.getElementById('addPanelShortcut');
        const panelWidget = document.getElementById('addPanelWidget');
        if (!tabShortcut || !tabWidget || !panelShortcut || !panelWidget) return;

        this.activeAddTab = tab === 'widget' ? 'widget' : 'shortcut';
        tabShortcut.classList.toggle('active', this.activeAddTab === 'shortcut');
        tabWidget.classList.toggle('active', this.activeAddTab === 'widget');
        panelShortcut.style.display = this.activeAddTab === 'shortcut' ? '' : 'none';
        panelWidget.style.display = this.activeAddTab === 'widget' ? '' : 'none';
    },

    updateWidgetFieldVisibility(type) {
        document.querySelectorAll('.widget-field').forEach(el => {
            el.style.display = el.getAttribute('data-widget') === type ? '' : 'none';
        });
    },

    /**
     * 隐藏模态框
     */
    hideModal() {
        const modal = document.getElementById('shortcutModal');
        modal.classList.remove('show');
    },

    /**
     * 更新图标候选列表
     * 只使用三个来源：Google API、DuckDuckGo、网站直接获取
     */
    async updateIconCandidates(url) {
        const container = document.getElementById('iconCandidates');
        if (!container) return;
        const t = (key, fallback) => window.I18N ? I18N.t(key) : fallback;

        const requestId = ++this.iconCandidateRequestId;

        let hostname = '';
        let fullUrl = url;
        try {
            if (!url.startsWith('http')) fullUrl = 'https://' + url;
            hostname = new URL(fullUrl).hostname;
        } catch (e) {
            container.style.display = 'none';
            return;
        }

        container.style.display = 'grid';
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 10px; font-size: 12px; color: var(--text-muted);">${this.escapeHtml(t('iconsFetching', '正在获取图标...'))}</div>`;

        const seenIcons = new Set();
        const candidates = [];

        const addCandidate = (iconUrl, priority = 0) => {
            if (seenIcons.has(iconUrl)) return;
            seenIcons.add(iconUrl);
            candidates.push({ url: iconUrl, priority });
        };

        // 来源1: Google Favicon API (高清 128px)
        addCandidate(`https://www.google.com/s2/favicons?domain=${hostname}&sz=128`, 1);

        // 来源2: DuckDuckGo
        addCandidate(`https://icons.duckduckgo.com/ip3/${hostname}.ico`, 2);

        // 来源3: 直接从网站获取 (尝试多种常见路径)
        const baseUrl = `https://${hostname}`;
        addCandidate(`${baseUrl}/apple-touch-icon.png`, 0); // 通常是最高清的
        addCandidate(`${baseUrl}/favicon.ico`, 3);

        // 尝试从网站 HTML 中解析更多图标
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2500);
            const response = await fetch(fullUrl, {
                mode: 'cors',
                headers: { 'Accept': 'text/html' },
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            if (response.ok) {
                const html = await response.text();
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, 'text/html');

                // 查找 apple-touch-icon (最高清)
                const appleIcon = doc.querySelector('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]');
                if (appleIcon && appleIcon.href) {
                    const iconUrl = new URL(appleIcon.getAttribute('href'), fullUrl).href;
                    addCandidate(iconUrl, -1); // 最高优先级
                }

                // 查找其余 icon 声明（rel~= 按词匹配，兼容 "icon shortcut"/"shortcut icon" 等词序）
                const largeIcons = doc.querySelectorAll('link[rel~="icon"]');
                largeIcons.forEach(link => {
                    const href = link.getAttribute('href');
                    if (href) {
                        const iconUrl = new URL(href, fullUrl).href;
                        const sizes = link.getAttribute('sizes');
                        // 优先大尺寸
                        const priority = sizes ? (parseInt(sizes) >= 128 ? 0 : 2) : 2;
                        addCandidate(iconUrl, priority);
                    }
                });
            }
        } catch (e) {
            console.log('[Shortcuts] Could not fetch HTML for icons:', e.message);
        }

        if (requestId !== this.iconCandidateRequestId) return;

        // 按优先级排序并渲染
        candidates.sort((a, b) => a.priority - b.priority);

        container.innerHTML = '';
        candidates.forEach(({ url: iconUrl }) => {
            const div = document.createElement('div');
            div.className = 'icon-candidate';
            div.dataset.url = iconUrl;

            const img = document.createElement('img');
            img.src = iconUrl;
            img.alt = 'icon';
            img.onerror = () => div.remove();

            div.appendChild(img);
            container.appendChild(div);
        });

        // 添加搜索按钮
        const searchBtn = document.createElement('div');
        searchBtn.className = 'icon-candidate search-icon-btn';
        searchBtn.title = window.I18N ? I18N.t('iconSearchInPage') : '在网页中搜索图标';
        searchBtn.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="M21 21l-4.35-4.35"></path>
            </svg>
        `;
        searchBtn.onclick = (e) => {
            e.stopPropagation();
            const query = hostname.split('.').filter(p => p !== 'com' && p !== 'google' && p !== 'www').join(' ');
            window.open(`https://www.google.com/search?q=${encodeURIComponent(query + ' logo icon png')}&tbm=isch`, '_blank');
        };
        container.appendChild(searchBtn);
    },

    /**
     * HTML 转义（含引号，可安全用于属性值）
     */
    escapeHtml(text) {
        return String(text ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
};

window.Shortcuts = Shortcuts;
