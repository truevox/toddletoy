import { createGraph, addAtom, setOrder, component } from '../src/toys/atoms/rules.js';
import { KNOWN, identify, formulaFor, displayFormula } from '../src/toys/atoms/molecules.js';

function build(els,holds){
    const g=createGraph(), ids=[...els].map(el=>addAtom(g,el));
    for(const [a,b,n] of holds)setOrder(g,ids[a],ids[b],n);
    return [g,component(g,ids[0])];
}

test.each(Object.entries(KNOWN))('%s matches structure, not insertion order', (key,[els,holds])=>{
    const order=[...els].reverse().join('');
    const [g,ids]=build(order,holds.map(([a,b,n])=>[els.length-1-a,els.length-1-b,n]));
    expect(identify(g,ids)).toBe(key);
});
test('Hill formulas count actual connected atoms; isomers have same composition but distinct names',()=>{
    for(const key of ['ethanol','dimethylEther']){
        const [g,ids]=build(...KNOWN[key]);expect(formulaFor(g,ids)).toBe('C2H6O');
        expect(identify(g,ids)).toBe(key);
    }
    const [g,ids]=build(...KNOWN.h2o);addAtom(g,'C');expect(formulaFor(g,ids)).toBe('H2O');
    expect(displayFormula('C12H22O11')).toBe('C₁₂H₂₂O₁₁');
});
test('unrecognized complete structure keeps its formula without inventing a name',()=>{
    const [g,ids]=build('H'+'O'.repeat(21)+'H',Array.from({length:22},(_,i)=>[i,i+1,1]));
    expect(identify(g,ids)).toBeNull();expect(formulaFor(g,ids)).toBe('H2O21');
});
