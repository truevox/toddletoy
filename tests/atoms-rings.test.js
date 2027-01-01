import {cyclicRows,catalogMeta,stereoMode} from '../src/toys/atoms/catalog.js';
import {identify,formulaFor} from '../src/toys/atoms/molecules.js';
import {nameOf} from '../src/toys/atoms/names.js';
import {heavyGraph,equivalent} from '../src/toys/atoms/cyclic.js';
import {createGraph,addAtom,setOrder,freeHands,canCloseRing,closeRing,component,breakBond,meeting,meet,ringAngle,isComplete} from '../src/toys/atoms/rules.js';
import {World} from '../src/toys/atoms/world.js';
import {computeLayout} from '../src/toys/atoms/layout.js';

function build(row, reverse=false, skip=-1, world=null){
    const [els,edges]=row,g=world?.graph||createGraph(),ids=[];
    const order=Array.from({length:els.length},(_,i)=>i);if(reverse)order.reverse();
    const add=el=>world?world.add(el,world.layout.w/2+(g.atoms.size%4)*40,world.layout.trayTop*.4+Math.floor(g.atoms.size/4)*40):addAtom(g,el);
    for(const i of order)ids[i]=add(els[i]);
    for(const [a,b,n] of edges)setOrder(g,ids[a],ids[b],n);
    for(const id of ids){const h=freeHands(g,id);for(let j=0;j<h;j++)setOrder(g,id,add('H'),1);}
    if(skip>=0){const [a,b]=edges[skip];setOrder(g,ids[a],ids[b],0);}
    return {g,ids,all:component(g,ids[0])};
}
test('all cyclic entries survive exact recognition with atom IDs reordered',()=>{
    expect(cyclicRows.length).toBe(catalogMeta.cyclicUnique);
    expect(cyclicRows.length).toBe(578);
    for(const row of cyclicRows){
        const [, ,cid,name,n,mode]=row;
        const {g,all}=build(row,true);
        expect(all.length).toBe(n);
        expect(isComplete(g,all)).toBe(true);
        const key=identify(g,all);
        expect(key).toBe('chebi:'+cid);expect(nameOf(key,'en')).toBe(name);expect(stereoMode(key)).toBe(mode);
    }
});
test('exact matcher rejects graphs with identical local labels and degrees',()=>{
    const a=heavyGraph('CCCCCC',[[0,1,1],[1,2,1],[2,0,1],[3,4,1],[4,5,1],[5,3,1],[0,3,1],[1,4,1],[2,5,1]]);
    const b=heavyGraph('CCCCCC',[0,1,2].flatMap(i=>[3,4,5].map(j=>[i,j,1])));
    expect(a.key).toBe(b.key);expect(equivalent(a,b)).toBe(false);
});
test('explicit closure respects free valence, adjacency and connectedness; opening restores incomplete graph',()=>{
    const row=cyclicRows.find(r=>r[2]===30365);
    const {g,ids,all}=build(row,false,1);
    expect(isComplete(g,all)).toBe(false);
    expect(meeting(g,ids[0],ids[2])).toBeNull();
    expect(canCloseRing(g,ids[0],ids[1])).toBe(false);
    expect(canCloseRing(g,ids[0],addAtom(g,'C'))).toBe(false);
    expect(closeRing(g,ids[0],ids[2])).toBe(true);
    expect(closeRing(g,ids[0],ids[2])).toBe(false);
    expect(identify(g,all)).toBe('chebi:30365');
    expect(formulaFor(g,all)).toBe('C3H6');
    expect(ringAngle(g,ids[0],ids[1],ids[2])).toBeCloseTo(Math.PI/3);
    expect(breakBond(g,ids[0],ids[2])).toBe(true);
    expect(identify(g,all)).toBeNull();
});
test('closed rings remain finite, connected and bounded in live physics',()=>{
    for(const [width,height] of [[393,851],[851,393],[1024,768]]){
        const world=new World(computeLayout(width,height));
        const row=cyclicRows.find(r=>r[2]===27561),{ids}=build(row,false,1,world);
        expect(world.closeRing(ids[0],ids[2])).toBe(true);
        for(let i=0;i<360;i++)world.step(1/120);
        expect(world.done.size).toBe(1);
        expect([...world.done.values()][0].key).toBe('chebi:27561');
        for(const b of world.bodies.values())expect(Number.isFinite(b.x+b.y+b.vx+b.vy)).toBe(true);
    }
});

test.each([['C','chebi:30365'],['O','chebi:27561']])('normal joining followed by Ring can actually assemble %s bridge', (middle,key)=>{
    const g=createGraph(),ends=[addAtom(g,'C'),addAtom(g,'C')],bridge=addAtom(g,middle);
    for(const c of [...ends,...(middle==='C'?[bridge]:[])]){
        for(let j=0;j<2;j++)expect(meet(g,c,addAtom(g,'H'))).toBeTruthy();
    }
    expect(meet(g,ends[0],bridge)).toBeTruthy();
    expect(meet(g,ends[1],bridge).kind).toBe('loosen');
    expect(freeHands(g,ends[0])).toBe(1);
    expect(freeHands(g,ends[1])).toBe(1);
    expect(closeRing(g,...ends)).toBe(true);
    expect(identify(g,component(g,bridge))).toBe(key);
});
