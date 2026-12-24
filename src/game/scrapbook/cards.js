/** The scrapbook's cards: what was put together, and the thing it became. */
import { buildColorizedLabel, getLocalizedString } from '../utils/localization.js';

const SVG = 'http://www.w3.org/2000/svg';
const HEART = 'M50 90C20 68 4 50 4 32C4 18 15 8 28 8c10 0 18 6 22 15c4-9 12-15 22-15c13 0 24 10 24 24c0 18-16 36-46 58z';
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

/** The picture of an item (without its name). */
export function artFor(item = {}) {
    const art = span('book-art');
    const hex = item.hex || item.color?.hex;
    const picture = item.emoji || (item.type === 'emoji' ? item.value : '');
    if (hex && !picture && item.type !== 'letter' && item.type !== 'number') {
        const kind = item.type === 'shape' ? String(item.value).toLowerCase() : 'circle';
        art.appendChild(shapeSvg(kind, hex));
    } else {
        art.textContent = picture || String(item.value ?? '');
        if (hex) { art.style.color = hex; art.classList.add('book-tinted'); }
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

/** "C + A + T" as little pictures. */
function recipe(from) {
    const row = span('book-recipe');
    row.setAttribute('aria-hidden', 'true');
    from.forEach((part, i) => {
        if (i) row.appendChild(span('book-plus', '+'));
        row.appendChild(artFor(part));
    });
    row.appendChild(span('book-plus', '→'));
    return row;
}

/** One thing the child made, under the parts it was made from. */
export function makeCard({ key, from, item }, codes) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'book-card';
    card.dataset.key = key;
    const glyph = span('book-glyph');
    glyph.setAttribute('aria-hidden', 'true');
    glyph.appendChild(artFor(item));
    card.append(recipe(from), glyph);
    const names = namesFor(item, codes);
    names.slice(0, 2).forEach((n, i) => card.appendChild(span(i ? 'book-name2' : 'book-name', n.text)));
    const parts = from.map(part => nameIn(part, codes[0])).filter(Boolean).join(' and ');
    card.setAttribute('aria-label', `${names.map(n => n.text).join(', ')}, made from ${parts}`);
    return card;
}
