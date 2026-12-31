/** 按当前语言生成日历。日期参数允许测试月界与闰年。 */
const CalendarWidget = {
    render(widget, title, now = new Date()) {
        const year = now.getFullYear();
        const monthIndex = now.getMonth();
        const today = now.getDate();

        const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
        const firstDay = new Date(year, monthIndex, 1).getDay();
        const weekHeaders = window.I18N ? I18N.weekHeaders() : ['日', '一', '二', '三', '四', '五', '六'];

        const cells = [];
        for (let i = 0; i < firstDay; i++) cells.push('');
        for (let d = 1; d <= daysInMonth; d++) cells.push(String(d));
        while (cells.length % 7 !== 0) cells.push('');

        const gridHtml = `
          <div class="cal-grid" style="--weeks:${cells.length / 7}">
            ${weekHeaders.map(w => `<div class="cal-head">${w}</div>`).join('')}
            ${cells
                .map(v => {
                    if (!v) return `<div class="cal-cell empty"></div>`;
                    const isToday = Number(v) === today;
                    return `<div class="cal-cell ${isToday ? 'today' : ''}">${v}</div>`;
                })
                .join('')}
          </div>
        `;

        return {
            title,
            badgeHtml: '📅',
            bodyHtml: `
              <div class="cal-meta">${Dom.escapeHtml(now.toLocaleDateString(window.I18N ? I18N.locale() : 'zh-CN', { year: 'numeric', month: 'long' }))}</div>
              ${gridHtml}
            `,
        };
    },
};
