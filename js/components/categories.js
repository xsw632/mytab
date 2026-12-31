/**
 * Categories Module - 分类管理
 */

const Categories = {
    categories: [],
    currentCategory: 'home',

    /**
     * 初始化分类模块
     */
    async init(data) {
        data = data || (await Storage.getAll());
        this.categories = data.categories;
        this.currentCategory = data.currentCategory;

        this.bindEvents();
    },

    displayName(category) {
        return category.isDefault ? I18N.t('currentCategoryHome') : category.name;
    },

    /**
     * 渲染分类列表
     */
    render(counts) {
        const getEl = id => document.getElementById(id);
        const container = getEl('categoryList');
        if (!container) return;

        container.innerHTML = this.categories
            .map(cat => {
                const shortcutCount = counts.get(cat.id) || 0;
                const safeName = Dom.escapeHtml(this.displayName(cat));
                return `
        <div class="category-item ${cat.id === this.currentCategory ? 'active' : ''}"
             data-id="${Dom.escapeHtml(cat.id)}" title="${safeName}"
             role="button" tabindex="0">
          <span class="icon">${Dom.escapeHtml(cat.icon)}</span>
          <span class="name">${safeName}</span>
          <span class="count">${shortcutCount}</span>
        </div>
      `;
            })
            .join('');

        const currentCat = this.categories.find(c => c.id === this.currentCategory);
        const nameEl = getEl('currentCategoryName');
        if (nameEl && currentCat) {
            nameEl.textContent = this.displayName(currentCat);
        }
    },

    /**
     * 绑定事件
     */
    bindEvents() {
        const getEl = id => document.getElementById(id);
        const container = getEl('categoryList');
        const addBtn = getEl('addCategoryBtn');
        const modal = getEl('categoryModal');
        const closeBtn = getEl('closeCategoryModal');
        const cancelBtn = getEl('cancelCategory');
        const saveBtn = getEl('saveCategory');
        let dragOverEl = null;

        // 点击分类
        container?.addEventListener('click', e => {
            const item = e.target.closest('.category-item');
            if (item) {
                this.selectCategory(item.dataset.id);
            }
        });

        // 键盘无障碍：Enter/Space 触发分类切换
        container?.addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const item = e.target.closest('.category-item');
            if (!item) return;
            e.preventDefault();
            this.selectCategory(item.dataset.id);
        });

        // 右键分类
        container?.addEventListener('contextmenu', e => {
            const item = e.target.closest('.category-item');
            if (item && !this.categories.find(c => c.id === item.dataset.id)?.isDefault) {
                e.preventDefault();
                App.showContextMenu(e.clientX, e.clientY, { type: 'category', id: item.dataset.id });
            }
        });

        // 拖拽移动（快捷方式/小组件）到分类 - 使用事件委托
        container?.addEventListener('dragover', e => {
            const item = e.target.closest('.category-item');
            if (!item) return;
            e.preventDefault();

            if (dragOverEl && dragOverEl !== item) {
                dragOverEl.classList.remove('drag-over');
            }
            item.classList.add('drag-over');
            dragOverEl = item;
        });

        container?.addEventListener('dragleave', e => {
            if (!container) return;
            const related = e.relatedTarget;
            if (related && container.contains(related)) return;
            if (dragOverEl) {
                dragOverEl.classList.remove('drag-over');
                dragOverEl = null;
            }
        });

        container?.addEventListener('drop', async e => {
            const item = e.target.closest('.category-item');
            if (!item) return;
            e.preventDefault();

            item.classList.remove('drag-over');
            if (dragOverEl === item) dragOverEl = null;

            const targetCategoryId = item.getAttribute('data-id');

            const rawItem = e.dataTransfer.getData('mytabItem');
            if (rawItem && targetCategoryId) {
                try {
                    const dragged = JSON.parse(rawItem);
                    if (dragged?.kind === 'shortcut' && dragged?.id) {
                        await GridDrag.moveToCategory('shortcuts', dragged.id, targetCategoryId);
                        return;
                    }
                    if (dragged?.kind === 'widget' && dragged?.id) {
                        await GridDrag.moveToCategory('widgets', dragged.id, targetCategoryId);
                        return;
                    }
                } catch (err) {
                    // ignore and fall back to old shortcutId path
                }
            }

            const shortcutId = e.dataTransfer.getData('shortcutId');
            if (shortcutId && targetCategoryId) {
                await GridDrag.moveToCategory('shortcuts', shortcutId, targetCategoryId);
            }
        });

        addBtn?.addEventListener('click', () => this.showModal());

        // 关闭模态框
        closeBtn?.addEventListener('click', () => this.hideModal());
        cancelBtn?.addEventListener('click', () => this.hideModal());

        // 保存分类
        saveBtn?.addEventListener('click', () => this.save());

        EmojiPicker.bind(modal, getEl('categoryEmojiGrid'), getEl('categoryIcon'));

        // 点击遮罩关闭
        modal?.addEventListener('click', e => {
            if (e.target === modal) this.hideModal();
        });
    },

    /**
     * 选择分类
     */
    async selectCategory(id) {
        await App.commit(['currentCategory'], data => {
            if (!data.categories.some(c => c.id === id)) return false;
            data.currentCategory = id;
        });
    },

    /**
     * 显示添加/编辑模态框
     */
    showModal(categoryId = null) {
        const getEl = id => document.getElementById(id);
        const modal = getEl('categoryModal');
        const title = getEl('categoryModalTitle');
        const idInput = getEl('editCategoryId');
        const nameInput = getEl('categoryName');
        const iconInput = getEl('categoryIcon');
        const t = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);

        if (categoryId) {
            const cat = this.categories.find(c => c.id === categoryId);
            if (!cat) return;
            this.editing = structuredClone(cat);
            title.textContent = t('categoryEditTitle', '✏️ 编辑分类');
            idInput.value = categoryId;
            nameInput.value = cat.name;
            iconInput.value = cat.icon;
        } else {
            this.editing = {};
            title.textContent = t('categoryAddTitle', '➕ 添加分类');
            idInput.value = '';
            nameInput.value = '';
            iconInput.value = '';
        }

        EmojiPicker.reset(modal, getEl('categoryEmojiGrid'));
        Modal.open(modal, nameInput);
    },

    /**
     * 隐藏模态框
     */
    hideModal() {
        this.editing = null;
        const getEl = id => document.getElementById(id);
        const modal = getEl('categoryModal');
        Modal.close(modal);
    },

    /**
     * 保存分类
     */
    async save() {
        const getEl = id => document.getElementById(id);
        const idInput = getEl('editCategoryId');
        const nameInput = getEl('categoryName');
        const iconInput = getEl('categoryIcon');

        const name = nameInput.value.trim();
        const icon = iconInput.value.trim() || '📁';

        if (!name) {
            nameInput.focus();
            return;
        }

        const editor = this.editing;
        const button = getEl('saveCategory');
        if (button.disabled) return;
        button.disabled = true;
        try {
            const saved = idInput.value
                ? await App.commitEdit('categories', editor, { name, icon })
                : await App.commit(['categories'], data => {
                      data.categories.push({ id: Storage.generateId(), name, icon, isDefault: false });
                  });
            if (saved && this.editing === editor) this.hideModal();
        } finally {
            button.disabled = false;
        }
    },

    /**
     * 编辑分类
     */
    edit(id) {
        this.showModal(id);
    },

    /**
     * 删除分类
     */
    async delete(id) {
        const cat = this.categories.find(c => c.id === id);
        if (!cat || cat.isDefault) return;

        const t = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);
        const homeName = t('currentCategoryHome', '首页');
        const msg = window.I18N
            ? I18N.format('confirmDeleteCategory', { name: cat?.name || '', home: homeName })
            : `确定要删除分类 "${cat?.name}" 吗？该分类下的快捷方式将移至首页。`;
        if (!confirm(msg)) return;
        const keys = ['categories', 'shortcuts', 'widgets', 'currentCategory'];
        let deleted;
        const saved = await App.commit(keys, data => {
            const category = data.categories.find(c => c.id === id);
            if (!category || category.isDefault) return false;
            let order = Storage.nextOrder(data, 'home');
            const moving = Items.inCategory(data, id);
            deleted = { category, index: data.categories.indexOf(category), moved: [] };
            for (const { kind, item } of moving) {
                deleted.moved.push({ kind, id: item.id, order: item.order, homeOrder: order });
                item.categoryId = 'home';
                item.order = order++;
            }
            data.categories = data.categories.filter(c => c.id !== id);
            if (data.currentCategory === id) data.currentCategory = 'home';
        });
        if (!saved) return;
        Undo.offer(deleted.category.name, () =>
            App.commit(['categories', 'shortcuts', 'widgets'], data => {
                if (data.categories.some(c => c.id === id)) return false;
                data.categories.splice(deleted.index, 0, deleted.category);
                // 保留期间的名称、内容修改，跳过已经被移走、重排或删除的条目。
                for (const moved of deleted.moved) {
                    const list = moved.kind === 'widget' ? data.widgets : data.shortcuts;
                    const item = list.find(entry => entry.id === moved.id);
                    if (item?.categoryId !== 'home' || item.order !== moved.homeOrder) continue;
                    item.categoryId = id;
                    item.order = moved.order;
                }
            })
        );
    },
};

window.Categories = Categories;
