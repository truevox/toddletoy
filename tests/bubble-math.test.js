import {
    radiusLimits, fitRadius, grownRadius, fizzRadius, riseSpeed, popSize, hitRadius,
    segmentHitsCircle, separate, dropCurve, GROW_S, MIN_HIT, BIG_EVERY
} from '../src/game/playthings/bubbleMath.js';

describe('bubble sizes', () => {
    test('about three glyphs across on a tablet, less on a small screen, always on the screen', () => {
        const tablet = radiusLimits(154, 1024, 768);
        expect(tablet.max * 2 / 154).toBeGreaterThan(2.5);
        expect(tablet.max * 2 / 154).toBeLessThanOrEqual(3);
        const phone = radiusLimits(79, 393, 851);
        expect(phone.max * 2).toBeLessThan(393 * 0.6);
        const tiny = radiusLimits(72, 200, 200);
        expect(tiny.max * 2).toBeLessThan(200);
        expect(tiny.start).toBeLessThanOrEqual(tiny.max);
    });

    test('grows from a small ring to the cap and stops there', () => {
        expect(grownRadius(0, 30, 100)).toBe(30);
        expect(grownRadius(1, 30, 100)).toBeGreaterThan(grownRadius(0.5, 30, 100));
        expect(grownRadius(GROW_S, 30, 100)).toBe(100);
        expect(grownRadius(60, 30, 100)).toBe(100);
    });

    test('holds a square glyph and a wide number, never wider than the screen', () => {
        expect(fitRadius(100, 100, 1024, 768)).toBeGreaterThan(50);
        expect(fitRadius(250, 100, 1024, 768)).toBeGreaterThan(125);
        expect(fitRadius(900, 100, 393, 851) * 2).toBeLessThan(393);
    });

    test('most little ones are little, every fourth can hold a thing', () => {
        const fit = fitRadius(100, 100, 1024, 768);
        expect(fizzRadius(1, 100, () => 1)).toBeLessThan(30);
        expect(fizzRadius(BIG_EVERY, 100, () => 0)).toBeGreaterThanOrEqual(fit);
    });
});

describe('bubble movement', () => {
    test('small ones rise faster, and pop higher', () => {
        expect(riseSpeed(15, 100, 800)).toBeGreaterThan(riseSpeed(140, 100, 800));
        expect(popSize(15, 100)).toBeLessThan(popSize(140, 100));
        expect(popSize(1000, 100)).toBe(1);
    });

    test('the touch area is at least 44 px across', () => {
        expect(hitRadius(8)).toBe(MIN_HIT);
        expect(hitRadius(80)).toBe(80);
    });

    test('a fast swipe cannot skip a bubble', () => {
        expect(segmentHitsCircle(0, 100, 500, 100, 250, 110, 20)).toBe(true);
        expect(segmentHitsCircle(0, 100, 500, 100, 250, 130, 20)).toBe(false);
        expect(segmentHitsCircle(0, 100, 100, 100, 250, 100, 20)).toBe(false);
        expect(segmentHitsCircle(5, 5, 5, 5, 10, 5, 20)).toBe(true);
    });

    test('overlapping bubbles drift apart; a fixed one stays; big ones move less', () => {
        const big = { x: 100, y: 100, r: 60 }, small = { x: 120, y: 100, r: 20 };
        let bumps = 0;
        separate([big, small], 0.1, () => bumps++);
        expect(bumps).toBe(1);
        expect(100 - big.x).toBeLessThan(small.x - 120);
        const held = { x: 0, y: 0, r: 50, fixed: true }, free = { x: 0, y: 0, r: 20 };
        for (let i = 0; i < 100; i++) separate([held, free], 0.05);
        expect(held.x).toBe(0);
        expect(Math.hypot(free.x, free.y)).toBeGreaterThan(60);
    });

    test('a popped-out thing falls and bounces once, ending where it should', () => {
        expect(dropCurve(0)).toBe(0);
        expect(dropCurve(0.65)).toBeCloseTo(1);
        expect(dropCurve(0.82)).toBeLessThan(0.85);
        expect(dropCurve(1)).toBeCloseTo(1);
    });
});
