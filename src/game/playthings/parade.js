/**
 * Parade: an animal dropped on an animal makes a line that marches round a loop,
 * calling its names from the front. Members are ours only while they walk; standing,
 * they are ordinary things that remember their line (tap one and it sets off again).
 */
import { isAnimal } from './kinds.js';
import { nameOf } from './words.js';
import { setCaptionAlpha, collectDisplayObjects } from '../systems/motion/CaptionFade.js';
import { viewSize, sizes } from '../systems/DisplayScale.js';
import { loopFor } from './paradePath.js';
import * as rules from './paradeRules.js';

const SPEED = 0.75;      // glyphs a second
const STRIDE = 0.4;      // glyphs a step
const SAVE_EVERY = 1500;

const animal = (o) => !!o && o.type === 'emoji' && isAnimal(o.itemData);

export const createParade = (play) => {
    const scene = play.scene;
    const lines = new Set();   // {id, members (front first), s, gap, loop, t, marching, speaker}
    const lineOf = new Map();  // member -> line
    const saved = [];          // restored members waiting for restored()
    const at = { x: 0, y: 0, tx: -1, ty: 0 };
    let made = 0;

    const glyph = () => sizes(scene).glyph;
    /** The loop for a line set off from (x, y) on this screen. */
    const loopAt = (x, y) => { const { width, height } = viewSize(scene); return loopFor(x, y, width, height, glyph()); };
    /** How many can walk it without the front catching the back. */
    const room = (line) => Math.floor((line.loop || loopAt(0, 1e5)).length / gapFor(line.members)) - 1;

    /** Far enough apart that glyphs (and, once standing, names) do not collide. */
    function gapFor(members) {
        let gap = glyph() * 1.05;
        for (const m of members) if (m.__soft) gap = Math.max(gap, m.__soft.r - m.__soft.l + 8);
        return gap;
    }

    /** Spacing once standing: names are back, and it may stop on a corner or a side of the loop. */
    function roomyGap(line) {
        let w = glyph() * 1.1, h = glyph() * 1.1;
        for (const m of line.members) {
            if (m.__soft) { w = Math.max(w, m.__soft.r - m.__soft.l); h = Math.max(h, m.__soft.b - m.__soft.t); }
        }
        return Math.max(line.gap, Math.min(Math.hypot(w, h), line.loop.length / (line.members.length + 1)));
    }

    function newLine(members) {
        const line = { id: `p${Date.now().toString(36)}${made++}`, members, s: 0, gap: 0, loop: null, t: 0,
            marching: false, speaker: { active: true }, shown: 0, step: 0, saveIn: 0 };
        lines.add(line);
        for (const m of members) lineOf.set(m, line);
        return line;
    }

    /** Ordinary looks again: upright, facing as drawn, with its name. */
    function plain(obj) {
        obj.angle = 0;
        obj.scaleX = Math.abs(obj.scaleX);
        setCaptionAlpha(obj, 1);
        obj.lastTouchedTime = Date.now();
    }

    function hush(line) {
        play.say(line.speaker, [], { queue: false });
    }

    function call(line) {
        const members = line.members.slice();
        const words = play.words();
        play.say(line.speaker, members.map(m => nameOf(m.itemData, words).toLocaleLowerCase()), {
            queue: false,
            onStep: (i) => { if (lineOf.get(members[i]) === line) play.react(members[i]); }
        });
    }

    /** Keep each member where it is now; the difference from its place in line melts away. */
    function settle(line) {
        line.members.forEach((m, i) => {
            line.loop.at(line.s - i * line.gap, at);
            m.parade = { dx: m.x - at.x, dy: m.y - at.y, face: m.parade ? m.parade.face : 1 };
        });
    }

    /** Set off (or carry on) after a change; the anchor is the member that should not have to jump. */
    function march(line, anchor, index) {
        const fresh = !line.marching;
        line.gap = gapFor(line.members);
        if (fresh) {
            const others = [...lines].filter(l => l !== line && l.marching);
            line.loop = others.length ? others[0].loop : loopAt(anchor.x, anchor.y);
            line.s = line.loop.sNear(anchor.x) + index * line.gap;
            if (others.length) {
                line.s = rules.freePlace(line.s, line.members.length, line.gap,
                    others.map(o => ({ s: o.s, n: o.members.length })), line.loop.length);
            }
        }
        line.marching = true;
        line.t = 0;
        line.shown = 0;
        for (const m of line.members) m.made = true;
        settle(line);
        if (scene.softPhysics) scene.softPhysics.wake();
        call(line);
        play.save();
    }

    function stand(line) {
        line.marching = false;
        for (const m of line.members) {
            plain(m);
            m.parade = null;
            if (scene.keepObjectInBounds) scene.keepObjectInBounds(m);
        }
        if (scene.softPhysics) scene.softPhysics.wake();
        play.save();
    }

    function dissolve(line) {
        hush(line);
        if (line.marching) stand(line);
        for (const m of line.members) lineOf.delete(m);
        lines.delete(line);
    }

    /** One steps out (dragged away, or gone): the line closes up. */
    function leave(obj) {
        const line = lineOf.get(obj);
        if (!line) return;
        const i = line.members.indexOf(obj);
        line.members.splice(i, 1);
        lineOf.delete(obj);
        if (line.marching) plain(obj);
        obj.parade = null;
        if (line.members.length < 2) dissolve(line);
        else if (line.marching) {
            if (i === 0) line.s -= line.gap;
            march(line);
        }
        play.save();
    }

    /** Draw the line over whatever it walks past, the leader on top. */
    function raise(line) {
        const list = scene.children;
        if (!list || !list.bringToTop) return;
        for (let i = line.members.length - 1; i >= 0; i--) {
            for (const part of collectDisplayObjects(line.members[i])) list.bringToTop(part);
        }
    }

    function walk(line, dt) {
        line.t += dt;
        const pace = rules.pace(line.t);
        if (pace <= 0) { stand(line); return; }
        const g = glyph();
        line.s += (play.reduced ? 0.5 : 1) * SPEED * g * pace * dt / 1000;
        const melt = Math.exp(-dt / 280);
        const stride = g * STRIDE;
        const gap = line.gap + (roomyGap(line) - line.gap) * (1 - pace); // drop back as it slows
        for (let i = 0; i < line.members.length; i++) {
            const m = line.members[i], p = m.parade;
            const s = line.s - i * gap;
            line.loop.at(s, at);
            p.dx *= melt; p.dy *= melt;
            const foot = Math.sin(Math.PI * s / stride + (i % 2) * Math.PI);
            const lift = play.reduced ? 0 : Math.abs(foot) * g * 0.08 * pace;
            play.moveTo(m, at.x + p.dx, at.y + p.dy - lift);
            // most animals are drawn facing left: turn them round to walk right
            if (at.tx > 0.3) p.face = -1; else if (at.tx < -0.3) p.face = 1;
            m.scaleX = Math.abs(m.scaleX) * p.face;
            m.angle = play.reduced ? 0 : foot * 6 * pace;
            setCaptionAlpha(m, 0);
        }
        if (line.shown !== scene.objects.length) { line.shown = scene.objects.length; raise(line); }
        const step = Math.floor(line.s / stride);
        if (step !== line.step) { line.step = step; play.cue('step', line.members[0]); }
        line.saveIn -= dt;
        if (line.saveIn <= 0) { line.saveIn = SAVE_EVERY; play.save(); }
    }

    function join(line, dragged, target) {
        const i = line.members.indexOf(target);
        let tx = -1, ty = 0;
        if (line.marching) { line.loop.at(line.s - i * line.gap, at); tx = at.tx; ty = at.ty; }
        const k = rules.insertIndex(i, dragged.x - target.x, dragged.y - target.y, tx, ty);
        line.members.splice(k, 0, dragged);
        lineOf.set(dragged, line);
        if (line.marching && k === 0) line.s += gapFor(line.members);
        march(line, line.members[0], 0);
    }

    return {
        id: 'parade',
        fits(dragged, target) {
            if (dragged === target || !animal(dragged) || !animal(target) || lineOf.has(dragged)) return false;
            const line = lineOf.get(target);
            return !line || line.members.length < room(line);
        },
        drop(dragged, target) {
            const line = lineOf.get(target);
            play.cue('join', target);
            if (line) join(line, dragged, target);
            else {
                const members = rules.formation(dragged, target);
                march(newLine(members), target, members.indexOf(target));
            }
            return true;
        },
        tap(obj) {
            const line = lineOf.get(obj);
            if (!line) return false;
            march(line, line.members[0], 0);
            return true;
        },
        dragStart: leave,
        owns: (obj) => !!lineOf.get(obj)?.marching,
        keeps: (obj) => !!lineOf.get(obj)?.marching,
        targetable: (obj) => !!lineOf.get(obj)?.marching,
        update(time, delta) {
            const dt = Math.min(Math.max(delta || 0, 0), 100);
            for (const line of lines) if (line.marching) walk(line, dt);
        },
        removed(obj) {
            const line = lineOf.get(obj);
            if (!line) return;
            if (!obj.rebuilding) { leave(obj); return; }
            hush(line); // restore() and restored() build it again, standing
            for (const m of line.members) lineOf.delete(m);
            lines.delete(line);
        },
        reset() {
            for (const line of [...lines]) dissolve(line);
            saved.length = 0;
        },
        resize() {
            // a new screen needs a new loop, from where the front now is (nothing new to say)
            for (const line of lines) {
                if (!line.marching) continue;
                const lead = line.members[0];
                line.loop = loopAt(lead.x, lead.y);
                line.s = line.loop.sNear(lead.x);
                settle(line);
            }
        },
        save(obj) {
            const line = lineOf.get(obj);
            return line ? { line: line.id, at: line.members.indexOf(obj) } : undefined;
        },
        restore(obj, data) {
            if (animal(obj) && data && typeof data.line === 'string' && Number.isFinite(data.at)) saved.push({ obj, ...data });
        },
        restored() {
            const found = new Map();
            for (const e of saved.sort((a, b) => a.at - b.at)) {
                if (e.obj.active === false || lineOf.has(e.obj)) continue;
                if (!found.has(e.line)) found.set(e.line, []);
                found.get(e.line).push(e.obj);
            }
            saved.length = 0;
            for (const members of found.values()) if (members.length > 1) newLine(members);
        }
    };
};
