STATUS: sandbox review fixes done on r-food with r-integration 2.23.0 (rocket, parade) merged; 2.23.x.
NEXT STEP: lead review and integration; then play on a real tablet and phone.

## Verified (headless Chromium, 1024x768 and Pixel-sized "Mobile Chrome")
- Jest, whole suite: 1951 passed, 225 skipped. Lint clean, production build succeeds.
- Browser: `food`, `food-feed`, `food-mix`, `food-movers`, `food-soak`, `movers`, `bubbles`, `playthings`,
  `combining`, `speech`: 164 tests over the two sizes. One full run had 8 failures (test faults, and one
  old pizza texture kept); the files concerned were fixed and passed again, 50 of 50.
- Soak, both sizes: 72 random steps (about 1.3 minutes each) with food, pizzas, baskets, bubbles, rockets
  and parades; nothing lost or doubled beyond eating, counting down and floating away, no page errors.

## Screenshots
`basket-full`, `basket-tipping`, `basket-poured`, `pizza-three`, `pizza-eight`, `feed-bite`, `feed-pizza`,
each `-tablet` and `-phone` (`EVIDENCE=1` regenerates them).

## Bugs found on the way (fixed)
- Crowded screen while a plaything owned something: crash in `FreeSpot.js` (r-integration has the same fix).
- `Attachments.padCaptions`: the English and Spanish captions went back up under a drawn pizza.

## Not tested
Real devices, real speech voices, a child playing, gamepad feeding, grid mode with these three by hand.
