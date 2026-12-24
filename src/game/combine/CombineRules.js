/**
 * What happens when one thing is dropped on another. Pure rules (no Phaser, no DOM);
 * see docs/COMBINING.md for the design and the contract.
 */
import { detectKind } from '../speech/labelGrammar.js';
import { joinShapes } from './ColourMix.js';
import { joinNumbers } from './NumberJoin.js';
import { joinLetters, matchLetter } from './LetterJoin.js';
import { joinRecipe } from './Recipes.js';

export { wantedLetters } from './LetterJoin.js';

const SAME_KIND = {
    shape: joinShapes,
    number: joinNumbers,
    letter: joinLetters,
    emoji: joinRecipe
};

/**
 * @param {Object} dragged - itemData of the thing let go
 * @param {Object} target - itemData of the thing under it
 * @param {{languages:string[], emojis:Object[], things:Object}} ctx
 * @param {'left'|'right'} [side] - side of the target the dragged thing was dropped on
 * @returns {Object|null} a Combination, or null when the two do not fit
 */
export function findCombination(dragged, target, ctx, side = 'right') {
    if (!dragged || !target || !ctx) return null;
    const a = dragged.type || detectKind(dragged);
    const b = target.type || detectKind(target);
    if (a === b) return SAME_KIND[a] ? SAME_KIND[a](dragged, target, ctx, side) : null;
    if (a === 'letter' && b === 'emoji') return matchLetter(dragged, target, ctx);
    if (a === 'emoji' && b === 'letter') return matchLetter(target, dragged, ctx);
    return null;
}
