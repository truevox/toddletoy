/**
 * The globe toy's frame loop: flights, momentum, idle spin, the things' motion
 * and drawing. Runs only while something is moving. Mixed into GlobeToy.
 */
import { makeView, wrapLon, clampTilt } from './globe-math.js';
import { sampleFly } from './globe-anim.js';
import { layoutLabels } from './globe-labels.js';

export const IDLE_BEFORE_SPIN_MS = 3500;
const SPIN_DEG_PER_MS = 6 / 1000;
const MOMENTUM_DECAY = 0.93;
const MIN_VELOCITY = 0.002;

export const frameLoop = {
  // ── Frame loop (runs only while something is moving) ──────────────────────
  _requestFrame() {
    if (this._raf || !this._visible) return;
    this._raf = requestAnimationFrame(this._frame);
  },
  _stopLoop() { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; } },

  _selState(now) {
    const s = this._sel;
    if (!s) return null;
    const t = now - s.popAt;
    const amount = Math.min(1, (now - s.born) / 160);
    const scale = t > 0 && t < 450 ? 1 + 0.09 * Math.sin((Math.PI * t) / 450) : 1;
    return { country: s.country, amount, scale, active: now - s.born < 200 || t < 480 };
  },

  _onFrame(now) {
    this._raf = 0;
    if (!this._visible || !this.renderer) return;
    const dt = this._last ? Math.min(64, now - this._last) : 16;
    this._last = now;
    let moving = false;

    if (this._fly) {
      const f = this._fly;
      const done = sampleFly(f, now, this._tmp);
      this.lon = this._tmp.lon; this.lat = this._tmp.lat;
      if (Math.abs(this._tmp.zoom - this.zoom) > 1e-4) this._setZoom(this._tmp.zoom);
      this._dirty = true; moving = true;
      if (done) { this._fly = null; this._flyEnd = now; if (f.onDone) f.onDone(); }
    } else if (this.tracker.pointerCount > 0) {
      moving = false;
    } else if (Math.abs(this._vLon) > MIN_VELOCITY || Math.abs(this._vLat) > MIN_VELOCITY) {
      this.lon = wrapLon(this.lon + this._vLon * dt);
      this.lat = clampTilt(this.lat + this._vLat * dt);
      const decay = Math.pow(MOMENTUM_DECAY, dt / 16.67);
      this._vLon *= decay; this._vLat *= decay;
      if (Math.abs(this.lat) >= 60) this._vLat = 0;
      this._dirty = true; moving = true;
    } else {
      this._vLon = this._vLat = 0;
      // a held boat stays put on the sea; the Earth may turn under a held Sun
      if (this.autoSpin && !this.reducedMotion() && this.play.canSpin() && !this.things.holds('boat')) {
        const idle = now - this._lastInteract;
        if (idle > IDLE_BEFORE_SPIN_MS) {
          this.lon = wrapLon(this.lon + SPIN_DEG_PER_MS * dt * (this.zoom > 1 ? 1 / this.zoom : 1));
          this._dirty = true; moving = true;
        } else {
          this.cancel(this._idle.spin);
          this._idle.spin = this.after(IDLE_BEFORE_SPIN_MS - idle + 20, () => this._requestFrame());
        }
      }
    }

    const hopping = this.things.update(now, dt);
    if (hopping || this._hopping) this._dirty = true; // includes one last frame to land
    if (hopping) moving = true;
    this._hopping = hopping;
    const sel = this._selState(now);
    if (sel && sel.active) { moving = true; this._dirty = true; }
    if (this.particles.active) { this.particles.update(dt); moving = true; this._dirty = true; }
    let pulse = null;
    if (this._pulse && now < this._pulse.until) {
      pulse = { country: this._pulse.country, amount: 0.5 + 0.5 * Math.sin(now / 280) };
      moving = true; this._dirty = true;
    } else if (this._pulse) { this._pulse = null; this._dirty = true; }

    const interacting = this.tracker.pointerCount > 0 || this.things.active || !!this._fly || Math.abs(this._vLon) > MIN_VELOCITY || Math.abs(this._vLat) > MIN_VELOCITY;
    if (this.renderer.setQuality(interacting)) this._dirty = true;

    if (this._dirty) {
      this._dirty = false;
      const view = makeView(this.lon, this.lat);
      const r = this.renderer;
      const labels = layoutLabels({ view, S: r.S, cx: r.cx, cy: r.cy, w: r.w, h: r.h, zoom: this.zoom,
        scale: this.layout ? this.layout.labelScale : 1, countries: this._countries });
      r.draw(view, this._countries, sel, { pulse, labels, particles: this.particles, things: this.things });
    }
    if (moving) {
      this._raf = requestAnimationFrame(this._frame);
    } else {
      this._last = 0;
      this._syncDebug();
    }
  },

  /** Cheap state mirror for tests/devtools (written only when the view is at rest). */
  _syncDebug() {
    const d = this.container && this.container.dataset;
    if (!d || this.busy()) return; // costs layout reads and JSON: once, when the fingers lift
    d.lon = this.lon.toFixed(2); d.lat = this.lat.toFixed(2); d.zoom = this.zoom.toFixed(2);
    d.selected = this._sel ? this._sel.country.name : '';
    d.selLon = this._sel && this._sel.country.anchor ? this._sel.country.anchor.lon.toFixed(2) : '';
    d.selLat = this._sel && this._sel.country.anchor ? this._sel.country.anchor.lat.toFixed(2) : '';
    d.pulse = this._pulse ? this._pulse.country.name : '';
    d.flying = this._fly ? '1' : '0';
    this.things.debug(d);
  },
};
