import {test,expect} from '@playwright/test';
import {collectErrors} from './helpers/app.js';

const state=page=>page.evaluate(()=>{
    const t=window.appRoutes.machineToy,w=t.world;
    return {parts:w.parts.map(p=>({...p})),links:w.links.map(v=>({...v})),motorOn:w.motorOn,raf:t.raf,visible:t.visible};
});
async function open(page){
    await page.goto('/machine');
    const root=page.locator('#machine-table');
    await expect(root).toBeVisible();
    return root;
}
test('motor drives meshed gears and a belt-driven fan on the actual canvas',async({page})=>{
    const errors=collectErrors(page),root=await open(page),board=root.locator('.mt-board');
    await root.getByRole('button',{name:'Small gear'}).click();
    await board.click({position:{x:100,y:100}});
    const motorSpacing=await page.evaluate(()=>{
        const w=window.appRoutes.machineToy.world;
        return w.gearRadius('motor')+w.gearRadius('smallGear');
    });
    await root.getByRole('button',{name:'Motor',exact:true}).click();
    await board.click({position:{x:100+motorSpacing,y:100}});
    let s=await state(page);
    expect(s.parts.map(p=>p.kind)).toEqual(['smallGear','motor']);
    const motor=s.parts.find(p=>p.kind==='motor'),gear=s.parts.find(p=>p.kind==='smallGear');
    expect(s.links.some(l=>l.kind==='gear'&&[l.a,l.b].includes(motor.id)&&[l.a,l.b].includes(gear.id))).toBe(true);
    await root.getByRole('button',{name:'Start motor'}).click();
    await page.waitForTimeout(300);
    s=await state(page);
    expect(s.motorOn).toBe(true);
    expect(s.parts.find(p=>p.id===motor.id).angle).toBeGreaterThan(0);
    expect(s.parts.find(p=>p.id===gear.id).angle).toBeLessThan(0);

    await root.getByRole('button',{name:'Fan'}).click();
    await board.click({position:{x:340,y:170}});
    await root.getByRole('button',{name:'Connect belt'}).click();
    await board.click({position:{x:135,y:100}});
    await board.click({position:{x:340,y:170}});
    s=await state(page);
    const fan=s.parts.find(p=>p.kind==='fan');
    expect(s.links.some(l=>l.kind==='belt'&&[l.a,l.b].includes(motor.id)&&[l.a,l.b].includes(fan.id))).toBe(true);
    await page.waitForTimeout(300);
    s=await state(page);
    expect(s.parts.find(p=>p.id===fan.id).angle).toBeGreaterThan(0);
    await root.getByRole('button',{name:'Stop motor'}).click();
    expect((await state(page)).motorOn).toBe(false);
    await root.getByRole('button',{name:'Clear all machine parts'}).click();
    expect((await state(page)).parts).toHaveLength(0);
    await root.getByRole('button',{name:'Back to toy box'}).click();
    await expect(root).toBeHidden();
    expect((await state(page)).raf).toBeNull();
    expect(await page.evaluate(()=>window.appRoutes.machineToy.visible)).toBe(false);
    expect(errors.all()).toEqual([]);
});
test('hand crank turns a meshed gear when its handle is dragged',async({page})=>{
    const root=await open(page),board=root.locator('.mt-board');
    await root.getByRole('button',{name:'Hand crank'}).click();
    await board.click({position:{x:120,y:120}});
    const gearSpacing=await page.evaluate(()=>{
        const w=window.appRoutes.machineToy.world;
        return w.gearRadius('crank')+w.gearRadius('smallGear');
    });
    await root.getByRole('button',{name:'Small gear'}).click();
    await board.click({position:{x:120+gearSpacing,y:120}});
    let s=await state(page);
    const crank=s.parts.find(p=>p.kind==='crank'),gear=s.parts.find(p=>p.kind==='smallGear');
    expect(s.links.some(l=>l.kind==='gear')).toBe(true);
    await root.getByRole('button',{name:'Move parts'}).click();
    const box=await board.boundingBox();
    const handle=await page.evaluate(()=>{
        const w=window.appRoutes.machineToy.world,p=w.parts.find(v=>v.kind==='crank');
        return w.crankHandle(p);
    });
    const start={x:box.x+5+handle.x,y:box.y+5+handle.y};
    const end={x:box.x+5+crank.x,y:box.y+5+crank.y+Math.hypot(handle.x-crank.x,handle.y-crank.y)};
    await page.mouse.move(start.x,start.y);await page.mouse.down();
    await page.mouse.move(end.x,end.y,{steps:8});await page.mouse.up();
    s=await state(page);
    expect(s.parts.find(p=>p.id===crank.id).angle).toBeGreaterThan(.8);
    expect(s.parts.find(p=>p.id===gear.id).angle).toBeLessThan(-.8);
});
test('keyboard placement and compact touch layouts remain usable',async({page})=>{
    const root=await open(page),board=root.locator('.mt-board');
    await root.getByRole('button',{name:'Small gear'}).click();
    await board.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('Space');
    expect((await state(page)).parts.map(p=>p.kind)).toEqual(['smallGear']);
    for(const viewport of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(viewport);
        await expect.poll(async()=>(await board.boundingBox()).height).toBeGreaterThanOrEqual(150);
        const r=await board.boundingBox();expect(r.y+r.height).toBeLessThanOrEqual(viewport.height+1);
        for(const b of await root.locator('button').all()){
            const box=await b.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);
        }
    }
});

test('the visible motor housing is also draggable, not just its rotor',async({page})=>{
    const root=await open(page),board=root.locator('.mt-board');
    await root.getByRole('button',{name:'Motor',exact:true}).click();
    await board.click({position:{x:190,y:140}});
    let s=await state(page);
    const motor=s.parts.find(p=>p.kind==='motor');
    expect(motor).toBeTruthy();
    await root.getByRole('button',{name:'Move parts'}).click();
    const box=await board.boundingBox();
    const grabOffset=await page.evaluate(()=>-window.appRoutes.machineToy.world.beltRadius('motor')-10*window.appRoutes.machineToy.world.scale);
    const start={x:box.x+5+motor.x+grabOffset,y:box.y+5+motor.y};
    const end={x:start.x+65,y:start.y+35};
    await page.mouse.move(start.x,start.y);await page.mouse.down();
    await page.mouse.move(end.x,end.y,{steps:8});await page.mouse.up();
    s=await state(page);
    expect(s.parts.find(p=>p.id===motor.id).x).toBeGreaterThan(motor.x+55);
});
