import { createToyAccess } from './ToyAccess.js';

// Phones, either way up: smaller cards with the picture beside the words, so
// the toy cards stay compact and reachable. (!important beats the inline styles.)
const COMPACT_CSS = `
#toy-mode-selector .toy-card-status { display: inline-block; color: #f5e0b2; font-size: .75rem; font-weight: normal; margin-left: .4em; white-space: normal; }
#toy-mode-selector .toy-preview-note { color: #cbd5e1; font-size: .85rem; margin: 8px 0 0; max-width: 38em; line-height: 1.35; }
@media (max-width: 600px), (max-height: 500px) {
  #toy-mode-selector { padding: 10px !important; }
  #toy-mode-selector .toy-selector-header { margin-bottom: 12px !important; }
  #toy-mode-selector h1 { font-size: 1.6rem !important; margin-bottom: 2px !important; }
  #toy-mode-selector .toy-grid { gap: 10px !important; }
  #toy-mode-selector .toy-card { display: grid; grid-template-columns: auto 1fr; column-gap: 12px;
    align-content: center; align-items: center; text-align: left !important;
    padding: 12px !important; border-radius: 14px !important; }
  #toy-mode-selector .toy-card-emoji { grid-row: 1 / span 2; font-size: 2.4rem !important; margin: 0 !important; }
  #toy-mode-selector .toy-card-title { font-size: 1.1rem !important; margin-bottom: 3px !important; }
  #toy-mode-selector .toy-card-desc { font-size: 0.82rem !important; line-height: 1.35 !important; }
  #toy-mode-selector .toy-version { margin: 8px 0 0 !important; }
}
@media (max-height: 500px) and (min-width: 600px) {
  #toy-mode-selector .toy-grid { grid-template-columns: 1fr 1fr !important; }
}
`;

/**
 * ToyModeSelector - Entry screen for choosing a toy mode
 * Shown before the configuration page
 */
export class ToyModeSelector {
    constructor(router, configManager, toyAccess = createToyAccess()) {
        this.router = router;
        this.configManager = configManager;
        this.toyAccess = toyAccess;
        this.container = null;
    }

    show() {
        if (!this.container) {
            this.container = this._buildContainer();
            document.body.appendChild(this.container);
        }
        this.container.style.display = 'flex';
    }

    hide() {
        if (this.container) {
            this.container.style.display = 'none';
        }
    }

    destroy() {
        if (this.container && this.container.parentNode) {
            this.container.parentNode.removeChild(this.container);
            this.container = null;
        }
    }

    _buildContainer() {
        const el = document.createElement('div');
        el.id = 'toy-mode-selector';
        el.style.cssText = `
            position: fixed; inset: 0;
            background: radial-gradient(ellipse at 30% 20%, #0d2137 0%, #000510 70%);
            display: flex; flex-direction: column;
            z-index: 1000; overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            padding: 20px; box-sizing: border-box;
            font-family: Arial, sans-serif;
        `;

        // Inner wrapper uses margin:auto to centre when there is spare room, but
        // (unlike justify-content:center) never pushes the top out of scroll range.
        const inner = document.createElement('div');
        inner.className = 'toy-selector-inner';
        inner.style.cssText = `
            margin: auto; width: 100%; max-width: 760px;
            display: flex; flex-direction: column; align-items: center;
        `;

        const style = document.createElement('style');
        style.textContent = COMPACT_CSS;
        el.appendChild(style);

        const header = document.createElement('div');
        header.className = 'toy-selector-header';
        header.style.cssText = 'text-align:center; margin-bottom: 32px;';
        header.innerHTML = `
            <h1 style="
                color: #fff; margin: 0 0 10px;
                font-size: clamp(1.8rem, 5vw, 3.2rem);
                text-shadow: 0 0 40px rgba(100,180,255,0.5);
                letter-spacing: -0.5px;
            ">🧸 ToddleToy</h1>
            <p style="color: rgba(255,255,255,0.6); margin: 0; font-size: clamp(0.9rem,2.5vw,1.15rem);">
                Part of the Bitstream Family
            </p>
        `;
        inner.appendChild(header);

        const grid = document.createElement('div');
        grid.className = 'toy-grid';
        // Responsive catalog: two columns where there is room, else one.
        grid.style.cssText = `
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(min(max(260px, 40%), 100%), 1fr));
            gap: 20px; width: 100%;
        `;

        const cards = [
            { mode: 'sandbox', emoji: '🧸', title: 'Play Table',
              desc: 'Tap to create shapes, letters, numbers & emojis with sounds and colors!',
              borderColor: '#4CAF50', bgColor: '#1b4a22' },
            { mode: 'orrery',  emoji: '🌞', title: 'Space Table',
              desc: 'Spin time around the Sun, fly to each planet and find out what makes it special!',
              borderColor: '#FF9800', bgColor: '#4a2d00' },
            { mode: 'globe',   emoji: '🌍', title: 'Globe Table',
              desc: 'Spin and zoom the Earth, and tap any country to hear its name!',
              borderColor: '#2196F3', bgColor: '#0a2444' },
            { mode: 'atoms',   emoji: '⚛️', title: 'Atomic Table',
              desc: 'Balls with hands. See what they turn into when they hold on!',
              borderColor: '#B46CE0', bgColor: '#35154a' },
            { mode: 'music', emoji: '🎵', title: 'Music Table',
              desc: 'Play xylophone, bells, piano and drums. Make your own loops!',
              borderColor: '#F2A9D3', bgColor: '#4b2c55' },
            { mode: 'light', emoji: '🌈', title: 'Light Table',
              desc: 'Mix colored lights and tiles, or make rainbows with a prism!',
              borderColor: '#78DDEB', bgColor: '#22495a' },
            { mode: 'magnet', emoji: '🧲', title: 'Magnet Table',
              desc: 'Flip magnets, pull steel and explore iron filings!',
              borderColor: '#F09A9A', bgColor: '#4b3449' },
            { mode: 'marble', emoji: '🔴', title: 'Marble Table',
              desc: 'Build curved tracks, ramps and funnels. Keep marbles rolling!',
              borderColor: '#F7C773', bgColor: '#4b4032' },
            { mode: 'sand', emoji: '🏖️', title: 'Sand Table',
              desc: 'Draw in the sand, make hills and valleys, and roll balls down your slopes!',
              borderColor: '#E3B77F', bgColor: '#5a493d' },
            { mode: 'building', emoji: '🧱', title: 'Building Table',
              desc: 'Stack colorful blocks, build towers and bridges, then knock them down!',
              borderColor: '#AECFBA', bgColor: '#354e57' },
            { mode: 'water', emoji: '🌊', title: 'Water Table',
              desc: 'Pour water, dig channels, build dams and float boats and ducks!',
              borderColor: '#8DD9ED', bgColor: '#284e66' },
            { mode: 'machine', emoji: '⚙️', title: 'Machine Table',
              desc: 'Make gears turn, connect pulleys with belts, and power little machines!',
              borderColor: '#D9B77C', bgColor: '#594b40' },
        ];

        cards.filter(({ mode }) => this.toyAccess.canOpen(mode)).forEach(({ mode, emoji, title, desc, borderColor, bgColor }) => {
            const temporary = this.toyAccess.isTemporaryFree(mode);
            const card = this._buildCard(emoji, title, desc, borderColor, bgColor, temporary);
            card.dataset.mode = mode;

            // Accessibility: keyboard and screen-reader support
            card.setAttribute('role', 'button');
            card.tabIndex = 0;
            card.setAttribute('aria-label', `${title}. ${desc}${temporary ? " Temporarily free." : ""}`);

            card.addEventListener('click', () => this._selectMode(mode));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this._selectMode(mode);
                }
            });
            card.addEventListener('focus', () => {
                card.style.outline = '3px solid rgba(255,255,255,0.9)';
                card.style.outlineOffset = '4px';
            });
            card.addEventListener('blur', () => {
                card.style.outline = 'none';
                card.style.outlineOffset = '0';
            });

            grid.appendChild(card);
        });

        inner.appendChild(grid);
        if (cards.some(({mode}) => this.toyAccess.isTemporaryFree(mode))) {
            const note = document.createElement('p');
            note.className = 'toy-preview-note';
            note.textContent = 'All tables are open during this preview. Tables marked Temporarily free are planned for ToddleToy Plus. No payment required.';
            inner.appendChild(note);
        }

        const version = document.createElement('p');
        version.className = 'toy-version';
        version.textContent = `v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'}`;
        version.style.cssText = 'color:rgba(255,255,255,0.25); margin-top:40px; font-size:0.75rem;';
        inner.appendChild(version);

        el.appendChild(inner);
        return el;
    }

    _buildCard(emoji, title, desc, borderColor, bgColor, temporary = false) {
        const card = document.createElement('div');
        card.className = 'toy-card';
        card.style.cssText = `
            background: linear-gradient(145deg, ${bgColor} 0%, ${bgColor}cc 100%);
            border: 2px solid ${borderColor};
            border-radius: 20px; padding: 32px 24px; min-height: 44px;
            touch-action: manipulation;
            cursor: pointer; text-align: center;
            transition: transform 0.18s ease, box-shadow 0.18s ease;
            user-select: none; -webkit-tap-highlight-color: transparent;
            box-shadow: 0 4px 20px rgba(0,0,0,0.4);
        `;

        const emojiEl = document.createElement('div');
        emojiEl.className = 'toy-card-emoji';
        emojiEl.style.cssText = 'font-size: clamp(2.5rem,8vw,4rem); margin-bottom: 14px; line-height:1;';
        emojiEl.textContent = emoji;

        const titleEl = document.createElement('div');
        titleEl.className = 'toy-card-title';
        titleEl.style.cssText = 'color:#fff; font-size:clamp(1.1rem,3vw,1.4rem); font-weight:700; margin-bottom:10px;';
        titleEl.textContent = title;
        if (temporary) {
            const status = document.createElement('span');
            status.className = 'toy-card-status';
            status.textContent = 'Temporarily free';
            titleEl.appendChild(status);
        }

        const descEl = document.createElement('div');
        descEl.className = 'toy-card-desc';
        descEl.style.cssText = 'color:rgba(255,255,255,0.68); font-size:clamp(0.8rem,2vw,0.95rem); line-height:1.55;';
        descEl.textContent = desc;

        card.appendChild(emojiEl);
        card.appendChild(titleEl);
        card.appendChild(descEl);

        // Hover / press effects via addEventListener (no inline handlers)
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-4px) scale(1.03)';
            card.style.boxShadow = `0 12px 40px ${borderColor}55`;
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = '';
            card.style.boxShadow = '0 4px 20px rgba(0,0,0,0.4)';
        });
        card.addEventListener('mousedown', () => {
            card.style.transform = 'scale(0.97)';
        });
        card.addEventListener('mouseup', () => {
            card.style.transform = 'translateY(-4px) scale(1.03)';
        });

        return card;
    }

    _selectMode(mode) {
        if (!this.toyAccess.canOpen(mode)) return;
        switch (mode) {
            case 'sandbox':
                if (this.configManager && this.configManager.shouldSkipConfig()) {
                    this.router.allowToyAccess();
                    this.router.navigate('/toy');
                } else {
                    this.router.navigate('/config');
                }
                break;
            case 'orrery':
                this.router.navigate('/orrery');
                break;
            case 'globe':
                this.router.navigate('/globe');
                break;
            case 'atoms':
                this.router.navigate('/atoms');
                break;
            case 'music':
                this.router.navigate('/music');
                break;
            case 'light':
                this.router.navigate('/light');
                break;
            case 'magnet':
                this.router.navigate('/magnet');
                break;
            case 'marble':
                this.router.navigate('/marble');
                break;
            case 'sand':
                this.router.navigate('/sand');
                break;
            case 'building':
                this.router.navigate('/building');
                break;
            case 'water':
                this.router.navigate('/water');
                break;
            case 'machine':
                this.router.navigate('/machine');
                break;
        }
    }
}
