/**
 * Test-only reference plaything: uses every hook of the contract in
 * src/game/playthings/Playthings.js. Self-contained (no imports, no closures), so a
 * browser spec can inject it with page.evaluate(installReferencePlaything).
 *
 * A Box takes Apples (up to window.__ref.limit), showing each on itself; tapping it
 * counts them aloud. Everything it is told is recorded in window.__ref.
 */
export function installReferencePlaything() {
    const scene = window.appRoutes.getGameScene();
    const log = window.__ref = { calls: [], limit: 3, counts: new Map(), spoken: [], done: [], owned: new Set(), kept: new Set() };
    const name = (o) => o && o.itemData && o.itemData.en;
    const note = (hook, ...rest) => log.calls.push([hook, ...rest]);
    scene.playthings.add((play) => {
        const state = new Map(); // object -> number of apples in it
        const show = (obj, n) => {
            play.attachments.clear(obj);
            for (let i = 0; i < n; i++) {
                const apple = scene.emojiData.find((e) => e.en === 'Apple');
                play.attachments.add(obj, play.glyph({ ...apple, type: 'emoji' }), { dx: (i - 1) * 0.35, dy: -0.55, scale: 0.35 });
            }
            state.set(obj, n);
            log.counts.set(obj.id, n);
        };
        return {
            id: 'ref',
            fits: (dragged, target) => name(dragged) === 'Apple' && name(target) === 'Box' && (state.get(target) || 0) < log.limit,
            drop(dragged, target) {
                note('drop', name(dragged), name(target));
                show(target, (state.get(target) || 0) + 1);
                play.absorb(dragged, target.x, target.y);
                play.cue('plop', target);
                return true;
            },
            dropFree(obj, x, y) {
                note('dropFree', name(obj), Math.round(x), Math.round(y));
                return false;
            },
            fling(obj, vx, vy) {
                note('fling', name(obj), Math.round(vx), Math.round(vy));
                return name(obj) === 'Car'; // (the rocket has a module of its own)
            },
            tap(obj) {
                note('tap', name(obj));
                const n = state.get(obj);
                if (!n) return false;
                const steps = ['one apple', 'two apples', 'three apples'].slice(0, n);
                play.say(obj, steps, {
                    queue: false,
                    onStep: (i) => { log.spoken.push(steps[i]); play.attachments.hop(play.attachments.list(obj)[i]); },
                    onDone: (completed) => log.done.push(completed),
                });
                return true;
            },
            dragStart: (obj) => note('dragStart', name(obj)),
            spawned: (obj, id) => note('spawned', obj.id, id),
            pointerDown(x, y, id) {
                note('pointerDown', Math.round(x), Math.round(y), id);
                return y < 90 && x < 200; // a strip in the top left belongs to the plaything
            },
            pointerMove: (x, y, id) => note('pointerMove', Math.round(x), Math.round(y), id),
            pointerUp: (id, info) => note('pointerUp', id, !!info.cancelled),
            update() { log.ticks = (log.ticks || 0) + 1; },
            resize: (previous, current) => note('resize', previous.width, current.width),
            removed: (obj) => { note('removed', name(obj), !!obj.rebuilding); state.delete(obj); },
            reset() { note('reset'); state.clear(); },
            owns: (obj) => log.owned.has(obj.id),
            targetable: () => false,
            keeps: (obj) => log.kept.has(obj.id),
            save: (obj) => (state.has(obj) ? { apples: state.get(obj) } : undefined),
            restore(obj, data) {
                const n = data && Number(data.apples);
                note('restore', name(obj), n);
                if (n > 0 && n <= 3) show(obj, n);
            },
            restored: () => note('restored'),
        };
    });
}
