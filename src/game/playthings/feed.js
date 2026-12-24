/**
 * Feed: food and an animal brought together. The food goes into its mouth in three
 * bites, the animal munches and says "one banana", then "two bananas". Never full.
 */
import { eater, nextCount, validFed, bitesBy, chew, MOUTH, MOUTHFUL, PIZZA_MOUTHFUL, SIZE_AFTER, REACH_MOUTH_MS, MEAL_MS, CHEW_MS } from './feedRules.js';
import { Crumbs } from './feedCrumbs.js';
import { isTopped } from './pizzaRules.js';
import { pizzaParts } from './pizzaArt.js';
import { countPhrase } from './words.js';
import { sizes } from '../systems/DisplayScale.js';

const MEALS_AT_ONCE = 2;   // a third mouthful swallows the first at once

export const createFeed = (play) => {
    const eating = new Map();   // animal -> { t, meals }
    const crumbs = new Crumbs(play.scene);
    const glyph = () => sizes(play.scene).glyph;

    /** The food redrawn as pieces riding on the animal, from where it was to its mouth. */
    function serve(animal, food) {
        const g = glyph();
        const x = (food.x - animal.x) / g, y = (food.y - animal.y) / g;
        const parts = isTopped(food)
            ? pizzaParts(play, food.pizzaToppings)
            : [{ go: play.glyph(food.itemData, food.type), options: { dx: 0, dy: 0, scale: 1 } }];
        const pieces = parts.map(({ go, options }) => ({
            ox: options.dx, oy: options.dy, scale: options.scale,
            att: play.attachments.add(animal, go, { ...options, dx: x + options.dx, dy: y + options.dy, bounds: false })
        })).filter(p => p.att);
        return { pieces, x, y, t: 0, size: 1, start: isTopped(food) ? PIZZA_MOUTHFUL : MOUTHFUL, bites: 0 };
    }

    function finish(meal) {
        for (const p of meal.pieces) play.attachments.remove(p.att);
    }

    function feed(animal, food) {
        const fed = animal.fed = nextCount(animal.fed, food.itemData.emoji);
        const state = eating.get(animal) || { t: 0, meals: [] };
        eating.set(animal, state);
        state.t = 0;
        while (state.meals.length >= MEALS_AT_ONCE) finish(state.meals.shift());
        state.meals.push(serve(animal, food));

        // the real food goes without a trace: the pieces above are what is eaten
        const item = food.itemData;
        food.alpha = 0;
        for (const att of food.attachments || []) att.go.alpha = 0;
        play.absorb(food, animal.x + MOUTH.dx * glyph(), animal.y + MOUTH.dy * glyph());

        animal.lastTouchedTime = Date.now();
        play.say(animal, [countPhrase(fed.n, item, play.words())], { queue: false });
    }

    function stepMeal(animal, meal, delta) {
        meal.t += delta;
        const near = Math.min(1, meal.t / REACH_MOUTH_MS);
        const bites = bitesBy(meal.t);
        if (bites > meal.bites) {
            meal.bites = bites;
            play.cue('munch', animal);
            if (!play.reduced) {
                const g = glyph();
                crumbs.bite(animal.x + MOUTH.dx * g, animal.y + MOUTH.dy * g, g, animal.depth || 0);
            }
        }
        const goal = meal.start * (bites ? SIZE_AFTER[bites - 1] : 1);
        meal.size += (goal - meal.size) * (1 - Math.exp(-delta / 45));
        const cx = meal.x + (MOUTH.dx - meal.x) * near, cy = meal.y + (MOUTH.dy - meal.y) * near;
        for (const p of meal.pieces) {
            p.att.dx = cx + p.ox * meal.size;
            p.att.dy = cy + p.oy * meal.size;
            p.att.scale = p.scale * meal.size;
        }
    }

    function stepEating(animal, state, delta) {
        state.t += delta;
        for (let i = state.meals.length - 1; i >= 0; i--) {
            const meal = state.meals[i];
            stepMeal(animal, meal, delta);
            if (meal.t >= MEAL_MS) {
                finish(meal);
                state.meals.splice(i, 1);
            }
        }
        // the pose is written afresh each frame before this, so squashing never adds up
        const squash = play.reduced ? 0 : chew(state.t);
        if (squash) {
            animal.scaleX *= 1 + squash;
            animal.scaleY *= 1 - squash;
        }
        if (!state.meals.length && state.t >= CHEW_MS) eating.delete(animal);
    }

    function stop(animal) {
        const state = eating.get(animal);
        if (!state) return;
        state.meals.forEach(finish);
        eating.delete(animal);
    }

    return {
        id: 'feed',

        fits: (dragged, target) => eater(dragged.itemData, target.itemData) !== null,

        drop(dragged, target) {
            const who = eater(dragged.itemData, target.itemData);
            if (!who) return false;
            if (who === 'target') feed(target, dragged);
            else feed(dragged, target);
            return true;
        },

        update(time, delta) {
            const dt = Math.min(delta || 0, 100);
            if (eating.size) for (const [animal, state] of eating) stepEating(animal, state, dt);
            if (crumbs.live.length) crumbs.update(dt);
        },

        keeps: (obj) => eating.has(obj),
        removed: (obj) => stop(obj),
        reset() {
            for (const animal of [...eating.keys()]) stop(animal);
            crumbs.clear();
        },

        save: (obj) => (obj.fed ? obj.fed : undefined),
        restore(obj, data) { if (validFed(data)) obj.fed = { food: data.food, n: data.n }; }
    };
};
