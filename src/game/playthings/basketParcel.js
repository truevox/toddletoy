/**
 * A thing put away inside another (basket, pizza, mouth): plain data that survives a
 * save and can become a real object again. Pure.
 */
const TYPES = ['emoji', 'letter', 'number', 'shape'];

export function pack(play, obj) {
    const parcel = { type: obj.type, item: JSON.parse(JSON.stringify(obj.itemData)) };
    const data = play.serialize(obj);
    if (data) parcel.play = data;
    return parcel;
}

/** Saved parcels may be corrupt: only well formed ones come back. */
export function isParcel(p) {
    return !!p && TYPES.includes(p.type) && !!p.item && typeof p.item === 'object' &&
        (p.type === 'emoji' ? typeof p.item.emoji === 'string' : p.item.value !== undefined);
}
