/** Reproducible store preview capture from the running app, not mock UI.
 * Usage: node scripts/capture-play-assets.mjs [base URL]
 * Chromium path optionally set with PW_CHROMIUM_PATH. No child data/accounts.
 */
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const base = process.argv[2] || 'https://toddletoy.bitstreambluffs.com/';
const out = resolve('docs/release/play-assets');
const browser = await chromium.launch({headless:true, executablePath: process.env.PW_CHROMIUM_PATH || undefined, args:['--no-sandbox','--disable-dev-shm-usage']});
const versions = new Set();
const snap = p => p.evaluate(() => window.appRoutes.atomsToy.snapshot());
async function drag(p, from, to) {
    await p.mouse.move(from.x,from.y);
    await p.mouse.down();
    for(let i=1;i<=20;i++) {
        await p.mouse.move(from.x+(to.x-from.x)*i/20,from.y+(to.y-from.y)*i/20);
        await p.waitForTimeout(25);
    }
    await p.mouse.up();
}
try {
    for (const [size,viewport,scale] of [['phone',{width:432,height:768},2.5],['tablet',{width:1280,height:720},1.5]]) {
        const dir=resolve(out,size);
        await mkdir(dir,{recursive:true});
        const c=await browser.newContext({viewport,deviceScaleFactor:scale,hasTouch:true,isMobile:size==='phone',serviceWorkers:'block',reducedMotion:'reduce'});
        await c.addInitScript(()=>localStorage.setItem('toddletoy-seen-onboarding','true'));
        const p=await c.newPage();
        const errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        const go=async(path,selector)=>{
            const r=await p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded',timeout:20000});
            if(!r.ok()) throw Error('HTTP '+r.status()+' '+path);
            await p.locator(selector).first().waitFor({state:'visible',timeout:15000});
        };
        const capture=async(name)=>{
            await p.waitForTimeout(650);
            await p.screenshot({path:resolve(dir,name+'.png'),animations:'disabled'});
            console.log(size,name,JSON.stringify(p.viewportSize()));
        };
        await go('/','#toy-mode-selector');
        versions.add(await p.locator('.toy-version').textContent());
        await capture('01-toy-box');
        await p.getByText('Toddler Sandbox',{exact:true}).click();
        await p.getByRole('button',{name:/START PLAYING/}).first().click();
        await p.waitForFunction(()=>window.appRoutes?.getGameScene?.()?.isFullyInitialized===true,{},{timeout:15000});
        const box=await p.locator('#game-container canvas:not(.tt-backdrop)').first().boundingBox();
        for(const [fx,fy] of [[.25,.24],[.72,.24],[.47,.48],[.2,.69],[.77,.69],[.49,.83]]) {
            await p.waitForFunction(()=>{const s=window.appRoutes.getGameScene();return !s.speechManager.getIsSpeaking()&&!s.spawnTurn.busy&&!s.awaitingSpawnInputRelease&&s.canSpawnAfterMovement();},{},{timeout:10000});
            await p.mouse.click(box.x+fx*box.width,box.y+fy*box.height);
            await p.waitForTimeout(500);
        }
        console.log('Sandbox objects',await p.evaluate(()=>window.appRoutes.getGameScene().objects.length));
        await capture('02-sandbox');
        await go('/orrery','#orrery-toy canvas.orr-canvas');
        await capture('03-solar-system');
        await go('/globe','#globe-toy');
        await p.waitForFunction(()=>!!document.querySelector('#globe-toy')?.getAttribute('data-sun'));
        await capture('04-world-globe');
        await go('/atoms','#atoms-toy canvas');
        await p.waitForFunction(()=>!!window.appRoutes?.atomsToy?.snapshot());
        let s=await snap(p);
        const centre={x:viewport.width/2,y:s.trayTop*.45};
        await drag(p,s.tray.find(t=>t.el==='O'),centre);
        s=await snap(p);
        await drag(p,s.tray.find(t=>t.el==='H'),{x:centre.x-s.r*2.6,y:centre.y});
        s=await snap(p);
        const o=s.atoms.find(a=>a.el==='O');
        await drag(p,s.tray.find(t=>t.el==='H'),{x:o.x+s.r*2.6,y:o.y});
        await p.waitForFunction(()=>window.appRoutes.atomsToy.snapshot().finished.includes('h2o'),{},{timeout:8000});
        await capture('05-atoms');
        if(errors.length) throw Error(JSON.stringify(errors));
        await c.close();
    }
    if(versions.size!==1) throw Error('App changed during capture');
    await copyFile('public/icons/icon-512.png',resolve(out,'icon-512.png'));
    // Feature graphic is a separate marketing asset, using genuine app captures.
    const p=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
    const [sandbox,globe,atoms]=await Promise.all(['02-sandbox','04-world-globe','05-atoms'].map(n=>readFile(resolve(out,'phone',n+'.png'),'base64')));
    await p.setContent(`<html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:#0b1b2c;color:#fff;font-family:Arial,sans-serif;width:1024px;height:500px;overflow:hidden}
    main{display:flex;align-items:center;height:100%;padding:40px;gap:20px;background:radial-gradient(ellipse at 90% 20%,#213a50,#0b1b2c 70%)}
    section{width:392px;flex-shrink:0}h1{font-size:57px;letter-spacing:-2px;margin:0 0 16px}h2{font-size:28px;line-height:1.24;margin:0 0 20px;font-weight:normal;color:#d4ebdd}p{font-size:18px;color:#b9cfdd;margin:0}small{display:block;margin-top:30px;color:#b8d6bc;font-size:16px}
    .gallery{display:flex;gap:12px;align-items:center}.gallery img{width:168px;height:298px;object-fit:contain;border:2px solid #7290a6;border-radius:12px;background:#091422}.gallery img:nth-child(2){transform:translateY(-18px)}
    </style></head><body><main><section><h1>ToddleToy</h1><h2>Little fingers.<br>Big discoveries.</h2><p>A toy box, not a game.</p><small>Part of the Bitstream Family</small></section><div class="gallery"><img src="data:image/png;base64,${sandbox}"><img src="data:image/png;base64,${globe}"><img src="data:image/png;base64,${atoms}"></div></main></body></html>`);
    await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
    await p.screenshot({path:resolve(out,'feature-graphic.png')});
    await p.close();
    await writeFile(resolve(out,'capture.json'),JSON.stringify({source:base,appVersion:[...versions][0],captureMethod:'Headless Chromium actual web preview, phone and tablet viewport emulation; synthetic toy interactions, no UI edits or fake purchases.',phone:'1080x1920',tablet:'1920x1080',featureGraphic:'1024x500'},null,2)+'\n');
}finally{await browser.close();}
