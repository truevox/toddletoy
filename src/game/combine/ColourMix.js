/** Colour mixing: two shapes of different colours make the target's shape in the mixed colour. */
import { colourItem, copy } from './items.js';

export const MIXES = [
    ['Red', 'Blue', 'Purple'],
    ['Red', 'Yellow', 'Orange'],
    ['Blue', 'Yellow', 'Green'],
    ['Red', 'White', 'Pink'],
    ['Black', 'White', 'Gray'],
    ['Red', 'Green', 'Brown'],
    ['Blue', 'Orange', 'Brown'],
    ['Yellow', 'Purple', 'Brown']
];

/** The English value of the colour two colours make, or null. Order does not matter. */
export function mixColours(a, b) {
    const found = MIXES.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
    return found ? found[2] : null;
}

export function joinShapes(dragged, target, ctx) {
    const mixed = mixColours(dragged.color?.value, target.color?.value);
    const colour = mixed && (ctx.things?.colors || []).find(c => c.value === mixed);
    if (!colour) return null;
    return {
        kind: 'colour',
        type: 'shape',
        item: { ...copy(target), color: copy(colour) },
        keepTarget: false,
        say: [colourItem(dragged.color), colourItem(target.color)],
        discovery: { page: 'colours', key: mixed }
    };
}
