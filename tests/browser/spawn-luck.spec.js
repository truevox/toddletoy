import { test, expect } from '@playwright/test';
import { collectErrors, skipOnboarding, enterSandbox } from './helpers/app.js';
import { dragTo, at, settle, place, items } from './helpers/combining.js';
import { tapFreeSpot, flick } from './helpers/scene.js';

/** With default settings and nothing but taps, a child meets a thing that reacts, and can use it. */
const TOYS = ['🍕', '🚀', '🧺'];

const screen = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({
    id: o.id, emoji: o.itemData.emoji || null,
})));

for (const seed of [3, 11]) {
    test(`a plaything turns up within 40 taps and works (seed ${seed})`, async ({ context, page }) => {
        test.setTimeout(120000);
        await skipOnboarding(context);
        await page.addInitScript((seed) => {
            let n = seed * 7919;
            Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
        }, seed);
        const errors = collectErrors(page);
        await enterSandbox(page);

        let toy = null, taps = 0;
        while (!toy && taps < 40) {
            await tapFreeSpot(page);
            taps++;
            toy = (await screen(page)).find((o) => TOYS.includes(o.emoji)) || null;
        }
        expect(toy, `after ${taps} taps`).not.toBeNull();
        await settle(page, 800);

        if (toy.emoji === '🚀') {
            const from = await at(page, toy.id);
            // towards the middle of the screen, so the edge cannot shorten the flick
            await flick(page, from, { x: from.x, y: from.y > 300 ? from.y - 220 : from.y + 220 });
            await expect.poll(() => page.evaluate((id) => {
                const s = window.appRoutes.getGameScene();
                return s.playthings.owns(s.objects.find((o) => o.id === id));
            }, toy.id)).toBe(true);
        } else {
            // Apple is a valid pizza topping and also a valid basket item; don't
            // randomly pick an animal/number and then ask pizza to accept it.
            const spot = await page.evaluate((toyId) => {
                const s = window.appRoutes.getGameScene(), { width, height } = s.debugSnapshot();
                let best = null;
                for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
                    const x = (gx + 0.5) * width / 8, y = (gy + 0.5) * height / 8;
                    const distance = Math.min(...s.objects.map(o => Math.hypot(o.x - x, o.y - y)));
                    if (!best || distance > best.distance) best = { fx: x / width, fy: y / height, distance };
                }
                return best;
            }, toy.id);
            const [partnerId] = await place(page, [items.emoji('apple', spot.fx, spot.fy)]);
            await dragTo(page, partnerId, await at(page, toy.id));
            await expect.poll(() => page.evaluate((id) => {
                const o = window.appRoutes.getGameScene().objects.find((x) => x.id === id);
                return (o?.basketItems?.length || 0) + (o?.pizzaToppings?.length || 0);
            }, toy.id)).toBe(1);
        }
        expect(errors.all()).toEqual([]);
    });
}
