import {makePieces,makeShadow,radiusFor,movePiece,hitPiece} from '../src/toys/light/model.js';

describe('Light Table model',()=>{
    test('separate light and filter models have the correct primary channels',()=>{
        expect(makePieces('lights').map(p=>p.color)).toEqual(['#ff0000','#00ff00','#0000ff']);
        expect(makePieces('filters').map(p=>p.color)).toEqual(['#00ffff','#ff00ff','#ffff00']);
        expect(makePieces('lights')).not.toBe(makePieces('lights'));
        expect(makeShadow().id).toBe('shadow');
    });
    test('drag clamps to accessible board bounds and ignores invalid coordinates',()=>{
        const p=makePieces('lights')[0];
        movePiece(p,-100,2000,400,300);
        expect(p.x).toBeCloseTo(25/400);expect(p.y).toBeCloseTo(275/300);
        const old={...p};movePiece(p,NaN,0,400,300);expect(p).toEqual(old);
        movePiece(p,50,50,20,20);expect(p.x).toBe(.5);expect(p.y).toBe(.5);
    });
    test('picks topmost light without stealing a piece held by another finger',()=>{
        const pieces=makePieces('lights');pieces.forEach(p=>{p.x=.5;p.y=.5;});
        expect(hitPiece(pieces,100,100,200,200,50).id).toBe('blue');
        expect(hitPiece(pieces,100,100,200,200,50,new Set(['blue'])).id).toBe('green');
        expect(hitPiece(pieces,0,0,200,200,50)).toBeNull();
        expect(radiusFor(4000,3000)).toBe(180);
    });
});
