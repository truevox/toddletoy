STATUS: all three stages built (2.17.0 Sun, 2.17.1 animals, 2.17.2 boat); tested in headless Chromium only.
NEXT STEP: integrate; try on a real phone and tablet; native-speaker check of the new animal names.

## Screenshots
- `tablet-night.png`, `phone-night.png`: the Sun dragged to the right, night and city lights on the other side.
- `tablet-boat-animals.png`, `phone-boat-animals.png`: the boat mid-drag with animals.

## Results (2026-12-24)
- Jest, whole suite: 1,749 passed, 225 skipped (baseline 1,719 / 225).
- Playwright `globe.spec.js` + `toys.spec.js`, chromium and Mobile Chrome: 52 passed.
- Frame time while the globe spins itself, software canvas, medians of three alternating runs
  against the build before this work, on a loaded machine: phone 393x851 (DPR 2) about 21 ms -> 23 ms,
  tablet 1024x768 about 15 ms -> 16 ms.

## Needs a native speaker
New names in `src/toys/globe-animals.js` for kangaroo, elephant, giraffe, llama, camel, bison, penguin
and polar bear. Klingon entries are the same `Hutlh` placeholder emojis.json uses; several Lojban
words are borrowings made up for this. Neither language is spoken aloud.

## Not tested
Real devices, real touch hardware, iOS, Firefox, WebKit, real speech or sound, older emoji fonts.
