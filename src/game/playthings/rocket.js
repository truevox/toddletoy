/**
 * Rocket: a number dropped on it (or it on a number) is counted down, then it takes
 * off, and a little later floats back to where it was. A throw launches it that way
 * without a count. Phases per rocket: count -> up -> away -> down -> (gone from the map).
 */
import { ROCKET } from './kinds.js';
import { numberWord } from './words.js';
import { numberItem } from '../combine/NumberJoin.js';
import { setCaptionAlpha, collectDisplayObjects } from '../systems/motion/CaptionFade.js';
import { glyphSize } from '../systems/motion/GlyphPose.js';
import { viewSize } from '../systems/DisplayScale.js';
import { makeFlame, Smoke } from './rocketFx.js';
import { landingSpot } from './rocketHome.js';
import * as math from './rocketMath.js';

const isRocket = (o) => !!o && !!o.itemData && o.itemData.emoji === ROCKET;
const isNumber = (o) => !!o && o.type === 'number' && Number.isFinite(o.itemData?.value);
const SMOKE_EVERY = 55;

export const createRocket = (play) => {
    const scene = play.scene;
    const rockets = new Map(); // obj -> state
    const smoke = new Smoke(scene, play.reduced);
    const at = { x: 0, y: 0 };

    function stateFor(obj) {
        let s = rockets.get(obj);
        if (!s) {
            s = { phase: null, t: 0, home: { x: obj.x, y: obj.y }, dir: { x: 0, y: -1 }, from: { x: 0, y: 0 },
                n: 0, start: 0, item: null, numeral: null, flame: null, token: 0, v0: 0, dist: 0, puffAt: 0 };
            rockets.set(obj, s);
        }
        return s;
    }

    /** Stop any countdown speech of this rocket; its callbacks see a stale token. */
    function hush(obj, s) {
        s.token++;
        if (s.phase === 'count') play.say(obj, [], { queue: false });
    }

    function drop(s, key) { // 'numeral' | 'flame'
        if (s[key]) play.attachments.remove(s[key]);
        s[key] = null;
    }

    function numeralSide(obj) {
        return obj.x + glyphSize(obj) * 1.5 > viewSize(scene).width ? -1 : 1;
    }

    function showNumeral(obj, s, n) {
        s.n = n;
        drop(s, 'numeral');
        const item = numberItem(n, play.words());
        if (s.item && s.item.color) item.color = { ...s.item.color };
        const go = play.glyph(item, 'number');
        s.numeral = play.attachments.add(obj, go, { dx: numeralSide(obj) * 0.95, dy: -0.05, scale: 0.9, bounds: false, hit: true });
        if (s.numeral) play.attachments.hop(s.numeral);
    }

    function count(obj, value, item) {
        const s = stateFor(obj);
        hush(obj, s);
        if (s.phase !== 'count') { s.home.x = obj.x; s.home.y = obj.y; s.t = 0; }
        s.item = item || s.item;
        const n = math.countFrom(value);
        if (!n) { drop(s, 'numeral'); launch(obj, s); return; }
        s.phase = 'count';
        s.start = n;
        const token = s.token;
        showNumeral(obj, s, n);
        const words = play.words();
        const steps = Array.from({ length: n }, (_, i) => numberWord(n - i, words));
        play.say(obj, steps, {
            queue: false,
            onStep: (i) => {
                if (s.token !== token) return;
                showNumeral(obj, s, n - i);
                play.cue('tick', obj, { step: 12 - (n - i) });
            },
            onDone: () => { if (s.token === token && s.phase === 'count') launch(obj, s); }
        });
    }

    function launch(obj, s, vx = 0, vy = 0) {
        const speed = Math.hypot(vx, vy);
        hush(obj, s);
        if (s.phase !== 'count') { s.home.x = obj.x; s.home.y = obj.y; }
        s.dir.x = speed ? vx / speed : 0;
        s.dir.y = speed ? vy / speed : -1;
        s.phase = 'up';
        s.t = 0;
        s.puffAt = 0;
        s.v0 = math.launchSpeed(vx, vy);
        const { width, height } = viewSize(scene);
        s.dist = math.exitDistance(s.home.x, s.home.y, s.dir.x, s.dir.y, width, height, glyphSize(obj) * 1.3);
        drop(s, 'numeral');
        drop(s, 'flame');
        if (!play.reduced) {
            s.flame = play.attachments.add(obj, makeFlame(scene), { dx: -0.36, dy: 0.36, scale: 0.7, angle: 45, behind: true, bounds: false });
        }
        const list = scene.children;
        if (list && list.bringToTop) for (const part of collectDisplayObjects(obj)) list.bringToTop(part);
        setCaptionAlpha(obj, 0);
        play.cue('launch', obj, { x: s.home.x, y: s.home.y });
        play.save();
    }

    /** Back to an ordinary toy, wherever it now is. */
    function release(obj, s) {
        rockets.delete(obj);
        s.token++;
        drop(s, 'numeral');
        drop(s, 'flame');
        obj.visible = true;
        obj.angle = 0;
        obj.alpha = 1;
        setCaptionAlpha(obj, 1);
    }

    function land(obj, s) {
        play.moveTo(obj, s.home.x, s.home.y);
        release(obj, s);
        obj.lastTouchedTime = Date.now();
        const g = glyphSize(obj);
        for (let i = -2; i <= 2; i++) smoke.puff(s.home.x + i * g * 0.22, s.home.y + g * 0.45, g * 0.2, i * g * 0.4, -g * 0.1);
        play.cue('land', obj);
        play.react(obj);
        if (scene.softPhysics) scene.softPhysics.wake();
        play.save();
    }

    /** A drag takes it back; a count gives its number up as a real number again. */
    function cancel(obj) {
        const s = rockets.get(obj);
        if (!s) return;
        const counting = s.phase === 'count';
        const n = s.n, side = numeralSide(obj), item = s.item;
        hush(obj, s);
        release(obj, s);
        if (counting && n > 0) {
            const number = numberItem(n, play.words());
            if (item && item.color) number.color = { ...item.color };
            play.spawn('number', number, obj.x + side * glyphSize(obj) * 0.95, obj.y, { made: true });
        }
    }

    function shake(obj, s) {
        const p = s.start > 1 ? (s.start - s.n) / (s.start - 1) : 1;
        const g = glyphSize(obj);
        const lean = math.headingAngle(0, -1) * math.smooth(0, 1, p);
        if (play.reduced) { obj.angle = lean; return; }
        play.moveTo(obj, s.home.x + Math.sin(s.t * 0.085) * g * 0.035 * (0.2 + p), s.home.y);
        obj.angle = lean + Math.sin(s.t * 0.055) * (2 + 9 * p);
    }

    function trail(obj, s) {
        if (play.reduced || s.t < s.puffAt || s.t > 800) return;
        s.puffAt = s.t + SMOKE_EVERY;
        const g = glyphSize(obj);
        smoke.puff(obj.x - s.dir.x * g * 0.55, obj.y - s.dir.y * g * 0.55, g * 0.22,
            Math.sin(s.t) * g * 0.5 - s.dir.x * g, -s.dir.y * g * 0.3);
    }

    function up(obj, s) {
        const g = glyphSize(obj);
        if (play.reduced) {
            const u = Math.min(1, s.t / math.REDUCED_UP_MS);
            play.moveTo(obj, s.home.x + s.dir.x * 1.5 * g * u, s.home.y + s.dir.y * 1.5 * g * u);
            obj.alpha = 1 - u;
            if (u >= 1) away(obj, s, 1.5 * g);
        } else {
            const d = math.flownDistance(s.v0, s.t / 1000);
            play.moveTo(obj, s.home.x + s.dir.x * d, s.home.y + s.dir.y * d);
            trail(obj, s);
            if (d >= s.dist) away(obj, s, s.dist);
        }
        obj.angle = math.headingAngle(s.dir.x, s.dir.y);
    }

    function away(obj, s, distance) {
        s.phase = 'away';
        s.t = 0;
        s.from.x = s.home.x + s.dir.x * distance;
        s.from.y = s.home.y + s.dir.y * distance;
        obj.visible = false;
        if (s.flame) s.flame.visible = false;
    }

    function down(obj, s) {
        const u = Math.min(1, s.t / math.DOWN_MS);
        const g = glyphSize(obj);
        math.descend(u, s.from, s.home, s.dir, play.reduced ? 0 : g * 0.6, at);
        play.moveTo(obj, at.x, at.y);
        obj.alpha = play.reduced ? u : 1;
        const sway = play.reduced ? 0 : Math.sin(u * Math.PI * 6) * 9 * (1 - u);
        // nose up as it went, settling to how the picture sits at rest
        obj.angle = (math.headingAngle(s.dir.x, s.dir.y) + sway) * (1 - math.smooth(0.75, 1, u));
        if (s.flame) {
            s.flame.visible = u < 0.93;
            s.flame.scale = 0.34 + 0.06 * Math.sin(s.t * 0.04);
        }
        if (u >= 1) land(obj, s);
    }

    function tick(obj, s, dt) {
        s.t += dt;
        if (s.phase === 'count') { shake(obj, s); return; }
        if (s.phase === 'up') {
            if (s.flame) s.flame.scale = 0.75 + 0.15 * Math.sin(s.t * 0.05);
            up(obj, s);
        } else if (s.phase === 'away') {
            if (s.t >= math.AWAY_MS) {
                s.phase = 'down';
                s.t = 0;
                const spot = landingSpot(scene, obj, s.home);
                s.home.x = spot.x; s.home.y = spot.y;
                obj.visible = true;
                down(obj, s);
            }
        } else down(obj, s);
        if (rockets.has(obj)) setCaptionAlpha(obj, 0);
    }

    return {
        id: 'rocket',
        fits(dragged, target) {
            if (isNumber(dragged) && isRocket(target)) {
                const s = rockets.get(target);
                return !s || s.phase === 'count';
            }
            return isRocket(dragged) && isNumber(target);
        },
        drop(dragged, target) {
            const obj = isRocket(dragged) ? dragged : target;
            const number = obj === dragged ? target : dragged;
            const item = number.itemData;
            play.absorb(number, obj.x, obj.y);
            count(obj, item.value, item);
            return true;
        },
        fling(obj, vx, vy) {
            if (!isRocket(obj) || Math.hypot(vx, vy) < math.LAUNCH_FLING) return false;
            launch(obj, stateFor(obj), vx, vy);
            return true;
        },
        tap: (obj) => rockets.has(obj), // busy: it keeps counting or flying
        dragStart: cancel,
        owns: (obj) => rockets.has(obj),
        keeps: (obj) => rockets.has(obj),
        targetable: (obj) => rockets.get(obj)?.phase === 'count',
        update(time, delta) {
            const dt = Math.min(Math.max(delta || 0, 0), 100);
            for (const [obj, s] of rockets) {
                if (obj.active === false) { rockets.delete(obj); continue; }
                tick(obj, s, dt);
            }
            smoke.update(dt);
        },
        removed(obj) {
            const s = rockets.get(obj);
            if (!s) return;
            hush(obj, s); // attachments leave with the object
            rockets.delete(obj);
            obj.visible = true;
        },
        reset() {
            for (const [obj, s] of [...rockets]) {
                hush(obj, s);
                if (obj.active !== false) release(obj, s);
            }
            rockets.clear();
            smoke.clear();
        },
        resize(previous, current) {
            const sx = current.width / previous.width, sy = current.height / previous.height;
            if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
            for (const s of rockets.values()) {
                s.home.x *= sx; s.home.y *= sy;
                s.from.x *= sx; s.from.y *= sy;
                s.dist *= s.dir.y ? sy : sx;
            }
        },
        save(obj) {
            const s = rockets.get(obj);
            if (!s) return undefined;
            const { width, height } = viewSize(scene);
            return { x: s.home.x / width, y: s.home.y / height, ...(s.phase === 'count' ? { n: s.n } : null) };
        },
        restore(obj, data) {
            if (!isRocket(obj) || !data || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
            const { width, height } = viewSize(scene);
            play.moveTo(obj, Math.min(1, Math.max(0, data.x)) * width, Math.min(1, Math.max(0, data.y)) * height);
            if (scene.keepObjectInBounds) scene.keepObjectInBounds(obj);
            const n = Math.floor(data.n);
            if (n >= 1 && n <= math.COUNT_FROM_MAX) count(obj, n);
        }
    };
};
