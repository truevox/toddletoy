import { findFreeSpot } from '../src/game/systems/FreeSpot.js';

test('a free spot is found past the gaps left by things a plaything owns', () => {
    const body = (x, y) => ({ x, y, l: -20, r: 20, t: -20, b: 20 });
    const self = body(100, 100), out = {};
    const ctx = { width: 400, height: 400, margin: 8, keepOut: null };
    expect(findFreeSpot(ctx, self, [null, self, body(100, 100)], 3, out)).toBe(true);
    expect(Math.hypot(out.x - 100, out.y - 100)).toBeGreaterThan(40);
});
