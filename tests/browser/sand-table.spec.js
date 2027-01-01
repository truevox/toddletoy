import {test,expect} from '@playwright/test';
import {collectErrors} from './helpers/app.js';
const state=page=>page.evaluate(()=>{const t=window.appRoutes.sandToy,w=t.world;return {min:Math.min(...w.heights),max:Math.max(...w.heights),balls:w.balls.map(b=>({...b})),raf:t.raf,visible:t.visible};});
async function open(page){
    await page.goto('/sand');
    await expect(page.locator('#sand-table')).toBeVisible();
    return page.locator('#sand-table');
}
async function stroke(page,board,a,b){
    const r=await board.boundingBox();
    await page.mouse.move(r.x+r.width*a[0],r.y+r.height*a[1]);await page.mouse.down();
    await page.mouse.move(r.x+r.width*b[0],r.y+r.height*b[1],{steps:20});await page.mouse.up();
}
test('draw, pile, smooth, move balls, flatten and reset on actual canvas',async({page})=>{
    const errors=collectErrors(page),root=await open(page),board=root.locator('.sd-board');
    await stroke(page,board,[.2,.4],[.8,.4]);
    expect((await state(page)).min).toBeLessThan(-.3);
    await root.getByRole('button',{name:'Pile up sand'}).click();
    await stroke(page,board,[.2,.65],[.8,.65]);
    expect((await state(page)).max).toBeGreaterThan(.3);
    const before=await state(page);
    await root.getByRole('button',{name:'Smooth sand'}).click();
    await stroke(page,board,[.2,.65],[.8,.65]);
    expect((await state(page)).max).toBeLessThanOrEqual(before.max);
    await root.getByRole('button',{name:'Place or move ball'}).click();
    const r=await board.boundingBox();
    await page.mouse.click(r.x+r.width*.45,r.y+r.height*.57);
    expect((await state(page)).balls).toHaveLength(1);
    await page.waitForTimeout(700);
    const b=(await state(page)).balls[0];
    expect(Math.hypot(b.vx,b.vy)+Math.abs(b.y-r.height*.57)).toBeGreaterThan(2);
    await root.getByRole('button',{name:'Flatten sand'}).click();
    expect((await state(page)).max).toBe(0);expect((await state(page)).min).toBe(0);
    await root.getByRole('button',{name:'Reset sand table'}).click();
    expect((await state(page)).balls).toHaveLength(0);
    await root.getByRole('button',{name:'Back to toy box'}).click();
    await expect(root).toBeHidden();
    expect((await state(page)).raf).toBeNull();
    expect(await page.evaluate(()=>window.appRoutes.sandToy.engine)).toBeNull();
    expect(errors.all()).toEqual([]);
});
test('keyboard terrain tools, responsive board and persistence through resize',async({page})=>{
    await page.setViewportSize({width:393,height:851});
    const root=await open(page),board=root.locator('.sd-board');
    await root.getByRole('button',{name:'Pile up sand'}).click();await board.focus();
    await page.keyboard.press('ArrowRight');await page.keyboard.press('Space');
    expect((await state(page)).max).toBeGreaterThan(.1);
    const before=(await state(page)).max;
    await page.setViewportSize({width:851,height:393});
    await expect.poll(async()=>(await board.boundingBox()).height).toBeGreaterThanOrEqual(150);
    expect((await state(page)).max).toBe(before);
    const r=await board.boundingBox();expect(r.y+r.height).toBeLessThanOrEqual(394);
    for(const b of await root.locator('button').all()){const r=await b.boundingBox();expect(r.height).toBeGreaterThanOrEqual(44);expect(r.width).toBeGreaterThanOrEqual(44);}
});
test('two touch contacts can draw simultaneously and cancel cleanly',async({page},info)=>{
    test.skip(info.project.name==='chromium','mobile touch emulation only');
    const root=await open(page),r=await root.locator('.sd-board').boundingBox();
    const session=await page.context().newCDPSession(page);
    const pts=[{x:r.x+r.width*.25,y:r.y+r.height*.3,id:1},{x:r.x+r.width*.75,y:r.y+r.height*.7,id:2}];
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts.map(p=>({...p,y:p.y+25}))});
    await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.sandToy.pointers.size)).toBe(0);
    const [a,b]=await page.evaluate(()=>{const w=window.appRoutes.sandToy.world;return [w.sample(w.width*.25,w.height*.3),w.sample(w.width*.75,w.height*.7)];});
    expect(a).toBeLessThan(-.1);expect(b).toBeLessThan(-.1);
});
