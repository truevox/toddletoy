import { test, expect } from '@playwright/test';
import {
    collectErrors, seedConfig, skipOnboarding, enterSandbox, enterConfig, waitForScene,
    canvasPoint, savedConfig, START_BUTTON,
} from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at, state } from './helpers/combining.js';
import { flick } from './helpers/scene.js';

/** Combining: drag one thing onto another and they become something new (docs/COMBINING.md). */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 40 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));

test.describe('Combining', () => {
    test.use({ hasTouch: true }); // for the two-finger case
    let errors;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        errors = collectErrors(page);
        await enterSandbox(page);
        await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            window.__found = [];
            const name = (i) => i.emoji || (i.type === 'shape' ? `${i.color.value} ${i.value}` : String(i.value));
            s.events.on('combined', ({ from, item }) => window.__found.push(`${from.map(name).join(' + ')} = ${name(item)}`));
        });
    });

    test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

    const found = (page) => page.evaluate(() => window.__found);

    test('red shape onto blue shape makes the target shape purple, where the target was', async ({ page }) => {
        const [a, b] = await place(page, [items.shape('Circle', 'Red', 0.3, 0.3), items.shape('Star', 'Blue', 0.6, 0.65)]);
        const target = await at(page, b);
        await dragOnto(page, a, b);
        await settle(page);
        const s = await state(page);
        expect(s.objects).toHaveLength(1);
        expect(s.objects[0]).toMatchObject({ type: 'shape', value: 'Star', colour: 'Purple', made: true });
        expect(Math.hypot(s.objects[0].x - target.x, s.objects[0].y - target.y)).toBeLessThan(30);
        expect(await found(page)).toEqual(['Blue Star + Red Circle = Purple Star']);
        expect(s.halos).toBe(0);
    });

    test('2 onto 3 makes 5, with the combine sound and no pop', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.3, 0.3), items.number(3, 0.65, 0.65)]);
        await dragOnto(page, a, b);
        await settle(page);
        const s = await state(page);
        expect(s.objects.map((o) => o.value)).toEqual([5]);
        const sounds = await page.evaluate(() => window.appRoutes.getGameScene().audioManager.debugLog().map((e) => e.event));
        expect(sounds).toContain('combine');
        expect(sounds).not.toContain('pop');
        expect(await found(page)).toEqual(['3 + 2 = 5']);
    });

    test('C onto A then T spells CAT; the chunk survives a reload', async ({ page }) => {
        const [c, a, t] = await place(page, [items.letter('C', 0.2, 0.25), items.letter('A', 0.65, 0.45), items.letter('T', 0.25, 0.75)]);
        await dragOnto(page, c, a, { side: 'left' });
        await settle(page);
        let s = await state(page);
        const chunk = s.objects.find((o) => o.value === 'CA');
        expect(chunk).toMatchObject({ type: 'letter', chunk: true, made: true, captions: expect.arrayContaining(['CA']) });
        expect(chunk.captions.every((w) => w === 'CA')).toBe(true); // no colour word on a chunk

        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 2);
        await settle(page);
        s = await state(page);
        const restored = s.objects.find((o) => o.value === 'CA');
        expect(restored).toMatchObject({ chunk: true, made: true, captions: chunk.captions });

        await dragOnto(page, s.objects.find((o) => o.value === 'T').id, restored.id, { side: 'right' });
        await settle(page);
        s = await state(page);
        expect(s.objects).toHaveLength(1);
        expect(s.objects[0]).toMatchObject({ type: 'emoji', emoji: '🐱', made: true });
        expect(t).toBeTruthy();
        await page.locator('.book-btn').click();
        await expect(page.locator('.book-card')).toHaveCount(1); // half-spelled CA is not a thing made
        await expect(page.locator('.book-recipe')).toHaveText('C+A+T→');
    });

    test('a letter onto its emoji: the emoji stays and keeps it', async ({ page }) => {
        const [b, bear] = await place(page, [items.letter('B', 0.3, 0.3), items.emoji('bear', 0.65, 0.65)]);
        await dragOnto(page, b, bear);
        await settle(page);
        const s = await state(page);
        expect(s.objects.map((o) => o.id)).toEqual([bear]);
        expect(await found(page)).toEqual(['B = 🐻']);
    });

    test('things that do not fit are pushed apart and stay two things', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.3, 0.3), items.emoji('bear', 0.65, 0.65)]);
        await dragOnto(page, a, b);
        await settle(page, 1500);
        const s = await state(page);
        expect(s.objects).toHaveLength(2);
        expect(s.overlaps).toBe(0);
        expect(await found(page)).toEqual([]);
    });

    test('a fitting target holds still and glows while the drag is over it', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.3, 0.3), items.number(3, 0.65, 0.65)]);
        const before = await at(page, b);
        await dragTo(page, a, { x: before.x - 10, y: before.y }, { release: false });
        await page.waitForTimeout(500);
        let s = await state(page);
        expect(s.halos).toBe(1);
        const held = s.objects.find((o) => o.id === b);
        expect(Math.hypot(held.x - before.x, held.y - before.y)).toBeLessThan(1);
        const captionAlpha = () => page.evaluate((id) => window.appRoutes.getGameScene().objects
            .find((o) => o.id === id).allLanguageWords[0].words[0].alpha, a);
        expect(await captionAlpha()).toBe(0); // the carried thing's captions do not print over the target's
        // dragged away again: the glow goes and nothing has combined
        const o = await canvasPoint(page, 0, 0);
        await page.mouse.move(o.x + 80, o.y + 100, { steps: 8 });
        await page.waitForTimeout(250);
        await page.mouse.up();
        await settle(page);
        s = await state(page);
        expect(s.halos).toBe(0);
        expect(s.objects).toHaveLength(2);
        expect(await captionAlpha()).toBe(1);
    });

    test('a fast throw across a fitting thing does not combine', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.2, 0.55), items.number(3, 0.55, 0.55)]);
        const from = await at(page, a), to = await at(page, b);
        await flick(page, from, to);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().isDragging)).toBe(false);
        await settle(page, 1500);
        expect((await state(page)).objects.map((o) => o.value).sort()).toEqual([2, 3]);
    });

    test('letting go while the hand is still moving gently combines', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.2, 0.55), items.number(3, 0.55, 0.55)]);
        const from = await at(page, a), to = await at(page, b), o = await canvasPoint(page, 0, 0);
        await dragTo(page, a, { x: to.x - 40, y: to.y }, { release: false });
        for (let i = 7; i >= 0; i--) { // 5 px a step, never pausing: about 300 px/s
            await page.waitForTimeout(12);
            await page.mouse.move(o.x + to.x - i * 5, o.y + from.y);
        }
        await page.mouse.up();
        await settle(page);
        expect((await state(page)).objects.map((x) => x.value)).toEqual([5]);
    });

    test('a tap on things resting side by side does not combine them', async ({ page }) => {
        const [a, b] = await place(page, [items.number(2, 0.45, 0.5), items.number(3, 0.55, 0.5)]);
        await settle(page, 1500); // they nudge apart until just touching
        const o = await canvasPoint(page, 0, 0);
        for (const id of [a, b]) {
            const p = await at(page, id);
            await page.mouse.click(o.x + p.x, o.y + p.y);
            await page.waitForTimeout(150);
        }
        await settle(page);
        expect((await state(page)).objects).toHaveLength(2);
    });

    test('a new letter tap favours one the chunk wants', async ({ page }) => {
        await place(page, [{ ...items.letter('CA', 0.5, 0.3), chunk: true }]);
        const value = await page.evaluate(async () => {
            const s = window.appRoutes.getGameScene();
            s.combine.random = () => 0; // always lucky
            const made = await s.spawnObjectAt(150, 500, 'random');
            return { type: made.type, value: made.itemData.value, wanted: [...s.combine.wantedSet()] };
        });
        expect(value.type).toBe('letter');
        expect(value.wanted).toContain(String(value.value).toUpperCase());
    });

    test('two fingers combine two pairs at once', async ({ page, context, browserName }) => {
        test.skip(browserName !== 'chromium', 'CDP touch input is Chromium only');
        const cdp = await context.newCDPSession(page);
        const ids = await place(page, [
            items.number(1, 0.22, 0.2), items.number(2, 0.22, 0.75),
            items.number(3, 0.75, 0.3), items.number(4, 0.75, 0.85),
        ]);
        const o = await canvasPoint(page, 0, 0);
        const [a, b, c, d] = await Promise.all(ids.map((id) => at(page, id)));
        const send = (type, list) => cdp.send('Input.dispatchTouchEvent', {
            type, touchPoints: list.map((p, i) => ({ id: i + 1, x: o.x + p.x, y: o.y + p.y })),
        });
        await send('touchStart', [a, c]);
        for (let i = 1; i <= 8; i++) {
            const k = i / 8;
            await send('touchMove', [
                { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k },
                { x: c.x + (d.x - c.x) * k, y: c.y + (d.y - c.y) * k },
            ]);
            await page.waitForTimeout(40);
        }
        await page.waitForTimeout(300);
        expect((await state(page)).halos).toBe(2);
        await send('touchEnd', []);
        await settle(page);
        expect((await state(page)).objects.map((x) => x.value).sort()).toEqual([3, 7]);
    });
});

test.describe('Combining switched off', () => {
    test.beforeEach(async ({ context }) => { await skipOnboarding(context); });

    test('the parent switch is saved, and then nothing combines', async ({ context, page }) => {
        const errors = collectErrors(page);
        await seedConfig(context, CONFIG);
        await enterConfig(page);
        const box = page.locator('#combining-enabled');
        await expect(box).toBeChecked();
        await box.uncheck();
        await page.locator(START_BUTTON).first().click();
        await waitForScene(page);
        expect((await savedConfig(page)).advanced.combining.enabled).toBe(false);
        const [a, b] = await place(page, [items.number(2, 0.3, 0.3), items.number(3, 0.65, 0.65)]);
        await dragOnto(page, a, b);
        await settle(page, 1500);
        const s = await state(page);
        expect(s.objects.map((o) => o.value).sort()).toEqual([2, 3]);
        expect(s.overlaps).toBe(0);
        expect(s.halos).toBe(0);
        expect(errors.all()).toEqual([]);
    });
});
