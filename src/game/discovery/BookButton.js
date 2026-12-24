/** The small book button under the parent exit button. A tap opens the book. */
import { isolate, reducedMotion, replay } from './isolate.js';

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
        b.setAttribute('aria-label', 'Discovery book');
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
        this.flyer = null;
    }

    show() { this.el.style.display = 'flex'; }
    hide() { this.el.style.display = 'none'; this.clearFlyer(); }
    get visible() { return this.el.style.display !== 'none'; }

    /** A friendly bounce; the found thing flies in from `from` when motion is welcome. */
    celebrate(art, from) {
        if (!this.visible) return;
        replay(this.el, 'bounce');
        this.clearFlyer();
        if (!art || reducedMotion()) return;
        const fly = document.createElement('div');
        fly.className = 'book-fly';
        fly.setAttribute('aria-hidden', 'true');
        fly.appendChild(art);
        document.body.appendChild(fly);
        if (typeof fly.animate !== 'function') { fly.remove(); return; }
        const to = this.el.getBoundingClientRect();
        const start = from || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        const at = (x, y, s) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
        this.flyer = fly;
        fly.animate([
            { transform: at(start.x, start.y, 1), opacity: 1 },
            { transform: at(to.left + to.width / 2, to.top + to.height / 2, 0.3), opacity: 0.2 },
        ], { duration: 800, easing: 'ease-in', fill: 'forwards' }).onfinish = () => fly.remove();
    }

    clearFlyer() { this.flyer?.remove(); this.flyer = null; }
    destroy() { this.clearFlyer(); this.el.remove(); }
}
