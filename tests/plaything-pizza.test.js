import { placeTopping, clampToPizza, isPizza, isTopped, MAX_TOPPINGS, PLACE_RADIUS, TOPPING_SCALE } from '../src/game/playthings/pizzaRules.js';

const apart = (list) => list.flatMap((a, i) => list.slice(i + 1).map(b => Math.hypot(a.dx - b.dx, a.dy - b.dy)));

describe('pizza toppings', () => {
    test('stay where they were dropped', () => {
        expect(placeTopping(0.2, -0.3, [])).toEqual({ dx: 0.2, dy: -0.3 });
    });

    test('are pulled onto the pizza when dropped at its edge or off it', () => {
        const p = placeTopping(2, 0, []);
        expect(p.dx).toBeCloseTo(PLACE_RADIUS);
        expect(clampToPizza(NaN, undefined)).toEqual({ dx: 0, dy: 0 });
    });

    test('eight dropped on the very same spot can all still be seen', () => {
        const list = [];
        for (let i = 0; i < MAX_TOPPINGS; i++) list.push(placeTopping(0.1, 0.1, list));
        expect(Math.min(...apart(list))).toBeGreaterThan(TOPPING_SCALE * 0.75);
        for (const p of list) expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(PLACE_RADIUS + 1e-9);
    });

    test('only a pizza is a pizza, and only a topped one is topped', () => {
        const pizza = { itemData: { type: 'emoji', emoji: '🍕' } };
        expect(isPizza(pizza)).toBe(true);
        expect(isPizza({ itemData: { type: 'letter', value: 'P' } })).toBe(false);
        expect(isTopped(pizza)).toBe(false);
        expect(isTopped({ ...pizza, pizzaToppings: [{}] })).toBe(true);
    });
});
