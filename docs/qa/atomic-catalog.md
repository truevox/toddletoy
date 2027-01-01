# Offline Atomic catalog generation

Use the official curated 3-star ChEBI SDF LITE archive (see data notice).
Install RDKit 2026.3.6 in an isolated build environment. Example:

    python3 -m pip install rdkit==2026.3.6
    python3 scripts/generate-atomic-catalog.py chebi_lite_3_stars.sdf.gz --source-url https://ftp.ebi.ac.uk/pub/databases/chebi/SDF/chebi_lite_3_stars.sdf.gz --output src/toys/atoms/data/chebi-catalog.json
    npm test -- --runInBand tests/atoms-catalog.test.js tests/atoms-formula.test.js tests/atoms-rules.test.js

The generator uses sanitized RDKit structures, explicit hydrogen expansion,
neutral H/C/N/O normal valences, only bonds 1–3, connected graphs,
2–24 total atoms, no radicals or isotopes. Stereochemistry is intentionally unspecified at runtime. It selects
one preferred source record per exact tree signature or canonical RDKit SMILES for cyclic structures. Rings use heavy-atom adjacency and bounded exact graph isomorphism at runtime. Hand-curated
names and existing translations take priority. The app never queries
ChEBI or uploads atom graphs. Catalog coverage is not a claim that all
structures can be constructed in every joining order, nor that the toy
simulates chemical reactions. Further work: optional explicit stereochemistry, more source records, localized common names.

Aromatic extension: exclude substance groups (e.g. polymer repeats) and atom mappings. Enumerate the valence-preserving assignments of single/double bonds on aromatic edges, capped at 128 per molecule. Verify every variant by RDKit sanitization and canonical aromatic SMILES equality before export. Runtime uses exact integer-bond graph matches for all validated variants. Aromatic classification is drawn in the label; electron delocalization is not simulated. The curated source yields 560 acyclic, 241 non-aromatic cyclic and 1,264 aromatic structures (2,065 distinct), with 2,507 aromatic variants. Five previously accepted non-aromatic records were removed by the stricter filter.

Connectivity extension: detect potential/explicit stereo in the original source, then remove stereo before graph generation. Collapse records with identical connectivity and prefer a source record without specified stereochemistry over a named stereoisomer. Keep a per-record flag (none, unspecified, or example). Show “stereo unspecified” and qualify speech for both stereo-related cases; specific source names are prefixed “Connectivity of”. 1,153 trees + 578 non-aromatic cyclic + 1,473 aromatic = 3,204 distinct connectivities; 2,894 aromatic variants; 686 general stereo-unspecified names and 453 specific examples. No 3D stereochemical assignment, reaction prediction, or assumption that unspecified means racemic.
