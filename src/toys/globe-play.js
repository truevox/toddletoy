/**
 * Play layer of the globe toy: Surprise me, the passport,
 * the "ghost hand" gesture hint and keyboard control. Talks to GlobeToy through
 * its small public surface (flyTo, selectCountry, particles, audio, ui...).
 */
import { safeStorage } from '../utils/safeStorage.js';
import { Passport } from './globe-passport.js';
import { pickSurprise } from './globe-surprise.js';
import { metaFor, metaKey, WELL_KNOWN } from './globe-meta.js';

const HINT_IDLE_MS = 25000;
const PULSE_MS = 30000;

export class GlobePlay {
  constructor(toy) {
    this.toy = toy;
    this.passport = new Passport(safeStorage);
    this.lastSurprise = -1;
    this._t = { hint: 0, surprise: 0, nudge: 0 };
    this._ghost = false;
    this._byKey = null;
  }

  callbacks(onBack) {
    const t = this.toy;
    return {
      back: onBack,
      zoom: dir => { t.zoomStep(dir); t._poke(); },
      home: () => { t.goHome(); t._poke(); },
      surprise: () => this.surprise(),
      passport: () => this.togglePassport(),
      toggleMore: () => t.toggleMore(),
    };
  }

  // ── lifecycle ──────────────────────────────────────────────────────────────
  onShow() {
    const t = this.toy;
    this.passport.clear(); // a fresh passport for every visit
    t.ui.setZoomState(t.zoom, 1, 5);
    if (!this.passport.isLearned()) this._t.hint = t.after(1500, () => this.playHint());
  }

  onHide() { this.clearTimers(); this._ghost = false; }

  clearTimers() { for (const k of Object.keys(this._t)) { this.toy.cancel(this._t[k]); this._t[k] = 0; } }

  canSpin() { return !this.toy._sel && !this.toy.ui.passportOpen && !this._ghost; }

  /** A finger came down: no hint under it (lifting it arms the next one). */
  onUserInput() { this._stopGhost(); this.toy.cancel(this._t.hint); this._t.hint = 0; }
  onFirstTap() { this._stopGhost(); }
  onSpaceTap() { if (this.toy.ui.passportOpen) this.toy.ui.closePassport(); }

  // ── ghost-hand hint ────────────────────────────────────────────────────────
  armHint() {
    const t = this.toy;
    if (t._dragged && t._tapped && !this.passport.isLearned()) this.passport.markLearned();
    t.cancel(this._t.hint); this._t.hint = 0;
    if (!this.passport.isLearned()) this._t.hint = t.after(HINT_IDLE_MS, () => this.playHint());
  }

  playHint() {
    const t = this.toy;
    if (t.ui.passportOpen || this.passport.isLearned() || !t.renderer) return;
    if (t.busy()) { this.armHint(); return; }
    const { cx, cy, R } = t.renderer;
    const pick = t._countries.filter(c => c.alpha2 && WELL_KNOWN.has(c.alpha2) && c.capRadiusDeg >= 14)
      .sort((a, b) => t.distanceTo(a) - t.distanceTo(b))[0];
    if (pick && !t._sel) t._pulse = { country: pick, until: performance.now() + PULSE_MS };
    if (!t.reducedMotion()) {
      this._ghost = true;
      t.ui.playGhost(cx - 0.35 * R, cy + 0.2 * R, 0.7 * R);
      t.cancel(this._t.nudge);
      const nudge = () => t.flyTo(t.lon - 26, t.lat, t.zoom, { dur: 1300 });
      this._t.nudge = t.after(250, () => { nudge(); this._t.nudge = t.after(2000, () => { nudge(); this._t.nudge = t.after(1800, () => { this._ghost = false; t._lastInteract = performance.now() - 3500 + 800; t._requestFrame(); }); }); });
    }
    t._requestFrame();
  }

  _stopGhost() {
    this.toy.ui.stopGhost();
    this._ghost = false;
    this.toy.cancel(this._t.nudge); this._t.nudge = 0;
  }

  // ── passport ───────────────────────────────────────────────────────────────
  visit(country) { this.passport.stamp(metaKey(country)); }

  openPassport() {
    const t = this.toy;
    if (!this._byKey) this._byKey = new Map(t._countries.map(c => [metaKey(c), c]));
    const groups = {};
    for (const key of this.passport.list()) {
      const c = this._byKey.get(key);
      const m = c && metaFor(c);
      if (!m) continue;
      (groups[m.continentCode] = groups[m.continentCode] || []).push({ flag: c.flag, name: c.name });
    }
    t.ui.openPassport(groups);
  }

  togglePassport() {
    if (this.toy.ui.passportOpen) { this.toy.ui.closePassport(); this.toy._poke(); return; }
    this._stopGhost();
    this.openPassport();
  }

  // ── Surprise me ────────────────────────────────────────────────────────────
  surprise() {
    const t = this.toy;
    t.ui.closePassport(); this._stopGhost();
    const c = pickSurprise(t._countries, this.lastSurprise);
    this.lastSurprise = c.idx;
    t.audio.whoosh();
    t._sel = null; t._pulse = null; t.ui.hideCard();
    t.cancel(this._t.surprise);
    const reduced = t.reducedMotion();
    t.flyTo(c.anchor.lon, c.anchor.lat, t.zoom, { dur: 1500, spin: reduced ? 0 : 360 });
    this._t.surprise = t.after(reduced ? 0 : 1500, () => { t.selectCountry(c, { fly: false }); t._poke(); });
  }

  // ── keyboard ───────────────────────────────────────────────────────────────
  onKey(e) {
    const t = this.toy, ui = t.ui;
    const k = e.key;
    if (k === 'Escape') {
      if (!ui.passportOpen) return;
      ui.closePassport(); t._poke();
      e.preventDefault(); return;
    }
    if (ui.passportOpen) return;
    const onCanvas = e.target === t.canvas;
    const step = 10 / t.zoom;
    if (k === '+' || k === '=') t.zoomStep(1);
    else if (k === '-' || k === '_') t.zoomStep(-1);
    else if (k === 'ArrowLeft') t.setView(t.lon - step, t.lat);
    else if (k === 'ArrowRight') t.setView(t.lon + step, t.lat);
    else if (k === 'ArrowUp') t.setView(t.lon, t.lat + step);
    else if (k === 'ArrowDown') t.setView(t.lon, t.lat - step);
    else if ((k === 'Enter' || k === ' ') && onCanvas) {
      const r = t.canvas.getBoundingClientRect();
      t._handleTap(r.left + t.renderer.cx, r.top + t.renderer.cy);
    } else return;
    e.preventDefault();
    this._stopGhost();
    t._poke();
  }
}
