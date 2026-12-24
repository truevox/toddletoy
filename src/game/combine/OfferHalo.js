/**
 * OfferHalo - the soft pulsing glow behind a thing that would combine with what is
 * being dragged. One per offer; destroyed on every way out of the offer.
 */
import { glyphWidth, glyphHeight } from './GlyphBox.js';

const KEY = 'tt-halo';
const TEX = 128;
const SPREAD = 2;        // halo size relative to the glyph
const DEPTH = -1;        // behind every object, above the backdrop

function ensureTexture(scene) {
    if (scene.textures.exists(KEY)) return;
    const g = scene.add.graphics();
    for (let i = 0; i < 16; i++) {
        g.fillStyle(0xffffff, 0.085);
        g.fillCircle(TEX / 2, TEX / 2, (TEX / 2) * (1 - i / 22));
    }
    g.generateTexture(KEY, TEX, TEX);
    g.destroy();
}

export class OfferHalo {
    constructor(scene, target, reduced) {
        this.target = target;
        this.reduced = reduced;
        this.t = 0;
        this.image = null;
        if (!scene.textures || !scene.add || !scene.add.image) return; // unit-test scenes
        ensureTexture(scene);
        this.image = scene.add.image(target.x, target.y, KEY).setTint(0xffe27a).setDepth(DEPTH);
        this.update(0);
    }

    update(delta) {
        const img = this.image;
        if (!img) return;
        this.t += delta || 0;
        const pulse = this.reduced ? 0 : Math.sin(this.t / 140);
        const scale = SPREAD * (1 + 0.07 * pulse);
        img.setPosition(this.target.x, this.target.y);
        img.setDisplaySize(glyphWidth(this.target) * scale, glyphHeight(this.target) * scale);
        img.setAlpha(0.8 + 0.2 * pulse);
    }

    destroy() {
        if (this.image) this.image.destroy();
        this.image = null;
    }
}
