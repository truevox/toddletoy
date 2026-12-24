/**
 * Playthings (scene.playthings) - things that react. A module is a plain object made by a
 * factory `(playthings) => module` listed in registry.js; every hook is optional:
 *
 *   id                       required, unique; also the key its saved data is kept under
 *   fits(dragged, target)    glow this target? Cheap, no side effects, asked every frame (never cached)
 *   drop(dragged, target)    slow drop on a fitting target; true = handled (either may be kept)
 *   dropFree(obj, x, y)      slow drop that no target took (empty space, or your own visuals); true = handled
 *   fling(obj, vx, vy)       a real throw (px/s), also with reduced motion; true = no normal glide
 *   tap(obj)                 true = replaces the normal tap hop, sound and name
 *   spill(obj)               tap while playthings are off: only to give back what obj holds
 *   dragStart(obj)           a press really became a drag (give up owns() here)
 *   spawned(obj, pointerId)  a finger on empty space made obj and is still down
 *   pointerDown(x, y, id)    before object hit test and spawning; true = the press is yours
 *   pointerMove(x, y, id), pointerUp(id, {cancelled})   every finger (never palms)
 *   update(time, delta), resize(previous, current)
 *   removed(obj)             obj leaves (obj.rebuilding: a resize rebuild, restore() follows)
 *   reset()                  drop all passing state (toy reset, shutdown, switch off); saved data stays
 *   owns(obj)                you move it: not pushed or pushing, not a target, not cleaned up
 *   targetable(obj)          an owned thing that your own fits() may still be offered
 *   keeps(obj)               not auto-cleaned, not evicted
 *   save(obj) -> JSON        saved inside obj's state; restore(obj, data) rebuilds from it
 *                            (data may be corrupt: check it)
 *   restored()               after a load or resize rebuild has restored everything
 *
 * The factory's `play` gives a module:
 *   play.scene, play.reduced (prefers-reduced-motion)
 *   play.glyph(item)                       bare display object for an emoji/letter/number/shape
 *   play.attachments                       .add(obj, go, {dx,dy,scale,angle,behind,alpha,unit,aspect,bounds,hit})
 *                                          .remove(a) .clear(obj) .list(obj) .hop(a)
 *                                          .hideGlyph(obj, on) .padCaptions(obj, share)
 *   obj.reach = 1.7                        how big obj is for dropping onto it (in glyphs)
 *   play.spawn(type, item, x, y, {vx,vy,data,made})   a real toy object (vx/vy: it glides off)
 *   play.absorb(obj, x, y, {sound})        obj shrinks into that point and is gone
 *   play.moveTo(obj, x, y)                 move with captions and attachments, unclamped
 *   play.react(obj)                        the tap hop
 *   play.cue(name, obj, {x,y,step,size})   see audio/CueRecipes.js
 *   play.say(obj, steps, {onStep,onDone,queue})       speechManager.speakSteps
 *   play.speakName(obj), play.words() (ctx for words.js), play.save()
 *
 * Combining rules (combine/) win over modules. With the parent's switch off or in grid
 * mode only spill, removed, reset, resize, save, restore and restored are called. A hook that
 * throws is logged once and counts as false. Call playthings.save() after changing state.
 *
 *   export const createHat = (play) => ({
 *       id: 'hat',
 *       hats: new WeakMap(),
 *       fits(dragged, target) { return dragged.itemData.en === 'Hat' && !this.hats.has(target); },
 *       drop(dragged, target) {
 *           this.wear(target, dragged.itemData);
 *           play.absorb(dragged, target.x, target.y);
 *           play.cue('stick', target);
 *           return true;
 *       },
 *       wear(obj, item) {
 *           this.hats.set(obj, item);
 *           play.attachments.add(obj, play.glyph(item), { dy: -0.6, scale: 0.5 });
 *       },
 *       save(obj) { const item = this.hats.get(obj); return item && { item }; },
 *       restore(obj, data) { if (data && data.item && data.item.emoji) this.wear(obj, data.item); }
 *   });
 */
import { REGISTRY } from './registry.js';
import { Attachments } from './Attachments.js';
import { makeGlyph } from './glyphs.js';
import * as actions from './actions.js';
import { getCompositeComponents } from '../../positioning/BoundsClamp.js';
import { glyphHeight } from '../combine/GlyphBox.js';

const MIN_TRAVEL = 0.3; // of a glyph: less finger travel than this is not a drop

export class Playthings {
    constructor(scene, factories = REGISTRY) {
        this.scene = scene;
        this.modules = [];
        this.attachments = new Attachments(scene);
        this.warned = new Set();
        this.wasEnabled = true;
        const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        this.reduced = !!(mq && mq.matches);
        this.attachments.reduced = this.reduced;
        for (const factory of factories) this.add(factory);
        if (scene.events && scene.events.once) scene.events.once('shutdown', () => this.destroy());
    }

    /** Register a module (or its factory); data already loaded for it is restored. */
    add(factory) {
        const module = typeof factory === 'function' ? factory(this) : factory;
        if (!module || !module.id) return null;
        this.modules = this.modules.filter(m => m.id !== module.id).concat(module);
        for (const obj of this.scene.objects || []) {
            if (obj.playData && obj.playData[module.id] !== undefined) this.call(module, 'restore', obj, obj.playData[module.id]);
        }
        return module;
    }

    /** The parent's "Things react to each other" switch, read live; never in grid mode. */
    enabled() {
        const cm = this.scene.configManager;
        const adv = cm && cm.config && cm.config.advanced;
        if (adv && adv.combining && adv.combining.enabled === false) return false;
        return !(this.scene.gridMode && this.scene.gridMode.enabled);
    }

    call(module, hook, a, b, c) {
        if (typeof module[hook] !== 'function') return undefined;
        try {
            return module[hook](a, b, c);
        } catch (error) {
            const key = `${module.id}.${hook}`;
            if (!this.warned.has(key)) {
                this.warned.add(key);
                console.warn(`Plaything ${key} failed:`, error);
            }
            return undefined;
        }
    }

    /** First module that answers true wins. */
    first(hook, a, b, c) {
        if (!this.modules.length || !this.enabled()) return false;
        for (const m of this.modules) if (this.call(m, hook, a, b, c) === true) return true;
        return false;
    }

    /** Every module hears it. */
    each(hook, a, b, c) {
        for (const m of this.modules) this.call(m, hook, a, b, c);
    }

    live(hook, a, b, c) {
        if (this.modules.length && this.enabled()) this.each(hook, a, b, c);
    }

    // ---- hooks, as the sandbox calls them ---------------------------------------------

    fits(dragged, target) { return this.first('fits', dragged, target); }

    drop(dragged, target) {
        if (!this.modules.length || !this.enabled()) return false;
        for (const m of this.modules) {
            if (this.call(m, 'fits', dragged, target) === true && this.call(m, 'drop', dragged, target) === true) return true;
        }
        return false;
    }

    dropFree(obj) {
        const reg = this.scene.pointerRegistry;
        const travel = reg && reg.releaseTravel(obj);
        if (!(travel >= glyphHeight(obj) * MIN_TRAVEL)) return false; // a tap or a wiggle
        return this.first('dropFree', obj, obj.x, obj.y);
    }

    fling(obj, vx, vy) { return this.first('fling', obj, vx, vy); }
    /** With playthings off one thing still gets through: spill(obj), so nothing stays shut in. */
    tap(obj) {
        if (this.enabled()) return this.first('tap', obj);
        return this.modules.some(m => this.call(m, 'spill', obj) === true);
    }
    pointerDown(x, y, id) { return this.first('pointerDown', x, y, id); }
    dragStart(obj) { this.live('dragStart', obj); }
    spawned(obj, id) { this.live('spawned', obj, id); }
    pointerMove(x, y, id) { this.live('pointerMove', x, y, id); }
    pointerUp(id, info) { this.live('pointerUp', id, info); }
    owns(obj) { return this.first('owns', obj); }
    targetable(obj) { return this.first('targetable', obj); }
    keeps(obj) { return this.first('keeps', obj) || this.owns(obj); }

    /** Once per frame, after motion and before physics. */
    update(time, delta) {
        if (this.modules.length) {
            const on = this.enabled();
            if (!on && this.wasEnabled) this.each('reset');
            this.wasEnabled = on;
            if (on) this.each('update', time, delta);
        }
        this.attachments.update(delta);
    }

    objectRemoved(obj) { this.each('removed', obj); }
    reset() { this.each('reset'); }
    resize(previous, current) { this.each('resize', previous, current); }
    restored() { this.each('restored'); }

    /** The `play` field of an object's saved state (undefined when there is nothing). */
    serialize(obj) {
        const out = { ...(obj.playData || null) }; // data of a module not (yet) registered is kept
        for (const m of this.modules) {
            if (typeof m.save !== 'function') continue;
            delete out[m.id];
            const data = this.call(m, 'save', obj);
            if (data === undefined || data === null) continue;
            try { out[m.id] = JSON.parse(JSON.stringify(data)); } catch (error) { console.warn('Unsaveable plaything data:', m.id); }
        }
        return Object.keys(out).length ? out : undefined;
    }

    restore(obj, play) {
        if (!obj || !play || typeof play !== 'object' || Array.isArray(play)) return;
        obj.playData = play;
        for (const m of this.modules) {
            if (play[m.id] !== undefined && play[m.id] !== null) this.call(m, 'restore', obj, play[m.id]);
        }
        if (this.scene.keepObjectInBounds) this.scene.keepObjectInBounds(obj); // attachments count in its size
    }

    /** For debugSnapshot().playthings */
    snapshot() {
        const objects = [];
        for (const obj of this.scene.objects || []) {
            const data = this.serialize(obj);
            const attachments = this.attachments.list(obj).map(a => ({
                x: a.go.x, y: a.go.y, scale: a.go.scaleY, angle: a.go.angle, alpha: a.go.alpha, behind: a.behind
            }));
            if (data || attachments.length || this.owns(obj)) {
                objects.push({ id: obj.id, owned: this.owns(obj), kept: this.keeps(obj), parts: getCompositeComponents(obj).length, attachments, data });
            }
        }
        return { enabled: this.enabled(), modules: this.modules.map(m => m.id), objects };
    }

    destroy() {
        this.reset();
        this.attachments.hosts.clear();
        this.modules = [];
    }

    // ---- helpers for modules (see actions.js) -----------------------------------------

    spawn(type, item, x, y, options) { return actions.spawn(this, type, item, x, y, options); }
    absorb(obj, x, y, options) { return actions.absorb(this, obj, x, y, options); }
    moveTo(obj, x, y) { actions.moveTo(this, obj, x, y); }
    glyph(item, type) { return makeGlyph(this.scene, item, type); }
    react(obj) { if (this.scene.objectMotion) this.scene.objectMotion.react(obj); }
    cue(name, obj, options) { return this.scene.audioManager ? this.scene.audioManager.playCue(name, obj, options) : null; }
    say(obj, steps, options) { if (this.scene.speechManager) this.scene.speechManager.speakSteps(obj, steps, options); }
    speakName(obj) { if (this.scene.speechManager) this.scene.speechManager.speakText(obj, 'both'); }
    words() { return this.scene.combine.context(); }
    save() { if (this.scene.saveGameState) this.scene.saveGameState(); }
}
