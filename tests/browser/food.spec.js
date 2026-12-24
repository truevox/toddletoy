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

test.describe('Pizza', () => {
    /** Drop a thing on the pizza at an offset from its centre. */
    async function top(page, item, pizza, dx = 0, dy = 0) {
        const [id] = await place(page, [item]);
        const p = await at(page, pizza);
        await dragTo(page, id, { x: p.x + dx, y: p.y + dy });
        await settle(page, 500);
    }

    test('a slice becomes a round pizza with things where they were dropped, and tells them', async ({ page }, testInfo) => {
        const [pizza] = await place(page, [emoji('pizza', 0.5, 0.5)]);
        await top(page, emoji('apple', 0.2, 0.15), pizza, -30, -30);
        await top(page, emoji('duck', 0.2, 0.15), pizza, 35, 0);
        await top(page, emoji('apple', 0.2, 0.15), pizza, -10, 35);
        expect(await things(page)).toHaveLength(1);
        const spots = await page.evaluate(() => window.appRoutes.getGameScene().objects[0].pizzaToppings.map((t) => [t.dx, t.dy]));
        expect(spots[0][0]).toBeLessThan(0);
        expect(spots[1][0]).toBeGreaterThan(0);
        expect(await page.evaluate(() => window.appRoutes.getGameScene().objects[0].alpha)).toBe(0);
        expect((await one(page, pizza)).made).toBe(true);
        // the names sit under the drawn pizza, not across it
        expect(await page.evaluate(() => {
            const o = window.appRoutes.getGameScene().objects[0];
            const disc = o.attachments[0].getBounds();
            return Math.min(...o.allLanguageWords.flatMap((g) => g.words.map((w) => w.getBounds().y))) - (disc.y + disc.height);
        })).toBeGreaterThan(-4);
        await shot(page, testInfo, 'pizza-three');
        await tap(page, pizza);
        await page.waitForTimeout(300);
        expect(await said(page)).toEqual(['two apples, one duck']);
        expect(await things(page)).toHaveLength(1);
    });

    test('anything sticks; the ninth thing sends the oldest sliding off as a real one', async ({ page }, testInfo) => {
        test.setTimeout(120000);
        const [pizza] = await place(page, [emoji('pizza', 0.5, 0.5)]);
        const list = [emoji('apple', 0.2, 0.15), emoji('duck', 0.2, 0.15), emoji('star', 0.2, 0.15),
            items.letter('B', 0.2, 0.15), items.number(3, 0.2, 0.15), items.shape('Heart', 'Red', 0.2, 0.15),
            emoji('cat', 0.2, 0.15), emoji('banana', 0.2, 0.15)];
        for (const item of list) await top(page, item, pizza);
        expect(await things(page)).toHaveLength(1);
        expect((await one(page, pizza)).toppings).toHaveLength(8);
        await shot(page, testInfo, 'pizza-eight');
        await top(page, emoji('dog', 0.2, 0.15), pizza, 20, 20);
        await settle(page);
        const all = await things(page);
        expect(all.map((o) => o.name).sort()).toEqual(['Apple', 'Pizza']);
        expect((await one(page, pizza)).toppings).toHaveLength(8);
        const a = all.find((o) => o.name === 'Apple'), p = all.find((o) => o.name === 'Pizza');
        expect(Math.hypot(a.x - p.x, a.y - p.y)).toBeGreaterThan(100);
    });

    test('a plain slice taps like anything else; toppings survive a reload and a rotation', async ({ page }) => {
        const [pizza] = await place(page, [emoji('pizza', 0.5, 0.5)]);
        await tap(page, pizza);
        await settle(page);
        expect(await said(page)).toEqual([]);
        await top(page, emoji('duck', 0.2, 0.15), pizza);
        await page.reload();
        await waitForScene(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 1);
        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
        await settle(page, 1500);
        expect((await one(page, pizza)).toppings).toEqual(['Duck']);
        const look = await page.evaluate(() => {
            const o = window.appRoutes.getGameScene().objects[0];
            return { alpha: o.alpha, parts: o.attachments.length, pizzas: window.appRoutes.getGameScene().children.list.filter((c) => c.texture?.key?.startsWith('tt-pizza')).length };
        });
        expect(look).toEqual({ alpha: 0, parts: 2, pizzas: 1 });
    });
});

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

const bubbles = (page) => page.evaluate(() => window.appRoutes.getGameScene().playthings.modules
    .find((m) => m.id === 'bubbles').list.map((b) => ({ x: b.x, y: b.y, r: b.r, thing: b.thing?.id || null, growing: b.growing })));

/** Hold on a bare spot until a bubble has been blown, then let go. */
async function blowBubble(page, fx, fy) {
    const { width, height } = await page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot());
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.move(o.x + width * fx, o.y + height * fy);
    await page.mouse.down();
    await page.waitForTimeout(1100);
    await page.mouse.up();
    await page.waitForTimeout(200);
}

async function clickAt(page, p) {
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.click(o.x + p.x, o.y + p.y);
}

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

test.describe('Soak', () => {
    // nothing here has a combining rule with anything else
    const KINDS = ['apple', 'banana', 'cookie', 'duck', 'dog', 'monkey', 'pizza', 'basket', 'star', 'balloon'];

    /** Every thing there is, wherever it is, plus what the display list holds. */
    const census = (page) => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        const inside = s.objects.reduce((n, o) => n + (o.basketItems?.length || 0) + (o.pizzaToppings?.length || 0), 0);
        const shown = s.objects.reduce((n, o) => n + (o.attachments?.length || 0), 0);
        const glyphs = s.children.list.filter((c) => c.active !== false && c.visible && c.alpha > 0 && /\p{Extended_Pictographic}/u.test(c.text || '')).length;
        const discs = s.children.list.filter((c) => c.texture?.key?.startsWith('tt-pizza')).length;
        const topped = s.objects.filter((o) => o.pizzaToppings?.length).length;
        // the glyphs that should be on screen: unhidden objects and everything riding on them
        const want = s.objects.filter((o) => !o.glyphHidden).length +
            s.objects.reduce((n, o) => n + (o.attachments || []).filter((a) => a.go.text).length, 0);
        return { total: s.objects.length + inside, inside, shown, glyphs, want, discs, topped, eaten: window.__eaten, made: window.__made, gone: window.__gone };
    });

    const watchMeals = (page) => page.evaluate((kinds) => {
        // what a press or a bubble makes is one of the same things (letters and numbers would combine)
        const s = window.appRoutes.getGameScene();
        const set = kinds.map((n) => s.emojiData.find((e) => e.en.toLowerCase() === n));
        let next = 0;
        s.selectSpawnType = () => 'emoji';
        s.getRandomEmoji = async () => ({ ...set[next++ % set.length] });
        window.__eaten = window.__eaten || 0;
        window.__made = window.__made || 0;
        window.__gone = window.__gone || 0;
        const bubbles = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'bubbles');
        const rise = bubbles.update;
        bubbles.update = (t, d) => { // what floats off the top is gone, with all that is in it
            const held = bubbles.list.filter((b) => b.thing).map((b) => b.thing);
            const sizes = held.map((o) => 1 + (o.basketItems?.length || 0) + (o.pizzaToppings?.length || 0));
            rise.call(bubbles, t, d);
            const objects = window.appRoutes.getGameScene().objects;
            held.forEach((o, i) => { if (!objects.includes(o)) window.__gone += sizes[i]; });
        };
        const scene = window.appRoutes.getGameScene();
        const spawn = scene.spawnAndAnnounce.bind(scene);
        scene.spawnAndAnnounce = async (...args) => { // a press that missed its target
            const made = await spawn(...args);
            if (made) window.__made++;
            return made;
        };
        const feed = window.appRoutes.getGameScene().playthings.modules.find((m) => m.id === 'feed');
        const real = feed.drop;
        feed.drop = (dragged, target) => {
            const food = /food/.test(String(dragged.itemData.categories)) && !/animals/.test(String(dragged.itemData.categories)) ? dragged : target;
            const size = 1 + (food.pizzaToppings?.length || 0);
            const done = real(dragged, target);
            if (done) window.__eaten += size;
            return done;
        };
    }, KINDS);

    test('150 random things done to food, pizzas, baskets and bubbles lose and double nothing', async ({ page }) => {
        test.setTimeout(900000);
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const pick = (list) => list[Math.floor(rnd() * list.length)];
        await watchMeals(page);
        let placed = 0;
        const add = async (name) => {
            await place(page, [emoji(name, 0.12 + 0.75 * rnd(), 0.18 + 0.65 * rnd())]);
            placed++;
        };
        for (const name of ['basket', 'pizza', 'dog', 'apple', 'duck', 'banana']) await add(name);
        const used = { blown: 0, popped: 0, into: 0 };
        for (let step = 0; step < 150; step++) {
            // bubbles, among everything else: blow one, pop one, put a thing in one
            if (step % 12 === 3) { await blowBubble(page, 0.1 + 0.8 * rnd(), 0.55 + 0.35 * rnd()); used.blown++; continue; }
            if (step % 6 === 5) {
                const list = await bubbles(page);
                if (list.length) {
                    const full = list.filter((b) => b.thing);
                    const target = pick(full.length && rnd() < 0.7 ? full : list);
                    if (target.y > 0) { await clickAt(page, target); used.popped++; }
                    await page.waitForTimeout(200);
                    continue;
                }
            }
            if (step % 9 === 7) {
                const empty = (await bubbles(page)).filter((b) => !b.thing && b.r > 50 && b.y > 120);
                const movers = (await things(page)).filter((o) => o.name === 'Basket' || o.name === 'Pizza');
                if (empty.length && movers.length) {
                    await dragTo(page, pick(movers).id, pick(empty), { steps: 3, hold: 100 });
                    used.into++;
                    await page.waitForTimeout(180);
                    continue;
                }
            }
            const all = await things(page);
            if (all.length < 5 || (all.length < 9 && rnd() < 0.2)) { await add(pick(KINDS)); continue; }
            const size = await page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot());
            const a = pick(all);
            const b = pick(all.filter((o) => o.id !== a.id));
            const what = rnd();
            if (what < 0.65) await dragTo(page, a.id, await at(page, b.id), { steps: 5, hold: 150 });
            else if (what < 0.85) await tap(page, a.id);
            else {
                const to = { x: size.width * (0.1 + 0.8 * rnd()), y: size.height * (0.15 + 0.75 * rnd()) };
                await dragTo(page, a.id, to, { steps: 4, hold: what < 0.93 ? 0 : 150 });
            }
            await page.waitForTimeout(180);
            if (step === 60) {
                const v = page.viewportSize();
                await page.setViewportSize({ width: v.height, height: v.width });
                await settle(page, 1500);
            }
            if (step === 110) {
                await expect.poll(async () => (await bubbles(page)).some((b) => b.thing), { timeout: 40000 }).toBe(false);
                await settle(page, 2000);
                const before = (await census(page)).total;
                await page.reload();
                await waitForScene(page);
                await settle(page, 1000);
                await page.evaluate(() => { window.__eaten = 0; window.__made = 0; window.__gone = 0; });
                await watchMeals(page);
                await listen(page);
                expect((await census(page)).total).toBe(before);
                placed = before;
            }
            if (step % 25 === 24) {
                await settle(page, 2500);
                const c = await census(page);
                expect(c.total + c.eaten + c.gone, `at step ${step}`).toBe(placed + c.made);
                expect(c.glyphs, `glyphs at step ${step}`).toBe(c.want);
                expect(c.discs, `pizzas at step ${step}`).toBe(c.topped);
            }
        }
        await settle(page, 2500);
        const end = await census(page);
        expect(end.total + end.eaten + end.gone).toBe(placed + end.made);
        expect(used.blown, 'bubbles blown').toBeGreaterThan(0);
        expect(used.popped, 'bubbles popped').toBeGreaterThan(0);
        console.log('soak', JSON.stringify({ ...used, ...end }));
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page);
        const clean = await census(page);
        expect([clean.total, clean.shown, clean.glyphs, clean.discs]).toEqual([0, 0, 0, 0]);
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
