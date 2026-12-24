STATUS: feed, pizza and basket built and merged with r-integration (bubbles, globe, solar system, atoms) at 2.22.x.
NEXT STEP: lead review and integration; then play on a real tablet and phone.

## Verified (headless Chromium, 1024x768 and Pixel-sized "Mobile Chrome")
- Jest, whole suite on the merged tree: 1913 passed, 225 skipped.
- `food`, `bubbles`, `playthings`, `combining`, `scrapbook`, `sandbox` specs: 154 passed (soak run apart).
- Soak, both sizes: 150 random actions with food, pizzas, baskets and bubbles; nothing lost or doubled
  beyond eating and floating away, no page errors. It seldom drops a thing into a bubble (once a run);
  the "In a bubble" tests cover that.

## Screenshots
`basket-full`, `basket-tipping`, `basket-poured`, `pizza-three`, `pizza-eight`, `feed-bite`, `feed-pizza`,
each `-tablet` and `-phone` (`EVIDENCE=1` regenerates them).

## Bugs found on the way (fixed)
- Crowded screen while a plaything owned something: crash in `FreeSpot.js` (r-integration has the same fix).
- `Attachments.padCaptions`: the English and Spanish captions went back up under a drawn pizza.

## Not tested
Real devices, real speech voices, a child playing, gamepad feeding, grid mode with these three by hand.
