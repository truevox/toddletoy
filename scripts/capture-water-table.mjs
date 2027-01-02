// Actual browser gameplay; no seeded simulation state.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-water-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4231')+'/water');
    const root=page.locator('#water-table');await root.waitFor({state:'visible'});
    const board=await root.locator('.wt-board').boundingBox();
    const at=([x,y])=>[board.x+board.width*x,board.y+board.height*y];
    const choose=label=>root.getByRole('button',{name:label,exact:true}).click();
    async function stroke(points){
        await page.mouse.move(...at(points[0]));await page.mouse.down();
        for(const p of points.slice(1))await page.mouse.move(...at(p),{steps:16});
        await page.mouse.up();
    }
    await choose('Build dam');
    await stroke([[.18,.15],[.18,.56],[.44,.56],[.44,.15]]);
    await stroke([[.52,.42],[.52,.85],[.80,.85],[.80,.42]]);
    await choose('Dig channel or erase dam');
    await stroke([[.31,.28],[.31,.44],[.40,.55],[.62,.65],[.67,.78]]);
    await choose('Pour water');
    await stroke([[.24,.23],[.36,.23],[.36,.36],[.24,.36]]);
    await page.mouse.move(...at([.30,.25]));await page.mouse.down();await page.waitForTimeout(1800);await page.mouse.up();
    await choose('Place or move boat');await page.mouse.click(...at([.32,.30]));
    await choose('Place or move duck');await page.mouse.click(...at([.39,.46]));
    await choose('Pour water');
    await stroke([[.59,.50],[.73,.50],[.73,.68],[.59,.68]]);
    await page.waitForTimeout(1400);
    await page.screenshot({path:path.join(out,'water-table.png')});
    await page.waitForTimeout(2500);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'water-table.webm'));await video.delete();await browser.close();
}
