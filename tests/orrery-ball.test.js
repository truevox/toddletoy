import { GRAVITY, EARTH_FALL_S, dropTarget, makeBall, startFall, stepBall, hasGround, pull } from '../src/toys/orrery-ball.js';

/** Drop on body and record what happens over `seconds`. */
function drop(body, { fps = 60, seconds = 12, height = 160 } = {}) {
  const b = makeBall(body);
  startFall(b, height);
  const events = [], peaks = [], phases = ['fall'];
  let peak = 0, firstAt = null;
  for (let i = 0; i < seconds * fps; i++) {
    const e = stepBall(b, 1 / fps);
    if (e) {
      events.push(e);
      if (firstAt === null) firstAt = b.fallS; else peaks.push(peak);
      peak = 0;
    }
    peak = Math.max(peak, b.h);
    if (phases[phases.length - 1] !== b.phase) phases.push(b.phase);
  }
  return { b, events, peaks, phases, firstAt };
}

describe('ball gravity', () => {
  test('uses the true surface gravities', () => {
    expect(GRAVITY.slice(1)).toEqual([3.7, 8.9, 9.8, 3.7, 24.8, 10.4, 8.7, 11.1]);
  });

  test('Mars is visibly slower than Earth, Jupiter visibly quicker', () => {
    const earth = drop(3).firstAt, mars = drop(4).firstAt, jupiter = drop(5).firstAt;
    expect(earth).toBeCloseTo(EARTH_FALL_S, 1);
    expect(mars / earth).toBeCloseTo(Math.sqrt(9.8 / 3.7), 1);
    expect(jupiter / earth).toBeCloseTo(Math.sqrt(9.8 / 24.8), 1);
  });

  test('the fall takes as long on a small screen as a big one', () => {
    expect(drop(3, { height: 80 }).firstAt).toBeCloseTo(drop(3, { height: 190 }).firstAt, 2);
    expect(pull(3, 190) / pull(4, 190)).toBeCloseTo(9.8 / 3.7, 6);
  });

  test('does not depend on the frame rate', () => {
    const t = [30, 60, 144].map(fps => drop(1, { fps }).firstAt);
    t.forEach(x => expect(Math.abs(x - t[0])).toBeLessThan(0.006));
  });

  test('rocky worlds: smaller bounces, a rest on top, then it rolls off and goes', () => {
    for (const body of [1, 2, 3, 4]) {
      const { events, peaks, phases, b } = drop(body);
      expect(events.length).toBeGreaterThanOrEqual(3);
      expect(events.every(e => e === 'land')).toBe(true);
      expect(peaks[0]).toBeCloseTo(160 * 0.36, -1);
      expect(peaks[1]).toBeLessThan(peaks[0]);
      expect(phases).toEqual(['fall', 'rest', 'roll', 'off', 'gone']);
      expect(b.alpha).toBe(0);
    }
  });

  test('the giants and the Sun have no ground: one plunge, no bounce', () => {
    for (const body of [0, 5, 6, 7, 8]) {
      expect(hasGround(body)).toBe(false);
      const { events, phases, b } = drop(body);
      expect(events).toEqual(['plunge']);
      expect(phases).toEqual(['fall', 'sink', 'gone']);
      expect(b.h).toBeLessThan(0);
    }
  });
});

describe('where a ball is let go', () => {
  const px = [100, 160, 200], py = [100, 100, 100], pr = [40, 6, 8];

  test('small planets have a finger-sized catch', () => {
    expect(dropTarget(px, py, pr, 200, 140)).toBe(2);
    expect(dropTarget(px, py, pr, 200, 150)).toBe(-1);
  });

  test('big ones catch out to 1.6 radii, the Sun included', () => {
    expect(dropTarget(px, py, pr, 40, 100)).toBe(0);
    expect(dropTarget(px, py, pr, 30, 100)).toBe(-1);
  });

  test('on the Sun\'s disc is the Sun, even inside a small neighbour\'s catch', () => {
    // Mercury 32 px out, as on a zoomed-out phone; finger 15 px towards it.
    const x = [200, 232], y = [200, 200], r = [16, 4.5];
    expect(dropTarget(x, y, r, 215, 200)).toBe(0);
    expect(dropTarget(x, y, r, 229, 200)).toBe(1);
  });

  test('the nearest wins', () => {
    expect(dropTarget(px, py, pr, 175, 100)).toBe(1);
    expect(dropTarget(px, py, pr, 185, 100)).toBe(2);
  });
});
