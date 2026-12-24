import { computeLayout, ballRadius, trayHit, SOFT_LIMIT } from '../src/toys/atoms/layout.js';
import { World } from '../src/toys/atoms/world.js';
import { restLength, idealAngle } from '../src/toys/atoms/physics.js';

const SIZES = [[393, 851], [851, 393], [1024, 768]];

function run(world, seconds, hz = 60, each = null) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / hz) {
    each?.(Math.min(1, (t + 1 / hz) / seconds));
    events.push(...world.step(1 / hz).map(e => ({ ...e })));
  }
  return events;
}

/** Drag atom `id` with finger `p` to (x, y) over `seconds`. */
function move(world, p, id, x, y, seconds = 1, hz = 60) {
  if (world.hands.get(p) !== id) world.grab(p, id);
  const b = world.bodies.get(id), sx = b.x, sy = b.y;
  return run(world, seconds, hz, k => world.drag(p, sx + (x - sx) * k, sy + (y - sy) * k));
}

const holds = world => [...world.graph.atoms.values()].reduce((s, a) => s + a.bonds.size, 0) / 2;
const dist = (w, a, b) => Math.hypot(w.bodies.get(a).x - w.bodies.get(b).x, w.bodies.get(a).y - w.bodies.get(b).y);

function water(w, L) {
  const y = L.trayTop / 2;
  const o = w.add('O', L.w / 2, y);
  const h1 = w.add('H', L.w / 2 - L.r * 5, y);
  const h2 = w.add('H', L.w / 2 + L.r * 5, y);
  const ev = [];
  ev.push(...move(w, 1, h1, L.w / 2 - L.r * 2.5, y, 0.8));
  w.release(1);
  ev.push(...move(w, 1, h2, w.bodies.get(o).x + L.r * 2.5, w.bodies.get(o).y, 0.8));
  w.release(1);
  ev.push(...run(w, 2));
  return { o, h1, h2, ev };
}

describe('layout', () => {
  test.each(SIZES)('%sx%s: tray inside the screen, atoms stay above it', (W, H) => {
    const L = computeLayout(W, H);
    expect(L.r).toBe(ballRadius(W, H));
    L.tray.forEach((t, i) => {
      expect(t.x - t.r).toBeGreaterThanOrEqual(0);
      expect(t.x + t.r).toBeLessThanOrEqual(W);
      expect(t.y + t.r).toBeLessThanOrEqual(H);
      expect(trayHit(L, t.x, t.y)).toBe(i);
    });
    expect(L.bounds.bottom + L.r).toBeLessThan(L.trayTop);
    expect(trayHit(L, W / 2, 100)).toBe(-1);
  });
});

describe('moving atoms', () => {
  test.each(SIZES)('%sx%s: two hydrogens brought together clasp once', (W, H) => {
    const L = computeLayout(W, H), w = new World(L);
    const y = L.trayTop / 2;
    const a = w.add('H', W / 3, y), b = w.add('H', W / 3 + L.r * 6, y);
    const ev = move(w, 1, a, W / 3 + L.r * 4, y, 0.8);
    ev.push(...run(w, 0.6));
    expect(ev.filter(e => e.type === 'clasp')).toHaveLength(1);
    expect(ev.filter(e => e.type === 'complete').map(e => e.key)).toEqual(['h2']);
    w.release(1);
    run(w, 3);
    expect(Math.abs(dist(w, a, b) - restLength(L.r, 1))).toBeLessThan(2);
  });

  test.each([30, 60, 144])('water settles into a calm bent shape at %i Hz', hz => {
    const L = computeLayout(1024, 768), w = new World(L);
    const { o, h1, h2 } = water(w, L);
    run(w, 3, hz);
    const O = w.bodies.get(o), A = w.bodies.get(h1), B = w.bodies.get(h2);
    const cos = ((A.x - O.x) * (B.x - O.x) + (A.y - O.y) * (B.y - O.y)) / (dist(w, o, h1) * dist(w, o, h2));
    expect(Math.abs(Math.acos(cos) - idealAngle('O', 2))).toBeLessThan(0.15);
    for (const b of w.bodies.values()) expect(Math.hypot(b.vx, b.vy)).toBeLessThan(3);
  });

  test.each(SIZES)('%sx%s: a gentle drag takes the whole molecule, a yank pulls it apart', (W, H) => {
    const L = computeLayout(W, H), w = new World(L);
    const { o, h1, h2 } = water(w, L);
    expect(holds(w)).toBe(2);
    const k = L.bounds;
    move(w, 1, o, k.left + L.r * 3, k.bottom - L.r, 2);
    run(w, 1);
    expect(holds(w)).toBe(2);
    expect(dist(w, o, h1)).toBeLessThan(L.r * 3.2);
    expect(dist(w, o, h2)).toBeLessThan(L.r * 3.2);
    w.release(1);
    const x = w.bodies.get(h1).x > W / 2 ? k.left : k.right;
    const ev = move(w, 1, h1, x, k.top, 0.12);
    ev.push(...run(w, 0.5));
    expect(ev.some(e => e.type === 'break')).toBe(true);
    expect(w.graph.atoms.get(h1).bonds.size).toBe(0);
  });

  test('two fingers pull a molecule apart, however slowly', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const a = w.add('O', 450, 300), b = w.add('O', 450 + L.r * 5, 300);
    move(w, 1, a, 450 + L.r * 3, 300, 0.6);
    w.release(1);
    expect(holds(w)).toBe(1);
    run(w, 1);
    w.grab(1, a); w.grab(2, b);
    const ax = w.bodies.get(a).x, bx = w.bodies.get(b).x, dir = Math.sign(bx - ax);
    run(w, 2, 60, k => {
      w.drag(1, ax - dir * 250 * k, 300);
      w.drag(2, bx + dir * 250 * k, 300);
    });
    expect(holds(w)).toBe(0);
  });

  test('atoms stay on screen, above the tray and out from under Back', () => {
    const L = computeLayout(393, 851), w = new World(L);
    for (let i = 0; i < 12; i++) w.add('HONC'[i % 4], 20, 20);
    const id = w.add('H', 200, 200);
    move(w, 1, id, -500, 5000, 0.5);
    run(w, 2);
    for (const b of w.bodies.values()) {
      expect(b.x).toBeGreaterThanOrEqual(L.bounds.left - 0.01);
      expect(b.x).toBeLessThanOrEqual(L.bounds.right + 0.01);
      expect(b.y).toBeLessThanOrEqual(L.bounds.bottom + 0.01);
      expect(b.x < L.back.w && b.y < L.back.h - 0.01).toBe(false);
    }
  });

  test('soft limit: the oldest loose atom drifts away', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const first = w.add('H', 100, 300);
    for (let i = 0; i < SOFT_LIMIT + 4; i++) w.add('C', 100 + (i % 8) * 90, 100 + (i % 3) * 120);
    expect(w.count).toBe(SOFT_LIMIT);
    expect(w.bodies.has(first)).toBe(false);
    expect(w.leaving.length).toBeGreaterThan(0);
    run(w, 2);
    expect(w.leaving).toHaveLength(0);
  });

  test.each([30, 144])('24 atoms jostling stay finite and settle at %i Hz', hz => {
    const L = computeLayout(393, 851), w = new World(L);
    for (let i = 0; i < 24; i++) w.add('HONC'[i % 4], 60 + (i % 5) * 2, 200 + (i % 7) * 2);
    let k = 0;
    for (const id of [...w.bodies.keys()]) {
      if (!w.bodies.has(id)) continue;
      move(w, 1, id, 100 + (k % 5) * 50, 150 + (k % 6) * 90, 0.3, hz);
      w.release(1);
      k++;
    }
    run(w, 6, hz);
    for (const b of w.bodies.values()) {
      expect(Number.isFinite(b.x + b.y)).toBe(true);
      expect(Math.hypot(b.vx, b.vy)).toBeLessThan(L.r * 2);
    }
  });

  test('a press without moving joins nothing', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const a = w.add('H', 400, 300); w.add('H', 400 + L.r * 3, 300);
    w.grab(1, a);
    run(w, 1);
    expect(holds(w)).toBe(0);
  });

  test('nothing clasps unless a finger is holding one of them', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    w.add('H', 400, 300); w.add('H', 410, 300);
    run(w, 1);
    expect(holds(w)).toBe(0);
  });
});

describe('balloons and the soft limit', () => {
  test('a floated molecule rises for a few seconds, then stops rising', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const id = w.add('H', 500, L.bounds.bottom);
    w.float([id], 9, 1);
    run(w, 1.2);
    const up = w.bodies.get(id).y;
    expect(up).toBeLessThan(L.bounds.bottom - L.r);
    run(w, 2);
    expect(Math.abs(w.bodies.get(id).y - up)).toBeLessThan(L.r);
  });

  test('even with a finger on the only molecule, the limit holds', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const ids = [];
    for (let i = 0; i < SOFT_LIMIT; i++) ids.push(w.add('C', 80 + (i % 8) * 110, 100 + Math.floor(i / 8) * 150));
    for (let i = 1; i < SOFT_LIMIT; i++) {
      w.graph.atoms.get(ids[i - 1]).bonds.set(ids[i], 1);
      w.graph.atoms.get(ids[i]).bonds.set(ids[i - 1], 1);
    }
    w.graph.version++;
    w.grab(1, ids[0]);
    w.add('H', 500, 400);
    expect(w.count).toBe(SOFT_LIMIT);
    expect(w.bodies.has(ids[0])).toBe(true);
  });

  test('a molecule drifting off takes its celebration with it', () => {
    const L = computeLayout(1024, 768), w = new World(L);
    const ids = [];
    for (let i = 0; i < SOFT_LIMIT; i++) ids.push(w.add('H', 80 + (i % 8) * 110, 100 + Math.floor(i / 8) * 150));
    for (let i = 0; i < SOFT_LIMIT; i += 2) {
      w.graph.atoms.get(ids[i]).bonds.set(ids[i + 1], 1);
      w.graph.atoms.get(ids[i + 1]).bonds.set(ids[i], 1);
    }
    w.graph.version++;
    w._refresh();
    expect(w.done.size).toBe(12);
    w.add('O', 500, 400);
    expect(w.done.size).toBe(11);
  });
});

describe('shapes spread out', () => {
  test.each([[393, 851], [1024, 768]])('%sx%s: no ball of a crowded molecule rests on another', (W, H) => {
    const L = computeLayout(W, H), w = new World(L);
    // Ethanol, dropped in a heap.
    const ids = [...'CCOHHHHHH'].map((el, i) => w.add(el, L.w / 2 + (i % 3) * 5, 200 + (i % 4) * 5));
    for (const [i, j] of [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8]]) {
      w.graph.atoms.get(ids[i]).bonds.set(ids[j], 1);
      w.graph.atoms.get(ids[j]).bonds.set(ids[i], 1);
    }
    w.graph.version++;
    run(w, 5);
    for (const a of ids) for (const b of ids) if (a < b) expect(dist(w, a, b)).toBeGreaterThan(L.r * 2.1);
  });
});
