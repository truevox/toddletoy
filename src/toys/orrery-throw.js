/**
 * The little tray of things to throw. Balls are handed to orrery-drop; comets fly under the Sun's gravity in world coordinates, so the camera's
 * zoom, pan and follow all work on them. They ignore the time controls.
 * The tray takes its own pointers, so picking something up never scrubs time
 * (another finger on the sky still can).
 */
import { screenToWorld, scaleOf } from './orrery-camera.js';
import {
  MAX_COMETS, makeComet, advanceComet, hasLeft, flickToWorld, makeSampler, addSample, releaseVelocity,
} from './orrery-comet.js';
import { drawCometAt, tailLength, cometRadius, drawFlare, paintTrayIcon } from './orrery-throw-draw.js';
import { burst } from './orrery-sky.js';
import { BallDrops } from './orrery-drop.js';
import { drawBallAt } from './orrery-ball-draw.js';

const SLOP = 9, ITEM = 52, FLARE_S = 0.55, OFF = 160;
const _v = { x: 0, y: 0 }, _w = { x: 0, y: 0 };

export class ThrowTray {
  constructor(toy) {
    this.t = toy;
    this.comets = [];
    this.held = new Map();
    this.flare = { x: 0, y: 0, age: -1 };
    this.el = null;
    this.items = {};
    this._shown = -1;
    this.drops = new BallDrops(toy);
  }

  build(root) {
    const el = document.createElement('div');
    el.className = 'orr-tray';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Things to throw');
    this.el = el;
    this._addItem('comet', 'Comet');
    this._addItem('ball', 'Ball');
    root.appendChild(el);
    this._publish();
    this.drops._publish();
  }

  _addItem(kind, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `orr-toss orr-toss-${kind}`;
    b.setAttribute('aria-label', label);
    const c = document.createElement('canvas');
    paintTrayIcon(c, kind);
    b.appendChild(c);
    b.addEventListener('pointerdown', e => this._down(kind, b, e));
    b.addEventListener('pointermove', e => this._move(e));
    b.addEventListener('pointerup', e => this._up(e));
    b.addEventListener('pointercancel', e => this._cancel(e));
    b.addEventListener('lostpointercapture', e => this._cancel(e));
    b.addEventListener('animationend', () => b.classList.remove('orr-wobble'));
    b.addEventListener('click', e => { if (e.detail === 0) this._poke(kind); }); // keyboard
    this.items[kind] = b;
    this.el.appendChild(b);
  }

  /** Bottom-left corner of the free sky, clear of every control. */
  layout() {
    if (!this.el) return;
    const f = this.t.free;
    this.el.hidden = this.t.mode !== 'orbit';
    this.el.style.top = `${Math.round(f.y + f.h - ITEM - 6)}px`;
    this.el.style.left = `${Math.round(f.x + 8)}px`;
    if (this.t.mode !== 'orbit') this.clear();
  }

  get holding() { return this.held.size > 0; }

  // ── pointers ──────────────────────────────────────────────────────────────
  _down(kind, button, e) {
    e.preventDefault();
    try { button.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    const h = { kind, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, out: false, samples: makeSampler() };
    addSample(h.samples, h.x, h.y, e.timeStamp);
    this.held.set(e.pointerId, h);
  }

  _move(e) {
    const h = this.held.get(e.pointerId);
    if (!h) return;
    h.x = e.clientX; h.y = e.clientY;
    if (!h.out && Math.hypot(h.x - h.sx, h.y - h.sy) > SLOP) h.out = true;
    addSample(h.samples, h.x, h.y, e.timeStamp);
  }

  _up(e) {
    this._move(e);
    const h = this.held.get(e.pointerId);
    if (!h) return;
    this.held.delete(e.pointerId);
    if (!h.out) { this._poke(h.kind); return; }
    if (this.t.mode !== 'orbit' || this._overTray(h.x, h.y)) return; // put away
    releaseVelocity(h.samples, e.timeStamp, _v);
    this._release(h, _v);
  }

  _cancel(e) { this.held.delete(e.pointerId); }

  _overTray(x, y) {
    const r = this.el.getBoundingClientRect();
    return x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10;
  }

  _poke(kind) {
    const b = this.items[kind];
    b.classList.remove('orr-wobble');
    void b.offsetWidth; // restart the wobble
    b.classList.add('orr-wobble');
    this.t.chimes.blip(kind === 'comet' ? 0 : 1);
  }

  _release(h, v) {
    if (h.kind === 'ball') { this.drops.release(h.x, h.y, v); return; }
    const { view, cam } = this.t;
    screenToWorld(view, cam, h.x, h.y, _w);
    flickToWorld(v.x, v.y, view.base, cam.z, _v);
    this.launch(_w.x, _w.y, _v.x, _v.y);
  }

  launch(x, y, vx, vy) {
    let flying = 0;
    for (const c of this.comets) if (!c.fading) flying++;
    if (flying >= MAX_COMETS) this.comets.find(c => !c.fading).fading = true;
    if (this.comets.length >= MAX_COMETS + 2) this.comets.shift();
    this.comets.push(makeComet(x, y, vx, vy));
    this._publish();
  }

  // ── frame ─────────────────────────────────────────────────────────────────
  step(dt) {
    this.drops.step(dt);
    const { view, cam } = this.t, s = scaleOf(view, cam), list = this.comets;
    let kept = 0, ended = null;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const sun = advanceComet(c, dt);
      const x = view.cx + (c.x - cam.fx) * s, y = view.cy + (c.y - cam.fy) * s;
      if (sun) { ended = 'sun'; this._fellIn(c); } else if (c.fade >= 1) ended = 'faded';
      else if (hasLeft(c, x < -OFF || y < -OFF || x > view.w + OFF || y > view.h + OFF)) ended = 'left';
      else list[kept++] = c;
    }
    list.length = kept;
    if (this.flare.age >= 0 && (this.flare.age += dt) > FLARE_S) this.flare.age = -1;
    if (ended) { this.t.ui.root.dataset.cometEnd = ended; this._publish(); }
  }

  _fellIn(c) {
    this.t.chimes.pff();
    if (this.t.reduced) return;
    Object.assign(this.flare, { x: c.x, y: c.y, age: 0 });
    const { view, cam } = this.t, s = scaleOf(view, cam);
    burst(this.t.S.particles, view.cx + (c.x - cam.fx) * s, view.cy + (c.y - cam.fy) * s, 7);
  }

  draw(ctx) {
    const { view, cam, S } = this.t, s = scaleOf(view, cam), r = cometRadius(s);
    if (this.flare.age >= 0) {
      drawFlare(ctx, view.cx + (this.flare.x - cam.fx) * s, view.cy + (this.flare.y - cam.fy) * s,
        this.flare.age / FLARE_S, Math.max(18, S.pr[0]));
    }
    for (const c of this.comets) {
      const d = Math.hypot(c.x, c.y) || 1;
      drawCometAt(ctx, view.cx + (c.x - cam.fx) * s, view.cy + (c.y - cam.fy) * s, r,
        c.x / d, c.y / d, tailLength(d, s), 1 - c.fade);
    }
    this.drops.draw(ctx);
    for (const h of this.held.values()) {
      if (!h.out) continue;
      if (h.kind === 'ball') drawBallAt(ctx, h.x, h.y, this.drops.radius() + 2);
      else this._drawHeld(ctx, h, s);
    }
  }

  _drawHeld(ctx, h, s) {
    const dx = h.x - this.t.S.px[0], dy = h.y - this.t.S.py[0], px = Math.hypot(dx, dy) || 1;
    drawCometAt(ctx, h.x, h.y, 10, dx / px, dy / px, tailLength(px / s, s));
  }

  _publish() {
    const root = this.t.ui?.root;
    if (root && this._shown !== this.comets.length) root.dataset.comets = String((this._shown = this.comets.length));
  }

  clear() {
    this.comets.length = 0;
    this.held.clear();
    this.flare.age = -1;
    this.drops.clear();
    this._publish();
  }
}
