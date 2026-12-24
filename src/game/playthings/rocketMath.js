/** The rocket's numbers and paths. Pure: no Phaser, no DOM. Screen px, y down. */
export const COUNT_FROM_MAX = 10;
export const AWAY_MS = 3000;
export const DOWN_MS = 3200;
export const REDUCED_UP_MS = 1400;
export const LAUNCH_FLING = 600;    // px/s: slower than this is a slide, not a throw at the sky
export const EMOJI_NOSE_DEG = -45;  // 🚀 is drawn pointing up and to the right
const BASE_SPEED = 120, ACCEL = 1500, MIN_FLING_SPEED = 600, MAX_FLING_SPEED = 1600;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Where the count starts for a dropped number: itself, at most ten; 0 (and below) launches at once. */
export function countFrom(value) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n > 0 ? Math.min(n, COUNT_FROM_MAX) : 0;
}

/** obj.angle (degrees) that makes the rocket's nose point along (dx, dy). */
export function headingAngle(dx, dy) {
    let a = Math.atan2(dy, dx) * 180 / Math.PI - EMOJI_NOSE_DEG;
    while (a > 180) a -= 360;
    while (a <= -180) a += 360;
    return a;
}

/** Start speed (px/s): gentle after a count, the throw's own speed after a fling. */
export function launchSpeed(vx, vy) {
    const s = Math.hypot(vx || 0, vy || 0);
    return s > 0 ? clamp(s, MIN_FLING_SPEED, MAX_FLING_SPEED) : BASE_SPEED;
}

export const flownDistance = (v0, seconds) => v0 * seconds + 0.5 * ACCEL * seconds * seconds;

/** How far along (dx, dy) from (x, y) until the point is more than `margin` outside the screen. */
export function exitDistance(x, y, dx, dy, width, height, margin) {
    let best = Infinity;
    if (dx > 1e-6) best = Math.min(best, (width + margin - x) / dx);
    if (dx < -1e-6) best = Math.min(best, (-margin - x) / dx);
    if (dy > 1e-6) best = Math.min(best, (height + margin - y) / dy);
    if (dy < -1e-6) best = Math.min(best, (-margin - y) / dy);
    return Number.isFinite(best) ? Math.max(best, margin) : height + margin;
}

/** Point on the way down, u 0..1: from the exit point back home, swaying, slowing. */
export function descend(u, from, home, dir, sway, out) {
    const t = clamp(u, 0, 1);
    const k = 1 - Math.pow(1 - t, 2.2);
    const s = Math.sin(t * Math.PI * 3) * sway * (1 - t);
    out.x = from.x + (home.x - from.x) * k - dir.y * s;
    out.y = from.y + (home.y - from.y) * k + dir.x * s;
    return out;
}
