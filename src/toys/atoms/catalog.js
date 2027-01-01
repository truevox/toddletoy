// Generated from ChEBI's curated SDF, not a live API. See data/NOTICE.md.
import catalog from './data/chebi-catalog.json';
export const catalogMeta = Object.freeze(catalog.meta);
export const catalogRows = catalog.rows;
const bySignature = new Map(catalogRows.map(([signature,id])=>[signature,'chebi:'+id]));
const byName = new Map(catalogRows.map(([,id,name])=>['chebi:'+id,name]));
export const catalogIdentify = signature => bySignature.get(signature) || null;
export const catalogName = key => byName.get(key) || '';
