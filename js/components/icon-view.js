/** 网格图标显示与异步补图。切换视图后旧队列失效。 */
const IconView = {
    iconLoadGeneration: 0,

    async resolveIcons(shortcuts, fetchIcon) {
        const generation = ++this.iconLoadGeneration;
        await Promise.all(
            shortcuts.map(async shortcut => {
                const img = document
                    .getElementById(`icon-${shortcut.id}`)
                    ?.querySelector('img[data-need-fetch]');
                if (!img) return;
                try {
                    const cached = await IconService.findCachedIcon(shortcut);
                    if (!img.isConnected || generation !== this.iconLoadGeneration) return;
                    if (cached) {
                        img.dataset.cached = 'true';
                        delete img.dataset.needFetch;
                        img.src = ImageDB.getObjectUrl(cached.key, cached.blob);
                        return;
                    }
                } catch (error) {
                    console.warn('Icon cache unavailable', error);
                }
                if (!navigator.onLine || Items.iconType(img.dataset.src) === 'upload')
                    this.showTextFallback(img);
            })
        );
        if (navigator.onLine && generation === this.iconLoadGeneration) {
            this.loadPendingIcons(shortcuts, generation, fetchIcon);
        }
    },

    /**
     * 消费当前视图中待加载的网络图标（worker 模式 3 并发）。
     * 每次渲染递增代际计数：新一轮渲染开始后，旧队列剩余任务作废，
     * 避免往已脱离 DOM 的 img 上写以及重复请求。
     */
    loadPendingIcons(shortcuts, generation, fetchIcon) {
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
                await fetchIcon(task.shortcut, task.img);
            }
        };

        Promise.all(Array.from({ length: Math.min(3, queue.length) }, () => worker())).catch(e =>
            console.warn('[Shortcuts] Icon load queue failed:', e)
        );
    },

    // 缓存写入失败时仍显示已下载的图标，不重复请求其他来源。
    async fetchAndApplyIcon(shortcut, img) {
        const url = img.getAttribute('data-src');
        if (!url) return;

        if (!ImageDB.isCacheableUrl(url)) {
            img.src = url;
            delete img.dataset.needFetch;
            return;
        }

        const tryApply = async candidate => {
            // 超时中断，避免不可达的图标源（如被墙的 google favicon）挂起 worker 几十秒
            const response = await fetch(candidate, { signal: AbortSignal.timeout(4000) });
            if (!response.ok) return false;
            const blob = await response.blob();
            // 防御被劫持网络（如认证门户）返回 200 + HTML 页面污染缓存
            if (!blob.size || blob.type.startsWith('text/')) return false;

            if (!img.isConnected) return true;
            img.src = ImageDB.getObjectUrl(url, blob);
            delete img.dataset.needFetch;
            try {
                await ImageDB.saveImage(url, blob);
                img.dataset.cached = 'true';
            } catch (error) {
                console.warn('Icon cache write failed', error);
            }
            return true;
        };

        for (const candidate of IconService.getIconFallbackUrls(url)) {
            if (!img.isConnected) return;
            try {
                if (await tryApply(candidate)) return;
            } catch (e) {
                console.warn(`[Shortcuts] Icon source failed: ${candidate}`, e?.message || e);
            }
        }

        // 兜底：抓站点首页解析 <link rel="icon"> 声明的图标地址
        // （部分站点图标不在 /favicon.ico，如 favicon.png 等非标准路径）
        try {
            const declared = await IconService.findDeclaredIconUrl(url);
            if (declared && (await tryApply(declared))) return;
        } catch (e) {
            console.warn('[Shortcuts] Page icon fallback failed:', e?.message || e);
        }

        // 所有源的 fetch 都失败，交给 <img> 直接加载，失败会走 error 降级链
        img.src = url;
        delete img.dataset.needFetch;
    },

    showTextFallback(img) {
        const initial = Array.from(img.alt)[0] || '?';
        const label = document.createElement('span');
        label.className = 'emoji';
        label.textContent = initial.toUpperCase();
        img.parentElement?.replaceChildren(label);
    },

    getIconHtml(shortcut) {
        const icon = shortcut.icon || 'auto';
        const alt = Dom.escapeHtml(shortcut.name);
        const type = Items.iconType(icon);
        if (type === 'builtin') {
            const url = this.getBuiltinIconUrl(icon);
            return `<img src="${Dom.escapeHtml(url)}" data-src="${Dom.escapeHtml(icon)}" data-cached="true" alt="${alt}">`;
        }
        if (type === 'emoji') {
            return `<span class="emoji">${Dom.escapeHtml(icon)}</span>`;
        }
        const key = IconService.getIconCacheKey(shortcut);
        const existing = window.ImageDB?.objectUrlByKey.get(key);
        if (existing) {
            return `<img src="${Dom.escapeHtml(existing)}" data-src="${Dom.escapeHtml(key)}" data-cached="true" alt="${alt}">`;
        }
        const initial = Dom.escapeHtml(Array.from(shortcut.name)[0].toUpperCase());
        const fallback = `<span class="emoji" aria-hidden="true">${initial}</span>`;
        if (!key) return fallback;
        return (
            fallback +
            `<img hidden data-src="${Dom.escapeHtml(key)}" data-cached="false" data-need-fetch="true" alt="${alt}">`
        );
    },

    getBuiltinIconUrl(icon) {
        const id = String(icon || '')
            .replace(/^builtin:/, '')
            .trim();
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

    bind(container) {
        // Capture image load errors from dynamic DOM (error doesn't bubble)
        container.addEventListener(
            'error',
            e => {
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

                    if (src.includes('google.com') && src.includes('sz=128')) {
                        hostname = iconUrl.searchParams.get('domain') || '';
                        const baseDomain = hostname.replace(/^www\./, '');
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
                        const baseDomain = hostname.replace(/^www\./, '');
                        if (hostname && baseDomain !== hostname) {
                            target.src = `https://icons.duckduckgo.com/ip3/${baseDomain}.ico`;
                            return;
                        }
                    }
                } catch (err) {}

                this.showTextFallback(target);
            },
            true
        );

        // Persist whatever icon finally loaded (including error-fallback URLs)
        // under the shortcut's cache key, so next open hits the cache
        container.addEventListener(
            'load',
            e => {
                const target = e.target;
                if (!target || target.tagName !== 'IMG') return;
                if (!target.closest('.shortcut-icon')) return;
                if (target.hidden) {
                    target.previousElementSibling?.remove();
                    target.hidden = false;
                }
                if (target.dataset.cached === 'true') return;

                const src = target.src;
                const cacheKey = target.dataset.src;
                if (!src.startsWith('http') || !cacheKey) return;
                if (!window.ImageDB || !ImageDB.isCacheableUrl(cacheKey)) return;

                target.dataset.cached = 'true';
                fetch(src)
                    .then(r => (r.ok ? r.blob() : Promise.reject(new Error(`status ${r.status}`))))
                    .then(blob => ImageDB.saveImage(cacheKey, blob))
                    .catch(err => {
                        target.dataset.cached = 'false';
                        console.warn('[Shortcuts] Failed to cache loaded icon:', err);
                    });
            },
            true
        );
    },
};
