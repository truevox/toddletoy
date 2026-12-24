import { Discoveries, PAGES } from '../src/game/combine/Discoveries.js';

const memory = (initial = {}) => {
    const data = { ...initial };
    return {
        data,
        getItem: k => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: k => { delete data[k]; }
    };
};
const KEY = 'toddletoy_discoveries_v1';

describe('Discoveries', () => {
    test('has the five pages in book order', () => {
        expect(PAGES).toEqual(['colours', 'numbers', 'words', 'letters', 'surprises']);
    });

    test('adds once, counts all pages, keeps insertion order', () => {
        const d = new Discoveries(memory());
        expect(d.add('words', '🐱')).toEqual({ isNew: true, count: 1 });
        expect(d.add('words', '🐶')).toEqual({ isNew: true, count: 2 });
        expect(d.add('words', '🐱')).toEqual({ isNew: false, count: 2 });
        expect(d.add('colours', 'Purple')).toEqual({ isNew: true, count: 3 });
        expect(d.list('words')).toEqual(['🐱', '🐶']);
        expect(d.has('colours', 'Purple')).toBe(true);
        expect(d.has('numbers', '5')).toBe(false);
        expect(d.count).toBe(3);
    });

    test('rejects unknown pages and bad keys', () => {
        const d = new Discoveries(memory());
        for (const [page, key] of [['nope', 'a'], ['numbers', 5], ['words', ''], ['words', undefined], ['__proto__', 'x']]) {
            expect(d.add(page, key).isNew).toBe(false);
        }
        expect(d.count).toBe(0);
        expect(d.list('nope')).toEqual([]);
        expect(d.has('nope', 'a')).toBe(false);
    });

    test('persists under a versioned key and clears', () => {
        const store = memory();
        new Discoveries(store).add('numbers', '5');
        expect(store.data[KEY]).toBeDefined();
        const again = new Discoveries(store);
        expect(again.list('numbers')).toEqual(['5']);
        again.clear();
        expect(again.count).toBe(0);
        expect(new Discoveries(store).count).toBe(0);
    });

    test.each(['not json', 'null', '5', '[1,2]', '{"words":"x","numbers":[5,""]}'])('corrupt data %s starts fresh', raw => {
        expect(new Discoveries(memory({ [KEY]: raw })).count).toBe(0);
    });

    test('a throwing or missing storage still works in memory', () => {
        const boom = () => { throw new Error('nope'); };
        for (const storage of [{ getItem: boom, setItem: boom, removeItem: boom }, undefined]) {
            const d = new Discoveries(storage);
            expect(d.add('letters', 'B')).toEqual({ isNew: true, count: 1 });
            expect(d.has('letters', 'B')).toBe(true);
            expect(() => d.clear()).not.toThrow();
        }
    });
});
