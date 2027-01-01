// Capture the real production toy, using pointer and keyboard input.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-light-polish-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4215')+'/light');
    const root=page.locator('#light-table');await root.waitFor({state:'visible'});
    const drag=async(id,x,y)=>{
        const b=await root.locator('[data-piece='+id+']').boundingBox(),board=await root.locator('.lt-board').boundingBox();
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
        await page.mouse.move(board.x+board.width*x,board.y+board.height*y,{steps:20});await page.mouse.up();
    };
    await drag('red',.48,.40);await drag('green',.56,.40);await drag('blue',.52,.53);
    await page.waitForTimeout(550);await page.screenshot({path:path.join(out,'lights.png')});
    await root.getByRole('button',{name:'Color tiles',exact:true}).click();
    await root.getByRole('button',{name:'Change shape'}).click();
    await drag('cyan',.46,.45);await drag('magenta',.58,.45);
    await page.screenshot({path:path.join(out,'tiles.png')});await page.waitForTimeout(650);
    await root.getByRole('button',{name:'Prism',exact:true}).click();
    await page.waitForTimeout(700);await page.screenshot({path:path.join(out,'prism.png')});
    await drag('aim',.40,.40);await page.waitForTimeout(450);
    await drag('aim',.40,.47);await page.waitForTimeout(1400);
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'light-polish.webm'));await video.delete();await browser.close();
}
