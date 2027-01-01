import {catalogRows,catalogMeta,catalogName} from '../src/toys/atoms/catalog.js';
import {KNOWN,identify,signature} from '../src/toys/atoms/molecules.js';
import {nameOf,spokenNames} from '../src/toys/atoms/names.js';
import {createGraph,addAtom,setOrder,component,isComplete} from '../src/toys/atoms/rules.js';

// Rebuild each serialized tree, with independent allocation of atom IDs.
function graphFromSignature(s){
    let at=0;
    const g=createGraph();
    const walk=()=>{
        const el=s[at++];if(!'CHNO'.includes(el)||s[at++]!=='(')throw Error('bad atom');
        const id=addAtom(g,el);
        while(s[at]!==')'){
            const order=Number(s[at++]);if(![1,2,3].includes(order))throw Error('bad bond');
            const child=walk();setOrder(g,id,child,order);
            if(s[at]===',')at++;
            else if(s[at]!==')')throw Error('bad separator');
        }
        at++;return id;
    };
    const root=walk();if(at!==s.length)throw Error('trailing data');
    return [g,component(g,root)];
}

test('every catalog row round-trips to exact valid complete graph and name',()=>{
    expect(catalogRows.length).toBe(catalogMeta.unique);
    expect(new Set(catalogRows.map(r=>r[0])).size).toBe(catalogRows.length);
    let imported=0;
    for(const [sig,id,name,n] of catalogRows){
        const [g,ids]=graphFromSignature(sig);
        expect(ids.length).toBe(n);expect(n).toBeLessThanOrEqual(24);
        expect(isComplete(g,ids)).toBe(true);
        expect(signature(g.atoms,ids)).toBe(sig);
        const key=identify(g,[...ids].reverse());
        expect(key).toBeTruthy();
        if(key.startsWith('chebi:')){
            expect(key).toBe('chebi:'+id);
            expect(nameOf(key,'es')).toBe(name);
            expect(catalogName(key)).toBe(name);imported++;
        }else expect(KNOWN[key]).toBeTruthy();
    }
    console.log('Imported distinct structures beyond built-ins:',imported);
    expect(imported).toBeGreaterThan(500);
});

test('recognizes hydrazine from actual complete graph, not just formula',()=>{
    const [g,ids]=graphFromSignature('H(1N(1H(),1N(1H(),1H())))');
    const key=identify(g,ids);expect(key).toBe('chebi:15571');
    expect(nameOf(key,'en')).toBe('hydrazine');
    expect(spokenNames(key,{getConfig:()=>({languages:{enabled:[{code:'en'},{code:'es'}]}})})).toEqual([{text:'hydrazine',lang:'en-US'}]);
});
test('unsupported rings cannot enter tree signature recursion',()=>{
    const g=createGraph(),ids=Array.from({length:3},()=>addAtom(g,'O'));
    for(let i=0;i<3;i++)setOrder(g,ids[i],ids[(i+1)%3],1);
    expect(isComplete(g,ids)).toBe(true);expect(identify(g,ids)).toBeNull();
});
