/** Who walks where in a parade. Pure. */
export const MARCH_MS = 12000;
export const EASE_OUT_MS = 1500;

/** Two animals meet: they walk leftwards, so the one on the left leads and reads first. */
export const formation = (dragged, target) => (dragged.x < target.x ? [dragged, target] : [target, dragged]);

/** Where a newcomer joins: ahead of member i if let go on the side it is walking towards, else behind. */
export function insertIndex(i, dx, dy, tx, ty) {
    return dx * tx + dy * ty > 0 ? i : i + 1;
}

/** Walking pace 1, easing to 0 once nothing has changed for a while. */
export function pace(ms) {
    const u = Math.min(1, Math.max(0, (ms - MARCH_MS) / EASE_OUT_MS));
    return 1 - u * u * (3 - 2 * u);
}

/**
 * A leader position near `s` where a line of `n` does not tread on the others
 * sharing the loop (others: [{s, n}]). Gives `s` back when there is no room.
 */
export function freePlace(s, n, spacing, others, length) {
    const wrap = (v) => ((v % length) + length) % length;
    const clear = (lead) => others.every((o) => {
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < o.n; j++) {
                const d = wrap(lead - i * spacing - (o.s - j * spacing));
                if (Math.min(d, length - d) < spacing * 0.98) return false;
            }
        }
        return true;
    });
    for (let step = 0; step * spacing / 4 < length; step++) {
        const back = s - step * spacing / 4;
        if (clear(back)) return back;
    }
    return s;
}
