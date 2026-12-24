/**
 * Every discoverable thing, in book order. Derived from the same tables as the
 * rules, so what the book lists and what the sandbox can make stay the same.
 */
import { MIXES } from './ColourMix.js';
import { BOOK_NUMBERS_UP_TO, numberItem } from './NumberJoin.js';
import { RECIPES } from './Recipes.js';
import { ALPHABET, wordBook } from './WordBook.js';
import { colourItem, emojiItem, letterItem } from './items.js';

function colourEntries({ things }) {
    const colour = name => (things?.colors || []).find(c => c.value === name);
    const entries = new Map();
    MIXES.forEach(([a, b, made]) => {
        if (entries.has(made) || !colour(a) || !colour(b) || !colour(made)) return;
        const hint = { from: [colourItem(colour(a)), colourItem(colour(b))] };
        entries.set(made, { key: made, item: colourItem(colour(made)), hint });
    });
    return [...entries.values()];
}

function numberEntries(ctx) {
    return Array.from({ length: BOOK_NUMBERS_UP_TO }, (_, i) => {
        const n = i + 1;
        const [a, b] = n === 1 ? [0, 1] : [1, n - 1];
        return { key: String(n), item: numberItem(n, ctx), hint: { from: [numberItem(a, ctx), numberItem(b, ctx)] } };
    });
}

/**
 * Can this word be spelled from single letters? Every piece on the way must not
 * be a word itself, because it would turn into its thing first.
 */
function makeBuildable(words) {
    const memo = new Map();
    const piece = s => s.length === 1 || (!words.has(s) && buildable(s));
    const buildable = s => {
        if (!memo.has(s)) {
            let ok = false;
            for (let i = 1; i < s.length && !ok; i++) ok = piece(s.slice(0, i)) && piece(s.slice(i));
            memo.set(s, ok);
        }
        return memo.get(s);
    };
    return buildable;
}

function wordEntries(words) {
    const buildable = makeBuildable(words);
    const entries = new Map();
    for (const [word, entry] of words) {
        if (entries.has(entry.emoji) || !buildable(word)) continue;
        const hint = { from: [...word].map(ch => letterItem(ch)) };
        entries.set(entry.emoji, { key: entry.emoji, item: emojiItem(entry), hint });
    }
    return [...entries.values()];
}

function letterEntries(initials) {
    return [...ALPHABET].filter(l => initials.has(l)).map(l => ({
        key: l,
        item: letterItem(l),
        hint: { from: [letterItem(l), emojiItem(initials.get(l)[0])] }
    }));
}

function surpriseEntries(byChar) {
    return RECIPES
        .filter(({ from, to }) => [...from, to].every(ch => byChar.has(ch)))
        .map(({ from, to }) => ({
            key: to,
            item: emojiItem(byChar.get(to)),
            hint: { from: from.map(ch => emojiItem(byChar.get(ch))) }
        }));
}

/** @returns {{page:string, entries:{key:string, item:Object, hint?:{from:Object[]}}[]}[]} */
export function buildCatalogue(ctx) {
    const { words, initials, byChar } = wordBook(ctx);
    return [
        { page: 'colours', entries: colourEntries(ctx) },
        { page: 'numbers', entries: numberEntries(ctx) },
        { page: 'words', entries: wordEntries(words) },
        { page: 'letters', entries: letterEntries(initials) },
        { page: 'surprises', entries: surpriseEntries(byChar) }
    ];
}
