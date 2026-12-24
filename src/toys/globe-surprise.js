/** Weighted random country picking for "Surprise me". */
import { WELL_KNOWN } from './globe-meta.js';

function weighted(list, rng) {
  let total = 0;
  const w = list.map(c => { const x = WELL_KNOWN.has(c.alpha2) ? 4 : 1; total += x; return x; });
  let r = rng() * total;
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}

/** Pick a "Surprise me" country: weighted to well known, never the same twice in a row. */
export function pickSurprise(countries, lastIdx, rng = Math.random) {
  const pool = countries.filter(c => c.idx !== lastIdx && c.alpha2 && c.alpha2 !== 'AQ' && c.alpha2 !== 'TF'
    && c.capRadiusDeg >= 1.2);
  return weighted(pool, rng);
}
