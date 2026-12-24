/**
 * The scrapbook: what a child has made during this visit, and how.
 * Deliberately not a collection: it has no total, knows nothing about what has not
 * been made, is never saved, and starts empty each time the sandbox is opened.
 */
/** Plenty for one visit; older ones quietly fall out so the page stays light. */
export const KEPT = 60;

const mark = (item = {}) => [item.type, item.emoji || item.value, item.color?.value || ''].join(':');

export class Scrapbook {
    constructor() { this.made = []; }

    /**
     * Remember one combination. Making the same thing the same way again just brings it to the front.
     * @param {{from: Object[], item: Object}} entry - itemData of the parts, and of what they made
     */
    add({ from = [], item }) {
        const key = `${from.map(mark).join('+')}=${mark(item)}`;
        this.made = [{ key, from, item }, ...this.made.filter(e => e.key !== key)].slice(0, KEPT);
    }

    /** Newest first. */
    list() { return [...this.made]; }

    get isEmpty() { return this.made.length === 0; }

    clear() { this.made = []; }
}
