/** Product catalog and UI availability only; not proof of purchase.
 * The live preview deliberately exposes all current toys. A future commerce
 * controller must supply verified ownership before opting out of preview.
 * Never accept ownership from a query parameter or an editable storage flag.
 */
const FREE = Object.freeze(['sandbox', 'globe', 'sand']);
const ALL = Object.freeze(['sandbox', 'orrery', 'globe', 'atoms', 'music', 'light', 'magnet', 'marble', 'sand', 'building', 'water', 'machine']);

export function createToyAccess({ preview = true, plusOwned = false } = {}) {
    const modes = preview === true || plusOwned === true ? ALL : FREE;
    return Object.freeze({
        canOpen: mode => modes.includes(mode),
        isTemporaryFree: mode => preview === true && plusOwned !== true && ALL.includes(mode) && !FREE.includes(mode),
        availableModes: () => [...modes]
    });
}
