/** Scene-level helpers: dragging, attachment geometry, pixel presence. */
import { expect } from '@playwright/test';
import { canvasPoint, waitForSpawnReady, lastObject } from './app.js';

/** Wait until the scene accepts drags (post-spawn lock released). */
export async function waitForMoveReady(page) {
    await page.waitForFunction(() => window.appRoutes.getGameScene().canMoveAfterSpawn(), null, { timeout: 10000 });
}

/** Real pointer drag between two scene coordinates. */
export async function dragScene(page, from, to) {
    await waitForMoveReady(page);
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.move(o.x + from.x, o.y + from.y);
    await page.mouse.down();
    await page.mouse.move(o.x + to.x, o.y + to.y, { steps: 6 });
    // hold still before letting go: a release at speed is a throw, and this is a plain drag-and-drop
    await page.waitForTimeout(220);
    await page.mouse.up();
}

/**
 * Lift the screen-capacity limit for a test that is about something else and
 * simply needs many objects (by default a spawn beyond what fits pops the
 * oldest). Call after any seedConfig: it merges into whatever is stored.
 */
export async function allowManyObjects(context) {
    await context.addInitScript((key) => {
        try {
            let cfg = {};
            try { cfg = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { cfg = {}; }
            cfg.advanced = { ...(cfg.advanced || {}), maxObjects: 500 };
            localStorage.setItem(key, JSON.stringify(cfg));
        } catch (e) { /* storage unavailable */ }
    }, 'toddleToyConfig');
}

/**
 * Does the page region (CSS px rect) show anything other than the backdrop colour?
 * Decodes a real screenshot inside the page, so it works for WebGL canvases
 * and needs no stored baseline.
 */
export async function regionHasContent(page, clip, minPixels = 30) {
    const b64 = (await page.screenshot({ clip })).toString('base64');
    return page.evaluate(async ([b64, minPixels]) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        // The backdrop is a smooth gradient, not flat black: compare against the
        // region's median colour per channel (objects never fill most of a probe).
        const med = (ch) => {
            const v = [];
            for (let i = ch; i < d.length; i += 4) v.push(d[i]);
            return v.sort((a, b) => a - b)[v.length >> 1];
        };
        const ref = [med(0), med(1), med(2)];
        let diff = 0;
        for (let i = 0; i < d.length; i += 4) {
            if (Math.abs(d[i] - ref[0]) + Math.abs(d[i + 1] - ref[1]) + Math.abs(d[i + 2] - ref[2]) > 40) diff++;
        }
        return diff >= minPixels;
    }, [b64, minPixels]);
}

/** Offsets of attached labels / number components relative to the main object. */
export async function attachmentOffsets(page, index = -1) {
    return page.evaluate((index) => {
        const s = window.appRoutes.getGameScene();
        const o = s.objects.at(index);
        const words = [];
        (o.allLanguageWords || []).forEach((g) => g.words.forEach((w) =>
            words.push({ dx: w.x + w.width / 2 - o.x, dy: w.y - o.y })));
        const comps = (o.componentLayout?.numberModes || []).map((c) =>
            ({ type: c.type, dx: c.object.x - o.x, dy: c.object.y - o.y }));
        return { x: o.x, y: o.y, text: o.text, words, comps };
    }, index);
}

/** Make the next number spawn carry a specific value. */
export async function forceNumberValue(page, value) {
    await page.evaluate((value) => {
        const s = window.appRoutes.getGameScene();
        if (!s.__origGetRandomNumber) s.__origGetRandomNumber = s.getRandomNumber.bind(s);
        s.getRandomNumber = async (t) => ({ ...(await s.__origGetRandomNumber(t)), value });
    }, value);
}

/**
 * Tap on empty canvas space that no existing object covers (objects are large
 * on phones, so fixed fractions can land on a previous object and start a
 * drag instead of spawning). Returns the new object's summary. Watches for a new id,
 * not a higher count: on a full screen the oldest goes as the new one arrives.
 */
export async function tapFreeSpot(page) {
    await waitForSpawnReady(page);
    const spot = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        const { width: W, height: H } = s.debugSnapshot(), m = 60;
        let best = null;
        for (let gy = 0; gy < 14; gy++) {
            for (let gx = 0; gx < 8; gx++) {
                const x = m + (gx + 0.5) * ((W - 2 * m) / 8), y = m + (gy + 0.5) * ((H - 2 * m) / 14);
                if (s.getObjectUnderPointer(x, y)) continue;
                const d = Math.min(1e9, ...s.objects.map((o) => Math.hypot(o.x - x, o.y - y)));
                if (!best || d > best.d) best = { x, y, d };
            }
        }
        return best;
    });
    if (!spot) throw new Error('no free spot left on the canvas');
    const before = await page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => o.id));
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.click(o.x + spot.x, o.y + spot.y);
    try {
        await page.waitForFunction((before) => window.appRoutes.getGameScene().objects.some((o) => !before.includes(o.id)), before, { timeout: 6000 });
    } catch (e) {
        const st = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            return { n: s.objects.length, speaking: s.speechManager.getIsSpeaking(), dragging: s.isDragging,
                paused: s.scene.isPaused(), size: s.debugSnapshot().width + 'x' + s.debugSnapshot().height };
        });
        throw new Error(`free-spot tap at ${JSON.stringify(spot)} did not spawn (had ${before.length}): ${JSON.stringify(st)}`);
    }
    return lastObject(page);
}

/**
 * After a drag the object sits at the target, unless its whole composite (glyph,
 * captions, number rows) is bigger than the room left on that axis, in which case it is
 * clamped with its bounds against the screen margin. Objects are screen-relative and big,
 * so a number with every mode on is clamped on any screen, not only on phones.
 */
export async function expectDraggedTo(page, after, to) {
    const { width, height, bounds } = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        const snap = s.debugSnapshot();
        return { width: snap.width, height: snap.height, bounds: snap.objects.at(-1).bounds };
    });
    const m = 9;
    const clampedX = bounds.x <= m || bounds.x + bounds.w >= width - m;
    const clampedY = bounds.y <= m || bounds.y + bounds.h >= height - m;
    // a composite touching the top-right exit-button keep-out square is pushed out of it
    const keepOut = bounds.y < 61 && bounds.x + bounds.w >= width - 61;
    if (!clampedX && !keepOut) expect(Math.abs(after.x - to.x), `x: ${JSON.stringify({ after, to, bounds, width, height })}`).toBeLessThan(1.5);
    if (!clampedY && !keepOut) expect(Math.abs(after.y - to.y), `y: ${JSON.stringify({ after, to, bounds, width, height })}`).toBeLessThan(1.5);
}

/**
 * A throw at a known speed, however loaded the machine is: the whole press, move and release is
 * sent to the scene in one task, `stepMs` apart, so no slow frame or slow driver can stretch it.
 */
export async function flick(page, from, to, { steps = 3, stepMs = 15 } = {}) {
    await waitForMoveReady(page);
    await page.evaluate(([from, to, steps, stepMs]) => {
        const s = window.appRoutes.getGameScene();
        const wait = () => { const t = performance.now(); while (performance.now() - t < stepMs); };
        s.events.emit('input:pointerDown', { x: from.x, y: from.y, id: 0 });
        for (let i = 1; i <= steps; i++) {
            wait();
            s.events.emit('input:pointerMove', { x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps, id: 0 });
        }
        s.events.emit('input:pointerUp', { x: to.x, y: to.y, id: 0 });
    }, [from, to, steps, stepMs]);
}

/** Hold a genuinely empty canvas point until the spawned thing is inside a growing bubble. */
export async function holdFreeSpot(page) {
    await waitForSpawnReady(page);
    const spot = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        const { width: W, height: H } = s.debugSnapshot(), margin = 60;
        let best = null;
        for (let gy = 0; gy < 14; gy++) for (let gx = 0; gx < 8; gx++) {
            const x = margin + (gx + 0.5) * ((W - 2 * margin) / 8);
            const y = margin + (gy + 0.5) * ((H - 2 * margin) / 14);
            // Keep clear of the persistent top-right hold-to-exit control.
            if (x > W - 90 && y < 90) continue;
            if (s.getObjectUnderPointer(x, y)) continue;
            const distance = Math.min(1e9, ...s.objects.map(o => Math.hypot(o.x - x, o.y - y)));
            if (!best || distance > best.distance) best = { x, y, fx: x / W, fy: y / H, distance };
        }
        return best;
    });
    if (!spot) throw new Error('no free spot available for a bubble hold');
    const before = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        s.__holdFreeSpotOriginalSelectSpawnType = s.selectSpawnType;
        s.selectSpawnType = () => 'shapes';
        if (s.combine) {
            s.__holdFreeSpotOriginalLuckySpawnType = s.combine.luckySpawnType;
            s.combine.luckySpawnType = () => null;
        }
        return s.objects.map(o => o.id);
    });
    const point = await canvasPoint(page, spot.fx, spot.fy);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    try {
        await page.waitForFunction(ids => window.appRoutes.getGameScene().objects.some(o => !ids.includes(o.id)), before, { timeout: 6000 });
        const id = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            const spawned = s.objects.at(-1);
            s.selectSpawnType = s.__holdFreeSpotOriginalSelectSpawnType;
            delete s.__holdFreeSpotOriginalSelectSpawnType;
            if (s.combine && s.__holdFreeSpotOriginalLuckySpawnType) {
                s.combine.luckySpawnType = s.__holdFreeSpotOriginalLuckySpawnType;
                delete s.__holdFreeSpotOriginalLuckySpawnType;
            }
            return spawned.id;
        });
        try {
            await expect.poll(() => page.evaluate(id => window.appRoutes.getGameScene().playthings.modules
                .find(m => m.id === 'bubbles').list.some(b => b.thing?.id === id && b.growing), id),
            { timeout: 5000 }).toBe(true);
        } catch (error) {
            const debug = await page.evaluate(id => {
                const s = window.appRoutes.getGameScene(), m = s.playthings.modules.find(x => x.id === 'bubbles');
                return { pointerIds: s.pointerRegistry.ids(), pointer0: s.pointerRegistry.get(0),
                    object: s.objects.find(o => o.id === id), enabled: s.playthings.enabled(),
                    owned: s.playthings.owns(s.objects.find(o => o.id === id)),
                    bubbles: m.list.map(b => ({ thing: b.thing?.id, growing: b.growing })) };
            }, id);
            throw new Error('bubble did not start: ' + JSON.stringify(debug));
        }
        await page.waitForTimeout(250);
        return id;
    } finally {
        await page.mouse.up();
        await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            if (s.__holdFreeSpotOriginalSelectSpawnType) {
                s.selectSpawnType = s.__holdFreeSpotOriginalSelectSpawnType;
                delete s.__holdFreeSpotOriginalSelectSpawnType;
            }
            if (s.combine && s.__holdFreeSpotOriginalLuckySpawnType) {
                s.combine.luckySpawnType = s.__holdFreeSpotOriginalLuckySpawnType;
                delete s.__holdFreeSpotOriginalLuckySpawnType;
            }
        });
    }
}
