# PICK-UP-HERE.md
**Context Recovery Document for Next Session**

## Table naming (Marvin, 2026-12-31)

- The existing Toddler Sandbox is now named Play Table in the UI. Internal sandbox mode key, /toy, /config, /admin, and persisted settings stay unchanged; no new restrictions. The other existing toys are Space Table (/orrery), Globe Table (/globe) and Atomic Table (/atoms). Sand Table is a separate future toy (issue #27).

## Music Table (v2.30.3 polish candidate)

- Standalone lazy-loaded /music toy: xylophone, bells, pentatonic piano, drums, optional eight-beat repeat, tap/slide and keyboard, reused synthesized audio engine, parent mute/volume. Preview access remains open, commercial Plus candidate. No payment or existing free-tier change.

## Light Table (v2.30.4 polish candidate)

- Standalone /light toy, RGB light overlap, CMY ideal filters, four shapes, draggable opaque silhouette, flashlight/prism refraction mode, multi-touch, arrows and reset. Open preview, future Plus candidate. No active pricing or free-tier changes.

## Magnet Table (v2.30.2 polish candidate)

- Standalone /magnet toy, reversible magnetic pucks, steel and nonmagnetic wood, bounded qualitative fixed-step magnetic model, filings and directional field overlay, parent-controlled collision sounds, add/reset, keyboard and multi-touch. Open preview, future Plus candidate. No active pricing or free-tier changes.

## Marble Table (v2.30.1 polish candidate)

- Standalone /marble toy; ramps, curved tracks, funnels, bumpers, drag/rotate/remove, manual and automatic return, parent-controlled collision chimes, gravity, circle and segment contacts. Reusable pure physics module, 24 balls and 16 pieces maximum. Open preview, future Plus candidate. No live commerce changes.

## Commercial release direction (Marvin, 2026-12-30)

- Product name remains ToddleToy; endorsement: Part of the Bitstream Family.
- The complete original Sandbox stays free, not internally tiered. Separate extra toys may be paid (Solar System, World Globe, Atoms and future additions). This supersedes the previous no-tiers wording only for separate toys. No child-directed upsell, ads, streaks or scoring.
- v2.26.0 adds a tested UI catalog boundary; preview remains open to all eight. No actual paywall or purchase provider yet. See docs/release/COMMERCE.md and issue #22. Android package work stays on PR #21.

## 🟢 CURRENT STATUS (v2.25.27, 2026-12-25)

- **What ToddleToy is (Marvin, 2026-12-24):** a toy, not a game. It should not pull children back to a screen; getting bored after ten minutes is fine. One toy for all ages, no tiers.
- **Built since v2.12.0:** everything in [docs/THINGS-THAT-REACT.md](docs/THINGS-THAT-REACT.md): bubbles, feeding, pizza, basket, rocket, parade, the globe's Sun/animals/boat, the Solar System's comet and ball, and the Atoms toy.
- **One new thing at a time (Marvin, 2026-12-24):** nothing else can appear until the new thing has finished saying its name. Meanwhile a tap on empty space, or a key, makes it jump there (not in grid mode). See `src/game/input/SpawnTurn.js`.
- **Merge:** Marvin approved merging to `main` once testing finished (2026-12-25). Check `git log origin/main` to see whether it is in.
- **Not tested:** real devices, Firefox, WebKit, audible speech and sound, play by real children.
- **Seen once, never reproduced:** `motion.spec.js` "a drag moves" moved 0 px in one full run (180 later runs clean); an unread console error in `spawn-turn.spec.js` (run with `PW_LOG_ERRORS=1` to print errors as they happen).
- **Waiting on Marvin:** play test, ideally with a 5-8 year old on a tablet; large numbers off by default for new users?; native-speaker check of the new names (Klingon and Lojban most); `X-Frame-Options` if Bitstream Bluffs will embed it.
- **Next:** Stage 5b (tap a number to cycle its displays), 5d (about 250 emoji).
- **Known:** on a tablet in landscape the Globe card is narrow enough to split a name like "Canada". `npm test` runs its own `vite build`, so do not build at the same time.

## 🕰️ STATUS AT v2.0.1 (branch `claude/optimistic-brown-xmf2t5`)

The November 2026 rehabilitation pass is complete and pushed. Nothing is in flight.

**What the app is now**
- **Toy selector** (`/`) → **Toddler Sandbox** (`/config` → `/toy`), **Solar System** (`/orrery`), **World Globe** (`/globe`).
- **Sandbox**: reliable spawning (tap, any key, gamepad), objects kept on screen, measured numeral stacking, procedural Cistercian numerals, grid mode that fits the real canvas, silent fallback without speech, hold-for-2-seconds parent exit, browser Back locked without disturbing play, state restored on reload.
- **Solar System** (`src/toys/OrreryToy.js` + `orrery-*.js`): procedural planets, time scrub and speed steps, planet strip, info cards, true-size comparison.
- **World Globe** (`src/toys/GlobeToy.js` + `globe-*.js`): Natural Earth globe, tap-to-fly, info card in the enabled languages, zoom, Surprise me, passport.
- **Repo**: MIT `LICENSE`, `THIRD-PARTY-NOTICES.md`, PWA icons/manifest, CI (`.github/workflows/ci.yml`), README with real screenshots, `CONTRIBUTING.md`, `docs/README.md` (architecture).

**Verification at v2.0.1**
- `npm test`: 1243 passing, 225 skipped (optional grid enhancements). `npm run lint`: clean. `npm run build`: succeeds.
- `npm run test:e2e:ci`: 136 Playwright tests × desktop Chromium and Pixel 5 emulation, all passing against the production build. No `test.fail`/`fixme` marks.
- Firefox, WebKit and real devices have **not** been run. CI has not yet executed on GitHub (it triggers on `main`/`dev` pushes and pull requests).

**Known gaps / next candidates** (none block play)
1. Run the suite on Firefox/WebKit and try real phones/tablets (speech voices, touch, performance).
2. Sandbox canvas renders at 1× device pixel ratio, so text is soft on high-DPI phones.
3. Globe labels and Solar System card text are English-only (spoken names are localised); flag emoji show as letter codes on Windows.
4. 13 `npm audit` advisories remain, all in dev tooling (need Vite/Jest major upgrades).
5. Netlify build moved to Node 20 but the deploy itself is untested.
6. Files still over ~300 lines (see CLAUDE-TODO.md Phase 18).
7. No git tag or GitHub release exists for 2.0.x yet (owner's call).

**Owner decisions on record (Marvin, 2026-11-15)**
- `main` was fast-forwarded to v2.0.1 on 2026-11-15. First CI run and first Node 20 Netlify deploy follow from that push; neither result had been checked when this was written.
- MIT licence with "Copyright (c) 2025 Marvin Bentley II" is confirmed.
- Geography follows conventional, reality-based naming: Taiwan is a country (own flag, capital Taipei); if gulf/sea labels are ever added it is "Gulf of Mexico". Palestine, Kosovo and Western Sahara stay separate places. Capitals stay blank only where the capital itself is the dispute (Israel, Palestine, Western Sahara). Russia is listed under Europe.
- "Feel" calls are delegated to the agent. Current choices: the planet strip wraps to two rows on phones (keeps buttons finger-sized); Neptune's slow orbit is kept because the speed ratios are real.
- Do not tag, release or open a PR without being asked.

## 🕰️ OLDER STATUS (v1.0.55)

**Recent Fixes (Config, Stacking, Interactions)**:
- **Version**: v1.0.55
- **ConfigScreen**: Fixed console errors (`updateEmojiMasterCheckbox`, `createParentGuidanceSection`).
- **Stacking**: Fixed "counts condensing to center" issue in `game.js` (proper offset calculation).
- **Interactions**: Fixed ambiguity where clicking empty space would both spawn and move objects (added 300ms debounce).

## 📋 PREVIOUS CRITICAL ISSUES (RESOLVED)
- The "Input System Completely Broken" issue referenced in v0.2.16 appears resolved in this version. Input debugging tests pass.
- Auto-cleanup is implemented and functional.
- Object counting layout logic is verified by tests.

## 🎯 IMMEDIATE NEXT STEPS
- Continue monitoring interaction stability.
- Verify "Game Refactoring" status (game.js is ~1680 lines, goal is <300).
- Proceed with further TDD cycles as needed.

## 🧪 TEST STATUS
- `npm test` passing (55/61 tests).
- `input-debug.test.js` passing.
- `object-counting-layout.test.js` passing.

## 📝 NOTES
- `AGENTS.md` is current.
- Linting config is missing (`npm run lint` fails), should be addressed in future cleanup.