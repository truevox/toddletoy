#!/usr/bin/env python3
"""Generate a conservative offline dictionary from ChEBI SDF (CC BY 4.0).
Build-time RDKit only; no runtime chemistry service. See docs/qa/atomic-catalog.md.
"""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re
from rdkit import Chem, RDLogger, rdBase

VALENCE = {'H': 1, 'C': 4, 'N': 3, 'O': 2}
MAX_ATOMS = 24
RDLogger.DisableLog('rdApp.*')

def signature(nodes):
	def walk(i, parent):
		return nodes[i][0] + '(' + ','.join(sorted(str(order) + walk(j, i) for j, order in nodes[i][1] if j != parent)) + ')'
	return min(walk(i, -1) for i in range(len(nodes)))

def extract(mol):
	if mol is None:
		return 'parse', None
	if any(a.GetSymbol() not in VALENCE or a.GetFormalCharge() or a.GetIsotope() or a.GetNumRadicalElectrons() for a in mol.GetAtoms()):
		return 'element_charge_isotope_radical', None
	if len(Chem.GetMolFrags(mol)) != 1:
		return 'disconnected', None
	# The toy has no stereochemistry. Do not identify a particular stereoisomer
	# or assign a specific name where stereo would be required.
	if Chem.FindPotentialStereo(mol) or any(a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED for a in mol.GetAtoms()):
		return 'stereochemistry', None
	m = Chem.AddHs(mol)
	n = m.GetNumAtoms()
	if not 2 <= n <= MAX_ATOMS:
		return 'atom_limit', None
	nodes = [(a.GetSymbol(), []) for a in m.GetAtoms()]
	for b in m.GetBonds():
		order = b.GetBondTypeAsDouble()
		if order not in (1,2,3) or b.GetIsAromatic():
			return 'bond_order', None
		i,j = b.GetBeginAtomIdx(),b.GetEndAtomIdx()
		nodes[i][1].append((j,int(order)))
		nodes[j][1].append((i,int(order)))
	if any(sum(o for _,o in bonds) != VALENCE[el] for el,bonds in nodes):
		return 'valence', None
	name = mol.GetProp('ChEBI NAME').strip() if mol.HasProp('ChEBI NAME') else ''
	cid = mol.GetProp('ChEBI ID').strip() if mol.HasProp('ChEBI ID') else ''
	if not re.fullmatch(r'CHEBI:\d+',cid) or not name or len(name)>100 or any(ord(c)<32 for c in name):
		return 'name_or_id', None
	# ChEBI names can include generic classes; refuse wildcard structural entries.
	if m.GetNumBonds() == n-1:
		return 'accepted_tree', (signature(nodes), int(cid.split(':')[1]), name, n)
	# Full valence makes the number of attached H implicit in a heavy-atom graph.
	heavy = [i for i,(el,_) in enumerate(nodes) if el != 'H']
	index = {i:j for j,i in enumerate(heavy)}
	els = ''.join(nodes[i][0] for i in heavy)
	edges = [[index[i],index[j],o] for i in heavy for j,o in nodes[i][1] if j in index and i<j]
	canonical = Chem.MolToSmiles(Chem.RemoveHs(m), canonical=True, isomericSmiles=False)
	return 'accepted_ring', (canonical, int(cid.split(':')[1]), name, n, els, edges)

def main():
	p=argparse.ArgumentParser()
	p.add_argument('source',type=Path)
	p.add_argument('--source-url',required=True)
	p.add_argument('--output',type=Path,required=True)
	args=p.parse_args()
	counts=Counter(); groups={}; rings={}
	with gzip.open(args.source,'rb') as src:
		for mol in Chem.ForwardSDMolSupplier(src, sanitize=True, removeHs=False, strictParsing=True):
			status,row=extract(mol);counts[status]+=1
			if row:
				if status == 'accepted_tree':
					sig,cid,name,n=row
					groups.setdefault(sig,[]).append((cid,name,n))
				else:
					sig,cid,name,n,els,edges=row
					rings.setdefault(sig,[]).append((cid,name,n,els,edges))
	# Equivalent graph records are aliases, not extra structures; stable preferred
	# record selection favors shorter names, then ChEBI ID. Retain provenance.
	rows=[]
	for sig,records in sorted(groups.items()):
		cid,name,n=min(records,key=lambda r:(len(r[1]),r[0],r[1]))
		rows.append([sig,cid,name,n])
	ring_rows=[]
	for sig,records in sorted(rings.items()):
		cid,name,n,els,edges=min(records,key=lambda r:(len(r[1]),r[0],r[1]))
		ring_rows.append([els,edges,cid,name,n])
	meta={'source':args.source_url,'sha256':hashlib.file_digest(args.source.open('rb'),'sha256').hexdigest(),'license':'CC BY 4.0','rdkit':rdBase.rdkitVersion,'maxAtoms':MAX_ATOMS,'counts':dict(sorted(counts.items())),'unique':len(rows),'cyclicUnique':len(ring_rows)}
	args.output.write_text(json.dumps({'meta':meta,'rows':rows,'rings':ring_rows},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
	print(json.dumps(meta,indent=2))
if __name__=='__main__':
	main()
