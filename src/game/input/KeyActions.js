/**
 * KeyActions - the scene's response to a baby-keyboard key press.
 *
 * Spawns at the key's place on screen or in the matching grid cell, one thing at a time: a key
 * pressed while the last new thing is still saying its name makes that thing jump to the key's
 * place instead (SpawnTurn; not in grid mode, where things stay in their cells). A letter or digit key asks for that letter/number; when the parent switched that content off
 * the scene falls back to a random enabled thing.
 */
export class KeyActions {
    constructor(scene) {
        this.scene = scene;
    }

    async play(data) {
        const scene = this.scene;
        if (!data || !data.position) return null;
        if (scene.spawnTurn.busy) {
            const { x, y } = data.position;
            if (!scene.gridMode?.enabled) scene.sceneInputHandler?.jumpHere(null, x, y);
            return null;
        }
        try {
            return await scene.spawnTurn.run(() => this.spawn(data));
        } catch (err) {
            console.warn('Key press could not be played:', err);
            return null;
        } finally {
            // a key spawn has nothing to "release": do not leave the drag lock on
            const h = scene.sceneInputHandler;
            if (h && h.releaseSpawnLock) h.releaseSpawnLock(); else scene.awaitingSpawnInputRelease = false;
        }
    }

    async spawn(data) {
        const scene = this.scene;
        let type = 'random';
        let item = null;
        if (data.kind === 'letter' || data.kind === 'digit') {
            const content = await scene.resolveKeyContent(data.kind, data.value);
            if (content) { type = content.type; item = content.item; }
        }
        const { x, y } = data.position;
        const gm = scene.gridMode;
        if (gm && gm.enabled && gm.gridManager) {
            const gridManager = gm.gridManager;
            // a key's place may fall in the gap around the grid: use the nearest cell
            const cx = Number.isFinite(gridManager.actualGridWidth) ? Math.min(Math.max(x, gridManager.offsetX + 1), gridManager.offsetX + gridManager.actualGridWidth - 1) : x;
            const cy = Number.isFinite(gridManager.actualGridHeight) ? Math.min(Math.max(y, gridManager.offsetY + 1), gridManager.offsetY + gridManager.actualGridHeight - 1) : y;
            const cell = gridManager.getGridCell(cx, cy);
            if (!cell) return null;
            const obj = await scene.spawnObjectInGridCell(cell.row, cell.col, type, item);
            if (obj) scene.announceObject(obj, obj.x, obj.y);
            return obj;
        }
        return await scene.spawnAndAnnounce(x, y, type, item);
    }
}
