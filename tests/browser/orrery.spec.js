import { test, expect } from '@playwright/test';
import { skipOnboarding, collectErrors } from './helpers/app.js';

/**
 * Throwing comets and dropping balls in the Solar System, with real pointer
 * input. The toy publishes what is flying as data attributes on its root.
 */
const ROOT = '#orrery-toy';

async function open(page, context) {
    await skipOnboarding(context);
    await page.goto('/orrery');
    await expect(page.locator(`${ROOT} canvas.orr-canvas`)).toBeVisible();
    await page.waitForTimeout(400);
}

async function centre(page, label) {
    const b = await page.locator(`${ROOT} button[aria-label="${label}"]`).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Where the Sun sits in the whole-system view: the middle of the free sky. */
async function sun(page) {
    const vp = page.viewportSize();
    if (vp.width < vp.height) {
        const dock = await page.locator(`${ROOT} .orr-dock`).boundingBox();
        return { x: vp.width / 2, y: 60 + (dock.y - 60) / 2 };
    }
    const side = await page.locator(`${ROOT} .orr-side`).boundingBox();
    const strip = await page.locator(`${ROOT} .orr-strip`).boundingBox();
    return { x: (side.x - 8) / 2, y: (strip.y - 2) / 2 + 6 };
}

/** Half the free sky: about the radius of the whole system on screen. */
async function reach(page) {
    const s = await sun(page);
    const vp = page.viewportSize();
    return Math.min(s.x, vp.width < vp.height ? s.y - 60 : s.y) - 20;
}

/** Drag a tray thing to `from`, then either flick towards `to` or rest there. */
async function throwIt(page, label, from, to = null) {
    const t = await centre(page, label);
    await page.mouse.move(t.x, t.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y, { steps: 6 });
    if (to) {
        // Few, long steps: a headless page is slow to take each one.
        for (let k = 1; k <= 2; k++) {
            await page.mouse.move(from.x + ((to.x - from.x) * k) / 2, from.y + ((to.y - from.y) * k) / 2);
        }
    } else {
        await page.waitForTimeout(200);
    }
    await page.mouse.up();
}

const attr = (page, name) => page.locator(ROOT).getAttribute(name);

test.describe('Solar System comets', () => {
    let errors;
    test.beforeEach(async ({ page, context }) => {
        errors = collectErrors(page);
        await open(page, context);
    });
    test.afterEach(() => expect(errors.all()).toEqual([]));

    test('the tray sits clear of every other control', async ({ page }) => {
        const tray = await page.locator(`${ROOT} .orr-tray`).boundingBox();
        const vp = page.viewportSize();
        expect(tray.x).toBeGreaterThanOrEqual(0);
        expect(tray.y + tray.height).toBeLessThanOrEqual(vp.height);
        const comet = await page.locator(`${ROOT} button[aria-label="Comet"]`).boundingBox();
        expect(Math.min(comet.width, comet.height)).toBeGreaterThanOrEqual(44);
        const others = page.locator(`${ROOT} button:visible:not(.orr-toss)`);
        for (const b of await others.all()) {
            const o = await b.boundingBox();
            const apart = o.x >= tray.x + tray.width || o.x + o.width <= tray.x
                || o.y >= tray.y + tray.height || o.y + o.height <= tray.y;
            expect(apart, await b.getAttribute('aria-label')).toBe(true);
        }
    });

    test('a comet let go without a flick falls into the Sun', async ({ page }) => {
        const s = await sun(page);
        await throwIt(page, 'Comet', { x: s.x + 90, y: s.y });
        await expect.poll(() => attr(page, 'data-comets')).toBe('1');
        await expect.poll(() => attr(page, 'data-comet-end'), { timeout: 12000 }).toBe('sun');
        expect(await attr(page, 'data-comets')).toBe('0');
    });

    test('a hard flick outwards leaves for good', async ({ page }) => {
        const s = await sun(page), r = await reach(page);
        await throwIt(page, 'Comet', { x: s.x + r * 0.55, y: s.y }, { x: s.x + r * 0.95, y: s.y - r * 0.8 });
        await expect.poll(() => attr(page, 'data-comet-end'), { timeout: 20000 }).toBe('left');
    });

    test('a tap only wobbles, and dragging back puts it away', async ({ page }) => {
        const t = await centre(page, 'Comet');
        await page.mouse.click(t.x, t.y);
        await page.mouse.move(t.x, t.y);
        await page.mouse.down();
        await page.mouse.move(t.x + 80, t.y - 80, { steps: 5 });
        await page.mouse.move(t.x + 4, t.y, { steps: 5 });
        await page.mouse.up();
        expect(await attr(page, 'data-comets')).toBe('0');
    });

    test('never more than six flying', async ({ page }) => {
        const s = await sun(page);
        for (let i = 0; i < 9; i++) {
            await throwIt(page, 'Comet', { x: s.x + 80, y: s.y }, { x: s.x + 80, y: s.y - 70 });
        }
        await expect.poll(async () => Number(await attr(page, 'data-comets')), { timeout: 8000 }).toBeLessThanOrEqual(6);
    });

    test('the tray is put away while comparing sizes', async ({ page }) => {
        await page.locator(`${ROOT} button[aria-label="Compare planet sizes"]`).click();
        await expect(page.locator(`${ROOT} .orr-tray`)).toBeHidden();
        await page.locator(`${ROOT} button[aria-label="Compare planet sizes"]`).click();
        await expect(page.locator(`${ROOT} .orr-tray`)).toBeVisible();
    });
});

test.describe('Solar System ball', () => {
    let errors;
    test.beforeEach(async ({ page, context }) => {
        errors = collectErrors(page);
        await open(page, context);
        await page.locator(`${ROOT} button[aria-label="Pause"]`).click();
    });
    test.afterEach(() => expect(errors.all()).toEqual([]));

    /** Go to a planet, then let the ball go just above the middle of the view. */
    async function dropOn(page, name) {
        await page.locator(`${ROOT} button[aria-label="${name}"]`).click();
        await page.waitForTimeout(900); // the camera and the card
        const s = await sun(page);
        await throwIt(page, 'Ball', { x: s.x, y: s.y - 30 });
    }

    const fallTime = async (page) => {
        await expect.poll(() => attr(page, 'data-ball-fall'), { timeout: 12000 }).not.toBe('');
        return Number(await attr(page, 'data-ball-fall'));
    };

    test('falls quickly on Jupiter, in step on Earth and slowly on Mars', async ({ page }) => {
        await dropOn(page, 'Mars');
        expect(await attr(page, 'data-ball-body')).toBe('mars');
        const mars = await fallTime(page);
        await dropOn(page, 'Earth');
        const earth = await fallTime(page);
        await dropOn(page, 'Jupiter');
        const jupiter = await fallTime(page);
        expect(mars).toBeGreaterThan(earth * 1.4);
        expect(jupiter).toBeLessThan(earth * 0.75);
    });

    test('bounces, rests, rolls off and is gone on a rocky world', async ({ page }) => {
        await dropOn(page, 'Earth');
        for (const phase of ['fall', 'rest', 'roll']) {
            await expect.poll(() => attr(page, 'data-ball'), { timeout: 12000, intervals: [50] }).toBe(phase);
        }
        await expect.poll(() => attr(page, 'data-ball'), { timeout: 8000 }).toBe('');
    });

    test('let go near the Sun from the whole-system view, the camera goes there', async ({ page }) => {
        const s = await sun(page);
        await throwIt(page, 'Ball', { x: s.x, y: s.y - 4 });
        expect(await attr(page, 'data-ball-body')).toBe('sun');
        await expect(page.locator(`${ROOT} .orr-card`)).toContainText('Sun');
        await expect.poll(() => attr(page, 'data-ball'), { timeout: 12000 }).toBe('');
    });

    test('let go in empty space it drifts away and nothing is selected', async ({ page }) => {
        const vp = page.viewportSize();
        await throwIt(page, 'Ball', { x: vp.width * 0.06 + 10, y: 120 });
        expect(await attr(page, 'data-ball')).toBe('drift');
        await expect(page.locator(`${ROOT} .orr-card`)).toBeHidden();
        await expect.poll(() => attr(page, 'data-ball'), { timeout: 12000 }).toBe('');
    });

    test('taking the ball back to the tray puts it away', async ({ page }) => {
        const t = await centre(page, 'Ball');
        await page.mouse.move(t.x, t.y);
        await page.mouse.down();
        await page.mouse.move(t.x + 90, t.y - 90, { steps: 5 });
        await page.mouse.move(t.x, t.y, { steps: 5 });
        await page.mouse.up();
        expect(await attr(page, 'data-ball')).toBe('');
        await expect(page.locator(`${ROOT} .orr-card`)).toBeHidden();
    });
});

test('with reduced motion a comet still flies and a ball still falls', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = collectErrors(page);
    await open(page, context);
    const s = await sun(page);
    await throwIt(page, 'Comet', { x: s.x + 90, y: s.y });
    await expect.poll(() => attr(page, 'data-comet-end'), { timeout: 12000 }).toBe('sun');
    await throwIt(page, 'Ball', { x: s.x, y: s.y - 4 });
    await expect.poll(() => attr(page, 'data-ball-fall'), { timeout: 12000 }).not.toBe('');
    expect(errors.all()).toEqual([]);
});
