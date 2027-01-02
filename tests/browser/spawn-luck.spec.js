import { test, expect } from '@playwright/test';
import { collectErrors, skipOnboarding, enterSandbox } from './helpers/app.js';
import { dragTo, at, settle, place, items } from './helpers/combining.js';
import { tapFreeSpot } from './helpers/scene.js';

/** A deterministic emoji tap produces a real basket, which the child can fill. */
const screen = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({
    id: o.id, emoji: o.itemData.emoji || null,
})));

test('an emoji tap gives a child a basket they can fill', async ({ context, page }) => {
    test.setTimeout(120000);
    await skipOnboarding(context);
    const errors = collectErrors(page);
    await enterSandbox(page);

    // Natural plaything frequency is covered statistically in spawn-luck-sim.test.js.
    // Here, pin only the selection inputs so this E2E test exercises the actual
    // spawn, pointer, offer, release and basket-drop path without a probability gate.
    await page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        s.selectSpawnType = () => 'emoji';
        const rolls = [0.1, 0.8]; // pass the 25% toy share, then choose Basket from [Rocket, Pizza, Basket]
        const getRandomEmoji = s.getRandomEmoji.bind(s);
        s.getRandomEmoji = () => getRandomEmoji(() => rolls.shift() ?? 0.99);
    });

    await tapFreeSpot(page);
    const toy = (await screen(page)).find((o) => o.emoji === '🧺') || null;
    expect(toy, 'the deterministic plaything selection should spawn a Basket').not.toBeNull();
    await settle(page, 800);

    const spot = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene(), { width, height } = s.debugSnapshot();
        let best = null;
        for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
            const x = (gx + 0.5) * width / 8, y = (gy + 0.5) * height / 8;
            const distance = Math.min(...s.objects.map(o => Math.hypot(o.x - x, o.y - y)));
            if (!best || distance > best.distance) best = { fx: x / width, fy: y / height, distance };
        }
        return best;
    });
    const [partnerId] = await place(page, [items.emoji('apple', spot.fx, spot.fy)]);

    // Keep the pointer down until the game confirms both the intended offer and
    // a settled release velocity. SoftPhysics treats a fast release as a throw;
    // its drop ceiling is 600 px/s, so use 500 px/s as a safety margin.
    await dragTo(page, partnerId, await at(page, toy.id), { steps: 24, hold: 0, release: false });
    try {
        await expect.poll(() => page.evaluate(([draggedId, targetId]) => {
            const s = window.appRoutes.getGameScene();
            const dragged = s.objects.find((o) => o.id === draggedId);
            return s.combine.offers.get(dragged)?.target?.id === targetId;
        }, [partnerId, toy.id]), { timeout: 7000 }).toBe(true);
        await expect.poll(() => page.evaluate((id) => {
            const s = window.appRoutes.getGameScene();
            const dragged = s.objects.find((o) => o.id === id);
            const samples = dragged && s.softPhysics.samplesBy.get(dragged);
            if (!samples || samples.n < 2) return Infinity;
            const velocity = {};
            samples.velocity(performance.now(), velocity);
            return Math.hypot(velocity.vx, velocity.vy);
        }, partnerId), { timeout: 7000 }).toBeLessThan(500);
    } finally {
        await page.mouse.up();
    }

    await expect.poll(() => page.evaluate((id) => {
        const o = window.appRoutes.getGameScene().objects.find((x) => x.id === id);
        return o?.basketItems?.length || 0;
    }, toy.id)).toBe(1);
    expect(errors.all()).toEqual([]);
});
