import { test, expect } from '@playwright/test';
import { skipOnboarding, gotoSelector, enterConfig, startPlaying } from './helpers/app.js';

test('family discovery is confined to grown-up settings, with no passive family requests', async ({ page, context }) => {
    await skipOnboarding(context);
    const requests = [];
    context.on('request', request => {
        if (new URL(request.url()).hostname === 'bitstreambluffs.com') requests.push(request.url());
    });
    const link = page.locator('a[href="https://bitstreambluffs.com/family/"]');
    await gotoSelector(page);
    await expect(link).toHaveCount(0);
    await enterConfig(page);
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noreferrer/);
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
    await startPlaying(page);
    // ConfigScreen retains its DOM but hides its entire container during play.
    await expect(link).toBeHidden();
    await expect(page.getByRole('link', { name: /explore the Bitstream Family/ })).toHaveCount(0);
    expect(requests).toEqual([]);
    await page.goto('/admin');
    await expect(link).toBeVisible();
    expect(requests).toEqual([]);
});
