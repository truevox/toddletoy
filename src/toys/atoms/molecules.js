/**
 * Recognising molecules by structure (which atom holds which, and with how
 * many hands), not just by counting atoms. Molecules here are trees: the
 * rules never close a ring.
 */
import { isComplete } from './rules.js';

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
};

/** Canonical text for a tree of `nodes` = Map id -> { el, bonds: Map id -> order }. */
function signature(nodes, ids) {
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
  if (!isComplete(g, ids) || ids.length > 9) return null;
  return BY_SIGNATURE.get(signature(g.atoms, ids)) || null;
}
