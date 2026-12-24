/** What a basket holds, shows and pours. Pure; distances are in glyph heights. */
import { BASKET } from './kinds.js';

export const MAX_ITEMS = 10;
export const PEEKS = 3;
export const PEEK_SCALE = 0.5;

export const isBasket = (obj) => !!obj?.itemData && obj.itemData.type === 'emoji' && obj.itemData.emoji === BASKET;

/** Places for the last `n` (at most 3) things, peeking over the rim; the middle one highest. */
export function peekSpots(n) {
    if (n <= 0) return [];
    if (n === 1) return [{ dx: 0, dy: -0.48, angle: -6 }];
    if (n === 2) return [{ dx: -0.2, dy: -0.44, angle: -12 }, { dx: 0.2, dy: -0.46, angle: 10 }];
    return [{ dx: -0.27, dy: -0.41, angle: -14 }, { dx: 0.27, dy: -0.42, angle: 14 }, { dx: 0, dy: -0.57, angle: 0 }];
}

/**
 * Where the i-th thing poured out lands: alternately on each side, further out as
 * they go. A side without room gives way to the other one.
 */
export function landingSpot(i, bx, by, g, width, height) {
    const margin = g * 0.55;
    const reach = (1.05 + 0.3 * (Math.floor(i / 2) % 3)) * g;
    let side = i % 2 ? 1 : -1;
    const fits = (s) => bx + s * reach >= margin && bx + s * reach <= width - margin;
    if (!fits(side) && fits(-side)) side = -side;
    const clamp = (v, hi) => Math.max(margin, Math.min(hi - margin, v));
    return { x: clamp(bx + side * reach, width), y: clamp(by + (0.15 + 0.3 * (i % 3)) * g, height), side };
}

/** A point of the hop from (x0,y0) to (x1,y1), `u` 0..1, `lift` high in the middle. */
export function arcPoint(u, x0, y0, x1, y1, lift) {
    return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u - lift * 4 * u * (1 - u) };
}
