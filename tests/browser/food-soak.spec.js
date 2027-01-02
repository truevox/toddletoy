import { test, expect } from '@playwright/test';
import { waitForScene } from './helpers/app.js';
import { place, items, dragTo, settle, at } from './helpers/combining.js';
import { sandbox, emoji, things, listen, tap, bubbles, blowBubble, clickAt } from './helpers/food.js';

/** A seeded random session: nothing is lost or doubled. */
sandbox(test);

const STEPS = 72, ROTATE = 28, RELOAD = 52, CHECK = 18;

test.describe('Soak', () => {
    // nothing here has a combining rule with anything else
    const KINDS = ['apple', 'banana', 'cookie', 'duck', 'dog', 'monkey', 'pizza', 'basket', 'star', 'balloon', 'rocket', 'cat'];

    /** No rocket counting or flying: its number and flame would still be on screen. */
    const landed = (page) => expect.poll(() => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        return s.objects.filter((o) => o.itemData.en === 'Rocket' && s.playthings.owns(o)).length;
    }), { timeout: 30000 }).toBe(0);
    const walking = (page) => page.evaluate(() => {
        const s = window.appRoutes.getGameScene();
        return s.objects.filter((o) => o.itemData.en !== 'Rocket' && s.playthings.modules.find((m) => m.id === 'parade').owns(o)).length;
    });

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
        // a number counted down is used up; the one given back by a drag is taken away again
        const rocket = scene.playthings.modules.find((m) => m.id === 'rocket');
        const lift = rocket.drop, grab = rocket.dragStart;
        rocket.drop = (dragged, target) => {
            const done = lift(dragged, target);
            if (done) window.__eaten++;
            return done;
        };
        rocket.dragStart = (obj) => {
            const had = new Set(scene.objects);
            grab(obj);
            for (const o of scene.objects.filter((x) => !had.has(x))) scene.removeObject(o);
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

    test('random things done to food, pizzas, baskets, bubbles, rockets and parades lose and double nothing', async ({ page }) => {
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
        const used = { blown: 0, popped: 0, into: 0, dropped: 0, tapped: 0, moved: 0, counted: 0, marched: 0 };
        for (let step = 0; step < STEPS; step++) {
            // bubbles, among everything else: blow one, pop one, put a thing in one
            if (step % 9 === 3) { await blowBubble(page, 0.1 + 0.8 * rnd(), 0.55 + 0.35 * rnd()); used.blown++; continue; }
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
            if (step % 9 === 4) {
                // Opportunistic during the randomized soak; the dedicated Bubbles
                // spec deterministically verifies dropping a thing into an empty bubble.
                const empty = (await bubbles(page)).filter((b) => !b.thing && b.r > 50 && b.y > 120);
                const movers = (await things(page)).filter((o) => o.name === 'Basket' || o.name === 'Pizza');
                if (empty.length && movers.length) {
                    await dragTo(page, pick(movers).id, pick(empty), { steps: 3, hold: 100 });
                    used.into++;
                    await page.waitForTimeout(180);
                    continue;
                }
            }
            // a number onto a rocket (taken back if it missed), and an animal onto an animal
            if (step % 13 === 4) {
                const rocket = (await things(page)).find((o) => o.name === 'Rocket');
                if (!rocket) { await add('rocket'); continue; }
                const [id] = await place(page, [items.number(2 + (step % 3), 0.12 + 0.75 * rnd(), 0.2)]);
                placed++;
                await dragTo(page, id, await at(page, rocket.id), { steps: 5, hold: 150 });
                await page.waitForTimeout(250);
                placed -= await page.evaluate((id) => {
                    const s = window.appRoutes.getGameScene(), o = s.objects.find((x) => x.id === id);
                    if (o) s.removeObject(o);
                    return o ? 1 : 0;
                }, id);
                used.counted++;
                continue;
            }
            if (step % 13 === 9) {
                const zoo = (await things(page)).filter((o) => /^(Dog|Cat|Monkey|Duck)$/.test(o.name));
                if (zoo.length < 2) { await add(pick(['dog', 'cat', 'monkey'])); continue; }
                const a = pick(zoo), b = pick(zoo.filter((o) => o.id !== a.id));
                await dragTo(page, a.id, await at(page, b.id), { steps: 4, hold: 150 });
                await page.waitForTimeout(250);
                if (await walking(page)) used.marched++;
                continue;
            }
            const all = await things(page);
            if (all.length < 5 || (all.length < 9 && rnd() < 0.2)) { await add(pick(KINDS)); continue; }
            const size = await page.evaluate(() => window.appRoutes.getGameScene().debugSnapshot());
            const a = pick(all);
            const b = pick(all.filter((o) => o.id !== a.id));
            const what = rnd();
            if (await page.evaluate((id) => !window.appRoutes.getGameScene().objects.find((x) => x.id === id)?.visible, a.id)) continue; // off in the sky
            if (what < 0.65) { await dragTo(page, a.id, await at(page, b.id), { steps: 5, hold: 150 }); used.dropped++; }
            else if (what < 0.85) { await tap(page, a.id); used.tapped++; }
            else {
                used.moved++;
                const to = { x: size.width * (0.1 + 0.8 * rnd()), y: size.height * (0.15 + 0.75 * rnd()) };
                await dragTo(page, a.id, to, { steps: 4, hold: what < 0.93 ? 0 : 150 });
            }
            await page.waitForTimeout(180);
            if (step === ROTATE) {
                const v = page.viewportSize();
                await page.setViewportSize({ width: v.height, height: v.width });
                await settle(page, 1500);
            }
            if (step === RELOAD) {
                await landed(page);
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
            if (step % CHECK === CHECK - 1) {
                await landed(page);
                await settle(page, 2000);
                const c = await census(page);
                expect(c.total + c.eaten + c.gone, `at step ${step}`).toBe(placed + c.made);
                expect(c.glyphs, `glyphs at step ${step}`).toBe(c.want);
                expect(c.discs, `pizzas at step ${step}`).toBe(c.topped);
            }
        }
        await landed(page);
        await settle(page, 2000);
        const end = await census(page);
        expect(end.total + end.eaten + end.gone).toBe(placed + end.made);
        expect(used.blown, 'bubbles blown').toBeGreaterThan(0);
        expect(used.popped, 'bubbles popped').toBeGreaterThan(0);
        // Empty-bubble drops are asserted deterministically in bubbles.spec.js;
        // this soak records opportunistic `into` events without requiring one to
        // occur under every viewport/timing combination.
        for (const kind of ['dropped', 'tapped', 'moved', 'counted', 'marched']) expect(used[kind], kind).toBeGreaterThan(0);
        console.log('soak', JSON.stringify({ ...used, ...end }));
        await page.evaluate(() => window.appRoutes.getGameScene().resetToyState());
        await settle(page);
        const clean = await census(page);
        expect([clean.total, clean.shown, clean.glyphs, clean.discs]).toEqual([0, 0, 0, 0]);
    });
});
