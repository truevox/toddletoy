/**
 * Springy motion for the balls: holds are springs, neighbours of one atom
 * spread apart, strangers bump off each other, and a held atom carries its
 * molecule along unless it is pulled away quickly. Fixed time step.
 */
import { freeHands, ringAngle } from './rules.js';

export const STEP = 1 / 120;
export const REST = 3.05;         // centre distance of a single hold, in radii
export const BREAK_EXTRA = 1.8;   // stretch (radii) that pulls a hold apart
const BACKBONE = 1.25;
const SPRING = 190, DAMP = 16, FRICTION = 4.5, BUMP = 260, ANGLE = 45;
const MAX_SPEED = 18;             // radii per second for anything not held
const CARRY_SPEED = 20;           // radii per second a molecule can follow a finger
const CARRY = 0.92;

/** `long`: a hold between two atoms that each hold others, given more room. */
export const restLength = (r, order, long = false) => r * (REST - (order - 1) * 0.08) * (long ? BACKBONE : 1);

/** The angle (radians) an atom likes between two of its neighbours. */
export function idealAngle(el, count, doubles) {
  if (count >= 4) return Math.PI / 2;
  if (count === 3) return Math.PI * 2 / 3;
  if (el === 'O') return 104.5 * Math.PI / 180;
  if (el === 'C') return doubles ? Math.PI : 112 * Math.PI / 180;
  return 112 * Math.PI / 180;
}

export function makeBody(id, x, y) {
  return { id, x, y, vx: 0, vy: 0, held: false, hx: 0, hy: 0, ox: 0, oy: 0, moved: false, lift: 0, liftEnd: 0, mol: 0, born: 0 };
}

export class Sim {
  constructor() {
    this.version = -1;
    this.list = [];       // bodies
    this.holds = [];      // { a, b, order }
    this.pairs = [];      // neighbours of one centre: { a, b, centre, angle, both }
    this.linked = new Set();
    this.mols = [];       // { bodies, carryX, carryY, heldCount }
  }

  /** Rebuild the flat lists after the graph changes. */
  sync(graph, bodies, molecules) {
    if (this.version === graph.version) return;
    this.version = graph.version;
    this.list = [...bodies.values()];
    this.holds.length = 0; this.pairs.length = 0; this.linked.clear();
    this.mols = molecules.map((ids, i) => {
      for (const id of ids) bodies.get(id).mol = i;
      return { bodies: ids.map(id => bodies.get(id)), carryX: 0, carryY: 0, held: 0, moved: false };
    });
    for (const atom of graph.atoms.values()) {
      const body = bodies.get(atom.id);
      body.el = atom.el; body.free = freeHands(graph, atom.id);
      for (const [other, order] of atom.bonds) {
        const long = atom.bonds.size > 1 && graph.atoms.get(other).bonds.size > 1;
        if (atom.id < other) this.holds.push({ a: bodies.get(atom.id), b: bodies.get(other), order, long });
      }
      const near = [...atom.bonds.keys()];
      const doubles = [...atom.bonds.values()].some(o => o > 1);
      for (let i = 0; i < near.length; i++) {
        for (let j = i + 1; j < near.length; j++) {
          const lengths = [near[i], near[j]].map(n =>
            restLength(1, atom.bonds.get(n), near.length > 1 && graph.atoms.get(n).bonds.size > 1));
          const cycle = ringAngle(graph, atom.id, near[i], near[j]);
          const angle = cycle ?? idealAngle(atom.el, near.length, doubles);
          this.pairs.push({
            a: bodies.get(near[i]), b: bodies.get(near[j]), centre: bodies.get(atom.id),
            angle, both: cycle !== null || near.length === 2,
            // Law of cosines, in radii.
            apart: Math.sqrt(lengths[0] ** 2 + lengths[1] ** 2 - 2 * lengths[0] * lengths[1] * Math.cos(angle)),
          });
        }
      }
      for (const other of near) this.linked.add(key(atom.id, other));
    }
  }

  /** One fixed step. Returns a hold pulled too far (or null). */
  step(r, bounds, back) {
    const dt = STEP, list = this.list;
    this._carry(r, dt);
    let torn = null, tornBy = 0;
    for (const h of this.holds) {
      const { a, b } = h;
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d < 0.01) { dx = 1; dy = 0; d = 1; }
      const stretch = d - restLength(r, h.order, h.long);
      if (this.mols[a.mol].held && stretch > r * BREAK_EXTRA && stretch > tornBy) { torn = h; tornBy = stretch; }
      const ux = dx / d, uy = dy / d;
      const acc = SPRING * stretch + DAMP * ((b.vx - a.vx) * ux + (b.vy - a.vy) * uy);
      a.vx += ux * acc * dt; a.vy += uy * acc * dt;
      b.vx -= ux * acc * dt; b.vy -= uy * acc * dt;
    }
    for (const p of this.pairs) this._spread(p, r, dt);
    const near = r * 2.7;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx > near || dx < -near || dy > near || dy < -near) continue;
        let d = Math.hypot(dx, dy);
        if (d >= near || this.linked.has(key(a.id, b.id))) continue;
        const ux = d > 0.01 ? dx / d : 1, uy = d > 0.01 ? dy / d : 0;
        d = near - d;
        a.vx -= ux * d * BUMP * dt; a.vy -= uy * d * BUMP * dt;
        b.vx += ux * d * BUMP * dt; b.vy += uy * d * BUMP * dt;
      }
    }
    const damp = Math.exp(-FRICTION * dt), max = r * MAX_SPEED;
    for (const b of list) {
      if (b.held) {
        b.vx = 0; b.vy = 0; b.x = b.hx; b.y = b.hy;
      } else {
        b.vx *= damp; b.vy = b.vy * damp - b.lift * r * dt;
        const s = Math.hypot(b.vx, b.vy);
        if (s > max) { b.vx *= max / s; b.vy *= max / s; }
        b.x += b.vx * dt; b.y += b.vy * dt;
      }
      clamp(b, bounds, back);
    }
    return torn;
  }

  /** Move a held molecule's other atoms with the finger, up to a top speed. */
  _carry(r, dt) {
    for (const m of this.mols) { m.held = 0; m.moved = false; m.carryX = 0; m.carryY = 0; }
    for (const b of this.list) {
      if (!b.held) continue;
      const m = this.mols[b.mol];
      m.held++;
      if (b.moved) m.moved = true;
      // Unspent finger travel; only a little is banked, so a yank leaves it behind.
      b.ox += b.hx - b.x; b.oy += b.hy - b.y;
      const owed = Math.hypot(b.ox, b.oy), use = Math.min(owed, r * CARRY_SPEED * dt);
      if (owed > 0) {
        m.carryX = b.ox / owed * use; m.carryY = b.oy / owed * use;
        const keep = Math.min(owed - use, r * 0.6) / owed;
        b.ox *= keep; b.oy *= keep;
      }
    }
    for (const m of this.mols) {
      if (m.held !== 1 || m.bodies.length < 2) continue; // two fingers may pull apart
      for (const b of m.bodies) if (!b.held) { b.x += m.carryX * CARRY; b.y += m.carryY * CARRY; }
    }
  }

  _spread({ a, b, centre, angle, both, apart }, r, dt) {
    let dx = b.x - a.x, dy = b.y - a.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.01) { dx = 1; dy = 0; d = 1; }
    const want = r * apart;
    const err = d - want;
    if (!both && err >= 0) return;
    const ux = dx / d, uy = dy / d, f = ANGLE * err * dt;
    a.vx += ux * f; a.vy += uy * f;
    b.vx -= ux * f; b.vy -= uy * f;
    // A dead-straight line has no way to bend: nudge the middle aside.
    if (angle < 3 && d > r * REST * 1.95) {
      const off = (centre.x - a.x) * uy - (centre.y - a.y) * ux;
      if (Math.abs(off) < 1) { centre.vx += uy * r * dt * 20; centre.vy -= ux * r * dt * 20; }
    }
  }
}

export const key = (a, b) => (a < b ? a * 100000 + b : b * 100000 + a);

function clamp(b, bounds, back) {
  if (b.x < bounds.left) { b.x = bounds.left; if (b.vx < 0) b.vx = -b.vx * 0.5; }
  if (b.x > bounds.right) { b.x = bounds.right; if (b.vx > 0) b.vx = -b.vx * 0.5; }
  if (b.y < bounds.top) { b.y = bounds.top; if (b.vy < 0) b.vy = -b.vy * 0.5; }
  if (b.y > bounds.bottom) { b.y = bounds.bottom; if (b.vy > 0) b.vy = -b.vy * 0.5; }
  if (back && b.x < back.w && b.y < back.h) { b.y = back.h; if (b.vy < 0) b.vy = 0; }
}
