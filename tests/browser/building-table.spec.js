import {test,expect} from '@playwright/test';
import {collectErrors} from './helpers/app.js';
const snapshot=page=>page.evaluate(()=>{const t=window.appRoutes.buildingToy,w=t.world;return {pieces:w.pieces.map(p=>({id:p.id,kind:p.kind,x:p.body.position.x,y:p.body.position.y,angle:p.body.angle})),held:w.held.size,width:w.width,height:w.height,raf:t.raf};});
async function open(page){
    await page.goto('/building');const root=page.locator('#building-table');await expect(root).toBeVisible();return root;
}
async function drag(page,root,id,x,y){
    const p=(await snapshot(page)).pieces.find(p=>p.id===id),r=await root.locator('.bd-board').boundingBox();
    await page.mouse.move(r.x+4+p.x,r.y+4+p.y);await page.mouse.down();
    await page.mouse.move(r.x+4+x,r.y+4+y,{steps:15});await page.mouse.up();
}
test('actual block stacking, rotation, tumble, reset and lifecycle',async({page})=>{
    const errors=collectErrors(page),root=await open(page);
    const add=root.getByRole('button',{name:'Add block',exact:true});
    await add.click();await expect.poll(async()=> (await snapshot(page)).pieces.length).toBe(1);
    const {width,height}=await snapshot(page);
    await drag(page,root,1,width*.5,height-35);
    await page.waitForTimeout(700);
    await add.click();await drag(page,root,2,width*.5,height-110);
    await expect.poll(async()=>{const [a,b]=(await snapshot(page)).pieces;return Math.abs(a.x-b.x)<12&&b.y<a.y-25;}).toBe(true);
    await page.waitForTimeout(600);
    const old=(await snapshot(page)).pieces[1].angle;
    await root.getByRole('button',{name:'Rotate selected block right'}).click();
    expect(Math.abs((await snapshot(page)).pieces[1].angle-old)).toBeGreaterThan(.08);
    await root.getByRole('button',{name:'Tumble blocks'}).click();
    await root.getByRole('button',{name:'Reset building table'}).click();
    expect((await snapshot(page)).pieces).toHaveLength(0);
    await root.getByRole('button',{name:'Back to toy box'}).click();await expect(root).toBeHidden();
    expect((await snapshot(page)).raf).toBeNull();
    expect(await page.evaluate(()=>window.appRoutes.buildingToy.engine)).toBeNull();
    expect(errors.all()).toEqual([]);
});
test('all five pieces, keyboard positioning and compact orientation',async({page})=>{
    const root=await open(page);
    for(const label of ['Add block','Add beam','Add triangle','Add round block','Add pillar'])await root.getByRole('button',{name:label,exact:true}).click();
    expect((await snapshot(page)).pieces).toHaveLength(5);
    const handle=root.locator('.bd-handle').first();await handle.focus();
    await page.keyboard.press('ArrowRight');
    await root.getByRole('button',{name:'Remove selected block'}).click();
    expect((await snapshot(page)).pieces).toHaveLength(4);
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);
        await expect.poll(async()=> (await root.locator('.bd-board').boundingBox()).height).toBeGreaterThanOrEqual(150);
        const board=await root.locator('.bd-board').boundingBox();expect(board.y+board.height).toBeLessThanOrEqual(vp.height+1);
        for(const b of await root.locator('header button,.bd-tools button').all()){const r=await b.boundingBox();expect(r.width).toBeGreaterThanOrEqual(44);expect(r.height).toBeGreaterThanOrEqual(44);}
    }
});
test('two contacts hold and move separate blocks, cancel releases both',async({page},info)=>{
    test.skip(info.project.name==='chromium','mobile touch only');
    const root=await open(page);
    await root.getByRole('button',{name:'Add block',exact:true}).click();
    await root.getByRole('button',{name:'Add beam',exact:true}).click();
    // Place the two existing bodies apart to isolate the touch interaction.
    await page.evaluate(()=>{const w=window.appRoutes.buildingToy.world;w.place(w.pieces[0],w.width*.25,w.height*.5);w.place(w.pieces[1],w.width*.75,w.height*.5);});
    const r=await root.locator('.bd-board').boundingBox(),s=await snapshot(page);
    const pts=s.pieces.map(p=>({x:r.x+4+p.x,y:r.y+4+p.y,id:p.id}));
    const c=await page.context().newCDPSession(page);
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});
    await expect.poll(async()=> (await snapshot(page)).held).toBe(2);
    await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts.map(p=>({...p,y:p.y-50}))});
    await c.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await expect.poll(async()=> (await snapshot(page)).held).toBe(0);
});
