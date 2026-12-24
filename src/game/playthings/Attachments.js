/**
 * Attachments - small display objects that ride on a toy object (toppings, a rim, a flame).
 *
 * Offsets and sizes are fractions of the host's glyph height (G), so they survive any
 * screen size. dx/dy: centre offset from the glyph centre; scale: the attachment's height
 * as a share of G. They follow moves, pop-in, idle, tap squash, drag lift and tilt, sit
 * directly above (or `behind`: below) their host, leave with its pop-out ghost and are
 * destroyed exactly once. A resize rebuild destroys them: the module adds them again in restore().
 */
import { glyphSize, restScale } from '../systems/motion/GlyphPose.js';

export const MAX_PER_OBJECT = 24;
const HOP_MS = 420;
const HOP_HEIGHT = 0.25;
const DEG = Math.PI / 180;

export class Attachments {
    constructor(scene) {
        this.scene = scene;
        this.hosts = new Set();
        this.reduced = false;
    }

    /**
     * @param {Object} obj host toy object
     * @param {Object} go a display object already on the scene, drawn around its own origin
     *   (see glyphs.js; for Graphics give `unit`, its natural height in px)
     * @param {{dx?:number,dy?:number,scale?:number,angle?:number,behind?:boolean,alpha?:number,
     *   unit?:number,aspect?:number,bounds?:boolean,hit?:boolean}} [options]
     *   bounds: counts in the host's size (screen edges, neighbours); hit: a press on it presses the host
     * @returns {Object|null} the attachment (dx, dy, scale, angle, alpha, visible may be changed freely)
     */
    add(obj, go, options = {}) {
        if (!obj || !go || obj.active === false) return null;
        const list = obj.attachments || (obj.attachments = []);
        if (list.length >= MAX_PER_OBJECT) { if (go.destroy) go.destroy(); return null; }
        const { dx = 0, dy = 0, scale = 1, angle = 0, behind = false, alpha = 1, bounds = true, hit = bounds } = options;
        const unit = options.unit || go.__unit || go.height || 1;
        const aspect = options.aspect || (go.width > 0 && go.height > 0 ? go.width / go.height : 1);
        const att = {
            go, host: obj, dx, dy, scale, angle, behind, alpha, visible: true, unit, aspect,
            inBounds: bounds, hit, hopMs: -1, dead: false,
            active: true,
            /** Rest rectangle (no motion), in world px: what bounds and hit tests use. */
            getBounds: () => {
                const g = glyphSize(att.host);
                const h = att.scale * g, w = h * att.aspect;
                const x = att.host.x + att.dx * g - w / 2, y = att.host.y + att.dy * g - h / 2;
                return { x, y, width: w, height: h, contains: (px, py) => px >= x && px <= x + w && py >= y && py <= y + h };
            }
        };
        list.push(att);
        this.hosts.add(obj);
        this.place(obj);
        return att;
    }

    list(obj) { return obj && obj.attachments ? obj.attachments.slice() : []; }

    remove(att) {
        if (!att || att.dead) return;
        const obj = att.host;
        const list = obj && obj.attachments;
        const i = list ? list.indexOf(att) : -1;
        if (i !== -1) list.splice(i, 1);
        this.kill(att);
        if (list && !list.length) this.hosts.delete(obj);
    }

    clear(obj) {
        if (!obj || !obj.attachments) return;
        for (const att of obj.attachments) this.kill(att);
        obj.attachments = null;
        this.hosts.delete(obj);
    }

    kill(att) {
        att.dead = true;
        att.active = false;
        if (att.go && att.go.destroy) att.go.destroy();
    }

    /** The host is gone: `ghosted` means its pop-out ghost now owns (and destroys) the display objects. */
    detach(obj, ghosted) {
        if (!obj || !obj.attachments) return;
        if (!ghosted) { this.clear(obj); return; }
        for (const att of obj.attachments) { att.dead = true; att.active = false; }
        obj.attachments = null;
        this.hosts.delete(obj);
    }

    /** Hide the host's own glyph (a drawing takes its place); captions and attachments stay. */
    hideGlyph(obj, hidden = true) {
        if (!obj) return;
        obj.glyphHidden = hidden;
        obj.alpha = hidden ? 0 : 1;
        this.place(obj);
    }

    /** Push the captions down by a share of G (0 puts them back), for a drawing bigger than the glyph. */
    padCaptions(obj, fraction) {
        const layout = obj && obj.componentLayout;
        if (!layout || !layout.allLanguageWords) return;
        const pad = fraction * glyphSize(obj);
        // MovementManager re-applies the English and Spanish lists after the full one: pad those too
        const lists = [...layout.allLanguageWords.map(g => g.words), layout.englishWords, layout.spanishWords];
        for (const words of lists) {
            for (const w of words || []) {
                if (w.baseY === undefined) w.baseY = w.offsetY;
                w.offsetY = w.baseY + pad;
            }
        }
        if (this.scene.movementManager) this.scene.movementManager.setObjectPosition(obj, obj.x, obj.y);
    }

    /** A little jump (a pulse when motion is reduced). */
    hop(att) { if (att && !att.dead) att.hopMs = 0; }

    update(delta) {
        if (!this.hosts.size) return;
        const dt = Math.min(Math.max(delta || 0, 0), 100);
        for (const obj of this.hosts) {
            if (!obj.attachments || !obj.attachments.length || obj.active === false) { this.hosts.delete(obj); continue; }
            for (const att of obj.attachments) {
                if (att.hopMs < 0) continue;
                att.hopMs += dt;
                if (att.hopMs >= HOP_MS) att.hopMs = -1;
            }
            this.place(obj);
        }
    }

    /** Put every attachment where its host is right now. */
    place(obj) {
        const list = obj && obj.attachments;
        if (!list || !list.length) return;
        const rest = restScale(obj), g = glyphSize(obj);
        const osx = obj.scaleX ?? rest, osy = obj.scaleY ?? rest;
        const mx = osx / rest || 0, my = osy / rest || 0;
        const a = (obj.angle || 0) * DEG, cos = Math.cos(a), sin = Math.sin(a);
        // the lift is an origin shift (text) or a child offset (shape): find the glyph's visual centre
        let lx = 0, ly = 0;
        if (obj.mainShape) { lx = (obj.mainShape.x || 0) * osx; ly = (obj.mainShape.y || 0) * osy; }
        else if (obj.originX !== undefined) { lx = (0.5 - obj.originX) * obj.width * osx; ly = (0.5 - obj.originY) * obj.height * osy; }
        const cx = obj.x + lx * cos - ly * sin, cy = obj.y + lx * sin + ly * cos;
        const hostAlpha = obj.glyphHidden ? (obj.poseAlpha ?? 1) : (obj.alpha ?? 1);
        for (const att of list) {
            let lift = 0, pulse = 1;
            if (att.hopMs > 0) {
                const s = Math.sin(Math.PI * att.hopMs / HOP_MS);
                if (this.reduced) pulse = 1 + 0.15 * s;
                else lift = HOP_HEIGHT * s * g;
            }
            const px = att.dx * g * mx, py = (att.dy * g - lift) * my;
            const k = att.scale * g / att.unit * pulse;
            const go = att.go;
            go.x = cx + px * cos - py * sin;
            go.y = cy + px * sin + py * cos;
            go.scaleX = k * mx;
            go.scaleY = k * my;
            go.angle = (obj.angle || 0) + att.angle;
            go.alpha = hostAlpha * att.alpha;
            go.visible = obj.visible !== false && att.visible;
            if (go.depth !== obj.depth && go.setDepth) go.setDepth(obj.depth || 0);
        }
        this.stack(obj, list);
    }

    /** Keep the display order: [behind..., host, front...] next to each other. */
    stack(obj, list) {
        const all = this.scene.children && this.scene.children.list;
        if (!Array.isArray(all)) return;
        let at = all.indexOf(obj);
        if (at === -1) return;
        let behind = 0;
        for (const att of list) if (att.behind) behind++;
        let b = at - behind, f = at + 1, ok = true;
        for (const att of list) {
            if (att.behind ? all[b++] !== att.go : all[f++] !== att.go) { ok = false; break; }
        }
        if (ok) return;
        const mine = list.filter(att => all.indexOf(att.go) !== -1);
        for (const att of mine) all.splice(all.indexOf(att.go), 1);
        at = all.indexOf(obj);
        all.splice(at + 1, 0, ...mine.filter(x => !x.behind).map(x => x.go));
        all.splice(at, 0, ...mine.filter(x => x.behind).map(x => x.go));
    }
}
