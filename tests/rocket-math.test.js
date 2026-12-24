import { countFrom, headingAngle, launchSpeed, exitDistance, descend, flownDistance } from '../src/game/playthings/rocketMath.js';

describe('rocket maths', () => {
    test('counts from the number itself, at most ten, and 0 launches at once', () => {
        expect([0, 1, 5, 10, 11, 9999, -3, NaN].map(countFrom)).toEqual([0, 1, 5, 10, 10, 10, 0, 0]);
    });

    test('the nose points where it travels (the picture leans right by 45 degrees)', () => {
        expect(headingAngle(0, -1)).toBeCloseTo(-45);
        expect(headingAngle(1, -1)).toBeCloseTo(0);
        expect(headingAngle(1, 0)).toBeCloseTo(45);
        expect(headingAngle(-1, 0)).toBeCloseTo(-135);
    });

    test('a throw sets the launch speed, within limits', () => {
        expect(launchSpeed(0, 0)).toBeLessThan(300);
        expect(launchSpeed(100, 0)).toBe(600);
        expect(launchSpeed(0, -1200)).toBe(1200);
        expect(launchSpeed(9000, 0)).toBe(1600);
        expect(flownDistance(100, 1)).toBeGreaterThan(flownDistance(100, 0.5));
    });

    test('it flies until it is off the screen', () => {
        expect(exitDistance(100, 500, 0, -1, 400, 800, 50)).toBe(550);
        expect(exitDistance(100, 500, 1, 0, 400, 800, 50)).toBe(350);
        const d = exitDistance(200, 400, Math.SQRT1_2, -Math.SQRT1_2, 400, 800, 50);
        expect(200 + Math.SQRT1_2 * d).toBeCloseTo(450);
    });

    test('it comes down from where it left to where it was', () => {
        const from = { x: 100, y: -100 }, home = { x: 100, y: 500 }, dir = { x: 0, y: -1 };
        expect(descend(0, from, home, dir, 40, {})).toEqual(from);
        expect(descend(1, from, home, dir, 40, {})).toEqual({ x: expect.closeTo(100), y: expect.closeTo(500) });
        expect(Math.abs(descend(0.5, from, home, dir, 40, {}).x - 100)).toBeGreaterThan(10);
    });
});
