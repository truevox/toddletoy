/**
 * @jest-environment jsdom
 */
import { installScrapbook } from '../src/game/scrapbook/installScrapbook.js';
import { Scrapbook, KEPT } from '../src/game/scrapbook/Scrapbook.js';

const letter = value => ({ value, type: 'letter' });
const CAT = { value: 'Cat', type: 'emoji', emoji: '🐱', en: 'Cat', es: 'Gato' };
const number = (value, en, es) => ({ value, type: 'number', en, es });
const five = { from: [number(2, 'Two', 'Dos'), number(3, 'Three', 'Tres')], item: number(5, 'Five', 'Cinco') };
const cat = { from: [...'CAT'].map(letter), item: CAT };

function emitter() {
    const map = {};
    return {
        on: (n, f, c) => { (map[n] ||= []).push(f.bind(c)); },
        off: (n) => { delete map[n]; },
        emit: (n, ...a) => (map[n] || []).forEach(f => f(...a)),
    };
}

function fakeScene() {
    let paused = false;
    const scene = {
        events: emitter(),
        objects: [{ active: true, lastTouchedTime: 1 }],
        configManager: {
            getLanguages: () => ({ enabled: [{ code: 'en' }, { code: 'es' }] }),
            getSpeechConfig: () => ({ volume: 70, rate: 1 }),
        },
        keepOutRects: [],
        updateKeepOutRects() { this.keepOutRects = [{ x: 300, y: 0, width: 60, height: 60 }]; },
        keepObjectInBounds: jest.fn(),
        scene: { pause: jest.fn(() => { paused = true; }), resume: jest.fn(() => { paused = false; }), isPaused: () => paused },
        inputManager: { setInputPaused: jest.fn(), clearHeldKeys: jest.fn() },
        speechManager: { cancelSpeech: jest.fn() },
        sceneInputHandler: { cancelAllPointers: jest.fn() },
    };
    scene.updateKeepOutRects();
    return scene;
}

const $ = (s) => document.querySelector(s);
const button = () => $('.book-btn');
const shown = (el) => !!el && el.style.display !== 'none';
const overlay = () => $('.book-overlay');
const cards = () => [...document.querySelectorAll('.book-card')];
const make = (scene, entry) => scene.events.emit('combined', entry);

let scene, book, spoken;

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(100000);
    document.body.innerHTML = '';
    window.history.replaceState({}, '', '/toy');
    spoken = [];
    window.speechSynthesis = { cancel: jest.fn(), speak: jest.fn(u => spoken.push([u.text, u.lang])) };
    global.SpeechSynthesisUtterance = function U(text) { this.text = text; };
    scene = fakeScene();
    book = installScrapbook(scene);
});
afterEach(() => { book.destroy(); jest.useRealTimers(); });

describe('what is remembered', () => {
    test('newest first; the same thing made the same way is one entry', () => {
        const made = new Scrapbook();
        made.add(five); made.add(cat); made.add(five);
        expect(made.list().map(e => e.item)).toEqual([five.item, CAT]);
        made.add({ from: [number(1), number(4)], item: five.item }); // another way to 5
        expect(made.list()).toHaveLength(3);
    });

    test('stays light, clears, and saves nothing', () => {
        localStorage.clear();
        const made = new Scrapbook();
        for (let i = 0; i < KEPT + 5; i++) made.add({ from: [number(i), number(1)], item: number(i + 1) });
        expect(made.list()).toHaveLength(KEPT);
        expect(made.list()[0].item.value).toBe(KEPT + 5);
        made.clear();
        expect(made.isEmpty).toBe(true);
        expect(localStorage).toHaveLength(0);
    });
});

describe('book button', () => {
    test('is hidden until something is made', () => {
        expect(shown(button())).toBe(false);
        expect(scene.keepOutRects[0].height).toBe(60);
        make(scene, five);
        expect(shown(button())).toBe(true);
    });

    test('keeps objects out from under it, also after a resize', () => {
        make(scene, five);
        expect(scene.keepOutRects[0].height).toBeGreaterThanOrEqual(112);
        expect(scene.keepObjectInBounds).toHaveBeenCalledWith(scene.objects[0]);
        scene.updateKeepOutRects();
        expect(scene.keepOutRects).toHaveLength(1);
        expect(scene.keepOutRects[0].height).toBeGreaterThanOrEqual(112);
    });

    test('its presses never reach the game', () => {
        make(scene, five);
        const seen = jest.fn();
        const types = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'];
        types.forEach(t => window.addEventListener(t, seen));
        types.forEach(t => button().dispatchEvent(new MouseEvent(t, { bubbles: true })));
        types.forEach(t => window.removeEventListener(t, seen));
        expect(seen).not.toHaveBeenCalled();
    });

    test('is gone when the toy is left; the next visit starts with an empty book', () => {
        make(scene, five);
        book.leave();
        expect(shown(button())).toBe(false);
        book.enter();
        expect(shown(button())).toBe(false);
        expect(book.made.list()).toEqual([]);
    });
});

describe('the book', () => {
    beforeEach(() => { make(scene, five); button().click(); });

    test('opens as a dialog and pauses the game', () => {
        expect(overlay().getAttribute('role')).toBe('dialog');
        expect(scene.scene.pause).toHaveBeenCalled();
        expect(scene.inputManager.setInputPaused).toHaveBeenLastCalledWith(true);
        expect(scene.speechManager.cancelSpeech).toHaveBeenCalled();
        expect(overlay().contains(document.activeElement)).toBe(true);
    });

    test('shows how it was made, and names it in both languages', () => {
        expect(cards()).toHaveLength(1);
        expect($('.book-recipe').textContent).toBe('2+3→');
        expect(cards()[0].textContent).toContain('Five');
        expect(cards()[0].textContent).toContain('Cinco');
        expect(cards()[0].getAttribute('aria-label')).toBe('Five, Cinco, made from Two and Three');
    });

    test('never says what is missing: only things made, no totals, no tabs, no marks', () => {
        book.book.close();
        make(scene, cat);
        button().click();
        expect(cards().map(c => c.querySelector('.book-glyph').textContent)).toEqual(['🐱', '5']);
        expect(overlay().textContent).not.toMatch(/\?|\/|%|✨/);
        expect(document.querySelectorAll('[role="tab"], [role="progressbar"]')).toHaveLength(0);
    });

    test('a card speaks its name in every enabled language, first first', () => {
        cards()[0].click();
        expect(spoken).toEqual([['Five', 'en'], ['Cinco', 'es']]);
    });

    test.each([
        ['the X', () => $('.book-close').click()],
        ['Escape', () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
        ['Back', () => window.dispatchEvent(new PopStateEvent('popstate'))],
        ['30 s without a touch', () => jest.advanceTimersByTime(30000)],
    ])('closes by %s, resumes, and saves the screen from auto-cleanup', (_, close) => {
        jest.setSystemTime(500000);
        close();
        expect(overlay()).toBeNull();
        expect(scene.scene.resume).toHaveBeenCalled();
        expect(scene.inputManager.setInputPaused).toHaveBeenLastCalledWith(false);
        expect(scene.objects[0].lastTouchedTime).toBeGreaterThanOrEqual(500000);
    });

    test('a touch restarts the 30 s wait', () => {
        jest.advanceTimersByTime(20000);
        overlay().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        jest.advanceTimersByTime(20000);
        expect(overlay()).not.toBeNull();
    });

    test('leaving the toy closes it without waking the game', () => {
        book.leave();
        expect(overlay()).toBeNull();
        expect(scene.scene.resume).not.toHaveBeenCalled();
    });

    test('coming back from another tab keeps the game paused under it', () => {
        scene.scene.resume();
        document.dispatchEvent(new Event('visibilitychange'));
        expect(scene.scene.isPaused()).toBe(true);
    });
});
