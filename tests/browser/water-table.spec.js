import {test,expect} from '@playwright/test';
import {collectErrors} from './helpers/app.js';
const state=page=>page.evaluate(()=>{const t=window.appRoutes.waterToy,w=t.world;return {mass:w.mass(),walls:w.wall.reduce((s,v)=>s+v,0),bed:Math.min(...w.bed),floats:w.floats.map(f=>({...f})),raf:t.raf,visible:t.visible};});
async function open(page){await page.goto('/water');const root=page.locator('#water-table');await expect(root).toBeVisible();return root;}
async function stroke(page,board,a,b){
    const r=await board.boundingBox();
    await page.mouse.move(r.x+r.width*a[0],r.y+r.height*a[1]);await page.mouse.down();
    await page.mouse.move(r.x+r.width*b[0],r.y+r.height*b[1],{steps:20});await page.mouse.up();
}
test('pour, dam, channel, float, empty and reset on actual canvas',async({page})=>{
    const errors=collectErrors(page),root=await open(page),board=root.locator('.wt-board');
    await root.getByRole('button',{name:'Build dam'}).click();
    await stroke(page,board,[.02,.5],[.98,.5]);
    const walls=(await state(page)).walls;expect(walls).toBeGreaterThan(30);
    await root.getByRole('button',{name:'Pour water'}).click();
    await stroke(page,board,[.35,.27],[.65,.27]);
    const mass=(await state(page)).mass;expect(mass).toBeGreaterThan(10);
    await root.getByRole('button',{name:'Dig channel or erase dam'}).click();
    await stroke(page,board,[.5,.42],[.5,.59]);
    expect((await state(page)).walls).toBeLessThan(walls);
    expect((await state(page)).bed).toBeLessThan(-.1);
    expect((await state(page)).mass).toBeCloseTo(mass,2);
    const r=await board.boundingBox();
    await root.getByRole('button',{name:'Place or move boat'}).click();
    await page.mouse.click(r.x+r.width*.4,r.y+r.height*.27);
    await root.getByRole('button',{name:'Place or move duck'}).click();
    await page.mouse.click(r.x+r.width*.65,r.y+r.height*.28);
    expect((await state(page)).floats.map(f=>f.kind)).toEqual(['boat','duck']);
    await root.getByRole('button',{name:'Empty water'}).click();
    expect((await state(page)).mass).toBe(0);
    expect((await state(page)).floats).toHaveLength(2);
    await root.getByRole('button',{name:'Reset water table'}).click();
    expect((await state(page)).floats).toHaveLength(0);expect((await state(page)).walls).toBe(0);
    await root.getByRole('button',{name:'Back to toy box'}).click();await expect(root).toBeHidden();
    expect((await state(page)).raf).toBeNull();expect(await page.evaluate(()=>window.appRoutes.waterToy.engine)).toBeNull();
    expect(errors.all()).toEqual([]);
});
test('keyboard pour and responsive board preserve water through resize',async({page})=>{
    const root=await open(page),board=root.locator('.wt-board');await board.focus();
    await page.keyboard.press('ArrowRight');await page.keyboard.press('Space');
    const before=(await state(page)).mass;expect(before).toBeGreaterThan(1);
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);
        await expect.poll(async()=>(await board.boundingBox()).height).toBeGreaterThanOrEqual(150);
        const r=await board.boundingBox();expect(r.y+r.height).toBeLessThanOrEqual(vp.height+1);
        for(const b of await root.locator('button').all()){const r=await b.boundingBox();expect(r.height).toBeGreaterThanOrEqual(44);expect(r.width).toBeGreaterThanOrEqual(44);}
    }
    expect((await state(page)).mass).toBeCloseTo(before,2);
});
test('two fingers pour simultaneously and cancel cleanly',async({page},info)=>{
    test.skip(info.project.name==='chromium','mobile touch only');
    const root=await open(page),r=await root.locator('.wt-board').boundingBox();
    const session=await page.context().newCDPSession(page);
    const pts=[{x:r.x+r.width*.25,y:r.y+r.height*.3,id:1},{x:r.x+r.width*.75,y:r.y+r.height*.7,id:2}];
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.waterToy.pointers.size)).toBe(2);
    await page.waitForTimeout(250);
    await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.waterToy.pointers.size)).toBe(0);
    const [a,b]=await page.evaluate(()=>{const w=window.appRoutes.waterToy.world;return [w.depth[w.cell(w.width*.25,w.height*.3)],w.depth[w.cell(w.width*.75,w.height*.7)]];});
    expect(a).toBeGreaterThan(.01);expect(b).toBeGreaterThan(.01);
});
