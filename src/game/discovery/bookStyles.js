/** Styles for the book button and the discovery book (injected once). */
const STYLE_ID = 'discovery-book-styles';

const CSS = `
.book-btn {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 60px);
    right: calc(env(safe-area-inset-right, 0px) + 8px);
    width: 44px; height: 44px; padding: 0;
    display: flex; align-items: center; justify-content: center;
    background: rgba(255, 255, 255, 0.92); border: 2px solid #7a5cd0; border-radius: 14px;
    z-index: 900; cursor: pointer; touch-action: none;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
}
.book-btn svg { width: 30px; height: 30px; pointer-events: none; }
.book-btn:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.book-btn.bounce { animation: book-bounce 0.9s ease; }
.book-fly {
    position: fixed; left: 0; top: 0; z-index: 901; pointer-events: none;
    font-size: 56px; line-height: 1;
}

.book-overlay {
    position: fixed; inset: 0; z-index: 950; display: flex; flex-direction: column;
    background: linear-gradient(#fff6dc, #ffe9f1); color: #2b2150;
    font-family: Arial, "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif;
    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
    user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
}
.book-overlay button { font-family: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
.book-overlay button:focus-visible { outline: 3px solid #5b3fd1; outline-offset: 2px; }
.book-head {
    display: grid; grid-template-columns: 1fr auto; grid-template-areas: "progress close" "tabs tabs";
    gap: 8px; padding: 8px 8px 0;
}
.book-progress { grid-area: progress; align-self: center; min-width: 0; font-weight: 700; font-size: 17px; }
.book-bar { height: 10px; max-width: 260px; margin-top: 5px; border-radius: 5px; background: rgba(43, 33, 80, 0.12); overflow: hidden; }
.book-bar i { display: block; height: 100%; border-radius: 5px; background: linear-gradient(90deg, #ffb02e, #ff5d8f); }
.book-close {
    grid-area: close; width: 52px; height: 52px; border-radius: 50%; border: 0;
    background: #5b3fd1; font-size: 26px; font-weight: 700; line-height: 1;
}
.book-overlay button.book-close { color: #fff; }
.book-tabs { grid-area: tabs; display: flex; gap: 4px; }
.book-tab {
    flex: 1 1 0; min-width: 0; min-height: 58px; padding: 4px 0; border: 2px solid transparent; border-radius: 14px;
    background: rgba(255, 255, 255, 0.55); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
}
.book-tab[aria-selected="true"] { background: #fff; border-color: #5b3fd1; box-shadow: 0 2px 6px rgba(43, 33, 80, 0.18); }
.book-tab .book-tab-icon { font-size: 26px; line-height: 1.1; }
.book-tab .book-tab-label { font-size: 11px; font-weight: 700; }
.book-grid {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
    display: grid; grid-template-columns: repeat(auto-fill, minmax(102px, 1fr)); grid-auto-rows: max-content;
    gap: 8px; padding: 12px 8px; align-content: start;
}
.book-card {
    position: relative; min-width: 0; min-height: 118px; padding: 8px 4px; border: 0; border-radius: 18px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
    background: rgba(43, 33, 80, 0.07);
}
.book-card.found { background: #fff; box-shadow: 0 3px 8px rgba(43, 33, 80, 0.16); }
.book-glyph { position: relative; height: 60px; display: flex; align-items: center; justify-content: center; font-size: 46px; line-height: 1; font-weight: 800; }
.book-glyph svg { width: 54px; height: 54px; }
.book-card:not(.found) .book-glyph .book-art { filter: brightness(0); opacity: 0.16; }
.book-q { position: absolute; font-size: 30px; font-weight: 800; color: #5b3fd1; opacity: 0.75; }
.book-q.aside { position: static; margin-left: 2px; font-size: 24px; }
.book-badge {
    position: absolute; left: 100%; top: -2px; margin-left: -4px; padding: 2px 4px; border-radius: 12px;
    background: #fff; border: 2px solid #5b3fd1; font-size: 18px; font-weight: 400;
}
.book-card.newest .book-badge { top: 14px; }
.book-name { font-size: 17px; font-weight: 700; max-width: 100%; overflow-wrap: anywhere; text-align: center; }
.book-name2 { font-size: 13px; opacity: 0.7; max-width: 100%; overflow-wrap: anywhere; text-align: center; }
.book-slots { font-size: 17px; font-weight: 700; opacity: 0.55; white-space: nowrap; }
.book-hint {
    position: absolute; left: 4px; right: 4px; bottom: 4px; padding: 4px 2px; border-radius: 12px;
    background: #2b2150; color: #fff; font-size: 15px; font-weight: 700; text-align: center;
}
.book-card.newest::after { content: "✨"; position: absolute; top: 4px; right: 6px; font-size: 18px; animation: book-sparkle 1.6s ease-in-out infinite; }
.book-card.bounce .book-glyph { animation: book-bounce 0.7s ease; }
.book-card.wiggle .book-glyph { animation: book-wiggle 0.5s ease; }
.book-empty { grid-column: 1 / -1; text-align: center; font-size: 40px; opacity: 0.4; padding: 24px; }

@media (min-width: 700px) {
    .book-head { grid-template-columns: 170px 1fr auto; grid-template-areas: "progress tabs close"; gap: 14px; padding: 10px 14px 0; }
    .book-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; padding: 14px; }
    .book-name { font-size: 21px; }
    .book-name2 { font-size: 17px; }
}
@keyframes book-bounce { 0%, 100% { transform: scale(1); } 30% { transform: scale(1.28); } 55% { transform: scale(0.9); } 75% { transform: scale(1.08); } }
@keyframes book-wiggle { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-9deg); } 75% { transform: rotate(9deg); } }
@keyframes book-sparkle { 0%, 100% { transform: scale(0.8); opacity: 0.7; } 50% { transform: scale(1.2); opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
    .book-btn.bounce, .book-card.bounce .book-glyph, .book-card.wiggle .book-glyph, .book-card.newest::after { animation: none; }
}
`;

export function injectBookStyles(doc = document) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
}
