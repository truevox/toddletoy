/**
 * The parade's loop: a rounded rectangle walked leftwards along its near edge. Pure.
 * flip mirrors it top to bottom, so the near edge can be the top one (still walked leftwards).
 */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const QUARTER = Math.PI / 2;

export function makeLoop({ left, right, top, bottom, r, flip = false }) {
    const radius = clamp(r, 1, Math.min(right - left, bottom - top) / 2);
    const w = right - left - 2 * radius, h = bottom - top - 2 * radius, arc = radius * QUARTER;
    // [length, then a straight (x, y, tx, ty) or a corner (cx, cy, start angle)]
    const parts = [
        [w, right - radius, bottom, -1, 0],
        [arc, left + radius, bottom - radius, QUARTER],
        [h, left, bottom - radius, 0, -1],
        [arc, left + radius, top + radius, 2 * QUARTER],
        [w, left + radius, top, 1, 0],
        [arc, right - radius, top + radius, 3 * QUARTER],
        [h, right, top + radius, 0, 1],
        [arc, right - radius, bottom - radius, 0]
    ];
    const length = 2 * (w + h) + 4 * arc;

    /** Position and direction of travel `s` px along the loop, written into `out`. */
    function at(s, out) {
        let d = ((s % length) + length) % length;
        let i = 0;
        while (i < parts.length - 1 && d > parts[i][0]) d -= parts[i++][0];
        const p = parts[i];
        if (p.length === 5) {
            out.x = p[1] + p[3] * d; out.y = p[2] + p[4] * d;
            out.tx = p[3]; out.ty = p[4];
        } else {
            const a = p[3] + d / radius;
            out.x = p[1] + radius * Math.cos(a); out.y = p[2] + radius * Math.sin(a);
            out.tx = -Math.sin(a); out.ty = Math.cos(a);
        }
        if (flip) { out.y = top + bottom - out.y; out.ty = -out.ty; }
        return out;
    }

    /** How far along the near edge the point under `x` is. */
    const sNear = (x) => clamp(right - radius - x, 0, w);

    return { length, at, sNear };
}

/**
 * The loop through (roughly) the given point on this screen: its near edge passes
 * through the point, the other edge is at the far side. Clear of the exit button.
 */
export function loopFor(x, y, width, height, glyph) {
    const side = Math.max(glyph * 0.62, 40);
    const minTop = 60 + glyph * 0.55;
    const maxBottom = Math.max(minTop + glyph, height - glyph * 1.15); // room for names once standing
    const least = Math.min(maxBottom - minTop, Math.max(glyph * 2.4, (maxBottom - minTop) * 0.5));
    const flip = y < (minTop + maxBottom) / 2;
    const top = flip ? clamp(y, minTop, maxBottom - least) : minTop;
    const bottom = flip ? maxBottom : clamp(y, minTop + least, maxBottom);
    return makeLoop({ left: side, right: Math.max(side + glyph, width - side), top, bottom, r: glyph * 1.3, flip });
}
