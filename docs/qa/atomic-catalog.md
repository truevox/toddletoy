# Offline Atomic catalog generation

Use the official curated 3-star ChEBI SDF LITE archive (see data notice).
Install RDKit 2026.3.6 in an isolated build environment. Example:

    python3 -m pip install rdkit==2026.3.6
    python3 scripts/generate-atomic-catalog.py chebi_lite_3_stars.sdf.gz --source-url https://ftp.ebi.ac.uk/pub/databases/chebi/SDF/chebi_lite_3_stars.sdf.gz --output src/toys/atoms/data/chebi-catalog.json
    npm test -- --runInBand tests/atoms-catalog.test.js tests/atoms-formula.test.js tests/atoms-rules.test.js

The generator uses sanitized RDKit structures, explicit hydrogen expansion,
neutral H/C/N/O normal valences, only bonds 1–3, connected graphs,
2–24 total atoms, no radicals, isotopes or potential stereo. It selects
one preferred source record per exact tree signature or canonical RDKit SMILES for cyclic structures. Rings use heavy-atom adjacency and bounded exact graph isomorphism at runtime. Hand-curated
names and existing translations take priority. The app never queries
ChEBI or uploads atom graphs. Catalog coverage is not a claim that all
structures can be constructed in every joining order, nor that the toy
simulates chemical reactions. Further work: aromatic bonding and stereochemistry policy, more source records, localized common names.
