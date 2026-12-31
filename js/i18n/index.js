const I18N = {
    current: 'zh_CN',
    dict: {},

    normalize(lang) {
        if (!lang) return 'zh_CN';
        const v = String(lang).trim();
        if (v === 'zh' || v === 'zh-CN' || v === 'zh_CN') return 'zh_CN';
        if (v === 'en' || v === 'en_US') return 'en';
        if (v === 'fr') return 'fr';
        if (v === 'es') return 'es';
        if (v === 'ja' || v === 'ja_JP') return 'ja';
        if (v === 'de' || v === 'de_DE') return 'de';
        if (v === 'it' || v === 'it_IT') return 'it';
        if (v === 'ko' || v === 'ko_KR') return 'ko';
        return 'zh_CN';
    },

    t(key) {
        const lang = this.current;
        return this.dict?.[lang]?.[key] ?? this.dict?.zh_CN?.[key] ?? key;
    },

    format(key, vars) {
        let s = this.t(key);
        if (!vars) return s;
        Object.entries(vars).forEach(([k, v]) => {
            s = s.replaceAll(`{${k}}`, String(v));
        });
        return s;
    },

    setLanguage(lang) {
        this.current = this.normalize(lang);
        document.documentElement.lang = this.current === 'zh_CN' ? 'zh-CN' : this.current;
    },

    locale() {
        switch (this.current) {
            case 'en':
                return 'en-US';
            case 'fr':
                return 'fr-FR';
            case 'es':
                return 'es-ES';
            case 'ja':
                return 'ja-JP';
            case 'de':
                return 'de-DE';
            case 'it':
                return 'it-IT';
            case 'ko':
                return 'ko-KR';
            case 'zh_CN':
            default:
                return 'zh-CN';
        }
    },

    weekHeaders() {
        switch (this.current) {
            case 'en':
                return ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
            case 'fr':
                return ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
            case 'es':
                return ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
            case 'ja':
                return ['日', '月', '火', '水', '木', '金', '土'];
            case 'de':
                return ['S', 'M', 'D', 'M', 'D', 'F', 'S'];
            case 'it':
                return ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
            case 'ko':
                return ['일', '월', '화', '수', '목', '금', '토'];
            case 'zh_CN':
            default:
                return ['日', '一', '二', '三', '四', '五', '六'];
        }
    },

    applyToElement(el) {
        const key = el.getAttribute('data-i18n');
        if (key) el.textContent = this.t(key);

        const pKey = el.getAttribute('data-i18n-placeholder');
        if (pKey) el.setAttribute('placeholder', this.t(pKey));

        const tKey = el.getAttribute('data-i18n-title');
        if (tKey) el.setAttribute('title', this.t(tKey));
    },

    apply(lang) {
        this.setLanguage(lang);
        document.title = this.t('pageTitle');
        document.querySelectorAll('[data-i18n], [data-i18n-placeholder], [data-i18n-title]').forEach(el => {
            this.applyToElement(el);
        });
    },
};

window.I18N = I18N;
