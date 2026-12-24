import emojis from '../public/emojis.json';
import { eater, nextCount, validFed, bitesBy, chew, BITE_AT, CHEW_MS, MEAL_MS } from '../src/game/playthings/feedRules.js';
import { RECIPES } from '../src/game/combine/Recipes.js';

const e = (en) => ({ ...emojis.find(x => x.en === en), type: 'emoji' });

describe('who eats what', () => {
    test('food and an animal, either way round', () => {
        expect(eater(e('Banana'), e('Monkey'))).toBe('target');
        expect(eater(e('Monkey'), e('Banana'))).toBe('dragged');
        expect(eater(e('Pizza'), e('Duck'))).toBe('target');
    });

    test('whatever lands on a pizza is not fed', () => {
        expect(eater(e('Duck'), e('Pizza'))).toBeNull();
    });

    test('not the basket, not two animals, not two foods', () => {
        expect(eater(e('Basket'), e('Dog'))).toBeNull();
        expect(eater(e('Dog'), e('Basket'))).toBeNull();
        expect(eater(e('Chicken'), e('Dog'))).toBeNull();
        expect(eater(e('Apple'), e('Banana'))).toBeNull();
    });

    test('a monkey eats its banana: that recipe is gone', () => {
        expect(RECIPES.some(r => r.from.includes('🐵'))).toBe(false);
        expect(RECIPES.some(r => r.from.includes('🐮') && r.from.includes('🍼'))).toBe(true);
    });
});

describe('counting and chewing', () => {
    test('the same food counts up, a different one starts again', () => {
        const one = nextCount(undefined, '🍌');
        const two = nextCount(one, '🍌');
        expect(two.n).toBe(2);
        expect(nextCount(two, '🍎')).toEqual({ food: '🍎', n: 1 });
    });

    test('corrupt saved counts are refused', () => {
        for (const bad of [null, {}, { food: '🍌' }, { food: '🍌', n: 0 }, { food: 1, n: 1 }, { food: '🍌', n: 1.5 }]) {
            expect(validFed(bad)).toBe(false);
        }
    });

    test('three bites, squashing with each, over in about a second', () => {
        expect([0, BITE_AT[0], BITE_AT[1], MEAL_MS].map(bitesBy)).toEqual([0, 1, 2, 3]);
        for (const at of BITE_AT) expect(chew(at)).toBeGreaterThan(0.08);
        expect(chew(0)).toBe(0);
        expect(chew(CHEW_MS)).toBe(0);
    });
});
