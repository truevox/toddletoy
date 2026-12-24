/** Who eats what, the count, and the shape of a meal. Pure; distances in glyph heights. */
import { isAnimal, isFood, PIZZA } from './kinds.js';

export const BITE_AT = [200, 500, 800];  // ms after the food arrives
export const SIZE_AFTER = [0.72, 0.45, 0];
export const MOUTHFUL = 0.68;            // how small food gets on its way in, so the face stays in sight
export const PIZZA_MOUTHFUL = 0.46;
export const REACH_MOUTH_MS = 170;
export const MEAL_MS = 900;
export const CHEW_MS = 1150;
export const MOUTH = { dx: 0, dy: 0.27 };

/**
 * Food dropped on an animal, or an animal dropped on food. A pizza underneath is the
 * exception: whatever lands on it is a topping.
 * @returns {'target'|'dragged'|null} which of the two is the animal
 */
export function eater(dragged, target) {
    if (isFood(dragged) && isAnimal(target)) return 'target';
    if (isAnimal(dragged) && isFood(target) && target.emoji !== PIZZA) return 'dragged';
    return null;
}

/** The same food again counts up; a different one starts again at one. */
export function nextCount(fed, food) {
    return { food, n: fed && fed.food === food ? fed.n + 1 : 1 };
}

export const validFed = (data) => !!data && typeof data.food === 'string' && Number.isInteger(data.n) && data.n > 0;

/** How many bites have been taken after `t` ms. */
export const bitesBy = (t) => BITE_AT.reduce((n, at) => n + (t >= at ? 1 : 0), 0);

/** How squashed the chewing animal is at `t` ms: most just as each bite goes in, then easing off. */
export function chew(t) {
    if (t < BITE_AT[0] - 60 || t >= CHEW_MS) return 0;
    const wave = Math.cos(2 * Math.PI * (t - BITE_AT[0]) / (BITE_AT[1] - BITE_AT[0]));
    return 0.13 * Math.max(0, wave) * Math.min(1, (CHEW_MS - t) / 200);
}
