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

def kekule_variants(edges, aromatic_pairs, n, limit=128):
	# Every aromatic atom retains its original number of incident double
	# bonds. Enumerate only assignments of aromatic edges; nonaromatic
	# edges, element types, attached hydrogen counts and connectivity stay fixed.
	positions=[i for i,(a,b,o) in enumerate(edges) if (min(a,b),max(a,b)) in aromatic_pairs]
	need=[0]*n
	left=[0]*n
	for i in positions:
		a,b,o=edges[i]
		left[a]+=1;left[b]+=1
		if o==2:
			need[a]+=1;need[b]+=1
	work=[e[:] for e in edges];out=[]
	def visit(k):
		if len(out)>limit:
			return
		if k==len(positions):
			if not any(need):
				out.append([e[:] for e in work])
			return
		i=positions[k];a,b,_=edges[i]
		left[a]-=1;left[b]-=1
		for extra in (0,1):
			need[a]-=extra;need[b]-=extra
			if 0<=need[a]<=left[a] and 0<=need[b]<=left[b]:
				work[i][2]=1+extra
				visit(k+1)
			need[a]+=extra;need[b]+=extra
		left[a]+=1;left[b]+=1
	visit(0)
	return out if 0<len(out)<=limit else None

def extract(mol):
	if mol is None:
		return 'parse', None
	if Chem.GetMolSubstanceGroups(mol) or any(a.GetAtomMapNum() for a in mol.GetAtoms()):
		return 'substance_group_or_mapping', None
	if any(a.GetSymbol() not in VALENCE or a.GetFormalCharge() or a.GetIsotope() or a.GetNumRadicalElectrons() for a in mol.GetAtoms()):
		return 'element_charge_isotope_radical', None
	if len(Chem.GetMolFrags(mol)) != 1:
		return 'disconnected', None
	# Preserve whether the source describes a particular stereoisomer.
	# Match connectivity only; never infer stereochemistry from a flat toy.
	stereo_info = Chem.FindPotentialStereo(mol)
	specified = any(i.specified == Chem.StereoSpecified.Specified for i in stereo_info) or any(a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED for a in mol.GetAtoms())
	stereo = 'example' if specified else 'unspecified' if stereo_info else ''
	m = Chem.Mol(mol)
	Chem.RemoveStereochemistry(m)
	m = Chem.AddHs(m)
	n = m.GetNumAtoms()
	if not 2 <= n <= MAX_ATOMS:
		return 'atom_limit', None
	aromatic_pairs = {tuple(sorted((b.GetBeginAtomIdx(),b.GetEndAtomIdx()))) for b in m.GetBonds() if b.GetIsAromatic()}
	canonical = Chem.MolToSmiles(Chem.RemoveAllHs(m), canonical=True, isomericSmiles=False)
	if aromatic_pairs:
		try:
			Chem.Kekulize(m,clearAromaticFlags=True)
		except ValueError:
			return 'kekulize', None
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
		return 'accepted_tree', (signature(nodes), int(cid.split(':')[1]), name, n, stereo)
	# Full valence makes the number of attached H implicit in a heavy-atom graph.
	heavy = [i for i,(el,_) in enumerate(nodes) if el != 'H']
	index = {i:j for j,i in enumerate(heavy)}
	els = ''.join(nodes[i][0] for i in heavy)
	edges = [[index[i],index[j],o] for i in heavy for j,o in nodes[i][1] if j in index and i<j]
	if aromatic_pairs:
		pairs={tuple(sorted((index[a],index[b]))) for a,b in aromatic_pairs}
		variants=kekule_variants(edges,pairs,len(heavy))
		if variants is None:
			return 'variant_limit', None
		# Check each assignment using RDKit aromaticity perception. A matching
		# bond-count vector alone is not enough to certify resonance equivalence.
		valid=[]
		for v in variants:
			trial=Chem.RWMol(m)
			for a,b,o in v:
				trial.GetBondBetweenAtoms(heavy[a],heavy[b]).SetBondType(Chem.BondType.SINGLE if o==1 else Chem.BondType.DOUBLE if o==2 else Chem.BondType.TRIPLE)
			try:
				Chem.SanitizeMol(trial)
				if Chem.MolToSmiles(Chem.RemoveAllHs(trial),canonical=True,isomericSmiles=False)==canonical:
					valid.append(v)
			except ValueError:
				pass
		if not valid:
			return 'variant_validation', None
		return 'accepted_aromatic', (canonical,int(cid.split(':')[1]),name,n,els,valid,stereo)
	return 'accepted_ring', (canonical, int(cid.split(':')[1]), name, n, els, edges, stereo)

def main():
	p=argparse.ArgumentParser()
	p.add_argument('source',type=Path)
	p.add_argument('--source-url',required=True)
	p.add_argument('--output',type=Path,required=True)
	args=p.parse_args()
	counts=Counter(); groups={}; rings={}; aromatic={}
	with gzip.open(args.source,'rb') as src:
		for mol in Chem.ForwardSDMolSupplier(src, sanitize=True, removeHs=False, strictParsing=True):
			status,row=extract(mol);counts[status]+=1
			if row:
				if status == 'accepted_tree':
					sig,cid,name,n,stereo=row
					groups.setdefault(sig,[]).append((cid,name,n,stereo))
				else:
					sig,cid,name,n,els,edges,stereo=row
					(aromatic if status=='accepted_aromatic' else rings).setdefault(sig,[]).append((cid,name,n,els,edges,stereo))
	# Equivalent graph records are aliases, not extra structures; stable preferred
	# record selection favors shorter names, then ChEBI ID. Retain provenance.
	rows=[]
	for sig,records in sorted(groups.items()):
		cid,name,n,stereo=min(records,key=lambda r:(r[-1]=='example',len(r[1]),r[0],r[1]))
		rows.append([sig,cid,name,n,stereo])
	ring_rows=[]
	for sig,records in sorted(rings.items()):
		cid,name,n,els,edges,stereo=min(records,key=lambda r:(r[-1]=='example',len(r[1]),r[0],r[1]))
		ring_rows.append([els,edges,cid,name,n,stereo])
	aromatic_rows=[]
	for sig,records in sorted(aromatic.items()):
		cid,name,n,els,variants,stereo=min(records,key=lambda r:(r[-1]=='example',len(r[1]),r[0],r[1]))
		aromatic_rows.append([els,variants,cid,name,n,stereo])
	meta={'source':args.source_url,'sha256':hashlib.file_digest(args.source.open('rb'),'sha256').hexdigest(),'license':'CC BY 4.0','rdkit':rdBase.rdkitVersion,'maxAtoms':MAX_ATOMS,'counts':dict(sorted(counts.items())),'unique':len(rows),'cyclicUnique':len(ring_rows),'aromaticUnique':len(aromatic_rows),'aromaticVariants':sum(len(r[1]) for r in aromatic_rows),'stereoCounts':dict(Counter(r[-1] or 'none' for r in rows+ring_rows+aromatic_rows))}
	args.output.write_text(json.dumps({'meta':meta,'rows':rows,'rings':ring_rows,'aromatic':aromatic_rows},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
	print(json.dumps(meta,indent=2))
if __name__=='__main__':
	main()
