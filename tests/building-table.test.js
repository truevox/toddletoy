import {BuildingWorld,LIMIT,KINDS} from '../src/toys/building/model.js';
const tick=(w,n)=>{for(let i=0;i<n;i++)w.step();};
test('gravity settles blocks into a stable stack; tumble changes the structure',()=>{
    const w=new BuildingWorld(480,320),a=w.add('block',240,290);
    tick(w,240);
    const b=w.add('block',240,160);
    tick(w,720);
    expect(a.body.position.y).toBeGreaterThan(280);
    expect(b.body.position.y).toBeLessThan(a.body.position.y-30);
    expect(Math.abs(b.body.position.x-a.body.position.x)).toBeLessThan(5);
    const before=b.body.position.x;w.tumble();tick(w,180);
    expect(Math.abs(b.body.position.x-before)).toBeGreaterThan(5);
});
test('held pieces are fixed, rotatable and released into gravity',()=>{
    const w=new BuildingWorld(),p=w.add('beam',180,80);
    expect(w.grab(p)).toBe(true);expect(w.grab(p)).toBe(false);
    w.place(p,200,90);w.rotate(p,Math.PI/4);tick(w,100);
    expect(p.body.position.y).toBeCloseTo(90);expect(p.body.angle).toBeCloseTo(Math.PI/4);
    w.release(p);tick(w,120);expect(p.body.position.y).toBeGreaterThan(100);
});
test('five shape types, finite bounded bodies, reset and object cap',()=>{
    const w=new BuildingWorld(600,400);
    for(const [i,k] of KINDS.entries())expect(w.add(k,60+i*110,80)).toBeTruthy();
    expect(w.at(60,80).kind).toBe('block');
    for(let i=0;i<40;i++)w.add('block',100+i*8,140);
    expect(w.pieces.length).toBe(LIMIT);
    w.resize(380,280);tick(w,600);
    expect(w.pieces.every(p=>Number.isFinite(p.body.position.x+p.body.position.y+p.body.angle)&&p.body.position.x>=-2&&p.body.position.x<=382&&p.body.position.y>=-2&&p.body.position.y<=282)).toBe(true);
    w.reset();expect(w.pieces).toHaveLength(0);expect(w.engine.world.bodies).toHaveLength(4);
});
test('roof starts with an upward apex and flat base',()=>{
    const w=new BuildingWorld(),p=w.add('triangle',240,80);
    const v=p.body.vertices.slice().sort((a,b)=>a.y-b.y);
    expect(v[0].y).toBeLessThan(p.body.position.y);
    expect(v[0].x).toBeCloseTo(p.body.position.x,1);
    expect(v[1].y).toBeCloseTo(v[2].y,1);
});
