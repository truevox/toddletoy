import { test, expect } from '@playwright/test';
import {
    collectErrors, skipOnboarding, enterSandbox, startPlaying, tapSpawn, objectCount, sceneSize, spawnForced,
    SANDBOX_CARD,
} from './helpers/app.js';

/** The scrapbook (src/game/scrapbook/): what was made this visit, and nothing about what was not. */

/** Report `n` combinations the way the combining controller does. */
const make = (page, n = 1) => page.evaluate((n) => {
    const s = window.appRoutes.getGameScene();
    const t = s.thingsData;
    const number = (v) => ({ ...t.numbers.find((x) => x.value === v), type: 'number', color: t.colors[v % t.colors.length] });
    const shape = (i, c) => ({ ...t.shapes[i % t.shapes.length], type: 'shape', color: t.colors.find((x) => x.value === c) });
    const cat = { ...s.emojiData.find((e) => e.emoji === '🐱'), type: 'emoji' };
    const letters = [...'CAT'].map((value) => ({ value, type: 'letter', case: 'upper' }));
    const all = [
        { from: [number(2), number(3)], item: number(5) },
        { from: [shape(0, 'Red'), shape(3, 'Blue')], item: shape(3, 'Purple') },
        { from: letters, item: cat },
        ...[4, 5, 6, 7, 8, 9].map((v) => ({ from: [number(v), number(1)], item: number(v + 1) })),
    ];
    all.slice(0, n).forEach((e) => s.events.emit('combined', e));
}, n);

const button = (page) => page.locator('.book-btn');
const book = (page) => page.locator('.book-overlay');
const paused = (page) => page.evaluate(() => window.appRoutes.getGameScene().scene.isPaused());

async function openBook(page) {
    await button(page).click();
    await expect(book(page)).toBeVisible();
}

test.describe('Scrapbook', () => {
    test.beforeEach(async ({ context }) => {
        await skipOnboarding(context);
    });

    test('the button appears under the exit button only after something is made', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await expect(button(page)).toBeHidden();
        await make(page);
        await expect(button(page)).toBeVisible();
        const exit = await page.locator('.parent-exit-btn').boundingBox();
        const mine = await button(page).boundingBox();
        expect(mine.width).toBeGreaterThanOrEqual(44);
        expect(mine.y).toBeGreaterThanOrEqual(exit.y + exit.height);
        expect(Math.abs((mine.x + mine.width) - (exit.x + exit.width))).toBeLessThan(3);
        expect(c.pageErrors).toEqual([]);
    });

    test('objects never sit under the button', async ({ page }) => {
        await enterSandbox(page);
        const { width } = await sceneSize(page);
        // A thing already sitting where the button will appear, and one spawned there afterwards
        await tapSpawn(page, (width - 30) / width, 0.13);
        await make(page);
        const under = () => page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            const b = document.querySelector('.book-btn').getBoundingClientRect();
            return s.objects.filter(o => {
                const r = o.getBounds();
                const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
                return cx > b.left && cy < b.bottom;
            }).length;
        });
        await expect.poll(under).toBe(0);
        // a later thing aimed right at the button is kept clear too
        await spawnForced(page, width - 30, 82, 'shape');
        expect(await objectCount(page)).toBe(2);
        await expect.poll(under).toBe(0);
    });

    test('opening pauses the game without spawning; closing resumes it', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await tapSpawn(page, 0.3, 0.4);
        await make(page);
        await openBook(page);
        await expect.poll(() => paused(page)).toBe(true);
        await expect(page.locator('.book-card')).toHaveCount(1);
        await page.locator('.book-card').click();
        await page.keyboard.press('KeyA'); // the baby keyboard stays out
        expect(await objectCount(page)).toBe(1);

        await page.locator('.book-close').click();
        await expect(book(page)).toHaveCount(0);
        await expect.poll(() => paused(page)).toBe(false);
        expect(await objectCount(page)).toBe(1);
        await tapSpawn(page, 0.6, 0.7);
        expect(c.pageErrors).toEqual([]);
    });

    test('Escape and Back close the book and stay in the toy', async ({ page }) => {
        await enterSandbox(page);
        await make(page);
        await openBook(page);
        await page.keyboard.press('Escape');
        await expect(book(page)).toHaveCount(0);
        await openBook(page);
        await page.goBack();
        await expect(book(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/toy$/);
        await expect.poll(() => paused(page)).toBe(false);
    });

    test('focus moves into the book and returns', async ({ page }) => {
        await enterSandbox(page);
        await make(page);
        await button(page).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('.book-close')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('.book-card')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('.book-close')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button(page)).toBeFocused();
        expect(await objectCount(page)).toBe(0);
    });

    test('leaving the toy closes the book, and the next visit starts with an empty one', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await make(page);
        await openBook(page);
        await page.evaluate(() => window.appRoutes.exitToy());
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        await expect(book(page)).toHaveCount(0);
        await expect(button(page)).toBeHidden();

        await page.locator(SANDBOX_CARD).click();
        await startPlaying(page);
        await expect.poll(() => paused(page)).toBe(false);
        await expect(button(page)).toBeHidden();
        await make(page, 2);
        await openBook(page);
        await expect(page.locator('.book-card')).toHaveCount(2);
        await page.locator('.book-close').click();
        // The close animation removes the overlay asynchronously. Do not tap
        // through its final transition frame on Mobile Chrome.
        await expect(book(page)).toHaveCount(0);
        await expect(button(page)).toBeVisible();
        await expect.poll(() => paused(page)).toBe(false);
        await tapSpawn(page, 0.5, 0.5);
        expect(c.pageErrors).toEqual([]);
    });

    for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1024, 768]]) {
        test(`fits at ${width}x${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await enterSandbox(page);
            await make(page, 9);
            await openBook(page);
            const bad = await page.evaluate(() => {
                const inside = (e) => {
                    const r = e.getBoundingClientRect();
                    return r.left >= 0 && r.right <= window.innerWidth + 0.5;
                };
                const grid = document.querySelector('.book-grid');
                return {
                    sideways: grid.scrollWidth > grid.clientWidth + 1,
                    gridHeight: grid.clientHeight,
                    outside: [...document.querySelectorAll('.book-overlay button')].filter((b) => !inside(b)).length,
                    spilling: [...document.querySelectorAll('.book-card')].filter((c) => c.scrollWidth > c.clientWidth + 1).length,
                };
            });
            expect(bad).toMatchObject({ sideways: false, outside: 0, spilling: 0 });
            expect(bad.gridHeight).toBeGreaterThan(200);
            const close = await page.locator('.book-close').boundingBox();
            expect(close.y + close.height).toBeLessThan(height);
        });
    }
});
