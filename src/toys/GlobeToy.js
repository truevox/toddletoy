/**
 * GlobeToy - a real spinning globe for toddlers.
 * Drag to spin (momentum), pinch / wheel / double-tap / buttons to zoom, tap a
 * country to fly to it, see its flag + name and hear it in each enabled
 * language. Play: Surprise me, and a passport of the countries visited this time.
 * Country outlines: Natural Earth 1:110m (public domain) via `world-atlas`.
 */
import { getGlobeData } from './globe-data.js';
import { GlobeRenderer } from './globe-render.js';
import { pickCountry } from './globe-pick.js';
import { makeView, clampTilt, wrapLon, unproject, angularDistance } from './globe-math.js';
import { createFly, clampZoom, zoomFromWheel, stepZoom, dragToDegrees, ZOOM_MIN, ZOOM_MAX } from './globe-anim.js';
import { speakText, cancelSpeech } from './toy-speech.js';
import { GlobeUI } from './globe-ui.js';
import { GestureTracker } from './globe-input.js';
import { GlobeAudio } from './globe-audio.js';
import { Particles } from './globe-fx.js';
import { computeAnchors } from './globe-labels.js';
import { speakableLanguages, localisedNames } from './globe-intl.js';
import { metaFor } from './globe-meta.js';
import { GlobePlay } from './globe-play.js';
import { GlobeThings } from './globe-things.js';
import { frameLoop, IDLE_BEFORE_SPIN_MS } from './globe-loop.js';

const SELECT_HOLD_MS = 12000;
const HOME_IDLE_MS = 45000;
const TAP_TOL_PX = 28;

export class GlobeToy {
  constructor(router, configManager = null) {
    this.router = router;
    this.configManager = configManager;
    this.container = null; this.renderer = null; this.ui = null; this.canvas = null; this.infoPanel = null;
    this.autoSpin = true;
    this.lon = -30; this.lat = 20; this.zoom = 1;
    this._vLon = 0; this._vLat = 0;
    this._raf = 0; this._last = 0; this._dirty = false; this._visible = false;
    this._lastInteract = 0;
    this._fly = null; this._flyEnd = 0;
    this._sel = null;               // { country, born, popAt }
    this._pulse = null;             // { country, until }
    this._timers = new Set();
    this._idle = { sel: 0, home: 0, spin: 0 };
    this._tmp = { lon: 0, lat: 0, zoom: 1 };
    this._countries = null;
    this._dragged = false; this._tapped = false;
    this.particles = new Particles();
    this.audio = new GlobeAudio(configManager);
    this.play = null; this.things = null;
    this._frame = now => this._onFrame(now);
    this._onResize = () => { this._resize(); this._requestFrame(); };
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  show() {
    if (!this._countries) { this._countries = getGlobeData().countries; computeAnchors(this._countries); }
    if (!this.container) this._build();
    this.container.style.display = 'block';
    if (!this._visible) {
      this._visible = true;
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);
    }
    this._resize();
    this.things.debug(this.container.dataset);
    this._last = 0;
    this._lastInteract = performance.now() - IDLE_BEFORE_SPIN_MS + 1200;
    this._dirty = true;
    this.play.onShow();
    this._requestFrame();
  }

  hide() {
    this._visible = false;
    this._stopLoop();
    this._clearTimers();
    this._fly = null; this._sel = null; this._pulse = null;
    this._vLon = this._vLat = 0;
    this.particles.clear();
    if (this.tracker) this.tracker.reset();
    if (this.things) this.things.release();
    if (this.play) this.play.onHide();
    if (this.ui) { this.ui.hideCard(); this.ui.dispose(); }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    cancelSpeech();
    this.audio.close();
    if (this.container) this.container.style.display = 'none';
  }

  destroy() {
    this.hide();
    this.audio.dispose();
    if (this.container && this.container.parentNode) this.container.parentNode.removeChild(this.container);
    this.container = null; this.renderer = null; this.canvas = null; this.infoPanel = null; this.ui = null; this.play = null; this.things = null;
  }

  setView(lon, lat) {
    this.lon = wrapLon(lon); this.lat = clampTilt(lat);
    this._dirty = true; this._requestFrame();
  }
  getView() { return { lon: this.lon, lat: this.lat, zoom: this.zoom }; }

  // ── DOM + input wiring ─────────────────────────────────────────────────────
  _build() {
    this.play = new GlobePlay(this);
    this.ui = new GlobeUI(this.play.callbacks(() => this.router.navigate('/')));
    this.container = this.ui.root;
    this.canvas = this.ui.canvas;
    this.infoPanel = this.ui.infoPanel;
    document.body.appendChild(this.container);
    this.renderer = new GlobeRenderer(this.ui.bg, this.canvas);
    this.things = new GlobeThings(this);

    this.tracker = new GestureTracker({
      onStart: () => { this._clearIdleTimers(); this._lastInteract = performance.now(); this._vLon = this._vLat = 0; this._fly = null; this.play.onUserInput(); },
      onDrag: (dx, dy, dt) => this._drag(dx, dy, dt),
      onPinch: p => { this._dragged = true; this._setZoom(this.zoom * p.ratio); this._drag(p.dx, p.dy, 16, true); },
      onTap: (x, y) => { this._tapped = true; this._handleTap(x, y); },
      onDoubleTap: (x, y) => this._doubleTap(x, y),
      onEnd: ({ fling }) => { if (!fling) this._vLon = this._vLat = 0; this._poke(); this._requestFrame(); },
    });
    const c = this.canvas;
    // A press on the Sun (or another thing) belongs to it; the rest turn the globe.
    c.addEventListener('pointerdown', e => {
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ }
      if (!this.things.down(e)) this.tracker.down(e);
    });
    c.addEventListener('pointermove', e => { if (!this.things.move(e)) this.tracker.move(e); });
    c.addEventListener('pointerup', e => { if (!this.things.up(e)) this.tracker.up(e, false); });
    c.addEventListener('pointercancel', e => { if (!this.things.up(e)) this.tracker.up(e, true); });
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this._setZoom(zoomFromWheel(this.zoom, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, e.ctrlKey));
      this._poke(); this._requestFrame();
    }, { passive: false });
    this.container.addEventListener('keydown', e => this.play.onKey(e));
  }

  _resize() {
    if (!this.renderer) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    const l = this.ui.applyLayout(w, h);
    this.layout = l;
    this.renderer.resize(w, h, dpr, l.cx, l.cy, l.R);
    this.renderer.setZoom(this.zoom);
    this.things.place();
    this._dirty = true;
  }

  reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }

  // ── Timers ─────────────────────────────────────────────────────────────────
  after(ms, fn) {
    const id = setTimeout(() => { this._timers.delete(id); if (this._visible) fn(); }, ms);
    this._timers.add(id);
    return id;
  }
  cancel(id) { if (id) { clearTimeout(id); this._timers.delete(id); } }
  _clearTimers() { for (const t of this._timers) clearTimeout(t); this._timers.clear(); this._idle = { sel: 0, home: 0, spin: 0 }; if (this.play) this.play.clearTimers(); }
  _clearIdleTimers() { for (const k of ['sel', 'home', 'spin']) { this.cancel(this._idle[k]); this._idle[k] = 0; } }

  /** Re-arm the idle timers after an interaction has finished. */
  _poke() {
    this._lastInteract = performance.now();
    this._clearIdleTimers();
    // a country's, an animal's or the ocean's card all put themselves away
    if (this.infoPanel.classList.contains('gt-show')) this._idle.sel = this.after(SELECT_HOLD_MS, () => this.clearSelection());
    if (this.zoom > ZOOM_MIN + 0.05) this._idle.home = this.after(HOME_IDLE_MS, () => { if (!this.busy()) this.goHome(); });
    this.play.armHint();
    this.things.place();
  }

  /** Is a finger on the globe or on one of its things? */
  busy() { return this.tracker.pointerCount > 0 || this.things.active; }
  redraw() { this._dirty = true; this._requestFrame(); }
  onThingStart(kind) { if (kind === 'boat') { this._vLon = this._vLat = 0; this._fly = null; } this._clearIdleTimers(); this._lastInteract = performance.now(); this.play.onUserInput(); }
  onThingEnd() { this._poke(); this.redraw(); this._syncDebug(); }

  clearSelection() {
    this._sel = null; this._dirty = true;
    this.ui.hideCard();
    this.things.place();
    this._lastInteract = performance.now() - IDLE_BEFORE_SPIN_MS + 1000;
    this._requestFrame();
  }

  // ── View control ───────────────────────────────────────────────────────────
  _setZoom(z) {
    this.zoom = clampZoom(z);
    if (this.renderer) this.renderer.setZoom(this.zoom);
    if (this.ui) this.ui.setZoomState(this.zoom, ZOOM_MIN, ZOOM_MAX);
    const home = this.zoom > ZOOM_MIN + 0.05; // the home button comes and goes
    if (home !== this._hadHome) { this._hadHome = home; if (this.things) this.things.place(); }
    this._dirty = true;
  }

  flyTo(lon, lat, zoom = this.zoom, { dur = 600, spin = 0, onDone = null } = {}) {
    this._vLon = this._vLat = 0;
    this._lastInteract = performance.now();
    if (this.reducedMotion()) {
      this.lon = wrapLon(lon); this.lat = clampTilt(lat); this._setZoom(zoom);
      this._fly = null; this._flyEnd = performance.now();
      if (onDone) onDone();
    } else {
      this._fly = createFly({ lon: this.lon, lat: this.lat, zoom: this.zoom }, { lon, lat, zoom }, performance.now(), dur, spin);
      this._fly.onDone = onDone;
    }
    this._dirty = true; this._requestFrame();
    this._syncDebug();
  }

  goHome() { this.flyTo(this.lon, this.lat, 1, { dur: 700 }); this._lastInteract = performance.now() - IDLE_BEFORE_SPIN_MS + 700; }
  zoomStep(dir) { this.flyTo(this.lon, this.lat, stepZoom(this.zoom, dir), { dur: 260 }); }

  _drag(dx, dy, dt, noMomentum = false) {
    this._dragged = true;
    const { dLon, dLat } = dragToDegrees(dx, dy, this.renderer.R, this.zoom, this.lat);
    this.lon = wrapLon(this.lon + dLon);
    this.lat = clampTilt(this.lat + dLat);
    if (!noMomentum) {
      this._vLon = this._vLon * 0.5 + (dLon / dt) * 0.5;
      this._vLat = this._vLat * 0.5 + (dLat / dt) * 0.5;
    }
    this._lastInteract = performance.now();
    this._dirty = true; this._requestFrame();
  }

  _doubleTap(x, y) {
    if (this.things.tap(x, y, true)) return; // poking an animal twice is not a zoom
    const ll = this._unprojectClient(x, y);
    if (this.zoom < 2) this.flyTo(ll ? ll.lon : this.lon, ll ? ll.lat : this.lat, 2.8, { dur: 450 });
    else this.goHome();
  }

  _unprojectClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const { cx, cy, S } = this.renderer;
    return unproject((clientX - rect.left - cx) / S, (cy - (clientY - rect.top)) / S, makeView(this.lon, this.lat));
  }

  // ── Tap + selection ────────────────────────────────────────────────────────
  _hit(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const { cx, cy, S } = this.renderer;
    const nx = (clientX - rect.left - cx) / S, ny = (cy - (clientY - rect.top)) / S;
    if (nx * nx + ny * ny > 1) return { space: true };
    const hit = pickCountry(this._countries, makeView(this.lon, this.lat), nx, ny, S, TAP_TOL_PX);
    return hit ? { country: hit.country } : { ocean: true };
  }

  _handleTap(clientX, clientY) {
    if (!this.renderer || !this._countries) return;
    if (this.things.tap(clientX, clientY)) { this._pulse = null; this.play.onFirstTap(); return; }
    const h = this._hit(clientX, clientY);
    if (h.space) { this.play.onSpaceTap(); return; }
    this._pulse = null; this.play.onFirstTap();
    if (h.country) this.selectCountry(h.country, { fly: true });
    else this.selectOcean();
  }

  /** Select a country: fly to it, pop, card, passport, sound and speech. */
  selectCountry(country, { fly = true, silent = false } = {}) {
    const now = performance.now();
    const a = country.anchor;
    let popAt = now;
    if (fly && a) {
      this.flyTo(a.lon, a.lat, this.zoom, { dur: 600 });
      popAt = this._fly ? now + 560 : now;
    }
    this._sel = { country, born: now, popAt };
    this.play.visit(country);
    const names = localisedNames(country, speakableLanguages(this.configManager));
    const meta = metaFor(country);
    const more = [];
    if (meta && meta.capital) more.push(['🏛 CAPITAL', meta.capital]);
    for (const n of names.slice(1)) more.push([n.code.toUpperCase(), n.name]);
    this.ui.showCard({ flag: country.flag, name: names[0].name, sub: meta ? meta.continent : '', more });
    this.things.place();
    this.ui.announce(`${names[0].name}${meta ? ', ' + meta.continent : ''}`);
    if (!silent) {
      this.audio.pop();
      this.speakNames(names);
    }
    this.sparkle();
    this._dirty = true; this._requestFrame();
    this._syncDebug();
  }

  selectOcean() {
    this._sel = null;
    this.ui.showCard({ flag: '🌊', name: 'Ocean', sub: '', more: [] });
    this.things.place();
    this.ui.announce('Ocean');
    this.audio.pop();
    speakText(this.configManager, 'Ocean', 1.1, 'en-US');
    this._dirty = true; this._requestFrame();
  }

  /** An animal's card. It is not a country: no selection, no passport. */
  showAnimal(card) {
    this._sel = null;
    this.ui.showCard(card);
    this.things.place();
    this.ui.announce(card.name);
    this.redraw();
    this._syncDebug();
  }

  speakNames(names) {
    names.forEach((n, i) => speakText(this.configManager, n.name, 1.1, n.lang, i > 0));
  }

  sparkle() {
    const { cx, cy } = this.renderer;
    const reduced = this.reducedMotion();
    this.particles.burst(cx, cy, reduced ? 6 : 14, 0, 0.14);
    this._requestFrame();
  }

  toggleMore() { this.ui.setExpanded(!this.ui.expanded); this._poke(); }

  distanceTo(country) {
    const a = country.anchor;
    return a ? angularDistance(this.lon, this.lat, a.lon, a.lat) : Math.PI;
  }
}

Object.assign(GlobeToy.prototype, frameLoop);
