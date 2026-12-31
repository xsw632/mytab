/** 天气请求、缓存过期和乱序响应的处理。 */
const WeatherService = {
    weatherCache: new Map(),
    weatherRequests: new Map(),

    async refresh(widget, force, fetchWeather) {
        if (!widget || widget.type !== 'weather') return;
        const city = (widget?.data?.city || '').trim();
        if (!city) return;

        const ttl = 30 * 60 * 1000;
        if (!force && Date.now() - widget.data.lastFetched < ttl) return;
        if (this.weatherRequests.get(widget.id)?.city === city) return;

        const request = { city };
        this.weatherRequests.set(widget.id, request);
        try {
            const cached = this.weatherCache.get(city);
            const weather =
                !force && cached && Date.now() - cached.fetchedAt < ttl ? cached : await fetchWeather(city);
            if (!weather || this.weatherRequests.get(widget.id) !== request) return;
            this.weatherCache.set(city, weather);

            // 请求期间可能已在本页或其他页更换城市、删除组件或重新导入数据。
            await App.commit(
                ['widgets'],
                data => {
                    const current = data.widgets.find(w => w.id === widget.id && w.type === 'weather');
                    if (
                        !current ||
                        current.data.city.trim() !== city ||
                        this.weatherRequests.get(widget.id) !== request ||
                        current.data.lastFetched > weather.fetchedAt
                    )
                        return false;
                    current.data.last = weather.last;
                    current.data.lastFetched = weather.fetchedAt;
                },
                { widgetId: widget.id, background: true }
            );
        } catch (error) {
            console.warn('[Widgets] Weather fetch failed:', error);
        } finally {
            if (this.weatherRequests.get(widget.id) === request) this.weatherRequests.delete(widget.id);
        }
    },

    async fetchWeatherByCity(city) {
        const timeoutFetchJson = async (url, timeoutMs = 4000) => {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
            try {
                const res = await fetch(url, { signal: controller.signal });
                if (!res.ok) return null;
                return await res.json();
            } finally {
                clearTimeout(timeoutId);
            }
        };

        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`;
        const geo = await timeoutFetchJson(geoUrl, 4000);
        const first = geo?.results?.[0];
        if (!first) return null;

        const lat = first.latitude;
        const lon = first.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

        const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
        const wx = await timeoutFetchJson(wxUrl, 4000);
        const temp = wx?.current?.temperature_2m;
        const code = wx?.current?.weather_code;
        if (!Number.isFinite(temp)) return null;

        const fetchedAt = Date.now();
        return {
            fetchedAt,
            last: { temp: Math.round(temp), code: Number.isFinite(code) ? code : null },
        };
    },
};
