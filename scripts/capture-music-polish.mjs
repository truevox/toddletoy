// Capture real browser video and the app's synthesized output (not microphone).
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const out=process.argv[2]||'/tmp/toddletoy-music-polish-proof';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
const context=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:out,size:{width:960,height:540}},serviceWorkers:'block'});
const began=Date.now(),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
    await page.goto((process.env.TOY_CAPTURE_URL||'http://localhost:4213')+'/music');
    const root=page.locator('#music-table');await root.waitFor({state:'visible'});
    const pads=root.locator('.mt-pad');
    await pads.first().click();
    await page.waitForFunction(()=>window.appRoutes.musicToy.engine?.ctx?.state==='running');
    await page.evaluate(()=>{
        const engine=window.appRoutes.musicToy.engine,dest=engine.ctx.createMediaStreamDestination();
        engine.clip.connect(dest);
        const recorder=new MediaRecorder(dest.stream,{mimeType:'audio/webm;codecs=opus'}),chunks=[];
        recorder.ondataavailable=e=>chunks.push(e.data);recorder.start();
        window.stopProofAudio=()=>new Promise(resolve=>{
            recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'audio/webm'}));engine.clip.disconnect(dest);};
            recorder.stop();
        });
    });
    const audioOffsetMs=Date.now()-began;
    await page.screenshot({path:path.join(out,'xylophone.png')});
    for(const i of [0,2,4,6]){await pads.nth(i).click();await page.waitForTimeout(170);}
    await root.getByRole('button',{name:'Bells',exact:true}).click();
    await page.screenshot({path:path.join(out,'bells.png')});
    for(const i of [0,3,5]){await pads.nth(i).click();await page.waitForTimeout(250);}
    await root.getByRole('button',{name:'Drums',exact:true}).click();
    await page.screenshot({path:path.join(out,'drums.png')});
    for(const i of [0,1,2,3]){await pads.nth(i).click();await page.waitForTimeout(180);}
    await root.getByRole('button',{name:'Piano',exact:true}).click();
    await root.getByRole('button',{name:'Repeat your notes'}).click();
    for(const i of [0,2,4,2]){await pads.nth(i).click();await page.waitForTimeout(410);}
    await page.screenshot({path:path.join(out,'piano-loop.png')});
    await page.waitForTimeout(4500);
    const audio=await page.evaluate(()=>window.stopProofAudio());
    await writeFile(path.join(out,'music-output.webm'),Buffer.from(audio,'base64'));
    await writeFile(path.join(out,'capture.json'),JSON.stringify({audioOffsetMs,errors},null,2));
    if(errors.length)throw Error(errors.join('\n'));
}finally{
    const video=page.video();await context.close();await video.saveAs(path.join(out,'music-polish.webm'));await video.delete();await browser.close();
}
