/** The full-screen book: a dialog with five tabbed pages. Knows nothing about the game. */
import { speakText, cancelSpeech } from '../../toys/toy-speech.js';
import { PAGES, makeCard, wordsFor, hintNode } from './BookPages.js';
import { isolate, replay } from './isolate.js';

export const IDLE_CLOSE_MS = 30000;
const HINT_MS = 2500;
const TOUCHES = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'];

const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};

export class DiscoveryBook {
    /**
     * @param {Object} o
     * @param {Function} o.getPages - () => [{ page, entries }] (the catalogue)
     * @param {Object} o.discoveries - store with has(page, key)
     * @param {Function} o.getCodes - () => enabled language codes, first first
     * @param {Set<string>} o.newest - "page:key" of recent finds
     */
    constructor({ configManager, getPages, discoveries, getCodes, newest, onOpen, onClose }) {
        Object.assign(this, { configManager, getPages, discoveries, getCodes, newest, onOpen, onClose });
        this.el = null;
        this.page = PAGES[0].id;
        this.idleTimer = null;
        this.hintTimer = null;
        this.returnTo = null;
        this.onKey = e => this.handleKey(e);
        this.onBack = () => this.close();
    }

    get isOpen() { return !!this.el; }

    open(page) {
        if (this.el) return;
        this.returnTo = document.activeElement;
        this.pages = this.getPages();
        this.codes = this.getCodes();
        // Land on the page with the latest find, else where the reader left off
        const latest = [...this.newest].pop();
        this.page = page || (latest ? latest.split(':')[0] : this.page);
        this.build();
        document.body.appendChild(this.el);
        this.render();
        window.addEventListener('keydown', this.onKey, true);
        window.addEventListener('popstate', this.onBack);
        this.onOpen?.();
        this.tabs.get(this.page).focus();
        this.touched();
    }

    /** @param {Object} [o] - resume=false when the whole toy is being left */
    close({ resume = true } = {}) {
        if (!this.el) return;
        clearTimeout(this.idleTimer);
        clearTimeout(this.hintTimer);
        window.removeEventListener('keydown', this.onKey, true);
        window.removeEventListener('popstate', this.onBack);
        cancelSpeech();
        this.el.remove();
        this.el = null;
        this.newest.clear();
        this.onClose?.({ resume });
        // Give focus back only to something a keyboard user had focused
        if (this.returnTo?.isConnected && this.returnTo !== document.body) this.returnTo.focus?.();
    }

    build() {
        const root = el('div', 'book-overlay');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Discovery book');

        const head = el('div', 'book-head');
        this.progress = el('div', 'book-progress');
        const close = el('button', 'book-close', '✕');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close the book');
        close.addEventListener('click', () => this.close());
        const tablist = el('div', 'book-tabs');
        tablist.setAttribute('role', 'tablist');
        this.tabs = new Map(PAGES.map(p => {
            const tab = el('button', 'book-tab');
            tab.type = 'button';
            tab.dataset.page = p.id;
            tab.id = `book-tab-${p.id}`;
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-controls', 'book-panel');
            const icon = el('span', 'book-tab-icon', p.icon);
            icon.setAttribute('aria-hidden', 'true');
            tab.append(icon, el('span', 'book-tab-label', p.label));
            tab.addEventListener('click', () => this.select(p.id));
            tab.addEventListener('keydown', e => this.tabKey(e, p.id));
            tablist.appendChild(tab);
            return [p.id, tab];
        }));
        head.append(this.progress, close, tablist);

        this.grid = el('div', 'book-grid');
        this.grid.id = 'book-panel';
        this.grid.setAttribute('role', 'tabpanel');
        root.append(head, this.grid);
        TOUCHES.forEach(t => root.addEventListener(t, () => this.touched(), { capture: true, passive: true }));
        isolate(root);
        this.el = root;
    }

    select(page) {
        if (!this.el || page === this.page) return;
        this.page = page;
        this.render();
    }

    render() {
        this.tabs.forEach((tab, id) => {
            const on = id === this.page;
            tab.setAttribute('aria-selected', String(on));
            tab.tabIndex = on ? 0 : -1;
        });
        this.grid.setAttribute('aria-labelledby', `book-tab-${this.page}`);
        this.grid.textContent = '';
        this.grid.scrollTop = 0;
        const entries = this.pages.find(p => p.page === this.page)?.entries || [];
        let count = 0;
        entries.forEach(entry => {
            const found = this.discoveries.has(this.page, entry.key);
            if (found) count++;
            const newest = this.newest.has(`${this.page}:${entry.key}`);
            const card = makeCard(this.page, entry, { found, newest, codes: this.codes });
            card.addEventListener('click', () => (found ? this.speak(card, entry) : this.tease(card, entry)));
            this.grid.appendChild(card);
        });
        this.progress.textContent = `${count} / ${entries.length}`;
        const bar = el('div', 'book-bar');
        const fill = document.createElement('i');
        fill.style.width = `${entries.length ? (100 * count) / entries.length : 0}%`;
        bar.appendChild(fill);
        bar.setAttribute('aria-hidden', 'true');
        this.progress.appendChild(bar);
    }

    speak(card, entry) {
        replay(card, 'bounce');
        wordsFor(this.page, entry, this.codes).forEach((n, i) =>
            speakText(this.configManager, n.text, 1.1, n.code, i > 0));
    }

    tease(card, entry) {
        replay(card, 'wiggle');
        clearTimeout(this.hintTimer);
        this.grid.querySelectorAll('.book-hint').forEach(h => h.remove());
        const hint = hintNode(entry.hint);
        if (!hint) return;
        card.appendChild(hint);
        this.hintTimer = setTimeout(() => hint.remove(), HINT_MS);
    }

    tabKey(e, id) {
        const ids = PAGES.map(p => p.id);
        const i = ids.indexOf(id);
        const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: ids.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const next = ids[(to + ids.length) % ids.length];
        this.select(next);
        this.tabs.get(next).focus();
    }

    /** Escape closes; Tab stays inside the dialog. */
    handleKey(e) {
        this.touched();
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.close();
        } else if (e.key === 'Tab') {
            const items = [...this.el.querySelectorAll('button')].filter(b => b.tabIndex !== -1);
            const edge = e.shiftKey ? items[0] : items[items.length - 1];
            const inside = this.el.contains(document.activeElement);
            if (!inside || document.activeElement === edge) {
                e.preventDefault();
                items[e.shiftKey ? items.length - 1 : 0]?.focus();
            }
        }
    }

    touched() {
        clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout(() => this.close(), IDLE_CLOSE_MS);
    }
}
