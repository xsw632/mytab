/** 单文件 WebDAV 客户端。只有用户在设置中发起操作时才会创建连接。
 * 只接受明确的 HTTPS 文件 URL，不使用浏览器登录状态，也不跟随重定向。
 */
const WebDav = {
    connect(address, user, password) {
        let url;
        try {
            url = new URL(address);
        } catch {
            throw new Error('syncBadUrl');
        }
        if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            url.hash ||
            url.search ||
            !url.pathname.toLowerCase().endsWith('.json') ||
            user.includes(':') ||
            (!user && password)
        ) {
            throw new Error('syncBadUrl');
        }
        const headers = { Accept: 'application/json' };
        if (user) {
            const bytes = new TextEncoder().encode(user + ':' + password);
            headers.Authorization = 'Basic ' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
        }
        const request = async (method, extra = {}, body) => {
            const response = await fetch(url.href, {
                method,
                headers: { ...headers, ...extra },
                body,
                credentials: 'omit',
                redirect: 'error',
                cache: 'no-store',
                referrerPolicy: 'no-referrer',
                signal: AbortSignal.timeout(20000),
            });
            if (response.status === 401 || response.status === 403) throw new Error('syncAuthFailed');
            if (response.status === 412 || response.status === 409) throw new Error('syncConflict');
            if (!response.ok && !(method === 'GET' && response.status === 404))
                throw new Error('syncNetworkError');
            return response;
        };
        return {
            address: url.href,
            async read() {
                const res = await request('GET');
                if (res.status === 404) return { missing: true };
                const etag = res.headers.get('ETag');
                let prepared;
                try {
                    prepared = await Backup.prepare(await res.json());
                } catch {
                    throw new Error('syncInvalid');
                }
                return { prepared, etag: etag && /^"[^"]*"$/.test(etag) ? etag : null };
            },
            async write(backup, remote) {
                if (!remote.missing && !remote.etag) throw new Error('syncReadOnly');
                if (!Backup.isValidBackup(backup)) throw new Error('syncIncomplete');
                const condition = remote.missing ? { 'If-None-Match': '*' } : { 'If-Match': remote.etag };
                const result = await request(
                    'PUT',
                    { 'Content-Type': 'application/json', ...condition },
                    JSON.stringify(backup)
                );
                if (![200, 201, 204].includes(result.status)) throw new Error('syncNetworkError');
            },
        };
    },

    // 合并时保留本机的图片引用，重命名传入的同名键。只传送合并后仍有引用的图片。
    combine(local, remote) {
        const { data, newShortcuts, added } = DataMerge.combine(local.data, remote.backup.data);
        const localIcons = { ...local.localIcons };
        const incoming = new Map();
        const images = new Map();
        for (const item of newShortcuts) {
            if (Items.iconType(item.icon) !== 'upload') continue;
            const key = item.icon;
            if (!remote.images.has(key)) throw new Error('syncIncomplete');
            if (!incoming.has(key)) {
                const id = Object.hasOwn(localIcons, key) ? 'local-' + Storage.generateId() : key;
                incoming.set(key, id);
                images.set(id, remote.images.get(key));
                localIcons[id] = remote.backup.localIcons[key];
            }
            item.icon = incoming.get(key);
        }
        return {
            backup: { version: 2, exportedAt: new Date().toISOString(), data, localIcons },
            images,
            added,
        };
    },

    async commit(client, remote, local, mode, combined) {
        // 网络等待期间不占用写锁。重新读取并比对快照，远端使用条件写入。
        if (mode === 'download') {
            await Backup.restore(remote.prepared, 'replace', local.data);
            return;
        }
        if (!sameData(await Storage.getAll(), local.data)) throw new Error('Data changed');
        if (mode === 'upload') {
            await client.write(local, remote);
            return;
        }
        if (mode !== 'both' || !combined) throw new Error('syncInvalid');
        await client.write(combined.backup, remote);
        try {
            await Backup.restore(combined, 'replace', local.data);
        } catch {
            throw new Error('syncPartial');
        }
    },
};
