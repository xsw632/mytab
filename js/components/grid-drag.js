/** 网格拖放与跨分类移动，操作均基于写锁内的最新快照。 */
const GridDrag = {
    draggingItem: null,

    async moveToCategory(key, id, categoryId) {
        await App.commit([key], data => {
            const item = data[key].find(entry => entry.id === id);
            if (!item || item.categoryId === categoryId || !data.categories.some(c => c.id === categoryId))
                return false;
            item.order = Storage.nextOrder(data, categoryId);
            item.categoryId = categoryId;
        });
    },

    async reorderInCurrentCategory(dragKind, dragId, targetKind, targetId, isAfter = false) {
        if (dragKind === targetKind && dragId === targetId) return;
        const categoryId = Categories.currentCategory;
        await App.commit(['shortcuts', 'widgets'], data => {
            const items = Items.inCategory(data, categoryId);
            const index = items.findIndex(x => x.kind === dragKind && x.item.id === dragId);
            if (index === -1) return false;
            const [dragged] = items.splice(index, 1);
            let target = items.length;
            if (targetId) {
                target = items.findIndex(x => x.kind === targetKind && x.item.id === targetId);
                if (target === -1) return false;
                if (isAfter) target++;
            }
            items.splice(target, 0, dragged);
            items.forEach(({ item }, order) => {
                item.order = order;
            });
        });
    },

    bind(container) {
        let dragOverCard = null;
        container.addEventListener('dragstart', e => {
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
            setTimeout(() => (card.style.opacity = '0.5'), 0);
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

        container.addEventListener('dragover', e => {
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

        container.addEventListener('dragleave', e => {
            if (!this.draggingItem) return;
            const related = e.relatedTarget;
            if (related && container.contains(related)) return;
            if (dragOverCard) {
                dragOverCard.classList.remove('drag-over');
                dragOverCard = null;
            }
        });

        container.addEventListener('drop', async e => {
            const raw = e.dataTransfer?.getData('mytabItem');
            if (!raw) return;
            e.preventDefault();

            let dragged;
            try {
                dragged = JSON.parse(raw);
            } catch (err) {
                return;
            }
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
            const isAfter = useX ? e.clientX > midX : e.clientY > midY;

            await this.reorderInCurrentCategory(dragged.kind, dragged.id, targetKind, targetId, isAfter);
        });
    },
};
