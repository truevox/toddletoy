// What the book lists and what findCombination can make must be the same set.
import fs from 'fs';
import path from 'path';
import { findCombination } from '../src/game/combine/CombineRules.js';
import { buildCatalogue, PAGES } from '../src/game/combine/Discoveries.js';
import { wordBook } from '../src/game/combine/WordBook.js';

const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../public', f), 'utf8'));
const things = read('things.json');
const emojis = read('emojis.json');

/** Play every pair the sandbox could offer and collect the discoveries. */
function reachable(ctx) {
    const found = Object.fromEntries(PAGES.map(p => [p, new Set()]));
    const note = got => { if (got?.discovery) found[got.discovery.page].add(got.discovery.key); return got; };
    const pairs = (a, b) => a.forEach(x => b.forEach(y => note(findCombination(x, y, ctx))));

    // colours: every shape colour there is, then anything that was made from them
    pairs(...Array(2).fill(things.colors.map(color => ({ ...things.shapes[0], type: 'shape', color }))));
    // numbers: everything from 0 to 20
    pairs(...Array(2).fill(things.numbers.map(n => ({ ...n, type: 'number' }))));
    // emoji with emoji, and every single letter with every emoji
    const faces = emojis.map(e => ({ ...e, type: 'emoji' }));
    const singles = things.letters.filter(l => l.case === 'upper').map(l => ({ ...l, type: 'letter' }));
    pairs(faces, faces);
    pairs(singles, faces);

    // words: keep joining chunks made so far until nothing new appears
    const chunks = new Map(singles.map(l => [l.value, l]));
    const queue = [...chunks.values()];
    while (queue.length) {
        const next = queue.shift();
        for (const other of [...chunks.values()]) {
            if (next.value.length + other.value.length > 6) continue;
            for (const [a, b] of [[next, other], [other, next]]) {
                const got = note(findCombination(a, b, ctx, 'left'));
                if (got?.kind === 'letters' && !chunks.has(got.item.value)) {
                    chunks.set(got.item.value, got.item);
                    queue.push(got.item);
                }
            }
        }
    }
    return found;
}

describe.each([
    [['en']], [['en', 'es']], [['es', 'zh']], [['fr', 'pt', 'id', 'eo']], [['zh', 'ru']]
])('catalogue for %j', languages => {
    const ctx = { languages, emojis, things };
    const catalogue = buildCatalogue(ctx);
    let found;
    beforeAll(() => { found = reachable(ctx); });

    test('pages are in book order with unique keys and items', () => {
        expect(catalogue.map(p => p.page)).toEqual(PAGES);
        for (const { entries } of catalogue) {
            expect(new Set(entries.map(e => e.key)).size).toBe(entries.length);
            expect(entries.every(e => typeof e.key === 'string' && e.key && e.item)).toBe(true);
        }
    });

    test.each(PAGES)('%s: listed and reachable are the same', page => {
        const listed = catalogue.find(p => p.page === page).entries.map(e => e.key);
        expect(listed.sort()).toEqual([...found[page]].sort());
    });
});

describe('catalogue contents', () => {
    const ctx = { languages: ['en', 'es'], emojis, things };
    const page = name => buildCatalogue(ctx).find(p => p.page === name).entries;

    test('six colours, twenty numbers, every surprise', () => {
        expect(page('colours').map(e => e.key).sort()).toEqual(['Brown', 'Gray', 'Green', 'Orange', 'Pink', 'Purple']);
        expect(page('numbers').map(e => e.key)).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
        expect(page('surprises').length).toBe(9);
    });

    test('every spellable emoji has a words entry', () => {
        const spellable = new Set([...wordBook(ctx).words.values()].map(e => e.emoji));
        expect(page('words').map(e => e.key).sort()).toEqual([...spellable].sort());
        expect(page('words').length).toBeGreaterThanOrEqual(50);
    });

    test('entries are fresh copies', () => {
        page('words')[0].item.en = 'changed';
        expect(page('words')[0].item.en).not.toBe('changed');
    });

    test('a word only spellable through other words is not listed', () => {
        const odd = [{ emoji: 'x', en: 'ab' }, { emoji: 'y', en: 'bc' }, { emoji: 'z', en: 'abc' }];
        const words = buildCatalogue({ languages: ['en'], emojis: odd, things })[2].entries;
        expect(words.map(e => e.key)).toEqual(['x', 'y']);
    });
});
