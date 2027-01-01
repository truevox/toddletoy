import { test, expect } from '@playwright/test';
import { collectErrors, gotoSelector, MUSIC_CARD } from './helpers/app.js';

test('Music Table plays real Web Audio notes, switches instruments and releases audio on exit', async ({page}) => {
    const errors=collectErrors(page);
    await gotoSelector(page);
    await page.locator(MUSIC_CARD).click();
    const root=page.locator('#music-table');
    await expect(root).toBeVisible();
    await expect(page).toHaveTitle(/Music Table/);
    const pads=root.locator('.mt-pad');
    await expect(pads).toHaveCount(8);
    await pads.first().click();
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.engine.voiceCount()),{timeout:2000}).toBeGreaterThan(0);
    await root.getByRole('button',{name:'Bells',exact:true}).click();
    await expect(pads).toHaveCount(8);
    await pads.nth(2).focus();
    await page.keyboard.press('Enter');
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.engine.voiceCount()),{timeout:2000}).toBeGreaterThan(0);
    await root.getByRole('button',{name:'Drums',exact:true}).click();
    await expect(pads).toHaveCount(4);
    await pads.first().click();
    await root.getByRole('button',{name:'Back to toy box'}).click();
    await expect(root).toBeHidden();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.engine)).toBeNull();
    await page.locator(MUSIC_CARD).click();
    await expect(root).toBeVisible();
    expect(errors.all()).toEqual([]);
});

test('sliding across the pads plays different notes; all controls fit at phone sizes', async ({page}) => {
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);
        await page.goto('/music');
        await expect(page.locator('#music-table')).toBeVisible();
        const pads=page.locator('.mt-pad');
        for(const pad of await pads.all()){
            const b=await pad.boundingBox();
            expect(b.width).toBeGreaterThanOrEqual(44);
            expect(b.height).toBeGreaterThanOrEqual(44);
            expect(b.x+b.width).toBeLessThanOrEqual(vp.width+1);
            expect(b.y+b.height).toBeLessThanOrEqual(vp.height+1);
        }
        await pads.first().click(); // unlock audio
        await page.evaluate(()=>{const toy=window.appRoutes.musicToy;window.musicNotes=[];const orig=toy.play.bind(toy);toy.play=p=>{window.musicNotes.push(p.dataset.index);orig(p);};});
        const a=await pads.nth(0).boundingBox(), b=await pads.nth(2).boundingBox();
        await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:14});await page.mouse.up();
        const notes=await page.evaluate(()=>window.musicNotes);
        expect(notes).toContain('0');expect(notes).toContain('2');
        expect(await page.evaluate(()=>window.appRoutes.musicToy.pointers.size)).toBe(0);
    }
});

test('parent mute is respected while visual play continues', async ({page})=>{
    await page.goto('/music');
    await expect(page.locator('#music-table')).toBeVisible();
    await page.evaluate(()=>{window.appRoutes.configManager.getAudioConfig=()=>({mute:true,volume:10});});
    await page.locator('.mt-pad').first().click();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.engine.voiceCount())).toBe(0);
});

test('two real touch contacts can play independently and cancel cleanly', async ({page,context},info)=>{
    test.skip(info.project.name!=='Mobile Chrome','Chromium touch emulation');
    await page.goto('/music');
    await expect(page.locator('#music-table')).toBeVisible();
    const pads=page.locator('.mt-pad');
    await pads.first().tap();
    await page.waitForFunction(()=>window.appRoutes.musicToy.engine?.ctx?.state==='running');
    const point=async (i,id)=>{const b=await pads.nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,id};};
    const a=await point(1,11), b=await point(4,12);
    const session=await context.newCDPSession(page);
    try{
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.pointers.size)).toBe(2);
        expect(await page.evaluate(()=>window.appRoutes.musicToy.engine.voiceCount())).toBeGreaterThanOrEqual(2);
        await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.pointers.size)).toBe(0);
    }finally{await session.detach();}
});

test('polished instrument shapes, loop playback and cleanup',async({page})=>{
    await page.goto('/music');const root=page.locator('#music-table');await expect(root).toBeVisible();
    const pads=root.locator('.mt-pad');
    await root.getByRole('button',{name:'Piano',exact:true}).click();
    await expect(pads).toHaveCount(8);
    await expect(root.locator('.mt-pads')).toHaveAttribute('data-bank','piano');
    await root.getByRole('button',{name:'Repeat your notes'}).click();
    await pads.first().click();
    await page.waitForFunction(()=>window.appRoutes.musicToy.engine?.ctx?.state==='running');
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.loop.slots.some(s=>s.size>0))).toBe(true);
    await expect.poll(()=>page.evaluate(()=>window.appRoutes.musicToy.engine.hasOwner('music-loop')),{timeout:6000,intervals:[50,100,100]}).toBe(true);
    await root.getByRole('button',{name:'Clear musical loop'}).click();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.loopTimer)).toBeNull();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.engine.hasOwner('music-loop'))).toBe(false);
    await root.getByRole('button',{name:'Repeat your notes'}).click();await pads.nth(2).click();
    await root.getByRole('button',{name:'Bells',exact:true}).click();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.loopTimer)).toBeNull();
    await root.getByRole('button',{name:'Repeat your notes'}).click();await pads.nth(2).click();
    await root.getByRole('button',{name:'Back to toy box'}).click();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.loopTimer)).toBeNull();
    expect(await page.evaluate(()=>window.appRoutes.musicToy.engine)).toBeNull();
});

test('all four instruments and loop controls fit compact portrait and landscape',async({page})=>{
    for(const vp of [{width:393,height:851},{width:851,height:393}]){
        await page.setViewportSize(vp);await page.goto('/music');
        const root=page.locator('#music-table');await expect(root).toBeVisible();
        for(const name of ['Xylophone','Bells','Piano','Drums']){
            await root.getByRole('button',{name,exact:true}).click();
            for(const b of await root.locator('.mt-pad,.mt-loop-tools button').all()){
                const r=await b.boundingBox();expect(r.width).toBeGreaterThanOrEqual(44);expect(r.height).toBeGreaterThanOrEqual(44);expect(r.y+r.height).toBeLessThanOrEqual(vp.height+1);
            }
        }
    }
});
