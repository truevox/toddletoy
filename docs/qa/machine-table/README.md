# Machine Table — actual production-build browser evidence

Source commit 415f044db4ef955c45b338e7f789a11b672ee2b7 (PR #48, v2.35.0 refinement). Actual silent 960×540, 7.24-second browser video and screenshot: motor drives a 12/18-tooth gear train, an open-belt pulley/fan train, and the hand-cranked pair. Captured from the production Vite build, without seeded simulation state.

Full Jest suite: 2,110 passed, 225 skipped; ESLint and production build passed. Machine-focused model tests: 12/12. Machine-specific production-build browser checks: 8/8 across Chromium desktop and Mobile Chrome, including motor housing drag, hand crank, gear/belt transmission, keyboard placement, and responsive layout. The broader selector suite also passed in the 78-test run; only the original fixed-offset motor-housing test failed, then passed after using a scale-aware grab point. The final 8/8 run is the release evidence.

The model is a bounded deterministic kinematic mechanism sandbox, not a calibrated engineering simulation. No physical-device or child playtest has occurred. The PR is stacked on Water #47 and Building #46; full CI E2E is a shared outstanding gate tracked in issue #49. Evidence-only branch; do not merge media into the application.
