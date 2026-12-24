import { findFreeSpot } from '../src/game/systems/FreeSpot.js';

/** Things a plaything owns have no body: SoftPhysics passes null in their place. */
test('the free-spot search skips things without a body', () => {
    const ctx = { width: 800, height: 600, margin: 8, keepOut: null };
    const body = (x, y) => ({ x, y, l: -50, r: 50, t: -50, b: 50 });
    const self = body(400, 300), other = body(400, 300), out = { x: 0, y: 0 };
    expect(findFreeSpot(ctx, self, [null, self, other], 3, out)).toBe(true);
    expect(Math.abs(out.x - 400) + Math.abs(out.y - 300)).toBeGreaterThan(90);
});
