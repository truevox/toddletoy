/**
 * Pure maths for the draggable Sun: where the light comes from, how dark the
 * night is, and keeping the Sun grabbable clear of the buttons. No DOM.
 */
import { RAD } from './globe-math.js';

export const SUN_SPAN = 1.15;            // globe radii at which the Sun is side-on
export const SUN_MAX_ANGLE = 150 * RAD;  // never quite behind: some day always shows
export const NIGHT_ALPHA = 0.6;          // countries must stay readable

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Direction to the Sun in view space (x right, y up, z to the viewer) for a Sun
 * at (u, v) globe radii from the globe's centre on screen (v points down).
 */
export function sunDirection(u, v) {
  const d = Math.hypot(u, v);
  if (d < 1e-6) return { x: 0, y: 0, z: 1 };
  const a = Math.min(SUN_MAX_ANGLE, (Math.PI / 2) * (d / SUN_SPAN));
  const s = Math.sin(a) / d;
  return { x: u * s, y: -v * s, z: Math.cos(a) };
}

/** 0 (day) .. 1 (deep night) for dot(surface normal, sun): soft twilight. */
export function nightAmount(dot) { return smooth(0.12, -0.16, dot); }

/** City lights fade in across twilight, only on the dark side. */
export function cityGlow(dot) { return smooth(0.02, -0.18, dot); }

/**
 * Paint the night shade for the visible hemisphere into RGBA pixels (size x size
 * over the square around the disc). Independent of how the Earth is turned, so it
 * only needs doing when the Sun moves.
 */
export function fillShade(data, size, sun) {
  let p = 0;
  for (let j = 0; j < size; j++) {
    const y0 = 1 - ((j + 0.5) / size) * 2;
    for (let i = 0; i < size; i++, p += 4) {
      let x = ((i + 0.5) / size) * 2 - 1, y = y0, z = 0;
      const r2 = x * x + y * y;
      if (r2 < 1) z = Math.sqrt(1 - r2);
      else { const r = Math.sqrt(r2); x /= r; y /= r; }
      const dot = x * sun.x + y * sun.y + z * sun.z;
      data[p] = 6;
      data[p + 1] = 12;
      data[p + 2] = 42;
      data[p + 3] = Math.round(NIGHT_ALPHA * nightAmount(dot) * 255);
    }
  }
}

/**
 * Nudge a round handle (centre x,y radius r) inside the screen and off every
 * rectangle {left, top, right, bottom}. Returns the nearest free spot found.
 */
export function keepClear(x, y, r, w, h, rects = []) {
  const cl = (v, hi) => Math.max(r, Math.min(hi - r, v));
  const free = (px, py) => rects.every(b => {
    const dx = px - Math.max(b.left, Math.min(b.right, px)), dy = py - Math.max(b.top, Math.min(b.bottom, py));
    return dx * dx + dy * dy >= r * r;
  });
  const sx = cl(x, w), sy = cl(y, h);
  if (free(sx, sy)) return { x: sx, y: sy };
  for (let d = 4; d < Math.max(w, h); d += 4) {
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const px = cl(sx + d * Math.cos(a), w), py = cl(sy + d * Math.sin(a), h);
      if (free(px, py)) return { x: px, y: py };
    }
  }
  return { x: sx, y: sy };
}
