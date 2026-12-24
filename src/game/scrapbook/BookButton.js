/** The small book button under the parent exit button. A tap opens the book. */
import { isolate } from './isolate.js';

const ICON = `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
  <path d="M16 8C12 5 7 5 3 6.5V25c4-1.5 9-1.5 13 1.5z" fill="#ffb02e"/>
  <path d="M16 8c4-3 9-3 13-1.5V25c-4-1.5-9-1.5-13 1.5z" fill="#ff5d8f"/>
  <path d="M16 8v18.5" stroke="#5b3fd1" stroke-width="2" stroke-linecap="round"/>
</svg>`;

export class BookButton {
    constructor({ onOpen, parent = document.body }) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'book-btn';
        b.setAttribute('aria-label', 'What I made');
        b.setAttribute('aria-haspopup', 'dialog');
        b.innerHTML = ICON;
        b.style.display = 'none';
        isolate(b);
        // Do not take focus on a tap: the baby keyboard's Space/Enter must stay with the game
        b.addEventListener('mousedown', e => e.preventDefault());
        b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
        b.addEventListener('click', () => onOpen());
        parent.appendChild(b);
        this.el = b;
    }

    show() { this.el.style.display = 'flex'; }
    hide() { this.el.style.display = 'none'; }
    get visible() { return this.el.style.display !== 'none'; }
    destroy() { this.el.remove(); }
}
