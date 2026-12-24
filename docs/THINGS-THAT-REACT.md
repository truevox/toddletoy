# Things that react: design and build plan

STATUS: built and merged on the working branch.
NEXT STEP: real-device check, a play test with a child and native-speaker check of names still to do.

## The rule everything here obeys

ToddleToy is a toy, not a game. No goals, scores, streaks, collections or progress, and nothing that
calls a child back. **The toy describes what the child does; it never tells them what to do.** It never
asks, checks an answer, sets a next one, or reacts differently because something was "right". Everything
works the same the fiftieth time as the first. Everything here simply turns up while playing: no menus
inside the sandbox, no instructions, no "you found it".

These replace the old "game modes" plan (Phases 21-24: Find & Pop, Animal Parade, Countdown, Feed the
Animal, Pizza Kitchen, Orchard), keeping their lessons and dropping their orders.

## Sandbox

All of these sit behind the existing parent switch `advanced.combining.enabled` (relabelled "Things react
to each other") and are off in grid mode. Existing combining rules win when both apply (chicken + egg is
still a chick), except that the recipe monkey + banana = heart eyes is removed: the monkey eats it.
So that they are met at all, taps bring these things and their partners more often, and they wait longer before
tidying (COMBINING.md, "Helpful luck").

- **Animal** = emoji with category `animals`. **Food** = category `food` and not `animals`.
- **The thing underneath decides**: duck dropped on pizza is a topping; pizza dropped on duck is eaten.
- Spoken words use the first enabled language only. English says full phrases ("two bananas", with a
  small plural table including irregulars). Other languages must never be grammatically wrong: say the
  number word alone while counting, and when listing, name each thing in turn without numbers.

| Toy | What happens |
|---|---|
| **Feed** | Food dropped on an animal (or an animal dropped on food, unless that food is pizza): the food shrinks into its mouth, the animal munches (squash, crumbs, munch sound) and says "one banana", then "two bananas". A different food starts again at one. Any amount; it is never full and never asks. |
| **Pizza** | First thing dropped on a pizza slice turns it into a round pizza (drawn, about 1.7x) with that thing on it, where it was dropped. Anything sticks: duck, star, letter, number. Up to 8, then the oldest slides off back into the scene. Tap: "two apples, one duck", each topping hopping as it is named. Dropped on an animal, the whole pizza is eaten. |
| **Basket** | New emoji, categories `objects` and `food` so it appears by default. Anything dropped in it (or the basket dropped on a thing) goes in, counted: "one", "two", "three"; the last few peek over the rim. Tap: it tips and everything tumbles out as real objects again. Up to 10, then the newest just bounces off. A pizza with toppings or another basket does not go in. |
| **Rocket** | Drop number N on it: it shakes and counts down aloud with the numeral changing (from N if N is 1-10, from 10 if larger; 0 launches at once), then takes off with flame and whoosh, off the top, and a few seconds later floats gently back down to where it was. Throwing the rocket (a fling) launches it in that direction without a count, and it comes back the same way. |
| **Parade** | Drop an animal on an animal: they line up, the dropped side decides who is in front, and they march, bobbing, along a gentle loop, calling their names from the front: "cat, dog, monkey". Drop another on the line to add it at that place. They march about 12 s after the last change and stop where they are. Tapping one sets them off again, reading the order out. Dragging one takes it out of the line. |
| **Bubbles** | A press on empty space makes a thing at once, as now. **Keep holding** (about 450 ms, still) and a bubble grows round it, bigger the longer it is held (capped), while little empty ones fizz off. Let go and it floats up, wobbling, and off the top with whatever is in it. Bubbles are clear with a shine: empty ones all look alike; the rest look like a duck in a bubble. Touch one to pop it (big low note, small high note); its thing drops out and says its name. An empty-handed finger swiped through bubbles pops each. Drag a thing into an empty bubble that is big enough and it goes inside. Missing one means nothing. At most about 14 bubbles. |

### Shared contract (track F builds this; F alone edits existing sandbox files)

`src/game/playthings/Playthings.js`, `scene.playthings`, holds modules registered in
`src/game/playthings/registry.js`. A module may implement any of:

```js
{ id,
  fits(dragged, target) -> bool            // drives the glow, cheap, no side effects
  drop(dragged, target) -> bool            // slow uncancelled drop; true = handled
  fling(obj, vx, vy) -> bool               // true = handled instead of the normal throw
  tap(obj) -> bool                         // true = replaces the normal tap reaction and speech
  dragStart(obj)                           // a press really became a drag
  spawned(obj, pointerId)                  // a finger on empty space made this
  pointerDown(x, y, id) -> bool            // before object hit test; true = consumed
  pointerMove(x, y, id), pointerUp(id, {cancelled})
  update(time, delta), removed(obj), reset()
  owns(obj) -> bool                        // physics leaves it alone: not moved, not pushed, not pushing
  keeps(obj) -> bool                       // not auto-cleaned, not evicted
  save(obj) -> plain JSON | undefined, restore(obj, data) }  // kept under obj's saved state by module id
```

Added while building it (the full, current contract is the comment at the top of `Playthings.js`):
`dropFree(obj, x, y)` (a slow drop no target took), `targetable(obj)` (an owned thing your own `fits` may
still be offered), `resize(previous, current)` and `restored()` (after a load or resize rebuild).

Track F also provides, for every module:
- **Attachments** (`playthings/Attachments.js`): small display objects that ride on an object (offset, scale,
  angle, own bounce), following it through moves, drags, idle/tap motion, depth changes, pop-out, removal and
  resize rebuild, and counted in its bounds.
- **`speechManager.speakSteps(obj, steps, { onStep(i), onDone, queue })`**: a paced list of spoken
  texts, one callback as each starts; still paced and still finishing when muted or without speech; safe when obj is removed.
- **`playthings/words.js`**: `countPhrase(n, item, ctx)`, `listPhrases(items, ctx)` with the grammar rule above.
- **`audioManager.playCue(name, obj, opts)`** with cues: munch, stick, plop, tumble, tick, launch, land, join,
  step, blow, bubblePop (pitch by `opts.size`), all through the existing engine, limits and mute.
- Persistence, resize rebuild, reset, capacity, cleanup, multi-touch and grid-mode handling for the hooks above.
- Tiny reference module used only in tests, and `debugSnapshot().playthings` for browser tests.

## World Globe

- **The Sun.** A Sun you drag, always exactly under the finger. Its direction: angle from the viewer =
  90 degrees x (distance from globe centre / 1.15 R), capped at 150, towards the finger's bearing. So over
  the globe it is day, at the rim it is half and half, far outside it is nearly all night. It stays put on
  the screen while the Earth turns through the light. Night is a soft-edged dark blue shade, never so dark
  that countries cannot be read or tapped; city lights (about 150 real cities, positions tested against the
  country outlines) glow in the dark side. Starts upper left, showing some night.
- **Animals where they live.** About 20, placed where they really live, big country or sea so small countries
  stay tappable. Constant screen size, hidden behind the limb, faded near it. Poke: it hops (the whale
  spouts), makes a small sound and says its name in the enabled languages, as countries do.
- **A little boat.** Starts in the Atlantic. Drag it: it follows over water, slides along coasts and never
  goes on land, leaves a wake, faces the way it goes, and bobs when left. Near the limb the globe turns to follow.

## Solar System

- **Throw a comet.** A comet waits in a small tray. Drag it out and flick: the Sun's gravity bends its
  path (integrated in world space, stable at any frame rate). It may loop, fall in (a flare and a soft
  "pff") or leave for good. Its tail points away from the Sun, as real ones do, and grows as it gets close.
  Another is always waiting. At most 6; an endless orbit fades after about 90 s. Let go without a flick and it falls straight in.
- **Drop a ball.** A ball waits beside it. Let go near a planet and the camera goes there and it falls with
  that world's true gravity: slow on Mars and Mercury, quick on Earth, bouncing and settling. The giants have no
  ground: it drops fast into the clouds with a deep thump and a puff. In the Sun: fizz. Let go in empty
  space it just drifts away. No numbers, no text.

## Atoms: a new toy at `/atoms`

Balls that hold hands. Hydrogen has 1 hand, oxygen 2, nitrogen 3, carbon 4. Plain canvas like the other two
toys (no Phaser), its own card on the selector, same Back control, same speech helper.

- Four balls sit along the bottom; drag one out (as many as wanted, soft limit about 24, oldest loose one drifts off).
- Bring two with free hands close: hands reach out, then clasp with a click. As many hands join as both have
  free, up to 3 (so O=O, N≡N, O=C=O just happen).
- An atom brought to one whose hands are all taken in a double or triple hold: that hold loosens to make room.
  An atom with two free hands meeting H-H: they let go of each other and both take it (so hydrogen plus oxygen makes water).
  The same goes for any closed pair holding only each other, if the newcomer has hands enough to hold both as
  tightly as they held each other: carbon (four free) meeting O=O takes both, making carbon dioxide. Nothing can take N≡N apart.
- Pull one away firmly and the hands let go. Drag a molecule by any atom gently and it all follows, springy.
- When every hand is held and it is something with a name, it becomes it, every time the same: water splashes,
  carbon dioxide fizzes, hydrogen floats up, oxygen breezes, methane is a small blue flame, and so on (about 10:
  H2, O2, N2, H2O, CO2, CH4, NH3, H2O2, C2H4, ethanol; recognised by structure, not just counts), the name spoken in the
  enabled languages. Anything else with every hand held just hums contentedly; nothing is wrong or unfinished.
- Facts must be true. The balls carry the letter H, O, N, C; colours are the usual model-kit ones (white, red, blue, dark grey).

## Tracks

| Track | Branch | Version | Owns |
|---|---|---|---|
| F foundation | `r-foundation` | 2.13.x | all existing `src/game/**`, `src/config/**`, `src/game/playthings/` core |
| S1 feed, pizza, basket | `r-food` | 2.14.x | `playthings/feed*`, `pizza*`, `basket*`, `public/emojis.json`, `combine/Recipes.js` |
| S2 rocket, parade | `r-movers` | 2.15.x | `playthings/rocket*`, `parade*` |
| S3 bubbles | `r-bubbles` | 2.16.x | `playthings/bubble*` |
| G globe | `r-globe` | 2.17.x | `src/toys/globe-*`, `GlobeToy.js` |
| O solar system | `r-orrery` | 2.18.x | `src/toys/orrery-*`, `OrreryToy.js` |
| A atoms | `r-atoms` | 2.19.x | new `src/toys/atoms/`, `routes.js`, `ToyModeSelector.js` |

S1-S3 start from F and add only their registry line outside their own files. New browser tests go in a new
spec per track. Then: integration, a separate review, a full test run, docs and screenshots.

## Kept out on purpose

Achievements, progress, adaptive difficulty, learning analytics, mode registry, attract mode, counters of
things found, "next" anything.
