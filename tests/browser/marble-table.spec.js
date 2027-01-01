import {test,expect} from '@playwright/test';
import {collectErrors,gotoSelector,MARBLE_CARD} from './helpers/app.js';

test('Marble Table construction, gravity, rotation, removal and cleanup',async({page})=>{
    const errors=collectErrors(page);await gotoSelector(page);await page.locator(MARBLE_CARD).click();
    const root=page.locator('#marble-table');await expect(root).toBeVisible();await expect(page).toHaveTitle(/Marble Table/);
    await expect(root.locator('.mb-handle[data-kind=ramp]')).toHaveCount(2);
    await root.getByRole('button',{name:'Add ramp',exact:true}).click();
    const angle=await page.evaluate(()=>window.appRoutes.marbleToy.selected.angle);
    await root.getByRole('button',{name:'Rotate selected piece right'}).click();
    expect(await page.evaluate(()=>window.appRoutes.marbleToy.selected.angle)).toBeGreaterThan(angle);
    await root.getByRole('button',{name:'Remove selected object'}).click();
    await expect(root.locator('.mb-handle[data-kind=ramp]')).toHaveCount(2);
    await root.getByRole('button',{name:'Add funnel'}).click();
    await root.getByRole('button',{name:'Add bumper'}).click();
    await root.getByRole('button',{name:'Drop marble'}).click();
    await expect(root.locator('.mb-handle[data-kind=marble]')).toHaveCount(2);
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.marbleToy.world.balls[1].y)).toBeGreaterThan(30);
    await root.getByRole('button',{name:'Reset marble table'}).click();
    await expect(root.locator('.mb-handle')).toHaveCount(5);
    await root.getByRole('button',{name:'Back to toy box'}).click();await expect(root).toBeHidden();
    expect(await page.evaluate(()=>window.appRoutes.marbleToy.raf)).toBeNull();
    await page.locator(MARBLE_CARD).click();await expect(root).toBeVisible();expect(errors.all()).toEqual([]);
});
test('drag a ramp and move it with arrow keys, controls fit phones',async({page})=>{
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);await page.goto('/marble');
        const root=page.locator('#marble-table');await expect(root).toBeVisible();
        await page.evaluate(()=>window.appRoutes.marbleToy.stopLoop());
        const p=root.locator('.mb-handle[data-kind=ramp]').first(),b=await p.boundingBox();
        expect(b.width).toBeGreaterThanOrEqual(44);expect(b.y+b.height).toBeLessThanOrEqual(vp.height+1);
        const before=await page.evaluate(()=>window.appRoutes.marbleToy.world.pieces[0].x);
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
        await page.mouse.move(b.x+b.width/2+30,b.y+b.height/2,{steps:10});await page.mouse.up();
        const after=await page.evaluate(()=>window.appRoutes.marbleToy.world.pieces[0].x);
        expect(after).toBeGreaterThan(before+20);
        await p.focus();await page.keyboard.press('ArrowRight');
        expect(await page.evaluate(()=>window.appRoutes.marbleToy.world.pieces[0].x)).toBeGreaterThan(after);
        expect(await page.evaluate(()=>window.appRoutes.marbleToy.drags.size)).toBe(0);
    }
});
test('two touch contacts hold distinct construction pieces',async({page,context},info)=>{
    test.skip(info.project.name!=='Mobile Chrome','Chromium touch emulation');
    await page.goto('/marble');await expect(page.locator('#marble-table')).toBeVisible();
    await page.evaluate(()=>window.appRoutes.marbleToy.stopLoop());
    const pads=page.locator('.mb-handle[data-kind=ramp]');
    const point=async(i,id)=>{const b=await pads.nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,id};};
    const a=await point(0,1),b=await point(1,2),cdp=await context.newCDPSession(page);
    try{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.marbleToy.drags.size)).toBe(2);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.marbleToy.objects().filter(p=>p.held).length)).toBe(0);
    }finally{await cdp.detach();}
});
