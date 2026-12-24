/**
 * How bubbles look: one clear soap bubble drawn once per size tier (thin iridescent rim,
 * window shine upper left, small glint lower right), and the droplets of a pop.
 */
import { dpr } from '../systems/DisplayScale.js';

const TIERS = [64, 128, 256, 512, 1024];
export const BUBBLE_DEPTH = 6;
const TAU = Math.PI * 2;
const DROPS = 13;
const POP_S = 0.4;
const FLASH_S = 0.16;
const FADE_S = 0.28;

function makeCanvas(scene, key, size, draw) {
    if (!scene.textures.exists(key)) {
        const texture = scene.textures.createCanvas(key, size, size);
        draw(texture.context, size);
        texture.refresh();
    }
    return key;
}

function drawBubble(c, size) {
    const m = size / 2, R = m - 2;
    const lw = Math.max(1.8, R * 0.022);
    c.lineCap = 'round';

    // the film: clear in the middle, a whisper of colour towards the edge
    const film = c.createRadialGradient(m, m, R * 0.55, m, m, R);
    film.addColorStop(0, 'rgba(200,230,255,0)');
    film.addColorStop(0.7, 'rgba(190,225,255,0.07)');
    film.addColorStop(1, 'rgba(225,240,255,0.26)');
    c.fillStyle = film;
    c.beginPath(); c.arc(m, m, R, 0, TAU); c.fill();

    // soft oily colours just inside the rim, then the thin rim itself
    const colour = (u, turn, alpha) => {
        const a = u * TAU;
        const hue = 250 + 110 * Math.sin(a * 2 + turn) + 50 * Math.sin(a * 3 + turn * 2);
        return `hsla(${hue},95%,77%,${alpha})`;
    };
    const ring = (radius, width, alpha, turn) => {
        c.lineWidth = width;
        const conic = c.createConicGradient ? c.createConicGradient(0, m, m) : null;
        if (conic) {
            for (let i = 0; i <= 48; i++) conic.addColorStop(i / 48, colour(i / 48, turn, alpha));
            c.strokeStyle = conic;
            c.beginPath(); c.arc(m, m, radius, 0, TAU); c.stroke();
            return;
        }
        for (let i = 0; i < 90; i++) { // older browsers: the same colours in short arcs
            c.strokeStyle = colour(i / 90, turn, alpha);
            c.beginPath(); c.arc(m, m, radius, (i / 90) * TAU, ((i + 1.05) / 90) * TAU); c.stroke();
        }
    };
    ring(R - lw * 3.2, lw * 3, 0.09, 2.4);
    ring(R - lw * 1.5, lw * 1.3, 0.2, 4.1);
    ring(R - lw * 0.5, lw, 0.95, 0.6);
    c.lineWidth = Math.max(1, lw * 0.35);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.beginPath(); c.arc(m, m, R - 0.5, 0, TAU); c.stroke();

    // window shine: a curved pane upper left, split by its frame, fading away downwards
    const d = Math.PI / 180;
    const light = c.createLinearGradient(m - R * 0.35, m - R * 0.8, m - R * 0.8, m - R * 0.15);
    light.addColorStop(0, 'rgba(255,255,255,0.9)');
    light.addColorStop(1, 'rgba(255,255,255,0.3)');
    c.fillStyle = c.strokeStyle = light;
    c.lineJoin = 'round';
    c.lineWidth = R * 0.03; // rounds the corners
    const pane = (from, to, outer, inner) => {
        c.beginPath();
        c.arc(m, m, R * outer, from, to);
        c.arc(m, m, R * inner, to, from, true);
        c.closePath();
        c.globalAlpha = 0.7;
        c.fill();
        c.globalAlpha = 0.25;
        c.stroke();
        c.globalAlpha = 1;
    };
    pane(199 * d, 222 * d, 0.8, 0.68);
    pane(227 * d, 249 * d, 0.8, 0.69);

    // the small glint lower right
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.65)';
    c.lineWidth = R * 0.045;
    c.beginPath(); c.arc(m, m, R * 0.78, 22 * d, 48 * d); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(m + Math.cos(60 * d) * R * 0.77, m + Math.sin(60 * d) * R * 0.77, R * 0.033, 0, TAU); c.fill();
}

function drawDrop(c, size) {
    const m = size / 2;
    c.fillStyle = 'rgba(190,230,255,0.75)';
    c.beginPath(); c.arc(m, m, m - 2, 0, TAU); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(m * 0.72, m * 0.72, m * 0.34, 0, TAU); c.fill();
}

export class BubbleArt {
    constructor(scene) {
        this.scene = scene;
        this.pops = [];        // { age, image, r, drops: [] } still playing out
        this.spare = [];       // droplet images to reuse
    }

    tierFor(radius) {
        const px = radius * 2 * dpr(this.scene);
        for (const t of TIERS) if (t >= px * 0.98) return t;
        return TIERS[TIERS.length - 1];
    }

    key(tier) { return makeCanvas(this.scene, `tt-bubble-${tier}`, tier, drawBubble); }

    create(radius) {
        const tier = this.tierFor(radius);
        const image = this.scene.add.image(0, 0, this.key(tier)).setDepth(BUBBLE_DEPTH);
        image.bubbleTier = tier;
        return image;
    }

    /** Put a bubble image at (x, y) with this radius, squashed by `wobble` (-0.1..0.1). */
    place(image, x, y, radius, wobble) {
        const tier = this.tierFor(radius);
        if (tier !== image.bubbleTier) { image.setTexture(this.key(tier)); image.bubbleTier = tier; }
        const k = (radius * 2) / (tier - 4);
        image.setPosition(x, y).setScale(k * (1 + wobble), k * (1 - wobble));
        image.setDepth(BUBBLE_DEPTH + 1 / (1 + radius)); // little ones in front
    }

    drop() {
        const image = this.spare.pop()
            || this.scene.add.image(0, 0, makeCanvas(this.scene, 'tt-drop', 32, drawDrop));
        return image.setVisible(true).setDepth(BUBBLE_DEPTH + 2);
    }

    /** The image is the pop's now: a quick ring of droplets (or, with reduced motion, a fade). */
    pop(image, x, y, r, reduced) {
        const pop = { age: 0, image, x, y, r, scale: image.scaleX, reduced, drops: [] };
        if (!reduced) {
            const turn = Math.random() * TAU;
            for (let i = 0; i < DROPS; i++) {
                const a = turn + (i / DROPS) * TAU + (Math.random() - 0.5) * 0.3;
                const go = this.drop();
                const size = Math.max(7, Math.min(22, r * 0.14)) * (0.6 + 0.6 * Math.random());
                pop.drops.push({ go, dx: Math.cos(a), dy: Math.sin(a), size, speed: 0.55 + 0.3 * Math.random() });
            }
        }
        this.pops.push(pop);
        this.step(pop);
    }

    step(pop) {
        const { age, image, r } = pop;
        if (pop.reduced) image.setAlpha(Math.max(0, 1 - age / FADE_S));
        else {
            const f = Math.min(1, age / FLASH_S);
            image.setScale(pop.scale * (1 + 0.16 * f)).setAlpha(1 - f);
        }
        const u = Math.min(1, age / POP_S);
        const out = r * (1 + Math.max(0.35, 26 / r) * (1 - Math.pow(1 - u, 3)));
        for (const d of pop.drops) {
            d.go.setPosition(pop.x + d.dx * out * (0.75 + 0.45 * d.speed), pop.y + d.dy * out * (0.75 + 0.45 * d.speed) + 60 * age * age)
                .setScale((d.size * (1 - u * u)) / 28)
                .setAlpha(1 - u * u);
        }
    }

    update(dt) {
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const pop = this.pops[i];
            pop.age += dt;
            if (pop.age >= (pop.reduced ? FADE_S : POP_S)) this.finish(i);
            else this.step(pop);
        }
    }

    finish(i) {
        const [pop] = this.pops.splice(i, 1);
        pop.image.destroy();
        for (const d of pop.drops) { d.go.setVisible(false); this.spare.push(d.go); }
    }

    clear() {
        for (let i = this.pops.length - 1; i >= 0; i--) this.finish(i);
        for (const go of this.spare) go.destroy();
        this.spare.length = 0;
    }
}
