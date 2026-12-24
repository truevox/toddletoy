/** Nothing that starts on the book's DOM may reach the game (same list as the exit button). */
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup',
    'touchstart', 'touchmove', 'touchend', 'click', 'dblclick', 'wheel', 'keydown', 'keyup'];

export function isolate(el) {
    EVENTS.forEach(type => el.addEventListener(type, e => e.stopPropagation(), { passive: true }));
    el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
}

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

/** Restart a one-shot CSS animation class. */
export function replay(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
}
