import { test, expect } from '@playwright/test';
import { gotoSelector, skipOnboarding, collectErrors, SANDBOX_CARD, ORRERY_CARD, GLOBE_CARD, ATOMS_CARD, MUSIC_CARD, LIGHT_CARD, MAGNET_CARD, MARBLE_CARD, SAND_CARD, BUILDING_CARD, WATER_CARD, MACHINE_CARD } from './helpers/app.js';

/**
 * Toy selector (the `/` route): eleven cards, usable on phones, and activatable
 * by pointer and keyboard.
 */
test.describe('Toy selector', () => {
    test.beforeEach(async ({ context }) => {
        await skipOnboarding(context);
    });

    test('shows the heading and twelve toy cards without errors', async ({ page }) => {
        const c = collectErrors(page);
        await gotoSelector(page);
        await expect(page.locator('#toy-mode-selector h1')).toBeVisible();
        await expect(page.locator(SANDBOX_CARD)).toBeVisible();
        await expect(page.locator(ORRERY_CARD)).toBeVisible();
        await expect(page.locator(GLOBE_CARD)).toBeVisible();
        await expect(page.locator(ATOMS_CARD)).toBeVisible();
        await expect(page.locator(MUSIC_CARD)).toBeVisible();
        await expect(page.locator(LIGHT_CARD)).toBeVisible();
        await expect(page.locator(MAGNET_CARD)).toBeVisible();
        await expect(page.locator(MARBLE_CARD)).toBeVisible();
        await expect(page.locator(SAND_CARD)).toBeVisible();
        await expect(page.locator(BUILDING_CARD)).toBeVisible();
        await expect(page.locator(WATER_CARD)).toBeVisible();
        await expect(page.locator(MACHINE_CARD)).toBeVisible();
        expect(c.all()).toEqual([]);
    });

    test('planned Plus tables are temporarily free, with no active payment requirement', async ({page})=>{
        await gotoSelector(page);
        for(const sel of [ORRERY_CARD,ATOMS_CARD,MUSIC_CARD,LIGHT_CARD,MAGNET_CARD,MARBLE_CARD,BUILDING_CARD,WATER_CARD,MACHINE_CARD]){
            await expect(page.locator(sel).locator('.toy-card-status')).toHaveText('Temporarily free');
        }
        for(const sel of [SANDBOX_CARD,GLOBE_CARD,SAND_CARD])await expect(page.locator(sel).locator('.toy-card-status')).toHaveCount(0);
        await expect(page.locator('.toy-preview-note')).toContainText('No payment required');
    });

    test('cards are exposed as focusable buttons', async ({ page }) => {
        await gotoSelector(page);
        for (const sel of [SANDBOX_CARD, ORRERY_CARD, GLOBE_CARD, ATOMS_CARD, MUSIC_CARD, LIGHT_CARD, MAGNET_CARD, MARBLE_CARD, SAND_CARD, BUILDING_CARD, WATER_CARD, MACHINE_CARD]) {
            const card = page.locator(sel);
            await expect(card).toHaveAttribute('role', 'button');
            await expect(card).toHaveAttribute('tabindex', '0');
        }
    });

    for (const [name, viewport] of [
        ['phone portrait 393x851', { width: 393, height: 851 }],
        ['phone landscape 851x393', { width: 851, height: 393 }],
    ]) {
        test.describe(name, () => {
            test.use({ viewport });

            test('heading is visible and the whole page is reachable by scrolling', async ({ page }) => {
                await gotoSelector(page);
                const heading = page.locator('#toy-mode-selector h1');
                // Regression: flex centring pushed the heading above the scroll origin.
                const box = await heading.boundingBox();
                expect(box.y).toBeGreaterThanOrEqual(0);
                expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
                await expect(heading).toBeInViewport();

                const scroller = page.locator('#toy-mode-selector');
                const m = await scroller.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
                await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
                if (m.sh > m.ch) {
                    expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
                }
                // After scrolling to the end the last card is fully on screen.
                const last = await page.locator(MACHINE_CARD).boundingBox();
                expect(last.y + last.height).toBeLessThanOrEqual(viewport.height + 1);
                expect(last.y).toBeGreaterThanOrEqual(0);
                // and back at the top the heading is still reachable.
                await scroller.evaluate((el) => { el.scrollTop = 0; });
                await expect(heading).toBeInViewport();
                // No horizontal page scroll.
                const hs = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
                expect(hs).toBeLessThanOrEqual(1);
            });

            test('first four cards remain on screen without scrolling', async ({ page }) => {
                await gotoSelector(page);
                for (const sel of [SANDBOX_CARD, ORRERY_CARD, GLOBE_CARD, ATOMS_CARD]) {
                    const box = await page.locator(sel).boundingBox();
                    expect(box.y).toBeGreaterThanOrEqual(0);
                    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
                }
                expect(await page.locator('#toy-mode-selector').evaluate(el => el.scrollTop)).toBe(0);
            });

            test('every card is tappable at this size', async ({ page }) => {
                await gotoSelector(page);
                for (const sel of [SANDBOX_CARD, ORRERY_CARD, GLOBE_CARD, ATOMS_CARD, MUSIC_CARD, LIGHT_CARD, MAGNET_CARD, MARBLE_CARD, SAND_CARD, BUILDING_CARD, WATER_CARD, MACHINE_CARD]) {
                    const card = page.locator(sel);
                    await card.scrollIntoViewIfNeeded();
                    const box = await card.boundingBox();
                    expect(box.width).toBeGreaterThanOrEqual(44);
                    expect(box.height).toBeGreaterThanOrEqual(44);
                    expect(box.x).toBeGreaterThanOrEqual(0);
                    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
                }
            });
        });
    }

    const targets = [
        ['Play Table', SANDBOX_CARD, /\/config$/],
        ['Space Table', ORRERY_CARD, /\/orrery$/],
        ['Globe Table', GLOBE_CARD, /\/globe$/],
        ['Atomic Table', ATOMS_CARD, /\/atoms$/],
        ['Music Table', MUSIC_CARD, /\/music$/],
        ['Light Table', LIGHT_CARD, /\/light$/],
        ['Magnet Table', MAGNET_CARD, /\/magnet$/],
        ['Marble Table', MARBLE_CARD, /\/marble$/],
        ['Sand Table', SAND_CARD, /\/sand$/],
        ['Building Table', BUILDING_CARD, /\/building$/],
        ['Water Table', WATER_CARD, /\/water$/],
        ['Machine Table', MACHINE_CARD, /\/machine$/],
    ];
    for (const [name, sel, url] of targets) {
        test(`${name} card activates by click`, async ({ page }) => {
            await gotoSelector(page);
            await page.locator(sel).click();
            await expect(page).toHaveURL(url);
        });

        test(`${name} card activates by Enter key`, async ({ page }) => {
            await gotoSelector(page);
            await page.locator(sel).focus();
            await expect(page.locator(sel)).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(page).toHaveURL(url);
        });
    }

    test('Space also activates a focused card', async ({ page }) => {
        await gotoSelector(page);
        await page.locator(ORRERY_CARD).focus();
        await page.keyboard.press('Space');
        await expect(page).toHaveURL(/\/orrery$/);
    });

    test('Tab reaches the cards in reading order', async ({ page }) => {
        await gotoSelector(page);
        await page.keyboard.press('Tab');
        await expect(page.locator(SANDBOX_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(ORRERY_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(GLOBE_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(ATOMS_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(MUSIC_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(LIGHT_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(MAGNET_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(MARBLE_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(SAND_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(BUILDING_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(WATER_CARD)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator(MACHINE_CARD)).toBeFocused();
    });
});
