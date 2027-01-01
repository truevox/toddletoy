// A small, deterministic kinematic machine sandbox.
// Gear trains and open belts transmit angular motion; this is an educational
// mechanism model, not a calibrated engineering simulator.
export const STEP = 1 / 60;
export const MAX_PARTS = 16;
export const MAX_LINKS = 24;
export const MOTOR_SPEED = 2.4;
const SNAP_TOLERANCE = 8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 12-tooth small gears use an 18px pitch radius; 18-tooth large gears
// use 27px. The visual tooth count and kinematic ratio therefore agree.
const GEAR_RADIUS = Object.freeze({ smallGear: 18, largeGear: 27, crank: 18, motor: 18 });
const BELT_RADIUS = Object.freeze({ pulley: 22, motor: 21, fan: 18 });
const GEAR_KINDS = new Set(Object.keys(GEAR_RADIUS));
const BELT_KINDS = new Set(Object.keys(BELT_RADIUS));
const COLORS = Object.freeze({
    smallGear: '#d98c39',
    largeGear: '#4e91bd',
    pulley: '#b47b55',
    crank: '#8b70b5',
    motor: '#4c9b78',
    fan: '#d36d79'
});
const wrapAngle = value => {
    while (value > Math.PI) value -= Math.PI * 2;
    while (value < -Math.PI) value += Math.PI * 2;
    return value;
};

export class MachineWorld {
    constructor(width = 480, height = 300) {
        this.width = width;
        this.height = height;
        this.scale = 1;
        this.parts = [];
        this.links = [];
        this.nextId = 1;
        this.motorOn = false;
    }
    gearRadius(kind) { return (GEAR_RADIUS[kind] || 0) * this.scale; }
    beltRadius(kind) { return (BELT_RADIUS[kind] || 0) * this.scale; }
    part(id) { return this.parts.find(p => p.id === id) || null; }
    motor() { return this.parts.find(p => p.kind === 'motor') || null; }
    add(kind, x = this.width / 2, y = this.height / 2) {
        if (!COLORS[kind] || this.parts.length >= MAX_PARTS) return null;
        if (kind === 'motor' && this.motor()) return null;
        if (!Number.isFinite(x + y)) return null;
        const radius = Math.max(this.gearRadius(kind), this.beltRadius(kind), kind === 'fan' ? 20 * this.scale : 0);
        const p = {
            id: this.nextId++, kind, x: clamp(x, radius + 12, this.width - radius - 12),
            y: clamp(y, radius + 12, this.height - radius - 12), angle: 0, color: COLORS[kind]
        };
        this.parts.push(p);
        if (GEAR_KINDS.has(kind)) this.snapGear(p.id);
        this.rebuildGearLinks();
        return p;
    }
    resize(width, height) {
        if (!(width > 0 && height > 0)) return;
        const sx = width / this.width, sy = height / this.height;
        this.scale = Math.min(width / 480, height / 300);
        for (const p of this.parts) {
            const radius = Math.max(this.gearRadius(p.kind), this.beltRadius(p.kind), p.kind === 'fan' ? 20 * this.scale : 0);
            p.x = clamp(p.x * sx, radius + 8, width - radius - 8);
            p.y = clamp(p.y * sy, radius + 8, height - radius - 8);
        }
        this.width = width;
        this.height = height;
        this.rebuildGearLinks();
    }
    at(x, y) {
        const crankHandle = [...this.parts].reverse().find(p => this.isCrankHandleHit(p, x, y));
        if (crankHandle) return crankHandle;
        return [...this.parts].reverse().find(p => {
            const r = Math.max(this.gearRadius(p.kind), this.beltRadius(p.kind), p.kind === 'fan' ? 20 * this.scale : 0);
            // The motor's visible casing extends well left of its rotor.
            if (p.kind === 'motor') {
                const dx = x - p.x, dy = y - p.y;
                if (dx >= -r - 25 * this.scale && dx <= 6 * this.scale && Math.abs(dy) <= r * .72) return true;
            }
            const reach = p.kind === 'crank' ? r + 22 * this.scale : r + 11 * this.scale;
            return Math.hypot(p.x - x, p.y - y) <= reach;
        }) || null;
    }
    move(id, x, y) {
        const p = this.part(id);
        if (!p || !Number.isFinite(x + y)) return false;
        const r = Math.max(this.gearRadius(p.kind), this.beltRadius(p.kind), p.kind === 'fan' ? 20 * this.scale : 0);
        p.x = clamp(x, r + 8, this.width - r - 8);
        p.y = clamp(y, r + 8, this.height - r - 8);
        return true;
    }
    finishMove(id) {
        const p = this.part(id);
        if (!p) return false;
        if (GEAR_KINDS.has(p.kind)) this.snapGear(id);
        this.rebuildGearLinks();
        return true;
    }
    snapGear(id) {
        const p = this.part(id);
        if (!p || !GEAR_KINDS.has(p.kind)) return false;
        let best = null;
        for (const other of this.parts) {
            if (other.id === id || !GEAR_KINDS.has(other.kind)) continue;
            const target = this.gearRadius(p.kind) + this.gearRadius(other.kind);
            const dx = p.x - other.x, dy = p.y - other.y;
            const distance = Math.hypot(dx, dy);
            const error = Math.abs(distance - target);
            if (error <= 22 && (!best || error < best.error)) {
                best = { other, target, distance, dx, dy, error };
            }
        }
        if (!best) return false;
        const direction = best.distance > 1e-6 ? 1 / best.distance : 1;
        const dx = best.distance > 1e-6 ? best.dx * direction : 1;
        const dy = best.distance > 1e-6 ? best.dy * direction : 0;
        const x = best.other.x + dx * best.target, y = best.other.y + dy * best.target;
        const margin = this.gearRadius(p.kind) + 8;
        if (x < margin || x > this.width - margin || y < margin || y > this.height - margin) return false;
        p.x = x;
        p.y = y;
        return true;
    }
    hasPath(fromId, toId) {
        const seen = new Set([fromId]), queue = [fromId];
        while (queue.length) {
            const id = queue.shift();
            if (id === toId) return true;
            for (const link of this.links) {
                const next = link.a === id ? link.b : link.b === id ? link.a : null;
                if (next !== null && !seen.has(next)) { seen.add(next); queue.push(next); }
            }
        }
        return false;
    }
    rebuildGearLinks() {
        this.links = this.links.filter(link => link.kind === 'belt'
            && this.part(link.a) && this.part(link.b)
            && BELT_KINDS.has(this.part(link.a).kind) && BELT_KINDS.has(this.part(link.b).kind));
        const candidates = [];
        for (let i = 0; i < this.parts.length; i++) {
            const a = this.parts[i];
            if (!GEAR_KINDS.has(a.kind)) continue;
            for (let j = i + 1; j < this.parts.length; j++) {
                const b = this.parts[j];
                if (!GEAR_KINDS.has(b.kind)) continue;
                const target = this.gearRadius(a.kind) + this.gearRadius(b.kind);
                const error = Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - target);
                if (error <= SNAP_TOLERANCE) candidates.push({ a: a.id, b: b.id, error });
            }
        }
        candidates.sort((a, b) => a.error - b.error);
        for (const link of candidates) {
            if (this.links.length >= MAX_LINKS) break;
            if (this.hasPath(link.a, link.b)) continue;
            this.links.push({ a: link.a, b: link.b, kind: 'gear' });
        }
    }
    connectBelt(aId, bId) {
        const a = this.part(aId), b = this.part(bId);
        if (!a || !b || a.id === b.id || !BELT_KINDS.has(a.kind) || !BELT_KINDS.has(b.kind)) return false;
        if (this.links.length >= MAX_LINKS || this.hasPath(aId, bId)) return false;
        this.links.push({ a: aId, b: bId, kind: 'belt' });
        return true;
    }
    ratio(link, fromId) {
        const a = this.part(link.a), b = this.part(link.b);
        if (!a || !b) return 0;
        const from = fromId === a.id ? a : b;
        const to = fromId === a.id ? b : a;
        const sourceRadius = link.kind === 'gear' ? this.gearRadius(from.kind) : this.beltRadius(from.kind);
        const targetRadius = link.kind === 'gear' ? this.gearRadius(to.kind) : this.beltRadius(to.kind);
        if (!sourceRadius || !targetRadius) return 0;
        return (link.kind === 'gear' ? -1 : 1) * sourceRadius / targetRadius;
    }
    advance(sourceId, delta) {
        if (!this.part(sourceId) || !Number.isFinite(delta) || delta === 0) return 0;
        const changes = new Map([[sourceId, delta]]), queue = [sourceId];
        while (queue.length) {
            const id = queue.shift(), amount = changes.get(id);
            for (const link of this.links) {
                const next = link.a === id ? link.b : link.b === id ? link.a : null;
                if (next === null || changes.has(next)) continue;
                changes.set(next, amount * this.ratio(link, id));
                queue.push(next);
            }
        }
        for (const [id, amount] of changes) this.part(id).angle = wrapAngle(this.part(id).angle + amount);
        return changes.size;
    }
    turnCrank(id, delta) {
        const p = this.part(id);
        if (!p || p.kind !== 'crank' || this.motorOn) return false;
        return this.advance(id, delta) > 0;
    }
    toggleMotor() {
        if (!this.motor()) return false;
        this.motorOn = !this.motorOn;
        return this.motorOn;
    }
    step(dt = STEP) {
        if (!Number.isFinite(dt) || dt <= 0) return 0;
        const motor = this.motor();
        if (!motor || !this.motorOn) return 0;
        return this.advance(motor.id, MOTOR_SPEED * Math.min(dt, .05));
    }
    remove(id) {
        const p = this.part(id);
        if (!p) return false;
        this.parts = this.parts.filter(v => v.id !== id);
        this.links = this.links.filter(link => link.a !== id && link.b !== id);
        if (p.kind === 'motor') this.motorOn = false;
        this.rebuildGearLinks();
        return true;
    }
    reset() {
        this.motorOn = false;
        for (const p of this.parts) p.angle = 0;
    }
    clear() {
        this.motorOn = false;
        this.parts = [];
        this.links = [];
        this.nextId = 1;
    }
    crankHandle(p) {
        const radius = this.gearRadius('crank') + 12 * this.scale;
        return { x: p.x + Math.cos(p.angle) * radius, y: p.y + Math.sin(p.angle) * radius };
    }
    isCrankHandleHit(p, x, y) {
        if (!p || p.kind !== 'crank') return false;
        const handle = this.crankHandle(p);
        return Math.hypot(handle.x - x, handle.y - y) <= 16 * this.scale;
    }
}
