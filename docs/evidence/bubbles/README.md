STATUS: bubbles built and passing (2.16.2, branch r-bubbles). Not tried on a real device or by a child.
NEXT STEP: integration with the other playthings tracks, then a real tablet: hold time, rise speed, pop sound, frame rate.

## What was run (headless Chromium, desktop and "Mobile Chrome" profiles)
- tests/browser/bubbles.spec.js: 26 passed.
- playthings, sandbox, sandbox-fixes, multitouch, motion, combining, physics, gamepad: 158 passed.
- speech, sound, keyboard, numerals: 82 passed.
- Jest: 1,761 passed, 225 skipped. Lint and build clean.

## Frame time (software rendering, shared machine under load: a comparison, not a device figure)
| | desktop 1280x720 mean | Pixel 5 profile mean |
|---|---|---|
| no bubbles | 16.9 ms | 17.4 ms |
| 14 bubbles | 26.5 ms | 26.5 ms |
| 14 bubbles, images hidden | 17.6 ms | not measured (test timed out) |

The bubbles' own update is about 0.1 ms a frame. The rest is pixel fill, which a software renderer pays in full.

## Screenshots
Tablet 1024x768 (default backdrop) and phone 393x851 (warm "dawn" backdrop): blowing, floating, pop.
The pop shots are taken in slow motion. The yellow dots some runs show under a popped thing are the toy's usual
name sparkles.

## Choices made where the design was silent
- Every fourth little bubble is a bigger one (about 1.6 glyphs across). Without it there would never be an empty
  bubble big enough to put a thing in.
- A finger never pops the bubbles it made in the same gesture, so blowing a stream does not eat itself.
- A game pad cannot blow, but its press does pop a bubble (otherwise it would drag the thing out of one).
- A resize keeps bubbles; a rotation that re-creates objects drops the ones holding things, and the things stay.
