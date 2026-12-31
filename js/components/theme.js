/** 两个入口共用系统偏好，手动选择优先。 */
const Theme = {
    apply(settings) {
        if (!this.media) {
            this.media = matchMedia('(prefers-color-scheme: dark)');
            this.media.addEventListener('change', () => this.update());
        }
        this.preference = settings.theme || 'system';
        document.documentElement.dataset.shade = settings.wallpaperShade || 'medium';
        this.update();
    },
    update() {
        const system = this.media.matches ? 'dark' : 'light';
        document.documentElement.dataset.theme = this.preference === 'system' ? system : this.preference;
    },
};
