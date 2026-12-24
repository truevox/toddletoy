/**
 * Pizza: the first thing dropped on a slice turns it into a round pizza with that thing
 * on it, where it was dropped. Anything sticks. A tap tells what is on it.
 */
import { pack, isParcel } from './basketParcel.js';
import { isBasket } from './basketRules.js';
import { isPizza, isTopped, placeTopping, clampToPizza, MAX_TOPPINGS } from './pizzaRules.js';
import { pizzaParts } from './pizzaArt.js';
import { listPhrases } from './words.js';
import { sizes } from '../systems/DisplayScale.js';

const REACH = 1.7, CAPTION_PAD = 0.38, TILT = 24, SLIDE_SPEED = 320;

export const createPizza = (play) => {
    const glyph = () => sizes(play.scene).glyph;

    function build(pizza) {
        for (const att of pizza.pizzaParts || []) play.attachments.remove(att);
        play.attachments.hideGlyph(pizza, true);
        pizza.reach = REACH;
        pizza.pizzaParts = pizzaParts(play, pizza.pizzaToppings).map(p => play.attachments.add(pizza, p.go, p.options));
        play.attachments.padCaptions(pizza, CAPTION_PAD);
        pizza.made = true;
    }

    /** The oldest topping goes back to being a thing of its own, sliding off outwards. */
    function slideOff(pizza, old) {
        const d = Math.hypot(old.dx, old.dy);
        const ux = d > 0.05 ? old.dx / d : 1, uy = d > 0.05 ? old.dy / d : 0;
        const out = glyph() * 1.2;
        play.spawn(old.type, old.item, pizza.x + ux * out, pizza.y + uy * out,
            { data: old.play, made: true, vx: ux * SLIDE_SPEED, vy: uy * SLIDE_SPEED });
    }

    return {
        id: 'pizza',

        fits(dragged, target) {
            return isPizza(target) && !isPizza(dragged) && !isBasket(dragged);
        },

        drop(dragged, target) {
            const g = glyph();
            const toppings = target.pizzaToppings || (target.pizzaToppings = []);
            const oldest = toppings.length >= MAX_TOPPINGS ? toppings.shift() : null;
            const spot = placeTopping((dragged.x - target.x) / g, (dragged.y - target.y) / g, toppings);
            toppings.push({ ...pack(play, dragged), ...spot, angle: Math.round((Math.random() - 0.5) * TILT) });
            play.absorb(dragged, target.x + spot.dx * g, target.y + spot.dy * g);
            build(target);
            if (play.scene.keepObjectInBounds) play.scene.keepObjectInBounds(target);
            target.lastTouchedTime = Date.now();
            play.cue('stick', target);
            play.react(target);
            if (oldest) slideOff(target, oldest);
            return true;
        },

        tap(obj) {
            if (!isPizza(obj) || !isTopped(obj)) return false;
            const phrases = listPhrases(obj.pizzaToppings.map(t => t.item), play.words());
            obj.lastTouchedTime = Date.now();
            play.react(obj);
            play.say(obj, phrases.map(p => p.text), {
                queue: false,
                onStep: (i) => {
                    for (const j of phrases[i].indices) play.attachments.hop(obj.pizzaParts?.[j + 1]);
                }
            });
            return true;
        },

        save: (obj) => (isTopped(obj) ? { toppings: obj.pizzaToppings } : undefined),

        restore(obj, data) {
            if (!isPizza(obj) || !Array.isArray(data?.toppings)) return;
            const toppings = data.toppings.filter(isParcel).slice(-MAX_TOPPINGS)
                .map(t => ({ ...t, ...clampToPizza(t.dx, t.dy), angle: Number.isFinite(t.angle) ? t.angle : 0 }));
            if (!toppings.length) return;
            obj.pizzaToppings = toppings;
            build(obj);
        }
    };
};
