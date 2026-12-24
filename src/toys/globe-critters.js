/**
 * The animals on the globe: where each one is on screen, which one a press is
 * on, the hop when poked, and drawing them (constant size, faded at the limb).
 */
import { ANIMALS } from './globe-animals.js';
import { lonLatToVec } from './globe-math.js';

const HOP_MS = 900;
const MIN_Z = 0.1;    // hidden below this (round the back)
const TAP_Z = 0.22;
const FONT = '"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';

export class Critters {
  constructor() {
    this.list = ANIMALS.map(a => ({ ...a, v: lonLatToVec(a.lon, a.lat), sprite: null, hopAt: -HOP_MS }));
    this._spriteSize = 0;
    this._p = { x: 0, y: 0, z: 0 };
  }

  size(r) { return Math.min(r.w, r.h) < 520 ? 28 : 36; }

  /** Screen position (CSS px) and depth of one animal; reuses one object. */
  project(a, view, r) {
    const [ux, uy, uz] = a.v;
    const t = ux * view.cl + uy * view.sl;
    const p = this._p;
    p.x = r.cx + r.S * (uy * view.cl - ux * view.sl);
    p.y = r.cy - r.S * (view.cp * uz - view.sp * t);
    p.z = view.sp * uz + view.cp * t;
    return p;
  }

  hit(x, y, view, r) {
    let best = null, bestD = Math.max(21, this.size(r) * 0.65);
    for (const a of this.list) {
      const p = this.project(a, view, r);
      if (p.z < TAP_Z) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  poke(a, now) { a.hopAt = now; }

  moving(now) {
    for (const a of this.list) if (now - a.hopAt < HOP_MS) return true;
    return false;
  }

  reset() { for (const a of this.list) a.hopAt = -HOP_MS; }

  _sprite(a, size, dpr) {
    const px = Math.round(size * dpr);
    if (a.sprite && a.sprite.px === px) return a.sprite;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(px * 1.3);
    const g = c.getContext('2d');
    if (g) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${px}px ${FONT}`;
      // an old font draws the polar bear as a bear and a snowflake: keep the bear
      const glyph = g.measureText(a.emoji).width > px * 1.6 ? [...a.emoji][0] : a.emoji;
      g.shadowColor = 'rgba(0,8,30,0.75)';
      g.shadowBlur = px * 0.14;
      g.fillText(glyph, c.width / 2, c.height / 2 + px * 0.06);
      g.fillText(glyph, c.width / 2, c.height / 2 + px * 0.06);
    }
    a.sprite = { canvas: c, px };
    return a.sprite;
  }

  draw(ctx, view, r, now, still) {
    const size = this.size(r);
    for (const a of this.list) {
      const p = this.project(a, view, r);
      if (p.z <= MIN_Z || p.x < -size || p.y < -size || p.x > r.w + size || p.y > r.h + size) continue;
      const s = this._sprite(a, size, r.dprFull);
      const w = s.canvas.width / r.dprFull;
      const t = (now - a.hopAt) / HOP_MS;
      const hopping = t >= 0 && t < 1;
      const lift = hopping && !still ? Math.abs(Math.sin(t * Math.PI * 2)) * size * 0.7 * (1 - t * 0.5) : 0;
      ctx.globalAlpha = Math.min(1, (p.z - MIN_Z) / 0.25);
      ctx.drawImage(s.canvas, p.x - w / 2, p.y - w / 2 - lift, w, w);
      if (hopping && a.id === 'whale') spout(ctx, p.x, p.y - size * 0.45 - lift, size, still ? 0.5 : t);
    }
    ctx.globalAlpha = 1;
  }
}

function spout(ctx, x, y, size, t) {
  ctx.fillStyle = '#dff4ff';
  const up = Math.sin(t * Math.PI);
  for (let i = -2; i <= 2; i++) {
    const h = size * up * (1 - Math.abs(i) * 0.18);
    ctx.beginPath();
    ctx.arc(x + i * size * 0.16 * (0.5 + t), y - h + Math.abs(i) * size * 0.1, size * 0.08 * (1.3 - t * 0.6), 0, 6.2832);
    ctx.fill();
  }
}
