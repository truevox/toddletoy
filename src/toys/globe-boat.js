/**
 * Pure sailing rules for the little boat: it heads for a target over water,
 * slides along coasts and never goes on land. It moves in steps far smaller than
 * any coastline feature, so no speed of finger can carry it across. No DOM.
 */
import { RAD, DEG, pointInPolygon, lonLatToVec } from './globe-math.js';

export const BOAT_START = { lon: -45, lat: 14 };
export const STEP = 0.2 * RAD;
const TURNS = [0, 20, 40, 60, 75, 88].map(d => d * RAD);

/** isLand(lon, lat) over the country outlines (Antarctica included). */
export function makeIsLand(countries) {
  const polys = [];
  for (const c of countries) {
    for (const p of c.polys) {
      const k = p.rings[0].cap;
      polys.push({ x: k.x, y: k.y, z: k.z, cos: Math.cos(Math.min(Math.PI, k.radius + 0.01)), rings: p.rings });
    }
  }
  return (lon, lat) => {
    const [x, y, z] = lonLatToVec(lon, lat);
    for (const p of polys) {
      if (x * p.x + y * p.y + z * p.z >= p.cos && pointInPolygon(lon, lat, p.rings)) return true;
    }
    return false;
  };
}

export const vecLon = v => Math.atan2(v[1], v[0]) * DEG;
export const vecLat = v => Math.asin(Math.max(-1, Math.min(1, v[2]))) * DEG;

const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

export function createBoat({ lon, lat } = BOAT_START) {
  // heading: a unit vector along the surface (starts due east); side: which way it last slid
  const l = lon * RAD;
  return { v: lonLatToVec(lon, lat), heading: [-Math.sin(l), Math.cos(l), 0], side: 1 };
}

/**
 * Sail towards the unit vector `to`, at most `maxAngle` radians.
 * @returns the angle actually covered
 */
export function sail(boat, to, maxAngle, isLand) {
  let done = 0;
  while (done < maxAngle - 1e-9) {
    const p = boat.v;
    const dist = angle(p, to);
    if (dist < 0.05 * RAD) break;
    // unit tangent towards the target, and the one at right angles to it
    const d = p[0] * to[0] + p[1] * to[1] + p[2] * to[2];
    let tx = to[0] - d * p[0], ty = to[1] - d * p[1], tz = to[2] - d * p[2];
    const len = Math.hypot(tx, ty, tz);
    if (len < 1e-9) break;
    tx /= len; ty /= len; tz /= len;
    const sx = p[1] * tz - p[2] * ty, sy = p[2] * tx - p[0] * tz, sz = p[0] * ty - p[1] * tx;
    const step = Math.min(STEP, dist, maxAngle - done);
    const moved = tryTurns(boat, to, dist, step, tx, ty, tz, sx, sy, sz, isLand);
    if (!moved) break;
    done += moved;
  }
  return done;
}

/** Straight ahead if the water allows, else the gentlest turn that still gets closer. */
function tryTurns(boat, to, dist, step, tx, ty, tz, sx, sy, sz, isLand) {
  const p = boat.v;
  for (const turn of TURNS) {
    for (let k = 0; k < (turn ? 2 : 1); k++) {
      const side = k === 0 ? boat.side : -boat.side;
      const c = Math.cos(turn), s = Math.sin(turn) * side;
      const hx = tx * c + sx * s, hy = ty * c + sy * s, hz = tz * c + sz * s;
      const a = step * Math.max(0.25, c), ca = Math.cos(a), sa = Math.sin(a);
      const n = [p[0] * ca + hx * sa, p[1] * ca + hy * sa, p[2] * ca + hz * sa];
      if (angle(n, to) >= dist - 1e-7 || isLand(vecLon(n), vecLat(n))) continue;
      boat.v = n;
      // the heading at the new spot
      boat.heading = [hx * ca - p[0] * sa, hy * ca - p[1] * sa, hz * ca - p[2] * sa];
      if (turn) boat.side = side;
      return a;
    }
  }
  return 0;
}
