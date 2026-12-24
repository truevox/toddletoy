/**
 * The words a child can spell, derived from the emoji names of the enabled
 * languages written in Latin letters. Nothing is listed by hand.
 */
import { baseCode } from './items.js';

export const LATIN_LANGUAGES = ['en', 'es', 'fr', 'pt', 'id', 'eo'];
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SPELLABLE = /^[A-Z]{2,6}$/;
const cache = new WeakMap(); // emojis array -> Map(languages -> book)

/** Accent-free upper case: "Ratón" -> "RATON". */
export function fold(text) {
    return String(text || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function latinCodes(languages) {
    return [...new Set((languages || []).map(baseCode))].filter(c => LATIN_LANGUAGES.includes(c));
}

function build(codes, emojis) {
    const words = new Map();   // 'CAT' -> emoji entry; first wins, in enabled-language order
    codes.forEach(code => emojis.forEach(entry => {
        const word = fold(entry[code]);
        if (SPELLABLE.test(word) && !words.has(word)) words.set(word, entry);
    }));

    const parts = new Set();   // every run of 2+ letters inside some word
    for (const word of words.keys()) {
        for (let from = 0; from < word.length - 1; from++) {
            for (let to = from + 2; to <= word.length; to++) parts.add(word.slice(from, to));
        }
    }

    const initials = new Map(); // 'B' -> emoji entries answering to it
    emojis.forEach(entry => codes.forEach(code => {
        const first = fold(entry[code]).charAt(0);
        if (!first || !ALPHABET.includes(first)) return;
        if (!initials.has(first)) initials.set(first, []);
        if (!initials.get(first).includes(entry)) initials.get(first).push(entry);
    }));

    const byChar = new Map(emojis.map(entry => [entry.emoji, entry]));
    return { words, parts, initials, byChar };
}

/** The derived tables for these languages and emoji data, memoised. */
export function wordBook({ languages, emojis }) {
    const list = emojis || [];
    let byLanguages = cache.get(list);
    if (!byLanguages) cache.set(list, byLanguages = new Map());
    const codes = latinCodes(languages);
    const key = codes.join(',');
    if (!byLanguages.has(key)) byLanguages.set(key, build(codes, list));
    return byLanguages.get(key);
}
