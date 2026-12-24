/** What a thing is, for every plaything module: one answer, so they never disagree. Pure. */
export const PIZZA = '🍕', BASKET = '🧺', ROCKET = '🚀';

const isEmoji = (item) => !!item && item.type === 'emoji';
const inCategory = (item, name) => Array.isArray(item.categories) && item.categories.includes(name);

/** Chicken and crab are animals first, never food. */
export const isAnimal = (item) => isEmoji(item) && inCategory(item, 'animals');

/** Things an animal eats. The basket sits in the food category only so that it turns up by default. */
export const isFood = (item) => isEmoji(item) && item.emoji !== BASKET && inCategory(item, 'food') && !isAnimal(item);
