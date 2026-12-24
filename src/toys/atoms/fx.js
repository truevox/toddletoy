/**
 * What a finished molecule does. Each effect follows its molecule for a couple
 * of seconds. With reduced motion the same pictures appear but stay still.
 */
const TAU = Math.PI * 2;
const DURATION = { h2o: 1.8, co2: 2.4, h2: 3.5, o2: 2.2, n2: 2, ch4: 3, nh3: 2.4, h2o2: 2.4, c2h4: 3, ethanol: 2.8, clasp: 0.45 };
const COUNT = { h2o: 22, co2: 26, o2: 7, n2: 6, nh3: 5, h2o2: 30, ethanol: 14, clasp: 7, h2: 8 };

/** Spread values in 0..1 that are the same every time. */
const spread = (i, k) => (i * k + 0.13) % 1;

export class Effects {
  constructor() {
    this.list = [];      // { kind, ids, x, y, t }
    this.box = { left: 0, top: 0, right: 0, bottom: 0 };
  }

  add(kind, ids, x = 0, y = 0) {
    if (ids) this.list = this.list.filter(e => !e.ids || !e.ids.some(i => ids.includes(i)));
    if (this.list.length > 14) this.list.shift();
    this.list.push({ kind, ids, x, y, t: 0 });
  }

  clear() { this.list.length = 0; }

  step(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt;
      if (e.t >= (DURATION[e.kind] || 2)) this.list.splice(i, 1);
    }
  }

  draw(ctx, world, boundsOf, reduced) {
    const r = world.layout.r;
    for (const e of this.list) {
      if (e.ids) {
        if (!boundsOf(world, e.ids, this.box)) continue;
        e.x = (this.box.left + this.box.right) / 2; e.y = (this.box.top + this.box.bottom) / 2;
      }
      const span = DURATION[e.kind] || 2;
      const p = reduced ? 0.45 : e.t / span;
      ctx.globalAlpha = Math.min(1, e.t * 6, (span - e.t) * 2.5);
      DRAW[e.kind]?.(ctx, e, p, r, COUNT[e.kind] || 0, reduced ? 0 : e.t, this.box);
      ctx.globalAlpha = 1;
    }
  }
}

function circle(ctx, x, y, rad, fill, stroke) {
  ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function drop(ctx, x, y, size, angle, fill, edge) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.7);
  ctx.quadraticCurveTo(size, -size * 0.4, size, size * 0.1);
  ctx.arc(0, size * 0.1, size, 0, Math.PI);
  ctx.quadraticCurveTo(-size, -size * 0.4, 0, -size * 1.7);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

/** Bubbles rising from around the molecule. */
function bubbles(ctx, e, p, r, n, size, rise, tint) {
  for (let i = 0; i < n; i++) {
    const q = (p * 1.6 + spread(i, 0.618)) % 1;
    const x = e.x + (spread(i, 0.377) - 0.5) * r * 6 + Math.sin(q * 9 + i) * r * 0.18;
    const y = e.y + r * 1.4 - q * r * rise;
    const rad = r * size * (0.5 + spread(i, 0.29));
    circle(ctx, x, y, rad, tint, 'rgba(70,120,190,0.85)');
    circle(ctx, x - rad * 0.3, y - rad * 0.3, rad * 0.22, '#fff');
  }
}

const DRAW = {
  clasp(ctx, e, p, r, n) {
    ctx.strokeStyle = '#ffb300'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + 0.4, from = r * (0.6 + p * 0.9), to = from + r * 0.45 * (1 - p);
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * from, e.y + Math.sin(a) * from);
      ctx.lineTo(e.x + Math.cos(a) * to, e.y + Math.sin(a) * to);
      ctx.stroke();
    }
  },
  h2o(ctx, e, p, r, n) {
    ctx.strokeStyle = 'rgba(46,134,222,0.7)'; ctx.lineWidth = 3;
    for (const k of [0, 0.3]) {
      const q = Math.max(0, p - k);
      ctx.beginPath(); ctx.ellipse(e.x, e.y + r * 1.5, r * (1 + q * 4), r * (0.3 + q * 1.1), 0, 0, TAU); ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const vx = (spread(i, 0.618) - 0.5) * r * 9, vy = -r * (3 + spread(i, 0.41) * 5);
      const x = e.x + vx * p, y = e.y + vy * p + r * 11 * p * p;
      drop(ctx, x, y, r * (0.13 + spread(i, 0.27) * 0.14), Math.atan2(vy + r * 22 * p, vx) + Math.PI / 2, '#6fc3ff', '#1e6fc0');
    }
  },
  co2(ctx, e, p, r, n) { bubbles(ctx, e, p, r, n, 0.19, 5, 'rgba(190,225,255,0.55)'); },
  h2o2(ctx, e, p, r, n) { bubbles(ctx, e, p, r, n, 0.11, 3, 'rgba(255,255,255,0.85)'); },
  h2(ctx, e, p, r, n, t, box) {
    // A balloon string, and a few sparkles left behind.
    ctx.strokeStyle = '#6d67a8'; ctx.lineWidth = 3;
    ctx.beginPath();
    const top = box.bottom + r * 0.9;
    ctx.moveTo(e.x, top);
    for (let i = 1; i <= 12; i++) ctx.lineTo(e.x + Math.sin(i * 0.9 - t * 4) * r * 0.2, top + i * r * 0.2);
    ctx.stroke();
    ctx.fillStyle = '#ffc93c';
    for (let i = 0; i < n; i++) {
      const q = (p * 2 + spread(i, 0.618)) % 1;
      circle(ctx, e.x + (spread(i, 0.37) - 0.5) * r * 5, e.y + r + q * r * 3, r * 0.09 * (1 - q), '#ffc93c');
    }
  },
  o2(ctx, e, p, r, n) {
    ctx.strokeStyle = 'rgba(60,150,215,0.75)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const y = e.y + (i - (n - 1) / 2) * r * 0.75;
      const x = e.x - r * 6 + ((p * 1.3 + spread(i, 0.618) * 0.5) % 1.4) * r * 9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + r, y - r * 0.5, x + r * 1.8, y + r * 0.45, x + r * 2.6, y - r * 0.1);
      ctx.arc(x + r * 2.6, y - r * 0.35, r * 0.25, Math.PI / 2, Math.PI * 1.8, true);
      ctx.stroke();
    }
  },
  n2(ctx, e, p, r, n, t, box) {
    // Puffs start around the outside of the pair.
    const rx = (box.right - box.left) / 2 + r * (1.2 + p * 1.6), ry = (box.bottom - box.top) / 2 + r * (1 + p);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      circle(ctx, e.x + Math.cos(a) * rx, e.y + Math.sin(a) * ry, r * (0.45 + p * 0.45), 'rgba(150,165,225,0.34)', 'rgba(110,125,195,0.5)');
    }
  },
  ch4(ctx, e, p, r, n, t, box) {
    // Above the molecule; beside it when the top of the screen is in the way.
    const flick = Math.sin(t * 9) * 0.06, room = box.top - r * 1.1 >= r * 2.6;
    const x = room ? e.x : box.right + r * 2.2 < ctx.canvas.clientWidth ? box.right + r * 1.9 : box.left - r * 1.9;
    const base = room ? box.top - r * 1.1 : Math.max(r * 2.8, e.y);
    const flame = (h, w, fill) => {
      ctx.beginPath();
      ctx.moveTo(x + flick * r * 3, base - h);
      ctx.bezierCurveTo(x + w * 0.4, base - h * 0.55, x + w, base - h * 0.3, x + w * 0.7, base);
      ctx.quadraticCurveTo(x, base + w * 0.6, x - w * 0.7, base);
      ctx.bezierCurveTo(x - w, base - h * 0.3, x - w * 0.4, base - h * 0.55, x + flick * r * 3, base - h);
      ctx.fillStyle = fill; ctx.fill();
    };
    flame(r * (2.3 + flick * 2), r * 0.95, 'rgba(40,110,255,0.8)');
    flame(r * (1.4 - flick), r * 0.55, 'rgba(120,200,255,0.9)');
    flame(r * 0.65, r * 0.28, 'rgba(230,250,255,0.95)');
  },
  nh3(ctx, e, p, r, n, t, box) {
    ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(125,155,40,0.8)';
    for (let i = 0; i < n; i++) {
      const x = e.x + (i - (n - 1) / 2) * r * 0.9, y = box.top - r * 0.6 - p * r * 1.4 - (i % 2) * r * 0.4;
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) ctx.lineTo(x + Math.sin(k * 0.9 + t * 5 + i) * r * 0.2, y - k * r * 0.18);
      ctx.stroke();
    }
    for (let i = -1; i <= 1; i++) circle(ctx, e.x + i * r * (1.4 + p), box.top - r * 0.4 - p * r, r * (0.5 + p * 0.3), 'rgba(205,220,110,0.3)');
  },
  c2h4(ctx, e, p, r, n, t, box) {
    // Ethylene is the gas that ripens fruit: a banana turns from green to yellow.
    const k = Math.max(0, Math.min(1, (p - 0.15) * 2));
    const x = box.right + r * 3.2 > ctx.canvas.clientWidth ? box.left - r * 2 : box.right + r * 2;
    ctx.save();
    ctx.translate(x, e.y);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#6b5a1e';
    ctx.fillRect(r * 1.1, -r * 0.95, r * 0.24, r * 0.4); // stalk
    ctx.beginPath();
    ctx.moveTo(-r * 1.3, -r * 0.35);
    ctx.bezierCurveTo(-r * 0.7, r * 1.35, r * 1.05, r * 0.95, r * 1.36, -r * 0.65);
    ctx.lineTo(r * 1.08, -r * 0.66);
    ctx.bezierCurveTo(r * 0.6, r * 0.2, -r * 0.3, r * 0.3, -r * 1.3, -r * 0.35);
    ctx.fillStyle = `rgb(${Math.round(120 + 135 * k)},${Math.round(180 + 34 * k)},${Math.round(60 - 20 * k)})`;
    ctx.fill();
    ctx.strokeStyle = '#6b5a1e'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  },
  ethanol(ctx, e, p, r, n) {
    // It dries away into the air.
    for (let i = 0; i < n; i++) {
      const q = (p + spread(i, 0.618) * 0.6) % 1;
      const x = e.x + (spread(i, 0.377) - 0.5) * r * 7, y = e.y + r * 1.5 - q * r * 5;
      drop(ctx, x, y, r * 0.32 * (1 - q * 0.8), 0, 'rgba(180,140,235,0.75)', 'rgba(110,80,180,0.8)');
    }
  },
};

/** A contented glow behind a finished molecule with no name here. */
export function drawGlow(ctx, box, r, wall, reduced) {
  const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
  const breathe = reduced ? 0 : Math.sin(wall * 2) * r * 0.15;
  const rx = (box.right - box.left) / 2 + r * 2 + breathe, ry = (box.bottom - box.top) / 2 + r * 2 + breathe;
  for (const k of [1, 0.82, 0.64]) {
    ctx.fillStyle = 'rgba(255,206,90,0.16)';
    ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, TAU); ctx.fill();
  }
}
