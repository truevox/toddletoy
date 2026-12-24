/**
 * Where a molecule's name goes: below it if that is clear, else above, beside
 * or further out; never on the tray, and off other balls where there is room.
 */
const SLOTS = 8;       // below, above, right, left; then the same, further out

/** Top-left of slot `i` for a w x h label around `box`, kept on screen. */
function position(out, i, layout, box, w, h) {
  const gap = layout.r * (i < 4 ? 1.15 : 2.6), side = i % 4;
  const midX = (box.left + box.right) / 2 - w / 2, midY = (box.top + box.bottom) / 2 - h / 2;
  const x = side === 2 ? box.right + gap : side === 3 ? box.left - gap - w : midX;
  const y = side === 0 ? box.bottom + gap : side === 1 ? box.top - gap - h : midY;
  out.x = Math.max(4, Math.min(layout.w - w - 4, x));
  out.y = Math.max(4, Math.min(layout.trayTop - h - 2, y));
  if (out.x < layout.back.w && out.y < layout.back.h) out.y = layout.back.h;
}

/** How much a label here would cover: balls, and labels already placed. */
function cost(at, w, h, r, bodies, placed, count) {
  let n = 0;
  for (const b of bodies) {
    const dx = b.x - Math.max(at.x, Math.min(at.x + w, b.x));
    const dy = b.y - Math.max(at.y, Math.min(at.y + h, b.y));
    if (dx * dx + dy * dy < r * r) n++;
  }
  for (let i = 0; i < count; i++) {
    const p = placed[i];
    if (at.x < p.x + p.w && p.x < at.x + w && at.y < p.y + p.h && p.y < at.y + h) n++;
  }
  return n;
}

/**
 * Writes the chosen top-left into `out` and returns the slot, preferring the
 * one used last frame so that a name does not hop about.
 */
export function placeLabel(out, layout, box, w, h, bodies, placed, count, last = 0) {
  let best = last, bestCost = Infinity;
  for (let k = -1; k < SLOTS && bestCost > 0; k++) {
    const i = k < 0 ? last : k;
    position(out, i, layout, box, w, h);
    const c = cost(out, w, h, layout.r, bodies, placed, count);
    if (c < bestCost) { best = i; bestCost = c; }
  }
  position(out, best, layout, box, w, h);
  return best;
}
