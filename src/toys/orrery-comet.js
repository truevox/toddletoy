/**
 * Pure maths for a thrown comet: the Sun's gravity in world space (Sun at 0,0),
 * velocity-Verlet with fixed substeps (so the path is the same at any frame
 * rate and does not gain or lose energy), and the reading of a flick.
 * GM is a feel value: the world is compressed, so it is tuned until an
 * ordinary flick from mid-screen bends, loops, falls in or leaves.
 */
import { MAX_ORBIT_WORLD } from './orrery-data.js';

export const GM = 2.5e6;           // world units^3 / s^2
export const SOFTENING = 12;       // keeps the pull finite near the centre
export const SUN_HIT_R = 28;       // closer than this is in the Sun
export const STEP_S = 1 / 240;
export const MAX_COMETS = 6;
export const LIFE_S = 90;          // an endless orbit fades after this
export const FADE_S = 2;
const FLICK_MAX = 270;             // world units / s: the fastest a throw can be
const FLICK_HALF = 2.4;            // screens / s that reaches half of that
const FAR_R = MAX_ORBIT_WORLD * 1.35;

/**
 * A finger's screen velocity (px/s) to a world velocity, measured against the
 * size of the solar system on screen so a phone and a tablet feel the same.
 * scale = view.base * zoom; zoom softens (not cancels) the on-screen speed.
 */
export function flickToWorld(vx, vy, base, zoom, out) {
  const px = Math.hypot(vx, vy);
  if (!(px > 0)) { out.x = 0; out.y = 0; return out; }
  const u = px / (base * 2 * MAX_ORBIT_WORLD);
  const v = (FLICK_MAX * u) / (u + FLICK_HALF) / Math.sqrt(Math.max(1, zoom));
  out.x = (vx / px) * v; out.y = (vy / px) * v;
  return out;
}

export function makeComet(x, y, vx = 0, vy = 0) {
  return { x, y, vx, vy, acc: 0, age: 0, fade: 0, fading: false };
}

export function energy(c) {
  return (c.vx * c.vx + c.vy * c.vy) / 2 - GM / Math.sqrt(c.x * c.x + c.y * c.y + SOFTENING * SOFTENING);
}

function kick(c, h) {
  const d = c.x * c.x + c.y * c.y + SOFTENING * SOFTENING;
  const k = (-GM * h) / (d * Math.sqrt(d));
  c.vx += c.x * k; c.vy += c.y * k;
}

/** Advance by dt seconds. Returns true when the comet has fallen into the Sun. */
export function advanceComet(c, dt) {
  c.age += dt;
  if (c.fading || c.age >= LIFE_S) { c.fading = true; c.fade = Math.min(1, c.fade + dt / FADE_S); }
  c.acc += dt;
  while (c.acc >= STEP_S - 1e-9) {
    c.acc -= STEP_S;
    kick(c, STEP_S / 2);
    c.x += c.vx * STEP_S; c.y += c.vy * STEP_S;
    kick(c, STEP_S / 2);
    if (c.x * c.x + c.y * c.y < SUN_HIT_R * SUN_HIT_R) return true;
  }
  return false;
}

/** Gone for good: never coming back, and well out of sight. */
export function hasLeft(c, offScreen) {
  const r = Math.hypot(c.x, c.y);
  if (r > FAR_R * 6) return true;
  return offScreen && r > FAR_R && energy(c) > 0;
}

// ── the flick ───────────────────────────────────────────────────────────────
const N = 16, WINDOW_MS = 100, STILL_MS = 80;

/** The last few finger positions, in a ring so nothing is allocated. */
export function makeSampler() {
  return { x: new Float64Array(N), y: new Float64Array(N), t: new Float64Array(N), n: 0, i: 0 };
}

export function addSample(s, x, y, t) {
  s.x[s.i] = x; s.y[s.i] = y; s.t[s.i] = t;
  s.i = (s.i + 1) % N;
  if (s.n < N) s.n++;
}

/** Velocity (px/s) at release time tUp; zero if the finger had come to rest. */
export function releaseVelocity(s, tUp, out) {
  out.x = 0; out.y = 0;
  if (s.n < 2) return out;
  const last = (s.i - 1 + N) % N;
  if (tUp - s.t[last] > STILL_MS) return out;
  let first = last;
  for (let k = 1; k < s.n; k++) {
    const j = (s.i - 1 - k + N * 2) % N;
    first = j;
    if (s.t[last] - s.t[j] >= WINDOW_MS) break;
  }
  const dt = (s.t[last] - s.t[first]) / 1000;
  if (dt < 0.008) return out;
  out.x = (s.x[last] - s.x[first]) / dt; out.y = (s.y[last] - s.y[first]) / dt;
  return out;
}
