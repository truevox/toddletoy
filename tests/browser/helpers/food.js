/** Shared by the food specs (basket, pizza, feed). */
import { expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, canvasPoint } from './app.js';
import { place, items, dragOnto, settle, at } from './combining.js';
import { waitForMoveReady } from './scene.js';

const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 60 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));
export const emoji = (name, fx, fy) => items.emoji(name, fx, fy);

export const things = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({
    id: o.id, name: o.itemData.en ?? String(o.itemData.value), x: o.x, y: o.y, made: !!o.made,
    basket: (o.basketItems || []).map((p) => p.item.en ?? String(p.item.value)),
    toppings: (o.pizzaToppings || []).map((p) => p.item.en ?? String(p.item.value)),
    fed: o.fed || null,
})));
export const one = async (page, id) => (await things(page)).find((o) => o.id === id);
export const names = async (page) => (await things(page)).map((o) => o.name).sort();

/** Every step list asked for, in order. */
export const listen = (page) => page.evaluate(() => {
    const sm = window.appRoutes.getGameScene().speechManager;
    window.__said = [];
    const real = sm.speakSteps.bind(sm);
    sm.speakSteps = (obj, steps, options) => { window.__said.push(steps.join(', ')); real(obj, steps, options); };
});
export const said = (page) => page.evaluate(() => window.__said);

export async function tap(page, id) {
    await waitForMoveReady(page);
    const p = await at(page, id);
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.click(o.x + p.x, o.y + p.y);
}

/** Put a new thing near the top and drop it onto `target`. */
export async function give(page, name, target, spot = [0.2, 0.15]) {
    const [id] = await place(page, [emoji(name, ...spot)]);
    await dragOnto(page, id, target);
    await settle(page, 500);
}

export const shot = (page, testInfo, name) => (process.env.EVIDENCE
    ? page.screenshot({ path: `docs/evidence/food/${name}-${testInfo.project.name === 'chromium' ? 'tablet' : 'phone'}.png` })
    : null);

/** Every food spec starts in a fresh sandbox and ends with a silent console. */
export function sandbox(test) {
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
}

export const bubbles = (page) => page.evaluate(() => window.appRoutes.getGameScene().playthings.modules
    .find((m) => m.id === 'bubbles').list.map((b) => ({ x: b.x, y: b.y, r: b.r, thing: b.thing?.id || null, growing: b.growing })));

/** Hold on a bare spot until a bubble has been blown, then let go. */
export async function blowBubble(page, fx, fy) {
    const { width, height } = await page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot());
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.move(o.x + width * fx, o.y + height * fy);
    await page.mouse.down();
    await page.waitForTimeout(1100);
    await page.mouse.up();
    await page.waitForTimeout(200);
}

export async function clickAt(page, p) {
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.click(o.x + p.x, o.y + p.y);
}

