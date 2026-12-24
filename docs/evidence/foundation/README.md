# Track F: playthings foundation

STATUS: built (2.13.1). The contract is the comment at the top of `src/game/playthings/Playthings.js`.
NEXT STEP: S1-S3 add one import and one entry each to `src/game/playthings/registry.js`.

- Jest: 1,748 passed, 225 skipped (v2.12.0: 1,719 / 225). Lint and `vite build` clean.
- Browser, chromium and Mobile Chrome: `playthings.spec.js` 24/24; combining, multitouch, physics, motion,
  sound, speech, sandbox-fixes, sandbox, scrapbook 173 passed, 1 failed (run on 2.13.0).
  The failure, "a fast throw across a fitting thing does not combine" (Mobile Chrome), is timing
  dependent under load and fails on the untouched base too (6 of 15 there, 3 of 15 here).
- Screenshots (test-only reference module: apples riding on a box): `attachments-tablet.png`,
  `attachments-phone.png`.
- Not tested: real devices, hearing the cues or a real speech voice, grid mode in a browser.
- Order in the registry is priority. Suggested: rocket, then feed / pizza / basket, then parade; bubbles
  anywhere (it works through `pointerDown`, `dropFree` and `spawned`).
