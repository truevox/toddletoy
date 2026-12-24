/** Sizes and places that depend on the screen. */
import { ELEMENTS } from './rules.js';

export const SOFT_LIMIT = 24;

/** Ball radius in CSS px: phones about 26, tablets and desktops 40. */
export function ballRadius(w, h) {
  return Math.round(Math.max(24, Math.min(40, Math.min(w, h) * 0.066)));
}

/**
 * Where the four tray balls sit, where atoms may roam, and the corner kept for
 * the Back control. `safeBottom` and `safeTop` are the device's insets.
 */
export function computeLayout(w, h, safeBottom = 0, safeTop = 0) {
  const r = ballRadius(w, h);
  const trayH = Math.round(r * 3.1) + safeBottom;
  const trayTop = h - trayH;
  const gap = Math.min(r * 4.2, (w - r) / ELEMENTS.length);
  const tray = ELEMENTS.map((el, i) => ({
    el, r, x: w / 2 + (i - (ELEMENTS.length - 1) / 2) * gap, y: trayTop + r * 1.55,
  }));
  return {
    w, h, r, trayTop, tray,
    // Room for a ball and its outstretched hand.
    bounds: { left: r * 1.85, top: r * 1.85, right: w - r * 1.85, bottom: trayTop - r * 1.5 },
    back: { w: 120, h: 68 + safeTop },
  };
}

/** Index of the tray ball under (x, y), or -1. */
export function trayHit(layout, x, y) {
  if (y < layout.trayTop) return -1;
  let best = -1, bestD = layout.r * 1.9;
  layout.tray.forEach((t, i) => {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < bestD) { best = i; bestD = d; }
  });
  return best;
}
