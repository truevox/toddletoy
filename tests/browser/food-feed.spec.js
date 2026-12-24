import { test, expect } from '@playwright/test';
import { waitForScene, canvasPoint } from './helpers/app.js';
import { place, dragOnto, settle, at } from './helpers/combining.js';
import { waitForMoveReady } from './helpers/scene.js';
import { sandbox, emoji, things, one, names, listen, said, give, shot } from './helpers/food.js';

/** Feeding the animals, with real pointer input. */
sandbox(test);

test.describe('Feed', () => {
    const munches = (page) => page.evaluate(() => window.appRoutes.getGameScene().audioManager.debugLog().filter((e) => e.event === 'munch').length);
    const leftovers = (page) => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        return s.objects.reduce((n, o) => n + (o.attachments?.length || 0), 0);
    });

    test('the animal eats in bites and counts; a different food starts again', async ({ page }, testInfo) => {
        const [monkey] = await place(page, [emoji('monkey', 0.5, 0.55)]);
        await give(page, 'banana', monkey);
        await settle(page, 700);
        expect(await things(page)).toHaveLength(1);
        expect(await munches(page)).toBeGreaterThanOrEqual(2);
        expect(await leftovers(page)).toBe(0);

        const [banana] = await place(page, [emoji('banana', 0.2, 0.15)]);
        await dragOnto(page, banana, monkey);
        await page.waitForTimeout(260);
        await shot(page, testInfo, 'feed-bite');
        await settle(page, 1200);
        await give(page, 'apple', monkey);
        expect(await said(page)).toEqual(['one banana', 'two bananas', 'one apple']);
        expect((await one(page, monkey)).fed).toEqual({ food: '🍎', n: 1 });
    });

    test('an animal carried to its food eats it; a whole topped pizza is one pizza', async ({ page }, testInfo) => {
        const [dog, cookie] = await place(page, [emoji('dog', 0.2, 0.3), emoji('cookie', 0.6, 0.65)]);
        await dragOnto(page, dog, cookie);
        await settle(page, 1500);
        expect(await names(page)).toEqual(['Dog']);
        expect(await said(page)).toEqual(['one cookie']);

        const [pizza] = await place(page, [emoji('pizza', 0.7, 0.3)]);
        await give(page, 'duck', pizza);
        await dragOnto(page, pizza, dog);
        await page.waitForTimeout(230);
        await shot(page, testInfo, 'feed-pizza');
        await settle(page, 1500);
        expect(await names(page)).toEqual(['Dog']);
        expect((await said(page)).at(-1)).toBe('one pizza');
        expect(await leftovers(page)).toBe(0);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => c.texture?.key?.startsWith('tt-pizza') && c.alpha > 0).length)).toBe(0);
    });

    test('anything dropped on a slice is a topping, food too', async ({ page }) => {
        const [pizza, duck] = await place(page, [emoji('pizza', 0.6, 0.65), emoji('duck', 0.2, 0.3)]);
        await dragOnto(page, duck, pizza);
        await settle(page);
        expect((await one(page, pizza)).toppings).toEqual(['Duck']);
    });

    test('fed quickly, speech never piles up, and the count survives a reload', async ({ page }) => {
        test.setTimeout(90000);
        const [cat] = await place(page, [emoji('cat', 0.5, 0.55)]);
        for (let i = 0; i < 5; i++) {
            const [id] = await place(page, [emoji('apple', 0.2, 0.15)]);
            await dragOnto(page, id, cat);
        }
        // a drop is taken on the frame after the finger lifts
        await expect.poll(async () => (await said(page)).at(-1)).toBe('five apples');
        expect(await page.evaluate(() => window.appRoutes.getGameScene().speechManager.getWaitingObjects().length)).toBeLessThanOrEqual(1);
        await settle(page, 1500);
        expect(await things(page)).toHaveLength(1);
        expect(await leftovers(page)).toBe(0);
        const scale = await page.evaluate(() => { const o = window.appRoutes.getGameScene().objects[0]; return o.scaleX / o.scaleY; });
        expect(scale).toBeCloseTo(1, 1);

        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        await listen(page);
        await give(page, 'apple', cat);
        expect(await said(page)).toEqual(['six apples']);
    });

    test('rules that already existed still win; reset mid-meal leaves nothing behind', async ({ page }) => {
        const [cow, bottle] = await place(page, [emoji('cow', 0.6, 0.65), emoji('baby bottle', 0.2, 0.3)]);
        await dragOnto(page, bottle, cow);
        await settle(page);
        expect(await names(page)).toEqual(['Milk']);
        const [bear] = await place(page, [emoji('bear', 0.5, 0.35)]);
        const [apple] = await place(page, [emoji('apple', 0.15, 0.85)]);
        await dragOnto(page, apple, bear);
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page);
        expect(await things(page)).toHaveLength(0);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => c.visible && /🍎|🐻/u.test(c.text || '')).length)).toBe(0);
    });
});

test.describe('Feed with two fingers', () => {
    test.use({ hasTouch: true }); // fingers are injected through CDP, which needs a touch context

    test('two animals fed by two fingers at once each keep their own count', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'touch events are made through CDP');
        const [dog, cat, a, b] = await place(page, [emoji('dog', 0.3, 0.7), emoji('cat', 0.7, 0.7),
            emoji('apple', 0.3, 0.25), emoji('banana', 0.7, 0.25)]);
        await waitForMoveReady(page);
        const origin = await canvasPoint(page, 0, 0);
        const pts = [];
        for (const [from, to] of [[a, dog], [b, cat]]) pts.push([await at(page, from), await at(page, to)]);
        const cdp = await page.context().newCDPSession(page);
        const frame = (u) => pts.map(([p, q], id) => ({ id, x: origin.x + p.x + (q.x - p.x) * u, y: origin.y + p.y + (q.y - p.y) * u }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: frame(0) });
        await page.waitForTimeout(150);
        for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: frame(i / 10) });
        await page.waitForTimeout(300);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await settle(page, 1500);
        expect(await names(page)).toEqual(['Cat', 'Dog']);
        expect((await one(page, dog)).fed).toEqual({ food: '🍎', n: 1 });
        expect((await one(page, cat)).fed).toEqual({ food: '🍌', n: 1 });
    });
});
