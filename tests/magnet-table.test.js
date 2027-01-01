import {MagnetWorld,STEP,MAX_PIECES} from '../src/toys/magnet/model.js';

function empty(){const w=new MagnetWorld(600,400);w.pieces=[];return w;}
function tick(w,n=120){for(let i=0;i<n;i++)w.step(STEP);}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

describe('Magnet Table qualitative physics',()=>{
    test('opposite faces attract; same faces repel; flipping reverses the force',()=>{
        const w=empty(),a=w.add('magnet',220,200,1),b=w.add('magnet',320,200,-1);
        const before=distance(a,b);tick(w,45);expect(distance(a,b)).toBeLessThan(before);
        w.move(a,220,200);w.move(b,320,200);w.flip(b);tick(w,45);
        expect(distance(a,b)).toBeGreaterThan(before);
    });
    test.each([1,-1])('steel attracts to pole %s, wood does not',pole=>{
        const w=empty(),m=w.add('magnet',200,200,pole),s=w.add('steel',290,200),wood=w.add('wood',200,290);
        m.held=true;tick(w,60);
        expect(distance(m,s)).toBeLessThan(90);
        expect(wood.x).toBe(200);expect(wood.y).toBe(290);
    });
    test('steel has temporary local polarization; far away and unmagnetized steel do not attract',()=>{
        const w=empty(),a=w.add('steel',200,200),b=w.add('steel',250,200);
        tick(w);expect(distance(a,b)).toBe(50);
        const m=w.add('magnet',145,200);m.held=true;a.held=true;
        tick(w,1);expect(b.fx).toBeLessThan(0);expect(w.polarize(a)[0]).toBeGreaterThan(0);
        w.pieces=w.pieces.filter(p=>p!==m);expect(w.polarize(a)).toEqual([0,0]);
    });
    test('held magnets stay put, collision pushes wood and release clears held state',()=>{
        const w=empty(),a=w.add('magnet',200,200),b=w.add('wood',220,200);
        a.held=true;tick(w,4);expect(a.x).toBe(200);expect(b.x).toBeGreaterThanOrEqual(243-1e-5);
        w.releaseAll();expect(a.held).toBe(false);
    });
    test('bounded population, finite motion and resize',()=>{
        const w=empty();for(let i=0;i<MAX_PIECES+10;i++)w.add(i%2?'magnet':'steel',300,200);
        expect(w.pieces.length).toBe(MAX_PIECES);
        expect(w.add('invalid')).toBeNull();
        tick(w,240);w.resize(320,190);tick(w,240);
        for(const p of w.pieces){expect(Number.isFinite(p.x+p.y+p.vx+p.vy)).toBe(true);expect(p.x).toBeGreaterThanOrEqual(p.r);expect(p.x).toBeLessThanOrEqual(w.width-p.r);expect(p.y).toBeGreaterThanOrEqual(p.r);expect(p.y).toBeLessThanOrEqual(w.height-p.r);}
    });
});

describe('Magnet polish field',()=>{
    test('opposite poles reinforce the field between them; same poles cancel',()=>{
        const w=empty(),a=w.add('magnet',150,200,1),b=w.add('magnet',250,200,-1);
        const p={x:200,y:200};expect(w.polarize(p)[0]).toBeGreaterThan(0);
        w.flip(b);expect(w.polarize(p)).toEqual([0,0]);
        w.flip(a);expect(w.polarize(p)[0]).toBeLessThan(0);
    });
    test('strong collision gives feedback, resting contacts stay quiet',()=>{
        const w=empty(),a=w.add('wood',200,200),b=w.add('wood',240,200);
        a.vx=200;b.vx=-200;
        let hit=null;for(let i=0;i<10;i++)hit=w.step()||hit;
        expect(hit.strength).toBeGreaterThan(32);
        let count=0;for(let i=0;i<600;i++)if(w.step())count++;
        expect(count).toBeLessThan(5);
    });
});
