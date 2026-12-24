# Combining: things that do something when they meet

Stage 5 of the [sandbox plan](SANDBOX-10X-PLAN.md). Written 2026-12-24 against v2.10.0.
Owner's goal: "I'd love if ToddleToy could be fun for longer than toddling."

## The idea
Drag one thing onto another and let go. If they fit, they become something new.

| Pair | Result | Example |
|---|---|---|
| shape + shape, colours that mix | the target's shape in the mixed colour | red circle on blue star -> purple star |
| number + number (sum up to 9999) | the sum, counted aloud when it is 10 or less | 2 + 3 -> 5 |
| letter or chunk + letter or chunk | a longer chunk, while some word still fits | C + A -> CA |
| ... completing a word in an enabled language | the thing itself | CA + T -> cat; G-A-T-O -> cat when Spanish is on |
| letter + emoji whose name starts with it | the emoji cheers and keeps the letter | B on the bear |
| a few emoji pairs | a surprise | sun + rain -> rainbow |

An animal and food is not a pair here: the animal eats it (see THINGS-THAT-REACT.md), monkey and banana included.

Pizza and basket come first for letters: a letter let go on a pizza sticks to it, and one let go on a basket (or a
basket let go on a letter) goes in, even when the names start with that letter (P on the pizza, B in the basket).

## Rules of feel
1. **Only a deliberate drop combines**: a real drag, let go gently (under 600 px/s), with the glyphs overlapping. Never
   a tap, a throw, a cancelled touch, or things merely nudging each other.
2. **Things that fit show it.** While dragging, a fitting neighbour holds still and glows instead of being
   pushed away. Things that do not fit are pushed aside exactly as before. No failure sound, ever.
3. **No dead ends.** Letters join only while the chunk can still become a word; the drop side decides the
   order, and if only the other order fits, that one is used.
4. **Helpful luck.** While a chunk is on screen, new taps favour letters that would extend it. While things
   react, taps also bring what a child could do something with (`playthings/SpawnLuck.js`): a quarter of emoji
   picks are a pizza, rocket or basket not already there; half of the rest bring the partner of a lone animal
   or food; a rocket with no number gets a small one for about a third of other taps. Never a category or
   number type the parent switched off. Emoji are drawn by category weight and the last six do not return.
5. **What a child made lasts longer** than what a tap made (auto-cleanup and screen capacity). An untouched
   pizza, rocket or basket stays at least 30 s; an animal or food 20 s while its partner kind is there.
6. **No age setting.** One parent switch (Advanced: "Things react to each other", on by default). Not in grid mode.
7. **The same reaction every time.** The first purple and the fiftieth get the same burst and sound.

## Scrapbook
A small book button appears under the exit button once something has been made, and opens one full-screen page:
each card shows the parts and what they became (C + A + T → 🐱), newest first, and says its name when tapped.
It closes by itself if left alone.

It replaced a "discovery book" (v2.11) that counted finds against a total and drew blanks for what was missing.
Marvin's test (2026-12-24): ToddleToy is a toy, not a game, and a child should be free to get bored of it.
So the scrapbook has **no totals, blanks, categories, "new" marks or saving**. It starts empty each time the
sandbox is opened, and the code has no list of what could be made. Please keep it that way.

## Contract between modules
All rule code is pure (no Phaser, no DOM) in `src/game/combine/`.

```js
// CombineRules.js
findCombination(dragged, target, ctx, side = 'right') // -> Combination | null
//   dragged, target: itemData objects as the sandbox makes them
//     ({value, type:'shape'|'number'|'letter'|'emoji', color?, emoji?, en, es, ...})
//   ctx: { languages: ['en','es',...], emojis: emojis.json array, things: things.json object }
//   side: which side of the target the dragged thing was dropped on ('left' | 'right')
// Combination:
//   { kind: 'colour'|'sum'|'letters'|'word'|'match'|'recipe',
//     type: 'shape'|'number'|'letter'|'emoji',   // obj.type of the result
//     item,                                      // fresh, spawn-ready itemData; inputs are never mutated
//     keepTarget: boolean,                       // true only for 'match': the emoji stays, the letter goes
//     say: Item[] }                              // spoken before the result, first enabled language
wantedLetters(chunks, ctx)                        // -> ['T','R',...] upper case letters that extend any chunk string

// scrapbook/Scrapbook.js : in memory only
class Scrapbook { add({ from, item }); list() /* newest first */; get isEmpty; clear() }
```

- A letter chunk is `{ value:'CA', type:'letter', case, color, chunk:true }`. Its caption and speech are the
  chunk alone, with no colour word.
- `scene.combine` is the `CombineController`; `scene.scrapbook` is the book and its button.
- After every combination except a half-spelled chunk the scene emits
  `scene.events.emit('combined', { from: Item[], item })`. The scrapbook listens; nothing else couples them.
