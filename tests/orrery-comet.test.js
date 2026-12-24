import {
  GM, STEP_S, LIFE_S, SUN_HIT_R, makeComet, advanceComet, energy, hasLeft,
  flickToWorld, makeSampler, addSample, releaseVelocity,
} from '../src/toys/orrery-comet.js';

const run = (c, seconds, fps = 60) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) if (advanceComet(c, 1 / fps)) return 'sun';
  return null;
};
const circular = r => Math.sqrt(GM / r);

describe('comet gravity', () => {
  test('a closed orbit keeps its energy and stays closed for the whole life', () => {
    const c = makeComet(150, 0, 0, -circular(150));
    const e0 = energy(c);
    let worst = 0, minR = Infinity, maxR = 0;
    for (let i = 0; i < LIFE_S * 60; i++) {
      expect(advanceComet(c, 1 / 60)).toBe(false);
      worst = Math.max(worst, Math.abs((energy(c) - e0) / e0));
      const r = Math.hypot(c.x, c.y);
      minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    }
    expect(worst).toBeLessThan(0.002);
    expect(minR).toBeGreaterThan(145);
    expect(maxR).toBeLessThan(155);
  });

  test('a long thin orbit does not drift either', () => {
    const c = makeComet(250, 0, 0, -circular(250) * 0.6);
    const e0 = energy(c);
    expect(run(c, 60)).toBeNull();
    expect(Math.abs((energy(c) - e0) / e0)).toBeLessThan(0.02);
  });

  test('let go with no speed, it falls straight into the Sun', () => {
    const c = makeComet(200, 0);
    expect(run(c, 10)).toBe('sun');
    expect(Math.hypot(c.x, c.y)).toBeLessThanOrEqual(SUN_HIT_R);
    expect(Math.abs(c.y)).toBeLessThan(1e-9);
    expect(c.age).toBeLessThan(5);
  });

  test('a fast throw leaves for good, but only counts as gone once out of view', () => {
    const c = makeComet(150, 0, 300, -100);
    expect(run(c, 6)).toBeNull();
    expect(energy(c)).toBeGreaterThan(0);
    expect(hasLeft(c, false)).toBe(false);
    expect(hasLeft(c, true)).toBe(true);
  });

  test('a bound orbit is never gone, even off screen', () => {
    const c = makeComet(520, 0, 0, -circular(520));
    expect(hasLeft(c, true)).toBe(false);
  });

  test('the path does not depend on the frame rate', () => {
    const ends = [30, 60, 144].map(fps => {
      const c = makeComet(160, 0, -20, -110);
      run(c, 4, fps);
      return c;
    });
    const tol = circular(100) * STEP_S * 1.5; // at most one substep apart
    ends.forEach(c => {
      expect(Math.abs(c.x - ends[0].x)).toBeLessThan(tol);
      expect(Math.abs(c.y - ends[0].y)).toBeLessThan(tol);
    });
  });

  test('an old comet fades away', () => {
    const c = makeComet(150, 0, 0, -circular(150));
    run(c, LIFE_S - 1);
    expect(c.fade).toBe(0);
    run(c, 4);
    expect(c.fade).toBe(1);
  });
});

describe('flick', () => {
  const out = { x: 0, y: 0 };

  test('the same throw, measured against the screen, gives the same speed on phone and tablet', () => {
    const phone = { ...flickToWorld(1000, 0, 0.45, 1, out) };
    const tablet = { ...flickToWorld(2000, 0, 0.9, 1, out) };
    expect(phone.x).toBeCloseTo(tablet.x, 6);
  });

  test('harder is faster, but never wildly so', () => {
    const v = px => Math.abs(flickToWorld(0, -px, 0.45, 1, out).y);
    expect(v(2000)).toBeGreaterThan(v(800));
    expect(v(100000)).toBeLessThan(280);
    expect(v(0)).toBe(0);
  });

  test('release velocity reads the last moments of the drag', () => {
    const s = makeSampler();
    for (let i = 0; i <= 30; i++) addSample(s, i * 10, 0, i * 10);
    expect(releaseVelocity(s, 305, out).x).toBeCloseTo(1000, 0);
  });

  test('a finger that stopped before lifting has not flicked', () => {
    const s = makeSampler();
    for (let i = 0; i <= 10; i++) addSample(s, i * 10, 0, i * 10);
    expect(releaseVelocity(s, 400, out)).toEqual({ x: 0, y: 0 });
  });
});
