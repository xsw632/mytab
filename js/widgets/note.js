/** 先转义用户内容，再渲染便签支持的 Markdown 子集。 */
const NoteWidget = {
    render(widget, title) {
        const pinned = widget?.data?.pinned === true;
        const content = typeof widget?.data?.content === 'string' ? widget.data.content : '';
        return {
            title,
            badgeHtml: pinned ? '📌' : '📝',
            bodyHtml: `<div class="note-content">${content.trim() ? this.renderSimpleMarkdown(content.trim()) : `<span class="note-placeholder">${Dom.escapeHtml(I18N.t('noteClickToEditContent'))}</span>`}</div>`,
        };
    },

    renderSimpleMarkdown(text) {
        const escaped = Dom.escapeHtml(text || '');
        return escaped
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(/\n/g, '<br>');
    },
};
