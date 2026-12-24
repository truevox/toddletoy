/** Where a rocket comes down: where it was, or the nearest place nobody is standing. */
import { findFreeSpot } from '../systems/FreeSpot.js';
import { overlaps } from '../systems/Separation.js';

export function landingSpot(scene, obj, home) {
    const s = obj.__soft, ctx = scene.softPhysics && scene.softPhysics.ctx;
    if (!s || !ctx || !(ctx.width > 0)) return home;
    const self = { x: home.x, y: home.y, l: s.l, r: s.r, t: s.t, b: s.b };
    const others = [];
    for (const o of scene.objects) {
        const b = o !== obj && o.active && o.__soft;
        if (b && !b.owned) others.push({ x: o.x, y: o.y, l: b.l, r: b.r, t: b.t, b: b.b });
    }
    if (!others.some(o => overlaps(self, o))) return home;
    const out = { x: home.x, y: home.y };
    return findFreeSpot(ctx, self, others, others.length, out) ? out : home;
}
