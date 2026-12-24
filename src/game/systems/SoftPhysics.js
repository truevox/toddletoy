/**
 * SoftPhysics - per-tick controller: keeps object bodies apart, throws and bounces
 * released drags, and keeps the screen from over-filling. It moves objects only
 * through movementManager.setObjectPosition (logical px) and sleeps when nothing moves.
 *
 * Per-object state lives on obj.__soft (see Separation.js for the body shape).
 */
import { viewSize } from './DisplayScale.js';
import { defaultKeepOutRects, getObjectExtents, getCompositeComponents } from '../../positioning/BoundsClamp.js';
import { solveLayout, stillEngaged, overlaps, EASE_K, MAX_PUSH_SPEED, EDGE_MARGIN, PAIR_GAP, ENGAGE_GAP, penetration } from './Separation.js';
import { findFreeSpot } from './FreeSpot.js';
import { enforceCapacity, sceneCapacity } from './ScreenCapacity.js';
import { DragSamples, stepGlide, MAX_THROW_SPEED } from './ThrowMotion.js';
import { draggedObjects, isDragged, anyDragged } from '../input/dragAccess.js';

const NEWBORN_MS = 600, NEWBORN_MOB = 0.25, DROP_MOB = 0.35;
const STILL_TICKS = 12, HEARTBEAT_MS = 1000, FAST_MEASURE_MS = 1000, MEASURE_EVERY = 100;
const GLYPH_PAD = 1.1;
// Small children rarely stop before letting go: over a fitting thing, slower than this is a drop, not a throw
export const MAX_DROP_SPEED = 600;
const MAX_DT = 0.05, MIN_EASE = 30, MIN_CROWD = 3;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class SoftPhysics {
    constructor(scene) {
        this.scene = scene;
        this.ctx = { width: 0, height: 0, keepOut: null, margin: EDGE_MARGIN, k: EASE_K, maxSpeed: MAX_PUSH_SPEED };
        this.samplesBy = new Map();   // dragged object -> its own release-velocity samples
        this.vel = { vx: 0, vy: 0 };
        this.prevDragged = new Set(); // objects that were being dragged last tick
        this.lastT = 0; this.lastN = -1; this.capacityUntil = 0;
        this.awake = true; this.stillTicks = 0; this.dirty = false; this.lastBeat = 0;
        this.sizeW = 0; this.sizeH = 0; this.seq = 0;
        this.reduced = false;
        this.keepOut = { x: 0, y: 0, width: 0, height: 0 };
        this.crowdCap = Infinity; this.crowdUntil = 0; this.rebuilding = false; this.seenRebuild = null;
        this.bodies = []; this.spot = { x: 0, y: 0 };

        const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        this.reduced = !!(mq && mq.matches);
        this.onMq = (e) => { this.reduced = !!e.matches; };
        if (mq && mq.addEventListener) mq.addEventListener('change', this.onMq);
        this.mq = mq;

        this.upT = 0;
        this.onMove = () => {
            const t = now();
            for (const d of draggedObjects(scene)) {
                if (!d || !d.active) continue;
                this.samplesOf(d).push(t, d.x, d.y);
                // a whole drag can fit between two frames: remember it so its release is still handled
                if (scene.combine && scene.combine.isPickedUp(d)) this.prevDragged.add(d);
            }
        };
        // stamp the real release time: a slow frame must not make a throw look like a stop
        this.onUp = () => { this.upT = now(); };
        if (scene.events && scene.events.on) {
            scene.events.on('input:pointerMove', this.onMove);
            scene.events.on('input:pointerUp', this.onUp);
            if (scene.events.once) scene.events.once('shutdown', () => this.destroy());
        }
    }

    /** Current object capacity (automatic from body sizes, or advanced.maxObjects). */
    capacity() { return sceneCapacity(this.scene, this.ctx.width, this.ctx.height, this.maxObjects(), this.crowdCap); }

    wake() { this.awake = true; this.stillTicks = 0; }

    maxObjects() {
        const adv = this.scene.configManager && this.scene.configManager.config && this.scene.configManager.config.advanced;
        const m = adv && Number(adv.maxObjects);
        return Number.isFinite(m) && m > 0 ? m : 0;
    }

    refreshCtx() {
        const { width, height } = viewSize(this.scene);
        const c = this.ctx;
        c.width = width; c.height = height;
        const ko = Array.isArray(this.scene.keepOutRects) ? this.scene.keepOutRects : defaultKeepOutRects({ width, height });
        const k = ko[0];
        if (k) { this.keepOut.x = k.x; this.keepOut.y = k.y; this.keepOut.width = k.width; this.keepOut.height = k.height; c.keepOut = this.keepOut; }
        else c.keepOut = null;
        c.k = this.reduced ? 30 : EASE_K;
        c.maxSpeed = this.reduced ? 1500 : MAX_PUSH_SPEED;
        if (width !== this.sizeW || height !== this.sizeH) { this.sizeW = width; this.sizeH = height; this.wake(); }
    }

    /**
     * Extents of the composite with the main glyph at its REST size and angle, so idle
     * breathing, tilt and pop-in never change a body (settled objects stay still).
     */
    restExtents(obj) {
        // rest size plus room for idle breathing (3%) and bobbing (3%) so neighbours never touch
        const rest = (obj.baseScale || 1) * (obj.gridFitScale || 1) * GLYPH_PAD;
        let gw, gh;
        const ox = 0.5, oy = 0.5;
        if (obj.mainShape) { gw = gh = (obj.shapeSize || 0) * rest; }
        // glyphs rest centred; the live origin is NOT read because the idle bob is an origin shift
        else { gw = (obj.width || 0) * rest; gh = (obj.height || 0) * rest; }
        if (!(gw > 0) || !(gh > 0)) return getObjectExtents(obj);
        let l = -ox * gw, r = (1 - ox) * gw, t = -oy * gh, b = (1 - oy) * gh;
        const parts = getCompositeComponents(obj);
        for (let i = 1; i < parts.length; i++) {
            const go = parts[i];
            if (!go || go.active === false || go.visible === false || typeof go.getBounds !== 'function') continue;
            const bb = go.getBounds();
            if (!Number.isFinite(bb.x) || !Number.isFinite(bb.width)) continue;
            l = Math.min(l, bb.x - obj.x); r = Math.max(r, bb.x + bb.width - obj.x);
            t = Math.min(t, bb.y - obj.y); b = Math.max(b, bb.y + bb.height - obj.y);
        }
        return { left: l, right: r, top: t, bottom: b };
    }

    measure(obj, s, t) {
        const e = this.restExtents(obj);
        if (!e) return false;
        const changed = Math.abs(e.left - s.l) > 1 || Math.abs(e.right - s.r) > 1 || Math.abs(e.top - s.t) > 1 || Math.abs(e.bottom - s.b) > 1;
        s.l = e.left; s.r = e.right; s.t = e.top; s.b = e.bottom;
        s.measuredAt = t;
        return changed;
    }

    stateFor(obj, t) {
        let s = obj.__soft;
        if (s) return s;
        const fresh = this.scene.lastSpawnTime && Date.now() - this.scene.lastSpawnTime < 400;
        s = obj.__soft = { x: obj.x, y: obj.y, l: -1, r: 1, t: -1, b: 1, mob: 1, fixed: false, seq: this.seq++,
            vx: 0, vy: 0, moved: false, absX: 0, absY: 0, netX: 0, netY: 0, biasX: 0, biasY: 0, glide: false, born: t, measuredAt: -1e9, lowMobUntil: fresh ? t + NEWBORN_MS : 0, lowMob: NEWBORN_MOB };
        if (!this.measure(obj, s, t)) { /* keep defaults when unmeasurable (mocks) */ }
        this.wake();
        return s;
    }

    /** Called once per scene update. */
    update() {
        const scene = this.scene;
        const objs = scene.objects;
        if (!objs || !scene.movementManager) return;
        const t = now();
        let dt = this.lastT ? (t - this.lastT) / 1000 : 1 / 60;
        this.lastT = t;
        dt = Math.min(Math.max(dt, 0.001), MAX_DT);
        if (scene.gridMode && scene.gridMode.enabled) { this.clearVelocities(); return; }

        const n = objs.length;
        if (n === 0) { this.crowdCap = Infinity; this.clearSamples(); this.lastN = 0; return; }

        this.refreshCtx();
        this.trackDrag(t);

        let beat = false;
        if (t - this.lastBeat > HEARTBEAT_MS) { beat = true; this.lastBeat = t; }
        const play = scene.playthings;
        for (let i = 0; i < n; i++) {
            const o = objs[i];
            if (!o || !o.active) continue;
            const s = this.stateFor(o, t);
            // a plaything moves what it owns: no body, and it never keeps the solver awake
            if (play && play.owns(o)) { s.owned = true; s.vx = 0; s.vy = 0; continue; }
            if (s.owned) this.takeBack(o, s, t);
            if (!this.awake) {
                if (Math.abs(o.x - s.x) > 0.01 || Math.abs(o.y - s.y) > 0.01) this.wake();
            }
            const young = t - s.born < FAST_MEASURE_MS;
            if ((this.awake && young && t - s.measuredAt > MEASURE_EVERY) || beat) {
                if (this.measure(o, s, t)) this.wake();
            }
        }

        if (this.crowdCap !== Infinity && t > this.crowdUntil) this.crowdCap = Infinity;
        if (n !== this.lastN) { this.lastN = n; this.capacityUntil = t + 1000; this.wake(); }
        this.watchRebuild();
        if (t < this.capacityUntil && this.mayEvict()) {
            if (enforceCapacity(scene, this.ctx.width, this.ctx.height, this.maxObjects(), this.crowdCap) > 0) { this.lastN = scene.objects.length; this.wake(); }
        }
        if (!this.awake) return;
        this.step(dt, t);
    }

    /** Ownership ended: it is an ordinary body again, eased apart from where it was left. */
    takeBack(o, s, t) {
        s.owned = false;
        s.x = o.x; s.y = o.y;
        s.lowMobUntil = t + NEWBORN_MS; s.lowMob = DROP_MOB;
        this.measure(o, s, t);
        this.wake();
    }

    /** Send an object gliding (px/s), as a throw does; not with reduced motion. */
    fling(obj, vx, vy) {
        if (this.reduced || !obj) return;
        const s = this.stateFor(obj, now());
        const speed = Math.hypot(vx, vy);
        const k = speed > MAX_THROW_SPEED ? MAX_THROW_SPEED / speed : 1;
        s.x = obj.x; s.y = obj.y; s.vx = vx * k; s.vy = vy * k;
        this.wake();
    }

    /** Track ResizeRebuild: objects being re-created are never evicted. */
    watchRebuild() {
        const p = this.scene.resizeRebuild;
        if (p && p !== this.seenRebuild) {
            this.seenRebuild = p;
            this.rebuilding = true;
            const done = () => { if (this.seenRebuild === p) { this.rebuilding = false; this.lastN = -2; } };
            p.then(done, done);
        }
    }

    /** Only genuinely new spawns can push the count over capacity (not restores or resize rebuilds). */
    mayEvict() {
        if (this.rebuilding) return false;
        const ls = this.scene.lastSpawnTime;
        return !!ls && Date.now() - ls < 1500;
    }

    samplesOf(obj) {
        let sm = this.samplesBy.get(obj);
        if (!sm) { sm = new DragSamples(); this.samplesBy.set(obj, sm); }
        return sm;
    }

    clearSamples() { this.samplesBy.clear(); this.prevDragged.clear(); }

    /** Every dragged object (one per finger) is sampled; a released one is thrown or dropped on its own. */
    trackDrag(t) {
        const list = draggedObjects(this.scene);
        const prev = this.prevDragged;
        const changed = list.length !== prev.size || list.some(o => !prev.has(o));
        if (changed) {
            this.wake();
            for (const o of prev) if (!list.includes(o)) this.release(o, t);
            for (const d of list) if (!prev.has(d)) this.samplesBy.delete(d);
            this.prevDragged = new Set(list);
        }
        for (const d of list) this.samplesOf(d).push(t, d.x, d.y);
    }

    release(prev, t) {
        const sm = this.samplesBy.get(prev);
        this.samplesBy.delete(prev);
        if (!prev || !prev.active || !prev.__soft || !sm) return;
        const reg = this.scene.pointerRegistry;
        const regT = reg && reg.releaseTime ? reg.releaseTime(prev) : 0;
        const cancelled = !!(reg && reg.wasCancelled && reg.wasCancelled(prev));
        const rt = regT > 0 && t - regT < 1000 ? regT : (this.upT > 0 && t - this.upT < 1000 ? this.upT : t);
        sm.push(rt, prev.x, prev.y);
        const s = prev.__soft;
        s.lowMobUntil = t + NEWBORN_MS; s.lowMob = DROP_MOB;
        sm.velocity(rt, this.vel);
        // a drop onto a fitting thing combines them, even from a hand still moving (a fling or a cancel never does)
        const dropped = Math.hypot(this.vel.vx, this.vel.vy) <= MAX_DROP_SPEED;
        if (dropped && !cancelled && this.scene.combine && this.scene.combine.tryCombine(prev)) { this.wake(); return; }
        if (cancelled) { this.vel.vx = 0; this.vel.vy = 0; }
        const play = this.scene.playthings;
        if (play && !cancelled && ((dropped && play.dropFree(prev)) || ((this.vel.vx || this.vel.vy) && play.fling(prev, this.vel.vx, this.vel.vy)))) {
            if (this.scene.audioManager) this.scene.audioManager.endDrag(prev);
            s.vx = 0; s.vy = 0; s.x = prev.x; s.y = prev.y;
            this.wake();
            this.save();
            return;
        }
        if (play && play.owns(prev)) { this.vel.vx = 0; this.vel.vy = 0; }
        const thrown = !this.reduced && (this.vel.vx || this.vel.vy);
        const am = this.scene.audioManager;
        if (am) { if (thrown) am.playThrow(prev); else am.playDrop(prev); }
        if (thrown) { s.vx = this.vel.vx; s.vy = this.vel.vy; s.x = prev.x; s.y = prev.y; }
        else { s.vx = 0; s.vy = 0; }
        if (!thrown) this.save(); // a plain drop: stopDragging already saved
    }

    step(dt, t) {
        const objs = this.scene.objects, n = objs.length, mm = this.scene.movementManager, ctx = this.ctx;
        const bodies = this.bodies;
        bodies.length = n;
        let activity = 0;
        // 1. read positions, integrate throws (gliding bodies are fixed for the solver: they push, they are not pushed)
        for (let i = 0; i < n; i++) {
            const o = objs[i], s = o.__soft;
            bodies[i] = s && o.active && !s.owned ? s : null;
            if (!s || !o.active || s.owned) continue;
            s.moved = false; s.glide = false;
            s.x = o.x; s.y = o.y;
            // a thing offered to a dragged one holds still (see combine/CombineController.js)
            s.fixed = isDragged(this.scene, o) || !!(this.scene.combine && this.scene.combine.holds(o)) || (mm.hasMovingObject && mm.hasMovingObject(o.id));
            s.mob = t < s.lowMobUntil ? s.lowMob : 1;
            if (s.fixed) { s.vx = 0; s.vy = 0; }
            else if (s.vx !== 0 || s.vy !== 0) {
                const hit = stepGlide(ctx, s, dt);
                s.glide = true; s.fixed = true; activity += 1;
                if (hit > 150 && this.scene.objectMotion && this.scene.objectMotion.bump) { this.scene.objectMotion.bump(o, Math.min(1, hit / MAX_THROW_SPEED)); if (this.scene.audioManager) this.scene.audioManager.playBounce(o, Math.min(1, hit / MAX_THROW_SPEED)); }
            }
        }
        // 2. solve where everyone should be; bodies the pushes cannot untangle go to the nearest free spot
        for (let round = 0; round < 3; round++) {
            solveLayout(ctx, bodies, n);
            let stuck = null;
            for (let i = 0; i < n && !stuck; i++) {
                for (let j = i + 1; j < n; j++) {
                    if (bodies[i] && bodies[j] && stillEngaged(bodies[i], bodies[j])) { stuck = bodies[j].fixed ? bodies[i] : bodies[j]; break; }
                }
            }
            if (!stuck) break;
            if (!findFreeSpot(ctx, stuck, bodies, n, this.spot)) { this.noteCrowded(bodies, n, t); break; }
            stuck.x = this.spot.x; stuck.y = this.spot.y; stuck.moved = true;
        }
        // 3. ease the real positions toward the solution (gliding bodies already moved)
        for (let i = 0; i < n; i++) {
            const s = bodies[i];
            if (!s) continue;
            const o = objs[i];
            let nx = s.x, ny = s.y;
            if (!s.glide) {
                const dx = s.x - o.x, dy = s.y - o.y, d = Math.hypot(dx, dy);
                if (d > 0) {
                    const step = d < 0.25 ? d : Math.min(d, Math.max(d * (1 - Math.exp(-ctx.k * dt)), MIN_EASE * dt), ctx.maxSpeed * dt);
                    nx = o.x + dx / d * step; ny = o.y + dy / d * step;
                    activity += step;
                }
            }
            if (Math.abs(nx - o.x) > 1e-6 || Math.abs(ny - o.y) > 1e-6) {
                mm.setObjectPosition(o, nx, ny);
                this.dirty = true;
            }
        }
        if (activity > 0.01) this.stillTicks = 0;
        else if (++this.stillTicks >= STILL_TICKS && !anyDragged(this.scene)) {
            this.awake = false;
            this.save();
        }
    }

    /** The pushes and free-spot search could not untangle a real overlap: the screen is too full for these sizes. */
    noteCrowded(bodies, n, t) {
        if (anyDragged(this.scene)) return;
        for (let i = 0; i < n; i++) {
            const a = bodies[i];
            if (!a || a.glide) continue;
            for (let j = i + 1; j < n; j++) {
                if (bodies[j] && !bodies[j].glide && overlaps(a, bodies[j])) {
                    this.crowdCap = Math.max(MIN_CROWD, n - 1); this.crowdUntil = t + 10000; this.capacityUntil = t + 1000;
                    return;
                }
            }
        }
    }

    save() {
        if (!this.dirty) return;
        this.dirty = false;
        if (this.scene.saveGameState) this.scene.saveGameState();
    }

    clearVelocities() {
        const objs = this.scene.objects || [];
        for (let i = 0; i < objs.length; i++) { const s = objs[i] && objs[i].__soft; if (s) { s.vx = 0; s.vy = 0; } }
        this.clearSamples();
    }

    reset() { this.clearVelocities(); this.lastN = -1; this.wake(); }

    destroy() {
        if (this.scene.events && this.scene.events.off) this.scene.events.off('input:pointerMove', this.onMove);
        if (this.scene.events && this.scene.events.off) this.scene.events.off('input:pointerUp', this.onUp);
        if (this.mq && this.mq.removeEventListener) this.mq.removeEventListener('change', this.onMq);
        this.clearVelocities();
    }
}

export { PAIR_GAP, ENGAGE_GAP, penetration };
