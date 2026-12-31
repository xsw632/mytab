/** 图标来源、离线缓存查找和旧版图片迁移。 */
const IconService = {
    // 兼容手动输入的裸域名。文件地址没有可用于联网取图的站点。
    iconPageUrl(url) {
        if (!url) return null;
        try {
            const explicit = /^[a-z][\w+.-]*:\/\//i.test(url) || /^file:/i.test(url);
            const page = new URL(explicit ? url : 'https://' + url);
            return ['http:', 'https:'].includes(page.protocol) ? page : null;
        } catch {
            return null;
        }
    },

    getIconCacheKey(shortcut) {
        if (Items.iconType(shortcut.icon) !== 'auto') return shortcut.icon;
        const page = this.iconPageUrl(shortcut.url);
        return page ? `https://www.google.com/s2/favicons?domain=${page.hostname}&sz=128` : null;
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

        const type = Items.iconType(primaryKey);
        if (type !== 'custom' && type !== 'upload') return null;

        // 尝试主 key
        let blob = await ImageDB.getImage(primaryKey);
        if (blob) return { blob, key: primaryKey };
        if (type === 'upload') return null;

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
                    Log.debug(`[Shortcuts] Found cache with alt key: ${altKey}`);
                    return { blob, key: altKey };
                }
            }
        } catch (e) {
            console.warn('[Shortcuts] Error trying alt keys:', e);
        }

        return null;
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
                // 不按最后两段猜测主域名，避免把 example.co.uk 截成 co.uk。
                const base = domain.replace(/^www\./, '');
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
     * 迁移：缓存所有现有快捷方式的图标
     * 只在联网时运行一次
     */
    async migrateExistingIcons() {
        // 非扩展环境（本地开发 localStorage 回退）没有 chrome.storage，直接跳过
        if (typeof chrome === 'undefined' || !chrome?.storage?.local) return;

        const MIGRATION_KEY = 'iconMigrationDone_v1';

        // 检查是否已经迁移过
        const migrationStatus = await chrome.storage.local.get(MIGRATION_KEY);
        if (migrationStatus[MIGRATION_KEY]) {
            Log.debug('[ImageDB] Migration already done, skipping...');
            return;
        }

        // 检查是否联网
        if (!navigator.onLine) {
            Log.debug('[ImageDB] Offline, skipping migration...');
            return;
        }

        const connection = navigator.connection;
        if (
            connection?.saveData ||
            connection?.effectiveType === '2g' ||
            connection?.effectiveType === 'slow-2g'
        ) {
            Log.debug('[ImageDB] Slow connection / data saver enabled, skipping migration...');
            return;
        }

        const run = async () => {
            if (!navigator.onLine) return;

            Log.debug('[ImageDB] Starting icon migration...');

            try {
                const data = await chrome.storage.local.get('shortcuts');
                const shortcuts = data.shortcuts || [];

                const iconUrls = [];
                for (const s of shortcuts) {
                    const iconUrl = this.getIconCacheKey(s);
                    if (!ImageDB.isCacheableUrl(iconUrl)) continue;
                    iconUrls.push({ name: s.name, url: iconUrl });
                }

                let successCount = 0;
                let failCount = 0;
                const concurrency = 3;
                const queue = [...iconUrls];

                const worker = async () => {
                    while (queue.length && navigator.onLine) {
                        const item = queue.shift();
                        if (!item) return;

                        try {
                            const existing = await ImageDB.getImage(item.url);
                            if (existing) {
                                successCount++;
                                continue;
                            }

                            const response = await fetch(item.url);
                            if (response.ok) {
                                const blob = await response.blob();
                                await ImageDB.saveImage(item.url, blob);
                                successCount++;
                            } else {
                                console.warn(`[ImageDB] Failed to fetch ${item.name}: ${response.status}`);
                                failCount++;
                            }
                        } catch (e) {
                            console.warn(`[ImageDB] Error caching ${item.name}:`, e?.message || e);
                            failCount++;
                        } finally {
                            await new Promise(r => setTimeout(r, 0));
                        }
                    }
                };

                const workers = Array.from({ length: Math.min(concurrency, queue.length) }, () => worker());
                await Promise.all(workers);

                Log.debug(`[ImageDB] Migration complete! Success: ${successCount}, Failed: ${failCount}`);
                await chrome.storage.local.set({ [MIGRATION_KEY]: true });
            } catch (e) {
                console.error('[ImageDB] Migration failed:', e);
            }
        };

        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(() => run(), { timeout: 1500 });
        } else {
            setTimeout(() => run(), 0);
        }
    },
};
