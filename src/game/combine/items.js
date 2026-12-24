/** Small helpers shared by the combining rules. Pure: no Phaser, no DOM. */

/** A deep, detached copy of plain item data (inputs are never mutated). */
export function copy(data) {
    return data === undefined ? undefined : JSON.parse(JSON.stringify(data));
}

/** A copy of an item without its spawn colour, so speech says just the thing. */
export function plain(data) {
    const item = copy(data);
    delete item.color;
    return item;
}

/** A colour as a speakable item of its own ("Red"). */
export function colourItem(colour) {
    return { ...copy(colour), type: 'colour' };
}

export function emojiItem(entry) {
    return { ...copy(entry), type: 'emoji' };
}

export function letterItem(value, letterCase = 'upper') {
    const cased = letterCase === 'lower' ? value.toLowerCase() : value.toUpperCase();
    return { value: cased, type: 'letter', case: letterCase };
}

export function baseCode(code) {
    return String(code || '').toLowerCase().split(/[-_]/)[0];
}
