import emojis from '../public/emojis.json';
import { isAnimal, isFood, BASKET } from '../src/game/playthings/kinds.js';

const item = (emoji) => ({ ...emojis.find(e => e.emoji === emoji), type: 'emoji' });

describe('plaything kinds', () => {
    test('nothing is both animal and food', () => {
        for (const e of emojis) expect(isAnimal(item(e.emoji)) && isFood(item(e.emoji))).toBe(false);
    });
    test('chicken is an animal, banana and pizza are food, a car is neither', () => {
        expect(isAnimal(item('🐔'))).toBe(true);
        expect(isFood(item('🍌'))).toBe(true);
        expect(isFood(item('🍕'))).toBe(true);
        expect(isAnimal(item('🚗')) || isFood(item('🚗'))).toBe(false);
    });
    test('a basket is not food, and letters are nothing', () => {
        expect(isFood({ type: 'emoji', emoji: BASKET, categories: ['objects', 'food'] })).toBe(false);
        expect(isAnimal({ type: 'letter', value: 'A' }) || isFood(null)).toBe(false);
    });
});
