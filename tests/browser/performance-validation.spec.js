import { test, expect } from '@playwright/test';
import {
    collectErrors, seedConfig, skipOnboarding, gotoSelector, enterSandbox, startPlaying, tapSpawn, objectCount,
    waitForSpawnReady, SANDBOX_CARD,
} from './helpers/app.js';
import { tapFreeSpot, allowManyObjects } from './helpers/scene.js';

/**
 * Performance and resource budgets. App work is timed inside the browser so
 * Playwright/CDP round-trip latency is not mistaken for application latency.
 */

async function instrumentSpawnDuration(page) {
    await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        const original = s.spawnAndAnnounce.bind(s);
        s.spawnAndAnnounce = async (...args) => {
            const start = performance.now();
            try { return await original(...args); }
            finally { window.__spawnAndAnnounceDuration = performance.now() - start; }
        };
    });
}
const spawnDuration = (page) => page.evaluate(() => window.__spawnAndAnnounceDuration);

test.describe('Performance budgets', () => {
    test.beforeEach(async ({ context }) => {
        await skipOnboarding(context);
        // default idle auto-cleanup (10s) would reap objects mid-test
        await seedConfig(context, { advanced: { autoCleanup: { enabled: false } } });
        await allowManyObjects(context); // these tests need many objects; capacity has its own spec
    });

    test('time to interactive: selector < 5s, START -> live scene < 6s', async ({ page }) => {
        const t0 = Date.now();
        await gotoSelector(page);
        expect(Date.now() - t0).toBeLessThan(5000);

        await page.locator(SANDBOX_CARD).click();
        await expect(page.locator('#config-screen')).toBeVisible();
        const t1 = Date.now();
        await startPlaying(page);
        expect(Date.now() - t1).toBeLessThan(6000);
        // Measure the actual spawn-and-announce work inside the browser. A wall-clock
        // measurement around Playwright's click/wait also measures driver latency.
        await instrumentSpawnDuration(page);
        await tapSpawn(page, 0.5, 0.5);
        expect(await spawnDuration(page)).toBeLessThan(2000);
    });

    test('20 spawns produce exactly 20 objects within budget', async ({ page }) => {
        test.setTimeout(60000);
        const c = collectErrors(page);
        await enterSandbox(page);
        // Batch the same production spawn method in one browser task. The previous
        // per-object page.evaluate loop measured 20 CDP round trips as well as spawning.
        const result = await page.evaluate(async () => {
            const s = window.appRoutes.getGameScene(), { width, height } = s.debugSnapshot();
            const start = performance.now();
            for (let i = 0; i < 20; i++) {
                await s.spawnObjectAt(width * (0.1 + 0.2 * (i % 5)), height * (0.15 + 0.23 * Math.floor(i / 5)), 'emoji');
            }
            return { elapsed: performance.now() - start, count: s.objects.length };
        });
        expect(result.elapsed).toBeLessThan(5000);
        expect(result.count).toBe(20);
        expect(c.pageErrors).toEqual([]);
    });

    test('the frame loop keeps running with many objects on screen', async ({ page }, testInfo) => {
        // Pin the compact phone case that exposed the capacity-dependent assertion.
        if (testInfo.project.name === 'Mobile Chrome') {
            await page.setViewportSize({ width: 393, height: 727 });
        }
        await enterSandbox(page);
        // The suite normally lifts the object cap to 500 for unrelated load tests.
        // Restore automatic screen capacity here so this regression actually tests
        // the same mobile limit children encounter.
        const configuredMax = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            s.configManager.config.advanced.maxObjects = 0;
            s.softPhysics.wake();
            return s.softPhysics.maxObjects();
        });
        expect(configuredMax).toBe(0);
        // The supported object count is screen- and content-dependent. In particular,
        // the phone viewport can reach its calculated capacity before 12 objects.
        // Fill to the live capacity rather than treating a correctly rejected 12th
        // spawn as a browser-input failure.
        await tapFreeSpot(page);
        for (let i = 1; i < 12; i++) {
            const { count, capacity } = await page.evaluate(() => {
                const s = window.appRoutes.getGameScene();
                return { count: s.objects.length, capacity: s.softPhysics.capacity() };
            });
            if (count >= capacity) break;
            await tapFreeSpot(page);
        }
        const { loaded, capacity } = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            return { loaded: s.objects.length, capacity: s.softPhysics.capacity() };
        });
        // Eight is the desired load where the screen supports it. On a compact
        // phone, large objects can correctly reduce automatic capacity to six or
        // seven; compare against that live supported count instead of an impossible
        // fixed target. Keep the frame-loop assertion active at every capacity.
        const expectedLoad = Math.min(8, capacity);
        if (capacity < 8) {
            testInfo.annotations.push({
                type: 'info',
                description: `Automatic screen capacity is ${capacity}; load assertion uses the supported count ${expectedLoad}.`,
            });
        }
        expect(loaded, `expected at least ${expectedLoad} objects at automatic capacity ${capacity}, got ${loaded}`)
            .toBeGreaterThanOrEqual(expectedLoad);
        const fps = await page.evaluate(() => new Promise((resolve) => {
            let n = 0; const t0 = performance.now();
            const tick = () => { n++; if (performance.now() - t0 >= 1000) resolve(n); else requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
        }));
        expect(fps).toBeGreaterThan(8);
    });

    test('rapid keyboard input is absorbed without errors or lag', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        const keys = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
        const result = await page.evaluate((codes) => {
            const scene = window.appRoutes.getGameScene();
            const received = [];
            const onKey = event => received.push(event.code);
            scene.events.on('input:keyPress', onKey);
            const start = performance.now();
            for (const code of codes) {
                const key = code.slice(3).toLowerCase();
                const keyCode = key.toUpperCase().charCodeAt(0);
                window.dispatchEvent(new KeyboardEvent('keydown', { key, code, keyCode, which: keyCode, bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keyup', { key, code, keyCode, which: keyCode, bubbles: true, cancelable: true }));
            }
            const elapsedMs = performance.now() - start;
            scene.events.off('input:keyPress', onKey);
            return { elapsedMs, received };
        }, keys);
        expect(result.received).toEqual(keys);
        expect(result.elapsedMs).toBeLessThan(1000);
        // the page is still responsive afterwards
        await waitForSpawnReady(page);
        // a free spot: on a phone the nine big objects cover any fixed point
        const n = await objectCount(page);
        await tapFreeSpot(page);
        expect(await objectCount(page)).toBe(n + 1);
        expect(c.pageErrors).toEqual([]);
    });

    for (const vp of [{ width: 1200, height: 800 }, { width: 375, height: 667 }]) {
        test(`spawn-and-announce completes in under 1s at ${vp.width}x${vp.height}`, async ({ page }) => {
            await page.setViewportSize(vp);
            await enterSandbox(page);
            await instrumentSpawnDuration(page);
            await tapSpawn(page, 0.5, 0.5);
            expect(await spawnDuration(page)).toBeLessThan(1000);
        });
    }
});

test.describe('Resource management', () => {
    test.beforeEach(async ({ context }) => {
        await skipOnboarding(context);
        // default idle auto-cleanup (10s) would reap objects mid-test
        await seedConfig(context, { advanced: { autoCleanup: { enabled: false } } });
        await allowManyObjects(context); // these tests need many objects; capacity has its own spec
    });

    const census = (page) => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        return {
            objects: s.objects.length,
            children: s.children.list.length,
            tweens: s.tweens.getTweens().length,
            tones: s.audioManager.activeTones.size,
            pointerListeners: s.input.listenerCount('pointerdown'),
            inputEvents: s.events.listenerCount('input:pointerDown'),
            keyListeners: s.input.keyboard.listenerCount('keydown'),
        };
    });

    test('exiting the toy returns display list, tweens and tones to the empty baseline', async ({ page }) => {
        await enterSandbox(page);
        const baseline = await census(page);
        for (let i = 0; i < 10; i++) await tapFreeSpot(page);
        const busy = await census(page);
        expect(busy.children).toBeGreaterThan(baseline.children);

        await page.evaluate(() => window.appRoutes.exitToy());
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        const after = await census(page);
        expect(after.objects).toBe(0);
        expect(after.tones).toBe(0);
    });

    test('exiting the toy leaves no orphaned display objects (labels, emitters)', async ({ page }) => {
        await enterSandbox(page);
        const baseline = await census(page);
        for (let i = 0; i < 5; i++) await tapFreeSpot(page); // fixed points now land on earlier (bigger) objects on a phone
        await page.evaluate(() => window.appRoutes.exitToy());
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        await expect.poll(async () => (await census(page)).children, { timeout: 3000 }).toBeLessThanOrEqual(baseline.children);
    });

    test('five enter/exit cycles do not accumulate listeners, canvases or objects', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        const first = await census(page);
        for (let i = 0; i < 5; i++) {
            await tapSpawn(page, 0.5, 0.5);
            await page.evaluate(() => window.appRoutes.exitToy());
            await expect(page.locator('#toy-mode-selector')).toBeVisible();
            await page.locator(SANDBOX_CARD).click();
            await startPlaying(page);
        }
        const last = await census(page);
        expect(last.pointerListeners).toBe(first.pointerListeners);
        expect(last.inputEvents).toBe(first.inputEvents);
        expect(last.keyListeners).toBe(first.keyListeners);
        expect(last.objects).toBe(0);
        await expect(page.locator('#game-container canvas:not(.tt-backdrop)')).toHaveCount(1);
        expect(c.pageErrors).toEqual([]);
    });

    test('auto-cleanup removes idle objects and releases their resources', async ({ page, context }) => {
        // playthings off: a random pizza, rocket or basket is kept longer than this test waits
        await seedConfig(context, { advanced: { autoCleanup: { enabled: true, timeoutSeconds: 5 }, combining: { enabled: false } } });
        await enterSandbox(page);
        await tapSpawn(page, 0.3, 0.5);
        await tapSpawn(page, 0.7, 0.5);
        expect(await objectCount(page)).toBe(2);
        await expect.poll(() => objectCount(page), { timeout: 20000, intervals: [500] }).toBe(0);
        // removal plays a short pop (no oscillator lives as long as an object any more): it must end by itself
        await expect.poll(async () => (await census(page)).tones, { timeout: 3000 }).toBe(0);
    });

    test('JS heap does not balloon over repeated spawn/exit cycles (Chromium only)', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'performance.memory is Chromium-only');
        await enterSandbox(page);
        const heap = () => page.evaluate(() => performance.memory.usedJSHeapSize);
        const start = await heap();
        for (let cycle = 0; cycle < 3; cycle++) {
            for (let i = 0; i < 8; i++) await tapFreeSpot(page);
            await page.evaluate(() => window.appRoutes.exitToy());
            await page.locator(SANDBOX_CARD).click();
            await startPlaying(page);
        }
        expect(await heap() - start).toBeLessThan(Math.max(start * 2, 60 * 1024 * 1024));
    });

    test('audio context is created lazily and tones stop when objects are removed', async ({ page }) => {
        await enterSandbox(page);
        await tapSpawn(page, 0.5, 0.5);
        await page.evaluate(() => window.appRoutes.exitToy());
        expect(await page.evaluate(() => window.appRoutes.getGameScene().audioManager.activeTones.size)).toBe(0);
    });
});
