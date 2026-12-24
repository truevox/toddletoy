/**
 * makeGlyph - a bare display object (no captions, not a toy object) for an item, at
 * full glyph size: use it as an attachment (playthings.attachments.add) or move it yourself.
 * Whoever makes it must attach it or destroy it.
 */
import { sizes, calibrateTextHeight } from '../systems/DisplayScale.js';
import { outlineColorFor, outlineThicknessFor } from '../utils/colorOutline.js';
import { detectKind } from '../speech/labelGrammar.js';

export function makeGlyph(scene, itemData, type) {
    if (!itemData) return null;
    const kind = type || itemData.type || detectKind(itemData);
    if (kind === 'shape') {
        const shape = scene.createShapeObject(itemData, 0, 0, '');
        if (shape.disableInteractive) shape.disableInteractive();
        shape.__unit = shape.shapeSize;
        return shape;
    }
    const size = sizes(scene);
    let style = { ...(kind === 'emoji' ? scene.emojiStyle : scene.textStyle), fontSize: `${size.glyphFont}px` };
    if (kind === 'letter') style.fontStyle = 'bold';
    const hex = itemData.color && itemData.color.hex;
    if (kind !== 'emoji' && hex) {
        style = { ...style, fill: hex, stroke: outlineColorFor(hex), strokeThickness: outlineThicknessFor(style.fontSize) };
    }
    const text = kind === 'emoji' ? itemData.emoji : String(itemData.value);
    const go = scene.add.text(0, 0, text, style).setOrigin(0.5, 0.5);
    calibrateTextHeight(go, size.glyph);
    return go;
}
