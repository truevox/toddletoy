/**
 * The round pizza, drawn once per size at device pixels: crust, sauce, cheese and a few
 * browned bubbles. pizzaParts() is the disc and its toppings as attachable pieces.
 */
import { sizes, dpr } from '../systems/DisplayScale.js';
import { PIZZA_SIZE, TOPPING_SCALE } from './pizzaRules.js';

const TAU = Math.PI * 2;
// bubbles and browned spots: [angle, distance, radius] as shares of the radius (same pizza every time)
const BUBBLES = [[0.3, 0.55, 0.09], [1.4, 0.3, 0.06], [2.2, 0.6, 0.11], [3.1, 0.2, 0.05], [3.9, 0.52, 0.07],
    [4.8, 0.62, 0.08], [5.5, 0.35, 0.1], [0.9, 0.68, 0.05]];

function blob(ctx, c, r, wobble, waves, phase) {
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
        const a = i / 90 * TAU;
        const d = r * (1 + wobble * Math.sin(a * waves + phase) + wobble * 0.6 * Math.sin(a * (waves + 4) - phase));
        ctx.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d);
    }
    ctx.closePath();
}

function disc(ctx, x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
}

export function drawPizza(ctx, px) {
    const c = px / 2, r = px / 2 - 1;
    const crust = ctx.createRadialGradient(c, c, r * 0.78, c, c, r);
    crust.addColorStop(0, '#f4c06a');
    crust.addColorStop(0.6, '#dd9a45');
    crust.addColorStop(1, '#a9662a');
    disc(ctx, c, c, r, crust);
    ctx.fillStyle = '#c9402b';
    blob(ctx, c, r * 0.83, 0.012, 9, 1);
    ctx.fill();
    const cheese = ctx.createRadialGradient(c * 0.8, c * 0.8, r * 0.1, c, c, r * 0.8);
    cheese.addColorStop(0, '#ffe58c');
    cheese.addColorStop(1, '#f6c144');
    ctx.fillStyle = cheese;
    blob(ctx, c, r * 0.76, 0.025, 7, 2.4);
    ctx.fill();
    for (const [a, d, size] of BUBBLES) {
        const x = c + Math.cos(a) * d * r, y = c + Math.sin(a) * d * r;
        disc(ctx, x, y, size * r, 'rgba(214, 128, 34, 0.45)');
        disc(ctx, x - size * r * 0.2, y - size * r * 0.25, size * r * 0.6, 'rgba(255, 236, 160, 0.8)');
    }
}

const discPx = (scene) => Math.ceil(sizes(scene).glyph * PIZZA_SIZE * dpr(scene));

/** Discs of sizes the screen no longer is, once no picture (but the one going) shows them. */
function dropOldDiscs(scene, going) {
    const keep = `tt-pizza-${discPx(scene)}`;
    const stale = scene.textures.getTextureKeys().filter(k => k.startsWith('tt-pizza-') && k !== keep);
    if (!stale.length) return;
    const shown = new Set(scene.children.list.filter(c => c !== going).map(c => c.texture && c.texture.key));
    for (const key of stale) if (!shown.has(key)) scene.textures.remove(key);
}

function discImage(scene) {
    const px = discPx(scene);
    const key = `tt-pizza-${px}`;
    if (!scene.textures.exists(key)) {
        const texture = scene.textures.createCanvas(key, px, px);
        drawPizza(texture.getContext(), px);
        texture.refresh();
    }
    dropOldDiscs(scene);
    const go = scene.add.image(0, 0, key);
    if (go.once) go.once('destroy', () => dropOldDiscs(scene, go)); // a rebuilt pizza's old one fades out first
    return { go, px };
}

/** Disc first, then one piece per topping; offsets and sizes are in glyph heights. */
export function pizzaParts(play, toppings) {
    const { go, px } = discImage(play.scene);
    const parts = [{ go, options: { dx: 0, dy: 0, scale: PIZZA_SIZE, unit: px, aspect: 1 } }];
    for (const t of toppings) {
        const piece = play.glyph(t.item, t.type);
        const wide = piece.width > 0 && piece.height > 0 ? piece.width / piece.height : 1;
        const scale = Math.min(TOPPING_SCALE, TOPPING_SCALE * 1.3 / wide);
        parts.push({ go: piece, options: { dx: t.dx, dy: t.dy, angle: t.angle, scale } });
    }
    return parts;
}
