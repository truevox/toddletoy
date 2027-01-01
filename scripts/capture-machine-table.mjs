// Actual production-build browser gameplay; no seeded simulation state.
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-machine-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4234')+'/machine');
    const root=page.locator('#machine-table');await root.waitFor({state:'visible'});
    const board=await root.locator('.mt-board').boundingBox();
    const choose=label=>root.getByRole('button',{name:label,exact:true}).click();
    const point=(x,y)=>({x:board.x+5+x,y:board.y+5+y});
    const place=async(label,x,y)=>{
        await choose(label);
        await page.mouse.click(point(x,y).x,point(x,y).y);
        return page.evaluate(()=>{const w=window.appRoutes.machineToy.world;return {...w.parts.at(-1)};});
    };
    const dims=await page.evaluate(()=>{const w=window.appRoutes.machineToy.world;return {width:w.width,height:w.height,scale:w.scale};});
    const centerY=dims.height*.43;
    const motor=await place('Motor',dims.width*.24,centerY);
    const smallRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('smallGear'));
    const motorRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('motor'));
    const gear=await place('Small gear',motor.x+motorRadius+smallRadius,centerY);
    const largeRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('largeGear'));
    const gearRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('smallGear'));
    const large=await place('Large gear',gear.x+gearRadius+largeRadius,centerY);
    const pulley=await place('Pulley',dims.width*.65,centerY);
    const fan=await place('Fan',dims.width*.83,dims.height*.65);
    await choose('Connect belt');
    await page.mouse.click(point(motor.x,motor.y).x,point(motor.x,motor.y).y);
    await page.mouse.click(point(pulley.x,pulley.y).x,point(pulley.x,pulley.y).y);
    await page.mouse.click(point(pulley.x,pulley.y).x,point(pulley.x,pulley.y).y);
    await page.mouse.click(point(fan.x,fan.y).x,point(fan.x,fan.y).y);

    const crank=await place('Hand crank',dims.width*.24,dims.height*.79);
    const crankGearRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('crank'));
    const smallGearRadius=await page.evaluate(()=>window.appRoutes.machineToy.world.gearRadius('smallGear'));
    const crankGear=await place('Small gear',crank.x+crankGearRadius+smallGearRadius,crank.y);
    await choose('Move parts');
    const handle=await page.evaluate(()=>{const w=window.appRoutes.machineToy.world,p=w.parts.find(v=>v.kind==='crank');return w.crankHandle(p);});
    const start=point(handle.x,handle.y),end=point(crank.x,crank.y+Math.hypot(handle.x-crank.x,handle.y-crank.y));
    await page.mouse.move(start.x,start.y);await page.mouse.down();
    await page.mouse.move(end.x,end.y,{steps:12});await page.mouse.up();

    await root.getByRole('button',{name:'Start motor'}).click();
    await page.waitForTimeout(2200);
    const proof=await page.evaluate(()=>{const w=window.appRoutes.machineToy.world;return {parts:w.parts.map(p=>({kind:p.kind,angle:p.angle})),links:w.links};});
    if(proof.parts.length!==7||proof.links.filter(l=>l.kind==='gear').length!==3||proof.links.filter(l=>l.kind==='belt').length!==2)throw Error('Machine assembly did not form the expected gear and belt trains: '+JSON.stringify(proof));
    if(errors.length)throw Error(errors.join('\n'));
    await page.screenshot({path:path.join(out,'machine-table.png')});
    await page.waitForTimeout(2800);
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'machine-table.webm'));await video.delete();await browser.close();
}
