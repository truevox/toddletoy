import { loopFor, makeLoop } from '../src/game/playthings/paradePath.js';
import { formation, insertIndex, pace, freePlace, MARCH_MS, EASE_OUT_MS } from '../src/game/playthings/paradeRules.js';

describe('the parade loop', () => {
    const loop = makeLoop({ left: 50, right: 350, top: 100, bottom: 600, r: 80 });

    test('it is closed, continuous and stays inside its rectangle', () => {
        const a = {}, b = {};
        loop.at(0, a);
        for (let s = 2; s <= loop.length; s += 2) {
            loop.at(s, b);
            expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(2.01);
            expect(b.x).toBeGreaterThan(49.9); expect(b.x).toBeLessThan(350.1);
            expect(b.y).toBeGreaterThan(99.9); expect(b.y).toBeLessThan(600.1);
            expect(Math.hypot(b.tx, b.ty)).toBeCloseTo(1);
            Object.assign(a, b);
        }
        expect(loop.at(loop.length - 0.001, {}).x).toBeCloseTo(loop.at(0, {}).x, 1);
    });

    test('the near edge is walked leftwards, top or bottom', () => {
        for (const y of [150, 700]) {
            const l = loopFor(200, y, 400, 800, 80);
            const p = l.at(l.sNear(200), {});
            expect(p.x).toBeCloseTo(200);
            expect(p.y).toBeCloseTo(y);
            expect(p.tx).toBe(-1);
        }
    });

    test('it keeps clear of the exit button', () => {
        const l = loopFor(200, 20, 393, 851, 79);
        const p = {};
        for (let s = 0; s < l.length; s += 4) {
            l.at(s, p);
            expect(p.x + 40 > 393 - 60 && p.y - 40 < 60).toBe(false);
        }
    });
});

describe('the order of march', () => {
    test('the one on the walking side (left) leads', () => {
        const a = { x: 1 }, b = { x: 5 };
        expect(formation(a, b)).toEqual([a, b]);
        expect(formation(b, a)).toEqual([a, b]);
    });

    test('a newcomer goes ahead of or behind by the side it is let go on', () => {
        expect(insertIndex(1, -20, 0, -1, 0)).toBe(1);
        expect(insertIndex(1, 20, 0, -1, 0)).toBe(2);
        expect(insertIndex(0, 0, -20, 0, -1)).toBe(0);
    });

    test('it walks for a while and eases to a stop', () => {
        expect(pace(0)).toBe(1);
        expect(pace(MARCH_MS)).toBe(1);
        expect(pace(MARCH_MS + EASE_OUT_MS / 2)).toBeCloseTo(0.5);
        expect(pace(MARCH_MS + EASE_OUT_MS)).toBe(0);
    });

    test('a second line finds room on the loop', () => {
        const s = freePlace(500, 3, 100, [{ s: 500, n: 2 }], 2000);
        const mine = [0, 1, 2].map((i) => s - i * 100);
        for (const m of mine) for (const o of [500, 400]) expect(Math.abs(m - o)).toBeGreaterThanOrEqual(98);
    });
});
