/**
 * AtomsToy - balls that hold hands. Hydrogen has one hand, oxygen two,
 * nitrogen three, carbon four. This class owns the lifecycle, the frame loop
 * and input; the rules, motion, drawing and sound live beside it.
 */
import { World } from './world.js';
import { canAddHand, freeHands } from './rules.js';
import { computeLayout, trayHit } from './layout.js';
import { makeSprites } from './sprites.js';
import { drawBackground, drawTray, drawAtoms, drawNames, boundsOf } from './draw.js';
import { Effects, drawGlow } from './fx.js';
import { AtomAudio } from './audio.js';
import { buildUI } from './ui.js';
import { labelFor, spokenNames } from './names.js';
import { displayFormula } from './molecules.js';
import { enabledLanguages } from '../globe-intl.js';
import { speakText, cancelSpeech } from '../toy-speech.js';

const TAP_MS = 450, SLOP = 10;
const SETTLE = 0.6;       // seconds of stillness before the loop stops
const SETTLE_MAX = 4;     // and it stops anyway this long after the last thing happened
const STILL = 0.15;       // px a ball may creep in one frame and still count as still

export class AtomsToy {
  constructor(router, configManager = null) {
    this.router = router;
    this.configManager = configManager;
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.rafId = null;
    this._visible = false;
    this._lastNow = 0;
    this._wall = 0;
    this._mq = null;
    this.world = null;
    this.effects = new Effects();
    this.audio = new AtomAudio(configManager);
    this.pointers = new Map();   // pointer id -> { sx, sy, dx, dy, t, moved, tray }
    this._box = { left: 0, top: 0, right: 0, bottom: 0 };
    this._placed = [];
    this.ringMode=false;this.ringStart=0;
    this._loop = now => this._tick(now);
    this._resize = () => { this._relayout(); this._wake(); };
  }

  get reduced() {
    try { return !!this._mq?.matches; } catch (_) { return false; }
  }

  // ── Lifecycle ───────────────────────────────────────────────────────────
  show() {
    if (!this.container) {
      this._mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      this.ui = buildUI(() => this.router.navigate('/'), slot => this._popOut(slot), () => this._setRing(!this.ringMode));
      this.container = this.ui.root;
      this.canvas = this.ui.canvas;
      this.ctx = this.canvas.getContext('2d');
      this._bindCanvas();
      document.body.appendChild(this.container);
    }
    this.container.style.display = 'block';
    if (!this._visible) {
      this._visible = true;
      window.addEventListener('resize', this._resize);
      window.addEventListener('orientationchange', this._resize);
    }
    this._lang = enabledLanguages(this.configManager)[0];
    this._relayout();
    this._wake();
  }

  hide() {
    this._visible = false;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('orientationchange', this._resize);
    this.pointers.clear();
    this._setRing(false);
    this.world?.clear();
    this.effects.clear();
    if (this.ui) this.ui.live.textContent = '';
    this.audio.close();
    cancelSpeech();
    if (this.container) this.container.style.display = 'none';
  }

  destroy() {
    this.hide();
    this.container?.parentNode?.removeChild(this.container);
    this.container = null; this.canvas = null; this.ctx = null; this.ui = null;
    this.world = null; this.sprites = null;
  }

  _relayout() {
    if (!this.canvas) return;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const layout = computeLayout(w, h, this.ui.sab.offsetHeight || 0, this._safeTop());
    if (this.world) this.world.setLayout(layout); else this.world = new World(layout);
    this.layout = layout;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    if (!this.sprites || this.sprites.r !== layout.r || this.sprites.dpr !== dpr) this.sprites = makeSprites(layout.r, dpr);
    const g = this.ctx?.createLinearGradient?.(0, 0, 0, h);
    if (g) { g.addColorStop(0, '#fdf3ea'); g.addColorStop(0.55, '#f3eafb'); g.addColorStop(1, '#dbeafc'); }
    this._bg = g || '#f3eafb';
    layout.tray.forEach((t, i) => {
      const s = this.ui.tray[i].style;
      s.left = `${t.x}px`; s.top = `${t.y}px`; s.width = s.height = `${t.r * 2}px`;
    });
  }

  _safeTop() {
    try { return parseFloat(getComputedStyle(this.container).getPropertyValue('--sat')) || 0; } catch (_) { return 0; }
  }

  // ── Loop ────────────────────────────────────────────────────────────────
  _tick(now) {
    this.rafId = null;
    if (!this._visible) return;
    const dt = this._lastNow ? Math.min(0.1, (now - this._lastNow) / 1000) : 0.016;
    this._lastNow = now;
    this._wall += dt;
    for (const e of this.world.step(dt)) this._event(e);
    this.effects.step(dt);
    this._draw();
    if (this._asleepAfter(dt)) this._lastNow = 0;
    else this.rafId = requestAnimationFrame(this._loop);
  }

  /** Start drawing again (input, resize, show); it stops by itself. */
  _wake() {
    this._quiet = 0; this._idle = 0;
    if (this._visible && !this.rafId) this.rafId = requestAnimationFrame(this._loop);
  }

  /** True once nothing has needed drawing for a moment, to spare the battery. */
  _asleepAfter(dt) {
    const world = this.world;
    let busy = this.pointers.size > 0 || this.effects.list.length > 0 || world.leaving.length > 0;
    for (const m of world.done.values()) if (m.wait > 0) busy = true;
    let moving = false;
    for (const b of world.bodies.values()) {
      if (b.lift) busy = true;
      if (Math.abs(b.x - b.seenX) > STILL || Math.abs(b.y - b.seenY) > STILL || b.seenX === undefined) moving = true;
      if (world.time - b.born < 0.5) moving = true;
      b.seenX = b.x; b.seenY = b.y;
    }
    this._idle = busy ? 0 : this._idle + dt;
    this._quiet = busy || moving ? 0 : this._quiet + dt;
    return this._quiet >= SETTLE || this._idle >= SETTLE_MAX;
  }

  _draw() {
    const ctx = this.ctx, world = this.world, L = this.layout, reduced = this.reduced;
    if (!ctx) return;
    ctx.setTransform(this.sprites.dpr, 0, 0, this.sprites.dpr, 0, 0);
    drawBackground(ctx, L.w, L.h, this._bg, L);
    for (const m of world.done.values()) {
      if (!m.key && m.wait <= 0 && boundsOf(world, m.ids, this._box)) drawGlow(ctx, this._box, L.r, this._wall, reduced);
    }
    // Effects go behind the balls, so they never hide a letter.
    this.effects.draw(ctx, world, boundsOf, reduced);
    drawAtoms(ctx, world, this.sprites, this._wall, reduced);
    if(this.ringMode){
      if(this.ringStart&&!world.bodies.has(this.ringStart))this.ringStart=0;
      for(const b of world.bodies.values()){
        if(b.id!==this.ringStart && (this.ringStart?!canAddHand(world.graph,this.ringStart,b.id):freeHands(world.graph,b.id)<=0))continue;
        ctx.beginPath();ctx.arc(b.x,b.y,L.r*1.18,0,Math.PI*2);
        ctx.strokeStyle=b.id===this.ringStart?'#b17716':'#6953b6';ctx.lineWidth=3;ctx.stroke();
      }
    }
    drawNames(ctx, world, L, this._lang, this._placed, this._box);
    drawTray(ctx, L, this.sprites, this._wall, reduced);
  }

  _event(e) {
    if (e.type === 'clasp') {
      this.effects.add('clasp', null, e.x, e.y);
      this.audio.clasp(e.el, e.other);
    } else if (e.type === 'break') {
      this.audio.letGo();
    } else if (e.type === 'complete') {
      this._celebrate(e.key, e.ids);
    }
  }

  /** What a finished molecule does: the same every time. */
  _celebrate(key, ids) {
    const m = this.world.finished(ids[0]);
    if (!key) { this.audio.hum(); if (this.ui && m) this.ui.live.textContent = 'Unidentified structure — ' + m.formula; return; }
    this.effects.add(key, ids);
    this.audio.became(key);
    if (key === 'h2' && !this.reduced) this.world.float(ids, 9);
    this._say(key, m?.formula);
  }

  _say(key, formula) {
    const names = spokenNames(key, this.configManager);
    names.forEach((n, i) => speakText(this.configManager, n.text, 1.1, n.lang, i > 0));
    if (this.ui) this.ui.live.textContent = labelFor(key, this.configManager) + (formula ? ' — ' + formula : '');
  }

  _setRing(active){
    this.ringMode=active;this.ringStart=0;
    if(this.world)this.world.manualBond=active;
    if(this.ui){
      this.ui.ring.setAttribute('aria-pressed',String(active));
      this.ui.ring.textContent=active?'● Pick two':'◯ Bond';
      if(active)this.ui.live.textContent='Tap two atoms with free hands to add one bond or close a ring.';
    }
    this._wake();
  }

  _ringTap(id){
    const w=this.world;
    if(!freeHands(w.graph,id))return;
    if(!this.ringStart||!w.bodies.has(this.ringStart)){this.ringStart=id;return;}
    if(this.ringStart===id){this.ringStart=0;return;}
    const a=this.ringStart;
    if(w.addHand(a,id)){
      const first=w.bodies.get(a),second=w.bodies.get(id);
      this.effects.add('clasp',null,(first.x+second.x)/2,(first.y+second.y)/2);
      this.audio.clasp(w.el(a),w.el(id));
      this._setRing(false);
    }else{
      this.ringStart=id;
      this.ui.live.textContent='Pick another atom with an available hand.';
    }
  }

  _tapAtom(id) {
    if(this.ringMode){this._ringTap(id);return;}
    const m = this.world.finished(id);
    if (m) { this._celebrate(m.key, m.ids); return; }
    const el = this.world.el(id);
    this.audio.pop(el);
    this._say(el);
  }

  // ── Input ───────────────────────────────────────────────────────────────
  _bindCanvas() {
    const c = this.canvas;
    const at = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      this._down(e.pointerId, ...at(e), e.timeStamp);
    });
    c.addEventListener('pointermove', e => this._move(e.pointerId, ...at(e)));
    c.addEventListener('pointerup', e => this._up(e.pointerId, e.timeStamp, false));
    c.addEventListener('pointercancel', e => this._up(e.pointerId, e.timeStamp, true));
    c.addEventListener('lostpointercapture', e => this._up(e.pointerId, e.timeStamp, true));
    c.addEventListener('contextmenu', e => e.preventDefault());
  }

  /** A new ball jumps up out of the tray. */
  _hop(b) {
    const r = this.layout.r;
    b.vy = -r * (18 + (b.id % 3) * 5); b.vx = r * ((b.id % 5) - 2) * 2.2;
  }

  /** The keyboard's tap on a tray ball. */
  _popOut(slot) {
    const t = this.layout.tray[slot];
    const id = this.world.add(t.el, t.x, this.layout.bounds.bottom);
    this.audio.pop(t.el);
    this._hop(this.world.bodies.get(id));
    this._wake();
  }

  _down(pointer, x, y, t) {
    const world = this.world;
    if (this.pointers.has(pointer)) return;
    this._wake();
    let id = 0, tray = null;
    const slot = trayHit(this.layout, x, y);
    if (slot >= 0) {
      tray = this.layout.tray[slot];
      id = world.add(tray.el, x, Math.min(y, this.layout.bounds.bottom));
      this.audio.pop(tray.el);
    } else {
      id = world.atomAt(x, y);
    }
    if (!id) return;
    world.grab(pointer, id);
    const b = world.bodies.get(id);
    this.pointers.set(pointer, { id, sx: x, sy: y, dx: tray ? 0 : b.x - x, dy: tray ? 0 : b.y - y, t, moved: false, tray });
  }

  _move(pointer, x, y) {
    const p = this.pointers.get(pointer);
    if (!p) return;
    this._wake();
    if (!p.moved && Math.hypot(x - p.sx, y - p.sy) <= SLOP) return;
    p.moved = true;
    this.world.drag(pointer, x + p.dx, y + p.dy);
  }

  _up(pointer, t, cancelled) {
    const p = this.pointers.get(pointer);
    if (!p) return;
    this.pointers.delete(pointer);
    this.world.release(pointer);
    this._wake();
    const b = this.world.bodies.get(p.id);
    if (!b) return;
    const tapped = !p.moved && t - p.t <= TAP_MS;
    if (p.tray && (!p.moved || p.sy + (b.hy - p.sy) >= this.layout.bounds.bottom - 1)) {
      // A tap on the tray, or a ball put straight back: it hops out to play.
      this._hop(b);
    } else if (!p.tray && tapped && !cancelled) {
      this._tapAtom(p.id);
    }
  }

  /** Test/debug helper: what is on screen, in client px. */
  snapshot() {
    const world = this.world;
    if (!world) return null;
    return {
      r: this.layout.r,
      asleep: !this.rafId,
      trayTop: this.layout.trayTop,
      tray: this.layout.tray.map(({ el, x, y }) => ({ el, x, y })),
      atoms: [...world.bodies.values()].map(b => ({ id: b.id, el: world.el(b.id), x: b.x, y: b.y })),
      holds: world.sim.holds.map(h => [h.a.id, h.b.id, h.order]),
      finished: [...world.done.values()].filter(m => m.wait <= 0).map(m => m.key || 'unnamed'),
      identified: [...world.done.values()].filter(m => m.wait <= 0).map(m => ({ key:m.key, formula:m.formula, text:displayFormula(m.formula) })),
    };
  }
}
