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

            request.onerror = event => {
                clearTimeout(timer);
                reject(event.target.error);
            };

            request.onupgradeneeded = event => {
                Log.debug('[ImageDB] Upgrading database...');
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };

            request.onsuccess = event => {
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
        Log.debug(`[ImageDB] Saving image: ${key}, size: ${blob.size} bytes, type: ${blob.type}`);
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
        Log.debug(`[ImageDB] Deleting image: ${key}`);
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
        await Promise.all(
            unused.map(key =>
                this.deleteImage(key).catch(error => console.warn('Failed to release local image', error))
            )
        );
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

            request.onsuccess = event => {
                const result = event.target.result;
                if (result) {
                    Log.debug(`[ImageDB] Found image: ${key}, size: ${result.size}`);
                    resolve(result);
                } else {
                    console.warn(`[ImageDB] Image not found: ${key}`);
                    resolve(null);
                }
            };
            request.onerror = e => {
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

            Log.debug('Caching in background:', url);
            const response = await fetch(url);
            if (!response.ok) return;
            const blob = await response.blob();
            if (!blob.size || blob.type.startsWith('text/')) return;
            await this.saveImage(url, blob);
        } catch (e) {
            console.warn('Background cache failed:', e);
        }
    },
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
