import fs from 'fs';
import path from 'path';
import { RECIPES } from '../src/game/combine/Recipes.js';
import { wordBook } from '../src/game/combine/WordBook.js';

const emojis = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/emojis.json'), 'utf8'));
const chars = new Set(emojis.map(e => e.emoji));
const LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'eo'];

describe('emoji data for combining', () => {
    test('no emoji appears twice', () => expect(chars.size).toBe(emojis.length));

    test('every entry has a name in each main language, a category and a type', () => {
        for (const e of emojis) {
            for (const code of LANGS) expect([e.emoji, code, !!e[code]]).toEqual([e.emoji, code, true]);
            expect(e.type).toBe('emoji');
            expect(e.categories.length).toBeGreaterThan(0);
        }
    });

    test('at least 50 words can be spelled in English alone', () => {
        expect(wordBook({ languages: ['en'], emojis }).words.size).toBeGreaterThanOrEqual(50);
    });

    test('every recipe ingredient and result exists', () => {
        for (const { from, to } of RECIPES) {
            for (const ch of [...from, to]) expect([ch, chars.has(ch)]).toEqual([ch, true]);
        }
        const pairs = RECIPES.map(r => [...r.from].sort().join(''));
        expect(new Set(pairs).size).toBe(RECIPES.length);
        expect(RECIPES.length).toBeGreaterThanOrEqual(8);
    });
});
