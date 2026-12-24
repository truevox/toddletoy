import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, waitForScene, canvasPoint } from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at } from './helpers/combining.js';
import { installReferencePlaything } from '../helpers/reference-plaything.js';

/** The playthings contract, with a test-only module and real pointer input. */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 40 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));

const calls = (page, hook) => page.evaluate((hook) => window.__ref.calls.filter((c) => c[0] === hook), hook);
const ref = (page, fn, arg) => page.evaluate(fn, arg);
const snapshot = (page) => page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot());
const count = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.length);

async function boxWithApple(page) {
    const [apple, box] = await place(page, [items.emoji('apple', 0.25, 0.3), items.emoji('box', 0.65, 0.6)]);
    await dragOnto(page, apple, box);
    await settle(page);
    return box;
}

const press = async (page, x, y) => {
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.move(o.x + x, o.y + y);
    await page.mouse.down();
};

test.describe('Playthings', () => {
    let errors;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        errors = collectErrors(page);
        await enterSandbox(page);
        await page.evaluate(installReferencePlaything);
    });

    test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

    test('a fitting target glows, the drop is taken, the attachment counts in the size and follows', async ({ page }) => {
        const [apple, box] = await place(page, [items.emoji('apple', 0.25, 0.3), items.emoji('box', 0.65, 0.6)]);
        const before = (await snapshot(page)).objects.find((o) => o.id === box).bounds;
        const t = await at(page, box);
        await dragTo(page, apple, { x: t.x + 12, y: t.y }, { release: false });
        await page.waitForTimeout(200);
        const glowing = () => page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => c.texture && c.texture.key === 'tt-halo').length);
        expect(await glowing()).toBe(1);
        await page.mouse.up();
        await settle(page);
        expect(await count(page)).toBe(1);
        expect(await glowing()).toBe(0);
        const snap = await snapshot(page);
        const after = snap.objects[0].bounds;
        expect(after.y).toBeLessThan(before.y - 5);
        expect(snap.playthings.objects[0]).toMatchObject({ id: box, data: { ref: { apples: 1 } } });

        // it rides along: move the box and the apple keeps its place on it
        const offset = () => page.evaluate(() => {
            const o = window.appRoutes.getGameScene().objects[0];
            const a = o.attachments[0];
            return { dx: (a.go.x - o.x) / o.height, dy: (a.go.y - o.y) / o.height, above: a.go.parentContainer === null };
        });
        const start = await offset();
        await dragTo(page, box, { x: t.x - 80, y: t.y - 60 });
        await settle(page);
        const moved = await offset();
        expect(moved.dx).toBeCloseTo(start.dx, 0);
        expect(moved.dy).toBeCloseTo(start.dy, 0);
        const order = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene(), o = s.objects[0];
            return s.children.list.indexOf(o.attachments[0].go) - s.children.list.indexOf(o);
        });
        expect(order).toBe(1);
    });

    test('a press on an attachment presses its host, and a tap the module takes replaces the name', async ({ page }) => {
        const box = await boxWithApple(page);
        const spot = await page.evaluate(() => {
            const o = window.appRoutes.getGameScene().objects[0];
            const b = o.attachments[0].getBounds();
            return { x: b.x + b.width / 2, y: b.y + 4 }; // above the box itself
        });
        const taps = () => page.evaluate(() => window.appRoutes.getGameScene().audioManager.debugLog().filter((e) => e.event === 'tap').length);
        const sounded = await taps();
        await press(page, spot.x, spot.y);
        await page.mouse.up();
        await page.waitForFunction(() => window.__ref.done.length === 1);
        expect(await calls(page, 'tap')).toEqual([['tap', 'Box']]);
        expect(await ref(page, () => window.__ref.spoken)).toEqual(['one apple']);
        expect(await taps()).toBe(sounded);
        expect(await count(page)).toBe(1);
        expect(box).toBeTruthy();
    });

    test('a full target no longer takes the drop', async ({ page }) => {
        await ref(page, () => { window.__ref.limit = 1; });
        const box = await boxWithApple(page);
        const [second] = await place(page, [items.emoji('apple', 0.25, 0.15)]);
        await dragOnto(page, second, box);
        await settle(page);
        expect(await count(page)).toBe(2);
        expect(await calls(page, 'drop')).toHaveLength(1);
        expect((await snapshot(page)).overlaps).toBe(0);
    });

    test('a combining rule wins over a module', async ({ page }) => {
        await page.evaluate(() => window.appRoutes.getGameScene().playthings.add({ id: 'greedy', fits: () => true, drop: () => { window.__greedy = true; return true; } }));
        const [a, b] = await place(page, [items.number(2, 0.3, 0.3), items.number(3, 0.65, 0.65)]);
        await dragOnto(page, a, b);
        await settle(page);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => o.itemData.value))).toEqual([5]);
        expect(await page.evaluate(() => !!window.__greedy)).toBe(false);
    });

    test('a slow drop on nothing is offered, a fling is taken instead of the throw', async ({ page }) => {
        const [rocket, dog] = await place(page, [items.emoji('rocket', 0.2, 0.3), items.emoji('dog', 0.2, 0.75)]);
        const from = await at(page, dog);
        await dragTo(page, dog, { x: from.x + 150, y: from.y });
        await settle(page, 300);
        expect((await calls(page, 'dropFree'))[0][1]).toBe('Dog');
        expect(await calls(page, 'fling')).toEqual([]);

        const start = await at(page, rocket);
        await dragTo(page, rocket, { x: start.x + 220, y: start.y }, { steps: 4, hold: 0 });
        await settle(page);
        const flung = await calls(page, 'fling');
        expect(flung).toHaveLength(1);
        expect(flung[0][1]).toBe('Rocket');
        expect(flung[0][2]).toBeGreaterThan(150);
        const end = await at(page, rocket);
        expect(end.x - start.x).toBeLessThan(250); // no glide on top of where it was let go
    });

    test('pointer hooks: a press the module takes spawns nothing, every finger is followed', async ({ page }) => {
        await press(page, 60, 40);
        await page.mouse.move(300, 300, { steps: 4 });
        await page.mouse.up();
        await settle(page, 200);
        expect(await count(page)).toBe(0);
        expect((await calls(page, 'pointerMove')).length).toBeGreaterThan(0);
        expect((await calls(page, 'pointerUp'))[0].slice(2)).toEqual([false]);

        // elsewhere a press makes something, and the module hears which finger made it
        await press(page, 200, 300);
        await page.waitForFunction(() => window.__ref.calls.some((c) => c[0] === 'spawned'));
        const [, id, finger] = (await calls(page, 'spawned'))[0];
        expect(finger).toBe((await calls(page, 'pointerDown')).at(-1)[3]);
        expect(await page.evaluate((id) => window.appRoutes.getGameScene().objects.some((o) => o.id === id), id)).toBe(true);
        await page.mouse.up();
    });

    test('dragStart fires when a press really becomes a drag', async ({ page }) => {
        const [dog] = await place(page, [items.emoji('dog', 0.4, 0.5)]);
        const p = await at(page, dog);
        await press(page, p.x, p.y);
        await page.mouse.up();
        expect(await calls(page, 'dragStart')).toEqual([]);
        await settle(page);
        await dragTo(page, dog, { x: p.x + 100, y: p.y });
        expect(await calls(page, 'dragStart')).toEqual([['dragStart', 'Dog']]);
    });

    test('an owned thing is not pushed, pushes nothing, is no target, and eases apart when given back', async ({ page }) => {
        const [dog, cat] = await place(page, [items.emoji('dog', 0.3, 0.5), items.emoji('cat', 0.7, 0.5)]);
        const home = await at(page, cat);
        await ref(page, ([dog, x, y]) => {
            const s = window.appRoutes.getGameScene();
            window.__ref.owned.add(dog);
            s.playthings.moveTo(s.objects.find((o) => o.id === dog), x, y);
        }, [dog, home.x, home.y]);
        await settle(page);
        expect(await at(page, cat)).toEqual(home);
        expect(await at(page, dog)).toEqual(home);
        expect(await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            return s.combine.available(s.objects[0], s.objects[1]);
        })).toBe(false);
        await page.waitForFunction(() => window.appRoutes.getGameScene().softPhysics.awake === false);
        await ref(page, () => window.__ref.owned.clear());
        await page.waitForFunction(() => window.appRoutes.getGameScene().debugSnapshot().overlaps === 0);
    });

    test('kept things survive auto-cleanup', async ({ page }) => {
        const [dog] = await place(page, [items.emoji('dog', 0.3, 0.3), items.emoji('cat', 0.7, 0.7)]);
        await ref(page, (dog) => {
            const s = window.appRoutes.getGameScene();
            window.__ref.kept.add(dog);
            s.autoCleanupManager.autoCleanupConfig = { enabled: true, timeoutSeconds: 1 };
        }, dog);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1, null, { timeout: 8000 });
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects[0].itemData.en)).toBe('Dog');
    });

    test('saved data and attachments survive a reload and a resize rebuild', async ({ page }) => {
        const box = await boxWithApple(page);
        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        await page.evaluate(installReferencePlaything); // added late, as a module loaded after the data
        let snap = await snapshot(page);
        expect(snap.playthings.objects[0]).toMatchObject({ id: box, data: { ref: { apples: 1 } } });
        expect(snap.playthings.objects[0].attachments).toHaveLength(1);

        const size = page.viewportSize();
        await page.setViewportSize({ width: Math.round(size.width * 0.6), height: Math.round(size.height * 0.6) });
        await page.waitForFunction(() => window.__ref.calls.some((c) => c[0] === 'restored'));
        await settle(page);
        snap = await snapshot(page);
        expect(snap.playthings.objects[0].attachments).toHaveLength(1);
        expect(await calls(page, 'removed')).toEqual([['removed', 'Box', true]]);
        expect((await calls(page, 'resize')).length).toBeGreaterThan(0);
        // no stray copies left behind: one glyph for the box, one for its apple
        const glyphs = await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => /📦|🍎/u.test(c.text || '')).length);
        expect(glyphs).toBe(2);
    });

    test('corrupt plaything data never breaks a restore', async ({ page }) => {
        await boxWithApple(page);
        await page.evaluate(() => {
            const state = JSON.parse(localStorage.getItem('toddleToyGameState'));
            state.objects[0].play = { ref: 'nonsense', other: null };
            state.objects.push({ ...state.objects[0], id: 'two', x: 100, play: 7 });
            localStorage.setItem('toddleToyGameState', JSON.stringify(state));
            window.appRoutes.getGameScene().saveGameState = () => {};
        });
        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 2);
        await page.evaluate(installReferencePlaything);
        expect(await count(page)).toBe(2);
    });

    test('removal and reset clear everything once; the switch off makes modules quiet', async ({ page }) => {
        await boxWithApple(page);
        await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            s.removeObject(s.objects[0]);
        });
        await settle(page);
        const texts = () => page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => /📦|🍎/u.test(c.text || '')).length);
        expect(await texts()).toBe(0);
        await boxWithApple(page);
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        expect(await texts()).toBe(0);
        expect((await calls(page, 'reset')).length).toBeGreaterThan(0);

        await page.evaluate(() => { window.appRoutes.getGameScene().configManager.config.advanced.combining.enabled = false; });
        const [apple, box] = await place(page, [items.emoji('apple', 0.25, 0.3), items.emoji('box', 0.65, 0.6)]);
        const drops = (await calls(page, 'drop')).length;
        await dragOnto(page, apple, box);
        await settle(page);
        expect(await count(page)).toBe(2);
        expect(await calls(page, 'drop')).toHaveLength(drops);
    });
});
