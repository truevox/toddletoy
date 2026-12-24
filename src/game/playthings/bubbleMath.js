/**
 * The bubbles' sums: how big, how fast, who touches whom. Pure; lengths in logical px,
 * times in seconds. `g` is the glyph height on this screen.
 */
export const MAX_BUBBLES = 14;
export const HOLD_MS = 450;        // held this long and still: a bubble starts
export const STILL_SLOP = 16;      // wander allowed while waiting for it
export const BLOW_SLOP = 28;       // wander allowed while blowing
export const GROW_S = 2.5;
export const FIZZ_S = 0.35;
export const MIN_HIT = 22;         // 44 px across
export const BIG_EVERY = 4;        // every fourth little one is big enough to put a thing in

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Radii for a screen: where a blown bubble starts and stops. About 3 glyphs across, less on small screens. */
export function radiusLimits(g, width, height) {
    const max = Math.min(1.5 * g, 0.275 * Math.min(width, height));
    return { start: Math.min(0.4 * g, max), max };
}

/** Radius that holds content of w x h; never so big that it cannot be on the screen. */
export function fitRadius(w, h, width, height) {
    return Math.min(Math.hypot(w, h) * 0.47, 0.48 * Math.min(width, height));
}

/** Radius after blowing for t seconds, on its way from start to max. */
export function grownRadius(t, start, max) {
    const u = clamp(t / GROW_S, 0, 1);
    return lerp(start, max, 1 - Math.pow(1 - u, 1.5));
}

/** A little empty one: n counts them; every BIG_EVERY-th is a big one. */
export function fizzRadius(n, g, random = Math.random) {
    if (n % BIG_EVERY === 0) return g * (0.74 + 0.1 * random());
    return Math.max(12, g * (0.11 + 0.14 * random()));
}

/** Rise speed (px/s): small ones go up faster. */
export function riseSpeed(r, g, height) {
    const big = clamp((r - 0.15 * g) / (1.25 * g), 0, 1);
    return height * lerp(0.14, 0.065, big);
}

/** 0 = the smallest, 1 = the biggest: what the pop's pitch follows. */
export function popSize(r, g) {
    return clamp((r - 0.12 * g) / (1.3 * g), 0, 1);
}

export function hitRadius(r) {
    return Math.max(r, MIN_HIT);
}

/** Does the finger's path from (x1,y1) to (x2,y2) touch the circle? */
export function segmentHitsCircle(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = dx * dx + dy * dy;
    const u = len > 0 ? clamp(((cx - x1) * dx + (cy - y1) * dy) / len, 0, 1) : 0;
    return Math.hypot(x1 + dx * u - cx, y1 + dy * u - cy) <= r;
}

/**
 * Ease overlapping bubbles apart (they may touch a little). Fixed ones (being blown) do
 * not move; big ones move less. onBump(a, b) when two have just come well into each other.
 */
export function separate(list, dt, onBump) {
    const k = Math.min(1, dt * 5);
    for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
            const b = list[j];
            let dx = b.x - a.x, dy = b.y - a.y;
            const want = (a.r + b.r) * 0.94;
            const d = Math.hypot(dx, dy);
            if (d >= want) continue;
            if (d < 0.001) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
            const wa = a.fixed ? 0 : b.fixed ? 1 : b.r / (a.r + b.r);
            const wb = b.fixed ? 0 : 1 - wa;
            const push = (want - d) * k;
            a.x -= dx * push * wa; a.y -= dy * push * wa;
            b.x += dx * push * wb; b.y += dy * push * wb;
            if (onBump && d < want * 0.85) onBump(a, b);
        }
    }
}

/** How far (0..1 of the way) a popped-out thing has fallen at u in 0..1: down, and one soft bounce. */
export function dropCurve(u) {
    const t = clamp(u, 0, 1);
    if (t < 0.65) return Math.pow(t / 0.65, 2);
    const v = (t - 0.65) / 0.35;
    return 1 - 0.22 * 4 * v * (1 - v);
}
