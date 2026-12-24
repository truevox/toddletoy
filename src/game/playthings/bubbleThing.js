/** A real toy object going into a bubble, and coming out of one again. */
import { glyphWidth, glyphHeight } from '../combine/GlyphBox.js';
import { setCaptionAlpha } from '../systems/motion/CaptionFade.js';
import { viewSize } from '../systems/DisplayScale.js';
import { dropCurve } from './bubbleMath.js';

const DROP_S = 0.42;

/** Glyph and attachments (captions hide): size, and the centre's offset from the object's anchor. */
export function contentBox(obj) {
    const w = glyphWidth(obj), h = glyphHeight(obj);
    let left = -w / 2, right = w / 2, top = -h / 2, bottom = h / 2;
    for (const a of obj.attachments || []) {
        if (!a.inBounds || !a.visible) continue;
        const b = a.getBounds();
        left = Math.min(left, b.x - obj.x); right = Math.max(right, b.x + b.width - obj.x);
        top = Math.min(top, b.y - obj.y); bottom = Math.max(bottom, b.y + b.height - obj.y);
    }
    return { w: right - left, h: bottom - top, ox: (left + right) / 2, oy: (top + bottom) / 2 };
}

/** Put a free thing back among the others, where it is (pulled on screen). */
export function settle(scene, obj) {
    if (!obj || obj.active === false) return;
    setCaptionAlpha(obj, 1);
    obj.lastTouchedTime = Date.now();
    scene.keepObjectInBounds(obj);
}

/** A popped-out thing: a short fall with a soft bounce, still owned until it lands. */
export class Drops {
    constructor(play, random = Math.random) {
        this.play = play;
        this.list = [];
        this.random = random;
    }

    has(obj) { return this.list.some(d => d.obj === obj); }

    add(obj, g) {
        const scene = this.play.scene;
        setCaptionAlpha(obj, 1);
        const { width, height } = viewSize(scene);
        const want = { x: obj.x, y: Math.min(height, obj.y + 0.6 * g) };
        const to = scene.movementManager.clampPosition(obj, Math.max(0, Math.min(width, want.x)), want.y);
        this.list.push({ obj, x: obj.x, y: obj.y, tx: to.x, ty: to.y, age: 0 });
    }

    update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const d = this.list[i];
            d.age += dt;
            const u = d.age / DROP_S;
            const k = this.play.reduced ? Math.min(1, u) : dropCurve(u);
            this.play.moveTo(d.obj, d.x + (d.tx - d.x) * Math.min(1, u), d.y + (d.ty - d.y) * k);
            if (u >= 1) this.finish(d.obj, true);
        }
    }

    /** Stop falling: ordinary again where it is (a finger took it, or all is being cleared). */
    finish(obj, save = false) {
        const i = this.list.findIndex(d => d.obj === obj);
        if (i === -1) return;
        this.list.splice(i, 1);
        obj.lastTouchedTime = Date.now();
        if (save) this.play.save();
    }

    remove(obj) {
        const i = this.list.findIndex(d => d.obj === obj);
        if (i !== -1) this.list.splice(i, 1);
    }

    clear() {
        for (const d of this.list.splice(0)) settle(this.play.scene, d.obj);
    }
}
