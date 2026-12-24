/**
 * GlyphBox - size of the main glyph alone (no captions, no number rows; obj.reach widens
 * it for a plaything drawn bigger than its glyph), and how
 * "on top of each other" two glyphs are. Bodies used by separation are taller than
 * glyphs, so "dropped on" is always judged here.
 */
export const COMBINE_REACH = 0.7;   // centre distance, in mean glyph sizes, that still counts as "on it"

export function glyphWidth(obj) {
    const w = obj.mainShape ? obj.shapeSize : obj.width;
    return (w || 0) * (obj.baseScale || 1) * (obj.gridFitScale || 1) * (obj.reach || 1);
}

export function glyphHeight(obj) {
    const h = obj.mainShape ? obj.shapeSize : obj.height;
    return (h || 0) * (obj.baseScale || 1) * (obj.gridFitScale || 1) * (obj.reach || 1);
}

/** 0 = same centre, 1 = one mean glyph apart (elliptical, so wide chunks are fair). */
export function glyphDistance(a, b) {
    const w = (glyphWidth(a) + glyphWidth(b)) / 2 || 1;
    const h = (glyphHeight(a) + glyphHeight(b)) / 2 || 1;
    return Math.hypot((a.x - b.x) / w, (a.y - b.y) / h);
}
