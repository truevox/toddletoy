/** The full-screen scrapbook: a dialog with one page of what was made. Knows nothing about the game. */
import { speakText, cancelSpeech } from '../../toys/toy-speech.js';
import { makeCard, namesFor } from './cards.js';
import { isolate, replay } from './isolate.js';

export const IDLE_CLOSE_MS = 30000;
const TOUCHES = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'];

const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};

export class ScrapbookView {
    /**
     * @param {Object} o
     * @param {Function} o.getMade - () => [{ key, from, item }], newest first
     * @param {Function} o.getCodes - () => enabled language codes, first first
     */
    constructor({ configManager, getMade, getCodes, onOpen, onClose }) {
        Object.assign(this, { configManager, getMade, getCodes, onOpen, onClose });
        this.el = null;
        this.idleTimer = null;
        this.returnTo = null;
        this.onKey = e => this.handleKey(e);
        this.onBack = () => this.close();
    }

    get isOpen() { return !!this.el; }

    open() {
        if (this.el) return;
        this.returnTo = document.activeElement;
        this.codes = this.getCodes();
        this.build();
        document.body.appendChild(this.el);
        window.addEventListener('keydown', this.onKey, true);
        window.addEventListener('popstate', this.onBack);
        this.onOpen?.();
        this.closeButton.focus();
        this.touched();
    }

    /** @param {Object} [o] - resume=false when the whole toy is being left */
    close({ resume = true } = {}) {
        if (!this.el) return;
        clearTimeout(this.idleTimer);
        window.removeEventListener('keydown', this.onKey, true);
        window.removeEventListener('popstate', this.onBack);
        cancelSpeech();
        this.el.remove();
        this.el = null;
        this.onClose?.({ resume });
        // Give focus back only to something a keyboard user had focused
        if (this.returnTo?.isConnected && this.returnTo !== document.body) this.returnTo.focus?.();
    }

    build() {
        const root = el('div', 'book-overlay');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'What I made');

        const head = el('div', 'book-head');
        const close = this.closeButton = el('button', 'book-close', '✕');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close the book');
        close.addEventListener('click', () => this.close());
        head.append(close);
        const grid = el('div', 'book-grid');
        this.getMade().forEach(entry => {
            const card = makeCard(entry, this.codes);
            card.addEventListener('click', () => this.speak(card, entry));
            grid.appendChild(card);
        });
        root.append(head, grid);
        TOUCHES.forEach(t => root.addEventListener(t, () => this.touched(), { capture: true, passive: true }));
        isolate(root);
        this.el = root;
    }

    speak(card, entry) {
        replay(card, 'bounce');
        namesFor(entry.item, this.codes).forEach((n, i) =>
            speakText(this.configManager, n.text, 1.1, n.code, i > 0));
    }

    /** Escape closes; Tab stays inside the dialog. */
    handleKey(e) {
        this.touched();
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.close();
        } else if (e.key === 'Tab') {
            const items = [...this.el.querySelectorAll('button')];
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
