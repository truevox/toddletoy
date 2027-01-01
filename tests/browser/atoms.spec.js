import { test, expect } from '@playwright/test';
import { gotoSelector, skipOnboarding, collectErrors, ATOMS_CARD } from './helpers/app.js';

/**
 * Atoms (/atoms): real pointer input on the canvas; outcomes are read from the
 * toy's snapshot (what is on screen) and from what it says.
 */
const snap = page => page.evaluate(() => window.appRoutes.atomsToy.snapshot());
const said = page => page.evaluate(() => window.__said.slice());

async function open(page, context) {
    await skipOnboarding(context);
    await context.addInitScript(() => {
        window.__said = [];
        const synth = { speak: u => window.__said.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} };
        Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
        window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    });
    await page.goto('/atoms');
    await expect(page.locator('#atoms-toy canvas')).toBeVisible();
    await page.waitForFunction(() => !!window.appRoutes?.atomsToy?.snapshot());
}

/** Move the held mouse at a child's pace (instant jumps count as a yank). */
async function glide(page, from, to, ms = 500) {
    const steps = Math.max(2, Math.round(ms / 25));
    for (let i = 1; i <= steps; i++) {
        await page.mouse.move(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps);
        await page.waitForTimeout(25);
    }
}

async function drag(page, from, to, ms) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await glide(page, from, to, ms);
    await page.mouse.up();
}

/** Drag a new ball of element `el` out of the tray to `to`. */
async function fromTray(page, el, to) {
    const s = await snap(page);
    await drag(page, s.tray.find(t => t.el === el), to);
}

const atom = async (page, id) => (await snap(page)).atoms.find(a => a.id === id);
const centre = async page => {
    const s = await snap(page);
    return { x: page.viewportSize().width / 2, y: s.trayTop * 0.45, r: s.r };
};

async function makeWater(page) {
    const c = await centre(page);
    await fromTray(page, 'O', c);
    await fromTray(page, 'H', { x: c.x - c.r * 2.6, y: c.y });
    let s = await snap(page);
    const o = s.atoms.find(a => a.el === 'O');
    await fromTray(page, 'H', { x: o.x + c.r * 2.6, y: o.y });
    await expect.poll(async () => (await snap(page)).finished).toEqual(['h2o']);
    s = await snap(page);
    return { c, o: s.atoms.find(a => a.el === 'O'), h: s.atoms.find(a => a.el === 'H') };
}

test.describe('Atoms toy', () => {
    test('the selector card opens it, Back leaves, and nothing is left behind', async ({ page, context }) => {
        const errors = collectErrors(page);
        await skipOnboarding(context);
        await gotoSelector(page);
        await page.locator(ATOMS_CARD).click();
        await expect(page).toHaveURL(/\/atoms$/);
        await expect(page).toHaveTitle(/Atomic Table/);
        await expect(page.locator('#atoms-toy canvas')).toBeVisible();
        await page.waitForFunction(() => !!window.appRoutes.atomsToy?.snapshot());
        const s = await snap(page);
        await page.mouse.click(s.tray[0].x, s.tray[0].y);
        await expect.poll(async () => (await snap(page)).atoms.length).toBe(1);
        await page.locator('#atoms-toy button:has-text("Back")').click();
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        await expect(page.locator('#atoms-toy')).toBeHidden();
        await page.locator(ATOMS_CARD).click();
        await expect(page.locator('#atoms-toy')).toBeVisible();
        expect((await snap(page)).atoms).toHaveLength(0);
        expect(await page.locator('#atoms-toy').count()).toBe(1);
        expect(errors.all()).toEqual([]);
    });

    test('a tap on a tray ball pops one out above the tray', async ({ page, context }) => {
        await open(page, context);
        const s = await snap(page);
        for (const t of s.tray) await page.mouse.click(t.x, t.y);
        await page.waitForTimeout(800);
        const now = await snap(page);
        expect(now.atoms.map(a => a.el).sort()).toEqual(['C', 'H', 'N', 'O']);
        for (const a of now.atoms) expect(a.y).toBeLessThan(now.trayTop - now.r);
        expect(now.holds).toEqual([]);
    });

    test('hydrogen and oxygen become water, named once and again on a tap', async ({ page, context }) => {
        const errors = collectErrors(page);
        await open(page, context);
        await page.evaluate(()=>{
            const ctx=window.appRoutes.atomsToy.ctx,fill=ctx.fillText.bind(ctx);
            window.__atomLabels=[];
            ctx.fillText=(text,...args)=>{if(window.__atomLabels.length<20000)window.__atomLabels.push(String(text));return fill(text,...args);};
        });
        const { o } = await makeWater(page);
        await expect.poll(()=>page.evaluate(()=>window.__atomLabels.includes('H₂O'))).toBe(true);
        expect((await snap(page)).holds).toHaveLength(2);
        await expect(page.locator('#atoms-toy [aria-live]')).toHaveText('Water — H2O');
        expect((await snap(page)).identified).toEqual([{key:'h2o',formula:'H2O',text:'H₂O'}]);
        expect((await said(page)).filter(t => t === 'Water')).toHaveLength(1);
        expect(await said(page)).toContain('Agua');
        const now = await atom(page, o.id);
        await page.mouse.click(now.x, now.y);
        await expect.poll(async () => (await said(page)).filter(t => t === 'Water').length).toBe(2);
        expect(errors.all()).toEqual([]);
    });

    test('a gentle drag carries the whole molecule; a quick yank pulls a hand free', async ({ page, context }) => {
        await open(page, context);
        const { o, h, c } = await makeWater(page);
        const from = await atom(page, o.id);
        const to = { x: c.x - c.r * 3, y: (await snap(page)).trayTop - c.r * 3 };
        await drag(page, from, to, 900);
        await page.waitForTimeout(600);
        let s = await snap(page);
        expect(s.holds).toHaveLength(2);
        const moved = s.atoms.find(a => a.id === o.id);
        expect(Math.hypot(moved.x - to.x, moved.y - to.y)).toBeLessThan(c.r * 2);
        for (const a of s.atoms) expect(Math.hypot(a.x - moved.x, a.y - moved.y)).toBeLessThan(c.r * 3.5);
        const pull = await atom(page, h.id);
        await page.mouse.move(pull.x, pull.y);
        await page.mouse.down();
        // Away from where the molecule now sits (bottom left): to the far top corner.
        await page.mouse.move(page.viewportSize().width - 5, c.r * 2, { steps: 3 });
        await page.waitForTimeout(300);
        await page.mouse.up();
        s = await snap(page);
        expect(s.holds).toHaveLength(1);
        expect(s.finished).toEqual([]);
    });

    test('two fingers pull a molecule apart', async ({ page, context, browserName }) => {
        test.skip(browserName !== 'chromium', 'two fingers are injected through CDP');
        await open(page, context);
        const c = await centre(page);
        await fromTray(page, 'O', c);
        await fromTray(page, 'O', { x: c.x + c.r * 2.6, y: c.y });
        await expect.poll(async () => (await snap(page)).finished).toEqual(['o2']);
        await page.waitForTimeout(500);
        const [a, b] = (await snap(page)).atoms.sort((p, q) => p.x - q.x);
        const cdp = await context.newCDPSession(page);
        const send = (type, points) => cdp.send('Input.dispatchTouchEvent',
            { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
        await send('touchStart', [a, b]);
        const reach = Math.min(c.x - c.r * 2, c.r * 6);
        for (let i = 1; i <= 20; i++) {
            const k = i / 20;
            await send('touchMove', [{ x: a.x - reach * k, y: a.y }, { x: b.x + reach * k, y: b.y }]);
            await page.waitForTimeout(30);
        }
        await send('touchEnd', []);
        await expect.poll(async () => (await snap(page)).holds).toEqual([]);
    });

    test('with reduced motion hydrogen is still named, and does not fly away', async ({ page, context }) => {
        const errors = collectErrors(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page, context);
        const c = await centre(page);
        await fromTray(page, 'H', c);
        await fromTray(page, 'H', { x: c.x + c.r * 2.6, y: c.y });
        await expect.poll(async () => (await snap(page)).finished).toEqual(['h2']);
        const before = (await snap(page)).atoms;
        await page.waitForTimeout(1500);
        for (const a of (await snap(page)).atoms) {
            expect(Math.abs(a.y - before.find(b => b.id === a.id).y)).toBeLessThan(c.r * 2);
        }
        expect(await said(page)).toContain('Hydrogen');
        expect(errors.all()).toEqual([]);
    });

    test('the keyboard reaches the tray, and the toy rests when left alone', async ({ page, context }) => {
        await open(page, context);
        await expect.poll(async () => (await snap(page)).asleep).toBe(true);
        await page.locator('#atoms-toy button[aria-label="Carbon"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('#atoms-toy button[aria-label="Hydrogen"]').focus();
        await page.keyboard.press('Space');
        await expect.poll(async () => (await snap(page)).atoms.map(a => a.el).sort()).toEqual(['C', 'H']);
        await expect.poll(async () => (await snap(page)).asleep, { timeout: 12000 }).toBe(true);
        const rested = (await snap(page)).atoms[0];
        await drag(page, rested, { x: rested.x, y: rested.y - 80 });
        expect((await atom(page, rested.id)).y).toBeLessThan(rested.y - 40);
    });
});

test('imported urea graph renders its name and formula without a network connection',async({page,context})=>{
    await open(page,context);
    await context.setOffline(true);
    try{
        // Fixture sets a complete graph in the live world; this verifies the
        // offline lookup/render/speech path, not a manual assembly sequence.
        await page.evaluate(()=>{
            const toy=window.appRoutes.atomsToy,w=toy.world;
            const ctx=toy.ctx,fill=ctx.fillText.bind(ctx);
            window.__catalogLabels=[];
            ctx.fillText=(text,...args)=>{if(window.__catalogLabels.length<20000)window.__catalogLabels.push(String(text));return fill(text,...args);};
            const x=toy.layout.w/2,y=toy.layout.trayTop*.43,r=toy.layout.r;
            const ids=[... 'CONNHHHH'].map((el,i)=>w.add(el,x+Math.cos(i*Math.PI/4)*r*1.8,y+Math.sin(i*Math.PI/4)*r*1.8));
            for(const [a,b,n] of [[0,1,2],[0,2,1],[0,3,1],[2,4,1],[2,5,1],[3,6,1],[3,7,1]]){
                w.graph.atoms.get(ids[a]).bonds.set(ids[b],n);
                w.graph.atoms.get(ids[b]).bonds.set(ids[a],n);
            }
            w.graph.version++;w._refresh();toy._wake();
        });
        await expect.poll(async ()=>(await snap(page)).identified).toEqual([{key:'chebi:16199',formula:'CH4N2O',text:'CH₄N₂O'}]);
        await expect(page.locator('#atoms-toy [aria-live]')).toHaveText('urea — CH4N2O');
        await expect.poll(()=>page.evaluate(()=>window.__catalogLabels.includes('CH₄N₂O'))).toBe(true);
        expect((await said(page)).filter(t=>t==='urea')).toHaveLength(1);
    }finally{await context.setOffline(false);}
});

test('Ring tool closes an open oxirane structure via two actual taps, identifies it offline and resets on exit',async({page,context})=>{
    await open(page,context);
    // Chromium refreshes the local favicon on UI focus even while offline.
    // Ignore only this verified, non-application resource failure.
    const errors=[], requests=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{
        if(m.type()!=='error')return;
        if(m.text().includes('ERR_INTERNET_DISCONNECTED') && m.location().url.endsWith('/icons/icon.svg'))return;
        errors.push(m.text());
    });
    page.on('request',r=>requests.push(r.url()));
    await context.setOffline(true);
    try{
        // Seed the open-chain fixture; the closure is performed through the
        // normal visible Ring control and two canvas clicks.
        const ends=await page.evaluate(()=>{
            const t=window.appRoutes.atomsToy,w=t.world,r=t.layout.r;
            const x=t.layout.w/2,y=t.layout.trayTop*.43;
            const ids=[w.add('O',x-r*2,y-r*1.5),w.add('C',x,y+r),w.add('C',x+r*2,y-r*1.5),
                       w.add('H',x-r*2,y+r*2.4),w.add('H',x+r*1.6,y+r*3),w.add('H',x+r*4,y),w.add('H',x+r*2,y-r*4)];
            for(const [a,b] of [[0,1],[1,2],[1,3],[1,4],[2,5],[2,6]]){
                w.graph.atoms.get(ids[a]).bonds.set(ids[b],1);w.graph.atoms.get(ids[b]).bonds.set(ids[a],1);
            }
            w.graph.version++;w._refresh();t._wake();return [ids[0],ids[2]];
        });
        await expect.poll(async()=>(await snap(page)).asleep,{timeout:10000}).toBe(true);
        const ring=page.getByRole('button',{name:'Make a bond or close a ring',exact:true});
        await ring.click();await expect(ring).toHaveAttribute('aria-pressed','true');
        const a=await atom(page,ends[0]);await page.mouse.click(a.x,a.y);
        expect(await page.evaluate(()=>window.appRoutes.atomsToy.ringStart)).toBe(ends[0]);
        const b=await atom(page,ends[1]);await page.mouse.click(b.x,b.y);
        await expect(ring).toHaveAttribute('aria-pressed','false');
        await expect.poll(async()=>(await snap(page)).identified).toEqual([{key:'chebi:27561',formula:'C2H4O',text:'C₂H₄O'}]);
        await expect(page.locator('#atoms-toy [aria-live]')).toHaveText('oxirane — C2H4O');
        await expect.poll(async()=>(await snap(page)).asleep,{timeout:10000}).toBe(true);
        expect((await snap(page)).holds).toHaveLength(7);
        // No chemistry requests; the only browser resource request allowed
        // here is the same-origin favicon.
        expect(requests.filter(url=>url!==new URL('/icons/icon.svg',page.url()).href)).toEqual([]);
        expect(errors).toEqual([]);
        await context.setOffline(false);
        await ring.click();await page.getByRole('button',{name:'Back to the toy menu'}).click();
        expect(await page.evaluate(()=>window.appRoutes.atomsToy.ringMode)).toBe(false);
        expect(errors).toEqual([]);
    }finally{await context.setOffline(false);}
});

test('Bond control strengthens a bond and completes benzene, with aromatic name and formula',async({page,context})=>{
    await open(page,context);
    const errors=collectErrors(page);
    // Start with one double bond missing. Actual pointer taps add the
    // final hand-hold; no fixture directly sets the finished structure.
    const ends=await page.evaluate(()=>{
        const t=window.appRoutes.atomsToy,w=t.world,r=t.layout.r,x=t.layout.w/2,y=t.layout.trayTop*.5;
        const c=[],h=[];
        for(let i=0;i<6;i++){
            const a=i*Math.PI/3;
            c.push(w.add('C',x+Math.cos(a)*r*3.3,y+Math.sin(a)*r*3.3));
            h.push(w.add('H',x+Math.cos(a)*r*6.1,y+Math.sin(a)*r*6.1));
        }
        for(let i=0;i<6;i++){
            const j=(i+1)%6,n=i===2||i===4?2:1;
            w.graph.atoms.get(c[i]).bonds.set(c[j],n);w.graph.atoms.get(c[j]).bonds.set(c[i],n);
            w.graph.atoms.get(c[i]).bonds.set(h[i],1);w.graph.atoms.get(h[i]).bonds.set(c[i],1);
        }
        w.graph.version++;w._refresh();t._wake();
        const ctx=t.ctx,fill=ctx.fillText.bind(ctx);
        window.__aromaticLabels=[];
        ctx.fillText=(text,...args)=>{if(window.__aromaticLabels.length<20000)window.__aromaticLabels.push(String(text));return fill(text,...args);};
        return [c[0],c[1]];
    });
    await expect.poll(async()=>(await snap(page)).asleep,{timeout:10000}).toBe(true);
    const tool=page.getByRole('button',{name:'Make a bond or close a ring',exact:true});
    await tool.click();
    const a=await atom(page,ends[0]);await page.mouse.click(a.x,a.y);
    expect(await page.evaluate(()=>window.appRoutes.atomsToy.ringStart)).toBe(ends[0]);
    const b=await atom(page,ends[1]);await page.mouse.click(b.x,b.y);
    await expect(tool).toHaveAttribute('aria-pressed','false');
    await expect.poll(async()=>(await snap(page)).identified).toEqual([{key:'chebi:16716',formula:'C6H6',text:'C₆H₆'}]);
    await expect.poll(()=>page.evaluate(()=>window.__aromaticLabels.includes('benzene · aromatic'))).toBe(true);
    await expect(page.locator('#atoms-toy [aria-live]')).toHaveText('benzene — C6H6');
    expect(errors.all()).toEqual([]);
});

test('stereo-unspecified connectivity labels and speech do not claim a particular isomer',async({page,context})=>{
    await open(page,context);
    const errors=collectErrors(page);
    // Seed each completed connectivity to test the live renderer and speech.
    // Construction/recognition of every imported graph is tested separately.
    const examples=[
        {els:'CCCC',edges:[[0,1,1],[1,2,2],[2,3,1]],h:[3,1,1,3],
         key:'chebi:48363',formula:'C4H8',name:'but-2-ene'},
        {els:'OCCO',edges:[[0,1,1],[1,2,2],[2,3,1]],h:[1,1,1,1],
         key:'chebi:131198',formula:'C2H4O2',name:'Connectivity of (Z)-1,2-ethenediol'}
    ];
    for(const ex of examples){
        await page.evaluate(({els,edges,h})=>{
            const t=window.appRoutes.atomsToy,w=t.world,r=t.layout.r,x=t.layout.w/2,y=t.layout.trayTop*.5;
            w.clear();
            const ids=[...els].map((el,i)=>w.add(el,x+(i-1.5)*r*2.8,y));
            const link=(a,b,n)=>{w.graph.atoms.get(a).bonds.set(b,n);w.graph.atoms.get(b).bonds.set(a,n);};
            edges.forEach(([a,b,n])=>link(ids[a],ids[b],n));
            h.forEach((n,i)=>{for(let j=0;j<n;j++){const a=(j+1)*Math.PI/2;link(ids[i],w.add('H',x+(i-1.5)*r*2.8+Math.cos(a)*r*2.4,y+Math.sin(a)*r*2.4),1);}});
            w.graph.version++;w._refresh();t._wake();
            window.__stereoLabels=[];
            if(!window.__stereoFill){
                const ctx=t.ctx,fill=ctx.fillText.bind(ctx);
                ctx.fillText=(text,...args)=>{if(window.__stereoLabels.length<20000)window.__stereoLabels.push(String(text));return fill(text,...args);};
                window.__stereoFill=true;
            }
        },ex);
        await expect.poll(async()=>(await snap(page)).identified.map(m=>({key:m.key,formula:m.formula}))).toEqual([{key:ex.key,formula:ex.formula}]);
        await expect.poll(()=>page.evaluate(()=>window.__stereoLabels.includes('stereo unspecified'))).toBe(true);
        await expect.poll(()=>page.evaluate(name=>window.__stereoLabels.includes(name),ex.name)).toBe(true);
        await expect(page.locator('#atoms-toy [aria-live]')).toHaveText(ex.name+' (stereochemistry unspecified) — '+ex.formula);
        await expect.poll(async()=>(await said(page)).includes(ex.name+', stereochemistry unspecified')).toBe(true);
    }
    expect(errors.all()).toEqual([]);
});
