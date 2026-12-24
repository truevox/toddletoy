import emojis from '../public/emojis.json';
import { peekSpots, landingSpot, arcPoint, isBasket, MAX_ITEMS } from '../src/game/playthings/basketRules.js';
import { isParcel, pack } from '../src/game/playthings/basketParcel.js';
import { isFood, BASKET } from '../src/game/playthings/kinds.js';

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

    test('corrupt saved parcels are refused', () => {
        for (const bad of [null, 1, {}, { type: 'emoji' }, { type: 'emoji', item: {} }, { type: 'x', item: { value: 1 } }]) {
            expect(isParcel(bad)).toBe(false);
        }
        expect(isParcel({ type: 'number', item: { value: 0 } })).toBe(true);
    });
});
