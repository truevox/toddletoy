import {aromaticRows,catalogMeta,isAromatic,stereoMode} from '../src/toys/atoms/catalog.js';
import {identify,formulaFor} from '../src/toys/atoms/molecules.js';
import {nameOf} from '../src/toys/atoms/names.js';
import {createGraph,addAtom,addHand,canAddHand,component,freeHands,isComplete,orderBetween,breakBond} from '../src/toys/atoms/rules.js';

function build(els,edges,reverse=false){
    const g=createGraph(),ids=[];
    const order=Array.from({length:els.length},(_,i)=>i);
    if(reverse)order.reverse();
    for(const i of order)ids[i]=addAtom(g,els[i]);
    for(const [a,b,n] of edges)for(let j=0;j<n;j++)expect(addHand(g,ids[a],ids[b])).toBe(true);
    for(const id of ids){
        const h=freeHands(g,id);
        for(let j=0;j<h;j++)expect(addHand(g,id,addAtom(g,'H'))).toBe(true);
    }
    return {g,ids,all:component(g,ids[0])};
}
test('every validated aromatic arrangement reconstructs and identifies exactly',()=>{
    expect(aromaticRows.length).toBe(catalogMeta.aromaticUnique);
    expect(aromaticRows.length).toBe(1473);
    let count=0;
    for(const [els,variants,cid,name,n,mode] of aromaticRows){
        for(const edges of variants){
            const {g,all}=build(els,edges,true);
            expect(all.length).toBe(n);
            expect(isComplete(g,all)).toBe(true);
            const key=identify(g,all);
            expect(key).toBe('chebi:'+cid);
            expect(nameOf(key,'en')).toBe(name);
            expect(isAromatic(key)).toBe(true);expect(stereoMode(key)).toBe(mode);
            count++;
        }
    }
    expect(count).toBe(catalogMeta.aromaticVariants);
},30000);

test('benzene and cyclohexane have distinct formula and aromatic classification',()=>{
    const row=aromaticRows.find(r=>r[3]==='benzene');
    expect(row[1].length).toBe(2);
    for(const edges of row[1]){
        const {g,all}=build(row[0],edges);
        expect(formulaFor(g,all)).toBe('C6H6');
        expect(nameOf(identify(g,all),'en')).toBe('benzene');
    }
    const {g,all}=build('CCCCCC',Array.from({length:6},(_,i)=>[i,(i+1)%6,1]));
    expect(formulaFor(g,all)).toBe('C6H12');
    expect(nameOf(identify(g,all),'en')).toBe('cyclohexane');
    expect(isAromatic(identify(g,all))).toBe(false);
});

test('one-hand control rejects self-bonds, full atoms and a fourth bond',()=>{
    const g=createGraph(),a=addAtom(g,'C'),b=addAtom(g,'C'),h=addAtom(g,'H');
    expect(addHand(g,a,a)).toBe(false);
    for(let i=0;i<3;i++)expect(addHand(g,a,b)).toBe(true);
    expect(canAddHand(g,a,b)).toBe(false);
    expect(addHand(g,a,b)).toBe(false);
    expect(orderBetween(g,a,b)).toBe(3);
    expect(addHand(g,a,h)).toBe(true);
    expect(addHand(g,b,h)).toBe(false);
    expect(breakBond(g,a,b)).toBe(true);
    expect(orderBetween(g,a,b)).toBe(0);
});
