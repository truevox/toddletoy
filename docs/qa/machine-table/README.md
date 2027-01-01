# Machine Table — actual production-build gameplay evidence

Source commit: `b986daf48e12f5ffc960c2e5ae344cebb58fc4f2` (ToddleToy v2.35.0 candidate, PR #48).

The silent 960×540, 7.08-second MP4 and screenshot were captured from a real Chromium browser session against the production Vite build. No simulation state was seeded. The session builds a motor-driven gear train, a two-stage open-belt drive and fan, and a separate hand-cranked gear pair.

Verification at capture: 2,107 Jest tests passed; ESLint and production build passed; all six focused Chromium desktop/Mobile Chrome machine browser tests passed. This demonstrates the authored mechanism interactions, not calibrated engineering accuracy, physical-device performance or toddler playtesting.

Evidence-only branch. Do not merge media into the application bundle.
