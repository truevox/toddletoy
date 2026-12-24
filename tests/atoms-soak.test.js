/**
 * @jest-environment jsdom
 */
import { AtomsToy } from '../src/toys/atoms/AtomsToy.js';
import { VALENCE } from '../src/toys/atoms/rules.js';

/** 2,000 random grabs, drags and releases with up to three fingers at once. */
describe.each([[393, 851], [1024, 768]])('atoms soak %sx%s', (W, H) => {
  let origGetContext;
  beforeEach(() => {
    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = () => null;
    window.innerWidth = W; window.innerHeight = H;
    window.requestAnimationFrame = () => 1;
    window.cancelAnimationFrame = () => {};
  });
  afterEach(() => { HTMLCanvasElement.prototype.getContext = origGetContext; });

  test('nothing is lost, doubled up or over-handed', () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const toy = new AtomsToy({ navigate() {} }, null);
    toy.show();
    const L = toy.layout, world = toy.world;
    const down = new Set(), seen = { clasp: 0, break: 0, complete: 0 };
    const bad = [];
    let gestures = 0, t = 0;

    for (let step = 0; gestures < 2000; step++) {
      const id = 1 + Math.floor(rand() * 3), what = rand();
      t += 16;
      if (!down.has(id)) {
        // Mostly on a ball (to build things), else on the tray or anywhere.
        const atoms = [...world.bodies.values()];
        const target = what < 0.55 && atoms.length ? atoms[Math.floor(rand() * atoms.length)]
          : what < 0.9 ? L.tray[Math.floor(rand() * 4)] : { x: rand() * W, y: rand() * H };
        toy._down(id, target.x, target.y, t);
        down.add(id); gestures++;
      } else if (what < 0.75) {
        // Towards another ball, or anywhere including off the screen.
        const atoms = [...world.bodies.values()];
        const to = rand() < 0.6 && atoms.length ? atoms[Math.floor(rand() * atoms.length)]
          : { x: rand() * W * 1.4 - W * 0.2, y: rand() * H * 1.4 - H * 0.2 };
        const p = toy.pointers.get(id);
        if (p) {
          const b = world.bodies.get(p.id);
          if (b) {
            const k = rand() < 0.1 ? 1 : 0.35;
            toy._move(id, b.hx + (to.x + L.r * 2.5 - b.hx) * k, b.hy + (to.y - b.hy) * k);
          }
        }
      } else {
        toy._up(id, t + (rand() < 0.3 ? 0 : 1000), rand() < 0.1);
        down.delete(id);
      }
      for (const e of world.step(rand() < 0.05 ? 1 / 10 : 1 / 30 - rand() / 50)) seen[e.type]++;

      for (const b of world.bodies.values()) {
        const k = L.bounds;
        if (!(b.x >= k.left - 0.01 && b.x <= k.right + 0.01 && b.y >= k.top - 0.01 && b.y <= k.bottom + 0.01)) {
          bad.push(`step ${step}: atom ${b.id} at ${b.x},${b.y}`);
        }
      }
      for (const a of world.graph.atoms.values()) {
        const holds = [...a.bonds.values()].reduce((s, o) => s + o, 0);
        if (holds > VALENCE[a.el]) bad.push(`step ${step}: ${a.el} holds ${holds}`);
      }
      expect(bad).toEqual([]);
      expect(world.count).toBeLessThanOrEqual(24);
    }
    // The run really did exercise joining and pulling apart.
    expect(seen.clasp).toBeGreaterThan(50);
    expect(seen.break).toBeGreaterThan(10);
    expect(seen.complete).toBeGreaterThan(10);
    for (const id of [1, 2, 3]) toy._up(id, t, true);
    expect([...world.bodies.values()].some(b => b.held)).toBe(false);
    toy.destroy();
  });
});
