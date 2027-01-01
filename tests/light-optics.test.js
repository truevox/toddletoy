import {prismVertices,rayHit,refract,tracePrism,SPECTRUM} from '../src/toys/light/optics.js';
test('ray intersects the nearest edge and misses when pointed away',()=>{
    const v=prismVertices(300,200,80),p={x:50,y:200};
    const h=rayHit(p,{x:1,y:0},v);
    expect(h.point.x).toBeGreaterThan(200);expect(h.point.x).toBeLessThan(300);
    expect(rayHit(p,{x:-1,y:0},v)).toBeNull();
});
test('refraction bends toward normal on entry and handles total internal reflection',()=>{
    const d={x:Math.sqrt(.5),y:Math.sqrt(.5)},n={x:-1,y:0};
    expect(refract(d,n,1,1.5).y).toBeLessThan(d.y);
    expect(refract(d,n,1.5,1)).toBeNull();
});
test('prism splits entering white beam into distinct emerging directions',()=>{
    const v=prismVertices(300,200,80),p={x:80,y:192},a={x:200,y:192};
    const rays=SPECTRUM.map(([,n])=>tracePrism(p,a,v,n,1000));
    for(const ray of rays){
        expect(ray.some(s=>s.glass)).toBe(true);
        expect(ray.at(-1).glass).toBe(false);
        expect(ray.every(s=>Number.isFinite(s.to.x+s.to.y))).toBe(true);
    }
    expect(Math.abs(rays[0].at(-1).to.y-rays.at(-1).at(-1).to.y)).toBeGreaterThan(5);
});
test('beam misses glass cleanly and remains a single straight ray',()=>{
    const r=tracePrism({x:30,y:30},{x:100,y:30},prismVertices(300,200,80),1.5,600);
    expect(r).toHaveLength(1);expect(r[0].glass).toBe(false);expect(r[0].to.y).toBe(30);
});
test('default flashlight shows all six exiting colors across common board aspect ratios',()=>{
    for(const [w,h] of [[936,390],[360,600],[815,205]]){
        const r=Math.max(16,Math.min(180,Math.min(w,h)*.24));
        const v=prismVertices(.57*w,.49*h,r*.92),source={x:.14*w,y:.47*h},aim={x:.40*w,y:.47*h};
        for(const [,n] of SPECTRUM){
            const segments=tracePrism(source,aim,v,n,Math.hypot(w,h)*2);
            expect(segments).toHaveLength(3);
            expect(segments[1].glass).toBe(true);
            expect(segments[2].glass).toBe(false);
            expect(segments[2].to.x).toBeGreaterThan(segments[2].from.x);
        }
    }
});
