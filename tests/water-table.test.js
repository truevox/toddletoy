import {WaterWorld,COLS,ROWS,MAX_WATER,FLOAT_LIMIT} from '../src/toys/water/model.js';
const tick=(w,n)=>{for(let i=0;i<n;i++)w.step();};
test('closed basin conserves poured water and keeps depth nonnegative',()=>{
    const w=new WaterWorld();
    for(let i=0;i<12;i++)w.brush(240,70,'pour',.8);
    const before=w.mass();
    tick(w,600);
    expect(w.mass()).toBeCloseTo(before,3);
    expect(w.depth.every(v=>Number.isFinite(v)&&v>=0)).toBe(true);
    expect(w.depth.slice(COLS*ROWS/2).reduce((a,b)=>a+b,0)).toBeGreaterThan(0);
});
test('dam blocks flow until opened by channel, without deleting water',()=>{
    const w=new WaterWorld(480,300);
    w.stroke({x:0,y:150},{x:480,y:150},'dam');w.brush(0,150,'dam');
    for(let i=0;i<10;i++)w.brush(240,125,'pour',.8);
    const before=w.mass();tick(w,400);
    expect(w.depth.slice(COLS*ROWS/2+COLS*3).reduce((a,b)=>a+b,0)).toBe(0);
    w.stroke({x:240,y:130},{x:240,y:170},'channel');tick(w,600);
    expect(w.mass()).toBeCloseTo(before,3);
    expect(w.depth.slice(COLS*ROWS/2+COLS*3).reduce((a,b)=>a+b,0)).toBeGreaterThan(.1);
});
test('wet floats move with flow, held or dry floats stay still',()=>{
    const w=new WaterWorld(),f=w.addFloat(240,75),dry=w.addFloat(420,260,'duck'),held=w.addFloat(235,70);
    held.held=true;w.brush(240,60,'pour',1);w.brush(240,75,'pour',1);
    tick(w,30);
    expect(Math.hypot(f.x-240,f.y-75)).toBeGreaterThan(.1);
    expect([held.x,held.y]).toEqual([235,70]);expect([dry.x,dry.y]).toEqual([420,260]);
});
test('pour cap, drain, float cap, resize and reset are bounded',()=>{
    const w=new WaterWorld();
    for(let y=0;y<300;y+=15)for(let x=0;x<480;x+=15)w.brush(x,y,'pour',2);
    expect(w.mass()).toBeLessThanOrEqual(MAX_WATER+.01);
    const before=w.mass(),k=w.depth.findIndex(v=>v>.5);
    w.brush((k%COLS+.5)*w.width/COLS,(Math.floor(k/COLS)+.5)*w.height/ROWS,'drain',1);expect(w.mass()).toBeLessThan(before);
    for(let i=0;i<20;i++)w.addFloat(50+i*5,50);
    expect(w.floats.length).toBe(FLOAT_LIMIT);const f=w.floats[0];
    w.resize(960,600);expect(f.x).toBe(100);expect(f.y).toBe(100);
    w.clearWater();expect(w.mass()).toBe(0);expect(w.floats.length).toBe(FLOAT_LIMIT);
    w.reset();expect(w.floats).toEqual([]);expect(w.wall.every(v=>v===0)).toBe(true);
});

test('drawing a dam over water preserves water, and float cannot enter a wall',()=>{
    const w=new WaterWorld();
    w.brush(240,120,'pour',1);const before=w.mass();w.brush(240,120,'dam');
    expect(w.mass()).toBe(before);expect(w.wall[w.cell(240,120)]).toBe(0);
    w.brush(360,200,'dam');expect(w.wall[w.cell(360,200)]).toBe(1);
    expect(w.addFloat(360,200)).toBeNull();
    const f=w.addFloat(280,200);w.moveFloat(f,360,200);expect(f.x).toBe(280);
});
