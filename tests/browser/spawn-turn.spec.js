import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, canvasPoint } from './helpers/app.js';
import { FAKE_SPEECH } from './helpers/fakeSpeech.js';

/** One new thing at a time: until it has said its name, taps on empty space move it instead. */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 40 } };

const look = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene();
    const { width: W, height: H } = s.debugSnapshot();
    return {
        W, H, busy: s.spawnTurn.busy, dragging: s.getDraggedObjects().map((o) => o.id),
        objs: s.objects.map((o) => ({ id: o.id, x: o.x, y: o.y })),
    };
});
const quiet = (page) => expect.poll(async () => (await look(page)).busy, { timeout: 20000 }).toBe(false);

test.describe('One new thing at a time', () => {
    let errors, o;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        await page.addInitScript(FAKE_SPEECH);
        errors = collectErrors(page);
        await enterSandbox(page);
        o = await canvasPoint(page, 0, 0);
        // letters only: small things, so the taps below land on empty space
        await page.evaluate(() => { window.appRoutes.getGameScene().selectSpawnType = () => 'uppercaseLetters'; });
    });

    const tap = (page, x, y) => page.mouse.click(o.x + x, o.y + y);

    test('a tap elsewhere while it speaks makes it jump there; afterwards a tap makes a new one', async ({ page }) => {
        const { W, H } = await look(page);
        await tap(page, W * 0.25, H * 0.3);
        await expect.poll(async () => (await look(page)).objs.length).toBe(1);
        const [first] = (await look(page)).objs;
        await tap(page, W * 0.7, H * 0.65);
        await page.waitForTimeout(400);
        const now = await look(page);
        expect(now.objs.map((x) => x.id)).toEqual([first.id]);
        expect(Math.hypot(now.objs[0].x - W * 0.7, now.objs[0].y - H * 0.65)).toBeLessThan(12);
        await quiet(page);
        await tap(page, W * 0.25, H * 0.3);
        await expect.poll(async () => (await look(page)).objs.length).toBe(2);
        expect(errors.all()).toEqual([]);
    });

    test('a key pressed while it speaks makes it jump to that key\'s place', async ({ page }) => {
        // a slow voice: it talks for the whole test
        await page.evaluate(() => { window.speechSynthesis.speak = (u) => { if (u.onstart) u.onstart({}); }; });
        const { W, H } = await look(page);
        await page.keyboard.press('KeyP');
        await expect.poll(async () => (await look(page)).objs.length).toBe(1);
        await page.waitForTimeout(300);
        const p = (await look(page)).objs[0];
        expect(p.x).toBeGreaterThan(W * 0.6);
        await page.keyboard.press('KeyZ');
        await page.waitForTimeout(400);
        const z = await look(page);
        expect(z.objs.map((x) => x.id)).toEqual([p.id]);
        expect(z.objs[0].x).toBeLessThan(W * 0.35);
        expect(z.objs[0].y).toBeGreaterThan(H * 0.55);
        expect(z.objs[0].y).toBeGreaterThan(p.y + 50);
        expect(errors.all()).toEqual([]);
    });

    test('press, then slide: it comes to the finger and is carried along', async ({ page }) => {
        const { W, H } = await look(page);
        await tap(page, W * 0.25, H * 0.3);
        await expect.poll(async () => (await look(page)).objs.length).toBe(1);
        await page.mouse.move(o.x + W * 0.7, o.y + H * 0.4);
        await page.mouse.down();
        await page.mouse.move(o.x + W * 0.5, o.y + H * 0.7, { steps: 10 });
        const held = await look(page);
        expect(held.dragging).toEqual([held.objs[0].id]);
        await page.waitForTimeout(250);
        await page.mouse.up();
        await page.waitForTimeout(400);
        const end = await look(page);
        expect(end.dragging).toEqual([]);
        expect(end.objs).toHaveLength(1);
        expect(Math.hypot(end.objs[0].x - W * 0.5, end.objs[0].y - H * 0.7)).toBeLessThan(12);
        expect(errors.all()).toEqual([]);
    });

    test('older things can be dragged while the new one speaks', async ({ page }) => {
        const { W, H } = await look(page);
        await tap(page, W * 0.25, H * 0.25);
        await expect.poll(async () => (await look(page)).objs.length).toBe(1);
        await quiet(page);
        // a slow voice: it talks for longer than the drag below takes
        await page.evaluate(() => { window.speechSynthesis.speak = (u) => { if (u.onstart) u.onstart({}); }; });
        await page.waitForTimeout(300);
        await tap(page, W * 0.75, H * 0.7);
        await expect.poll(async () => (await look(page)).objs.length).toBe(2);
        await page.waitForTimeout(250);
        const [old, fresh] = (await look(page)).objs;
        await page.mouse.move(o.x + old.x, o.y + old.y);
        await page.mouse.down();
        await page.mouse.move(o.x + W * 0.25, o.y + H * 0.6, { steps: 8 });
        const mid = await look(page);
        expect(mid.busy).toBe(true);
        expect(mid.dragging).toEqual([old.id]);
        await page.waitForTimeout(250);
        await page.mouse.up();
        const end = await look(page);
        expect(Math.hypot(end.objs[1].x - fresh.x, end.objs[1].y - fresh.y)).toBeLessThan(12);
        expect(errors.all()).toEqual([]);
    });
});
