import { test, expect } from '@playwright/test';
import { skipOnboarding, collectErrors } from './helpers/app.js';

/**
 * The globe's things to play with: the Sun, the animals and the boat.
 * Reduced motion keeps the globe still so positions can be read and pressed.
 */
const root = page => page.locator('#globe-toy');
const point = async (page, attr) => {
    const [x, y] = (await root(page).getAttribute(attr)).split(',').map(Number);
    return { x, y };
};
const drag = async (page, from, to, steps = 12) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps });
    await page.mouse.up();
};
/** Mean brightness of the page in a small square. */
const brightness = async (page, x, y) => {
    const png = await page.screenshot({ clip: { x: x - 8, y: y - 8, width: 16, height: 16 } });
    return page.evaluate(async b64 => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        return sum / (d.length / 4) / 3;
    }, png.toString('base64'));
};

test.beforeEach(async ({ page, context }) => {
    await skipOnboarding(context);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/globe');
    await expect(root(page)).toHaveAttribute('data-sun', /.+/);
});

test.describe('the Sun', () => {
    test('starts clear of the buttons with some night showing', async ({ page }) => {
        const s = await point(page, 'data-sun');
        const z = Number(await root(page).getAttribute('data-sun-z'));
        expect(z).toBeGreaterThan(-0.6);
        expect(z).toBeLessThan(0.5);
        const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [s.x, s.y]);
        expect(top).toBe('gt-main');
    });

    test('follows the finger, turns day to night, and does not turn the globe', async ({ page }) => {
        const c = collectErrors(page);
        const vp = page.viewportSize();
        const lon = await root(page).getAttribute('data-lon');
        const from = await point(page, 'data-sun');
        // a spot of globe well left of centre
        const spot = { x: vp.width * 0.5 - 90, y: vp.height * 0.43 };
        const to = { x: vp.width - 40, y: spot.y };
        await drag(page, from, { x: spot.x, y: spot.y - 90 }); // nearly overhead
        const lit = await brightness(page, spot.x, spot.y);
        await drag(page, await point(page, 'data-sun'), to);
        const dark = await brightness(page, spot.x, spot.y);
        expect(dark).toBeLessThan(lit * 0.82);
        const now = await point(page, 'data-sun');
        expect(Math.hypot(now.x - to.x, now.y - to.y)).toBeLessThan(3);
        await expect(root(page)).toHaveAttribute('data-lon', lon);
        await expect(root(page)).toHaveAttribute('data-selected', '');
        expect(c.all()).toEqual([]);
    });

    test('let go on a button it slides off, still grabbable', async ({ page }) => {
        const back = await page.locator('#globe-toy .gt-back').boundingBox();
        await drag(page, await point(page, 'data-sun'), { x: back.x + back.width / 2, y: back.y + back.height / 2 });
        const s = await point(page, 'data-sun');
        const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [s.x, s.y]);
        expect(top).toBe('gt-main');
    });

    test('one finger holds the Sun while another turns the globe', async ({ page }) => {
        const vp = page.viewportSize();
        const sun = await point(page, 'data-sun');
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        const lon = await root(page).getAttribute('data-lon');
        const a = { x: sun.x, y: sun.y, id: 1 };
        const b = { x: vp.width * 0.6, y: vp.height * 0.45, id: 2 };
        await touch('touchStart', [a]);
        await touch('touchStart', [a, b]);
        for (let i = 1; i <= 8; i++) await touch('touchMove', [{ ...a, y: a.y + i * 6 }, { ...b, x: b.x - i * 10 }]);
        await touch('touchEnd', []);
        await expect(root(page)).not.toHaveAttribute('data-lon', lon);
        const s = await point(page, 'data-sun');
        expect(Math.abs(s.y - (sun.y + 48))).toBeLessThan(12);
    });
});

const animals = async page => Object.fromEntries(
    JSON.parse(await root(page).getAttribute('data-animals')).map(([id, x, y]) => [id, { x, y }]));

test.describe('the animals', () => {
    test('poking one names it, without a country or a passport stamp', async ({ page }) => {
        const c = collectErrors(page);
        const list = await animals(page);
        const id = ['monkey', 'giraffe', 'elephant', 'dolphin'].find(k => list[k]);
        expect(id).toBeTruthy();
        const names = { monkey: 'Monkey', giraffe: 'Giraffe', elephant: 'Elephant', dolphin: 'Dolphin' };
        await page.mouse.click(list[id].x, list[id].y);
        await expect(page.locator('#globe-toy .gt-card.gt-show .gt-name')).toHaveText(names[id]);
        await expect(root(page)).toHaveAttribute('data-selected', '');
        await page.locator('#globe-toy .gt-pass-btn').click();
        await expect(page.locator('#globe-toy .gt-pass .gt-flags span')).toHaveCount(0);
        expect(c.all()).toEqual([]);
    });

    test('a drag that starts on an animal turns the globe', async ({ page }) => {
        const a = Object.values(await animals(page))[0];
        const lon = await root(page).getAttribute('data-lon');
        await drag(page, a, { x: a.x - 90, y: a.y });
        await expect(root(page)).not.toHaveAttribute('data-lon', lon);
        await expect(root(page)).toHaveAttribute('data-poked', '');
    });

    test('animals round the back cannot be poked', async ({ page }) => {
        const list = await animals(page);
        for (const id of ['panda', 'koala', 'kangaroo', 'octopus']) expect(list[id]).toBeUndefined();
    });
});

const boatPos = async page => (await root(page).getAttribute('data-boat-pos')).split(',').map(Number);

test.describe('the little boat', () => {
    test('follows the finger over water and stops at the shore', async ({ page }) => {
        const c = collectErrors(page);
        const [lon0] = await boatPos(page);
        const boat = await point(page, 'data-boat');
        const lon = await root(page).getAttribute('data-lon');
        const africa = (await animals(page)).camel; // the middle of Algeria
        await page.mouse.move(boat.x, boat.y);
        await page.mouse.down();
        await page.mouse.move(africa.x, africa.y, { steps: 3 });
        await page.waitForTimeout(1500);
        await page.mouse.up();
        const [lon1] = await boatPos(page);
        expect(lon1).toBeGreaterThan(lon0 + 10);
        expect(lon1).toBeLessThan(0);
        await expect(root(page)).toHaveAttribute('data-boat-land', '0');
        await expect(root(page)).toHaveAttribute('data-selected', '');
        await expect(root(page)).toHaveAttribute('data-lon', lon); // the drag was the boat's, not the globe's
        expect(c.all()).toEqual([]);
    });

    test('held near the edge, the globe turns to follow it', async ({ page }) => {
        const vp = page.viewportSize();
        const lat0 = Number(await root(page).getAttribute('data-lat'));
        const boat = await point(page, 'data-boat');
        await page.mouse.move(boat.x, boat.y);
        await page.mouse.down();
        // below the globe: open Atlantic nearly all the way south
        await page.mouse.move(vp.width / 2 + 100, vp.height - 3, { steps: 6 });
        await page.waitForTimeout(2500);
        await page.mouse.up();
        expect(Number(await root(page).getAttribute('data-lat'))).toBeLessThan(lat0 - 5);
        await expect(root(page)).toHaveAttribute('data-boat-land', '0');
    });
});

/** Screen point of (lon, lat) for the view at rest (same maths as the toy, written out again). */
async function screenOf(page, lon, lat) {
    const [cx, cy, S] = (await root(page).getAttribute('data-globe')).split(',').map(Number);
    const rad = d => (d * Math.PI) / 180;
    const lat0 = rad(Number(await root(page).getAttribute('data-lat')));
    const dl = rad(lon - Number(await root(page).getAttribute('data-lon')));
    const phi = rad(lat);
    return {
        x: cx + S * Math.cos(phi) * Math.sin(dl),
        y: cy - S * (Math.cos(lat0) * Math.sin(phi) - Math.sin(lat0) * Math.cos(phi) * Math.cos(dl)),
    };
}

test.describe('moving the boat', () => {
    test('a slow little drag moves it a little, and nothing else', async ({ page }) => {
        const [lon0, lat0] = await boatPos(page);
        const view = await root(page).getAttribute('data-lon');
        const boat = await point(page, 'data-boat');
        await page.mouse.move(boat.x, boat.y);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) {
            await page.mouse.move(boat.x + i, boat.y + i);
            await page.waitForTimeout(80);
        }
        await page.mouse.up();
        const [lon1, lat1] = await boatPos(page);
        expect(lon1).toBeGreaterThan(lon0 + 0.5);
        expect(lon1).toBeLessThan(lon0 + 6);
        expect(lat1).toBeLessThan(lat0);
        await expect(root(page)).toHaveAttribute('data-lon', view);
        await expect(root(page)).toHaveAttribute('data-selected', '');
    });

    test('grabbed by the coast of Brazil and let go, it picks no country', async ({ page }) => {
        await drag(page, await point(page, 'data-boat'), await screenOf(page, -48, 1), 4);
        await page.waitForTimeout(200);
        const boat = await point(page, 'data-boat');
        // press on the hull, over the shore side, and let go
        for (const [dx, dy] of [[0, 0], [-12, 8], [10, -12]]) {
            await page.mouse.click(boat.x + dx, boat.y + dy);
            await expect(root(page)).toHaveAttribute('data-selected', '');
        }
        await expect(page.locator('#globe-toy .gt-card.gt-show')).toHaveCount(0);
    });

    test('can be led from the Atlantic round South America to the Pacific', async ({ page }) => {
        test.setTimeout(90000);
        const route = [[-35, 0], [-30, -20], [-45, -42], [-58, -57], [-70, -59], [-82, -55], [-88, -35], [-92, -5]];
        for (const [lon, lat] of route) {
            const left = async () => { const [bl, bt] = await boatPos(page); return Math.hypot(bl - lon, bt - lat); };
            // the boat sails at its own speed, so hold until it is there; the globe may turn under
            // the finger, so aim again if need be
            for (let go = 0; go < 4; go++) {
                if (await left() < 4) break;
                const from = await point(page, 'data-boat'), to = await screenOf(page, lon, lat);
                await page.mouse.move(from.x, from.y);
                await page.mouse.down();
                await page.mouse.move(to.x, to.y, { steps: 3 });
                for (let i = 0; i < 15 && await left() >= 4; i++) await page.waitForTimeout(100);
                await page.mouse.up();
                await page.waitForTimeout(150);
                await expect(root(page)).toHaveAttribute('data-boat-land', '0');
            }
            const [bl, bt] = await boatPos(page);
            expect(Math.hypot(bl - lon, bt - lat), `leg to ${lon},${lat}, boat at ${bl},${bt}`).toBeLessThan(9);
        }
        const [lon, lat] = await boatPos(page);
        expect(lon).toBeLessThan(-80);
        expect(lat).toBeGreaterThan(-15);
    });
});

test('two hundred random gestures: no errors, the boat stays wet, the Sun stays grabbable', async ({ page }) => {
    test.setTimeout(420000);
    const c = collectErrors(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' }); // momentum, flights and wakes too
    const vp = page.viewportSize();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    let seed = Number(process.env.SOAK_SEED) || 20261224;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const onCanvas = p => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className === 'gt-main', [p.x, p.y]);
    const somewhere = async () => {
        for (;;) {
            const p = { x: 4 + rnd() * (vp.width - 8), y: 4 + rnd() * (vp.height - 8) };
            if (await onCanvas(p)) return p;
        }
    };
    const anywhere = () => ({ x: 2 + rnd() * (vp.width - 4), y: 2 + rnd() * (vp.height - 4) });
    const count = {};
    for (let i = 0; i < 200; i++) {
        const kind = ['sun', 'boat', 'animal', 'spin', 'tap', 'pinch', 'zoom'][Math.floor(rnd() * 7)];
        count[kind] = (count[kind] || 0) + 1;
        const steps = 1 + Math.floor(rnd() * 5);
        if (kind === 'sun') await drag(page, await point(page, 'data-sun'), anywhere(), steps);
        else if (kind === 'boat') {
            const boat = await point(page, 'data-boat'); // read once: empty when it is round the back
            if (Number.isFinite(boat.y) && await onCanvas(boat)) await drag(page, boat, anywhere(), steps);
        } else if (kind === 'animal') {
            const list = Object.values(await animals(page));
            const a = list[Math.floor(rnd() * list.length)];
            if (a && await onCanvas(a)) await page.mouse.click(a.x, a.y);
        } else if (kind === 'tap') {
            const p = await somewhere();
            await page.mouse.click(p.x, p.y);
        } else if (kind === 'pinch') {
            const a = await somewhere(), b = await somewhere();
            const at = k => [
                { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, id: 1 },
                { x: b.x - (b.x - a.x) * k, y: b.y - (b.y - a.y) * k, id: 2 },
            ];
            const to = rnd() * 0.6 - 0.3;
            await touch('touchStart', [at(0)[0]]);
            await touch('touchStart', at(0));
            for (let s = 1; s <= 3; s++) await touch('touchMove', at((to * s) / 3));
            await touch('touchEnd', []);
        } else if (kind === 'zoom') {
            const button = page.locator(`#globe-toy button[aria-label="${['Zoom in', 'Zoom out', 'Zoom out all the way'][Math.floor(rnd() * 3)]}"]`);
            // the home button can go between the check and the click
            if (await button.isVisible() && await button.isEnabled()) {
                await button.click({ timeout: 1000 }).catch(e => { if (e.name !== 'TimeoutError') throw e; });
            }
        } else await drag(page, await somewhere(), anywhere(), steps);

        await expect(root(page), `gesture ${i} (${kind})`).toHaveAttribute('data-boat-land', '0');
        await expect.poll(async () => {
            const s = await point(page, 'data-sun');
            const over = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + e.className : 'none'; }, [s.x, s.y]);
            return `${s.x > 0 && s.y > 0 && s.x < vp.width && s.y < vp.height ? '' : 'off screen '}${over}${over === 'CANVAS.gt-main' ? '' : ` at ${s.x},${s.y}`}`;
        }, { message: `Sun hidden after gesture ${i} (${kind})`, timeout: 3000 }).toBe('CANVAS.gt-main');
    }
    expect(Object.keys(count).length).toBe(7);
    // and it still does what it is told (a boat or animal on top wins that spot, so try its edges too)
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(1500);
    const middle = { x: vp.width / 2, y: vp.height / 2 };
    let off = Infinity;
    for (const [dx, dy] of [[0, 0], [0, -24], [24, 0], [-24, 0], [0, 24]]) {
        const s = await point(page, 'data-sun');
        await drag(page, { x: s.x + dx, y: s.y + dy }, middle);
        const now = await point(page, 'data-sun');
        off = Math.hypot(now.x - middle.x, now.y - middle.y);
        if (off < 3) break;
    }
    expect(off).toBeLessThan(3);
    expect(c.all()).toEqual([]);
});

test.describe('holding still, with the globe free to move', () => {
    // no reduced motion: the idle spin and the first-visit hint are both live
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/globe'); // a fresh opening, so the clock starts now
        await expect(root(page)).toHaveAttribute('data-boat', /.+/);
    });

    for (const thing of ['boat', 'sun']) {
        test(`the ${thing} held still for five seconds stays put and no hint comes`, async ({ page }) => {
            const start = await boatPos(page);
            const at = await point(page, `data-${thing}`);
            await page.mouse.move(at.x, at.y);
            await page.mouse.down();
            for (let i = 0; i < 10; i++) {
                await page.waitForTimeout(500);
                await expect(page.locator('#globe-toy .gt-ghost.gt-go')).toHaveCount(0);
            }
            await page.mouse.up();
            const end = await boatPos(page);
            expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeLessThan(1.5);
            await expect(root(page)).toHaveAttribute('data-pulse', '');
            await expect(page.locator('#globe-toy .gt-ghost.gt-go')).toHaveCount(0);
        });
    }
});

test('an animal card puts itself away, like a country card', async ({ page }) => {
    const list = await animals(page);
    const a = list.monkey || Object.values(list)[0];
    await page.mouse.click(a.x, a.y);
    const card = page.locator('#globe-toy .gt-card.gt-show');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveCount(0, { timeout: 16000 });
});
