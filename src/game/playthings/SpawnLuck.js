/**
 * SpawnLuck - which emoji a tap brings, so that a child actually meets the things that
 * react, and how long those wait to be met. Pure: `random` is passed in.
 */
import { PIZZA, BASKET, ROCKET, isAnimal, isFood } from './kinds.js';

export const TOY_SHARE = 0.25;      // emoji picks that are a pizza, rocket or basket
export const PARTNER_SHARE = 0.5;   // of the rest, while an animal or food waits for the other
export const NUMBER_SHARE = 0.35;   // other taps that become a number while a rocket waits
export const RECENT = 6;            // this many emoji do not come straight back
export const TOY_KEEP_MS = 30000;
export const PARTNER_KEEP_MS = 20000;

const TOYS = [PIZZA, ROCKET, BASKET];
const NUMBER_TYPES = ['smallNumbers', 'largeNumbers'];

const emojiOf = (obj) => obj && obj.itemData && obj.itemData.emoji;
const asEmoji = (entry) => ({ ...entry, type: 'emoji' });
const one = (list, random) => list[Math.floor(random() * list.length)];

/** The kind that would give what is on screen something to do, or null. */
function missingKind(onScreen) {
    const animal = onScreen.some(o => isAnimal(o.itemData || {}));
    const food = onScreen.some(o => isFood(o.itemData || {}));
    if (animal === food) return null;
    return animal ? isFood : isAnimal;
}

/** One of an enabled category drawn by its weight, then one emoji in it. */
function byWeight(available, categories, recent, random) {
    const fresh = available.filter(e => !recent.includes(e.emoji));
    const from = fresh.length ? fresh : available;
    const pools = Object.entries(categories)
        .filter(([, c]) => c.enabled && c.weight > 0)
        .map(([name, c]) => ({ weight: c.weight, list: from.filter(e => e.categories.includes(name)) }))
        .filter(p => p.list.length);
    if (!pools.length) {
        // nothing new in any weighted category: rather a repeat than one the parent did not want
        return recent.length ? byWeight(available, categories, [], random) : one(from, random);
    }
    let roll = random() * pools.reduce((sum, p) => sum + p.weight, 0);
    const pool = pools.find(p => (roll -= p.weight) <= 0) || pools[pools.length - 1];
    return one(pool.list, random);
}

/**
 * @param {{emojis:Object[], categories?:Object, onScreen?:Object[], recent?:string[],
 *          playthings?:boolean, random?:Function}} options
 * @returns {Object} an entry of `emojis`
 */
export function pickEmoji({ emojis, categories = {}, onScreen = [], recent = [], playthings = false, random = Math.random }) {
    const enabled = Object.keys(categories).filter(name => categories[name].enabled);
    let available = enabled.length ? emojis.filter(e => e.categories?.some(c => enabled.includes(c))) : emojis;
    if (!available.length) available = emojis;

    if (playthings) {
        const shown = new Set(onScreen.map(emojiOf));
        const toys = available.filter(e => TOYS.includes(e.emoji) && !shown.has(e.emoji));
        if (toys.length && random() < TOY_SHARE) return one(toys, random);

        const kind = missingKind(onScreen);
        const partners = kind ? available.filter(e => !recent.includes(e.emoji) && !shown.has(e.emoji) && kind(asEmoji(e))) : [];
        if (partners.length && random() < PARTNER_SHARE) return one(partners, random);
    }
    return byWeight(available, categories, recent, random);
}

/** A waiting rocket wants a number: the spawn type, perhaps changed into a small one. */
export function rocketNumber(spawnType, { onScreen = [], playthings = false, numbers = false, random = Math.random }) {
    if (!playthings || !numbers || NUMBER_TYPES.includes(spawnType)) return spawnType;
    const waiting = onScreen.some(o => emojiOf(o) === ROCKET) && !onScreen.some(o => o.type === 'number');
    return waiting && random() < NUMBER_SHARE ? 'smallNumbers' : spawnType;
}

/** The least time an untouched thing stays because of what it can still do (0: no say). */
export function toyKeepMs(obj, onScreen = []) {
    const item = obj.itemData || {};
    if (TOYS.includes(item.emoji)) return TOY_KEEP_MS;
    const partner = isAnimal(item) ? isFood : isFood(item) ? isAnimal : null;
    return partner && onScreen.some(o => partner(o.itemData || {})) ? PARTNER_KEEP_MS : 0;
}
