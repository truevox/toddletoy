/**
 * Pure bonding rules for the atoms toy: a graph of atoms ("balls") and how
 * many hands each pair holds. No DOM, no positions.
 */
export const VALENCE = { H: 1, O: 2, N: 3, C: 4 };
export const ELEMENTS = ['H', 'O', 'N', 'C'];

export function createGraph() {
  return { atoms: new Map(), nextId: 1, version: 0 };
}

export function addAtom(g, el) {
  const id = g.nextId++;
  g.atoms.set(id, { id, el, bonds: new Map() });
  g.version++;
  return id;
}

export function removeAtom(g, id) {
  const a = g.atoms.get(id);
  if (!a) return;
  for (const other of a.bonds.keys()) g.atoms.get(other).bonds.delete(id);
  g.atoms.delete(id);
  g.version++;
}

export const orderBetween = (g, a, b) => g.atoms.get(a)?.bonds.get(b) || 0;

export function setOrder(g, a, b, order) {
  const A = g.atoms.get(a), B = g.atoms.get(b);
  if (!A || !B || a === b) return;
  if (order > 0) { A.bonds.set(b, order); B.bonds.set(a, order); }
  else { A.bonds.delete(b); B.bonds.delete(a); }
  g.version++;
}

/** Hands not holding anything. */
export function freeHands(g, id) {
  const a = g.atoms.get(id);
  if (!a) return 0;
  let n = VALENCE[a.el];
  for (const o of a.bonds.values()) n -= o;
  return n;
}

/** Ids of the molecule containing `id`, in ascending order. */
export function component(g, id) {
  if (!g.atoms.has(id)) return [];
  const seen = new Set([id]), stack = [id];
  while (stack.length) {
    for (const n of g.atoms.get(stack.pop()).bonds.keys()) {
      if (!seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
  return [...seen].sort((a, b) => a - b);
}

export function components(g) {
  const seen = new Set(), out = [];
  for (const id of g.atoms.keys()) {
    if (seen.has(id)) continue;
    const ids = component(g, id);
    ids.forEach(i => seen.add(i));
    out.push(ids);
  }
  return out;
}

/** Every hand in the molecule is holding something. */
export const isComplete = (g, ids) => ids.length > 1 && ids.every(i => freeHands(g, i) === 0);

/**
 * The partner if `id` is half of a closed pair (two atoms holding only each
 * other, no hand to spare: H-H, O=O, N≡N) that `x` has hands enough to take
 * both of, each with the same hold. Else 0. (N≡N would need six.)
 */
function sharable(g, x, id) {
  const a = g.atoms.get(id);
  if (a.bonds.size !== 1 || freeHands(g, id)) return 0;
  const [other, order] = a.bonds.entries().next().value;
  if (g.atoms.get(other).bonds.size !== 1 || freeHands(g, other)) return 0;
  return freeHands(g, x) >= order * 2 ? other : 0;
}

/** The double or triple hold to loosen: the fullest one, same element first. */
function looseningPartner(g, id) {
  const a = g.atoms.get(id);
  let best = 0, bestScore = 0;
  for (const [other, order] of a.bonds) {
    if (order < 2) continue;
    const score = order * 2 + (g.atoms.get(other).el === a.el ? 1 : 0);
    if (score > bestScore || (score === bestScore && other < best)) { best = other; bestScore = score; }
  }
  return best;
}

/**
 * What would happen if atoms a and b (of different molecules) were brought
 * together: null, or { kind: 'join' | 'share' | 'loosen', ... }. Changes nothing.
 */
export function meeting(g, a, b) {
  if (a === b || !g.atoms.has(a) || !g.atoms.has(b)) return null;
  const fa = freeHands(g, a), fb = freeHands(g, b);
  let plan = null;
  if (fa > 0 && fb > 0) plan = { kind: 'join', a, b, order: Math.min(fa, fb, 3) };
  else if (fb === 0 && sharable(g, a, b)) plan = { kind: 'share', x: a, h: b, h2: sharable(g, a, b) };
  else if (fa === 0 && sharable(g, b, a)) plan = { kind: 'share', x: b, h: a, h2: sharable(g, b, a) };
  else if (fa > 0 && fb === 0 && looseningPartner(g, b)) plan = { kind: 'loosen', x: a, t: b, from: looseningPartner(g, b) };
  else if (fb > 0 && fa === 0 && looseningPartner(g, a)) plan = { kind: 'loosen', x: b, t: a, from: looseningPartner(g, a) };
  // Ordinary dragging never closes a ring accidentally; the explicit ring tool does.
  if (plan && component(g, a).includes(b)) return null;
  return plan;
}

/** Bring two atoms together. Returns the plan that was carried out, or null. */
export function meet(g, a, b) {
  const p = meeting(g, a, b);
  if (!p) return null;
  if (p.kind === 'join') setOrder(g, p.a, p.b, p.order);
  else if (p.kind === 'share') {
    const order = orderBetween(g, p.h, p.h2);
    setOrder(g, p.h, p.h2, 0);
    setOrder(g, p.x, p.h, order);
    setOrder(g, p.x, p.h2, order);
  } else {
    setOrder(g, p.t, p.from, orderBetween(g, p.t, p.from) - 1);
    setOrder(g, p.x, p.t, 1);
  }
  return p;
}

/** Holding neighbours that both have a spare hand take it (only after a break). */
export function settle(g) {
  for (const a of g.atoms.values()) {
    for (const [b, order] of a.bonds) {
      const add = Math.min(freeHands(g, a.id), freeHands(g, b), 3 - order);
      if (add > 0) setOrder(g, a.id, b, order + add);
    }
  }
}

/** Pull two atoms apart: the hold lets go. */
export function breakBond(g, a, b) {
  if (!orderBetween(g, a, b)) return false;
  setOrder(g, a, b, 0);
  settle(g);
  return true;
}

/** Explicit ring closure. Never add a second edge or consume a filled hand. */
export function canCloseRing(g,a,b){
  return a!==b&&g.atoms.has(a)&&g.atoms.has(b)&&!orderBetween(g,a,b)&&
    freeHands(g,a)>0&&freeHands(g,b)>0&&component(g,a).includes(b);
}
export function closeRing(g,a,b){
  if(!canCloseRing(g,a,b))return false;
  setOrder(g,a,b,1);return true;
}
/** Shortest path avoiding a given centre, for cyclic angle constraints. */
export function ringAngle(g,centre,a,b){
  const seen=new Set([centre,a]), queue=[[a,0]];
  for(let i=0;i<queue.length;i++){
    const [id,d]=queue[i];
    for(const other of g.atoms.get(id).bonds.keys()){
      if(other===b)return Math.PI*(d+1)/(d+3);
      if(!seen.has(other)){seen.add(other);queue.push([other,d+1]);}
    }
  }
  return null;
}


/** Explicit one-hand bond control, including new bonds, ring closure and
 * increasing an existing bond. No automatic rearrangement or over-valence. */
export function canAddHand(g,a,b){
    return a!==b&&g.atoms.has(a)&&g.atoms.has(b)&&
        freeHands(g,a)>0&&freeHands(g,b)>0&&orderBetween(g,a,b)<3;
}
export function addHand(g,a,b){
    if(!canAddHand(g,a,b))return false;
    setOrder(g,a,b,orderBetween(g,a,b)+1);return true;
}
