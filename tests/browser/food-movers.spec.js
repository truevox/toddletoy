import { test, expect } from '@playwright/test';
import { canvasPoint, enterSandbox } from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at } from './helpers/combining.js';
import { FAKE_SPEECH } from './helpers/fakeSpeech.js';
import { sandbox, emoji, things, one, names, listen, tap, give } from './helpers/food.js';

/** Food and baskets meeting the rocket and the parade. */
sandbox(test);

const state = (page, id) => page.evaluate((id) => {
    const s = window.appRoutes.getGameScene();
    const o = s.objects.find((x) => x.id === id);
    const data = s.playthings.serialize(o) || {};
    return {
        owned: s.playthings.owns(o), visible: o.visible, angle: o.angle, x: o.x, y: o.y,
        flip: o.scaleX < 0, wide: Math.abs(o.scaleX), tall: o.scaleY, rest: o.baseScale || 1, line: data.parade, rocket: data.rocket,
        numeral: (o.attachments || []).map((a) => a.go.text).filter(Boolean).join(''),
        captions: Math.max(0, ...(o.allLanguageWords || []).flatMap((g) => g.words.map((w) => w.alpha))),
    };
}, id);

/** Drop a thing on one that is walking: stay with it, then let go gently. */
async function chase(page, id, targetId) {
    await dragTo(page, id, await at(page, targetId), { release: false });
    const o = await canvasPoint(page, 0, 0);
    for (let i = 0; i < 4; i++) {
        const now = await at(page, targetId);
        await page.mouse.move(o.x + now.x, o.y + now.y, { steps: 2 });
    }
    await page.waitForTimeout(140);
    await page.mouse.up();
}

async function parade(page) {
    const [cat, dog] = await place(page, [emoji('cat', 0.3, 0.3), emoji('dog', 0.55, 0.65)]);
    await dragOnto(page, cat, dog, { side: 'left' });
    await expect.poll(async () => (await state(page, dog)).owned).toBe(true);
    return [cat, dog];
}

test('a name asked for during a countdown is spoken, and the rocket still leaves on time', async ({ page }) => {
    test.setTimeout(90000);
    await page.addInitScript(FAKE_SPEECH);
    await enterSandbox(page); // load again, now with voices
    const [rocket, car] = await place(page, [emoji('rocket', 0.5, 0.65), emoji('car', 0.15, 0.85)]);
    const voiced = () => page.evaluate(() => window.__speech.utterances.map((u) => u.text));

    /** ms from the number landing to the rocket leaving */
    const countdown = async (interrupt) => {
        const [six] = await place(page, [items.number(6, 0.8, 0.2)]);
        await page.evaluate(() => { window.__speech.utterances.length = 0; });
        await dragOnto(page, six, rocket);
        await expect.poll(async () => (await state(page, rocket)).numeral).toBe('6');
        const started = Date.now();
        if (interrupt) await tap(page, car);
        await page.waitForFunction((id) => {
            const o = window.appRoutes.getGameScene().objects.find((x) => x.id === id);
            return !(o.attachments || []).some((a) => a.go.text);
        }, rocket, { timeout: 15000 });
        return Date.now() - started;
    };

    const alone = await countdown(false);
    await expect.poll(async () => (await state(page, rocket)).owned, { timeout: 20000 }).toBe(false);
    const interrupted = await countdown(true);
    const heard = await voiced();
    const name = heard.findIndex((t) => /car/i.test(t));
    expect(name, heard.join()).toBeGreaterThan(-1);
    expect(name, heard.join()).toBeLessThanOrEqual(2); // after the word being said, not after the count
    expect(heard.slice(name + 1).filter((t) => !/coche/i.test(t)), 'only the Spanish name follows').toEqual([]);
    expect(Math.abs(interrupted - alone)).toBeLessThan(900);
});

test('a marching animal can be fed, and the parade goes on', async ({ page }) => {
    const [cat, dog] = await parade(page);
    const before = await state(page, dog);
    const [apple] = await place(page, [emoji('apple', 0.85, 0.15)]);
    await chase(page, apple, dog);
    await expect.poll(async () => (await one(page, dog)).fed).toEqual({ food: '🍎', n: 1 });
    await settle(page, 1600);
    expect(await names(page)).toEqual(['Cat', 'Dog']);
    const after = await state(page, dog);
    expect([after.owned, (await state(page, cat)).owned]).toEqual([true, true]);
    expect(after.line).toEqual(before.line);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(40);
    // the chewing left no squash behind
    await expect.poll(async () => { const s = await state(page, dog); return Math.abs(s.wide / s.tall - 1); }).toBeLessThan(0.02);
    await expect.poll(async () => { const s = await state(page, dog); return Math.abs(s.tall / s.rest - 1); }).toBeLessThan(0.05);
});

test('a marching animal and a counting rocket go in a basket and come out as new', async ({ page }) => {
    test.setTimeout(120000);
    const [, dog] = await parade(page);
    const [basket] = await place(page, [emoji('basket', 0.8, 0.15)]);
    await chase(page, basket, dog);
    await expect.poll(async () => (await one(page, basket)).basket).toEqual(['Dog']);

    // well away from the cat and the basket, or the number may land on one of them
    const [rx, ry] = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene(), { width, height } = s.debugSnapshot();
        const room = ([fx, fy]) => Math.min(...s.objects.map((o) => Math.hypot(o.x - fx * width, o.y - fy * height)));
        return [[0.2, 0.3], [0.2, 0.75], [0.5, 0.3], [0.5, 0.75], [0.8, 0.3], [0.8, 0.75]].sort((a, b) => room(b) - room(a))[0];
    });
    const [rocket] = await place(page, [emoji('rocket', rx, ry)]);
    const [nine] = await place(page, [items.number(9, rx, ry > 0.5 ? 0.15 : 0.85)]);
    await dragOnto(page, nine, rocket);
    await expect.poll(async () => (await state(page, rocket)).owned).toBe(true);
    await dragOnto(page, basket, rocket);
    await expect.poll(async () => (await one(page, basket)).basket).toEqual(['Dog', 'Rocket']);
    await settle(page, 7000); // longer than the count had left: nothing goes off inside
    expect(await names(page)).toEqual(['Basket', 'Cat']);

    await tap(page, basket);
    await settle(page, 2500);
    expect(await names(page)).toEqual(['Basket', 'Cat', 'Dog', 'Rocket']);
    const out = {};
    for (const t of await things(page)) out[t.name] = t.id;
    for (const name of ['Dog', 'Rocket']) {
        const s = await state(page, out[name]);
        expect(s, name).toMatchObject({ owned: false, visible: true, flip: false, captions: 1, numeral: '' });
        expect([s.line, s.rocket], name).toEqual([undefined, undefined]);
        expect(Math.abs(s.angle), name).toBeLessThan(8);
    }

    await listen(page);
    const [two] = await place(page, [items.number(2, 0.5, 0.15)]);
    await dragOnto(page, two, out.Rocket);
    await expect.poll(async () => (await state(page, out.Rocket)).owned).toBe(true);
    await expect.poll(async () => (await state(page, out.Rocket)).owned, { timeout: 20000 }).toBe(false);
    await give(page, 'cow', out.Dog);
    await expect.poll(async () => (await state(page, out.Dog)).owned).toBe(true);
});
