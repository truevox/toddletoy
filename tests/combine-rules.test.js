import fs from 'fs';
import path from 'path';
import { findCombination, wantedLetters } from '../src/game/combine/CombineRules.js';
import { buildColorizedLabel } from '../src/game/utils/localization.js';
import { wordBook } from '../src/game/combine/WordBook.js';

const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../public', f), 'utf8'));
const things = read('things.json');
const base = [
    { emoji: '🐱', en: 'Cat', es: 'Gato', zh: '猫', type: 'emoji' },
    { emoji: '🐻', en: 'Bear', es: 'Oso', type: 'emoji' },
    { emoji: '🐟', en: 'Fish', es: 'Pez', type: 'emoji' },
    { emoji: '🐭', en: 'Mouse', es: 'Ratón', type: 'emoji' },
    { emoji: '🧸', en: 'Teddy Bear', es: 'Osito de Peluche', type: 'emoji' },
    { emoji: '🐔', en: 'Chicken', es: 'Gallina', type: 'emoji' },
    { emoji: '🥚', en: 'Egg', es: 'Huevo', type: 'emoji' },
    { emoji: '🐤', en: 'Chick', es: 'Pollito', type: 'emoji' }
];
const ctx = { languages: ['en', 'es'], emojis: base, things };

const colour = name => things.colors.find(c => c.value === name);
const shape = (name, c) => ({ ...things.shapes.find(s => s.value === name), type: 'shape', color: colour(c) });
const number = (v, c = 'Red') => ({ ...things.numbers.find(n => n.value === v), value: v, type: 'number', color: colour(c) });
const letter = (v, c = 'Red') => ({ value: v, type: 'letter', case: v === v.toUpperCase() ? 'upper' : 'lower', color: colour(c) });
const chunk = v => ({ ...letter(v), chunk: true });
const emoji = ch => base.find(e => e.emoji === ch);
const frozen = o => { Object.values(o).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(o); };

describe('colour mixing', () => {
    test.each([
        ['Red', 'Blue', 'Purple'], ['Red', 'Yellow', 'Orange'], ['Blue', 'Yellow', 'Green'],
        ['Red', 'White', 'Pink'], ['Black', 'White', 'Gray'], ['Red', 'Green', 'Brown'],
        ['Blue', 'Orange', 'Brown'], ['Yellow', 'Purple', 'Brown']
    ])('%s + %s = %s, either way round', (a, b, result) => {
        for (const [x, y] of [[a, b], [b, a]]) {
            const got = findCombination(shape('Circle', x), shape('Star', y), ctx);
            expect(got).toMatchObject({ kind: 'colour', type: 'shape', keepTarget: false, discovery: { page: 'colours', key: result } });
            expect(got.item.value).toBe('Star');
            expect(got.item.color).toEqual(colour(result));
            expect(got.say.map(s => s.value)).toEqual([x, y]);
            expect(got.say[0].color).toBeUndefined();
        }
    });

    test('same colour and unlisted pairs do nothing', () => {
        expect(findCombination(shape('Circle', 'Red'), shape('Star', 'Red'), ctx)).toBeNull();
        expect(findCombination(shape('Circle', 'Green'), shape('Star', 'Purple'), ctx)).toBeNull();
    });
});

describe('sums', () => {
    test('2 + 3 counts to five in the target colour', () => {
        const got = findCombination(number(2, 'Red'), number(3, 'Blue'), ctx);
        expect(got).toMatchObject({ kind: 'sum', type: 'number', discovery: { page: 'numbers', key: '5' } });
        expect(got.item).toMatchObject({ value: 5, en: 'Five', es: 'Cinco', type: 'number' });
        expect(got.item.color.value).toBe('Blue');
        expect(got.say.map(s => s.en)).toEqual(['One', 'Two', 'Three', 'Four', 'Five']);
        expect(got.say.every(s => !s.color)).toBe(true);
    });

    test('zero, and sums over ten say the addends', () => {
        expect(findCombination(number(0), number(0), ctx)).toMatchObject({ say: [], discovery: null });
        const got = findCombination(number(9), number(8), ctx);
        expect(got.say.map(s => s.value)).toEqual([9, 8]);
        expect(got.discovery).toEqual({ page: 'numbers', key: '17' });
    });

    test('beyond twenty is localised; beyond 9999 is nothing', () => {
        const big = findCombination({ value: 1200, type: 'number' }, number(20), ctx);
        expect(big.item).toMatchObject({ value: 1220, type: 'number', en: '1,220' });
        expect(big.item.es).toBeDefined();
        expect(big.discovery).toBeNull();
        expect(findCombination({ value: 9999, type: 'number' }, number(1), ctx)).toBeNull();
        expect(findCombination({ value: 9998, type: 'number' }, number(1), ctx).item.value).toBe(9999);
    });
});

describe('spelling', () => {
    test('the drop side decides the order', () => {
        expect(findCombination(letter('A'), letter('C'), ctx, 'right').item.value).toBe('CA');
        expect(findCombination(letter('C'), letter('A'), ctx, 'left').item.value).toBe('CA');
    });

    test('a chunk keeps the target case and colour', () => {
        const got = findCombination(letter('a', 'Red'), letter('C', 'Blue'), ctx);
        expect(got).toMatchObject({ kind: 'letters', type: 'letter', say: [], discovery: null, keepTarget: false });
        expect(got.item).toEqual({ value: 'CA', type: 'letter', case: 'upper', chunk: true, color: colour('Blue') });
        expect(findCombination(letter('A'), letter('c'), ctx).item.value).toBe('ca');
    });

    test('falls back to the other order when the dropped side does not fit', () => {
        expect(findCombination(letter('A'), letter('C'), ctx, 'left').item.value).toBe('CA');
        expect(findCombination(letter('X'), letter('Q'), ctx)).toBeNull();
    });

    test('completing a word makes the thing', () => {
        const got = findCombination(letter('T'), chunk('CA'), ctx);
        expect(got).toMatchObject({ kind: 'word', type: 'emoji', discovery: { page: 'words', key: '🐱' } });
        expect(got.item).toMatchObject({ emoji: '🐱', type: 'emoji' });
        expect(got.say.map(s => s.value)).toEqual(['C', 'A', 'T']);
        expect(got.say.every(s => s.type === 'letter' && !s.color)).toBe(true);
    });

    test('other enabled Latin languages spell, accents ignored', () => {
        expect(findCombination(chunk('TO'), chunk('GA'), ctx).item.emoji).toBe('🐱');
        expect(findCombination(letter('N'), chunk('RATO'), ctx).item.emoji).toBe('🐭');
        expect(findCombination(letter('N'), chunk('RATO'), { ...ctx, languages: ['en'] })).toBeNull();
    });

    test('match: a letter cheers the emoji that starts with it, either way round', () => {
        for (const [a, b] of [[letter('B'), emoji('🐻')], [emoji('🐻'), letter('b')]]) {
            const got = findCombination(a, b, ctx);
            expect(got).toMatchObject({ kind: 'match', type: 'emoji', keepTarget: true, discovery: { page: 'letters', key: 'B' } });
            expect(got.item.emoji).toBe('🐻');
            expect(got.say).toHaveLength(1);
            expect(got.say[0].color).toBeUndefined();
        }
        expect(findCombination(letter('O'), emoji('🐻'), ctx).discovery.key).toBe('O');
        expect(findCombination(letter('Z'), emoji('🐻'), ctx)).toBeNull();
        expect(findCombination(chunk('BE'), emoji('🐻'), ctx)).toBeNull();
    });

    test('wantedLetters lists the letters that still fit', () => {
        expect(wantedLetters(['CA'], ctx)).toEqual(['T']);
        expect(wantedLetters(['ca', 'EG'], ctx)).toEqual(['G', 'T']);
        expect(wantedLetters(['QQ'], ctx)).toEqual([]);
        expect(wantedLetters([], ctx)).toEqual([]);
    });

    test('word book: one-word A-Z names of 2 to 6 letters, first wins, memoised', () => {
        const { words } = wordBook(ctx);
        expect(words.get('PEZ').emoji).toBe('🐟');
        expect(words.has('CHICKEN')).toBe(false);
        expect([...words.keys()].every(w => /^[A-Z]{2,6}$/.test(w))).toBe(true);
        expect(wordBook(ctx)).toBe(wordBook({ ...ctx }));
        expect(wordBook({ ...ctx, languages: ['zh', 'ru'] }).words.size).toBe(0);
        const clash = [{ emoji: 'a', en: 'Pan' }, { emoji: 'b', es: 'Pan' }];
        expect(wordBook({ languages: ['es', 'en'], emojis: clash }).words.get('PAN').emoji).toBe('b');
    });
});

describe('spoken items', () => {
    test('source colours, counted numbers and letters all read as themselves', () => {
        const mix = findCombination(shape('Circle', 'Red'), shape('Star', 'Blue'), ctx);
        expect(mix.say.map(s => buildColorizedLabel(s, 'en'))).toEqual(['Red', 'Blue']);
        expect(mix.say.map(s => buildColorizedLabel(s, 'es'))).toEqual(['Rojo', 'Azul']);
        const sum = findCombination(number(1), number(1), ctx);
        expect(sum.say.map(s => buildColorizedLabel(s, 'es'))).toEqual(['Uno', 'Dos']);
        const word = findCombination(letter('T'), chunk('CA'), ctx);
        expect(word.say.map(s => buildColorizedLabel(s, 'en'))).toEqual(['C', 'A', 'T']);
    });
});

describe('recipes and misfits', () => {
    test('a pair makes a surprise, either way round', () => {
        for (const [a, b] of [['🐔', '🥚'], ['🥚', '🐔']]) {
            const got = findCombination(emoji(a), emoji(b), ctx);
            expect(got).toMatchObject({ kind: 'recipe', type: 'emoji', keepTarget: false, discovery: { page: 'surprises', key: '🐤' } });
            expect(got.say.map(s => s.emoji)).toEqual([a, b]);
        }
    });

    test('things that do not fit give null', () => {
        expect(findCombination(emoji('🐻'), emoji('🐱'), ctx)).toBeNull();
        expect(findCombination(number(1), letter('A'), ctx)).toBeNull();
        expect(findCombination(shape('Circle', 'Red'), number(1), ctx)).toBeNull();
        expect(findCombination(null, number(1), ctx)).toBeNull();
    });

    test('inputs are never mutated and results are fresh', () => {
        const a = frozen(JSON.parse(JSON.stringify(shape('Circle', 'Red'))));
        const b = frozen(JSON.parse(JSON.stringify(shape('Star', 'Blue'))));
        const got = findCombination(a, b, ctx);
        got.item.color.hex = 'x';
        expect(colour('Purple').hex).not.toBe('x');
        const word = findCombination(letter('T'), chunk('CA'), ctx);
        word.item.en = 'changed';
        expect(emoji('🐱').en).toBe('Cat');
    });
});
