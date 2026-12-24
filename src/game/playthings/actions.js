/** What a plaything may do to the scene's objects (exposed as methods on Playthings). */

/**
 * Put a real toy object of exactly this item on the screen (popping in, inside bounds).
 * @param {{vx?:number, vy?:number, data?:Object, made?:boolean}} [options]
 *   vx/vy (px/s): it glides off like a thrown thing; data: saved plaything data to restore
 * @returns {Object|null}
 */
export function spawn(play, type, item, x, y, { vx = 0, vy = 0, data, made } = {}) {
    const scene = play.scene;
    const obj = scene.objectLifecycle.spawnReady(type, { ...item }, x, y);
    if (!obj) return null;
    if (made) obj.made = true;
    if (data) play.restore(obj, data);
    if ((vx || vy) && scene.softPhysics) scene.softPhysics.fling(obj, vx, vy);
    play.save();
    return obj;
}

/** Take an object away by sliding it, shrinking, into (x, y). No pop sound. */
export function absorb(play, obj, x, y, { sound = false } = {}) {
    const scene = play.scene;
    if (!obj || scene.objects.indexOf(obj) === -1) return false;
    obj.combineInto = { x, y };
    const am = scene.audioManager;
    if (am) am.endDrag(obj);
    if (am && !sound) am.silenceDuring(() => scene.removeObject(obj));
    else scene.removeObject(obj);
    return true;
}

/** Move an object (captions, rows and attachments with it), off screen if you like. */
export function moveTo(play, obj, x, y) {
    const mm = play.scene.movementManager;
    if (!mm || !obj) return;
    if (mm.clearMovement) mm.clearMovement(obj.id);
    mm.setObjectPosition(obj, x, y);
}
