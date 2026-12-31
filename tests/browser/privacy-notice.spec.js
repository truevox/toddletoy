import {test,expect} from '@playwright/test';
import {skipOnboarding} from './helpers/app.js';
test('standalone privacy review page is readable and does not start the toy or load external resources',async({page})=>{
    const external=[];
    page.on('request',r=>{if(!['localhost','127.0.0.1'].includes(new URL(r.url()).hostname)) external.push(r.url());});
    await page.goto('/privacy.html');
    await expect(page.getByRole('heading',{name:'Privacy notice',exact:true})).toBeVisible();
    await expect(page.getByText('Review draft — web preview only.',{exact:true})).toBeVisible();
    await expect(page.locator('#toy-mode-selector')).toHaveCount(0);
    await expect(page.locator('script')).toHaveCount(0);
    expect(external).toEqual([]);
});
test('parent configuration links to the separate privacy notice',async({page,context})=>{
    await skipOnboarding(context);
    await page.goto('/config');
    const link=page.getByRole('link',{name:'Privacy notice for parents (review draft)'});
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/privacy\.html$/);
    await expect(page.getByRole('heading',{name:'Privacy notice',exact:true})).toBeVisible();
});
test('a controlling service worker does not substitute the toy for the notice',async({page,context})=>{
    await page.goto('/');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:15000});
    await context.setOffline(true);
    await page.goto('/privacy.html');
    await expect(page.getByRole('heading',{name:'Privacy notice',exact:true})).toBeVisible();
});
test.use({serviceWorkers:'allow'});
