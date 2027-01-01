// Generated from ChEBI's curated SDF, not a live API. See data/NOTICE.md.
import catalog from './data/chebi-catalog.json';
import {heavyGraph,fromAtoms,equivalent} from './cyclic.js';
export const catalogMeta = Object.freeze(catalog.meta);
export const catalogRows = catalog.rows;
const bySignature = new Map(catalogRows.map(([signature,id])=>[signature,'chebi:'+id]));
const byName = new Map(catalogRows.map(([,id,name])=>['chebi:'+id,name]));
export const catalogIdentify = signature => bySignature.get(signature) || null;
export const catalogName = key => byName.get(key) || '';

export const cyclicRows = catalog.rings;
const buckets = new Map();
for(const [els,edges,id,name,n] of cyclicRows){
    const graph=heavyGraph(els,edges);
    const entries=buckets.get(graph.key)||[];
    entries.push({graph,id,n});buckets.set(graph.key,entries);
    byName.set('chebi:'+id,name);
}
export function cyclicIdentify(g,ids){
    const query=fromAtoms(g,ids);
    for(const entry of buckets.get(query.key)||[]){
        if(entry.n===ids.length&&equivalent(query,entry.graph))return 'chebi:'+entry.id;
    }
    return null;
}
