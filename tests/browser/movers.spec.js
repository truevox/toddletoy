import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, waitForScene } from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at } from './helpers/combining.js';

/** The rocket and the animal parade, with real drags and throws. */
const CONFIG = { advanced: { autoCleanup: { enabled: false }, maxObjects: 60 } };
const notNoise = (list) => list.filter((e) => !/touchcancel event with cancelable=false/.test(e));

const get = (page, id) => page.evaluate((id) => {
    const s = window.appRoutes.getGameScene();
    const o = s.objects.find((x) => x.id === id);
    if (!o) return null;
    const words = (o.allLanguageWords || []).flatMap((g) => g.words);
    return {
        x: o.x, y: o.y, angle: o.angle, visible: o.visible, owned: s.playthings.owns(o), kept: s.playthings.keeps(o),
        captions: words.length ? Math.max(...words.map((w) => w.alpha)) : 0,
        numeral: (o.attachments || []).map((a) => a.go.text).filter(Boolean).join(''),
    };
}, id);
const all = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({ id: o.id, type: o.type, value: o.itemData.value, en: o.itemData.en, x: o.x, y: o.y, made: !!o.made })));
const view = (page) => page.evaluate(() => { const s = window.appRoutes.getGameScene().debugSnapshot(); return { width: s.width, height: s.height }; });
/** Catch it on the way (visible, past x/y): its angle and captions on that frame. */
const inFlight = async (page, id, test) => (await page.waitForFunction(([id, test]) => {
    const o = window.appRoutes.getGameScene().objects.find((x) => x.id === id);
    if (!o.visible || !new Function('o', `return ${test}`)(o)) return null;
    return { angle: o.angle, captions: Math.max(...o.allLanguageWords.flatMap((g) => g.words).map((w) => w.alpha)) };
}, [id, test], { timeout: 8000, polling: 'raf' })).jsonValue();
const spoken = (page) => page.evaluate(() => window.__said.slice());

/** Record every step the toy says (the test browser has no voices). */
const listen = (page) => page.evaluate(() => {
    const m = window.appRoutes.getGameScene().speechManager;
    window.__said = [];
    const original = m.speakSteps.bind(m);
    m.speakSteps = (obj, steps, options = {}) => original(obj, steps, { ...options, onStep: (i) => { window.__said.push(steps[i]); if (options.onStep) options.onStep(i); } });
});

test.describe('Rocket', () => {
    let errors;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        errors = collectErrors(page);
        await enterSandbox(page);
        await listen(page);
    });

    test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

    const rocketAndNumber = (page, n) => place(page, [items.emoji('rocket', 0.45, 0.6), items.number(n, 0.3, 0.2)]);

    test('a number dropped on it is counted down, it takes off and comes back to where it was', async ({ page }) => {
        test.setTimeout(60000);
        const [rocket, three] = await rocketAndNumber(page, 3);
        const home = await at(page, rocket);
        await dragOnto(page, three, rocket);
        await expect.poll(async () => (await get(page, rocket)).numeral, { timeout: 4000 }).toBe('3');
        expect(await all(page)).toHaveLength(1);
        expect(await get(page, rocket)).toMatchObject({ owned: true, kept: true });
        await page.waitForFunction((id) => window.appRoutes.getGameScene().objects.find((o) => o.id === id).attachments?.some((a) => a.go.text === '1'), rocket, { timeout: 8000 });
        const flying = await inFlight(page, rocket, `o.y < ${home.y - 120}`);
        expect(flying.captions).toBe(0);
        expect(flying.angle).toBeCloseTo(-45, 0);
        expect(await spoken(page)).toEqual(['three', 'two', 'one']);
        await expect.poll(async () => (await get(page, rocket)).owned, { timeout: 15000 }).toBe(false);
        const back = await get(page, rocket);
        expect(Math.hypot(back.x - home.x, back.y - home.y)).toBeLessThan(30);
        expect(back).toMatchObject({ visible: true, numeral: '' });
        expect(back.captions).toBe(1);
        expect(Math.abs(back.angle)).toBeLessThan(5);
    });

    test('the rocket dropped on a number works too, 0 goes at once, big numbers start at ten', async ({ page }) => {
        const [zero, rocket] = await place(page, [items.number(0, 0.6, 0.6), items.emoji('rocket', 0.25, 0.2)]);
        await dragOnto(page, rocket, zero);
        await expect.poll(async () => (await get(page, rocket)).y, { timeout: 6000 }).toBeLessThan((await view(page)).height * 0.3);
        expect(await spoken(page)).toEqual([]);
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page, 300);

        const [other, big] = await place(page, [items.emoji('rocket', 0.45, 0.6), items.number(15, 0.3, 0.2)]);
        await dragOnto(page, big, other);
        await expect.poll(async () => (await get(page, other)).numeral, { timeout: 4000 }).toBe('10');
        expect((await spoken(page))[0]).toBe('ten');
    });

    test('another number replaces the count; dragging it away gives the number back', async ({ page }) => {
        const [rocket, nine, four] = await place(page, [items.emoji('rocket', 0.45, 0.7), items.number(9, 0.25, 0.15), items.number(4, 0.7, 0.3)]);
        await dragOnto(page, nine, rocket);
        await expect.poll(async () => (await get(page, rocket)).numeral, { timeout: 4000 }).toBe('9');
        await dragOnto(page, four, rocket);
        await expect.poll(async () => (await get(page, rocket)).numeral, { timeout: 4000 }).toBe('4');
        expect(await all(page)).toHaveLength(1);
        const from = await at(page, rocket);
        const { width } = await view(page);
        await dragTo(page, rocket, { x: width - from.x > from.x ? from.x + 90 : from.x - 90, y: from.y - 120 });
        await settle(page);
        expect(await get(page, rocket)).toMatchObject({ owned: false, numeral: '' });
        const numbers = (await all(page)).filter((o) => o.type === 'number');
        expect(numbers).toHaveLength(1);
        expect(numbers[0].value).toBeLessThanOrEqual(4);
        expect(numbers[0].value).toBeGreaterThanOrEqual(1);
        expect(numbers[0].made).toBe(true);
        await settle(page, 4000);
        expect((await get(page, rocket)).visible).toBe(true);
        expect((await at(page, rocket)).y).toBeGreaterThan(0);
    });

    test('a throw launches it that way with no count, and it returns', async ({ page }) => {
        test.setTimeout(60000);
        const [rocket] = await place(page, [items.emoji('rocket', 0.25, 0.5)]);
        const from = await at(page, rocket);
        await dragTo(page, rocket, { x: from.x + 240, y: from.y }, { steps: 3, hold: 0 });
        const flying = await inFlight(page, rocket, `o.x > ${from.x + 320}`);
        expect(flying.angle).toBeCloseTo(45, 0);
        await expect.poll(async () => (await get(page, rocket)).x, { timeout: 4000 }).toBeGreaterThan((await view(page)).width);
        expect(await spoken(page)).toEqual([]);
        await expect.poll(async () => (await get(page, rocket)).owned, { timeout: 15000 }).toBe(false);
        const back = await get(page, rocket);
        expect(back.x).toBeLessThan((await view(page)).width);
        expect(Math.abs(back.y - from.y)).toBeLessThan(60);
    });

    test('reload, rotation and reset in flight never lose it', async ({ page }) => {
        const [rocket] = await place(page, [items.emoji('rocket', 0.5, 0.6)]);
        const home = await at(page, rocket);
        const zero = async () => {
            const [z] = await place(page, [items.number(0, 0.2, 0.2)]);
            await dragOnto(page, z, rocket);
            await expect.poll(async () => (await get(page, rocket)).owned).toBe(true);
        };
        await zero();
        await settle(page, 1500);
        await page.reload();
        await waitForScene(page);
        await listen(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        let now = await get(page, rocket);
        expect(now).toMatchObject({ owned: false, visible: true });
        expect(Math.hypot(now.x - home.x, now.y - home.y)).toBeLessThan(40);

        await zero();
        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
        await settle(page, 1000);
        await expect.poll(async () => (await get(page, rocket))?.owned, { timeout: 15000 }).toBe(false);
        now = await get(page, rocket);
        const v = await view(page);
        expect(now.visible).toBe(true);
        expect(now.x).toBeGreaterThan(0);
        expect(now.x).toBeLessThan(v.width);
        expect(now.y).toBeLessThan(v.height);
        expect(now.y).toBeGreaterThan(0);

        await zero();
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page, 400);
        expect(await all(page)).toEqual([]);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().children.list.filter((c) => c.type === 'Arc' && c.visible).length)).toBe(0);
    });

    test('muted, the count is still paced', async ({ page }) => {
        await page.evaluate(() => {
            const cm = window.appRoutes.getGameScene().configManager;
            cm.config.speech = { ...cm.config.speech, mute: true };
        });
        const [rocket, two] = await rocketAndNumber(page, 2);
        await dragOnto(page, two, rocket);
        await expect.poll(async () => (await get(page, rocket)).numeral, { timeout: 4000 }).toBe('2');
        await page.waitForFunction((id) => window.appRoutes.getGameScene().objects.find((o) => o.id === id).attachments?.some((a) => a.go.text === '1'), rocket, { timeout: 4000 });
        await expect.poll(async () => (await get(page, rocket)).y, { timeout: 6000 }).toBeLessThan(0);
    });

    test.describe('with reduced motion', () => {
        test.use({ reducedMotion: 'reduce' });
        test('it rises a little, fades, and fades back', async ({ page }) => {
            const [rocket, zero] = await place(page, [items.emoji('rocket', 0.5, 0.6), items.number(0, 0.2, 0.2)]);
            const home = await at(page, rocket);
            await dragOnto(page, zero, rocket);
            await settle(page, 1800);
            expect((await get(page, rocket)).visible).toBe(false);
            expect((await get(page, rocket)).y).toBeGreaterThan(0);
            await expect.poll(async () => (await get(page, rocket)).owned, { timeout: 12000 }).toBe(false);
            expect((await at(page, rocket)).y).toBeCloseTo(home.y, -1);
        });
    });
});
