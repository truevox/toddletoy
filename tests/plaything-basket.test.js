import emojis from '../public/emojis.json';
import { peekSpots, landingSpot, arcPoint, isBasket, MAX_ITEMS } from '../src/game/playthings/basketRules.js';
import { isParcel, pack } from '../src/game/playthings/basketParcel.js';
import { isFood, BASKET } from '../src/game/playthings/kinds.js';
import { Playthings } from '../src/game/playthings/Playthings.js';
import { createBasket } from '../src/game/playthings/basket.js';

describe('the basket emoji', () => {
    const basket = emojis.find(e => e.emoji === BASKET);

    test('has a name in every language the other things have, and turns up by default', () => {
        for (const code of ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'tlh', 'jbo', 'eo']) {
            expect(basket[code]).toBeTruthy();
        }
        expect(basket.categories).toEqual(['objects', 'food']);
    });

    test('is not eaten', () => {
        expect(isFood({ ...basket, type: 'emoji' })).toBe(false);
        expect(isBasket({ itemData: { ...basket, type: 'emoji' } })).toBe(true);
    });
});

describe('basket layout', () => {
    test('shows at most three things, none on top of another', () => {
        expect(peekSpots(0)).toEqual([]);
        for (const n of [1, 2, 3]) {
            const xs = peekSpots(n).map(s => s.dx);
            expect(new Set(xs).size).toBe(n);
        }
    });

    test('pours to both sides, inside the screen', () => {
        const spots = Array.from({ length: MAX_ITEMS }, (_, i) => landingSpot(i, 500, 400, 150, 1024, 768));
        expect(spots.some(s => s.x < 500)).toBe(true);
        expect(spots.some(s => s.x > 500)).toBe(true);
        for (const s of spots) {
            expect(s.x).toBeGreaterThanOrEqual(80);
            expect(s.x).toBeLessThanOrEqual(944);
            expect(s.y).toBeLessThanOrEqual(688);
        }
    });

    test('at an edge everything goes to the side with room', () => {
        for (let i = 0; i < 6; i++) expect(landingSpot(i, 90, 300, 150, 1024, 768).x).toBeGreaterThan(90);
    });

    test('the arc starts and ends where it should and rises between', () => {
        expect(arcPoint(0, 0, 100, 50, 120, 40)).toEqual({ x: 0, y: 100 });
        expect(arcPoint(1, 0, 100, 50, 120, 40)).toEqual({ x: 50, y: 120 });
        expect(arcPoint(0.5, 0, 100, 50, 120, 40).y).toBe(70);
    });
});

describe('parcels', () => {
    test('keep the thing and its plaything data', () => {
        const play = { serialize: () => ({ feed: { n: 2 } }) };
        const obj = { type: 'emoji', itemData: { emoji: '🐶', en: 'Dog' } };
        const parcel = pack(play, obj);
        expect(parcel).toEqual({ type: 'emoji', item: obj.itemData, play: { feed: { n: 2 } } });
        expect(parcel.item).not.toBe(obj.itemData);
        expect(isParcel(parcel)).toBe(true);
    });

    test('a place in a line or a flight stays behind', () => {
        const play = { serialize: () => ({ parade: { line: 'p1', at: 0 }, rocket: { x: 0.5, y: 0.5, n: 3 }, feed: { n: 1 } }) };
        expect(pack(play, { type: 'emoji', itemData: { emoji: '🐶' } }).play).toEqual({ feed: { n: 1 } });
        const moving = { serialize: () => ({ parade: { line: 'p1', at: 1 } }) };
        expect(pack(moving, { type: 'emoji', itemData: { emoji: '🐶' } }).play).toBeUndefined();
    });

    test('corrupt saved parcels are refused', () => {
        for (const bad of [null, 1, {}, { type: 'emoji' }, { type: 'emoji', item: {} }, { type: 'x', item: { value: 1 } }]) {
            expect(isParcel(bad)).toBe(false);
        }
        expect(isParcel({ type: 'number', item: { value: 0 } })).toBe(true);
    });
});

describe('with "Things react" off, or grid mode on', () => {
    function setup({ combining = true, grid = false } = {}) {
        const spawned = [];
        const scene = {
            objects: [],
            gridMode: { enabled: grid },
            configManager: { config: { advanced: { combining: { enabled: combining } } } },
            keepObjectInBounds: () => {}
        };
        const play = new Playthings(scene, []);
        play.spawn = (type, item) => { const o = { type, itemData: item }; spawned.push(item.en); return o; };
        play.moveTo = () => {};
        play.cue = () => {};
        play.save = () => {};
        play.attachments = { add: () => ({}), remove: () => {}, list: () => [] };
        play.glyph = () => ({ width: 1, height: 1 });
        play.add(createBasket);
        const basket = { x: 500, y: 400, itemData: { type: 'emoji', emoji: BASKET, en: 'Basket' } };
        basket.basketItems = ['Car', 'Dog'].map(en => ({ type: 'emoji', item: { emoji: '🚗', en } }));
        return { play, basket, spawned };
    }

    test.each([[{ combining: false }], [{ grid: true }]])('a tap still tips a loaded basket out, at once (%o)', (opts) => {
        const { play, basket, spawned } = setup(opts);
        expect(play.tap(basket)).toBe(true);
        expect(spawned.sort()).toEqual(['Car', 'Dog']);
        expect(basket.basketItems).toEqual([]);
        expect(play.tap(basket)).toBe(false); // empty again: an ordinary toy
    });

    test('nothing else gets through', () => {
        const { play, basket } = setup({ combining: false });
        expect(play.tap({ itemData: { emoji: '🚗' } })).toBe(false);
        expect(play.fits({ itemData: { emoji: '🚗' } }, basket)).toBe(false);
    });
});

test('with reduced motion a thing bounced off a full basket stays on the screen', () => {
    const calls = [];
    const scene = { keepObjectInBounds: (o) => calls.push(o) };
    const basket = createBasket({
        scene, reduced: true, moveTo: () => {}, cue: () => {}, react: () => {}
    });
    const full = { x: 990, y: 400, itemData: { type: 'emoji', emoji: BASKET }, basketItems: Array(MAX_ITEMS).fill({}) };
    const thing = { x: 1000, y: 400, itemData: { type: 'emoji', emoji: '🚗' } };
    expect(basket.drop(thing, full)).toBe(true);
    expect(calls).toEqual([thing]);
});
