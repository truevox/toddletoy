/**
 * Basket: anything dropped in it (or the basket dropped on a thing) goes in, counted
 * aloud; a tap tips it and everything tumbles out as real things again.
 */
import { pack, isParcel } from './basketParcel.js';
import { isTopped } from './pizzaRules.js';
import { MAX_ITEMS, PEEKS, PEEK_SCALE, isBasket, peekSpots, landingSpot, arcPoint } from './basketRules.js';
import { numberWord } from './words.js';
import { sizes, viewSize } from '../systems/DisplayScale.js';

const FIRST_MS = 220, EVERY_MS = 170, RIGHTING_MS = 260, FLIGHT_MS = 420;
const TIP_DEGREES = 70, MOUTH = 0.2;

export const createBasket = (play) => {
    const tips = new Map();     // basket -> { t, poured, side, angle }
    const flights = new Map();  // thing in the air -> arc
    const glyph = () => sizes(play.scene).glyph;

    function show(basket) {
        for (const att of basket.basketPeeks || []) play.attachments.remove(att);
        const top = (basket.basketItems || []).slice(-PEEKS);
        const spots = peekSpots(top.length);
        basket.basketPeeks = top.map((parcel, i) => {
            const go = play.glyph(parcel.item, parcel.type);
            const wide = go.width > 0 && go.height > 0 ? go.width / go.height : 1;
            const scale = Math.min(PEEK_SCALE, PEEK_SCALE * 1.25 / wide);
            return play.attachments.add(basket, go, { ...spots[i], scale, behind: true });
        });
    }

    function putIn(basket, thing) {
        const items = basket.basketItems || (basket.basketItems = []);
        items.push(pack(play, thing));
        play.absorb(thing, basket.x, basket.y - glyph() * MOUTH);
        show(basket);
        basket.made = true;
        basket.lastTouchedTime = Date.now();
        play.cue('plop', basket);
        play.react(basket);
        play.say(basket, [numberWord(items.length, play.words())], { queue: false });
    }

    /** Full: it hops off again. */
    function bounce(basket, thing) {
        const side = thing.x < basket.x ? -1 : 1;
        const physics = play.scene.softPhysics;
        if (physics && !play.reduced) physics.fling(thing, side * 650, -300);
        else {
            play.moveTo(thing, basket.x + side * glyph() * 1.2, thing.y);
            play.scene.keepObjectInBounds(thing);
        }
        play.cue('stick', basket);
        play.react(basket);
    }

    function pour(basket, tip) {
        const parcel = basket.basketItems.pop();
        show(basket);
        const g = glyph();
        const { width, height } = viewSize(play.scene);
        const spot = landingSpot(tip.poured++, basket.x, basket.y, g, width, height);
        tip.side = spot.side;
        const obj = play.spawn(parcel.type, parcel.item, basket.x, basket.y - g * MOUTH, { data: parcel.play, made: true });
        if (!obj) return;
        if (play.reduced || tip.instant) {
            play.moveTo(obj, spot.x, spot.y);
            play.scene.keepObjectInBounds(obj);
            play.save();
            return;
        }
        const x0 = obj.x, y0 = obj.y;
        flights.set(obj, { t: 0, x0, y0, x1: spot.x, y1: spot.y, lift: Math.min(g * 0.9, Math.max(0, y0 - g * 0.5)) });
    }

    function stepTip(basket, tip, delta) {
        tip.t += delta;
        const left = basket.basketItems?.length || 0;
        if (left && tip.t >= FIRST_MS + tip.poured * EVERY_MS) {
            pour(basket, tip);
            if (!basket.basketItems.length) tip.emptiedAt = tip.t;
        }
        const righting = tip.emptiedAt !== undefined && tip.t > tip.emptiedAt + EVERY_MS;
        tip.angle += ((righting ? 0 : tip.side * TIP_DEGREES) - tip.angle) * (1 - Math.exp(-delta / 60));
        if (!play.reduced) basket.angle = tip.angle;
        if (tip.emptiedAt !== undefined && tip.t > tip.emptiedAt + EVERY_MS + RIGHTING_MS) {
            tips.delete(basket);
            basket.angle = 0;
            play.save();
        }
    }

    function stepFlight(obj, f, delta) {
        f.t += delta;
        const u = Math.min(1, f.t / FLIGHT_MS);
        const p = arcPoint(u, f.x0, f.y0, f.x1, f.y1, f.lift);
        play.moveTo(obj, p.x, p.y);
        if (u < 1) return;
        flights.delete(obj);
        play.scene.keepObjectInBounds(obj);
        play.save();
    }

    return {
        id: 'basket',

        fits(dragged, target) {
            if (isBasket(target)) return !isBasket(dragged) && !isTopped(dragged) && !tips.has(target);
            return isBasket(dragged) && !isTopped(target) && !tips.has(dragged) &&
                (dragged.basketItems?.length || 0) < MAX_ITEMS;
        },

        drop(dragged, target) {
            const basket = isBasket(target) ? target : dragged;
            const thing = basket === target ? dragged : target;
            if ((basket.basketItems?.length || 0) >= MAX_ITEMS) bounce(basket, thing);
            else putIn(basket, thing);
            return true;
        },

        tap(obj) {
            if (!isBasket(obj)) return false;
            if (tips.has(obj)) return true;
            if (!obj.basketItems?.length) return false;
            tips.set(obj, { t: 0, poured: 0, side: -1, angle: 0 });
            obj.lastTouchedTime = Date.now();
            play.cue('tumble', obj);
            return true;
        },

        /** Playthings are off (no frames for us): it all comes out at once. */
        spill(obj) {
            if (!isBasket(obj) || !obj.basketItems?.length) return false;
            const tip = { poured: 0, instant: true };
            obj.lastTouchedTime = Date.now();
            play.cue('tumble', obj);
            while (obj.basketItems.length) pour(obj, tip);
            return true;
        },

        /** Picked up mid-pour: what has not fallen out yet stays in. */
        dragStart(obj) { tips.delete(obj); flights.delete(obj); },

        update(time, delta) {
            const dt = Math.min(delta || 0, 100);
            if (tips.size) for (const [basket, tip] of tips) stepTip(basket, tip, dt);
            if (flights.size) for (const [obj, f] of flights) stepFlight(obj, f, dt);
        },

        owns: (obj) => flights.has(obj) || tips.has(obj),
        removed(obj) { tips.delete(obj); flights.delete(obj); },
        reset() { tips.clear(); flights.clear(); },

        save: (obj) => (obj.basketItems?.length ? { items: obj.basketItems } : undefined),

        restore(obj, data) {
            if (!isBasket(obj) || !Array.isArray(data?.items)) return;
            obj.basketItems = data.items.filter(isParcel).slice(0, MAX_ITEMS);
            if (obj.basketItems.length) obj.made = true;
            show(obj);
        }
    };
};
