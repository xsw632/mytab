/** 天气卡片与上次更新时间。 */
const WeatherWidget = {
    weatherAge(timestamp) {
        if (!Number.isFinite(timestamp)) return '';
        const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
        return I18N.format('minutesAgo', { minutes });
    },

    render(widget, title) {
        const city = (widget?.data?.city || '').trim();
        const last = widget?.data?.last;
        const ageStr = this.weatherAge(widget.data.lastFetched);

        if (last && typeof last.temp === 'number') {
            return {
                title,
                badgeHtml: '🌦️',
                bodyHtml: `
                  <div class="wx-row">
                    <div class="wx-city">${Dom.escapeHtml(city || I18N.t('weatherLabel'))}</div>
                    <button class="widget-action widget-weather-refresh" data-id="${Dom.escapeHtml(widget.id)}" title="${Dom.escapeHtml(I18N.t('weatherRefresh'))}">${Dom.escapeHtml(I18N.t('weatherRefresh'))}</button>
                  </div>
                  <div class="wx-temp">${last.temp}<span class="wx-unit">°C</span></div>
                  <div class="wx-meta">${Dom.escapeHtml(ageStr)}</div>
                `,
            };
        }

        return {
            title,
            badgeHtml: '🌦️',
            bodyHtml: `
              <div class="wx-row">
                <div class="wx-city">${Dom.escapeHtml(city || I18N.t('weatherNotSetCity'))}</div>
                <button class="widget-action widget-weather-refresh" data-id="${Dom.escapeHtml(widget.id)}" title="${Dom.escapeHtml(I18N.t('weatherRefresh'))}">${Dom.escapeHtml(I18N.t('weatherGet'))}</button>
              </div>
              <div class="wx-meta">${Dom.escapeHtml(I18N.t('weatherHint'))}</div>
            `,
        };
    },
};
