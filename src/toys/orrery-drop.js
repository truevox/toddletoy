/**
 * Balls that have been let go: near a planet the camera goes there, the ball
 * is held above it until the view settles, then falls with that world's
 * gravity. In empty space it just drifts away.
 */
import { BODIES } from './orrery-data.js';
import { screenToWorld, scaleOf, clamp } from './orrery-camera.js';
import { flickToWorld } from './orrery-comet.js';
import { dropTarget, makeBall, startFall, stepBall } from './orrery-ball.js';
import { drawBallAt, drawPuff } from './orrery-ball-draw.js';
import { select } from './orrery-actions.js';
import { burst } from './orrery-sky.js';

const MAX_BALLS = 4, HOLD_S = 0.45, HOLD_MAX_S = 1.5, DRIFT_S = 4, PUFF_S = 0.8, LEAVE_S = 0.35;
const MIN_DROP = 110, EDGE = 4;
const _w = { x: 0, y: 0 }, _v = { x: 0, y: 0 };

export class BallDrops {
  constructor(toy) {
    this.t = toy;
    this.balls = [];
    this.puff = { body: -1, age: -1 };
    this.visit = -1; // the world the camera is visiting for a ball
    this._phase = null; this._body = -1; this._fall = -1;
  }

  /** Radius of the ball on this screen, px. */
  radius() { return clamp(Math.min(this.t.free.w, this.t.free.h) * 0.04, 13, 20); }

  /** Screen radius of a followed world. */
  _world() { return clamp(0.17 * Math.min(this.t.free.w, this.t.free.h), 34, 72); }

  /** How high above the surface a fall starts: the same for every world. */
  height() {
    const room = this.t.viewTarget.cy - this.t.free.y - this._world() - this.radius() * 2 - EDGE;
    return clamp(room, 80, 190);
  }

  /**
   * How far down to move the followed world (centred at cy) so that a ball
   * has a drop worth watching above it, as far as there is room below.
   */
  shift(cy) {
    const t = this.t, f = t.free;
    if (this.visit < 0 || t.sel !== this.visit) return 0;
    const above = cy - f.y, planet = this._world();
    const want = MIN_DROP + planet + this.radius() * 2 + EDGE - above;
    return clamp(want, 0, Math.max(0, f.h - above - planet - EDGE * 2));
  }

  /** Let go at screen (x, y) with screen velocity v. */
  release(x, y, v) {
    const t = this.t, S = t.S;
    t._computePositions();
    const body = dropTarget(S.px, S.py, S.pr, x, y);
    if (this.balls.length >= MAX_BALLS) this.balls.shift();
    t.ui.root.dataset.ballFall = '';
    this._fall = -1;
    if (body < 0) this._drift(x, y, v);
    else {
      const b = makeBall(body, x < S.px[body] ? -1 : 1);
      b.fromX = x; b.fromY = y; b.x = x; b.y = y;
      this.balls.push(b);
      this.visit = body;
      select(t, body);
    }
    this._publish();
  }

  _drift(x, y, v) {
    const { view, cam } = this.t;
    screenToWorld(view, cam, x, y, _w);
    flickToWorld(v.x, v.y, view.base, cam.z, _v);
    const b = makeBall(-1);
    Object.assign(b, { phase: 'drift', x, y, wx: _w.x, wy: _w.y, vx: _v.x * 0.35 + 9, vy: _v.y * 0.35 - 6 });
    this.balls.push(b);
  }

  step(dt) {
    const t = this.t, list = this.balls;
    if (this.visit >= 0 && t.sel !== this.visit) this.visit = -1;
    let kept = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.phase === 'drift') this._stepDrift(b, dt);
      else this._stepAtPlanet(b, dt);
      if (b.phase !== 'gone') list[kept++] = b;
    }
    list.length = kept;
    if (this.puff.age >= 0 && ((this.puff.age += dt) > PUFF_S || t.sel !== this.puff.body)) this.puff.age = -1;
    this._publish();
  }

  _stepDrift(b, dt) {
    b.t += dt;
    b.wx += b.vx * dt; b.wy += b.vy * dt;
    b.angle += dt * 1.5;
    b.alpha = Math.max(0, Math.min(1, (DRIFT_S - b.t) / 1.5));
    if (b.alpha <= 0) b.phase = 'gone';
  }

  _stepAtPlanet(b, dt) {
    const t = this.t, i = b.body;
    if (t.sel !== i) { // the camera has gone elsewhere
      b.alpha -= dt / LEAVE_S;
      if (b.alpha <= 0 || b.phase === 'hold') b.phase = 'gone';
      return;
    }
    if (b.phase === 'hold') {
      b.t += dt;
      const c = t.cam, settled = Math.abs(c.z - c.tz) / c.tz < 0.04;
      if ((b.t >= HOLD_S && settled) || b.t >= HOLD_MAX_S) startFall(b, this.height());
      return;
    }
    const event = stepBall(b, dt, t.S.pr[i] + this.radius());
    if (event === 'land') t.chimes.boop(Math.min(1, b.hit));
    else if (event === 'plunge') this._plunge(b);
  }

  _plunge(b) {
    const t = this.t, i = b.body;
    if (i === 0) {
      t.chimes.fizz();
      if (!t.reduced) burst(t.S.particles, t.S.px[0], t.S.py[0] - t.S.pr[0], 10);
      return;
    }
    t.chimes.thump();
    this.puff.body = i; this.puff.age = 0;
  }

  /** Screen position now: planets move, so it is worked out from them. */
  _place(b) {
    const { view, cam, S, reduced } = this.t, br = this.radius();
    if (b.phase === 'drift') {
      const s = scaleOf(view, cam);
      b.x = view.cx + (b.wx - cam.fx) * s; b.y = view.cy + (b.wy - cam.fy) * s;
      return br;
    }
    const i = b.body, px = S.px[i], py = S.py[i], pr = S.pr[i];
    if (b.phase === 'hold') {
      const k = reduced ? 1 : Math.min(1, b.t / HOLD_S), e = k * k * (3 - 2 * k);
      b.x = b.fromX + (px - b.fromX) * e;
      b.y = b.fromY + (py - pr - br - this.height() - b.fromY) * e;
      return br;
    }
    const d = pr + br + b.h;
    b.x = px + Math.sin(b.angle) * d;
    b.y = py - Math.cos(b.angle) * d;
    return b.phase === 'sink' ? br * (0.5 + 0.5 * b.alpha) : br;
  }

  draw(ctx) {
    const { S, reduced } = this.t;
    for (const b of this.balls) {
      const r = this._place(b);
      drawBallAt(ctx, b.x, b.y, r, b.angle * 1.6, Math.max(0, b.alpha));
    }
    const p = this.puff;
    if (p.age >= 0) {
      drawPuff(ctx, S.px[p.body], S.py[p.body] - S.pr[p.body], this.radius() * 1.35, p.age / PUFF_S, BODIES[p.body].color, reduced);
    }
  }

  /**
   * For tests: what the newest ball is doing and where. The last fall time
   * stays up after the ball has gone, until another is let go.
   */
  _publish() {
    const root = this.t.ui?.root;
    if (!root) return;
    const b = this.balls[this.balls.length - 1];
    const phase = b ? b.phase : '', body = b ? b.body : -1;
    const fall = b && b.landed ? Math.round(b.fallS * 1000) : this._fall;
    if (fall !== this._fall) root.dataset.ballFall = String((this._fall = fall));
    if (phase === this._phase && body === this._body) return;
    root.dataset.ball = this._phase = phase;
    this._body = body;
    root.dataset.ballBody = body < 0 ? '' : BODIES[body].id;
  }

  clear() {
    this.balls.length = 0;
    this.puff.age = -1;
    this.visit = -1;
    this._publish();
  }
}
