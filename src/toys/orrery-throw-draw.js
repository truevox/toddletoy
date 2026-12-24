/**
 * Drawing for the things thrown about the Solar System: comets and their
 * tails, the flare where one falls in, and the icons in the tray. Comet glow
 * and tail are baked once; a frame is a couple of drawImage calls.
 */
import { makeLayer } from './orrery-paint.js';
import { drawBallAt } from './orrery-ball-draw.js';

const TAU = Math.PI * 2;
let sprites = null;

function bake() {
  if (sprites) return sprites;
  const head = makeLayer(64, 64), tail = makeLayer(256, 64);
  if (!head || !tail) return (sprites = { ok: false });
  const hg = head.g.createRadialGradient(32, 32, 0, 32, 32, 32);
  hg.addColorStop(0, 'rgba(255,255,255,1)'); hg.addColorStop(0.28, 'rgba(215,242,255,1)');
  hg.addColorStop(0.5, 'rgba(120,200,255,.45)'); hg.addColorStop(1, 'rgba(90,160,255,0)');
  head.g.fillStyle = hg; head.g.fillRect(0, 0, 64, 64);
  const g = tail.g, tg = g.createLinearGradient(0, 0, 256, 0);
  tg.addColorStop(0, 'rgba(200,235,255,.9)'); tg.addColorStop(0.4, 'rgba(130,195,255,.45)'); tg.addColorStop(1, 'rgba(100,160,255,0)');
  g.fillStyle = tg;
  // Three soft wedges, widening away from the head.
  [[30, 0.35], [18, 0.55], [8, 0.9]].forEach(([half, a]) => {
    g.globalAlpha = a; g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(90, 32 - half, 256, 32 - half);
    g.lineTo(256, 32 + half); g.quadraticCurveTo(90, 32 + half, 0, 38); g.closePath(); g.fill();
  });
  return (sprites = { ok: true, head: head.c, tail: tail.c });
}

/** A comet whose head is r px at (x, y); the tail runs `len` px along (ux, uy). */
export function drawCometAt(ctx, x, y, r, ux, uy, len, alpha = 1) {
  const sp = bake();
  ctx.save();
  ctx.globalAlpha = alpha;
  if (sp.ok) {
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.drawImage(sp.tail, 0, -r * 1.6, len, r * 3.2);
    ctx.drawImage(sp.head, -r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
  } else {
    ctx.fillStyle = '#eaf7ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** Longer the closer it is to the Sun (world distance d). */
export function tailLength(d, scale) {
  const near = Math.max(34, Math.min(130, 150 - d * 0.32));
  return near * Math.max(0.85, Math.min(1.5, scale * 1.7));
}

export const cometRadius = scale => Math.max(5, Math.min(9, 8 * scale));

export function drawFlare(ctx, x, y, k, r) {
  const size = r * (1 + k * 1.6);
  const gr = ctx.createRadialGradient(x, y, 0, x, y, size);
  gr.addColorStop(0, `rgba(255,255,255,${(0.95 * (1 - k)).toFixed(2)})`);
  gr.addColorStop(0.45, `rgba(255,190,80,${(0.7 * (1 - k)).toFixed(2)})`);
  gr.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
}

/** The picture on a tray button. */
export function paintTrayIcon(canvas, kind, size = 44) {
  try {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * dpr);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (kind === 'comet') drawCometAt(g, size * 0.34, size * 0.66, 7, 0.72, -0.69, size * 0.78);
    else drawBallAt(g, size / 2, size / 2, size * 0.34, -0.35);
  } catch (_) { /* decoration */ }
}
