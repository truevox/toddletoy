// Capture the actual production app with real browser interactions (silent WebM).
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-marble-polish-proof';
const base=process.env.TOY_CAPTURE_URL||'http://localhost:4209';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto(base+'/marble');await page.locator('#marble-table').waitFor({state:'visible'});
    const root=page.locator('#marble-table');
    await page.waitForTimeout(500);
    await root.getByRole('button',{name:'Add curved track'}).click();
    const curve=root.locator('.mb-handle[data-kind=curve]').last();
    const board=await root.locator('.mb-board').boundingBox(),c=await curve.boundingBox();
    await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.down();
    await page.mouse.move(board.x+board.width*.48,board.y+board.height*.38,{steps:15});await page.mouse.up();
    await root.getByRole('button',{name:'Rotate selected piece right'}).click();
    await root.getByRole('button',{name:'Rotate selected piece right'}).click();
    await root.getByRole('button',{name:'Continuous marble return'}).click();
    for(let i=0;i<5;i++){await root.getByRole('button',{name:'Drop marble'}).click();await page.waitForTimeout(330);}
    await root.getByRole('button',{name:'Return all marbles to top'}).click();
    await page.waitForTimeout(1400);
    await page.screenshot({path:path.join(out,'marble-polish.png')});
    await page.waitForTimeout(4200);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'marble-polish.webm'));await video.delete();await browser.close();
}
