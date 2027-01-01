import {SandWorld,COLS,ROWS,BALL_LIMIT,STEP} from '../src/toys/sand/model.js';
const tick=(w,n)=>{for(let i=0;i<n;i++)w.step(STEP);};
test('pile, dig and smooth alter actual terrain with bounded elevations',()=>{
    const w=new SandWorld(480,300);
    expect(w.heights.length).toBe(COLS*ROWS);
    for(let i=0;i<30;i++)w.brush(240,150,'pile');
    expect(w.sample(240,150)).toBeGreaterThan(.8);
    expect(w.sample(10,10)).toBe(0);
    for(let i=0;i<30;i++)w.brush(240,150,'dig');
    expect(w.sample(240,150)).toBeLessThan(-.8);
    const before=w.sample(240,150);
    for(let i=0;i<40;i++)w.brush(240,150,'smooth');
    expect(w.sample(240,150)).toBeGreaterThan(before);
    expect(w.heights.every(h=>h>=-1&&h<=1)).toBe(true);
});
test('continuous strokes leave a connected trench with no unpainted gaps',()=>{
    const w=new SandWorld(480,300);
    w.brush(60,150,'dig');w.stroke({x:60,y:150},{x:420,y:150},'dig');
    for(let x=60;x<=420;x+=6)expect(w.sample(x,150)).toBeLessThan(-.1);
    expect(w.sample(240,220)).toBe(0);
});
test('balls move in opposite directions on hill versus valley slope, then settle on flat terrain',()=>{
    for(const mode of ['pile','dig']){
        const w=new SandWorld(480,300);
        for(let i=0;i<4;i++)w.brush(240,150,mode);
        const b=w.addBall(256,150);tick(w,40);
        expect((b.x-256)*(mode==='pile'?1:-1)).toBeGreaterThan(2);
        w.flatten();tick(w,1200);
        expect(Math.hypot(b.vx,b.vy)).toBe(0);
    }
});
test('balls collide, held balls remain in place, limits and resize are bounded',()=>{
    const w=new SandWorld(480,300),a=w.addBall(150,150),b=w.addBall(178,150);
    b.held=true;a.vx=180;tick(w,30);
    expect(b.x).toBe(178);expect(a.x).toBeLessThanOrEqual(156.001);
    for(let i=0;i<30;i++)w.addBall(100+i*2,220);
    expect(w.balls.length).toBe(BALL_LIMIT);
    w.brush(240,150,'pile');const h=w.sample(240,150);w.resize(300,600);
    expect(w.sample(150,300)).toBeCloseTo(h);
    expect(w.balls.every(b=>Number.isFinite(b.x+b.y+b.vx+b.vy)&&b.x>=b.r&&b.x<=w.width-b.r&&b.y>=b.r&&b.y<=w.height-b.r)).toBe(true);
    w.reset();expect(w.balls).toEqual([]);expect(w.heights.every(v=>v===0)).toBe(true);
});
