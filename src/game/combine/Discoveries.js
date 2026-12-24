/**
 * The discovery store: what this child has made, per book page, on this device only.
 * A throwing or corrupt storage never stops the toy (it then remembers in memory).
 */
export const PAGES = ['colours', 'numbers', 'words', 'letters', 'surprises'];

export { buildCatalogue } from './Catalogue.js';
const KEY = 'toddletoy_discoveries_v1';

export class Discoveries {
    /** @param storage object with getItem/setItem/removeItem (may throw) */
    constructor(storage) {
        this.storage = storage;
        this.load();
    }

    load() {
        this.pages = new Map(PAGES.map(p => [p, new Set()]));
        try {
            const saved = JSON.parse(this.storage.getItem(KEY));
            PAGES.forEach(page => {
                const keys = saved && saved[page];
                if (!Array.isArray(keys)) return;
                keys.forEach(k => { if (typeof k === 'string' && k) this.pages.get(page).add(k); });
            });
        } catch (_) { /* unavailable or corrupt: start fresh */ }
    }

    has(page, key) { return !!this.pages.get(page)?.has(key); }

    /** Record a discovery. Returns { isNew, count } (count: all pages together). */
    add(page, key) {
        const found = this.pages.get(page);
        if (!found || typeof key !== 'string' || !key || found.has(key)) {
            return { isNew: false, count: this.count };
        }
        found.add(key);
        this.save();
        return { isNew: true, count: this.count };
    }

    /** Keys found on a page, oldest first. */
    list(page) { return [...(this.pages.get(page) || [])]; }

    get count() {
        return PAGES.reduce((sum, p) => sum + this.pages.get(p).size, 0);
    }

    save() {
        const data = Object.fromEntries(PAGES.map(p => [p, this.list(p)]));
        try { this.storage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* in memory only */ }
    }

    clear() {
        this.pages = new Map(PAGES.map(p => [p, new Set()]));
        try { this.storage.removeItem(KEY); } catch (_) { /* ignore */ }
    }
}
