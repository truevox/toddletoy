// Actual browser gameplay; silent visual proof, no scripted physics state.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-building-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4228')+'/building');
    const root=page.locator('#building-table');await root.waitFor({state:'visible'});
    const board=await root.locator('.bd-board').boundingBox();
    const size=await page.evaluate(()=>{const w=window.appRoutes.buildingToy.world;return {w:w.width,h:w.height,u:w.unit};});
    async function put(label,x,y){
        await root.getByRole('button',{name:label,exact:true}).click();
        const p=await page.evaluate(()=>{const a=window.appRoutes.buildingToy.world.pieces.at(-1);return {...a.body.position};});
        await page.mouse.move(board.x+4+p.x,board.y+4+p.y);await page.mouse.down();
        await page.mouse.move(board.x+4+x,board.y+4+y,{steps:14});await page.mouse.up();
        await page.waitForTimeout(450);
    }
    const x=size.w*.5,h=size.h,u=size.u;
    await put('Add block',x-u*.67,h-u*.5);
    await put('Add block',x+u*.67,h-u*.5);
    await put('Add beam',x,h-u*1.35);
    await put('Add block',x,h-u*2.05);
    await put('Add triangle',x,h-u*3.0);
    await put('Add pillar',x-u*2.1,h-u);
    await put('Add round block',x+u*2.4,h-u*.9);
    await page.waitForTimeout(900);
    await page.screenshot({path:path.join(out,'building-table.png')});
    await root.getByRole('button',{name:'Tumble blocks'}).click();await page.waitForTimeout(2500);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'building-table.webm'));await video.delete();await browser.close();
}
