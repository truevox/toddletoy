STATUS: rocket and animal parade built on `r-movers`, merged with `r-integration` (2.21.x); unit and browser tests green (see below).
NEXT STEP: integrate with the food track; try both on a real phone and tablet.

## What was run
- Jest after the merge: whole suite, 1,905 passed, 225 skipped, lint and build clean.
- Playwright (chromium and Mobile Chrome, headless): `movers`, `combining`, `playthings`, `physics`, `multitouch`, `bubbles`.
- A seeded 150-action muddle of rockets, numbers, animals and bubbles (in `tests/browser/movers.spec.js`).
- Not run: real devices, real voices, Firefox, WebKit, human play.

## Screenshots (headless Chromium, tablet 1024x768 and phone 393x851)
- `*-1-countdown`, `*-2-launch`, `*-3-coming-down`, `*-4-landing`: the rocket.
- `*-5-parade`, `*-6-parade-later`, `*-7-standing`: five animals marching, then standing with names.

## Seen in them
- The countdown number stays upright beside the rocket; names hide in flight and on the march.
- On a phone the loop is narrow and very rounded, so a long parade bends a lot.
- The landing cloud is simple flat circles.
