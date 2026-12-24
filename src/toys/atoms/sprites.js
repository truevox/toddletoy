/** Glossy balls and hands, drawn once per size and reused every frame. */
import { ELEMENTS } from './rules.js';

export const COLOURS = {
  H: { light: '#ffffff', mid: '#eef1fa', dark: '#b9c2da', edge: '#7d88aa', ink: '#27305c' },
  O: { light: '#ffb3a8', mid: '#f0544a', dark: '#b51f28', edge: '#8e1620', ink: '#ffffff' },
  N: { light: '#b4d6ff', mid: '#3f86ea', dark: '#1f4fb4', edge: '#173c8c', ink: '#ffffff' },
  C: { light: '#a3a9b6', mid: '#555a66', dark: '#2a2d35', edge: '#17191f', ink: '#ffffff' },
};

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size);
  return c;
}

function ball(el, r, dpr) {
  const R = r * dpr, c = canvas(R * 2 + 8 * dpr), g = c.getContext('2d');
  if (!g) return c;
  const col = COLOURS[el], mid = c.width / 2;
  const fill = g.createRadialGradient(mid - R * 0.35, mid - R * 0.4, R * 0.1, mid, mid, R);
  fill.addColorStop(0, col.light); fill.addColorStop(0.55, col.mid); fill.addColorStop(1, col.dark);
  g.fillStyle = fill;
  g.beginPath(); g.arc(mid, mid, R, 0, Math.PI * 2); g.fill();
  g.lineWidth = 2 * dpr; g.strokeStyle = col.edge; g.stroke();
  g.fillStyle = col.ink;
  g.font = `bold ${Math.round(R * 1.05)}px 'Trebuchet MS', Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(el, mid, mid + R * 0.07);
  // Shine
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.ellipse(mid - R * 0.42, mid - R * 0.52, R * 0.26, R * 0.15, -0.7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(mid - R * 0.66, mid - R * 0.2, R * 0.07, 0, Math.PI * 2); g.fill();
  return c;
}

/** A round mitten pointing along +x, with a thumb and (when free) a face. */
function hand(el, r, dpr, smiling) {
  const R = r * 0.34 * dpr, c = canvas(R * 3.2), g = c.getContext('2d');
  if (!g) return c;
  const col = COLOURS[el], mid = c.width / 2;
  g.fillStyle = el === 'H' ? '#ffffff' : col.mid;
  g.strokeStyle = col.edge; g.lineWidth = 1.6 * dpr;
  g.beginPath(); g.ellipse(mid - R * 0.1, mid - R * 0.95, R * 0.34, R * 0.55, 0.7, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(mid, mid, R, 0, Math.PI * 2); g.fill(); g.stroke();
  if (smiling) {
    g.strokeStyle = col.ink; g.fillStyle = col.ink; g.lineWidth = 1.5 * dpr; g.lineCap = 'round';
    // Face turned so that it reads upright when the arm points up.
    g.translate(mid, mid); g.rotate(Math.PI / 2);
    for (const x of [-0.34, 0.34]) { g.beginPath(); g.arc(x * R, -R * 0.22, R * 0.11, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(0, R * 0.02, R * 0.45, 0.35, Math.PI - 0.35); g.stroke();
  }
  return c;
}

export function makeSprites(r, dpr) {
  const out = { r, dpr, ball: {}, open: {}, held: {} };
  for (const el of ELEMENTS) {
    out.ball[el] = ball(el, r, dpr);
    out.open[el] = hand(el, r, dpr, true);
    out.held[el] = hand(el, r, dpr, false);
  }
  return out;
}
