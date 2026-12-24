import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, waitForScene, canvasPoint } from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at } from './helpers/combining.js';
import { waitForMoveReady } from './helpers/scene.js';

/** Feed, pizza and basket, with real pointer input. */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 60 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));
const emoji = (name, fx, fy) => items.emoji(name, fx, fy);

const things = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({
    id: o.id, name: o.itemData.en ?? String(o.itemData.value), x: o.x, y: o.y, made: !!o.made,
    basket: (o.basketItems || []).map((p) => p.item.en ?? String(p.item.value)),
    toppings: (o.pizzaToppings || []).map((p) => p.item.en ?? String(p.item.value)),
    fed: o.fed || null,
})));
const one = async (page, id) => (await things(page)).find((o) => o.id === id);
const names = async (page) => (await things(page)).map((o) => o.name).sort();

/** Every step list asked for, in order. */
const listen = (page) => page.evaluate(() => {
    const sm = window.appRoutes.getGameScene().speechManager;
    window.__said = [];
    const real = sm.speakSteps.bind(sm);
    sm.speakSteps = (obj, steps, options) => { window.__said.push(steps.join(', ')); real(obj, steps, options); };
});
const said = (page) => page.evaluate(() => window.__said);

async function tap(page, id) {
    await waitForMoveReady(page);
    const p = await at(page, id);
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.click(o.x + p.x, o.y + p.y);
}

/** Put a new thing near the top and drop it onto `target`. */
async function give(page, name, target, spot = [0.2, 0.15]) {
    const [id] = await place(page, [emoji(name, ...spot)]);
    await dragOnto(page, id, target);
    await settle(page, 500);
}

const shot = (page, testInfo, name) => (process.env.EVIDENCE
    ? page.screenshot({ path: `docs/evidence/food/${name}-${testInfo.project.name === 'chromium' ? 'tablet' : 'phone'}.png` })
    : null);

let errors;
test.beforeEach(async ({ context, page }, testInfo) => {
    await skipOnboarding(context);
    await seedConfig(context, CONFIG);
    if (testInfo.project.name === 'chromium') await page.setViewportSize({ width: 1024, height: 768 });
    errors = collectErrors(page);
    await enterSandbox(page);
    await listen(page);
});
test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

test.describe('Basket', () => {
    test('takes things, counts them, peeks three, and pours them out again', async ({ page }, testInfo) => {
        const [basket] = await place(page, [emoji('basket', 0.5, 0.55)]);
        for (const name of ['apple', 'duck', 'banana', 'star']) await give(page, name, basket);
        expect(await things(page)).toHaveLength(1);
        expect(await said(page)).toEqual(['one', 'two', 'three', 'four']);
        expect((await one(page, basket)).basket).toEqual(['Apple', 'Duck', 'Banana', 'Star']);
        expect((await one(page, basket)).made).toBe(true);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects[0].attachments.map((a) => a.behind))).toEqual([true, true, true]);
        await shot(page, testInfo, 'basket-full');

        await tap(page, basket);
        await page.waitForTimeout(400);
        await tap(page, basket); // again while it tips: nothing odd
        await shot(page, testInfo, 'basket-tipping');
        await settle(page, 2000);
        expect(await names(page)).toEqual(['Apple', 'Banana', 'Basket', 'Duck', 'Star']);
        expect((await one(page, basket)).basket).toEqual([]);
        const all = await things(page);
        const b = all.find((o) => o.id === basket);
        expect(all.some((o) => o.x < b.x - 40)).toBe(true);
        expect(all.some((o) => o.x > b.x + 40)).toBe(true);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects.find((o) => o.itemData.en === 'Basket').angle)).toBeCloseTo(0, 0);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot().overlaps)).toBe(0);
        await shot(page, testInfo, 'basket-poured');
    });

    test('scoops what it is dropped on, takes letters and numbers, not baskets; the eleventh bounces off', async ({ page }) => {
        test.setTimeout(90000);
        const [basket, dog] = await place(page, [emoji('basket', 0.25, 0.3), emoji('dog', 0.6, 0.65)]);
        await dragOnto(page, basket, dog);
        await settle(page);
        expect((await one(page, basket)).basket).toEqual(['Dog']);
        const [other] = await place(page, [emoji('basket', 0.75, 0.2)]);
        await dragOnto(page, other, basket);
        await settle(page);
        expect(await things(page)).toHaveLength(2);
        for (let i = 0; i < 9; i++) {
            const [id] = await place(page, [items.number(i, 0.15, 0.85)]);
            await dragOnto(page, id, basket);
            await settle(page, 350);
        }
        expect((await one(page, basket)).basket).toHaveLength(10);
        const before = (await things(page)).length;
        const [extra] = await place(page, [emoji('cat', 0.15, 0.85)]);
        await dragOnto(page, extra, basket);
        await settle(page);
        expect((await things(page)).length).toBe(before + 1);
        expect((await one(page, basket)).basket).toHaveLength(10);
        const b = await at(page, basket), c = await at(page, extra);
        expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeGreaterThan(50);
    });

    test('an empty basket taps like anything else', async ({ page }) => {
        const [basket] = await place(page, [emoji('basket', 0.5, 0.5)]);
        await tap(page, basket);
        await settle(page);
        expect(await said(page)).toEqual([]);
        expect(await names(page)).toEqual(['Basket']);
    });

    test('keeps its things over a reload, a rotation and a resize; reset empties everything', async ({ page }) => {
        const [basket] = await place(page, [emoji('basket', 0.5, 0.5)]);
        for (const name of ['apple', 'duck']) await give(page, name, basket);
        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        expect((await one(page, basket)).basket).toEqual(['Apple', 'Duck']);
        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
        await settle(page, 1500);
        expect((await one(page, basket)).basket).toEqual(['Apple', 'Duck']);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects[0].attachments.length)).toBe(2);
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page);
        expect(await things(page)).toHaveLength(0);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => /🧺|🍎|🦆/u.test(c.text || '')).length)).toBe(0);
    });
});
