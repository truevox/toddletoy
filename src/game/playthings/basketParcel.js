/**
 * A thing put away inside another (basket, pizza, mouth): plain data that survives a
 * save and can become a real object again. Pure.
 */
const TYPES = ['emoji', 'letter', 'number', 'shape'];
const MOVING = ['parade', 'rocket']; // where it was going, not what it is: put away, it comes out at rest

export function pack(play, obj) {
    const parcel = { type: obj.type, item: JSON.parse(JSON.stringify(obj.itemData)) };
    const data = play.serialize(obj);
    const kept = data && Object.entries(data).filter(([id]) => !MOVING.includes(id));
    if (kept && kept.length) parcel.play = Object.fromEntries(kept);
    return parcel;
}

/** Saved parcels may be corrupt: only well formed ones come back. */
export function isParcel(p) {
    return !!p && TYPES.includes(p.type) && !!p.item && typeof p.item === 'object' &&
        (p.type === 'emoji' ? typeof p.item.emoji === 'string' : p.item.value !== undefined);
}
