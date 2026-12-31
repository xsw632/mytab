/** 新增与编辑入口。异步提交绑定打开时的快照，避免关闭后写错对象。 */
const ItemEditor = {
    isSaving: false,

    activeAddTab: 'shortcut',

    bindEvents() {
        const getEl = id => document.getElementById(id);
        const closeBtn = getEl('closeShortcutModal');
        const cancelBtn = getEl('cancelShortcut');
        const saveBtn = getEl('saveShortcut');
        const modalTitle = getEl('shortcutModalTitle');
        const addTabShortcut = getEl('addTabShortcut');
        const addTabWidget = getEl('addTabWidget');
        const widgetType = getEl('widgetType');
        const widgetTitle = getEl('widgetTitle');
        IconPicker.bindEvents();
        addTabShortcut?.addEventListener('click', () => {
            this.setAddItemTab('shortcut');
            if (modalTitle)
                modalTitle.textContent = window.I18N ? I18N.t('addShortcutTitle') : '添加快捷方式';
            getEl('shortcutName')?.focus();
        });

        addTabWidget?.addEventListener('click', () => {
            this.setAddItemTab('widget');
            if (modalTitle) modalTitle.textContent = window.I18N ? I18N.t('addWidgetTitle') : '添加小组件';
            widgetTitle?.focus();
        });

        widgetTitle?.addEventListener('input', () => {
            widgetTitle.dataset.automatic = String(!widgetTitle.value.trim());
        });
        widgetType?.addEventListener('change', () => {
            this.updateWidgetFieldVisibility(widgetType.value);
            if (widgetTitle.dataset.automatic === 'true') {
                widgetTitle.value = WidgetCards.getDefaultWidgetTitle(widgetType.value);
            }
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
    },

    /**
     * 保存快捷方式
     */
    async save() {
        if (this.isSaving) return;

        const getEl = id => document.getElementById(id);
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

            // 保存期间可以关闭并打开另一条记录。异步任务只操作点击保存时的编辑会话。
            const editor = this.editor;
            const id = idInput.value;
            const categoryId = Categories.currentCategory;
            let icon = iconInput.value.trim() || 'auto';
            let uploadedKey;

            if (!name) {
                nameInput.focus();
                return;
            }

            if (!url) {
                urlInput.focus();
                return;
            }

            if (!/^(https?|file):\/\//i.test(url)) url = 'https://' + url;
            try {
                new URL(url);
            } catch {
                urlInput.focus();
                return;
            }

            if (type === 'upload' && uploadInput?.files[0]) {
                const file = uploadInput.files[0];
                Log.debug(
                    `[Shortcuts] User selected file to upload: ${file.name}, size: ${file.size}, type: ${file.type}`
                );
                const iconId = 'local-' + Storage.generateId();
                try {
                    const preview = new Image();
                    preview.src = URL.createObjectURL(file);
                    try {
                        if (!file.type.startsWith('image/')) throw new Error('Invalid image');
                        await preview.decode();
                        await ImageDB.saveImage(iconId, file);
                    } finally {
                        URL.revokeObjectURL(preview.src);
                    }
                    Log.debug(`[Shortcuts] Saved local icon as ${iconId}`);
                    icon = iconId;
                    uploadedKey = iconId;
                } catch (e) {
                    console.error('[Shortcuts] Failed to save local icon:', e);
                    alert(window.I18N ? I18N.t('saveImageFailed') : '保存图片失败，请重试');
                    return;
                }
            }
            if (id && type === 'upload' && !uploadedKey && uploadInput.dataset.keep === 'true') {
                icon = editor.shortcut.icon;
            }
            const saved = id
                ? await App.commitEdit(
                      'shortcuts',
                      editor.shortcut,
                      { name, url, icon },
                      {
                          fields: item => ({ name: item.name, url: item.url, icon: item.icon || 'auto' }),
                      }
                  )
                : await App.commit(['shortcuts'], data => {
                      if (!data.categories.some(c => c.id === categoryId))
                          throw new Error('Category unavailable');
                      data.shortcuts.push({
                          id: Storage.generateId(),
                          name,
                          url,
                          icon,
                          categoryId,
                          order: Storage.nextOrder(data, categoryId),
                      });
                  });
            // 旧图由写锁内的引用检查回收。写入失败时只清理本次上传。
            if (!saved && uploadedKey) ImageDB.deleteImage(uploadedKey).catch(console.error);
            if (saved && this.editor === editor) this.hideModal();
        } finally {
            this.isSaving = false;
            if (saveBtn) saveBtn.disabled = false;
        }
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
            const id = idInput.value;
            const editor = this.editor;
            const type = id ? editor.widget.type : typeEl.value;
            const size = sizeEl?.value === '4' ? '4' : '8';
            const title = titleEl.dataset.automatic === 'true' ? '' : titleEl.value.trim();

            let data = {};
            if (type === 'note') {
                data = {
                    content: noteEl?.value || '',
                    pinned: notePinnedEl?.checked === true,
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
                    lastFetched: null,
                };
            }

            const categoryId = Categories.currentCategory;
            const widget = { type, size, title, data };
            const saved = id
                ? await App.commitEdit('widgets', editor.widget, Items.widgetFields(widget), {
                      fields: Items.widgetFields,
                      apply: Items.applyWidgetChanges,
                  })
                : await App.commit(['widgets'], latest => {
                      if (!latest.categories.some(c => c.id === categoryId))
                          throw new Error('Category unavailable');
                      latest.widgets.push({
                          id: Storage.generateId(),
                          ...widget,
                          categoryId,
                          order: Storage.nextOrder(latest, categoryId),
                      });
                  });
            // 渲染时会自动刷新未缓存的天气。
            if (saved && this.editor === editor) this.hideModal();
        } finally {
            this.isSaving = false;
            if (saveBtn) saveBtn.disabled = false;
        }
    },

    showModal({ shortcut, widget } = {}) {
        this.editor = {};
        const getEl = id => document.getElementById(id);
        const modal = getEl('shortcutModal');
        const title = getEl('shortcutModalTitle');
        const nameInput = getEl('shortcutName');
        const urlInput = getEl('shortcutUrl');
        const idInput = getEl('editShortcutId');
        const widgetIdInput = getEl('editWidgetId');
        const widgetType = getEl('widgetType');
        const widgetSize = getEl('widgetSize');
        const widgetTitle = getEl('widgetTitle');
        const widgetNote = getEl('widgetNoteContent');
        const widgetPinned = getEl('widgetNotePinned');
        const widgetCity = getEl('widgetWeatherCity');
        this.setAddItemTab(widget ? 'widget' : 'shortcut');
        IconPicker.reset(shortcut);

        widgetIdInput.value = widget?.id || '';
        widgetType.value = widget?.type || 'note';
        widgetType.disabled = !!widget;
        widgetSize.value = String(widget?.size || 8);
        widgetTitle.value = widget ? widget.title || WidgetCards.getDefaultWidgetTitle(widget.type) : '';
        widgetTitle.dataset.automatic = String(!widget?.title);
        widgetNote.value = widget?.data.content || '';
        widgetPinned.checked = widget?.data.pinned === true;
        widgetCity.value = widget?.data.city || '';
        this.updateWidgetFieldVisibility(widgetType.value);

        idInput.value = shortcut?.id || '';
        nameInput.value = shortcut?.name || '';
        urlInput.value = shortcut?.url || '';
        if (widget) {
            this.editor.widget = structuredClone(widget);
            title.textContent = I18N.t('editWidgetTitle');
            Modal.open(modal, widgetTitle);
        } else {
            if (shortcut) this.editor.shortcut = structuredClone(shortcut);
            title.textContent = I18N.t(shortcut ? 'editShortcutTitle' : 'addShortcutTitle');
            Modal.open(modal, nameInput);
        }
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
        this.editor = null;
        IconPicker.iconCandidateRequestId++;
        const modal = document.getElementById('shortcutModal');
        Modal.close(modal);
    },
};
