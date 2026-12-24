// A full screen lets go of a loaded basket or a topped pizza last of all.
import { evictionRank } from '../src/game/combine/CombineLuck.js';
import { CombineController } from '../src/game/combine/CombineController.js';

const made = { made: true, itemData: {} };
const basket = { made: true, itemData: {}, basketItems: [{}] };
const pizza = { made: true, itemData: {}, pizzaToppings: [{}] };

describe('eviction rank of things that hold things', () => {
    test('above plain made things', () => {
        for (const full of [basket, pizza]) expect(evictionRank(full, new Set())).toBeGreaterThan(evictionRank(made, new Set()));
        expect(evictionRank({ made: true, itemData: {}, basketItems: [] }, new Set())).toBe(evictionRank(made, new Set()));
    });

    test('also with "Things react" off', () => {
        const off = { enabled: () => false };
        expect(CombineController.prototype.evictionRank.call(off, basket, new Set())).toBeGreaterThan(0);
        expect(CombineController.prototype.evictionRank.call(off, made, new Set())).toBe(0);
    });
});
