import { isAromatic } from './catalog.js';
/** Draws the scene: background, tray, arms and hands, balls and names. */
import { COLOURS } from './sprites.js';
import { VALENCE } from './rules.js';
import { placeLabel } from './labels.js';
import { moleculeName, stereoQualifier } from './names.js';
import { displayFormula } from './molecules.js';

const TAU = Math.PI * 2;
const REACH_RANGE = 5.2;      // radii
const taken = new Float64Array(8);

function stamp(ctx, img, x, y, dpr, angle = 0, scale = 1) {
  const s = img.width / dpr * scale;
  if (!angle) { ctx.drawImage(img, x - s / 2, y - s / 2, s, s); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.drawImage(img, -s / 2, -s / 2, s, s);
  ctx.restore();
}

/** Ease an angle towards a target the short way round. */
function turn(from, to, k) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return from + d * k;
}

/** Middle of the widest gap among the first `n` angles in `taken`. */
function gap(n, fallback) {
  if (!n) return fallback;
  let best = 0, width = -1;
  for (let i = 0; i < n; i++) {
    let next = TAU;
    for (let j = 0; j < n; j++) {
      const d = ((taken[j] - taken[i]) % TAU + TAU) % TAU;
      if (j !== i && d < next) next = d;
    }
    if (next > width) { width = next; best = taken[i] + next / 2; }
  }
  return best;
}

export function drawBackground(ctx, w, h, fill, layout) {
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  const r = layout.r, y = layout.trayTop + r * 0.25;
  const left = layout.tray[0].x - r * 2, right = layout.tray[layout.tray.length - 1].x + r * 2;
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.strokeStyle = 'rgba(120,120,170,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const x0 = Math.max(4, left), width = Math.min(w - 4, right) - x0, height = r * 2.7, c = r * 0.9;
  ctx.moveTo(x0 + c, y);
  ctx.arcTo(x0 + width, y, x0 + width, y + height, c);
  ctx.arcTo(x0 + width, y + height, x0, y + height, c);
  ctx.arcTo(x0, y + height, x0, y, c);
  ctx.arcTo(x0, y, x0 + width, y, c);
  ctx.fill(); ctx.stroke();
}

/** A tray ball with its hands, one tiny hand per hand it can hold. */
export function drawTray(ctx, layout, sprites, wall, reduced) {
  const { dpr, r } = sprites;
  for (const t of layout.tray) {
    const bob = reduced ? 0 : Math.sin(wall * 1.6 + t.x * 0.02) * r * 0.05;
    const n = VALENCE[t.el];
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i - (n - 1) / 2) * (n === 4 ? 0.95 : 1.15);
      arm(ctx, t.el, t.x, t.y + bob, a, r * 1.42, r);
      stamp(ctx, sprites.open[t.el], t.x + Math.cos(a) * r * 1.42, t.y + bob + Math.sin(a) * r * 1.42, dpr, a, 0.85);
    }
    stamp(ctx, sprites.ball[t.el], t.x, t.y + bob, dpr);
  }
}

function arm(ctx, el, x, y, angle, length, r, side = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const sx = x + c * r * 0.6 - s * side, sy = y + s * r * 0.6 + c * side;
  const ex = x + c * length - s * side, ey = y + s * length + c * side;
  const bend = r * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo((sx + ex) / 2 - s * bend, (sy + ey) / 2 + c * bend, ex, ey);
  ctx.strokeStyle = COLOURS[el].edge; ctx.lineWidth = r * 0.3; ctx.stroke();
  ctx.strokeStyle = el === 'H' ? '#ffffff' : COLOURS[el].mid; ctx.lineWidth = r * 0.3 - 3; ctx.stroke();
}

/** Which way, and how far, each free hand points this frame. */
function reachTargets(list, r) {
  for (const b of list) { b.near = null; b.nearD = r * REACH_RANGE; }
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.free) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.free || a.mol === b.mol) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < a.nearD) { a.near = b; a.nearD = d; }
      if (d < b.nearD) { b.near = a; b.nearD = d; }
    }
  }
}

export function drawAtoms(ctx, world, sprites, wall, reduced) {
  const list = world.sim.list, holds = world.sim.holds, { r, dpr } = sprites;
  reachTargets(list, r);
  ctx.fillStyle = 'rgba(60,60,110,0.14)';
  for (const b of list) {
    ctx.beginPath(); ctx.ellipse(b.x + r * 0.12, b.y + r * (b.held ? 1.25 : 1.05), r * 0.8, r * 0.22, 0, 0, TAU); ctx.fill();
  }
  // Held arms: each ball reaches to the middle, one arm per hand.
  for (const h of holds) {
    const { a, b, order } = h;
    const angle = Math.atan2(b.y - a.y, b.x - a.x), half = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    for (let i = 0; i < order; i++) {
      const side = (i - (order - 1) / 2) * r * 0.6;
      arm(ctx, a.el, a.x, a.y, angle, half, r, side);
      arm(ctx, b.el, b.x, b.y, angle + Math.PI, half, r, -side);
    }
  }
  // Free hands go in the widest gaps, or towards a partner.
  for (const b of list) {
    if (!b.free) continue;
    let n = 0;
    for (const h of holds) {
      if (h.a === b) taken[n++] = Math.atan2(h.b.y - b.y, h.b.x - b.x);
      else if (h.b === b) taken[n++] = Math.atan2(h.a.y - b.y, h.a.x - b.x);
    }
    if (!b.hands) b.hands = [];
    const towards = b.near ? Math.atan2(b.near.y - b.y, b.near.x - b.x) : null;
    for (let i = 0; i < b.free; i++) {
      let want;
      if (i === 0 && towards !== null) want = towards;
      else if (!n) want = -Math.PI / 2 + (b.id % 5 - 2) * 0.2;
      else if (n === 1 && b.free - i === 1) want = taken[0] + Math.PI;
      else want = gap(n, 0);
      const wiggle = reduced || (i === 0 && b.near) ? 0 : Math.sin(wall * 2.4 + b.id * 1.7 + i * 2) * 0.13;
      taken[n++] = want;
      const angle = turn(b.hands[i] ?? want, want, reduced ? 1 : 0.22) ;
      b.hands[i] = angle;
      let length = r * 1.5;
      if (i === 0 && b.near) length = Math.max(length, Math.min(r * 2.2, b.nearD / 2));
      const a = angle + wiggle;
      arm(ctx, b.el, b.x, b.y, a, length, r);
      stamp(ctx, sprites.open[b.el], b.x + Math.cos(a) * length, b.y + Math.sin(a) * length, dpr, a);
    }
  }
  for (const b of list) {
    const age = world.time - b.born;
    const pop = reduced || age > 0.4 ? 1 : 1 - Math.cos(age * 18) * Math.exp(-age * 9) * 0.7;
    stamp(ctx, sprites.ball[b.el], b.x, b.y, dpr, 0, b.held ? pop * 1.08 : pop);
  }
  // Clasped hands sit on top, one pair per hold.
  for (const h of holds) {
    const { a, b, order } = h;
    const angle = Math.atan2(b.y - a.y, b.x - a.x), c = Math.cos(angle), s = Math.sin(angle);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    for (let i = 0; i < order; i++) {
      const side = (i - (order - 1) / 2) * r * 0.6, off = r * 0.12;
      const size = order === 1 ? 0.95 : 0.74;
      stamp(ctx, sprites.held[b.el], mx - s * side + c * off, my + c * side + s * off, dpr, angle + Math.PI, size);
      stamp(ctx, sprites.held[a.el], mx - s * side - c * off, my + c * side - s * off, dpr, angle, size);
    }
  }
  for (const g of world.leaving) {
    ctx.globalAlpha = Math.max(0, 1 - g.age / 1.6);
    stamp(ctx, sprites.ball[g.el], g.x, g.y, dpr);
    ctx.globalAlpha = 1;
  }
}

const at = { x: 0, y: 0 };

/**
 * The names of the finished molecules, small, each clear of the balls if it can
 * be. `placed` is a scratch list of rectangles, reused from frame to frame.
 */
export function drawNames(ctx, world, layout, lang, placed, box) {
  const size = Math.round(Math.max(15, layout.r * 0.52)), h = size * 2.65, c = size * .8;
  ctx.font = `bold ${size}px 'Trebuchet MS', 'Segoe UI', Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let count = 0;
  for (const m of world.done.values()) {
    if (m.wait > 0 || !boundsOf(world, m.ids, box)) continue;
    const text = m.key ? moleculeName(m.key, lang) + (isAromatic(m.key) ? ' · aromatic' : '') : 'Unidentified';
    const qualifier=stereoQualifier(m.key);
    const labelH=qualifier?h+size*1.1:h;
    const formula = displayFormula(m.formula);
    const w = Math.min(layout.w - 8, Math.max(ctx.measureText(text).width, ctx.measureText(formula).width,ctx.measureText(qualifier).width) + size * 1.4);
    m.slot = placeLabel(at, layout, box, w, labelH, world.sim.list, placed, count, m.slot);
    const rect = placed[count] || (placed[count] = { x: 0, y: 0, w: 0, h: 0 });
    rect.x = at.x; rect.y = at.y; rect.w = w; rect.h = labelH;
    count++;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(at.x + c, at.y);
    ctx.arcTo(at.x + w, at.y, at.x + w, at.y + labelH, c);
    ctx.arcTo(at.x + w, at.y + labelH, at.x, at.y + labelH, c);
    ctx.arcTo(at.x, at.y + labelH, at.x, at.y, c);
    ctx.arcTo(at.x, at.y, at.x + w, at.y, c);
    ctx.fill();
    ctx.fillStyle = '#2c2f5e';
    ctx.fillText(text, at.x + w / 2, at.y + size * .85, w - 8);
    ctx.fillText(formula, at.x + w / 2, at.y + size * 1.95, w - 8);
    if(qualifier)ctx.fillText(qualifier,at.x+w/2,at.y+size*3.05,w-8);
  }
}

/** Bounding box of some atoms, written into `box`; false if they are gone. */
export function boundsOf(world, ids, box) {
  box.left = box.top = Infinity; box.right = box.bottom = -Infinity;
  for (const id of ids) {
    const b = world.bodies.get(id);
    if (!b) return false;
    if (b.x < box.left) box.left = b.x;
    if (b.x > box.right) box.right = b.x;
    if (b.y < box.top) box.top = b.y;
    if (b.y > box.bottom) box.bottom = b.y;
  }
  return ids.length > 0;
}
