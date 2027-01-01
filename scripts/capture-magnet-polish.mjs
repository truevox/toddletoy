// Actual production browser interactions; silent visual evidence.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-magnet-polish-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4211')+'/magnet');
    const root=page.locator('#magnet-table');await root.waitFor({state:'visible'});
    const board=await root.locator('.mg-board').boundingBox();
    const m=root.locator('.mg-piece[data-kind=magnet]').first(),b=await m.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
    await page.mouse.move(board.x+board.width*.47,board.y+board.height*.48,{steps:24});await page.mouse.up();
    await page.waitForTimeout(900);
    await root.getByRole('button',{name:'Show field direction'}).click();
    await page.waitForTimeout(800);
    await root.getByRole('button',{name:'Flip selected magnet'}).click();
    await page.waitForTimeout(800);
    await page.screenshot({path:path.join(out,'magnet-field.png')});
    await root.getByRole('button',{name:'Show iron filings'}).click();
    await root.getByRole('button',{name:'Add steel disc'}).click();
    await page.waitForTimeout(1000);
    await page.screenshot({path:path.join(out,'magnet-polish.png')});
    await page.waitForTimeout(2500);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'magnet-polish.webm'));await video.delete();await browser.close();
}
