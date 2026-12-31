/** 仅在当前页面过滤快捷方式。退出时恢复原网页搜索词。 */
const LocalSearch = {
    active: false,
    selected: -1,
    webQuery: '',

    bind() {
        this.input = document.getElementById('searchInput');
        this.button = document.getElementById('localMode');
        this.panel = document.getElementById('localPanel');
        this.list = document.getElementById('shortcutResults');
        this.button.addEventListener('click', () => this.toggle(!this.active));
        this.input.addEventListener('focus', () => this.refresh());
        this.input.addEventListener('click', () => {
            if (this.panel.hidden) this.refresh();
        });
        this.input.addEventListener('input', () => this.refresh());
        this.input.addEventListener('keydown', e => {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                App.doSearch();
            } else if (this.active && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
                e.preventDefault();
                const count = this.list.children.length;
                if (!count) return;
                const next =
                    e.key === 'ArrowDown'
                        ? this.selected + 1
                        : this.selected <= 0
                          ? count - 1
                          : this.selected - 1;
                this.select(next % count);
            }
        });
        this.list.addEventListener('click', e => {
            const option = e.target.closest('[role=option]');
            if (option) this.open(Number(option.dataset.index));
        });
        document.addEventListener('keydown', e => {
            if (document.querySelector('dialog[open]') || e.isComposing) return;
            if (e.key === 'Escape' && this.active) {
                e.preventDefault();
                this.toggle(false);
            } else if (e.altKey && e.code === 'KeyK' && this.input.getClientRects().length) {
                e.preventDefault();
                this.toggle(true);
            }
        });
        const hide = e => {
            if (!e.target.closest('.search-box, #localPanel')) this.hide();
        };
        document.addEventListener('pointerdown', hide);
        document.addEventListener('focusin', hide);
        this.refresh();
    },

    toggle(active) {
        if (active !== this.active) {
            if (active) this.webQuery = this.input.value;
            this.input.value = active ? '' : this.webQuery;
            this.active = active;
        }
        this.button.setAttribute('aria-pressed', String(active));
        document.getElementById('searchEngineSelector').hidden = active;
        document.getElementById('searchEngineDropdown').classList.remove('show');
        this.input.focus();
        this.refresh();
    },

    hide() {
        this.panel.hidden = true;
        this.input.setAttribute('aria-expanded', 'false');
        this.input.removeAttribute('aria-activedescendant');
    },

    refresh() {
        if (!this.input) return;
        this.input.placeholder = this.active ? I18N.t('localSearch') : I18N.t('searchPlaceholder');
        this.input.setAttribute('aria-label', this.input.placeholder);
        this.button.setAttribute('aria-label', I18N.t('localSearchHint'));
        if (!this.active || this.input !== document.activeElement) return this.hide();
        const tokens = this.input.value.trim().toLowerCase().split(/\s+/);
        const categories = new Map(Categories.categories.map(c => [c.id, Categories.displayName(c)]));
        const matches = Shortcuts.shortcuts.filter(s => {
            const text = [s.name, s.url, categories.get(s.categoryId)].join(' ').toLowerCase();
            return tokens.every(word => text.includes(word)) && /^(https?|file):\/\//i.test(s.url);
        });
        this.selected = -1;
        this.input.removeAttribute('aria-activedescendant');
        this.list.replaceChildren(
            ...matches.map((shortcut, i) => {
                const row = document.createElement('div');
                row.role = 'option';
                row.id = 'match-' + i;
                row.dataset.index = i;
                row.setAttribute('aria-selected', 'false');
                const name = document.createElement('strong');
                name.textContent = shortcut.name;
                const url = document.createElement('small');
                url.textContent = shortcut.url;
                const category = document.createElement('span');
                category.textContent = categories.get(shortcut.categoryId);
                row.append(name, url, category);
                return row;
            })
        );
        this.matches = matches;
        this.list.scrollTop = 0;
        document.getElementById('resultCount').textContent = matches.length
            ? I18N.format('localResults', { count: matches.length })
            : I18N.t('localEmpty');
        this.panel.hidden = false;
        this.input.setAttribute('aria-expanded', 'true');
    },

    select(index) {
        const rows = this.list.children;
        rows[this.selected]?.setAttribute('aria-selected', 'false');
        this.selected = index;
        const row = rows[index];
        row.setAttribute('aria-selected', 'true');
        this.input.setAttribute('aria-activedescendant', row.id);
        row.scrollIntoView({ block: 'nearest' });
    },

    open(index = this.selected) {
        if (this.panel.hidden) this.input.focus();
        const target = this.matches?.[Math.max(0, index)];
        if (target) window.location.href = target.url;
    },
};
