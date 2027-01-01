import emojis from '../public/emojis.json';
import { pickEmoji, rocketNumber, toyKeepMs, RECENT } from '../src/game/playthings/SpawnLuck.js';
import { keepFor } from '../src/game/combine/CombineLuck.js';
import { ContentSelector } from '../src/game/systems/ContentSelector.js';
import { getDefaults } from '../src/config/manager/ConfigDefaults.js';

const byChar = (e) => emojis.find((x) => x.emoji === e);
const thing = (e) => ({ type: 'emoji', itemData: { ...byChar(e), type: 'emoji' } });
const number = { type: 'number', itemData: { value: 3, type: 'number' } };
const CATS = {
    animals: { enabled: true, weight: 40 }, food: { enabled: true, weight: 30 },
    vehicles: { enabled: true, weight: 15 }, faces: { enabled: true, weight: 10 },
    nature: { enabled: false, weight: 3 }, objects: { enabled: false, weight: 2 }
};
/** random() answering from a list, then 0.99 (no share taken). */
const rolls = (...list) => () => (list.length ? list.shift() : 0.99);
const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const pick = (more) => pickEmoji({ emojis, categories: CATS, playthings: true, random: seeded(), ...more });
const only = (...names) => Object.fromEntries(Object.keys(CATS).map((c) => [c, { enabled: names.includes(c), weight: 10 }]));

describe('the plaything share', () => {
    test('ContentSelector forwards an injected random source to the real picker', async () => {
        const config = getDefaults();
        const scene = {
            objects: [], emojiData: emojis,
            configManager: { getConfig: () => config },
            playthings: { enabled: () => true }
        };
        const selector = new ContentSelector(scene);
        expect((await selector.getRandomEmoji(rolls(0.1, 0.8))).emoji).toBe('🧺');
    });

    test('a quarter of emoji picks, never one already on screen', () => {
        expect(['🍕', '🚀', '🧺']).toContain(pick({ random: rolls(0.24, 0) }).emoji);
        expect(pick({ random: rolls(0.24, 0), onScreen: [thing('🍕'), thing('🧺')] }).emoji).toBe('🚀');
        const all = ['🍕', '🚀', '🧺'].map(thing);
        const random = seeded();
        const got = Array.from({ length: 200 }, () => pick({ onScreen: all, random }).emoji);
        expect(got.filter((e) => ['🍕', '🚀', '🧺'].includes(e)).length).toBeLessThan(20);
    });

    test('not while playthings are off', () => {
        expect(['🍕', '🚀', '🧺']).not.toContain(pick({ playthings: false, random: rolls(0, 0, 0) }).emoji);
    });
});

describe('ordinary picks', () => {
    test('categories are drawn by their weight', () => {
        const categories = { ...only('animals', 'faces'), animals: { enabled: true, weight: 90 } };
        const random = seeded();
        let animals = 0;
        for (let i = 0; i < 2000; i++) animals += pick({ categories, playthings: false, random }).categories.includes('animals') ? 1 : 0;
        expect(animals / 2000).toBeGreaterThan(0.85);
    });

    test('nothing from the last six comes back', () => {
        const random = seeded();
        const recent = [];
        for (let i = 0; i < 300; i++) {
            const got = pick({ categories: only('faces'), playthings: false, random, recent }).emoji;
            expect(recent).not.toContain(got);
            recent.push(got);
            if (recent.length > RECENT) recent.shift();
        }
    });

    test('a category with too few to avoid repeating still gives one', () => {
        const vehicles = emojis.filter((e) => e.categories.includes('vehicles')).map((e) => e.emoji);
        expect(pick({ categories: only('vehicles'), playthings: false, recent: vehicles }).categories).toContain('vehicles');
    });
});

describe('partners', () => {
    test('an animal waiting gets food half the time, and food gets an animal', () => {
        expect(pick({ onScreen: [thing('🐶')], random: rolls(0.9, 0.4) }).categories).toContain('food');
        expect(pick({ onScreen: [thing('🍎')], random: rolls(0.9, 0.4) }).categories).toContain('animals');
        expect(pick({ onScreen: [thing('🐶'), thing('🍎')], random: rolls(0.9, 0.4, 0) }).emoji).toBeTruthy();
    });

    test('a kind the parent switched off is not offered', () => {
        const random = seeded();
        for (let i = 0; i < 100; i++) {
            expect(pick({ categories: only('animals'), onScreen: [thing('🐶')], random }).categories).toContain('animals');
        }
    });

    test('a rocket with no number gets one for about a third of other taps', () => {
        const args = { onScreen: [thing('🚀')], playthings: true, numbers: true };
        expect(rocketNumber('shapes', { ...args, random: rolls(0.34) })).toBe('smallNumbers');
        expect(rocketNumber('shapes', { ...args, random: rolls(0.36) })).toBe('shapes');
        for (const off of [{ numbers: false }, { playthings: false }, { onScreen: [] }, { onScreen: [thing('🚀'), number] }]) {
            expect(rocketNumber('shapes', { ...args, ...off, random: rolls(0) })).toBe('shapes');
        }
        expect(rocketNumber('largeNumbers', { ...args, random: rolls(0) })).toBe('largeNumbers');
    });
});

describe('how long they wait', () => {
    test('untouched playthings at least 30 s; partners at least 20 s while the other kind is there', () => {
        for (const e of ['🍕', '🚀', '🧺']) expect(toyKeepMs(thing(e), [thing(e)])).toBe(30000);
        expect(toyKeepMs(thing('🐶'), [thing('🐶'), thing('🍎')])).toBe(20000);
        expect(toyKeepMs(thing('🍎'), [thing('🐶'), thing('🍎')])).toBe(20000);
        expect(toyKeepMs(thing('🐶'), [thing('🐶')])).toBe(0);
        expect(toyKeepMs(number, [number])).toBe(0);
    });

    test('never shorter than the parent asked', () => {
        expect(keepFor(thing('🚀'), 10000, false, [])).toBe(30000);
        expect(keepFor(thing('🚀'), 90000, false, [])).toBe(90000);
        expect(keepFor(thing('🐶'), 10000, false, [thing('🍎')])).toBe(20000);
        expect(keepFor(thing('🚗'), 10000, false, [])).toBe(10000);
    });
});
