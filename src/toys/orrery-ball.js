/**
 * Pure maths for the dropped ball. True surface gravities (m/s^2) on one
 * shared pixel scale, so Mars is visibly slow and Jupiter visibly quick.
 * The scale is set from the drop height on screen: an Earth fall takes the
 * same time on a phone and a tablet. Heights are px above the surface.
 */
export const GRAVITY = [
  28,   // the Sun: the real 274 would be over before it could be seen
  3.7, 8.9, 9.8, 3.7, 24.8, 10.4, 8.7, 11.1,
];
export const EARTH_FALL_S = 0.9;
export const BOUNCE = 0.6;
export const REST_S = 0.9;
const REST_SPEED = 0.2;   // of the first impact speed: smaller bounces stop
const ROLL_END = 1.15;    // radians from the top where it leaves the planet
const SINK_S = 0.5, FADE_S = 0.6;
const STEP_S = 1 / 240;
const EARTH_G = 9.8;

export const hasGround = body => body >= 1 && body <= 4;

/** Downward acceleration in px/s^2 for a drop of `height` px. */
export const pull = (body, height) => (GRAVITY[body] * 2 * height) / (EARTH_G * EARTH_FALL_S * EARTH_FALL_S);

/**
 * Which body a ball let go at (x, y) is meant for: within the bigger of 44 px
 * and 1.6 radii of its centre. Nearest is measured from each drawn edge, so
 * whatever the finger is visibly on beats a neighbour's generous catch.
 * Returns 0..8 or -1.
 */
export function dropTarget(px, py, pr, x, y) {
  let best = -1, bd = Infinity;
  for (let i = 0; i < px.length; i++) {
    const d = Math.hypot(x - px[i], y - py[i]);
    if (d <= Math.max(44, pr[i] * 1.6) && d - pr[i] < bd) { bd = d - pr[i]; best = i; }
  }
  return best;
}

export function makeBall(body, side = 1) {
  return { body, side, phase: 'hold', t: 0, h: 0, v: 0, height: 0, angle: 0, spin: 0, alpha: 1, fallS: 0, acc: 0, landed: false, hit: 0 };
}

export function startFall(b, height) {
  b.phase = 'fall'; b.t = 0; b.h = height; b.height = height; b.v = 0;
}

function substep(b, dt, radius) {
  const g = pull(b.body, b.height);
  b.t += dt;
  if (b.phase === 'fall') {
    b.h += b.v * dt - (g * dt * dt) / 2;
    b.v -= g * dt;
    if (!b.landed) b.fallS += dt;
    if (b.h > 0 || b.v > 0) return null;
    const speed = -b.v;
    b.hit = speed / Math.sqrt(2 * g * b.height);
    b.landed = true;
    b.h = 0;
    if (!hasGround(b.body)) { b.phase = 'sink'; b.t = 0; return 'plunge'; }
    b.v = speed * BOUNCE;
    if (b.hit * BOUNCE < REST_SPEED) { b.phase = 'rest'; b.t = 0; b.v = 0; }
    return 'land';
  }
  if (b.phase === 'sink') { // into the clouds, slowing and going out of sight
    b.h += b.v * dt;
    b.v *= Math.exp(-dt * 6);
    b.alpha = Math.max(0, 1 - b.t / SINK_S);
  } else if (b.phase === 'rest') {
    if (b.t >= REST_S) { b.phase = 'roll'; b.t = 0; b.angle = 0.06 * b.side; b.spin = 0.2 * b.side; }
  } else if (b.phase === 'roll') {
    b.spin += (g / Math.max(20, radius)) * 0.7 * Math.sin(b.angle) * dt;
    b.angle += b.spin * dt;
    if (Math.abs(b.angle) >= ROLL_END) { b.phase = 'off'; b.t = 0; }
  } else if (b.phase === 'off') {
    b.v -= g * dt;
    b.h += b.v * dt;
    b.angle += b.spin * dt * 0.5;
    b.alpha = Math.max(0, 1 - b.t / FADE_S);
  }
  if (b.alpha <= 0) b.phase = 'gone';
  return null;
}

/** Advance a falling ball. Returns 'land', 'plunge' or null. */
export function stepBall(b, dt, radius = 60) {
  b.acc += dt;
  let event = null;
  while (b.acc >= STEP_S - 1e-9) {
    b.acc -= STEP_S;
    event = substep(b, STEP_S, radius) || event;
  }
  return event;
}
