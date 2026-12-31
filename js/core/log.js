/** 仅在开发者工具中显式设置 MYTAB_DEBUG 时输出调试信息。 */
const Log = {
    debug(...args) {
        if (globalThis.MYTAB_DEBUG === true) console.debug('[MyTab]', ...args);
    },
};
