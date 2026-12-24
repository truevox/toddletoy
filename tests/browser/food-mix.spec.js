import { test, expect } from '@playwright/test';
import { canvasPoint, enterSandbox } from './helpers/app.js';
import { FAKE_SPEECH } from './helpers/fakeSpeech.js';
import { place, dragOnto, dragTo, settle, at } from './helpers/combining.js';
import { waitForMoveReady } from './helpers/scene.js';
import { sandbox, emoji, things, one, names, listen, said, tap, give, bubbles, blowBubble, clickAt } from './helpers/food.js';

/** Food among bubbles, interruptions and reduced motion. */
sandbox(test);

test.describe('In a bubble', () => {
    /** One big empty bubble, held still in the lower middle. */
    async function emptyBubble(page) {
        await blowBubble(page, 0.15, 0.85);
        await page.evaluate(() => {
            const s = window.appRoutes.getGameScene(), m = s.playthings.modules.find((x) => x.id === 'bubbles');
            const { width, height } = s.debugSnapshot();
            for (const b of m.list.filter((x) => x.thing)) b.y = -500; // away with what the hold made
            const empties = m.list.filter((b) => !b.thing);
            const keep = empties[0];
            for (const b of empties.slice(1)) { m.list.splice(m.list.indexOf(b), 1); b.image.destroy(); }
            const r = 1.3 * Math.min(150, Math.max(72, Math.min(width, height) * 0.2));
            Object.assign(keep, { x: width / 2, y: height * 0.68, r, full: r, vx: 0, vy: 0 });
            const update = m.update;
            window.__hold = true;
            m.update = (t, d) => {
                if (window.__hold) for (const b of m.list) { b.age = 0; b.vx = 0; b.vy = 0; }
                update.call(m, t, d);
            };
        });
        await settle(page, 400);
        return (await bubbles(page))[0];
    }

    test('a filled basket goes into a bubble, pops out, and still tips', async ({ page }) => {
        const [basket] = await place(page, [emoji('basket', 0.25, 0.3)]);
        for (const name of ['apple', 'duck']) await give(page, name, basket, [0.75, 0.3]);
        const bubble = await emptyBubble(page);
        await dragTo(page, basket, bubble);
        await expect.poll(async () => (await bubbles(page)).some((b) => b.thing === basket)).toBe(true);
        expect((await one(page, basket)).basket).toEqual(['Apple', 'Duck']);
        await settle(page);
        await clickAt(page, (await bubbles(page)).find((b) => b.thing === basket));
        await settle(page);
        expect((await bubbles(page)).some((b) => b.thing)).toBe(false);
        await tap(page, basket);
        await settle(page, 2000);
        expect(await names(page)).toEqual(['Apple', 'Basket', 'Duck']);
    });

    test('a topped pizza pops out of a bubble with its toppings', async ({ page }) => {
        const [pizza] = await place(page, [emoji('pizza', 0.25, 0.3)]);
        await give(page, 'duck', pizza, [0.75, 0.3]);
        await dragTo(page, pizza, await emptyBubble(page));
        await expect.poll(async () => (await bubbles(page)).some((b) => b.thing === pizza)).toBe(true);
        await settle(page);
        await clickAt(page, (await bubbles(page)).find((b) => b.thing === pizza));
        await settle(page);
        await tap(page, pizza);
        await expect.poll(async () => (await said(page)).at(-1)).toBe('one duck');

    });

    test('a topped pizza that floats away takes its toppings with it', async ({ page }) => {
        const [pizza] = await place(page, [emoji('pizza', 0.25, 0.3)]);
        await give(page, 'duck', pizza, [0.75, 0.3]);
        await dragTo(page, pizza, await emptyBubble(page));
        await expect.poll(async () => (await bubbles(page)).some((b) => b.thing === pizza)).toBe(true);
        await page.evaluate(() => { window.__hold = false; });
        await expect.poll(async () => (await things(page)).length, { timeout: 25000 }).toBe(0);
        await settle(page); // the leaving animation is over
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) =>
            c.texture?.key?.startsWith('tt-pizza') || (c.visible && /🦆|🍕/u.test(c.text || ''))).length)).toBe(0);
    });
});

test.describe('Read aloud', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(FAKE_SPEECH);
        await enterSandbox(page); // load again, now with voices
        await listen(page);
    });
    const voiced = (page) => page.evaluate(() => window.__speech.utterances.map((u) => u.text));

    test('a pizza list is heard, and gives way to the name of another thing', async ({ page }) => {
        const [pizza] = await place(page, [emoji('pizza', 0.5, 0.55)]);
        for (const name of ['apple', 'duck', 'star']) await give(page, name, pizza);
        await page.evaluate(() => { window.__speech.utterances.length = 0; });
        await tap(page, pizza);
        await expect.poll(() => voiced(page), { timeout: 10000 }).toEqual(['one apple', 'one duck', 'one star']);

        await page.waitForTimeout(1500);
        const [car] = await place(page, [emoji('car', 0.15, 0.85)]);
        await page.evaluate(() => { window.__speech.utterances.length = 0; });
        await tap(page, pizza);
        await tap(page, car);
        await page.waitForTimeout(3000);
        const heard = await voiced(page);
        expect(heard[0]).toBe('one apple');
        expect(heard[1]).toMatch(/car/i);
        expect(heard.join()).not.toMatch(/duck|star/);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().speechManager.silentRuns.timers.size)).toBe(0);
    });
});

test.describe('Interrupted', () => {
    const filled = async (page) => {
        const [basket] = await place(page, [emoji('basket', 0.5, 0.55)]);
        for (const name of ['apple', 'duck', 'banana', 'cookie']) await give(page, name, basket);
        return basket;
    };

    test('picking the basket up mid-pour keeps what has not fallen out', async ({ page }) => {
        const basket = await filled(page);
        await waitForMoveReady(page);
        const p = await at(page, basket);
        const o = await canvasPoint(page, 0, 0);
        await page.mouse.click(o.x + p.x, o.y + p.y);
        // straight back on it, with nothing slow in between: the pour takes under a second
        await page.waitForTimeout(250);
        await page.mouse.down();
        await page.mouse.move(o.x + p.x, o.y + p.y - 120, { steps: 3 });
        await page.waitForTimeout(250);
        await page.mouse.up();
        await settle(page, 1500);
        const all = await things(page);
        const inside = all.find((o) => o.id === basket).basket.length;
        expect(inside).toBeGreaterThan(0);
        expect(inside).toBeLessThan(4);
        expect(all.length - 1 + inside).toBe(4);
    });

    test('a rotation mid-pour and mid-meal loses nothing', async ({ page }) => {
        const basket = await filled(page);
        const [dog] = await place(page, [emoji('dog', 0.2, 0.2)]);
        const [pie] = await place(page, [emoji('pie', 0.8, 0.2)]);
        await dragOnto(page, pie, dog);
        await tap(page, basket);
        await page.waitForTimeout(350);
        const v = page.viewportSize();
        await page.setViewportSize({ width: v.height, height: v.width });
        await settle(page, 2000);
        const all = await things(page);
        expect(all.reduce((n, o) => n + 1 + o.basket.length, 0)).toBe(6); // basket, dog, four things
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects.every((o) => Math.abs(o.angle) < 8))).toBe(true);
    });
});

test.describe('Reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('with reduced motion the basket pours and animals eat without swinging or squashing', async ({ page }) => {
        const [basket] = await place(page, [emoji('basket', 0.5, 0.55)]);
        for (const name of ['apple', 'duck', 'banana', 'cookie']) await give(page, name, basket);
        await tap(page, basket);
        await settle(page, 1800);
        expect(await things(page)).toHaveLength(5);
        const [dog] = await place(page, [emoji('dog', 0.5, 0.15)]);
        const [pie] = await place(page, [emoji('pie', 0.85, 0.85)]);
        await dragOnto(page, pie, dog);
        await page.waitForTimeout(220);
        const scale = await page.evaluate(() => { const o = window.appRoutes.getGameScene().objects.find((x) => x.itemData.en === 'Dog'); return o.scaleX / o.scaleY; });
        expect(scale).toBeCloseTo(1, 2);
        await settle(page);
        expect((await said(page)).at(-1)).toBe('one pie');
    });
});
