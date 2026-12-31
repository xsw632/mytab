/** 快捷方式图标的模式、预览、候选和上传选择。 */
const IconPicker = {
    iconCandidateRequestId: 0,

    bindEvents() {
        const getEl = id => document.getElementById(id);
        const iconOptions = document.querySelectorAll('.icon-option');
        const iconInput = getEl('shortcutIcon');
        const emojiPicker = getEl('emojiPicker');
        const shortcutUrlInput = getEl('shortcutUrl');
        const iconCandidates = getEl('iconCandidates');
        const iconUploadInput = getEl('iconUploadInput');
        const uploadPreview = getEl('uploadPreview');
        // Icon options switching
        iconOptions.forEach(option => {
            option.addEventListener('click', () => {
                const previous = document.querySelector('.icon-option.active')?.dataset.type;
                const type = option.dataset.type;
                if (previous !== type || type === 'auto') {
                    this.iconCandidateRequestId++;
                    iconInput.value = type === 'builtin' ? option.dataset.icon : '';
                    iconCandidates.replaceChildren();
                    iconCandidates.style.display = 'none';
                }
                iconOptions.forEach(opt => opt.classList.remove('active'));
                option.classList.add('active');

                iconInput.style.display = type === 'custom' || type === 'emoji' ? 'block' : 'none';
                emojiPicker.style.display = type === 'emoji' ? 'block' : 'none';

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
                    iconInput.placeholder = window.I18N
                        ? I18N.t('iconPlaceholderEmoji')
                        : '输入或选择表情符号...';
                    EmojiPicker.reset(emojiPicker, getEl('emojiGrid'));
                    iconCandidates.style.display = 'none';
                } else {
                    iconCandidates.style.display = 'none';
                }
            });
        });

        // 地址变动后作废旧候选。点击保存时跳过展开操作，避免失焦使按钮移动。
        shortcutUrlInput?.addEventListener('input', () => {
            this.iconCandidateRequestId++;
            if (document.querySelector('.icon-option.active')?.dataset.type !== 'auto') return;
            iconInput.value = '';
            iconCandidates.replaceChildren();
            iconCandidates.style.display = 'none';
        });
        shortcutUrlInput?.addEventListener('blur', e => {
            if (e.relatedTarget?.closest('button, .icon-option')) return;
            const activeOption = document.querySelector('.icon-option.active');
            if (activeOption && activeOption.dataset.type === 'auto') {
                const url = e.target.value.trim();
                if (url) this.updateIconCandidates(url);
            }
        });

        // Icon candidate selection
        iconCandidates?.addEventListener('click', e => {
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

        uploadInput?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = event => {
                    if (
                        uploadInput.files[0] !== file ||
                        !document.querySelector('.icon-option.active[data-type="upload"]')
                    )
                        return;
                    if (previewImg) previewImg.src = event.target.result;
                    if (uploadPreview) uploadPreview.style.display = 'flex';
                };
                reader.readAsDataURL(file);
            }
        });

        removeUpload?.addEventListener('click', () => {
            uploadInput.value = '';
            uploadInput.dataset.keep = 'false';
            if (uploadPreview) uploadPreview.style.display = 'none';
            if (previewImg) previewImg.src = '';
        });

        EmojiPicker.bind(emojiPicker, getEl('emojiGrid'), iconInput);
    },

    reset(shortcut) {
        const getEl = id => document.getElementById(id);
        const iconInput = getEl('shortcutIcon');
        const idInput = getEl('editShortcutId');
        const iconOptions = document.querySelectorAll('.icon-option');
        const emojiPicker = getEl('emojiPicker');

        const uploadInput = getEl('iconUploadInput');
        const uploadPreview = getEl('uploadPreview');
        const previewImg = uploadPreview?.querySelector('img');
        iconInput.value = '';
        idInput.value = '';
        uploadInput.value = '';
        uploadInput.dataset.keep = 'false';
        this.iconCandidateRequestId++;
        const builtinOption = document.querySelector('.icon-option[data-type="builtin"]');
        builtinOption.hidden = true;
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
        if (!shortcut) return;
        const id = shortcut.id;
        iconOptions.forEach(opt => opt.classList.remove('active'));
        const type = Items.iconType(shortcut.icon);
        if (type === 'builtin') {
            builtinOption.hidden = false;
            builtinOption.dataset.icon = shortcut.icon;
            builtinOption.querySelector('img').src = IconView.getBuiltinIconUrl(shortcut.icon);
            builtinOption.classList.add('active');
            iconInput.value = shortcut.icon;
        } else if (type === 'auto') {
            document.querySelector('.icon-option[data-type="auto"]').classList.add('active');
            iconInput.style.display = 'none';
            emojiPicker.style.display = 'none';
        } else if (type === 'custom') {
            document.querySelector('.icon-option[data-type="custom"]').classList.add('active');
            iconInput.value = shortcut.icon;
            iconInput.style.display = 'block';
            emojiPicker.style.display = 'none';
        } else if (type === 'upload') {
            uploadInput.dataset.keep = 'true';
            document.querySelector('.icon-option[data-type="upload"]').classList.add('active');
            iconInput.style.display = 'none';
            emojiPicker.style.display = 'none';
            if (uploadPreview && previewImg) {
                uploadPreview.style.display = 'flex';
                ImageDB.getImage(shortcut.icon)
                    .then(blob => {
                        if (
                            blob &&
                            idInput.value === id &&
                            uploadInput.dataset.keep === 'true' &&
                            !uploadInput.files.length
                        ) {
                            previewImg.src = ImageDB.getObjectUrl(shortcut.icon, blob);
                        }
                    })
                    .catch(error => {
                        console.warn('Icon preview unavailable', error);
                        if (idInput.value === id && !uploadInput.files.length)
                            uploadPreview.style.display = 'none';
                    });
            }
        } else {
            document.querySelector('.icon-option[data-type="emoji"]').classList.add('active');
            iconInput.value = shortcut.icon;
            iconInput.style.display = 'block';
            emojiPicker.style.display = 'block';
            EmojiPicker.reset(emojiPicker, getEl('emojiGrid'));
        }
    },

    /**
     * 更新图标候选列表
     * 只使用三个来源：Google API、DuckDuckGo、网站直接获取
     */
    async updateIconCandidates(url) {
        const container = document.getElementById('iconCandidates');
        if (!container) return;
        const t = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);

        const requestId = ++this.iconCandidateRequestId;

        const page = IconService.iconPageUrl(url);
        if (!page) {
            container.replaceChildren();
            container.style.display = 'none';
            return;
        }
        const { hostname, href: fullUrl } = page;

        container.style.display = 'grid';
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 10px; font-size: 12px; color: var(--text-muted);">${Dom.escapeHtml(t('iconsFetching', '正在获取图标...'))}</div>`;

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
                headers: { Accept: 'text/html' },
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (response.ok) {
                const html = await response.text();
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, 'text/html');

                // 查找 apple-touch-icon (最高清)
                const appleIcon = doc.querySelector(
                    'link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]'
                );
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
            Log.debug('[Shortcuts] Could not fetch HTML for icons:', e.message);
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
        searchBtn.onclick = e => {
            e.stopPropagation();
            const query = hostname
                .split('.')
                .filter(p => p !== 'com' && p !== 'google' && p !== 'www')
                .join(' ');
            window.open(
                `https://www.google.com/search?q=${encodeURIComponent(query + ' logo icon png')}&tbm=isch`,
                '_blank'
            );
        };
        container.appendChild(searchBtn);
    },
};
