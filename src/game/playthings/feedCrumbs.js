/**
 * Crumbs falling from a mouth: a few small reused images of the particle dot.
 * (The toy's spawn and pop bursts are object sized, with a ring: far too big for this.)
 */
const MAX = 36, LIFE_MS = 520, PER_BITE = 6, TEX = 64;
const COLOURS = [0xf6d488, 0xd9a35b, 0xb57a34, 0xfff0c2];
const rand = (a, b) => a + Math.random() * (b - a);

export class Crumbs {
    constructor(scene) {
        this.scene = scene;
        this.free = [];
        this.live = [];
    }

    /** @param {number} g glyph height, the size of everything here */
    bite(x, y, g, depth = 0) {
        const textures = this.scene.textures;
        if (!textures?.exists('particle') || !this.scene.add.image) return;
        for (let i = 0; i < PER_BITE && this.live.length < MAX; i++) {
            const c = this.free.pop() || { go: this.scene.add.image(0, 0, 'particle') };
            const side = i % 2 ? 1 : -1;
            c.x = x + side * rand(0.05, 0.2) * g;
            c.y = y + rand(-0.04, 0.08) * g;
            c.vx = side * rand(0.3, 1.1) * g;
            c.vy = -rand(0.3, 1.3) * g;
            c.gravity = 5 * g;
            c.size = rand(0.05, 0.1) * g;
            c.age = 0;
            c.go.setTint(COLOURS[i % COLOURS.length]).setDepth(depth).setVisible(true)
                .setPosition(c.x, c.y).setScale(c.size / TEX).setAlpha(1);
            if (this.scene.children?.bringToTop) this.scene.children.bringToTop(c.go);
            this.live.push(c);
        }
    }

    update(delta) {
        const s = delta / 1000;
        for (let i = this.live.length - 1; i >= 0; i--) {
            const c = this.live[i];
            c.age += delta;
            if (c.age >= LIFE_MS) {
                c.go.setVisible(false);
                this.free.push(c);
                this.live.splice(i, 1);
                continue;
            }
            c.vy += c.gravity * s;
            c.x += c.vx * s;
            c.y += c.vy * s;
            c.go.setPosition(c.x, c.y).setAlpha(Math.min(1, 2 * (1 - c.age / LIFE_MS)));
        }
    }

    clear() {
        for (const c of this.live.concat(this.free)) c.go.destroy();
        this.live.length = 0;
        this.free.length = 0;
    }
}
