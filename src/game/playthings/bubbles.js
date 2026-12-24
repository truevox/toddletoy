/**
 * Bubbles. Keep holding where a thing was just made and a soap bubble grows round it; let
 * go and it floats up and away with what is in it. Touch a bubble to pop it. A thing let go
 * over a big enough empty one goes inside. Nothing is saved: after a reload the thing that
 * was in a bubble is an ordinary thing on the screen again.
 */
import { sizes, viewSize } from '../systems/DisplayScale.js';
import { setCaptionAlpha } from '../systems/motion/CaptionFade.js';
import * as math from './bubbleMath.js';
import { BubbleArt } from './bubbleArt.js';
import { BubbleFingers } from './bubbleFingers.js';
import { contentBox, settle, Drops } from './bubbleThing.js';

const RAMP_S = 0.7;

export const createBubbles = (play) => {
    const scene = play.scene;
    const art = new BubbleArt(scene);
    const drops = new Drops(play);
    const list = [];
    let fingers = null, made = 0, clock = 0;

    const glyph = () => sizes(scene).glyph;

    function add(x, y, r, gesture) {
        const b = {
            x, y, r, vx: 0, vy: 0, gesture, thing: null, box: null, fit: 0, dx: 0, dy: 0,
            age: 0, blown: 0, growing: false, fixed: false, full: r,
            wob: 0, wobT: 0, phase: Math.random() * Math.PI * 2, image: art.create(r)
        };
        art.place(b.image, x, y, r, 0);
        list.push(b);
        return b;
    }

    function jolt(b, strength) {
        if (b.wob * Math.exp(-b.wobT / 0.45) > strength * 0.5) return; // still wobbling
        b.wob = strength; b.wobT = 0;
    }

    function discard(b) {
        const i = list.indexOf(b);
        if (i !== -1) list.splice(i, 1);
        fingers.letGo(b);
    }

    function hold(b, obj) {
        const { width, height } = viewSize(scene);
        b.thing = obj;
        b.box = contentBox(obj);
        b.fit = math.fitRadius(b.box.w, b.box.h, width, height);
        setCaptionAlpha(obj, 0);
        if (scene.movementManager) scene.movementManager.clearMovement(obj.id);
    }

    /** Move the thing to the middle of its bubble (dx, dy: what is left of its way in). */
    function carry(b) {
        play.moveTo(b.thing, b.x - b.box.ox + b.dx, b.y - b.box.oy + b.dy);
        setCaptionAlpha(b.thing, 0);
    }

    function blow(obj, gesture) {
        if (!scene.objects.includes(obj) || scene.pointerRegistry?.isObjectDragged(obj)) return null;
        if (scene.playthings.owns(obj) || scene.combine?.holds(obj)) return null;
        if (list.length >= math.MAX_BUBBLES) {
            // the one being blown matters more than the oldest little one
            const spare = list.find(b => !b.thing && !b.growing);
            if (!spare) return null;
            spare.image.destroy();
            discard(spare);
        }
        const { width, height } = viewSize(scene);
        const b = add(obj.x, obj.y, math.radiusLimits(glyph(), width, height).start, gesture);
        hold(b, obj);
        b.x += b.box.ox; b.y += b.box.oy;
        b.growing = b.fixed = true;
        play.cue('blow', obj);
        return b;
    }

    /** The finger let go (or moved off): it floats, big enough for what is in it. */
    function release(b) {
        if (!b || !b.growing) return;
        b.growing = b.fixed = false;
        b.full = Math.max(b.r, b.thing ? b.fit : 0);
        jolt(b, 0.09);
        fingers.letGo(b);
        play.save();
    }

    function little(x, y, r, gesture) {
        if (list.length >= math.MAX_BUBBLES) return null;
        const b = add(x, y, r, gesture);
        jolt(b, 0.1);
        return b;
    }

    /** A little one leaves the one being blown, down one side or the other. */
    function fizz(x, y, big, gesture) {
        const r = math.fizzRadius(++made, glyph());
        const side = made % 2 ? 1 : -1;
        const a = Math.PI / 2 - side * (0.5 + Math.random() * 0.9);
        const off = big.r + r * 0.6;
        const b = little(big.x + Math.cos(a) * off, big.y + Math.sin(a) * off, r, gesture);
        if (b && !play.reduced) { b.vx = Math.cos(a) * glyph() * 1.1; b.vy = Math.sin(a) * glyph() * 0.5; }
    }

    function trail(x, y, gesture) {
        const r = math.fizzRadius(++made, glyph());
        little(x, y, r, gesture);
    }

    function pop(b) {
        const obj = b.thing;
        discard(b);
        play.cue('bubblePop', null, { x: b.x, y: b.y, size: math.popSize(b.r, glyph()) });
        art.pop(b.image, b.x, b.y, b.r, play.reduced);
        if (!obj || obj.active === false) return;
        drops.add(obj, glyph());
        play.react(obj);
        play.speakName(obj);
    }

    /** Off the top: it and whatever is in it are simply gone, without a sound. */
    function gone(b) {
        const obj = b.thing;
        b.thing = null;
        b.image.destroy();
        discard(b);
        if (!obj) return;
        const am = scene.audioManager;
        if (am) am.silenceDuring(() => scene.removeObject(obj));
        else scene.removeObject(obj);
    }

    function float(b, dt, g, width, height) {
        b.age += dt; b.wobT += dt;
        if (b.growing) {
            const limits = math.radiusLimits(g, width, height);
            const max = Math.max(limits.max, b.fit);
            b.blown += dt;
            b.r = math.grownRadius(b.blown, limits.start, max);
            // the whole bubble stays on the screen, and what is in it comes along
            const inset = b.r + 4;
            b.x = Math.max(inset, Math.min(width - inset, b.x));
            b.y = Math.max(inset, Math.min(height - inset, b.y));
            return;
        }
        if (b.r < b.full) b.r = Math.min(b.full, b.r + (b.full - b.r) * dt * 8 + dt * 20);
        const rise = math.riseSpeed(b.r, g, height) * Math.min(1, b.age / RAMP_S);
        const sway = play.reduced ? 0 : Math.cos(b.phase + b.age * 1.7) * g * 0.16;
        b.x += (b.vx + sway) * dt;
        b.y += (b.vy - rise) * dt;
        const calm = Math.exp(-dt * 2.2);
        b.vx *= calm; b.vy *= calm;
        const edge = Math.min(b.r, width / 2);
        if (b.x < edge) { b.x = Math.min(edge, b.x + (edge - b.x) * Math.min(1, dt * 8)); if (b.vx < 0) b.vx = -b.vx * 0.5; }
        if (b.x > width - edge) { b.x = Math.max(width - edge, b.x - (b.x - width + edge) * Math.min(1, dt * 8)); if (b.vx > 0) b.vx = -b.vx * 0.5; }
    }

    function draw(b) {
        let wobble = 0;
        if (!play.reduced) {
            wobble = b.wob * Math.exp(-b.wobT / 0.45) * Math.sin(b.wobT * 15) + 0.012 * Math.sin(clock * 2.3 + b.phase);
        }
        art.place(b.image, b.x, b.y, b.r, wobble);
    }

    const bumped = (a, b) => { if (!play.reduced) { jolt(a, 0.05); jolt(b, 0.05); } };

    function clearAll() {
        for (const b of list.splice(0)) {
            b.image.destroy();
            if (b.thing) settle(scene, b.thing);
        }
        drops.clear();
        art.clear();
        fingers.clear();
    }

    const module = {
        id: 'bubbles',
        list,

        spawned: (obj, id) => fingers.spawned(obj, id),

        pointerDown(x, y, id) {
            let hit = null;
            for (const b of list) {
                if ((!hit || b.r < hit.r) && Math.hypot(x - b.x, y - b.y) <= math.hitRadius(b.r)) hit = b;
            }
            if (!hit) return false;
            pop(hit);
            fingers.popper(id, x, y);
            return true;
        },

        pointerMove: (x, y, id) => fingers.move(x, y, id),
        pointerUp: (id) => fingers.up(id),

        dragStart(obj) {
            fingers.forget(obj);
            drops.finish(obj);
        },

        dropFree(obj, x, y) {
            if (scene.playthings.owns(obj)) return false;
            const { width, height } = viewSize(scene);
            const box = contentBox(obj);
            const fit = math.fitRadius(box.w, box.h, width, height);
            let into = null;
            const near = [];
            for (const b of list) {
                if (b.thing || b.growing) continue;
                const d = Math.hypot(x - b.x, y - b.y);
                if (d > math.hitRadius(b.r)) continue;
                if (b.r >= fit * 0.92 && (!into || b.r > into.r)) into = b;
                else near.push(b);
            }
            if (!into) {
                for (const b of near) { // too small: it bobs aside
                    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1;
                    b.vx += (dx / d || 1) * glyph() * 2.2;
                    b.vy += (dy / d) * glyph() * 2.2;
                    jolt(b, 0.14);
                }
                return false;
            }
            hold(into, obj);
            into.full = Math.max(into.r, fit);
            into.dx = x + into.box.ox - into.x;
            into.dy = y + into.box.oy - into.y;
            jolt(into, 0.12);
            play.cue('plop', obj);
            return true;
        },

        update(time, delta) {
            const dt = Math.min(Math.max(delta || 0, 0), 100) / 1000;
            clock += dt;
            fingers.update(dt);
            drops.update(dt);
            art.update(dt);
            if (!list.length) return;
            const g = glyph();
            const { width, height } = viewSize(scene);
            for (const b of list) float(b, dt, g, width, height);
            math.separate(list, dt, bumped);
            const settleIn = Math.exp(-dt * 10);
            for (let i = list.length - 1; i >= 0; i--) {
                const b = list[i];
                if (!b.growing && b.y + b.r < -2) { gone(b); continue; }
                if (b.thing) {
                    b.dx *= settleIn; b.dy *= settleIn;
                    carry(b);
                }
                draw(b);
            }
        },

        removed(obj) {
            fingers.forget(obj);
            drops.remove(obj);
            for (const b of list.slice()) {
                if (b.thing !== obj) continue;
                b.thing = null;
                b.fit = 0;
                // a resize rebuild makes the thing again, out in the open: its bubble goes too
                if (obj.rebuilding) { b.image.destroy(); discard(b); }
            }
        },

        resize(previous, current) {
            for (const b of list.slice()) {
                release(b);
                b.x *= current.width / (previous.width || current.width);
                b.y *= current.height / (previous.height || current.height);
            }
            fingers.clear();
            drops.clear();
        },

        reset: clearAll,
        owns: (obj) => drops.has(obj) || list.some(b => b.thing === obj)
    };

    fingers = new BubbleFingers({ play, list, glyph, blow, release, pop, fizz, trail });
    return module;
};
