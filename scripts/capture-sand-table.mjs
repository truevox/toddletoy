// Actual browser interactions on the production build; silent visual proof.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-sand-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4226')+'/sand');
    const root=page.locator('#sand-table');await root.waitFor({state:'visible'});
    const board=await root.locator('.sd-board').boundingBox();
    const at=([x,y])=>[board.x+board.width*x,board.y+board.height*y];
    const stroke=async(points)=>{
        await page.mouse.move(...at(points[0]));await page.mouse.down();
        for(const p of points.slice(1))await page.mouse.move(...at(p),{steps:10});
        await page.mouse.up();
    };
    await stroke([[.12,.25],[.30,.48],[.50,.35],[.65,.58],[.84,.72]]);
    await root.getByRole('button',{name:'Pile up sand'}).click();
    await stroke([[.10,.38],[.29,.60],[.50,.49],[.65,.70],[.80,.84]]);
    await stroke([[.18,.12],[.31,.24],[.50,.12],[.71,.28]]);
    await root.getByRole('button',{name:'Place or move ball'}).click();
    for(const p of [[.3,.54],[.5,.43],[.65,.65],[.68,.26],[.22,.19]]){
        await page.mouse.click(...at(p));await page.waitForTimeout(260);
    }
    await page.waitForTimeout(400);
    await page.screenshot({path:path.join(out,'sand-table.png')});
    await page.waitForTimeout(2300);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'sand-table.webm'));await video.delete();await browser.close();
}
