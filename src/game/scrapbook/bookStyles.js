/** Styles for the book button and the scrapbook (injected once). */
const STYLE_ID = 'scrapbook-styles';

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

.book-overlay {
    position: fixed; inset: 0; z-index: 950; display: flex; flex-direction: column;
    background: linear-gradient(#fff6dc, #ffe9f1); color: #2b2150;
    font-family: Arial, "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif;
    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
    user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
}
.book-overlay button { font-family: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
.book-overlay button:focus-visible { outline: 3px solid #5b3fd1; outline-offset: 2px; }
.book-head { display: flex; justify-content: flex-end; padding: 8px 8px 0; }
.book-close {
    width: 52px; height: 52px; border-radius: 50%; border: 0;
    background: #5b3fd1; font-size: 26px; font-weight: 700; line-height: 1;
}
.book-overlay button.book-close { color: #fff; }
.book-grid {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
    display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); grid-auto-rows: max-content;
    gap: 10px; padding: 12px 10px; align-content: start;
}
.book-card {
    min-width: 0; min-height: 150px; padding: 10px 6px; border: 0; border-radius: 18px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    background: #fff; box-shadow: 0 3px 8px rgba(43, 33, 80, 0.16);
}
.book-recipe {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px;
    font-size: 24px; font-weight: 800; line-height: 1.1;
}
.book-recipe svg { display: block; width: 26px; height: 26px; }
.book-plus { font-size: 18px; opacity: 0.55; }
.book-glyph { min-height: 72px; display: flex; align-items: center; justify-content: center; font-size: 56px; line-height: 1; font-weight: 800; }
.book-glyph svg { width: 64px; height: 64px; }
.book-tinted { text-shadow: 0 0 2px #2b2150, 0 0 2px #2b2150; }
.book-name { font-size: 17px; font-weight: 700; max-width: 100%; overflow-wrap: anywhere; text-align: center; }
.book-name2 { font-size: 14px; opacity: 0.75; max-width: 100%; overflow-wrap: anywhere; text-align: center; }
.book-card.bounce .book-glyph { animation: book-bounce 0.7s ease; }

@media (min-width: 700px) {
    .book-head { padding: 10px 14px 0; }
    .book-grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; padding: 14px; }
    .book-name { font-size: 21px; }
    .book-name2 { font-size: 17px; }
}
@keyframes book-bounce { 0%, 100% { transform: scale(1); } 30% { transform: scale(1.28); } 55% { transform: scale(0.9); } 75% { transform: scale(1.08); } }
@media (prefers-reduced-motion: reduce) { .book-card.bounce .book-glyph { animation: none; } }
`;

export function injectBookStyles(doc = document) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
}
