# Google Play preview asset kit

Captured from the running ToddleToy web preview v2.26.1 on 2026-12-30, using Chromium phone and tablet viewport emulation, real toy interactions and no child data. See capture.json for provenance. These are **internal-test/preview candidates**, not verified Play-installed physical-device screenshots. Confirm the actual app's presentation and availability before submitting the final commercial listing; regenerate when the Plus transition changes which toys are visible.

- icon-512.png: existing 512 x 512 RGBA app icon.
- feature-graphic.png: separate 1024 x 500 RGB promotional image using three genuine preview captures. Includes the free Sandbox and Bitstream Family endorsement.
- phone/: five unmodified 1080 x 1920 RGB screenshots.
- tablet/: five unmodified 1920 x 1080 RGB screenshots.

Suggested accessible descriptions in display order (both sizes):
1. ToddleToy selector with four colorful toy cards.
2. Sandbox with colorful letters, numbers, objects and spoken-label captions.
3. Solar System with planets orbiting the Sun and planet controls.
4. Interactive Earth globe with animals and the Sun.
5. Three atoms joined into a water molecule.

Reproduce with `PW_CHROMIUM_PATH=/usr/bin/chromium node scripts/capture-play-assets.mjs`. The script exercises the live app, does not create accounts, and validates no page errors. Review the captures visually and test on actual Android hardware before use. Store guidance: https://support.google.com/googleplay/android-developer/answer/9866151 .
