STATUS: built and review fixes in (2.20.1, on top of the integration branch); tested in headless Chromium only.
NEXT STEP: integrate; try on a real phone and tablet; native-speaker check of the new animal names.

## Screenshots
- `tablet-night.png`, `phone-night.png`: the Sun dragged to the right, night and city lights on the other side.
- `tablet-boat-animals.png`, `phone-boat-animals.png`: the boat mid-drag with animals.

## Results (2026-12-24, 2.17.3)
- Jest `tests/globe*`: 100 passed. Whole suite: 1,753 passed, 225 skipped (baseline 1,719 / 225).
- Playwright `globe.spec.js` + `toys.spec.js`, chromium and Mobile Chrome: 60 passed, including 200 random
  mixed gestures per browser (no page errors, boat never on land, Sun always on screen and reachable).
- Frame time while the globe spins itself (measured on 2.17.2, before the bigger city lights), software
  canvas, against the build before this work: phone 393x851 about 21 ms -> 23 ms, tablet about 15 -> 16 ms.

## Fixed on review
- The empty gaps of the button rows no longer swallow presses (the soak test found the Sun lost in one).
- No placeholder or made-up Klingon/Lojban words; a missing name is said in English.
- Brighter city lights (big cities bigger), a V-shaped foam wake, a second finger on a held thing does nothing.

## Needs a native speaker
New names in `src/toys/globe-animals.js` for kangaroo, elephant, giraffe, llama, camel, bison, penguin
and polar bear. Klingon is left empty for all eight and Lojban for six (only `xanto` and `kumte` are kept).
Neither language is spoken aloud.

## Not tested
Real devices, real touch hardware, iOS, Firefox, WebKit, real speech or sound, older emoji fonts.
