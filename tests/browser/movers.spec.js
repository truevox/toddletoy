import { test, expect } from '@playwright/test';
import { collectErrors, seedConfig, skipOnboarding, enterSandbox, waitForScene } from './helpers/app.js';
import { place, items, dragOnto, dragTo, settle, at } from './helpers/combining.js';
import { holdFreeSpot } from './helpers/scene.js';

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
const view = (page) => page.evaluate(() => { const s = window.appRoutes.getGameScene().debugSnapshot(); return { width: s.width, height: s.height }; });
const all = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({ id: o.id, type: o.type, value: o.itemData.value, en: o.itemData.en, x: o.x, y: o.y, made: !!o.made })));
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
        await expect.poll(async () => Math.abs((await get(page, rocket)).angle)).toBeLessThan(5); // after its landing hop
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

const animals = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene();
    return s.objects.map((o) => ({ id: o.id, en: o.itemData.en, x: o.x, y: o.y, owned: s.playthings.owns(o), flip: o.scaleX < 0, angle: o.angle, glyph: o.height,
        captions: Math.max(0, ...(o.allLanguageWords || []).flatMap((g) => g.words.map((w) => w.alpha))), line: s.playthings.serialize(o)?.parade }));
});
const named = async (page, id) => (await animals(page)).find((a) => a.id === id);
/** Names front to back, as the line is kept. */
const order = async (page) => (await animals(page)).filter((a) => a.line).sort((a, b) => a.line.at - b.line.at).map((a) => a.en);
const marching = async (page) => (await animals(page)).filter((a) => a.owned).length;
const stood = (page) => expect.poll(() => marching(page), { timeout: 25000 }).toBe(0);
const overlaps = (page) => page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot().overlaps);

/** Drop one member of a marching line's partner onto it: aim at where it will be. */
async function chase(page, id, targetId, dx = 12) {
    const t = await at(page, targetId);
    await dragTo(page, id, { x: t.x + dx, y: t.y }, { release: false });
    for (let i = 0; i < 3; i++) {
        const now = await at(page, targetId);
        const o = await page.locator('#game-container canvas:not(.tt-backdrop)').boundingBox();
        await page.mouse.move(o.x + now.x + dx, o.y + now.y, { steps: 2 });
    }
    await page.waitForTimeout(150);
    const now = await at(page, targetId);
    const o = await page.locator('#game-container canvas:not(.tt-backdrop)').boundingBox();
    await page.mouse.move(o.x + now.x + dx, o.y + now.y);
    await page.waitForTimeout(140); // still for a moment: a drop, not a throw
    await page.mouse.up();
}

test.describe('Parade', () => {
    let errors;

    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await seedConfig(context, CONFIG);
        errors = collectErrors(page);
        await enterSandbox(page);
        await listen(page);
    });

    test.afterEach(() => { expect(notNoise(errors.all())).toEqual([]); });

    const catAndDog = async (page) => {
        const ids = await place(page, [items.emoji('cat', 0.3, 0.3), items.emoji('dog', 0.55, 0.65), items.emoji('monkey', 0.3, 0.85)]);
        await dragOnto(page, ids[0], ids[1], { side: 'left' });
        await expect.poll(() => marching(page)).toBe(2);
        return ids;
    };

    test('two animals march, call their names from the front, and stop as ordinary things', async ({ page }) => {
        test.setTimeout(60000);
        const [cat, dog] = await catAndDog(page);
        expect(await order(page)).toEqual(['Cat', 'Dog']);
        const start = await named(page, cat);
        await settle(page, 1500);
        const later = await named(page, cat);
        expect(later.x).toBeLessThan(start.x - 30); // walking left
        expect(later.captions).toBe(0);
        expect(later.x).toBeLessThan((await named(page, dog)).x);
        expect(await spoken(page)).toEqual(['cat', 'dog']);
        await stood(page);
        await settle(page);
        expect(await overlaps(page)).toBe(0);
        const still = await animals(page);
        expect(still.every((a) => a.captions === (a.en === 'Monkey' ? a.captions : 1))).toBe(true);
        expect(still.some((a) => a.flip)).toBe(false);
        const before = await at(page, dog);
        await settle(page, 1000);
        expect(await at(page, dog)).toEqual(before);

        // a tap sets them off again, reading the order out
        await page.evaluate(() => { window.__said.length = 0; });
        await dragTo(page, dog, before, { steps: 1, hold: 0 });
        await expect.poll(() => marching(page)).toBe(2);
        await expect.poll(() => spoken(page)).toEqual(['cat', 'dog']);
    });

    test('a third joins the line; dragged out, the line closes up; one left is no parade', async ({ page }) => {
        test.setTimeout(60000);
        const [cat, dog, monkey] = await catAndDog(page);
        await stood(page);
        await settle(page);
        await dragOnto(page, monkey, dog);
        await expect.poll(() => marching(page)).toBe(3);
        expect(await order(page)).toHaveLength(3);
        expect((await order(page))).toContain('Monkey');
        await settle(page, 1500); // the newcomer walks into its place

        const away = async (id) => {
            const v = await view(page), others = (await animals(page)).filter((a) => a.id !== id);
            const spots = [0.2, 0.5, 0.8].flatMap((fx) => [0.2, 0.4, 0.6, 0.8].map((fy) => ({ x: fx * v.width, y: fy * v.height })));
            const room = (p) => Math.min(...others.map((o) => Math.hypot(o.x - p.x, o.y - p.y)));
            await dragTo(page, id, spots.sort((a, b) => room(b) - room(a))[0]);
        };
        await away(dog);
        await expect.poll(() => marching(page)).toBe(2);
        expect((await named(page, dog)).line).toBeUndefined();
        expect((await named(page, dog)).captions).toBe(1);
        await away(cat);
        await expect.poll(() => marching(page)).toBe(0);
        expect((await animals(page)).filter((a) => a.line)).toEqual([]);
        expect((await named(page, monkey)).captions).toBe(1);
        expect(await animals(page)).toHaveLength(3);
    });

    test('dropping on a marching line joins it; reload, rotation and reset lose nothing', async ({ page }) => {
        test.setTimeout(90000);
        const [, dog, monkey] = await catAndDog(page);
        await chase(page, monkey, dog);
        await expect.poll(() => marching(page)).toBe(3);
        const line = await order(page);
        await settle(page, 2500);
        await page.reload();
        await waitForScene(page);
        await listen(page);
        await page.waitForFunction(() => window.appRoutes.getGameScene().objects.length === 3);
        await settle(page);
        expect(await order(page)).toEqual(line);
        expect(await marching(page)).toBe(0);
        const [first] = (await animals(page)).filter((a) => a.line);
        const p = await at(page, first.id);
        await dragTo(page, first.id, p, { steps: 1, hold: 0 });
        await expect.poll(() => marching(page)).toBe(3);

        const size = page.viewportSize();
        await page.setViewportSize({ width: size.height, height: size.width });
        await settle(page, 1500);
        const v = await view(page);
        const turned = await animals(page);
        expect(turned).toHaveLength(3);
        expect(await order(page)).toEqual(line);
        for (const a of turned) {
            expect(a.x).toBeGreaterThan(0); expect(a.x).toBeLessThan(v.width);
            expect(a.y).toBeGreaterThan(0); expect(a.y).toBeLessThan(v.height);
        }

        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page, 300);
        expect(await animals(page)).toEqual([]);
    });

    test('a marching animal can be dropped on by other things, and two lines walk apart', async ({ page }) => {
        const [, dog] = await catAndDog(page);
        expect(await page.evaluate((id) => {
            const p = window.appRoutes.getGameScene().playthings;
            return p.targetable(window.appRoutes.getGameScene().objects.find((o) => o.id === id));
        }, dog)).toBe(true);
        await settle(page, 1000);
        const [pig, cow] = await place(page, [items.emoji('pig', 0.55, 0.85), items.emoji('cow', 0.85, 0.85)]);
        await dragOnto(page, pig, cow, { side: 'left' });
        await expect.poll(() => marching(page)).toBe(4);
        await settle(page, 2000);
        const list = (await animals(page)).filter((a) => a.owned);
        const g = await page.evaluate(() => window.appRoutes.getGameScene().objects[0].height);
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) expect(Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y)).toBeGreaterThan(g * 0.6);
        }
        expect(await animals(page)).toHaveLength(5);
    });

    test.describe('with reduced motion', () => {
        test.use({ reducedMotion: 'reduce' });
        test('a slow walk without bob', async ({ page }) => {
            const [cat] = await catAndDog(page);
            await settle(page, 1500);
            const a = await named(page, cat);
            await settle(page, 1000);
            const b = await named(page, cat);
            const gone = Math.hypot(a.x - b.x, a.y - b.y);
            expect(gone).toBeGreaterThan(10);
            expect(gone).toBeLessThan(a.glyph * 0.7); // half the usual pace, or less
            expect(b.angle).toBe(0);
        });
    });
});

/** A bubble may carry a thing off the top: note it, so that nothing else can go missing unnoticed. */
const noteFloated = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene();
    const original = s.removeObject.bind(s);
    s.removeObject = (o) => {
        if (!o.rebuilding && o.y < 0) {
            const saved = JSON.parse(sessionStorage.getItem('floated') || '[]');
            const item = o.itemData || {};
            saved.push({ id: o.id, label: String(item.en ?? item.value ?? item.emoji ?? item.name ?? '') });
            sessionStorage.setItem('floated', JSON.stringify(saved));
        }
        return original(o);
    };
});

test('a long muddle of rockets, numbers, animals and bubbles loses nothing', async ({ context, page }) => {
    test.setTimeout(240000);
    await skipOnboarding(context);
    await seedConfig(context, CONFIG);
    const errors = collectErrors(page);
    await enterSandbox(page);
    const cast = ['rocket', 'rocket', 'cat', 'dog', 'pig', 'cow', 'duck', 'monkey'];
    await place(page, cast.map((name, i) => items.emoji(name, 0.2 + 0.3 * (i % 3), 0.2 + 0.28 * Math.floor(i / 3))));
    await noteFloated(page);

    let seed = 7; // the same muddle every run
    const rand = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    const box = () => page.locator('#game-container canvas:not(.tt-backdrop)').boundingBox();
    let o = await box();
    let bubbled = 0;
    for (let i = 0; i < 90; i++) {
        const what = rand(24);
        const { width, height, a, b, spot } = await page.evaluate(([ra, rb, rx, ry]) => {
            const s = window.appRoutes.getGameScene(), v = s.debugSnapshot();
            const on = s.objects.filter((obj) => obj.visible && obj.x > 0 && obj.y > 0 &&
                obj.x < v.width && obj.y < v.height && !s.playthings.owns(obj) && !s.combine?.holds(obj));
            const pick = r => {
                const obj = on[r % on.length];
                return obj && { x: obj.x, y: obj.y };
            };
            return {
                width: v.width, height: v.height,
                a: pick(ra), b: pick(rb),
                spot: { x: 20 + (rx / 1000) * (v.width - 40), y: 80 + (ry / 1000) * (v.height - 100) }
            };
        }, [rand(1000), rand(1000), rand(1000), rand(1000)]);
        const go = async (from, to, steps, hold) => {
            await page.mouse.move(o.x + from.x, o.y + from.y);
            await page.mouse.down();
            await page.mouse.move(o.x + to.x, o.y + to.y, { steps });
            if (hold) await page.waitForTimeout(hold);
            await page.mouse.up();
        };
        if (!a || !b) await page.waitForTimeout(500);
        else if (what < 6) await go(a, b, 6, 200);            // drop one on another
        else if (what < 9) await go(a, spot, 6, 200);          // move it away
        else if (what < 11) await go(a, spot, 3, 0);           // throw it
        else if (what < 14) await go(a, a, 1, 0);              // tap it
        else if (what < 17) {                                  // a number turns up (on something, or not)
            if ((await all(page)).filter((x) => x.type === 'number').length < 4) await place(page, [items.number(rand(4), spot.x / width, spot.y / height)]);
        } else if (what < 19) await page.waitForTimeout(1200);
        else if (what < 22) {                                  // hold a verified empty spot until its new thing is bubbled
            await holdFreeSpot(page);
            bubbled++;
        }
        else if (rand(2)) {
            const size = page.viewportSize();
            await page.setViewportSize({ width: size.height, height: size.width });
            await page.waitForTimeout(600);
            o = await box();
        } else {
            await page.waitForTimeout(300);
            await page.reload();
            await waitForScene(page);
            await noteFloated(page);
            await page.waitForTimeout(700);
            o = await box();
        }
    }

    // left alone, everything comes to rest on the screen, and everyone is still here
    await expect.poll(() => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        return s.objects.filter((o) => s.playthings.owns(o)).length;
    }), { timeout: 40000 }).toBe(0);
    await settle(page, 2000);
    expect(bubbled).toBeGreaterThan(0);
    const end = await page.evaluate(() => {
        const s = window.appRoutes.getGameScene(), v = s.debugSnapshot();
        return s.objects.map((o) => ({ label: String(o.itemData?.en ?? o.itemData?.value ?? o.itemData?.emoji ?? ''),
            type: o.type,
            // a topped pizza hides its own slice and is drawn from parts instead
            visible: !!o.pizzaParts?.length || (o.visible && o.alpha > 0.9),
            holds: [...(o.basketItems || []), ...(o.pizzaToppings || [])].map((p) => String(p.item.en ?? p.item.value ?? p.item.emoji ?? '')),
            inside: o.x > 0 && o.y > 0 && o.x < v.width && o.y < v.height }));
    });
    // (a press that just misses a moving animal makes something new: extras are fine, losses are not)
    const floated = await page.evaluate(() => JSON.parse(sessionStorage.getItem('floated') || '[]'));
    // (a missed press can make a pizza or a basket, and what is on or in one is still here)
    const there = [...end.flatMap((x) => [x.label, ...x.holds]), ...floated.map(x => x.label)]
        .filter(Boolean).map((x) => String(x).toLowerCase());
    for (const name of new Set(cast)) {
        expect(there.filter((x) => x === name).length, `${name}: ${JSON.stringify({ end, floated })}`).toBeGreaterThanOrEqual(cast.filter((x) => x === name).length);
    }
    expect(end.filter((x) => !x.visible || !x.inside)).toEqual([]);
    expect(notNoise(errors.all())).toEqual([]);
});
