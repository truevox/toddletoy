/**
 * The little boat on screen: following a finger, turning the globe when it
 * nears the edge, leaving a wake, bobbing, and drawing itself.
 */
import { BOAT_START, createBoat, makeIsLand, sail, vecLon, vecLat } from './globe-boat.js';
import { lonLatToVec, unproject, wrapDelta, wrapLon, clampTilt, RAD } from './globe-math.js';

const SPEED = 100 * RAD / 1000;  // radians per ms
const BOB_MS = 8000;             // keeps bobbing this long after being let go
const WAKE_MS = 1500;
const WAKE = 48;
const EDGE = 0.82;               // beyond this fraction of the radius the globe turns after it

export class Ship {
  constructor(countries) {
    this.isLand = makeIsLand(countries);
    this.boat = createBoat(BOAT_START);
    this.target = null;           // client-space finger while dragged {x, y}
    this.facing = 1; this.tilt = 0;
    this.bobUntil = 0;
    this.wake = Array.from({ length: WAKE }, () => ({ v: [0, 0, 1], h: [1, 0, 0], at: -WAKE_MS }));
    this._w = 0; this._last = [...this.boat.v];
  }

  size(r) { return Math.min(r.w, r.h) < 520 ? 28 : 36; }

  project(view, r, v = this.boat.v) {
    const t = v[0] * view.cl + v[1] * view.sl;
    return {
      x: r.cx + r.S * (v[1] * view.cl - v[0] * view.sl),
      y: r.cy - r.S * (view.cp * v[2] - view.sp * t),
      z: view.sp * v[2] + view.cp * t,
    };
  }

  hit(x, y, view, r) {
    const p = this.project(view, r);
    return p.z > 0.15 && Math.hypot(p.x - x, p.y - y) <= Math.max(24, this.size(r) * 0.75);
  }

  /** The finger is at canvas point (x, y). */
  steer(x, y) { this.target = { x, y }; }

  letGo(now) { this.target = null; this.bobUntil = now + BOB_MS; }

  reset() {
    this.target = null; this.bobUntil = 0;
    for (const w of this.wake) w.at = -WAKE_MS;
  }

  moving(now) {
    if (this.target || now < this.bobUntil) return true;
    for (const w of this.wake) if (now - w.at < WAKE_MS) return true;
    return false;
  }

  /** The spot on the globe under the finger; off the disc, the nearest edge. */
  _aim(view, r) {
    let x = (this.target.x - r.cx) / r.S, y = (r.cy - this.target.y) / r.S;
    const d = Math.hypot(x, y);
    if (d > 0.99) { x *= 0.99 / d; y *= 0.99 / d; }
    const ll = unproject(x, y, view);
    return ll && lonLatToVec(ll.lon, ll.lat);
  }

  /** Sail for dt ms and turn `toy` if the boat is near the edge. */
  update(now, dt, toy, view) {
    if (!this.target) return;
    const r = toy.renderer;
    const to = this._aim(view, r);
    if (to) sail(this.boat, to, SPEED * dt, this.isLand);
    const v = this.boat.v;
    // a new ripple every few pixels travelled
    const px = Math.hypot(v[0] - this._last[0], v[1] - this._last[1], v[2] - this._last[2]) * r.S;
    if (px > 7) {
      const w = this.wake[this._w = (this._w + 1) % WAKE];
      w.v[0] = this._last[0]; w.v[1] = this._last[1]; w.v[2] = this._last[2]; w.at = now;
      for (let i = 0; i < 3; i++) w.h[i] = this.boat.heading[i];
      this._last[0] = v[0]; this._last[1] = v[1]; this._last[2] = v[2];
    }
    const p = this.project(view, r);
    const m = this.size(r);
    const nearEdge = p.z < Math.sqrt(1 - EDGE * EDGE) || p.x < m || p.x > r.w - m || p.y < m || p.y > r.h - m;
    if (nearEdge) {
      const k = Math.min(0.08, dt * 0.0022);
      toy.lon = wrapLon(toy.lon + wrapDelta(vecLon(v) - toy.lon) * k);
      toy.lat = clampTilt(toy.lat + (vecLat(v) - toy.lat) * k);
    }
    this._face(view, r, p);
  }

  /** Point the bow the way it is going, as seen on screen. */
  _face(view, r, p) {
    const v = this.boat.v, h = this.boat.heading;
    const q = this.project(view, r, [v[0] + h[0] * 0.02, v[1] + h[1] * 0.02, v[2] + h[2] * 0.02]);
    const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    if (Math.abs(dx) > 0.3 * len) this.facing = dx < 0 ? -1 : 1;
    this.tilt = Math.max(-0.4, Math.min(0.4, Math.atan2(dy, Math.abs(dx)) * 0.6));
  }

  draw(ctx, view, r, now, still) {
    this._drawWake(ctx, view, r, now, still);
    const p = this.project(view, r);
    if (p.z <= 0.05) return;
    const s = this.size(r);
    const bob = still ? 0 : Math.sin(now / 380);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (p.z - 0.05) / 0.2);
    ctx.translate(p.x, p.y + bob * s * 0.05);
    ctx.scale(this.facing, 1);
    ctx.rotate(this.tilt + bob * 0.07);
    if (this.target) ctx.scale(1.15, 1.15);
    drawBoat(ctx, s);
    ctx.restore();
  }

  /** Foam strokes left and right of the track, spreading into a soft V as they fade. */
  _drawWake(ctx, view, r, now, still) {
    if (still) return;
    const s = this.size(r);
    ctx.strokeStyle = '#eaf8ff';
    ctx.lineCap = 'round';
    for (const w of this.wake) {
      const t = (now - w.at) / WAKE_MS;
      if (t >= 1) continue;
      const p = this.project(view, r, w.v);
      if (p.z <= 0.1) continue;
      const q = this.project(view, r, [w.v[0] + w.h[0] * 0.02, w.v[1] + w.h[1] * 0.02, w.v[2] + w.h[2] * 0.02]);
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1e-6) continue;
      const dx = (q.x - p.x) / len, dy = (q.y - p.y) / len;
      const out = s * (0.1 + 0.42 * t), half = s * 0.11 * (1 - 0.5 * t), y = p.y + s * 0.22;
      ctx.globalAlpha = 0.95 * (1 - t * t);
      ctx.lineWidth = s * 0.11 * (1 - t) + 1;
      ctx.beginPath();
      for (let side = -1; side <= 1; side += 2) {
        // each stroke trails backwards and outwards from the track
        const mx = p.x - dy * out * side, my = y + dx * out * side;
        const ex = dx * half - dy * half * 0.45 * -side, ey = dy * half + dx * half * 0.45 * -side;
        ctx.moveTo(mx - ex, my - ey); ctx.lineTo(mx + ex, my + ey);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }
}

/** A toy sailing boat about s wide, bow to the right, centred on the waterline's middle. */
function drawBoat(ctx, s) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3a1a12';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  // mast
  ctx.beginPath(); ctx.moveTo(0, s * 0.1); ctx.lineTo(0, -s * 0.66); ctx.stroke();
  // sails
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(-s * 0.05, -s * 0.58); ctx.lineTo(-s * 0.05, s * 0.02); ctx.lineTo(-s * 0.45, s * 0.02); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe36e';
  ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 0.48); ctx.quadraticCurveTo(s * 0.4, -s * 0.2, s * 0.36, s * 0.02); ctx.lineTo(s * 0.05, s * 0.02); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // flag
  ctx.fillStyle = '#ff5c8a';
  ctx.beginPath(); ctx.moveTo(0, -s * 0.66); ctx.lineTo(-s * 0.2, -s * 0.6); ctx.lineTo(0, -s * 0.53); ctx.closePath(); ctx.fill();
  // hull
  ctx.fillStyle = '#e8503a';
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, s * 0.1); ctx.lineTo(s * 0.56, s * 0.1);
  ctx.quadraticCurveTo(s * 0.42, s * 0.4, s * 0.2, s * 0.4);
  ctx.lineTo(-s * 0.3, s * 0.4);
  ctx.quadraticCurveTo(-s * 0.48, s * 0.34, -s * 0.52, s * 0.1);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
