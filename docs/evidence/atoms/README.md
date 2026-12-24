# Atoms toy (track A)

STATUS: built to the "Atoms" section of `docs/THINGS-THAT-REACT.md`, at `/atoms` with its own selector card. Jest and browser tests pass (chromium and Mobile Chrome). Not played by a person and not tried on a real device.
NEXT STEP: play it on a real tablet and phone (hand size, clasp distance, how hard a "firm pull" is, sounds, speech); have the names checked by native speakers.

## Names need a native check
`src/toys/atoms/names.js` has element and molecule names in Spanish, Chinese, Hindi, Arabic, French, Bengali,
Portuguese, Russian, Indonesian and Esperanto. None has been checked by a native speaker. Klingon has only "water"
(bIQ); Lojban has only hydrogen, oxygen, nitrogen, carbon and water. Everything else falls back to English, and
Klingon and Lojban have no speech voice, so English is spoken for them.

## Choices worth knowing
- Atoms in the same molecule never join each other, so there are no rings.
- Carbon brought to an O=O follows the "loosen" rule (C-O-O). Pulling the two oxygens apart then lets carbon
  take a second hand, and the freed oxygen brought back makes carbon dioxide.
- After a pull, neighbours left with a spare hand each take it up (hydrogen peroxide with both hydrogens pulled
  off becomes oxygen again).
- A tap on a lone or unfinished atom says its element name.
- Only a finger that has moved joins hands; a press alone does nothing.

## Pictures
Effects in the screenshots were set up by placing finished molecules directly, not by dragging them together.
`tablet-*` are 1024x768, `phone-*` are 393x851. `*-reach` shows real drags: hands reaching and clasping.
