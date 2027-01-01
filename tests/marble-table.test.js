import {MarbleWorld,STEP,BALL_LIMIT,PIECE_LIMIT,segment,closestPoint,collideSegment,pieceGeometry} from '../src/toys/marble/physics.js';

function empty(){const w=new MarbleWorld(600,400);w.balls=[];w.pieces=[];return w;}
function tick(w,n=120){for(let i=0;i<n;i++)w.step(STEP);}
describe('Marble Table bounded fixed-step physics',()=>{
    test('closest point clamps to segment endpoints; ramp geometry rotates',()=>{
        expect(closestPoint(-5,3,segment(0,0,10,0))).toEqual([0,0]);
        expect(closestPoint(5,3,segment(0,0,10,0))).toEqual([5,0]);
        const w=empty(),p=w.addPiece('ramp',200,200,Math.PI/2),[s]=pieceGeometry(p).lines;
        expect(s.ax).toBeCloseTo(200);expect(s.bx).toBeCloseTo(200);expect(s.by-s.ay).toBeCloseTo(2*p.size);
    });
    test('gravity drops a ball and the floor retains it',()=>{
        const w=empty(),b=w.addBall(200,20);tick(w,30);expect(b.y).toBeGreaterThan(20);expect(b.vy).toBeGreaterThan(0);
        tick(w,700);expect(b.y).toBeCloseTo(390);expect(Math.abs(b.vy)).toBeLessThan(20);
    });
    test('a horizontal ramp catches falling balls rather than tunneling',()=>{
        const w=empty(),p=w.addPiece('ramp',250,160),b=w.addBall(250,15);
        tick(w,300);expect(b.y).toBeCloseTo(146,0);expect(b.x).toBeCloseTo(p.x);
    });
    test.each([.35,-.35])('inclined ramp %s rolls ball downhill',angle=>{
        const w=empty(),p=w.addPiece('ramp',300,180,angle),b=w.addBall(300,125);
        tick(w,120);expect((b.x-p.x)*Math.sign(angle)).toBeGreaterThan(20);
    });
    test('funnel leaves a passable exit and a bumper deflects a moving marble',()=>{
        const w=empty();w.addPiece('funnel',300,200);const b=w.addBall(300,30);
        tick(w,240);expect(b.y).toBeGreaterThan(240);
        const w2=empty(),p=w2.addPiece('bumper',300,180),b2=w2.addBall(290,30);tick(w2,105);
        expect(b2.x).toBeLessThan(p.x-15);
    });
    test('held pieces and marbles stay movable; removal and limits work',()=>{
        const w=empty(),b=w.addBall(100,100);b.held=true;tick(w);expect(b.y).toBe(100);
        w.move(b,150,80);w.releaseAll();tick(w,30);expect(b.y).toBeGreaterThan(80);
        w.remove(b);expect(w.balls).toHaveLength(0);
        for(let i=0;i<BALL_LIMIT+4;i++)w.addBall();
        for(let i=0;i<PIECE_LIMIT+4;i++)w.addPiece('ramp');
        expect(w.balls).toHaveLength(BALL_LIMIT);expect(w.pieces).toHaveLength(PIECE_LIMIT);
        tick(w,240);w.resize(320,170);tick(w,240);
        for(const b of w.balls){expect(Number.isFinite(b.x+b.y+b.vx+b.vy)).toBe(true);expect(b.x).toBeGreaterThanOrEqual(b.r);expect(b.x).toBeLessThanOrEqual(w.width-b.r);expect(b.y).toBeLessThanOrEqual(w.height-b.r);}
    });
    test('segment contact does not bounce a ball already moving away',()=>{
        const b={x:50,y:90,r:10,vx:0,vy:-100};
        expect(collideSegment(b,segment(0,100,100,100))).toBe(true);expect(b.vy).toBe(-100);
    });
});

describe('Marble polish',()=>{
    test('curved track is continuous and catches a ball without tunneling',()=>{
        const w=empty(),p=w.addPiece('curve',300,180);
        const g=pieceGeometry(p);expect(g.lines).toHaveLength(12);
        for(let i=1;i<g.lines.length;i++){
            expect(g.lines[i].ax).toBeCloseTo(g.lines[i-1].bx);
            expect(g.lines[i].ay).toBeCloseTo(g.lines[i-1].by);
        }
        const b=w.addBall(300,30);tick(w,350);
        expect(b.y).toBeLessThan(220);expect(b.y).toBeGreaterThan(140);
    });
    test('strong impacts produce one bounded event per fixed step, quiet resting contacts do not',()=>{
        const w=empty();w.addPiece('ramp',300,180);w.addBall(300,20);
        const hits=[];for(let i=0;i<600;i++){const hit=w.step();if(hit)hits.push(hit);}
        expect(hits.length).toBeGreaterThan(0);expect(hits.length).toBeLessThan(10);
        expect(hits.every(h=>h.strength>45&&Number.isFinite(h.x+h.y))).toBe(true);
        expect(w.step()).toBeNull();
    });
    test('loop returns only settled floor marbles and manual return leaves held balls alone',()=>{
        const w=empty(),b=w.addBall(200,390),held=w.addBall(500,200);held.held=true;
        w.loop=true;tick(w,90);expect(b.y).toBeLessThan(40);expect(held.y).toBe(200);
        w.loop=false;w.move(b,200,390);tick(w,150);expect(b.y).toBeCloseTo(390);
        w.returnAll();expect(b.y).toBe(14);expect(held.y).toBe(200);
    });
});
