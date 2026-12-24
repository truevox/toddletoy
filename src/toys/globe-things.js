/**
 * The things to play with on the globe (just the Sun so far): who a press
 * belongs to, and drawing them in the right order. A press that lands on none of
 * them is left to the globe's own gestures.
 */
import { NightLayer, drawSun } from './globe-night.js';
import { sunDirection, keepClear } from './globe-sun.js';

/** Where the Sun starts, in globe radii from the centre (y down): upper left, part night. */
const SUN_START = { u: -0.85, v: -0.85 };

export class GlobeThings {
  constructor(toy) {
    this.toy = toy;
    this.night = new NightLayer();
    this.sunPref = { ...SUN_START };
    this.sunPos = { x: 0, y: 0 };
    this.sunVec = sunDirection(SUN_START.u, SUN_START.v);
    this.held = new Map(); // pointerId -> 'sun'
  }

  get active() { return this.held.size > 0; }
  sunRadius() { const r = this.toy.renderer; return Math.min(r.w, r.h) < 520 ? 22 : 30; }

  _holds(kind) { for (const k of this.held.values()) if (k === kind) return true; return false; }

  _local(e) {
    const b = this.toy.canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }

  /** Which thing is under (x, y)? Animals and the boat will come before the Sun. */
  hit(x, y) {
    const s = this.sunPos;
    if (Math.hypot(x - s.x, y - s.y) <= Math.max(28, this.sunRadius() + 8)) return 'sun';
    return null;
  }

  down(e) {
    if (!this.toy.renderer) return false;
    const p = this._local(e);
    const kind = this.hit(p.x, p.y);
    if (!kind || this._holds(kind)) return false;
    this.held.set(e.pointerId, kind);
    this.toy.onThingStart();
    this._drag(kind, p);
    return true;
  }

  move(e) {
    const kind = this.held.get(e.pointerId);
    if (!kind) return false;
    this._drag(kind, this._local(e));
    return true;
  }

  up(e) {
    const kind = this.held.get(e.pointerId);
    if (!kind) return false;
    this.held.delete(e.pointerId);
    if (kind === 'sun') { this._store(); this.place(); }
    this.toy.onThingEnd();
    return true;
  }

  _drag(kind, p) {
    if (kind === 'sun') {
      const { w, h } = this.toy.renderer;
      this.sunPos = keepClear(p.x, p.y, this.sunRadius(), w, h);
      this._light();
    }
    this.toy.redraw();
  }

  _light() {
    const { cx, cy, R } = this.toy.renderer;
    this.sunVec = sunDirection((this.sunPos.x - cx) / R, (this.sunPos.y - cy) / R);
  }

  /** Remember where the Sun was let go, nudged off any button underneath. */
  _store() {
    const { cx, cy, R } = this.toy.renderer;
    const p = this._clear(this.sunPos.x, this.sunPos.y);
    this.sunPref = { u: (p.x - cx) / R, v: (p.y - cy) / R };
  }

  _clear(x, y) {
    const { renderer: r, ui } = this.toy;
    const els = [ui.back, ui.zoomIn, ui.zoomOut, ui.homeBtn, ui.surpriseBtn, ui.passBtn];
    if (ui.infoPanel.classList.contains('gt-show')) els.push(ui.infoPanel);
    const rects = els.map(e => e.getBoundingClientRect()).filter(b => b.width > 0);
    return keepClear(x, y, this.sunRadius() + 6, r.w, r.h, rects);
  }

  /** Re-seat the Sun after the screen or the buttons change. */
  place() {
    const r = this.toy.renderer;
    if (!r || this._holds('sun')) return;
    const p = this._clear(r.cx + this.sunPref.u * r.R, r.cy + this.sunPref.v * r.R);
    if (Math.abs(p.x - this.sunPos.x) < 0.5 && Math.abs(p.y - this.sunPos.y) < 0.5) return;
    this.sunPos = p;
    this._light();
    this.toy.redraw();
  }

  /** Drop every finger (leaving the page). */
  release() {
    if (this._holds('sun')) this._store();
    this.held.clear();
  }

  /** Over the countries: the dark side and its lights. */
  drawNight(ctx, r, view) {
    this.night.drawShade(ctx, this.sunVec, r.cx, r.cy, r.S, r.dpr);
    this.night.drawCities(ctx, view, this.sunVec, r.cx, r.cy, r.S, r.zoom, r.w, r.h);
  }

  drawTop(ctx) {
    drawSun(ctx, this.sunPos.x, this.sunPos.y, this.sunRadius(), this._holds('sun'));
  }

  debug(d) {
    const b = this.toy.canvas.getBoundingClientRect();
    d.sun = `${Math.round(b.left + this.sunPos.x)},${Math.round(b.top + this.sunPos.y)}`;
    d.sunZ = this.sunVec.z.toFixed(2);
  }
}
