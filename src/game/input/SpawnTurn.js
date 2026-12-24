/**
 * SpawnTurn - one new thing at a time. A tap, key or pad press takes the turn; nothing else can
 * be spawned until that thing has finished saying its own name (a tap on empty space makes it jump
 * there instead). Dragging, popping, tapping and whatever the playthings make are not affected.
 *
 * The turn follows the announcement itself (the request in the speech queue), not the object, so
 * hearing the thing's name again later does not take the turn back. The speech watchdog ends every
 * request, so the turn always comes back too.
 */
export const SILENT_MS = 1000; // muted: nothing to wait for, but still one at a time
export const STUCK_MS = 5000;  // a spawn that never finished being made

export class SpawnTurn {
    constructor(scene, clock = Date.now) {
        this.scene = scene;
        this.clock = clock;
        this.reset();
    }

    reset() {
        this.token = null;
        this.obj = null; // the thing whose turn it is or was
        this.request = null;
        this.until = 0;
    }

    /** Is something being made, or still saying its name? */
    get busy() {
        if (this.request) {
            const queue = this.scene.speechManager && this.scene.speechManager.queue;
            if (queue && (queue.current === this.request || queue.waiting.includes(this.request))) return true;
            this.request = null;
        }
        return this.clock() < this.until;
    }

    /**
     * Make one thing, or null when it is not this press's turn.
     * @param {Function} make async; makes and announces the thing, resolves to it (or null)
     */
    async run(make) {
        if (this.busy) return null;
        const token = this.token = {};
        this.until = this.clock() + STUCK_MS;
        this.obj = null;
        let obj = null;
        try {
            obj = await make();
        } finally {
            if (this.token === token) this.follow(obj); // not after a reset
        }
        return obj;
    }

    follow(obj) {
        this.until = 0;
        this.obj = obj;
        if (!obj) return;
        const queue = this.scene.speechManager && this.scene.speechManager.queue;
        const mine = queue && [queue.current, ...queue.waiting].find(r => r && r.obj === obj);
        if (mine) this.request = mine;
        else this.until = this.clock() + SILENT_MS;
    }
}
