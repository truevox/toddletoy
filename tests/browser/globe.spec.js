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
