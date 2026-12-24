/**
 * The things to play with on the globe (the Sun, the animals and the boat): who a press
 * belongs to, and drawing them in the right order. A press that lands on none of
 * them is left to the globe's own gestures.
 */
import { NightLayer, drawSun } from './globe-night.js';
import { sunDirection, keepClear } from './globe-sun.js';
import { vecLon, vecLat } from './globe-boat.js';
import { Critters } from './globe-critters.js';
import { Ship } from './globe-ship.js';
import { makeView } from './globe-math.js';
import { speakableLanguages } from './globe-intl.js';
import { animalNames } from './globe-animals.js';

/** Where the Sun starts, in globe radii from the centre (y down): upper left, part night. */
const SUN_START = { u: -0.85, v: -0.85 };

export class GlobeThings {
  constructor(toy) {
    this.toy = toy;
    this.night = new NightLayer();
    this.critters = new Critters();
    this.ship = new Ship(toy._countries);
    this.sunPref = { ...SUN_START };
    this.sunPos = { x: 0, y: 0 };
    this.sunVec = sunDirection(SUN_START.u, SUN_START.v);
    this.held = new Map(); // pointerId -> 'sun' | 'boat'
  }

  get active() { return this.held.size > 0; }
  sunRadius() { const r = this.toy.renderer; return Math.min(r.w, r.h) < 520 ? 22 : 30; }

  _holds(kind) { for (const k of this.held.values()) if (k === kind) return true; return false; }

  _local(e) {
    const b = this.toy.canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }

  _view() { return makeView(this.toy.lon, this.toy.lat); }

  _animalAt(x, y) { return this.critters.hit(x, y, this._view(), this.toy.renderer); }

  /** Which thing is under (x, y)? The boat first, then an animal, then the Sun. */
  hit(x, y) {
    if (this.ship.hit(x, y, this._view(), this.toy.renderer)) return 'boat';
    if (this._animalAt(x, y)) return 'animal';
    const s = this.sunPos;
    if (Math.hypot(x - s.x, y - s.y) <= Math.max(28, this.sunRadius() + 8)) return 'sun';
    return null;
  }

  down(e) {
    if (!this.toy.renderer) return false;
    const p = this._local(e);
    const kind = this.hit(p.x, p.y);
    // animals are poked by a tap, so a drag that starts on one still turns the globe
    if (!kind || kind === 'animal') return false;
    if (this._holds(kind)) return true; // a second finger on it: not a tap on the country beneath
    this.held.set(e.pointerId, kind);
    this.toy.onThingStart(kind);
    if (kind === 'boat') this.toy.audio.toot();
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
    else this.ship.letGo(performance.now());
    this.toy.onThingEnd();
    return true;
  }

  _drag(kind, p) {
    if (kind === 'sun') {
      const { w, h } = this.toy.renderer;
      this.sunPos = keepClear(p.x, p.y, this.sunRadius(), w, h);
      this._light();
    } else {
      this.ship.steer(p.x, p.y);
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
    this.debug(this.toy.container.dataset);
  }

  /** True if a tap at client (x, y) was on an animal (and pokes it). */
  tap(clientX, clientY, silent = false) {
    const p = this._local({ clientX, clientY });
    const a = this._animalAt(p.x, p.y);
    if (!a) return false;
    if (!silent) this._poke(a);
    return true;
  }

  _poke(a) {
    const toy = this.toy;
    const names = animalNames(a, speakableLanguages(toy.configManager));
    this.critters.poke(a, performance.now());
    this.poked = a.id;
    toy.showAnimal({ flag: a.emoji, name: names[0].name, sub: '', more: names.slice(1).map(n => [n.code.toUpperCase(), n.name]) });
    toy.audio.chirp(a.pitch);
    toy.speakNames(names);
  }

  /** Move the boat; true while something is still animating. */
  update(now, dt) {
    this.ship.update(now, dt, this.toy, this._view());
    const boat = !this.toy.reducedMotion() && this.ship.moving(now);
    return this._holds('boat') || boat || this.critters.moving(now);
  }

  /** Drop every finger (leaving the page). */
  release() {
    if (this._holds('sun')) this._store();
    this.held.clear();
    this.critters.reset();
    this.ship.reset();
  }

  /** Over the countries: the dark side and its lights. */
  drawNight(ctx, r, view) {
    this.night.drawShade(ctx, this.sunVec, r.cx, r.cy, r.S, r.dpr);
    this.night.drawCities(ctx, view, this.sunVec, r.cx, r.cy, r.S, r.zoom, r.w, r.h);
  }

  /** On the ground, under the names. */
  drawGround(ctx, r, view) {
    const now = performance.now(), still = this.toy.reducedMotion();
    this.critters.draw(ctx, view, r, now, still);
    this.ship.draw(ctx, view, r, now, still);
  }

  drawTop(ctx) {
    drawSun(ctx, this.sunPos.x, this.sunPos.y, this.sunRadius(), this._holds('sun'));
  }

  debug(d) {
    const b = this.toy.canvas.getBoundingClientRect();
    d.sun = `${Math.round(b.left + this.sunPos.x)},${Math.round(b.top + this.sunPos.y)}`;
    d.sunZ = this.sunVec.z.toFixed(2);
    const g = this.toy.renderer;
    d.globe = `${Math.round(b.left + g.cx)},${Math.round(b.top + g.cy)},${Math.round(g.S)}`;
    d.poked = this.poked || '';
    const view = this._view(), list = [];
    for (const a of this.critters.list) {
      const p = this.critters.project(a, view, this.toy.renderer);
      if (p.z > 0.4) list.push([a.id, Math.round(b.left + p.x), Math.round(b.top + p.y)]);
    }
    d.animals = JSON.stringify(list);
    const s = this.ship.project(view, this.toy.renderer);
    d.boat = s.z > 0.15 ? `${Math.round(b.left + s.x)},${Math.round(b.top + s.y)}` : '';
    const lon = vecLon(this.ship.boat.v), lat = vecLat(this.ship.boat.v);
    d.boatPos = `${lon.toFixed(2)},${lat.toFixed(2)}`;
    d.boatLand = this.ship.isLand(lon, lat) ? '1' : '0';
  }
}
