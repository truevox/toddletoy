import {test,expect} from '@playwright/test';
import {collectErrors,gotoSelector,MAGNET_CARD} from './helpers/app.js';

test('Magnet Table opens, adds objects, flips polarity, resets and stops on exit',async({page})=>{
    const errors=collectErrors(page);await gotoSelector(page);await page.locator(MAGNET_CARD).click();
    const root=page.locator('#magnet-table');await expect(root).toBeVisible();
    await expect(page).toHaveTitle(/Magnet Table/);await expect(root.locator('.mg-piece')).toHaveCount(9);
    await root.getByRole('button',{name:'Add magnet',exact:true}).click();
    await expect(root.locator('.mg-piece')).toHaveCount(10);
    const selected=root.locator('.mg-piece[aria-pressed=true]');
    const pole=await selected.getAttribute('data-pole');
    await root.getByRole('button',{name:'Flip selected magnet'}).click();
    await expect(selected).toHaveAttribute('data-pole',pole==='N'?'S':'N');
    await root.getByRole('button',{name:'Add steel disc'}).click();
    await root.getByRole('button',{name:'Add wood disc'}).click();
    await expect(root.locator('.mg-piece')).toHaveCount(12);
    await root.getByRole('button',{name:'Reset magnet table'}).click();
    await expect(root.locator('.mg-piece')).toHaveCount(9);
    await root.getByRole('button',{name:'Back to toy box'}).click();
    await expect(root).toBeHidden();
    expect(await page.evaluate(()=>window.appRoutes.magnetToy.raf)).toBeNull();
    await page.locator(MAGNET_CARD).click();await expect(root).toBeVisible();
    expect(errors.all()).toEqual([]);
});

test('real drag and keyboard movement, accessible controls at phone sizes',async({page})=>{
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);await page.goto('/magnet');
        const root=page.locator('#magnet-table');await expect(root).toBeVisible();
        // Freeze the animation only for deterministic input-coordinate checks.
        await page.evaluate(()=>window.appRoutes.magnetToy.stopLoop());
        const p=root.locator('.mg-piece[data-kind=magnet]').first(),b=await p.boundingBox();
        expect(b.width).toBeGreaterThanOrEqual(44);expect(b.y+b.height).toBeLessThanOrEqual(vp.height+1);
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
        await page.mouse.move(b.x+b.width/2+35,b.y+b.height/2,{steps:8});await page.mouse.up();
        const x=await page.evaluate(()=>window.appRoutes.magnetToy.world.pieces[0].x);
        expect(await page.evaluate(()=>window.appRoutes.magnetToy.drags.size)).toBe(0);
        await p.focus();await page.keyboard.press('ArrowRight');
        expect(await page.evaluate(()=>window.appRoutes.magnetToy.world.pieces[0].x)).toBeGreaterThan(x);
        await expect(root.getByRole('button',{name:'Flip selected magnet'})).toBeEnabled();
    }
});

test('two touch contacts hold different magnets; cancellation releases them',async({page,context},info)=>{
    test.skip(info.project.name!=='Mobile Chrome','Chromium touch emulation');
    await page.goto('/magnet');await expect(page.locator('#magnet-table')).toBeVisible();
    await page.evaluate(()=>window.appRoutes.magnetToy.stopLoop());
    const pts=page.locator('.mg-piece[data-kind=magnet]');
    const point=async(i,id)=>{const b=await pts.nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,id};};
    const a=await point(0,1),b=await point(1,2),cdp=await context.newCDPSession(page);
    try{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.magnetToy.drags.size)).toBe(2);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,x:a.x+20},{...b,x:b.x-20}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.magnetToy.world.pieces.filter(p=>p.held).length)).toBe(0);
    }finally{await cdp.detach();}
});
