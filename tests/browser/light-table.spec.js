import {test,expect} from '@playwright/test';
import {collectErrors,gotoSelector,LIGHT_CARD} from './helpers/app.js';

const sample=async page=>page.evaluate(()=>{
    const t=window.appRoutes.lightToy;
    const x=Math.round(t.canvas.width*.5),y=Math.round(t.canvas.height*.5);
    return Array.from(t.ctx.getImageData(x,y,1,1).data).slice(0,3);
});
const centre=async (page,ids)=>page.evaluate(ids=>{
    const t=window.appRoutes.lightToy;
    for(const p of t.pieces){p.x=ids.includes(p.id)?.5:.12;p.y=ids.includes(p.id)?.5:.12;}
    t.draw();
},ids);

test('real canvas uses additive light and subtractive ideal filters, with opaque shadow',async({page})=>{
    const errors=collectErrors(page);await gotoSelector(page);await page.locator(LIGHT_CARD).click();
    const root=page.locator('#light-table');await expect(root).toBeVisible();await expect(page).toHaveTitle(/Light Table/);
    await centre(page,['red','green']);expect(await sample(page)).toEqual([255,255,0]);
    await centre(page,['red','green','blue']);expect(await sample(page)).toEqual([255,255,255]);
    await root.getByRole('button',{name:'Opaque shadow shape',exact:true}).click();
    expect(await sample(page)).toEqual([24,24,24]);
    await root.getByRole('button',{name:'Color tiles',exact:true}).click();
    await centre(page,['cyan','magenta']);expect(await sample(page)).toEqual([0,0,255]);
    await centre(page,['cyan','magenta','yellow']);expect(await sample(page)).toEqual([0,0,0]);
    await root.getByRole('button',{name:'Reset light table'}).click();
    expect(await page.evaluate(()=>window.appRoutes.lightToy.pieces.map(p=>p.x))).toEqual([.28,.72,.5]);
    await root.getByRole('button',{name:'Back to toy box'}).click();await expect(root).toBeHidden();
    expect(await page.evaluate(()=>window.appRoutes.lightToy.observer)).toBeNull();
    await page.locator(LIGHT_CARD).click();await expect(root).toBeVisible();expect(errors.all()).toEqual([]);
});

test('real pointer drag, keyboard movement, and responsive accessible handles',async({page})=>{
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);await page.goto('/light');const root=page.locator('#light-table');await expect(root).toBeVisible();
        const red=root.locator('[data-piece=red]'),green=root.locator('[data-piece=green]');
        const a=await red.boundingBox(),b=await green.boundingBox();
        expect(a.width).toBeGreaterThanOrEqual(44);expect(a.y+a.height).toBeLessThanOrEqual(vp.height);
        await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.up();
        const state=await page.evaluate(()=>{const t=window.appRoutes.lightToy;return {x:t.pieces[0].x,other:t.pieces[1].x,active:t.drags.size};});
        expect(state.x).toBeCloseTo(state.other,2);expect(state.active).toBe(0);
        await red.focus();await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(()=>window.appRoutes.lightToy.pieces[0].x)).toBeLessThan(state.x);
    }
});

test('simultaneous touch drags cancel without sticky objects',async({page,context},info)=>{
    test.skip(info.project.name!=='Mobile Chrome','Chromium touch emulation');
    await page.goto('/light');await expect(page.locator('#light-table')).toBeVisible();
    const pt=async(id,n)=>{const b=await page.locator('[data-piece='+id+']').boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,id:n};};
    const a=await pt('red',1),b=await pt('green',2);
    const cdp=await context.newCDPSession(page);
    try{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.lightToy.drags.size)).toBe(2);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,x:a.x+25},{...b,x:b.x-25}]});
        const p=await page.evaluate(()=>window.appRoutes.lightToy.pieces.map(p=>p.x));
        expect(p[0]).toBeGreaterThan(.28);expect(p[1]).toBeLessThan(.72);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.lightToy.drags.size)).toBe(0);
    }finally{await cdp.detach();}
});

test('polish: shape changes preserve mixing and prism responds to aim',async({page})=>{
    await page.goto('/light');const root=page.locator('#light-table');await expect(root).toBeVisible();
    await root.getByRole('button',{name:'Change shape'}).click();
    expect(await page.evaluate(()=>window.appRoutes.lightToy.shape)).toBe('square');
    await centre(page,['red','green','blue']);expect(await sample(page)).toEqual([255,255,255]);
    await root.getByRole('button',{name:'Color tiles',exact:true}).click();
    await root.getByRole('button',{name:'Change shape'}).click();
    await centre(page,['cyan','magenta']);expect(await sample(page)).toEqual([0,0,255]);
    await root.getByRole('button',{name:'Prism',exact:true}).click();
    await expect(root.locator('.lt-handle')).toHaveCount(3);
    await expect(root.getByRole('button',{name:'Change shape'})).toBeHidden();
    const pixels=()=>root.locator('canvas').evaluate(c=>{
        const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let red=0,blue=0,hash=0;
        for(let i=0;i<a.length;i+=4){
            if(a[i]>180&&a[i+1]<130&&a[i+2]<130)red++;
            if(a[i+2]>180&&a[i]<130&&a[i+1]>140)blue++;
            hash=(hash*31+a[i]+a[i+1]*3+a[i+2]*7)>>>0;
        }
        return {red,blue,hash};
    });
    const before=await pixels();
    expect(before.red).toBeGreaterThan(0);expect(before.blue).toBeGreaterThan(0);
    const aim=root.locator('[data-piece=aim]');
    await aim.focus();await page.keyboard.press('ArrowUp');
    expect((await pixels()).hash).not.toBe(before.hash);
    await root.getByRole('button',{name:'Reset light table'}).click();
    expect(await page.evaluate(()=>window.appRoutes.lightToy.pieces[1].y)).toBe(.47);
    await root.getByRole('button',{name:'Back to toy box'}).click();await expect(root).toBeHidden();
});
