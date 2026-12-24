/** A few emoji pairs that make a surprise. Order never matters. */
import { emojiItem, plain } from './items.js';
import { wordBook } from './WordBook.js';

export const RECIPES = [
    // Ingredients from categories that are on by default
    { from: ['🐔', '🥚'], to: '🐤' },     // chicken + egg = chick
    { from: ['🐮', '🍼'], to: '🥛' },     // cow + baby bottle = milk
    { from: ['🍞', '🧀'], to: '🥪' },     // bread + cheese = sandwich
    { from: ['🍎', '🍞'], to: '🥧' },     // apple + bread = pie
    { from: ['🐵', '🍌'], to: '😍' },     // monkey + banana = heart eyes
    // Need the nature or objects categories (or spelling) to appear
    { from: ['☀️', '🌧️'], to: '🌈' },     // sun + rain = rainbow
    { from: ['🐛', '🍃'], to: '🦋' },     // caterpillar + leaf = butterfly
    { from: ['❄️', '🎩'], to: '⛄' },     // snow + hat = snowman
    { from: ['🐝', '🌸'], to: '🍯' }      // bee + flower = honey
];

export function joinRecipe(dragged, target, ctx) {
    const a = dragged.emoji;
    const b = target.emoji;
    const recipe = RECIPES.find(({ from: [x, y] }) => (x === a && y === b) || (x === b && y === a));
    const entry = recipe && wordBook(ctx).byChar.get(recipe.to);
    if (!entry) return null;
    return {
        kind: 'recipe',
        type: 'emoji',
        item: emojiItem(entry),
        keepTarget: false,
        say: [plain(dragged), plain(target)],
        discovery: { page: 'surprises', key: entry.emoji }
    };
}
