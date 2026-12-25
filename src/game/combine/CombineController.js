/**
 * CombineController (scene.combine) - drag one thing onto another and, if the rules
 * say they fit, they become something new.
 *
 *  offer:  while an object is truly dragged, fitting neighbours it is about to touch are
 *          held still (SoftPhysics treats them as fixed, so none is shoved out of reach)
 *          and the nearest one glows.
 *  commit: SoftPhysics.release asks tryCombine(); a slow, uncancelled drop with the
 *          glyphs overlapping combines, all in one synchronous step.
 * The rules themselves (CombineRules.js) are pure and know nothing of this.
 */
import * as defaultRules from './CombineRules.js';
import { penetration, ENGAGE_GAP } from '../systems/Separation.js';
import { isDragged } from '../input/dragAccess.js';
import { toColorInt } from '../systems/EffectColors.js';
import { glyphDistance, glyphHeight, COMBINE_REACH } from './GlyphBox.js';
import { OfferHalo } from './OfferHalo.js';
import { setCaptionAlpha, collectDisplayObjects } from '../systems/motion/CaptionFade.js';
import * as luck from './CombineLuck.js';
import { isPizza } from '../playthings/pizzaRules.js';
import { isBasket } from '../playthings/basketRules.js';

const ENTER_GAP = ENGAGE_GAP + 6;   // bodies this close would start pushing: offer
const HOLD_GAP = ENGAGE_GAP + 26;   // ... and keep offering until this far apart
const SWITCH_AT = 0.7;              // another target must be this much nearer to take over
const MIN_TRAVEL = 0.3;             // of a glyph: less finger travel than this is not a drop
const A = { x: 0, y: 0, l: 0, r: 0, t: 0, b: 0 }, B = { x: 0, y: 0, l: 0, r: 0, t: 0, b: 0 };

function load(out, obj) {
    const s = obj.__soft;
    out.x = obj.x; out.y = obj.y; out.l = s.l; out.r = s.r; out.t = s.t; out.b = s.b;
    return out;
}

/** Are the two bodies closer than `gap`? */
function near(a, b, gap) {
    if (!a.__soft || !b.__soft) return false;
    load(A, a); load(B, b);
    return penetration(A, B, true) > -gap && penetration(A, B, false) > -gap;
}

/** What went into it, in reading order: a word shows its letters, a letter match just the letter. */
function partsOf(dragged, target, found) {
    if (found.kind === 'word' || found.kind === 'match') return found.say;
    return (dragged.x < target.x ? [dragged, target] : [target, dragged]).map(o => o.itemData);
}

export class CombineController {
    constructor(scene, { rules = defaultRules, random = Math.random } = {}) {
        this.scene = scene;
        this.rules = rules;
        this.random = random;
        this.offers = new Map();      // dragged object -> { target, halo }
        this.brushed = new Set();     // other fitting things in touching distance this tick
        this.pairs = new WeakMap();   // itemData -> WeakMap(itemData -> fits)
        this.ctx = null;
        this.codes = [];
        const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        this.reduced = !!(mq && mq.matches);
        if (scene.events && scene.events.once) scene.events.once('shutdown', () => this.reset());
    }

    /** The parent's switch, read live so it applies to the next play; never in grid mode. */
    enabled() {
        const cm = this.scene.configManager;
        const adv = cm && cm.config && cm.config.advanced;
        if (adv && adv.combining && adv.combining.enabled === false) return false;
        return !(this.scene.gridMode && this.scene.gridMode.enabled);
    }

    /** Rules context; rebuilt (and the pair cache dropped) only when the languages or data change. */
    context() {
        const cm = this.scene.configManager;
        const list = (cm && cm.config && cm.config.languages && cm.config.languages.enabled) || [];
        const c = this.ctx;
        let same = !!c && c.emojis === this.scene.emojiData && c.things === this.scene.thingsData && list.length === this.codes.length;
        for (let i = 0; same && i < list.length; i++) same = list[i].code === this.codes[i];
        if (same) return c;
        this.codes = list.map(l => l.code);
        this.pairs = new WeakMap();
        this.ctx = { languages: this.codes.length ? this.codes.slice() : ['en'], emojis: this.scene.emojiData, things: this.scene.thingsData };
        return this.ctx;
    }

    combination(dragged, target, side) {
        return this.rules.findCombination(dragged.itemData, target.itemData, this.context(), side) || null;
    }

    /** A combining rule, or a plaything module (asked every time: it may depend on state). */
    fits(dragged, target) {
        return this.ruleFits(dragged, target) || !!this.scene.playthings?.fits(dragged, target);
    }

    ruleFits(dragged, target) {
        if (this.scene.playthings?.owns(target) || this.scene.playthings?.owns(dragged)) return false;
        const a = dragged.itemData, b = target.itemData;
        if (!a || !b) return false;
        this.context(); // may drop the cache
        let row = this.pairs.get(a);
        if (!row) this.pairs.set(a, row = new WeakMap());
        let hit = row.get(b);
        if (hit === undefined) {
            hit = !!(this.combination(dragged, target, 'right') || this.combination(dragged, target, 'left'));
            row.set(b, hit);
        }
        return hit && !this.heldInstead(dragged, target);
    }

    /** On a pizza or in a basket a letter is one more thing to hold, not a match. */
    heldInstead(dragged, target) {
        const a = dragged.itemData, b = target.itemData;
        const holder = a.type === 'letter' ? isPizza(target) || isBasket(target) : b.type === 'letter' && isBasket(dragged);
        return holder && !!this.scene.playthings?.fits(dragged, target);
    }

    // ---- offers ---------------------------------------------------------------------

    /** Is this object standing still because it is offered to a finger? */
    holds(obj) {
        if (this.brushed.has(obj)) return true;
        for (const offer of this.offers.values()) if (offer.target === obj) return true;
        return false;
    }

    offeredTo(obj) {
        const offer = this.offers.get(obj);
        return offer ? offer.target : null;
    }

    available(obj, dragged) {
        if (!obj || obj === dragged || obj.active === false || isDragged(this.scene, obj)) return false;
        const s = obj.__soft;
        if (s && (s.vx !== 0 || s.vy !== 0)) return false; // gliding
        const mm = this.scene.movementManager;
        if (mm && mm.hasMovingObject && mm.hasMovingObject(obj.id)) return false;
        for (const [d, offer] of this.offers) if (offer.target === obj && d !== dragged) return false;
        const play = this.scene.playthings;
        if (play && play.owns(obj) && !play.targetable(obj)) return false;
        return true;
    }

    /** Call once per tick, before SoftPhysics. */
    update(time, delta) {
        const scene = this.scene;
        const reg = scene.pointerRegistry;
        const on = this.enabled() && !!reg;
        this.brushed.clear();
        for (const [dragged, offer] of this.offers) {
            if (!on || !this.isPickedUp(dragged) || dragged.active === false) this.withdraw(dragged);
            else offer.halo.update(delta);
        }
        if (!on) return;
        for (const rec of reg.records.values()) {
            if (rec.obj && rec.pickedUp && rec.obj.active !== false) this.choose(rec.obj);
        }
    }

    isPickedUp(obj) {
        const reg = this.scene.pointerRegistry;
        if (!reg) return false;
        for (const rec of reg.records.values()) if (rec.obj === obj) return !!rec.pickedUp;
        return false;
    }

    choose(dragged) {
        const current = this.offers.get(dragged);
        let keep = null, keepDist = Infinity;
        if (current && this.available(current.target, dragged) && this.scene.objects.indexOf(current.target) !== -1 &&
            near(dragged, current.target, HOLD_GAP)) {
            keep = current.target;
            keepDist = glyphDistance(dragged, keep) * SWITCH_AT;
        }
        let best = keep, bestDist = keepDist;
        const objs = this.scene.objects;
        for (let i = 0; i < objs.length; i++) {
            const o = objs[i];
            if (o === keep || !this.available(o, dragged) || !near(dragged, o, ENTER_GAP)) continue;
            if (!this.fits(dragged, o)) continue;
            this.brushed.add(o);
            const d = glyphDistance(dragged, o);
            if (d < bestDist) { best = o; bestDist = d; }
        }
        if (current && current.target === best) return;
        if (current) this.withdraw(dragged);
        if (best) this.offer(dragged, best);
    }

    offer(dragged, target) {
        target.offered = true;
        this.offers.set(dragged, { target, halo: new OfferHalo(this.scene, target, this.reduced) });
        this.showOnTop(dragged);
        if (this.scene.softPhysics) this.scene.softPhysics.wake();
    }

    /** The two now overlap: draw the one being carried on top and hush its captions. */
    showOnTop(dragged) {
        const list = this.scene.children;
        if (list && list.bringToTop) for (const part of collectDisplayObjects(dragged)) list.bringToTop(part);
        setCaptionAlpha(dragged, 0);
    }

    withdraw(dragged) {
        const offer = this.offers.get(dragged);
        if (!offer) return;
        this.offers.delete(dragged);
        offer.target.offered = false;
        setCaptionAlpha(dragged, 1);
        offer.halo.destroy();
        if (this.scene.softPhysics) this.scene.softPhysics.wake();
    }

    objectRemoved(obj) {
        this.brushed.delete(obj);
        for (const [dragged, offer] of this.offers) {
            if (dragged === obj || offer.target === obj) this.withdraw(dragged);
        }
    }

    reset() {
        this.brushed.clear();
        for (const dragged of [...this.offers.keys()]) this.withdraw(dragged);
    }

    // ---- commit ---------------------------------------------------------------------

    /** A drag just ended slowly and was not cancelled. True when it combined. */
    tryCombine(dragged) {
        if (!this.enabled() || !dragged || dragged.active === false) return false;
        const scene = this.scene;
        if (scene.objects.indexOf(dragged) === -1) return false;
        const travel = scene.pointerRegistry && scene.pointerRegistry.releaseTravel(dragged);
        if (!(travel >= glyphHeight(dragged) * MIN_TRAVEL)) return false; // a tap or a wiggle, not a drop
        let target = null, best = COMBINE_REACH;
        for (const o of scene.objects) {
            if (!this.available(o, dragged)) continue;
            const d = glyphDistance(dragged, o);
            if (d < best && this.fits(dragged, o)) { target = o; best = d; }
        }
        if (!target) return false;
        const side = dragged.x < target.x ? 'left' : 'right';
        const found = this.ruleFits(dragged, target) && this.combination(dragged, target, side);
        return found ? this.combine(dragged, target, found) : this.dropOnPlaything(dragged, target);
    }

    /** No rule: a plaything may take the drop. */
    dropOnPlaything(dragged, target) {
        const scene = this.scene;
        if (!scene.playthings) return false;
        this.withdraw(dragged);
        if (!scene.playthings.drop(dragged, target)) return false;
        if (scene.audioManager) scene.audioManager.endDrag(dragged);
        if (scene.softPhysics) scene.softPhysics.wake();
        if (scene.saveGameState) scene.saveGameState();
        return true;
    }

    /** Make the result first, then take the sources away: nothing can be lost or doubled. */
    combine(dragged, target, found) {
        const scene = this.scene;
        this.withdraw(dragged);
        const keep = found.keepTarget ? (dragged.type === 'emoji' ? dragged : target) : null;
        const at = keep || target;
        const x = at.x, y = at.y;
        const result = keep || scene.objectLifecycle.spawnReady(found.type, found.item, x, y);
        if (!result) return false;
        const gone = keep ? [keep === dragged ? target : dragged] : [dragged, target];
        if (scene.audioManager) scene.audioManager.endDrag(dragged);
        for (const o of gone) {
            o.combineInto = { x, y }; // ObjectMotion slides its pop-out ghost there
            if (scene.audioManager) scene.audioManager.silenceDuring(() => scene.removeObject(o));
            else scene.removeObject(o);
        }
        result.made = true;
        result.lastTouchedTime = Date.now();
        if (keep && scene.objectMotion) scene.objectMotion.react(keep);
        this.celebrate(result, found, partsOf(dragged, target, found));
        if (scene.saveGameState) scene.saveGameState();
        return true;
    }

    /** The same reaction every time, first or fiftieth: the thing itself is the reward. */
    celebrate(result, found, from) {
        const scene = this.scene;
        // Half-spelled letters are on the way to something, not something made
        if (found.kind !== 'letters' && scene.events) scene.events.emit('combined', { from, item: result.itemData });
        const color = toColorInt(result.itemData && result.itemData.color && result.itemData.color.hex);
        const burst = { kind: result.type, ...(color === null ? {} : { color }) };
        if (scene.particleManager) {
            scene.particleManager.createSpawnBurst(result.x, result.y, burst);
        }
        if (scene.audioManager) scene.audioManager.playCombine(result);
        if (scene.speechManager) scene.speechManager.speakText(result, 'both', { say: found.say });
    }

    // ---- lasting longer (see CombineLuck.js) ------------------------------------------

    luckySpawnType() { return luck.luckySpawnType(this); }
    luckyLetter(spawnType) { return luck.luckyLetter(this, spawnType); }
    wantedSet() { return new Set(luck.wantedFor(this).map(v => String(v).toUpperCase())); }
    keepFor(obj, baseMs, chunkOnScreen) { return this.enabled() ? luck.keepFor(obj, baseMs, chunkOnScreen, this.scene.objects) : baseMs; }
    evictionRank(obj, wanted) { return this.enabled() || luck.holdsThings(obj) ? luck.evictionRank(obj, wanted) : 0; }
    hasChunk() { return luck.chunksOf(this.scene).length > 0; }
}
