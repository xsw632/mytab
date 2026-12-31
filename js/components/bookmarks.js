/** 从书签文件或一次性授权的浏览器书签树中提取纯文本，预览之前不写入任何数据。 */
const BookmarkImport = {
    fromHtml(html) {
        // template 始终脱离页面，绝不挂载导入节点、图标或事件属性。
        const template = document.implementation.createHTMLDocument('').createElement('template');
        template.innerHTML = html;
        const folder = dl => {
            const parent = dl.parentElement;
            if (parent?.tagName === 'DT') return parent.querySelector(':scope > h3')?.textContent.trim();
            let previous = dl.previousElementSibling;
            while (previous?.tagName === 'P') previous = previous.previousElementSibling;
            if (previous?.tagName === 'H3') return previous.textContent.trim();
            if (previous?.tagName === 'DT') return previous.querySelector(':scope > h3')?.textContent.trim();
        };
        return Array.from(template.content.querySelectorAll('a[href]'), a => {
            const path = [];
            for (let dl = a.closest('dl'); dl; dl = dl.parentElement?.closest('dl')) {
                const name = folder(dl);
                if (name) path.unshift(name);
            }
            return { path, title: a.textContent, url: a.getAttribute('href') };
        });
    },

    fromTree(nodes) {
        const entries = [];
        const visit = (nodes, path) => {
            for (const node of nodes) {
                if (node.url) entries.push({ path, title: node.title, url: node.url });
                else if (node.children) visit(node.children, node.title ? [...path, node.title] : path);
            }
        };
        visit(nodes, []);
        return entries;
    },

    prepare(entries, current) {
        const incoming = structuredClone(Storage.defaults);
        incoming.shortcuts = [];
        const folders = new Map();
        const urls = new Set(current.shortcuts.map(s => DataMerge.urlKey(s.url)));
        let invalid = 0,
            duplicates = 0;
        for (const entry of entries) {
            const url = DataMerge.urlKey(entry.url);
            if (!url || new URL(url).username || new URL(url).password) {
                invalid++;
                continue;
            }
            if (urls.has(url)) {
                duplicates++;
                continue;
            }
            urls.add(url);
            const folder = entry.path.join(' / ').trim();
            if (folder && !folders.has(folder)) {
                const id = Storage.generateId();
                folders.set(folder, id);
                incoming.categories.push({ id, name: folder, icon: '📁' });
            }
            const name = entry.title?.trim() || new URL(url).hostname || url;
            // 批量导入时不对收藏的域名发起图标请求。
            incoming.shortcuts.push({
                id: Storage.generateId(),
                name,
                url,
                icon: Array.from(name)[0].toUpperCase(),
                categoryId: folders.get(folder) || 'home',
                order: incoming.shortcuts.length,
            });
        }
        return { incoming, invalid, duplicates, folders: [...folders.keys()] };
    },

    async preview(entries, source) {
        if (!entries.length) return alert(I18N.t('noBookmarks'));
        const current = await Storage.getAll();
        const { incoming, invalid, duplicates, folders } = this.prepare(entries, current);
        const { added } = DataMerge.combine(current, incoming);
        const choice = await DataPreview.show({
            title: I18N.t('importBookmarks'),
            source,
            counts: [
                [I18N.t('newBookmarks'), added.shortcuts],
                [I18N.t('newFolders'), added.categories],
                [I18N.t('duplicateUrls'), duplicates],
                [I18N.t('invalidUrls'), invalid],
            ],
            detail: [
                I18N.t('bookmarkHint'),
                folders.slice(0, 8).join(' · ') + (folders.length > 8 ? ' …' : ''),
                added.shortcuts ? '' : I18N.t('noBookmarks'),
            ]
                .filter(Boolean)
                .join('\n'),
            actions: added.shortcuts ? [['importBookmarks', I18N.t('importBookmarks'), true]] : [],
        });
        if (!choice) return;
        await App.commit(['categories', 'shortcuts'], latest => {
            const { data } = DataMerge.combine(latest, incoming);
            latest.categories = data.categories;
            latest.shortcuts = data.shortcuts;
        });
    },

    async readBrowser(api) {
        const permission = { permissions: ['bookmarks'] };
        // 请求在按钮点击的同步调用栈内发出，记录原授权用于读取后的清理。
        const [existing, granted] = await Promise.all([
            api.permissions.contains(permission),
            api.permissions.request(permission),
        ]);
        if (!granted) return null;
        try {
            return this.fromTree(await api.bookmarks.getTree());
        } finally {
            if (!existing) await api.permissions.remove(permission);
        }
    },

    bind() {
        const input = document.getElementById('bookmarkFile');
        const browser = document.getElementById('bookmarkBrowser');
        document.getElementById('bookmarkFileBtn').addEventListener('click', () => input.click());
        input.addEventListener('change', async () => {
            const file = input.files?.[0];
            input.value = '';
            if (!file) return;
            try {
                await this.preview(this.fromHtml(await file.text()), file.name);
            } catch {
                alert(I18N.t('bookmarkReadFailed'));
            }
        });
        browser.hidden = !globalThis.chrome?.permissions?.request;
        browser.addEventListener('click', async () => {
            browser.disabled = true;
            try {
                const entries = await this.readBrowser(chrome);
                if (entries) await this.preview(entries, I18N.t('bookmarkBrowser'));
                else alert(I18N.t('bookmarkDenied'));
            } catch {
                alert(I18N.t('bookmarkReadFailed'));
            } finally {
                browser.disabled = false;
            }
        });
    },
};
