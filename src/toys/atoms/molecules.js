/**
 * Recognising molecules by structure (which atom holds which, and with how
 * many hands), not just by counting atoms. Trees use a canonical signature;
 * rings use bounded exact graph matching.
 */
import { isComplete, component } from './rules.js';
import { catalogIdentify, cyclicIdentify } from './catalog.js';
import { SOFT_LIMIT } from './layout.js';

/** Example build of each known molecule: atoms, then [i, j, order] holds. */
export const KNOWN = {
  h2: ['HH', [[0, 1, 1]]],
  o2: ['OO', [[0, 1, 2]]],
  n2: ['NN', [[0, 1, 3]]],
  h2o: ['OHH', [[0, 1, 1], [0, 2, 1]]],
  co2: ['COO', [[0, 1, 2], [0, 2, 2]]],
  ch4: ['CHHHH', [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]],
  nh3: ['NHHH', [[0, 1, 1], [0, 2, 1], [0, 3, 1]]],
  h2o2: ['OOHH', [[0, 1, 1], [0, 2, 1], [1, 3, 1]]],
  c2h4: ['CCHHHH', [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]]],
  ethanol: ['CCOHHHHHH', [[0, 1, 1], [1, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [1, 6, 1], [1, 7, 1], [2, 8, 1]]],
  acetylene: ['CCHH', [[0,1,3],[0,2,1],[1,3,1]]],
  ethane: ['CCHHHHHH', [[0,1,1],[0,2,1],[0,3,1],[0,4,1],[1,5,1],[1,6,1],[1,7,1]]],
  formaldehyde: ['COHH', [[0,1,2],[0,2,1],[0,3,1]]],
  methanol: ['COHHHH', [[0,1,1],[0,2,1],[0,3,1],[0,4,1],[1,5,1]]],
  dimethylEther: ['COCHHHHHH', [[0,1,1],[1,2,1],[0,3,1],[0,4,1],[0,5,1],[2,6,1],[2,7,1],[2,8,1]]],
  methylamine: ['CNHHHHH', [[0,1,1],[0,2,1],[0,3,1],[0,4,1],[1,5,1],[1,6,1]]],
};

/** Canonical text for a tree of `nodes` = Map id -> { el, bonds: Map id -> order }. */
export function signature(nodes, ids) {
  const walk = (id, parent) => {
    const kids = [];
    for (const [next, order] of nodes.get(id).bonds) {
      if (next !== parent) kids.push(order + walk(next, id));
    }
    return `${nodes.get(id).el}(${kids.sort().join(',')})`;
  };
  let best = null;
  for (const root of ids) {
    const s = walk(root, 0);
    if (best === null || s < best) best = s;
  }
  return best;
}

const BY_SIGNATURE = new Map(Object.entries(KNOWN).map(([key, [els, holds]]) => {
  const nodes = new Map([...els].map((el, i) => [i + 1, { el, bonds: new Map() }]));
  for (const [i, j, order] of holds) {
    nodes.get(i + 1).bonds.set(j + 1, order);
    nodes.get(j + 1).bonds.set(i + 1, order);
  }
  return [signature(nodes, [...nodes.keys()]), key];
}));

/** Key of the known molecule made by these atoms, or null. */
export function identify(g, ids) {
  if (ids.length < 2 || ids.length > SOFT_LIMIT || ids.some(id => !g.atoms.has(id)) || !isComplete(g, ids)) return null;
  const members=new Set(ids), connected=component(g,ids[0]);
  if(members.size!==ids.length||connected.length!==ids.length||connected.some(id=>!members.has(id)))return null;
  const edges=ids.reduce((n,id)=>n+g.atoms.get(id).bonds.size,0)/2;
  if(edges>ids.length-1)return cyclicIdentify(g,ids);
  if(edges!==ids.length-1)return null;
  const sig = signature(g.atoms, ids);
  return BY_SIGNATURE.get(sig) || catalogIdentify(sig);
}

/** Hill-system formula for the connected atoms, regardless of identification.
 *  A formula is a composition, not evidence that a structure is stable.
 */
export function formulaFor(g, ids) {
  const counts = new Map();
  for (const id of ids) {
    const el = g.atoms.get(id)?.el;
    if (el) counts.set(el, (counts.get(el) || 0) + 1);
  }
  const order = [...counts.keys()].sort();
  if (counts.has('C')) {
    order.splice(order.indexOf('C'), 1);
    if (counts.has('H')) { order.splice(order.indexOf('H'), 1); order.unshift('H'); }
    order.unshift('C');
  }
  return order.map(el => el + (counts.get(el) === 1 ? '' : counts.get(el))).join('');
}

export const displayFormula = formula => formula.replace(/[0-9]/g, digit => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)]);
