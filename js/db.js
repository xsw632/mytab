/**
 * ImageDB - IndexedDB wrapper for caching images
 */
const ImageDB = {
    dbName: 'MyTabAssets',
    storeName: 'images',
    db: null,
    initPromise: null,
    objectUrlByKey: new Map(),

    isCacheableUrl(url) {
        if (!url || typeof url !== 'string') return false;
        if (!url.startsWith('http://') && !url.startsWith('https://')) return false;
        try {
            const { protocol } = new URL(url);
            if (protocol !== 'https:' && protocol !== 'http:') return false;
            // Allow any HTTPS URL to be cached
            return true;
        } catch (e) {
            return false;
        }
    },

    /**
     * Initialize the database
     */
    async init() {
        if (this.db) return;
        if (this.initPromise) return this.initPromise;

        this.initPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 1);
            // 打开请求无法主动取消。超时后允许重试，迟到的连接直接关闭。
            let expired = false;
            const timer = setTimeout(() => {
                expired = true;
                reject(new Error('Image database open timed out'));
            }, 3000);

            request.onerror = (event) => {
                clearTimeout(timer);
                reject(event.target.error);
            };

            request.onupgradeneeded = (event) => {
                console.log('[ImageDB] Upgrading database...');
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };

            request.onsuccess = (event) => {
                clearTimeout(timer);
                const db = event.target.result;
                if (expired) return db.close();
                this.db = db;
                db.onclose = db.onversionchange = () => {
                    db.close();
                    if (this.db === db) this.db = null;
                };
                resolve();
            };
        }).finally(() => {
            this.initPromise = null;
        });
        return this.initPromise;
    },

    /**
     * Save an image blob to the database
     * @param {string} key - Unique key (URL or ID)
     * @param {Blob} blob - Image blob
     */
    async saveImage(key, blob) {
        if (!this.db) await this.init();
        console.log(`[ImageDB] Saving image: ${key}, size: ${blob.size} bytes, type: ${blob.type}`);
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);
            // 请求成功后事务仍可能因配额不足而中止。
            transaction.oncomplete = () => resolve(key);
            transaction.onabort = () => reject(transaction.error);
            store.put(blob, key);
        });
    },

    /**
     * Delete an image from the database
     * @param {string} key 
     */
    async deleteImage(key) {
        if (!this.db) await this.init();
        console.log(`[ImageDB] Deleting image: ${key}`);
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readwrite');
            transaction.oncomplete = () => {
                this.revokeObjectUrl(key);
                resolve();
            };
            transaction.onabort = () => reject(transaction.error);
            transaction.objectStore(this.storeName).delete(key);
        });
    },

    // 仅回收本次成功写入取消引用的图片。其他页面正在上传的暂存键不会进入候选集。
    async releaseUnused(previousKeys, data) {
        const retained = Storage.localIconKeys(data);
        const unused = [...previousKeys].filter(key => !retained.has(key));
        await Promise.all(unused.map(key => this.deleteImage(key)
            .catch(error => console.warn('Failed to release local image', error))));
    },

    /**
     * Get an image blob from the database
     * @param {string} key - Unique key (URL or ID)
     * @returns {Promise<Blob|null>}
     */
    async getImage(key) {
        if (!this.db) await this.init();
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readonly');
            const store = transaction.objectStore(this.storeName);
            const request = store.get(key);

            request.onsuccess = (event) => {
                const result = event.target.result;
                if (result) {
                    console.log(`[ImageDB] Found image: ${key}, size: ${result.size}`);
                    resolve(result);
                } else {
                    console.warn(`[ImageDB] Image not found: ${key}`);
                    resolve(null);
                }
            };
            request.onerror = (e) => {
                console.error(`[ImageDB] Error fetching ${key}:`, e.target.error);
                reject(e.target.error);
            };
        });
    },

    getObjectUrl(key, blob) {
        if (!key || !blob) return null;
        const existing = this.objectUrlByKey.get(key);
        if (existing) return existing;
        const objectUrl = URL.createObjectURL(blob);
        this.objectUrlByKey.set(key, objectUrl);
        return objectUrl;
    },

    revokeObjectUrl(key) {
        const objectUrl = this.objectUrlByKey.get(key);
        if (!objectUrl) return;
        URL.revokeObjectURL(objectUrl);
        this.objectUrlByKey.delete(key);
    },

    revokeAllObjectUrls() {
        for (const objectUrl of this.objectUrlByKey.values()) {
            URL.revokeObjectURL(objectUrl);
        }
        this.objectUrlByKey.clear();
    },

    /**
     * Fetch and save URL in background (fire and forget)
     * @param {string} url
     */
    async saveFromUrl(url) {
        if (!url) return;
        try {
            // Check if exists first to avoid redundant downloads
            const exists = await this.getImage(url);
            if (exists) return;

            console.log('Caching in background:', url);
            const response = await fetch(url);
            if (!response.ok) return;
            const blob = await response.blob();
            if (!blob.size || blob.type.startsWith('text/')) return;
            await this.saveImage(url, blob);
        } catch (e) {
            console.warn('Background cache failed:', e);
        }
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
            console.log('[ImageDB] Migration already done, skipping...');
            return;
        }

        // 检查是否联网
        if (!navigator.onLine) {
            console.log('[ImageDB] Offline, skipping migration...');
            return;
        }

        const connection = navigator.connection;
        if (connection?.saveData || connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g') {
            console.log('[ImageDB] Slow connection / data saver enabled, skipping migration...');
            return;
        }

        const run = async () => {
            if (!navigator.onLine) return;

            console.log('[ImageDB] Starting icon migration...');

            try {
                const data = await chrome.storage.local.get('shortcuts');
                const shortcuts = data.shortcuts || [];

                const iconUrls = [];
                for (const s of shortcuts) {
                    let iconUrl = s.icon;
                    if (iconUrl === 'auto' || !iconUrl) {
                        try {
                            let urlStr = s.url;
                            if (!urlStr.startsWith('http')) urlStr = 'https://' + urlStr;
                            const u = new URL(urlStr);
                            iconUrl = `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=128`;
                        } catch (e) {
                            continue;
                        }
                    }

                    if (!this.isCacheableUrl(iconUrl)) continue;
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
                            const existing = await this.getImage(item.url);
                            if (existing) {
                                successCount++;
                                continue;
                            }

                            const response = await fetch(item.url);
                            if (response.ok) {
                                const blob = await response.blob();
                                await this.saveImage(item.url, blob);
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

                console.log(`[ImageDB] Migration complete! Success: ${successCount}, Failed: ${failCount}`);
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
    }
};

// 挂载到 window 以便其他脚本访问
window.ImageDB = ImageDB;

window.addEventListener('beforeunload', () => {
    try {
        ImageDB.revokeAllObjectUrls();
    } catch (e) {
        // ignore
    }
});
