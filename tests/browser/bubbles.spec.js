import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, waitForScene, canvasPoint } from './helpers/app.js';
import { place, items, dragTo, at, settle } from './helpers/combining.js';

/** Bubbles, with real holds, taps and swipes (mouse and touch). */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 40 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));

const info = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene();
    const m = s.playthings.modules.find((x) => x.id === 'bubbles');
    const snap = s.debugSnapshot();
    return {
        width: snap.width, height: snap.height,
        bubbles: m.list.map((b) => ({ x: b.x, y: b.y, r: b.r, thing: b.thing && b.thing.id, growing: b.growing })),
        objects: s.objects.map((o) => ({
            id: o.id, x: o.x, y: o.y, owned: s.playthings.owns(o),
            owners: s.playthings.modules.filter((m) => typeof m.owns === 'function' && m.owns(o)).map((m) => m.id),
            name: o.itemData.en,
            captions: (o.allLanguageWords || []).flatMap((g) => g.words).map((w) => w.alpha),
        })),
        bounds: Object.fromEntries(snap.objects.map((o) => [o.id, o.bounds])),
    };
});

const origins = new WeakMap();
const mouseAt = async (page, x, y) => {
    let o = origins.get(page);
    if (!o) origins.set(page, o = await canvasPoint(page, 0, 0)); // the canvas does not move
    await page.mouse.move(o.x + x, o.y + y, { steps: 1 });
};

/** Press on empty space at (fx, fy) and hold until the bubble exists; `more` ms longer. */
async function blow(page, fx = 0.5, fy = 0.6, more = 900) {
    const { width, height } = await info(page);
    const x = width * fx, y = height * fy;
    await mouseAt(page, x, y);
    await page.mouse.down();
    await page.waitForFunction(() => window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles').list.some((b) => b.growing), null, { timeout: 6000 });
    await page.waitForTimeout(more);
    return { x, y };
}

/** The lowest spot (as screen fractions) with no bubble and nothing else under it. */
const clearSpot = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene(), { list } = s.playthings.modules.find((m) => m.id === 'bubbles');
    const { width, height } = s.debugSnapshot();
    for (let fy = 0.85; fy > 0.15; fy -= 0.05) {
        for (let fx = 0.15; fx < 0.9; fx += 0.1) {
            const x = fx * width, y = fy * height;
            if (!s.getObjectUnderPointer(x, y) && list.every((b) => Math.hypot(x - b.x, y - b.y) > b.r + 30)) return [fx, fy];
        }
    }
    return [0.5, 0.9];
});

const big = (state) => state.bubbles.find((b) => b.thing);

/** Stop the bubbles rising, so a test can aim at them. */
const freeze = (page) => page.evaluate(() => {
    const m = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles');
    const positions = new WeakMap();
    const update = m.update;
    // Capture bubbles as they are created. Freezing only the initial list lets
    // an earlier bubble float away while the test is blowing the later ones.
    m.update = (t, d) => {
        for (const b of m.list) {
            if (!positions.has(b)) positions.set(b, { x: b.x, y: b.y });
            const p = positions.get(b);
            Object.assign(b, { x: p.x, y: p.y, vx: 0, vy: 0, age: 0 });
        }
        update.call(m, t, d);
    };
});

/** Blow once, then line up `n` of the little empties near the top, held still. */
async function emptiesInARow(page, n) {
    await blow(page, 0.5, 0.8, 2400);
    await page.mouse.up();
    await page.evaluate((n) => {
        const m = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles');
        const s = window.appRoutes.getGameScene().debugSnapshot();
        for (const b of m.list.filter((x) => x.thing)) b.y = -500; // floats away with its thing
        const empties = m.list.filter((b) => !b.thing);
        while (empties.length > n) { const b = empties.pop(); m.list.splice(m.list.indexOf(b), 1); b.image.destroy(); }
        empties.forEach((b, i) => Object.assign(b, { x: s.width * (0.14 + 0.24 * i), y: s.height * 0.25, r: 25, full: 25, vx: 0, vy: 0, fixed: true }));
        const update = m.update;
        m.update = (t, d) => { for (const b of empties) b.age = 0; update.call(m, t, d); };
    }, n);
}

test.describe('Bubbles', () => {
    test.use({ hasTouch: true });
    let errors;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        errors = collectErrors(page);
        await enterSandbox(page);
    });

    test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

    test('a quick tap makes a thing and no bubble', async ({ page }) => {
        const { width, height } = await info(page);
        await mouseAt(page, width / 2, height / 2);
        await page.mouse.down();
        await page.waitForTimeout(150);
        await page.mouse.up();
        await settle(page);
        const state = await info(page);
        expect(state.objects).toHaveLength(1);
        expect(state.bubbles).toEqual([]);
        expect(state.objects[0].captions.every((a) => a === 1)).toBe(true);
    });

    test('a press that wanders before the bubble begins blows nothing', async ({ page }) => {
        const { width, height } = await info(page);
        await mouseAt(page, width / 2, height / 2);
        await page.mouse.down();
        await page.waitForTimeout(100);
        await mouseAt(page, width / 2 + 60, height / 2);
        await page.waitForTimeout(900);
        expect((await info(page)).bubbles).toEqual([]);
        await page.mouse.up();
    });

    test('holding blows a bubble round the thing; it grows, fizzes, stays on screen and floats away with it', async ({ page }) => {
        await blow(page, 0.5, 0.92, 100);
        const early = big(await info(page));
        await page.waitForTimeout(1600);
        const state = await info(page);
        const b = big(state);
        expect(b.r).toBeGreaterThan(early.r * 1.3);
        expect(state.bubbles.length).toBeGreaterThan(1);
        expect(b.x - b.r).toBeGreaterThanOrEqual(0);
        expect(b.y + b.r).toBeLessThanOrEqual(state.height);
        expect(b.r * 2).toBeLessThan(Math.min(state.width, state.height) * 0.8);
        expect(state.objects).toHaveLength(1);
        expect(state.objects[0].owned).toBe(true);
        expect(state.objects[0].captions.every((a) => a === 0)).toBe(true);
        await page.mouse.up();
        await page.waitForTimeout(1200);
        const later = big(await info(page));
        expect(later.y).toBeLessThan(b.y - 15);
        await page.waitForFunction(() => {
            const s = window.appRoutes.getGameScene();
            return s.objects.length === 0 && s.playthings.modules.find((m) => m.id === 'bubbles').list.length === 0;
        }, null, { timeout: 29000 });
        expect(await page.evaluate(() => localStorage.getItem('toddleToyGameState'))).toBeNull();
    });

    test('a touch pops it: the thing drops out, says its name and is ordinary again', async ({ page }) => {
        await blow(page, 0.5, 0.55, 1500);
        await page.mouse.up();
        await freeze(page);
        const b = big(await info(page));
        await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            window.__said = [];
            const say = s.speechManager.speakText.bind(s.speechManager);
            s.speechManager.speakText = (o, t) => { window.__said.push(o.id); return say(o, t); };
        });
        await mouseAt(page, b.x, b.y - b.r * 0.6);
        await page.mouse.down();
        await page.mouse.up();
        await settle(page);
        const state = await info(page);
        expect(state.bubbles.some((x) => x.thing)).toBe(false);
        expect(state.objects).toHaveLength(1);
        expect(state.objects[0].id).toBe(b.thing);
        expect(state.objects[0].owned).toBe(false);
        expect(state.objects[0].captions.every((a) => a === 1)).toBe(true);
        expect(state.objects[0].y).toBeGreaterThan(b.y);
        const bounds = state.bounds[b.thing];
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y + bounds.h).toBeLessThanOrEqual(state.height + 1);
        expect(await page.evaluate(() => window.__said)).toContain(b.thing);
    });

    test('a finger that began on a bubble pops every one it swipes through, and makes nothing', async ({ page }) => {
        const { width, height } = await info(page);
        await emptiesInARow(page, 4);
        await mouseAt(page, width * 0.14, height * 0.25);
        await page.mouse.down();
        await mouseAt(page, width * 0.93, height * 0.25); // one fast jump over the rest
        await page.mouse.up();
        await settle(page, 300);
        const state = await info(page);
        expect(state.bubbles.filter((b) => !b.thing)).toEqual([]);
        expect(state.objects).toEqual([]);
    });

    test('a thing let go slowly over a big empty bubble goes in; a small one bobs aside; a dragging finger pops none', async ({ page }) => {
        await emptiesInARow(page, 2);
        await page.evaluate(() => {
            const m = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles');
            const empties = m.list.filter((b) => !b.thing);
            Object.assign(empties[0], { r: 14, full: 14 });
            const s = window.appRoutes.getGameScene().debugSnapshot();
            const r = Math.min(s.width, s.height) * 0.24; // well clear of the little one
            Object.assign(empties[1], { r, full: r, x: s.width * 0.7, y: s.height * 0.45 });
        });
        const [duck] = await place(page, [items.emoji('duck', 0.5, 0.75)]);
        const [small, large] = (await info(page)).bubbles.filter((b) => !b.thing);
        await dragTo(page, duck, { x: small.x + 4, y: small.y });
        await settle(page, 600);
        let state = await info(page);
        expect(state.bubbles.filter((b) => !b.thing)).toHaveLength(2);
        expect(state.bubbles.some((b) => b.thing === duck)).toBe(false);

        await dragTo(page, duck, { x: large.x + 10, y: large.y + 8 });
        await settle(page, 600);
        state = await info(page);
        const holding = state.bubbles.find((b) => b.thing === duck);
        expect(holding).toBeTruthy();
        const thing = state.objects.find((o) => o.id === duck);
        expect(Math.hypot(thing.x - holding.x, thing.y - holding.y)).toBeLessThan(10);
        expect(thing.owned).toBe(true);
        expect(thing.captions.every((a) => a === 0)).toBe(true);
    });

    test('two held fingers blow two bubbles, one thing after the other; a palm blows nothing', async ({ page }) => {
        const cdp = await page.context().newCDPSession(page);
        const { width, height } = await info(page);
        const o = await canvasPoint(page, 0, 0);
        const send = (type, points) => cdp.send('Input.dispatchTouchEvent', {
            type, touchPoints: points.map(([fx, fy], id) => ({ x: o.x + width * fx, y: o.y + height * fy, id: id + 1 })),
        });
        // the second thing can only be made once the first has said its name
        await send('touchStart', [[0.28, 0.35]]);
        await page.waitForFunction(() => {
            const s = window.appRoutes.getGameScene();
            return s.objects.length === 1 && !s.spawnTurn.busy;
        });
        await send('touchStart', [[0.28, 0.35], [0.72, 0.75]]);
        await page.waitForTimeout(1500);
        let state = await info(page);
        expect(state.bubbles.filter((b) => b.growing)).toHaveLength(2);
        await send('touchEnd', []);
        await settle(page, 200);
        expect((await info(page)).bubbles.filter((b) => b.growing)).toEqual([]);

        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await send('touchStart', [[0.5, 0.5], [0.52, 0.51], [0.54, 0.5], [0.56, 0.52]]);
        await page.waitForTimeout(1200);
        state = await info(page);
        expect(state.bubbles).toEqual([]);
        await send('touchEnd', []);
    });

    test('moving off while blowing lets it go and trails little empty ones', async ({ page }) => {
        const start = await blow(page, 0.25, 0.7, 300);
        const before = (await info(page)).bubbles.length;
        for (let i = 1; i <= 10; i++) {
            await mouseAt(page, start.x + i * 30, start.y - i * 8);
            await page.waitForTimeout(40);
        }
        const state = await info(page);
        expect(state.bubbles.filter((b) => b.growing)).toEqual([]);
        expect(big(state)).toBeTruthy(); // its own path did not pop it
        expect(state.bubbles.length).toBeGreaterThan(before + 1);
        await page.mouse.up();
        expect(state.objects).toHaveLength(1);
    });

    test('a reload mid-float leaves an ordinary thing on the screen', async ({ page }) => {
        await blow(page, 0.5, 0.5, 600);
        await page.mouse.up();
        await page.waitForTimeout(3000);
        await page.evaluate(() => window.appRoutes.getGameScene().saveGameState());
        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        await settle(page);
        const state = await info(page);
        expect(state.bubbles).toEqual([]);
        expect(state.objects[0].owned).toBe(false);
        expect(state.objects[0].captions.every((a) => a === 1)).toBe(true);
        const b = state.bounds[state.objects[0].id];
        expect(b.y).toBeGreaterThanOrEqual(0);
    });

    test('rotating the screen, and switching reactions off, leave nothing stuck', async ({ page }) => {
        await blow(page, 0.5, 0.5, 600);
        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
        await settle(page, 1500);
        let state = await info(page);
        await page.mouse.up();
        expect(state.objects).toHaveLength(1);
        for (const o of state.objects) {
            const inBubble = state.bubbles.some((b) => b.thing === o.id);
            expect(o.owned).toBe(inBubble);
            if (!inBubble) expect(o.captions.every((a) => a === 1)).toBe(true);
        }
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await blow(page, 0.5, 0.5, 300);
        await page.mouse.up();
        await page.evaluate(() => { window.appRoutes.getGameScene().configManager.config.advanced.combining.enabled = false; });
        await settle(page, 600);
        state = await info(page);
        expect(state.bubbles).toEqual([]);
        expect(state.objects[0].owned).toBe(false);
        expect(state.objects[0].captions.every((a) => a === 1)).toBe(true);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => c.texture?.key?.startsWith('tt-bubble')).length)).toBe(0);
    });

    test('at most fourteen, and cleanup and capacity leave bubbled things alone', async ({ page }) => {
        await page.evaluate(() => { window.appRoutes.getGameScene().autoCleanupManager.autoCleanupConfig = { enabled: true, timeoutSeconds: 1 }; });
        // Freeze dynamically before creating the bubbles, so all four remain
        // present for the capacity/retention assertions below.
        await freeze(page);
        let most = 0;
        for (let i = 0; i < 4; i++) {
            await blow(page, ...await clearSpot(page), 1800);
            await page.mouse.up();
            most = Math.max(most, (await info(page)).bubbles.length);
        }
        expect(most).toBeLessThanOrEqual(14);
        const held = (await info(page)).bubbles.filter((b) => b.thing).map((b) => b.thing);
        expect(held.length).toBeGreaterThan(1); // the 1 s cleanup took none

        // now fill the screen past its capacity: ordinary things go, the older bubbled ones stay
        const cap = held.length + 2;
        await page.evaluate((cap) => {
            const s = window.appRoutes.getGameScene();
            s.autoCleanupManager.autoCleanupConfig = { enabled: false };
            s.configManager.config.advanced.maxObjects = cap;
        }, cap);
        const plain = [];
        for (let i = 0; i < 6; i++) plain.push((await place(page, [items.number(i, 0.1 + 0.15 * i, 0.9)]))[0]);
        // only a real new thing makes the screen let go of one: press on a bare spot
        const [fx, fy] = await clearSpot(page);
        const { width, height } = await info(page);
        await mouseAt(page, fx * width, fy * height);
        await page.mouse.down();
        await page.mouse.up();
        await expect.poll(async () => (await info(page)).objects.length).toBe(cap);
        const ids = (await info(page)).objects.map((o) => o.id);
        for (const id of held) expect(ids).toContain(id);
        expect(plain.filter((id) => !ids.includes(id)).length).toBeGreaterThanOrEqual(4);
    });

    test('a long random session: no errors, nothing stuck', async ({ page }) => {
        test.setTimeout(300000);
        const { width, height } = await info(page);
        const rand = (() => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; })();
        const anywhere = async () => {
            const state = await info(page);
            const pick = [...state.bubbles, ...state.objects];
            if (pick.length && rand() < 0.6) {
                const t = pick[Math.floor(rand() * pick.length)];
                return { x: Math.max(5, Math.min(width - 5, t.x)), y: Math.max(70, Math.min(height - 5, t.y)) };
            }
            return { x: 20 + rand() * (width - 40), y: 80 + rand() * (height - 100) };
        };
        for (let i = 0; i < 150; i++) {
            const a = await anywhere();
            await mouseAt(page, a.x, a.y);
            await page.mouse.down();
            const kind = rand();
            if (kind < 0.25) await page.waitForTimeout(500 + rand() * 900);
            if (kind > 0.6) {
                const b = await anywhere();
                await mouseAt(page, (a.x + b.x) / 2, (a.y + b.y) / 2);
                if (kind > 0.8) await page.waitForTimeout(250);
                await mouseAt(page, b.x, b.y);
                if (kind > 0.8) await page.waitForTimeout(250);
            }
            await page.mouse.up();
            await page.waitForTimeout(rand() * 120);
            if (i % 40 === 39) expect((await info(page)).bubbles.length).toBeLessThanOrEqual(14);
        }
        // Let every transient plaything finish before checking bubble ownership.
        // A Rocket can still own its object while counting/flying, and a Basket can
        // own one during a parcel flight. Those are independent of bubble ownership.
        await expect.poll(() => page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            const transient = s.playthings.modules.filter((m) => m.id !== 'bubbles' && typeof m.owns === 'function');
            return s.objects.flatMap((o) => {
                const owners = transient.filter((m) => m.owns(o)).map((m) => m.id);
                return owners.length ? [{ name: o.itemData.en, owners }] : [];
            });
        }), { timeout: 30000 }).toEqual([]);
        await settle(page, 1500);
        const state = await info(page);
        for (const o of state.objects) {
            const inBubble = state.bubbles.some((b) => b.thing === o.id);
            expect(o.owned, `${o.name} owned without a bubble (owners: ${o.owners.join(', ')})`).toBe(inBubble);
            if (inBubble) continue;
            const b = state.bounds[o.id];
            expect(b.x + b.w, o.name).toBeGreaterThan(0);
            expect(b.x, o.name).toBeLessThan(state.width);
            expect(b.y, o.name).toBeGreaterThan(-5);
            expect(b.y, o.name).toBeLessThan(state.height);
            expect(o.captions.every((x) => x === 1), `${o.name} captions ${JSON.stringify(o)}`).toBe(true);
        }
    });
});

test.describe('Bubbles with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        await enterSandbox(page);
    });

    test('with reduced motion it rises straight up, with no wobble', async ({ page }) => {
        await blow(page, 0.5, 0.7, 300);
        await page.mouse.up();
        const shape = () => page.evaluate(() => {
            const b = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles').list.find((x) => x.thing);
            return { x: b.x, y: b.y, squash: b.image.scaleX - b.image.scaleY };
        });
        const before = await shape();
        await page.waitForTimeout(1200);
        const after = await shape();
        expect(after.y).toBeLessThan(before.y - 10);
        expect(Math.abs(after.x - before.x)).toBeLessThan(3);
        expect(after.squash).toBeCloseTo(0, 5);
    });
});
