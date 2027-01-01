/**
 * The atoms on screen: rules plus motion, with no DOM. Fingers hold atoms,
 * `step` moves everything and returns what happened as a list of events.
 */
import { createGraph, addAtom, removeAtom, component, components, isComplete, meeting, meet,
  breakBond, freeHands, closeRing, addHand } from './rules.js';
import { identify, formulaFor } from './molecules.js';
import { Sim, makeBody, STEP, REST, key } from './physics.js';
import { SOFT_LIMIT } from './layout.js';

export const REACH = 3.45;      // centre distance (radii) at which hands clasp
const LOOSEN_REACH = 3.0;       // a full hold only opens when really brought close
const COOL_REACH = 4.7;         // a torn pair must part this far before clasping again
const CONTENT_AFTER = 0.35;     // seconds a finished molecule waits before it celebrates

export class World {
  constructor(layout) {
    this.layout = layout;
    this.graph = createGraph();
    this.bodies = new Map();
    this.sim = new Sim();
    this.manualBond = false;
    this.hands = new Map();     // pointer id -> atom id
    this.cooling = new Set();   // torn pairs still close together
    this.done = new Map();      // molecule signature -> { ids, key, wait }
    this.leaving = [];          // atoms drifting off: { el, x, y, age }
    this.events = [];
    this.time = 0;
    this._acc = 0;
    this._version = -1;
    this._mols = [];
  }

  get count() { return this.graph.atoms.size; }

  molecules() {
    if (this._version !== this.graph.version) {
      this._version = this.graph.version;
      this._mols = components(this.graph);
    }
    return this._mols;
  }

  add(el, x, y) {
    if (this.count >= SOFT_LIMIT) this._driftOff();
    const id = addAtom(this.graph, el);
    const body = makeBody(id, x, y);
    body.born = this.time;
    this.bodies.set(id, body);
    return id;
  }

  /**
   * The oldest loose atom floats away; the oldest molecule if none is loose; and
   * if fingers are on every molecule, an end atom lets go and leaves.
   */
  _driftOff() {
    const free = ids => ids.every(i => !this.bodies.get(i).held);
    const mols = this.molecules().filter(free);
    let ids = mols.find(m => m.length === 1) || mols[0];
    if (!ids) {
      const atoms = [...this.graph.atoms.values()].filter(a => !this.bodies.get(a.id).held);
      const end = atoms.find(a => a.bonds.size <= 1) || atoms[0];
      if (!end) return;
      for (const other of [...end.bonds.keys()]) breakBond(this.graph, end.id, other);
      ids = [end.id];
    }
    for (const id of ids) {
      const b = this.bodies.get(id);
      this.leaving.push({ el: this.graph.atoms.get(id).el, x: b.x, y: b.y, age: 0 });
      this.bodies.delete(id);
      removeAtom(this.graph, id);
    }
    this._refresh();
  }

  /** Topmost atom under (x, y), or 0. */
  atomAt(x, y) {
    let best = 0, bestD = this.layout.r * 1.35;
    for (const b of this.bodies.values()) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d <= bestD && !b.held) { best = b.id; bestD = d; }
    }
    return best;
  }

  grab(pointer, id) {
    const b = this.bodies.get(id);
    if (!b) return false;
    b.held = true; b.moved = false; b.hx = b.x; b.hy = b.y; b.ox = 0; b.oy = 0; b.lift = 0;
    this.hands.set(pointer, id);
    return true;
  }

  drag(pointer, x, y) {
    const b = this.bodies.get(this.hands.get(pointer));
    if (!b) return;
    b.moved = true;
    const k = this.layout.bounds;
    b.hx = Math.max(k.left, Math.min(k.right, x));
    b.hy = Math.max(k.top, Math.min(k.bottom, y));
  }

  release(pointer) {
    const b = this.bodies.get(this.hands.get(pointer));
    this.hands.delete(pointer);
    if (b) b.held = false;
  }

  releaseAll() { for (const p of [...this.hands.keys()]) this.release(p); }

  clear() {
    this.releaseAll();
    this.graph = createGraph();
    this.sim = new Sim();
    this.bodies.clear(); this.cooling.clear(); this.done.clear();
    this.leaving.length = 0; this.events.length = 0;
    this._version = -1; this._mols = [];
  }

  setLayout(layout) {
    const old = this.layout;
    this.layout = layout;
    const b = layout.bounds;
    for (const body of this.bodies.values()) {
      body.x = Math.max(b.left, Math.min(b.right, body.x * layout.w / old.w));
      body.y = Math.max(b.top, Math.min(b.bottom, body.y * layout.h / old.h));
    }
  }

  /** Advance by `seconds`; returns the events since the last call (reused array). */
  step(seconds) {
    this.events.length = 0;
    this._acc = Math.min(this._acc + seconds, 0.1);
    while (this._acc >= STEP) {
      this._acc -= STEP;
      this.time += STEP;
      this._tick();
    }
    return this.events;
  }

  _tick() {
    this.sim.sync(this.graph, this.bodies, this.molecules());
    const torn = this.sim.step(this.layout.r, this.layout.bounds, this.layout.back);
    if (torn) this._tear(torn.a, torn.b);
    if (this.hands.size && !this.manualBond) this._clasp();
    if (this.cooling.size) this._cool();
    for (const b of this.sim.list) if (b.lift && this.time > b.liftEnd) b.lift = 0;
    for (const m of this.done.values()) {
      if (m.wait > 0 && (m.wait -= STEP) <= 0) this.events.push({ type: 'complete', key: m.key, ids: m.ids });
    }
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const g = this.leaving[i];
      g.age += STEP; g.y -= this.layout.r * 4 * STEP;
      if (g.age > 1.6) this.leaving.splice(i, 1);
    }
  }

  _tear(a, b) {
    if (!breakBond(this.graph, a.id, b.id)) return;
    this.cooling.add(key(a.id, b.id));
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const push = this.layout.r * 4;
    a.vx -= dx / d * push; a.vy -= dy / d * push;
    b.vx += dx / d * push; b.vy += dy / d * push;
    for (const id of [a.id, b.id]) this._release(id);
    this.events.push({ type: 'break', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    this._refresh();
  }

  _release(id) { for (const i of component(this.graph, id)) this.bodies.get(i).lift = 0; }

  /** A dragged molecule's atoms reach for the nearest stranger that can take a hand. */
  _clasp() {
    const r = this.layout.r, mols = this.sim.mols;
    let bestA = 0, bestB = 0, bestD = r * REACH;
    for (const a of this.sim.list) {
      if (!mols[a.mol] || !mols[a.mol].moved) continue;
      for (const b of this.sim.list) {
        if (a.mol === b.mol) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx >= bestD || dx <= -bestD || dy >= bestD || dy <= -bestD) continue;
        const d = Math.hypot(dx, dy);
        if (d >= bestD || this.cooling.has(key(a.id, b.id))) continue;
        const plan = meeting(this.graph, a.id, b.id);
        if (!plan || (plan.kind === 'loosen' && d > r * LOOSEN_REACH)) continue;
        bestA = a.id; bestB = b.id; bestD = d;
      }
    }
    if (!bestA) return;
    const plan = meet(this.graph, bestA, bestB);
    const a = this.bodies.get(bestA), b = this.bodies.get(bestB);
    // Whatever was let go of on purpose should not snap straight back.
    if (plan.kind === 'share') this.cooling.add(key(plan.h, plan.h2));
    this._release(bestA);
    this.events.push({ type: 'clasp', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      el: this.graph.atoms.get(bestA).el, other: this.graph.atoms.get(bestB).el, kind: plan.kind });
    this._refresh();
  }

  _cool() {
    for (const k of this.cooling) {
      const a = this.bodies.get(Math.floor(k / 100000)), b = this.bodies.get(k % 100000);
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > this.layout.r * COOL_REACH) this.cooling.delete(k);
    }
  }

  /** Track which molecules have every hand held; new ones get to celebrate. */
  _refresh() {
    const now = new Set();
    for (const ids of this.molecules()) {
      if (!isComplete(this.graph, ids)) continue;
      const sig = ids.map(i => `${i}:${[...this.graph.atoms.get(i).bonds].sort((p, q) => p[0] - q[0]).join('.')}`).join('|');
      now.add(sig);
      if (!this.done.has(sig)) {
        this.done.set(sig, { ids, key: identify(this.graph, ids), formula: formulaFor(this.graph, ids), wait: CONTENT_AFTER });
      }
    }
    for (const sig of this.done.keys()) if (!now.has(sig)) this.done.delete(sig);
  }

  /** The finished molecule containing atom `id`, or null. */
  finished(id) {
    for (const m of this.done.values()) if (m.ids.includes(id)) return m;
    return null;
  }

  /** Lift a molecule like a balloon for a few seconds. */
  float(ids, strength, seconds = 3) {
    for (const i of ids) {
      const b = this.bodies.get(i);
      if (b && !b.held) { b.lift = strength; b.liftEnd = this.time + seconds; }
    }
  }

  closeRing(a,b){
    if(!closeRing(this.graph,a,b))return false;
    this.cooling.delete(key(a,b));
    this._release(a);
    this._refresh();
    return true;
  }

  addHand(a,b){
    if(!addHand(this.graph,a,b))return false;
    this.cooling.delete(key(a,b));
    this._release(a);this._refresh();return true;
  }

  canReach(a, b) {
    return !this.cooling.has(key(a, b)) && !!meeting(this.graph, a, b);
  }

  free(id) { return freeHands(this.graph, id); }

  el(id) { return this.graph.atoms.get(id).el; }
}

export { REST };
