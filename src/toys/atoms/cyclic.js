// Exact bounded labeled-graph matching for completed ordinary-valence rings.
// Hydrogen leaves are implicit once every valence is filled.
export function heavyGraph(els, edges) {
    const adj=Array.from({length:els.length},()=>new Map());
    for(const [a,b,o] of edges){adj[a].set(b,o);adj[b].set(a,o);}
    const colors=[...els].map((el,i)=>el+':'+[...adj[i]].map(([j,o])=>o+els[j]).sort().join(','));
    return {els,adj,colors,key:colors.slice().sort().join('|')};
}
export function fromAtoms(g, ids) {
    const heavy=ids.filter(i=>g.atoms.get(i).el!=='H');
    const index=new Map(heavy.map((id,i)=>[id,i])),edges=[];
    for(const [i,id] of heavy.entries())for(const [other,o] of g.atoms.get(id).bonds){
        const j=index.get(other);if(j!==undefined&&i<j)edges.push([i,j,o]);
    }
    return heavyGraph(heavy.map(id=>g.atoms.get(id).el).join(''),edges);
}
export function equivalent(a,b) {
    if(a.key!==b.key||a.els.length!==b.els.length)return false;
    const n=a.els.length;
    // Joint refinement gives matching color IDs on both graphs; not a proof
    // of equivalence by itself. The search below checks every edge/non-edge.
    let ca=a.colors,cb=b.colors;
    for(let k=0;k<n;k++){
        const refine=(g,c)=>c.map((v,i)=>v+'|'+[...g.adj[i]].map(([j,o])=>o+':'+c[j]).sort().join(','));
        const aa=refine(a,ca),bb=refine(b,cb);
        const palette=new Map([...new Set([...aa,...bb])].sort().map((v,i)=>[v,String(i)]));
        const na=aa.map(v=>palette.get(v)),nb=bb.map(v=>palette.get(v));
        if(na.slice().sort().join(',')!==nb.slice().sort().join(','))return false;
        const stable=new Set(na).size===new Set(ca).size;
        ca=na;cb=nb;if(stable)break;
    }
    const mapped=new Int16Array(n).fill(-1),used=new Uint8Array(n);
    let budget=20000;
    function solve(depth){
        if(depth===n)return true;
        if(--budget<0)return false;
        let pick=-1,options=null;
        for(let i=0;i<n;i++){
            if(mapped[i]>=0)continue;
            const candidates=[];
            for(let j=0;j<n;j++){
                if(used[j]||ca[i]!==cb[j])continue;
                let ok=true;
                for(let k=0;k<n;k++)if(mapped[k]>=0&&(a.adj[i].get(k)||0)!==(b.adj[j].get(mapped[k])||0)){ok=false;break;}
                if(ok)candidates.push(j);
            }
            if(!candidates.length)return false;
            if(!options||candidates.length<options.length){pick=i;options=candidates;if(options.length===1)break;}
        }
        for(const j of options){
            mapped[pick]=j;used[j]=1;
            if(solve(depth+1))return true;
            mapped[pick]=-1;used[j]=0;
            if(budget<0)break;
        }
        return false;
    }
    return solve(0);
}
