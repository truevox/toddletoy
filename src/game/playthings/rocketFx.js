/** The rocket's flame (rides on it) and smoke puffs (stay where they were made). */
const PUFFS = 18;
const PUFF_MS = 700;

/** A teardrop flame 100 units tall, centred, its tip pointing down. */
export function makeFlame(scene) {
    const g = scene.add.graphics();
    const drop = (colour, w, top, bottom) => {
        g.fillStyle(colour, 1);
        g.fillTriangle(-w, top, w, top, 0, bottom);
        g.fillEllipse(0, top, w * 2, w * 1.4);
    };
    drop(0xff6a1a, 30, -30, 50);
    drop(0xffb020, 20, -30, 26);
    drop(0xfff2a0, 10, -30, 6);
    g.__unit = 100;
    return g;
}

/** The numeral stays upright beside the rocket (attachments turn with their host). */
export function upright(numeral, hostAngle, side) {
    if (!numeral) return;
    const a = -hostAngle * Math.PI / 180, x = side * 0.95, y = -0.05;
    numeral.dx = x * Math.cos(a) - y * Math.sin(a);
    numeral.dy = x * Math.sin(a) + y * Math.cos(a);
    numeral.angle = -hostAngle;
}

export class Smoke {
    constructor(scene, reduced) {
        this.scene = scene;
        this.reduced = reduced;
        this.pool = [];
        this.next = 0;
        this.busy = 0;
    }

    puff(x, y, radius, driftX = 0, driftY = 0) {
        let p = this.pool[this.next];
        if (!p) {
            const go = this.scene.add.circle(0, 0, 50, 0xdfe4ee, 1);
            p = this.pool[this.next] = { go, age: PUFF_MS, r: 0, vx: 0, vy: 0 };
        }
        this.next = (this.next + 1) % (this.reduced ? 6 : PUFFS);
        if (p.age >= PUFF_MS) this.busy++;
        p.age = 0; p.r = radius; p.vx = driftX; p.vy = driftY;
        p.go.setPosition(x, y).setScale(radius / 100).setAlpha(0.8).setVisible(true);
    }

    /** A low, lumpy cloud rolling out both ways, where something of size g touched down. */
    cloud(x, y, g) {
        for (let i = -3; i <= 3; i++) {
            const lump = 1 - Math.abs(i) * 0.16 + (i & 1) * 0.14;
            this.puff(x + i * g * 0.14, y + (i & 1) * g * 0.07, g * 0.4 * lump, i * g * 0.45, -g * 0.12 * lump);
        }
    }

    update(dt) {
        if (!this.busy) return;
        for (const p of this.pool) {
            if (!p || p.age >= PUFF_MS) continue;
            p.age += dt;
            if (p.age >= PUFF_MS) { p.go.setVisible(false); this.busy--; continue; }
            const u = p.age / PUFF_MS;
            if (!this.reduced) { p.go.x += p.vx * dt / 1000; p.go.y += p.vy * dt / 1000; }
            p.go.setScale(p.r * (0.5 + u) / 100 * (this.reduced ? 1.5 : 1));
            p.go.setAlpha(0.8 * (1 - u));
        }
    }

    clear() {
        for (const p of this.pool) if (p) p.go.destroy();
        this.pool.length = 0;
        this.next = 0;
        this.busy = 0;
    }
}
