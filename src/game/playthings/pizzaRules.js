/** Where toppings go on a pizza. Pure; distances are in glyph heights from the centre. */
import { PIZZA } from './kinds.js';

export const PIZZA_SIZE = 1.7;        // diameter of the round pizza
export const TOPPING_SCALE = 0.44;
export const MAX_TOPPINGS = 8;
export const PLACE_RADIUS = 0.55;     // a topping's centre stays inside this
const MIN_APART = 0.37;
const RINGS = [0.18, 0.36, 0.46, PLACE_RADIUS];
const OUTWARD = 1;                    // a crowded pizza fills from the edge, so eight still fit

export const isPizza = (obj) => !!obj?.itemData && obj.itemData.type === 'emoji' && obj.itemData.emoji === PIZZA;
export const isTopped = (obj) => !!obj?.pizzaToppings?.length;

export function clampToPizza(dx, dy) {
    const x = Number.isFinite(dx) ? dx : 0, y = Number.isFinite(dy) ? dy : 0;
    const d = Math.hypot(x, y);
    return d > PLACE_RADIUS ? { dx: x * PLACE_RADIUS / d, dy: y * PLACE_RADIUS / d } : { dx: x, dy: y };
}

const nearest = (p, others) => others.reduce((m, o) => Math.min(m, Math.hypot(p.dx - o.dx, p.dy - o.dy)), Infinity);

/**
 * Where it was dropped (clamped onto the pizza); if that would hide a topping, a
 * free place near it (outer ones preferred), else the emptiest one.
 */
export function placeTopping(dx, dy, existing = []) {
    const want = clampToPizza(dx, dy);
    if (nearest(want, existing) >= MIN_APART) return want;
    const spots = [{ dx: 0, dy: 0 }];
    for (const r of RINGS) {
        for (let i = 0; i < 36; i++) spots.push({ dx: Math.cos(i * Math.PI / 18) * r, dy: Math.sin(i * Math.PI / 18) * r });
    }
    const cost = (p) => Math.hypot(p.dx - want.dx, p.dy - want.dy) - OUTWARD * Math.hypot(p.dx, p.dy);
    const free = spots.filter(p => nearest(p, existing) >= MIN_APART).sort((a, b) => cost(a) - cost(b));
    if (free.length) return free[0];
    return spots.reduce((best, p) => (nearest(p, existing) > nearest(best, existing) ? p : best), want);
}
