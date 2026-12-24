/**
 * Drawing for the ball and the puff it makes in the clouds. The beach ball is
 * baked once.
 */
import { makeLayer } from './orrery-paint.js';

const TAU = Math.PI * 2;
const SIZE = 64;
const COLOURS = ['#ff5a52', '#ffffff', '#ffd23c', '#ffffff', '#3d8bff', '#ffffff'];
let sprite;

function paint(g, c, r) {
  COLOURS.forEach((col, i) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(c, c);
    g.arc(c, c, r, (i / 6) * TAU, ((i + 1) / 6) * TAU); g.closePath(); g.fill();
  });
  g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, r * 0.2, 0, TAU); g.fill();
  const sh = g.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
  sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,30,.35)');
  g.fillStyle = sh; g.beginPath(); g.arc(c, c, r, 0, TAU); g.fill();
}

export function drawBallAt(ctx, x, y, r, turn = 0, alpha = 1) {
  if (sprite === undefined) {
    const L = makeLayer(SIZE, SIZE);
    if (L) paint(L.g, SIZE / 2, SIZE / 2);
    sprite = L ? L.c : null;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y); ctx.rotate(turn);
  if (sprite) ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
  else paint(ctx, 0, r);
  ctx.restore();
}

/** Cloud thrown up from (x, y), in the planet's colour; k runs 0..1. */
export function drawPuff(ctx, x, y, size, k, colour, still) {
  const spread = size * (still ? 1.6 : 0.6 + 2.2 * Math.sqrt(k));
  ctx.save();
  ctx.globalAlpha = 0.9 * (1 - k);
  for (let i = -3; i <= 3; i++) {
    ctx.fillStyle = i % 2 ? '#fff' : colour;
    ctx.beginPath();
    ctx.arc(x + (i / 3) * spread, y - (still ? 0 : k * size * (1.4 - Math.abs(i) * 0.35)), size * (0.75 - Math.abs(i) * 0.1), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
