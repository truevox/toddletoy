/** Spelling: letters and chunks join while some word still fits; a letter cheers its emoji. */
import { copy, emojiItem, letterItem, plain } from './items.js';
import { ALPHABET, fold, wordBook } from './WordBook.js';

/** The joined string that fits, trying the side the child dropped on first. */
function joinedFit(dragged, target, book, side) {
    const d = fold(dragged.value);
    const t = fold(target.value);
    const orders = side === 'left' ? [d + t, t + d] : [t + d, d + t];
    return orders.find(s => book.words.has(s) || book.parts.has(s)) || null;
}

export function joinLetters(dragged, target, ctx, side) {
    const book = wordBook(ctx);
    const joined = joinedFit(dragged, target, book, side);
    if (!joined) return null;
    const letterCase = target.case === 'lower' ? 'lower' : 'upper';

    const entry = book.words.get(joined);
    if (entry) {
        return {
            kind: 'word',
            type: 'emoji',
            item: emojiItem(entry),
            keepTarget: false,
            say: [...joined].map(ch => letterItem(ch, letterCase)),
            discovery: { page: 'words', key: entry.emoji }
        };
    }

    const item = { ...letterItem(joined, letterCase), chunk: true };
    if (target.color) item.color = copy(target.color);
    return { kind: 'letters', type: 'letter', item, keepTarget: false, say: [], discovery: null };
}

/** A single letter meeting an emoji whose name starts with it. Either may be dragged. */
export function matchLetter(letter, emoji, ctx) {
    const initial = fold(letter.value);
    if (letter.chunk || initial.length !== 1) return null;
    const answering = wordBook(ctx).initials.get(initial) || [];
    if (!answering.some(entry => entry.emoji === emoji.emoji)) return null;
    return {
        kind: 'match',
        type: 'emoji',
        item: emojiItem(emoji),
        keepTarget: true,
        say: [plain(letter)],
        discovery: { page: 'letters', key: initial }
    };
}

/** Upper case letters which, added at either end of a chunk, still fit some word. */
export function wantedLetters(chunks, ctx) {
    const { words, parts } = wordBook(ctx);
    const fits = s => words.has(s) || parts.has(s);
    const strings = (chunks || []).map(fold).filter(Boolean);
    return [...ALPHABET].filter(l => strings.some(c => fits(c + l) || fits(l + c)));
}
