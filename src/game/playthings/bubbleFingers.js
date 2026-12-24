/**
 * What each finger is doing with bubbles. A finger that made a thing and holds still blows
 * one round it; a finger that began on a bubble, or has blown, is empty-handed and pops
 * the bubbles it passes (never the ones it made itself).
 */
import { HOLD_MS, STILL_SLOP, BLOW_SLOP, FIZZ_S, GROW_S, segmentHitsCircle, hitRadius } from './bubbleMath.js';

export class BubbleFingers {
    constructor(bubbles) {
        this.bubbles = bubbles;
        this.map = new Map();   // pointer id -> record
        this.gestures = 0;
    }

    record(id) { return this.bubbles.play.scene.pointerRegistry?.get(id); }

    /** A finger made obj and is still down: it may blow. Game pads never do. */
    spawned(obj, id) {
        const rec = this.record(id);
        if (!rec || String(id).startsWith('pad')) return;
        if (Math.hypot(rec.x - rec.downX, rec.y - rec.downY) > STILL_SLOP) return;
        this.map.set(id, { mode: 'wait', obj, t: rec.t, x: rec.x, y: rec.y, ax: rec.x, ay: rec.y, gesture: ++this.gestures });
    }

    /** The finger landed on a bubble. */
    popper(id, x, y) {
        const gesture = ++this.gestures;
        this.map.set(id, { mode: 'empty', x, y, gesture });
    }

    move(x, y, id) {
        const f = this.map.get(id);
        if (!f) return;
        const px = f.x, py = f.y;
        f.x = x; f.y = y;
        const wandered = Math.hypot(x - f.ax, y - f.ay);
        if (f.mode === 'wait') {
            if (wandered > STILL_SLOP) this.map.delete(id);
            return;
        }
        if (f.mode === 'blow') {
            if (wandered <= BLOW_SLOP) return;
            this.bubbles.release(f.bubble);
            f.mode = 'stream'; f.travel = 0;
        }
        for (const b of this.bubbles.list.slice()) {
            if (b.gesture !== f.gesture && segmentHitsCircle(px, py, x, y, b.x, b.y, hitRadius(b.r))) this.bubbles.pop(b);
        }
        if (f.mode === 'stream') {
            f.travel += Math.hypot(x - px, y - py);
            const step = this.bubbles.glyph() * 0.6;
            if (f.travel >= step) {
                f.travel = Math.min(f.travel - step, step);
                this.bubbles.trail(x, y, f.gesture);
            }
        }
    }

    up(id) {
        const f = this.map.get(id);
        this.map.delete(id);
        if (f && f.mode === 'blow') this.bubbles.release(f.bubble);
    }

    /** obj is being held by another finger, or has gone: nothing to blow round it. */
    forget(obj) {
        for (const [id, f] of this.map) if (f.mode === 'wait' && f.obj === obj) this.map.delete(id);
    }

    update(dt) {
        for (const [id, f] of this.map) {
            if (f.mode === 'wait') {
                if (!this.record(id)) this.map.delete(id);
                else if (Date.now() - f.t >= HOLD_MS) {
                    const bubble = this.bubbles.blow(f.obj, f.gesture);
                    if (bubble) { f.mode = 'blow'; f.bubble = bubble; f.fizz = 0; } else this.map.delete(id);
                }
            } else if (f.mode === 'blow') {
                if (!this.bubbles.list.includes(f.bubble)) { f.mode = 'empty'; continue; }
                if (f.bubble.blown >= GROW_S) continue;
                f.fizz += dt;
                if (f.fizz >= FIZZ_S) {
                    f.fizz -= FIZZ_S;
                    this.bubbles.fizz(f.x, f.y, f.bubble, f.gesture);
                }
            }
        }
    }

    /** No finger is blowing this any more. */
    letGo(bubble) {
        for (const f of this.map.values()) if (f.bubble === bubble) { f.bubble = null; f.mode = 'empty'; }
    }

    clear() { this.map.clear(); }
}
