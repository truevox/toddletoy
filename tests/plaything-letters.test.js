// "P" on a pizza is a topping and "B" in a basket goes in; letters match everywhere else.
import emojis from '../public/emojis.json';
import things from '../public/things.json';
import { CombineController } from '../src/game/combine/CombineController.js';
import * as rules from '../src/game/combine/CombineRules.js';
import { isPizza } from '../src/game/playthings/pizzaRules.js';
import { isBasket } from '../src/game/playthings/basketRules.js';

const emoji = (e) => ({ itemData: { ...emojis.find(x => x.emoji === e), type: 'emoji' } });
const letter = (value) => ({ itemData: { value, type: 'letter' } });

function controller(fits) {
    const c = Object.create(CombineController.prototype);
    Object.assign(c, {
        rules, pairs: new WeakMap(),
        context: () => ({ languages: ['en'], emojis, things }),
        scene: { playthings: { owns: () => false, fits } }
    });
    return c;
}
const holders = (dragged, target) => isPizza(target) || isBasket(target) || isBasket(dragged);

describe('letters and the things that hold things', () => {
    const c = controller(holders);

    test.each([['P', '🍕'], ['B', '🧺']])('%s dropped on %s is for the plaything', (l, e) => {
        expect(c.ruleFits(letter(l), emoji(e))).toBe(false);
        expect(c.fits(letter(l), emoji(e))).toBe(true);
    });

    test('a basket dragged onto its letter takes it in too', () => {
        expect(c.ruleFits(emoji('🧺'), letter('B'))).toBe(false);
    });

    test('letter matching elsewhere is unchanged', () => {
        expect(c.ruleFits(letter('D'), emoji('🐶'))).toBe(true);
        expect(c.ruleFits(emoji('🍕'), letter('P'))).toBe(true);
    });

    test('a plaything that is not taking it leaves the match alone', () => {
        expect(controller(() => false).ruleFits(letter('P'), emoji('🍕'))).toBe(true);
    });
});
