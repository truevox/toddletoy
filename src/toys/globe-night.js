/** Canvas drawing for the Sun, the night side and the city lights. */
import { fillShade, cityGlow } from './globe-sun.js';
import { lonLatToVec } from './globe-math.js';
import { CITIES } from './globe-cities.js';

const SHADE = 128;
const MAX_CACHE = 1600; // device px; bigger (deep zoom) is drawn straight
const TWO_PI = Math.PI * 2;

function offscreen(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function glowSprite() {
  const c = offscreen(32), g = c.getContext('2d');
  if (!g) return c;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,235,1)');
  grad.addColorStop(0.2, 'rgba(255,238,160,1)');
  grad.addColorStop(0.34, 'rgba(255,205,90,0.7)');
  grad.addColorStop(0.62, 'rgba(255,175,55,0.28)');
  grad.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return c;
}

export class NightLayer {
  constructor() {
    this.shade = null; this.big = null; this.glow = null; this._img = null; this._key = ''; this._bigKey = '';
    this.vecs = CITIES.map(c => lonLatToVec(c.lon, c.lat));
    this.weights = CITIES.map(c => (c.big ? 1.35 : 1));
  }

  /** The dark side, clipped to the disc. `dpr` is the canvas backing scale. */
  drawShade(ctx, sun, cx, cy, S, dpr) {
    if (!this.shade) this.shade = offscreen(SHADE);
    const g = this.shade.getContext('2d');
    if (!g) return;
    const key = `${sun.x.toFixed(3)},${sun.y.toFixed(3)},${sun.z.toFixed(3)}`;
    if (key !== this._key) {
      this._key = key; this._bigKey = '';
      if (!this._img) this._img = g.createImageData(SHADE, SHADE);
      fillShade(this._img.data, SHADE, sun);
      g.putImageData(this._img, 0, 0);
    }
    const size = Math.round(2 * S * dpr);
    if (size > MAX_CACHE) { this._paint(ctx, cx - S, cy - S, 2 * S); return; }
    // Upscaling the shade is the slow part, so keep it at screen size and blit 1:1
    if (!this.big) this.big = offscreen(1);
    const big = this.big.getContext('2d');
    if (!big) return;
    if (size !== this.big.width || this._bigKey !== key) {
      this.big.width = this.big.height = size;
      this._bigKey = key;
      this._paint(big, 0, 0, size);
    }
    ctx.drawImage(this.big, Math.round((cx - S) * dpr) / dpr, Math.round((cy - S) * dpr) / dpr, size / dpr, size / dpr);
  }

  _paint(ctx, x, y, d) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, TWO_PI); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.shade, x, y, d, d);
    ctx.restore();
  }

  drawCities(ctx, view, sun, cx, cy, S, zoom, w, h) {
    if (!this.glow) this.glow = glowSprite();
    const { cl, sl, cp, sp } = view;
    // S is the zoomed radius: size from the whole-globe one, then grow gently with zoom
    const base = Math.max(11, Math.min(21, (S / zoom) * 0.064));
    for (let i = 0; i < this.vecs.length; i++) {
      const v = this.vecs[i];
      const a = v[0] * cl + v[1] * sl;
      const z = sp * v[2] + cp * a;
      if (z <= 0.06) continue;
      const x = v[1] * cl - v[0] * sl, y = cp * v[2] - sp * a;
      const alpha = cityGlow(x * sun.x + y * sun.y + z * sun.z) * Math.min(1, (z - 0.06) * 6);
      if (alpha < 0.03) continue;
      const px = cx + S * x, py = cy - S * y;
      const d = base * (1 + 0.18 * Math.min(2, zoom - 1)) * (0.65 + 0.35 * z) * this.weights[i];
      if (px < -d || py < -d || px > w + d || py > h + d) continue;
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.glow, px - d / 2, py - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }
}

/** A round, warm Sun with stubby rays; `held` makes it swell a little. */
export function drawSun(ctx, x, y, r, held) {
  const k = held ? 1.14 : 1;
  const R = r * k;
  const halo = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.1);
  halo.addColorStop(0, 'rgba(255,214,90,0.55)');
  halo.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, R * 2.1, 0, TWO_PI); ctx.fill();
  ctx.strokeStyle = '#ffc93c';
  ctx.lineCap = 'round';
  ctx.lineWidth = R * 0.22;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TWO_PI + 0.2, c = Math.cos(a), s = Math.sin(a);
    ctx.moveTo(x + c * R * 1.02, y + s * R * 1.02);
    ctx.lineTo(x + c * R * 1.36, y + s * R * 1.36);
  }
  ctx.stroke();
  const body = ctx.createRadialGradient(x - R * 0.25, y - R * 0.3, R * 0.1, x, y, R * 0.86);
  body.addColorStop(0, '#fff8c4');
  body.addColorStop(0.55, '#ffdc45');
  body.addColorStop(1, '#ffab23');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, R * 0.86, 0, TWO_PI); ctx.fill();
  ctx.lineCap = 'butt';
}
