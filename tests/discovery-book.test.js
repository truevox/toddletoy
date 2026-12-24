/**
 * @jest-environment jsdom
 */
import { installDiscoveryBook } from '../src/game/discovery/installDiscoveryBook.js';

class FakeStore {
    constructor() { this.found = new Map(); }
    has(page, key) { return !!this.found.get(page)?.includes(key); }
    add(page, key) {
        const isNew = !this.has(page, key);
        if (isNew) this.found.set(page, [...this.list(page), key]);
        return { isNew, count: this.count };
    }
    list(page) { return this.found.get(page) || []; }
    get count() { return [...this.found.values()].reduce((n, l) => n + l.length, 0); }
}

const entry = (key, item, hint) => ({ key, item, hint });
const letters = (word) => [...word].map(value => ({ value, type: 'letter' }));
const catalogue = () => [
    { page: 'colours', entries: [entry('Purple', { value: 'Purple', type: 'colour', hex: '#800080', en: 'Purple', es: 'Morado' })] },
    { page: 'numbers', entries: [entry('1', { value: 1, type: 'number', en: 'One', es: 'Uno' }), entry('2', { value: 2, type: 'number', en: 'Two', es: 'Dos' })] },
    { page: 'words', entries: [entry('🐱', { value: 'Cat', type: 'emoji', emoji: '🐱', en: 'Cat', es: 'Gato' }, { from: letters('CAT') })] },
    { page: 'letters', entries: [entry('P', { value: 'P', type: 'letter' }, { from: [{ value: 'P', type: 'letter' }, { emoji: '🐶', type: 'emoji', en: 'Dog', es: 'Perro' }] })] },
    { page: 'surprises', entries: [entry('rainbow', { value: 'Rainbow', type: 'emoji', emoji: '🌈', en: 'Rainbow', es: 'Arcoíris' }, { from: [{ emoji: '🌧️', type: 'emoji' }, { emoji: '☀️', type: 'emoji' }] })] },
];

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
        discoveries: new FakeStore(),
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
const tab = (page) => $(`.book-tab[data-page="${page}"]`);
const card = (key) => $(`.book-card[data-key="${key}"]`);
const find = (scene, page, key, isNew = true) => {
    scene.discoveries.add(page, key);
    scene.events.emit('discovery', { page, key, isNew, item: { value: key } });
};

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
    book = installDiscoveryBook(scene, { buildCatalogue: catalogue });
});
afterEach(() => { book.destroy(); jest.useRealTimers(); });

describe('book button', () => {
    test('is hidden until something is discovered', () => {
        expect(shown(button())).toBe(false);
        expect(scene.keepOutRects[0].height).toBe(60);
        find(scene, 'numbers', '2');
        expect(shown(button())).toBe(true);
    });

    test('shows at once when there are earlier discoveries', () => {
        book.destroy();
        scene = fakeScene();
        scene.discoveries.add('numbers', '2');
        book = installDiscoveryBook(scene, { buildCatalogue: catalogue });
        expect(shown(button())).toBe(true);
    });

    test('keeps objects out from under it, also after a resize', () => {
        find(scene, 'numbers', '2');
        expect(scene.keepOutRects[0].height).toBeGreaterThanOrEqual(112);
        expect(scene.keepObjectInBounds).toHaveBeenCalledWith(scene.objects[0]);
        scene.updateKeepOutRects();
        expect(scene.keepOutRects).toHaveLength(1);
        expect(scene.keepOutRects[0].height).toBeGreaterThanOrEqual(112);
    });

    test('its presses never reach the game', () => {
        find(scene, 'numbers', '2');
        const seen = jest.fn();
        const types = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'];
        types.forEach(t => window.addEventListener(t, seen));
        types.forEach(t => button().dispatchEvent(new MouseEvent(t, { bubbles: true })));
        types.forEach(t => window.removeEventListener(t, seen));
        expect(seen).not.toHaveBeenCalled();
    });

    test('is hidden while the toy is left, and back on return', () => {
        find(scene, 'numbers', '2');
        book.leave();
        expect(shown(button())).toBe(false);
        book.enter();
        expect(shown(button())).toBe(true);
    });
});

describe('the book', () => {
    beforeEach(() => { find(scene, 'numbers', '2'); button().click(); });

    test('opens as a dialog with five tabs and pauses the game', () => {
        expect(overlay().getAttribute('role')).toBe('dialog');
        expect(document.querySelectorAll('.book-tab')).toHaveLength(5);
        expect(scene.scene.pause).toHaveBeenCalled();
        expect(scene.inputManager.setInputPaused).toHaveBeenLastCalledWith(true);
        expect(scene.speechManager.cancelSpeech).toHaveBeenCalled();
        expect(overlay().contains(document.activeElement)).toBe(true);
    });

    test('found things are named in both languages; others are not named', () => {
        tab('numbers').click();
        expect(card('2').textContent).toContain('Two');
        expect(card('2').textContent).toContain('Dos');
        expect(card('2').classList.contains('found')).toBe(true);
        expect(card('2').classList.contains('newest')).toBe(true);
        expect(card('1').textContent).not.toContain('One');
        expect(card('1').textContent).toContain('?');
        expect($('.book-progress').textContent).toContain('1 / 2');
    });

    test('a found entry speaks in every enabled language, first first', () => {
        tab('numbers').click();
        card('2').click();
        expect(spoken).toEqual([['Two', 'en'], ['Dos', 'es']]);
    });

    test('an undiscovered entry stays silent and shows one ingredient', () => {
        tab('surprises').click();
        card('rainbow').click();
        expect(spoken).toEqual([]);
        expect(card('rainbow').textContent).toContain('needs 🌧️ + ?');
        jest.advanceTimersByTime(4000);
        expect(card('rainbow').textContent).not.toContain('needs');
    });

    test('an undiscovered word shows empty letter slots', () => {
        tab('words').click();
        expect(card('🐱').querySelector('.book-slots').textContent).toBe('_ _ _');
    });

    test('a found letter shows the thing that starts with it, and says both', () => {
        book.book.close();
        find(scene, 'letters', 'P');
        button().click();
        tab('letters').click();
        expect(card('P').textContent).toContain('🐶');
        expect(card('P').textContent).toContain('Perro');
        expect(card('P').textContent).not.toContain('Dog');
        card('P').click();
        expect(spoken).toEqual([['P', 'en'], ['Perro', 'es']]);
    });

    test('tabs work with the arrow keys', () => {
        tab('colours').focus();
        tab('colours').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        expect(tab('numbers').getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(tab('numbers'));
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
