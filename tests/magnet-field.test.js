import {fieldAt,filingGrid} from '../src/toys/magnet/field.js';
test('field directions reverse with pole and fade at distance',()=>{
    const m={x:100,y:100,pole:1};
    expect(fieldAt([m],140,100).x).toBeGreaterThan(0);
    expect(fieldAt([{...m,pole:-1}],140,100).x).toBeLessThan(0);
    expect(fieldAt([m],400,400).strength).toBe(0);
    expect(fieldAt([m],100,100).strength).toBe(0);
});
test('filings grid is deterministic and bounded across viewport sizes',()=>{
    for(const [w,h] of [[300,200],[960,540],[3840,2160]]){
        const p=filingGrid(w,h);
        expect(p).toEqual(filingGrid(w,h));expect(p.length).toBeLessThan(750);
        expect(p.every(v=>v.x>=0&&v.x<=w&&v.y>=0&&v.y<=h)).toBe(true);
    }
});
