import { findFreeSpot } from '../src/game/systems/FreeSpot.js';

// a thing a plaything owns (in the air, tipping) has no body: its place in the list is null
test('a free spot is found past bodies that are not there', () => {
    const ctx = { width: 800, height: 600, margin: 8, keepOut: null };
    const self = { x: 100, y: 100, l: -40, r: 40, t: -40, b: 40 };
    const out = {};
    expect(findFreeSpot(ctx, self, [null, self, { ...self }], 3, out)).toBe(true);
    expect(Math.hypot(out.x - 100, out.y - 100)).toBeGreaterThan(79);
});
