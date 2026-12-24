/** What one page of the book looks like: cards for found and not-yet-found things. */
import { buildColorizedLabel, getLocalizedString } from '../utils/localization.js';
import { fold } from '../combine/WordBook.js';

export const PAGES = [
    { id: 'colours', icon: '🎨', label: 'Colours' },
    { id: 'numbers', icon: '🔢', label: 'Numbers' },
    { id: 'words', icon: '🐱', label: 'Words' },
    { id: 'letters', icon: '🔤', label: 'Letters' },
    { id: 'surprises', icon: '🎁', label: 'Surprises' },
];

const SVG = 'http://www.w3.org/2000/svg';
const HEART = 'M50 90C20 68 4 50 4 32C4 18 15 8 28 8c10 0 18 6 22 15c4-9 12-15 22-15c13 0 24 10 24 24c0 18-16 36-46 58z';
const UNKNOWN_GREY = '#9a95a8';
const OUTLINES = {
    square: '8,8 92,8 92,92 8,92',
    triangle: '50,6 96,92 4,92',
    diamond: '50,4 96,50 50,96 4,50',
    star: '50,4 61,37 96,38 68,59 78,93 50,73 22,93 32,59 4,38 39,37',
};

function shapeSvg(kind, fill) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    const points = OUTLINES[kind];
    const node = document.createElementNS(SVG, points ? 'polygon' : kind === 'heart' ? 'path' : 'circle');
    if (points) node.setAttribute('points', points);
    else if (kind === 'heart') node.setAttribute('d', HEART);
    else { node.setAttribute('cx', '50'); node.setAttribute('cy', '50'); node.setAttribute('r', '46'); }
    node.setAttribute('fill', fill);
    node.setAttribute('stroke', 'rgba(43,33,80,0.35)');
    node.setAttribute('stroke-width', '3');
    svg.appendChild(node);
    return svg;
}

const span = (cls, text) => {
    const e = document.createElement('span');
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};

/** The picture of an item (without its name). Unfound colours are a plain grey swatch. */
export function artFor(item = {}, found = true) {
    const art = span('book-art');
    const hex = item.hex || item.color?.hex;
    const picture = item.emoji || (item.type === 'emoji' ? item.value : '');
    if (hex && !picture && item.type !== 'letter' && item.type !== 'number') {
        const kind = item.type === 'shape' ? String(item.value).toLowerCase() : 'circle';
        art.appendChild(shapeSvg(kind, found ? hex : UNKNOWN_GREY));
    } else {
        art.textContent = picture || String(item.value ?? '');
        if (hex) art.style.color = hex;
        if (item.type === 'number') art.style.color = '#5b3fd1';
    }
    return art;
}

/** The item's name in one language (chunks and letters are just themselves). */
export function nameIn(item, code) {
    if (!item) return '';
    if (item.chunk || item.type === 'letter') return String(item.value);
    const plain = item.hex ? getLocalizedString(item, code) : buildColorizedLabel(item, code);
    return plain || getLocalizedString(item, code) || String(item.value ?? '');
}

/** Distinct names, first enabled language first. */
export function namesFor(item, codes) {
    const seen = new Set();
    return codes.map(code => ({ code, text: nameIn(item, code) }))
        .filter(n => n.text && !seen.has(n.text) && seen.add(n.text));
}

/** The thing shown with a letter: "P" keeps a dog where Spanish calls it "Perro". */
const exampleOf = (page, entry) => (page === 'letters' ? [].concat(entry.hint?.from ?? [])[1] : null);

/** What a found card says and shows: a letter also names its example in the language it starts. */
export function wordsFor(page, entry, codes) {
    const own = namesFor(entry.item, codes);
    const example = exampleOf(page, entry);
    if (!example) return own;
    const initial = fold(entry.item.value);
    const all = namesFor(example, codes);
    const starting = all.filter(n => fold(n.text).startsWith(initial));
    return [own[0], ...(starting.length ? starting : all)];
}

/** "needs X + ?": one ingredient only, so there is still something to work out. */
export function hintNode(hint) {
    const from = [].concat(hint?.from ?? [])[0];
    if (from === undefined || from === null || from === '') return null;
    const node = span('book-hint', 'needs ');
    if (typeof from === 'object') node.appendChild(artFor(from));
    else node.append(String(from));
    node.append(' + ?');
    return node;
}

export function makeCard(page, entry, { found, newest, codes }) {
    const item = entry.item || {};
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `book-card${found ? ' found' : ''}${found && newest ? ' newest' : ''}`;
    card.dataset.key = entry.key;
    const glyph = span('book-glyph');
    glyph.appendChild(artFor(item, found));
    glyph.setAttribute('aria-hidden', 'true');
    card.appendChild(glyph);
    const names = wordsFor(page, entry, codes);
    if (found) {
        const example = exampleOf(page, entry);
        if (example?.emoji) glyph.appendChild(span('book-badge', example.emoji));
        names.slice(example ? 1 : 0, example ? 3 : 2).forEach((n, i) => card.appendChild(span(i ? 'book-name2' : 'book-name', n.text)));
        card.setAttribute('aria-label', names.map(n => n.text).join(', '));
    } else {
        // Beside a digit or letter (on top it muddles the shape), over a picture
        const text = item.type === 'number' || item.type === 'letter';
        glyph.appendChild(span(text ? 'book-q aside' : 'book-q', '?'));
        card.setAttribute('aria-label', 'Not found yet');
        if (page === 'words') {
            // The catalogue's ingredients are the spelling that works (maybe not the first language's)
            const letters = [].concat(entry.hint?.from ?? []);
            card.appendChild(span('book-slots', letters.map(() => '_').join(' ')));
        }
    }
    return card;
}
