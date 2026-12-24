import { test, expect } from '@playwright/test';
import {
    collectErrors, skipOnboarding, enterSandbox, startPlaying, tapSpawn, objectCount, sceneSize, spawnForced,
    SANDBOX_CARD,
} from './helpers/app.js';

/**
 * The discovery book (src/game/discovery/). Discoveries are made here the way
 * the combining rules report them: store.add + the scene's 'discovery' event.
 */

/** Discover the first `n` entries of a page (all pages when page is omitted). */
async function discover(page, { bookPage, n = 1 } = {}) {
    return page.evaluate(([bookPage, n]) => {
        const scene = window.appRoutes.getGameScene();
        const made = [];
        for (const p of scene.discoveryBook.book.getPages()) {
            if (bookPage && p.page !== bookPage) continue;
            for (const e of p.entries.slice(0, n)) {
                const { isNew } = scene.discoveries.add(p.page, e.key);
                scene.events.emit('discovery', { page: p.page, key: e.key, isNew, item: e.item });
                made.push(e.key);
            }
        }
        return made;
    }, [bookPage, n]);
}

const button = (page) => page.locator('.book-btn');
const book = (page) => page.locator('.book-overlay');
const paused = (page) => page.evaluate(() => window.appRoutes.getGameScene().scene.isPaused());

async function openBook(page) {
    await button(page).click();
    await expect(book(page)).toBeVisible();
}

test.describe('Discovery book', () => {
    test.beforeEach(async ({ context }) => {
        await skipOnboarding(context);
    });

    test('the button appears under the exit button only after a discovery', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await expect(button(page)).toBeHidden();
        await discover(page, { bookPage: 'numbers' });
        await expect(button(page)).toBeVisible();
        const exit = await page.locator('.parent-exit-btn').boundingBox();
        await page.waitForTimeout(1000); // let the bounce finish before measuring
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
        await discover(page, { bookPage: 'numbers' });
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
        await discover(page, { bookPage: 'numbers' });
        await openBook(page);
        await expect.poll(() => paused(page)).toBe(true);
        await expect(page.locator('.book-tab')).toHaveCount(5);
        await expect(page.locator('.book-card.found')).toHaveCount(1);
        await page.locator('.book-card.found').click();
        await page.locator('.book-card:not(.found)').first().click();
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
        await discover(page);
        await openBook(page);
        await page.keyboard.press('Escape');
        await expect(book(page)).toHaveCount(0);
        await openBook(page);
        await page.goBack();
        await expect(book(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/toy$/);
        await expect.poll(() => paused(page)).toBe(false);
    });

    test('focus moves into the book and returns; tabs work from the keyboard', async ({ page }) => {
        await enterSandbox(page);
        await discover(page);
        await button(page).focus();
        await page.keyboard.press('Enter');
        await expect(book(page)).toBeVisible();
        const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-page'));
        const first = await focused();
        expect(first).toBeTruthy();
        await page.keyboard.press('Home');
        expect(await focused()).toBe('colours');
        await page.keyboard.press('ArrowRight');
        expect(await focused()).toBe('numbers');
        await page.keyboard.press('Escape');
        await expect(button(page)).toBeFocused();
        expect(await objectCount(page)).toBe(0);
    });

    test('leaving the toy with the book open closes it; coming back works', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await discover(page);
        await openBook(page);
        await page.evaluate(() => window.appRoutes.exitToy());
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        await expect(book(page)).toHaveCount(0);
        await expect(button(page)).toBeHidden();

        await page.locator(SANDBOX_CARD).click();
        await startPlaying(page);
        await expect(button(page)).toBeVisible();
        await expect.poll(() => paused(page)).toBe(false);
        await openBook(page);
        await page.locator('.book-close').click();
        await tapSpawn(page, 0.5, 0.5);
        expect(c.pageErrors).toEqual([]);
    });

    for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1024, 768]]) {
        test(`fits at ${width}x${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await enterSandbox(page);
            await discover(page, { n: 3 });
            await openBook(page);
            for (const id of ['colours', 'numbers', 'words', 'letters', 'surprises']) {
                await page.locator(`.book-tab[data-page="${id}"]`).click();
                const bad = await page.evaluate(() => {
                    const inside = (e) => {
                        const r = e.getBoundingClientRect();
                        return r.left >= 0 && r.right <= window.innerWidth + 0.5;
                    };
                    const grid = document.querySelector('.book-grid');
                    return {
                        sideways: grid.scrollWidth > grid.clientWidth + 1,
                        gridHeight: grid.clientHeight,
                        outside: [...document.querySelectorAll('.book-overlay button')].filter(b => !inside(b)).length,
                    };
                });
                expect(bad.sideways, id).toBe(false);
                expect(bad.outside, id).toBe(0);
                expect(bad.gridHeight, id).toBeGreaterThan(200);
            }
            const close = await page.locator('.book-close').boundingBox();
            expect(close.y + close.height).toBeLessThan(height);
        });
    }
});
