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
