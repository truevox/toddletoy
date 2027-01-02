# ToddleToy

ToddleToy is a small collection of touch-first learning toys for young children (roughly ages 1–6, with a grown-up nearby). It runs entirely in the browser, installs as an app, works offline, and collects no data.

![Toy selector](./docs/screenshots/selector.png)

## The toys

### 🧸 Play Table

Tap, click, press any key or use a gamepad and something appears where you touched: a shape, a letter, a number or an emoji. It is named out loud in each language you have enabled, with a tone whose pitch follows its position and a burst of particles. Things can be dragged around; they tidy themselves away after a while. One new thing comes at a time: until it has finished saying its name, another tap, key or button makes nothing new, and a tap on empty space, a key or a controller button brings that thing over instead (to the finger, the key's place or the cursor).

**Things combine.** Drag one thing onto another and let go: colours mix (red + blue = purple), numbers add up (2 + 3 = 5, counted aloud), letters spell (C + A + T becomes a cat, or G + A + T + O when Spanish is on), a letter finds an animal that starts with it, and a few pairs make a surprise. Things that fit glow as you drag near them. A small **scrapbook** in the corner shows what a child made this time and how they made it, so they can show someone. It has no totals and nothing left to complete, and it starts empty on every visit. Parents can switch this off under Advanced settings ("Things react to each other").

Numbers can also be shown in other systems, stacked around the numeral: Cistercian and Kaktovik numerals, binary (as hearts), and place-value counting with apples, bags, boxes and trucks.

![Play Table](./docs/screenshots/sandbox.png)

Parents choose what appears, how often, and in which languages on a settings screen. An optional **Grid Mode** arranges things in fixed cells instead of free placement.

![Settings](./docs/screenshots/settings.png)

### 🌞 Space Table

A living model of the eight planets. Drag around the Sun to spin time forwards or backwards, tap a planet (or its button in the strip) to fly alongside it and hear its name, open the card for a few facts, or compare the planets at their true relative sizes. Orbital speeds are in the right proportion; sizes and distances in the orbit view are not to scale, and the toy says so.

![Space Table](./docs/screenshots/solar-system.png)
![Comparing planet sizes](./docs/screenshots/solar-system-sizes.png)

### 🌍 Globe Table

A real globe drawn from Natural Earth country outlines. Drag to spin, pinch or scroll to zoom, tap a country to fly to it and hear its name; the card shows its flag and continent and expands to its capital and its name in your other enabled languages. **Surprise me** jumps somewhere random, and the **passport** shows the flags of the countries visited this time.

![Globe Table](./docs/screenshots/globe.png)

## What is new

### Things that react (Play Table)

Some things in the Play Table respond to what a child does with them. Nothing is scored, and nothing asks for a particular result.

- **Bubbles.** Press on empty space to make a thing. Keep it held still for about half a second and a bubble grows round it. Let go and the bubble floats up and away, and whatever is inside goes with it. Some bubbles are empty. Touch a bubble to pop it: the thing inside drops out and says its name. Drag a thing into a large empty bubble to put it inside.
- **Feeding.** Drop food on an animal, or an animal on food. The animal takes three bites and says the count: "one banana", then "two bananas". It never gets full.
- **Pizza.** Drop anything on a slice of pizza and it becomes a whole pizza with that thing on top. Up to eight toppings. Tap the pizza to hear what is on it.
- **Basket.** Drop things in the basket and it counts them aloud: "one", "two", "three". Tap the basket and everything tips out again.
- **Rocket.** Drop a number on the rocket and it counts down aloud. Then it takes off, and a little later it floats gently back down. Flick it, and it launches without a count.
- **Parade.** Drop an animal on another animal and they line up and march, calling their names from the front. Drop another animal on the line to add it. Tap one of them to start the march again.

Parents can turn these off under Advanced settings, with "Things react to each other". In Grid Mode they are always off.

### Globe Table: day, night and animals

Drag the Sun around the globe to make day and night. City lights show on the dark side. Tap an animal to see where it lives: it hops, makes a small sound and says its name. Drag the little boat across the water. It sails along coasts and does not go onto land.

### Space Table: comets and balls

Throw a comet: drag one out of its tray and flick it. The Sun's pull bends its path, so it may loop round, fall in, or fly off. Drop a ball near a planet and the camera goes to that planet. The ball falls at that planet's real gravity: slowly on Mars and Mercury, quickly on Jupiter. On the giant planets it drops into the clouds. In empty space it drifts away.

### Atomic Table

A fourth toy, at `/atoms`, with its own card on the selector. Four balls sit along the bottom: hydrogen, with one hand; oxygen, with two; nitrogen, with three; and carbon, with four. Drag balls out and bring two together. Free hands reach out and clasp with a click. When every hand is holding and the group is a known molecule, such as water, carbon dioxide or methane, it turns into that molecule and its name is said. Pull an atom away firmly and its hands let go.

### 🎵 Music Table

Tap or slide across colorful xylophone bars, bells, pentatonic piano keys, or play four percussion sounds. Optional Repeat mode loops your notes in eight gentle beats; Clear or leaving the instrument stops it. The pitched instruments use the same gentle pentatonic scale as Play Table. Multiple fingers can play together; sound follows parent volume and mute settings. No songs to complete, scores, recording or microphone.

### 🌈 Light Table

Drag red, green and blue lights across a dark board, or overlap cyan, magenta and yellow color tiles on a white light table. Explore additive and subtractive color mixing using idealized RGB channels. Switch between circles, squares, triangles and stars. Add a draggable opaque silhouette in Lights mode; it blocks light where placed (not a ray-traced cast shadow). In Prism mode move a flashlight, its aim and a glass prism to explore simplified two-dimensional refraction and dispersion using illustrative indices. Reset freely. Touch, mouse and keyboard controls; no scores, goals or external assets.

### 🧲 Magnet Table

Drag reversible magnetic pucks, flip north and south faces, and explore attraction and repulsion. Steel discs are attracted to either pole and become temporarily polarized; wood is nonmagnetic but can be pushed. Explore responsive iron filings or directional field arrows, with optional clear view and gentle parent-controlled collision sounds. Add pieces or reset freely. This is a qualitative tabletop model, not calibrated 3D magnetism. No scores, goals or external assets.

### 🔴 Marble Table

Build a side-view marble run with movable and rotatable ramps, curved tracks, funnels and bumpers. Drop marbles, drag them, watch gravity and collisions, and freely add, remove or reset pieces. Send marbles back to the top or turn on continuous return. Gentle synthesized collision chimes follow parent audio settings. Fixed-step circle-and-segment physics; no score or finish line.

### Molecule identification

Atomic Table recognizes 3,204 distinct exact connected bond structures using a generated, offline ChEBI catalog, with 16 built-in matches taking priority, including water, methane, ethane, acetylene, methanol, formaldehyde, methylamine and dimethyl ether. Finished structures show their name and chemical formula; unfamiliar ones show Unidentified and their composition, not a guessed chemical identity. Ethanol and dimethyl ether share C₂H₆O but are distinguished by their bonds. Imported names use English fallback in other languages. ChEBI catalog data is attributed under CC BY 4.0; see the catalog notice and generation documentation. Tap Bond, then two atoms with free hands to add one hand-hold: create a bond, strengthen an existing bond, or close a ring. Aromatic names appear for validated equivalent alternating-bond drawings. The valence-based toy does not model chemical reaction conditions or stability. Aromatic structures are drawn as alternating integer bonds, not a model of delocalized electrons. Molecules with possible stereochemistry are recognized by connectivity only and marked “stereo unspecified”; a source-specific stereoisomer is shown only as a connectivity example. No 3D stereochemistry is inferred.

### Sand Table

Draw trenches, pile hills and smooth a deformable sand surface. Place or move colored balls and watch them roll downhill, collide and settle. Terrain is a bounded 96×64 heightfield, not individual grains; no score, goals, timer or network service. Sand joins Play and Globe as a permanent free table.

### Building Table

Stack colorful rigid blocks, beams, pillars, triangular roofs and round pieces. Drag, rotate and tumble them under gravity. Uses the existing Matter.js solver bundled with Phaser (MIT; see public/building-physics-notice.txt); no additional runtime dependency.

### Water Table

Pour water downhill, build dams on dry ground, dig channels through dams, drain pools and float boats or ducks. A bounded conservative 64×44 surface-flow grid drives floating toys; qualitative water flow rather than a calibrated fluid simulation.

### Machine Table

Build little mechanisms with small and large meshing gears, pulleys, open belts, a hand crank, a motor and a spinning fan. Drag the crank to turn a gear train by hand, or start the motor and watch motion travel through the connected parts. Meshed gears reverse direction; an open belt carries rotation in the same direction, with speed changing by wheel size. A bounded kinematic model, not a calibrated engineering simulator.

## Preview access

All twelve tables are currently playable without payment. Play, Globe and Sand are planned to remain free; Space, Atomic, Music, Light, Magnet, Marble, Building, Water and Machine are labeled Temporarily free ahead of the planned single Plus purchase. No checkout or trial countdown is active.

## Design principles

- **For non-readers.** Every interaction works without reading; text and facts are there for older children and adults.
- **Forgiving.** Large tap targets, nearest-thing-wins hit testing, no wrong answers that punish.
- **Private.** No accounts, no analytics, no network requests after the app has loaded. Settings and the things on screen stay in the browser's local storage.
- **Hard to leave by accident.** In the Play Table the browser's back button is blocked; a grown-up leaves by holding the small ✕ in the top-right corner for two seconds, or by visiting `/admin`.

## Try it

```bash
npm install
```

```bash
npm run dev
```

The dev server runs at http://localhost:4001. Requires Node 20 or newer (the version CI and the Netlify build use).

Routes: `/` toy selector · `/config` Play Table settings · `/toy` Play Table · `/orrery` Space Table · `/globe` Globe Table · `/atoms` Atomic Table · `/music` Music Table · `/light` Light Table · `/magnet` Magnet Table · `/marble` Marble Table · `/sand` Sand Table · `/building` Building Table · `/water` Water Table · `/machine` Machine Table · `/admin` settings (always shown, even if "skip this screen" is on).

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on port 4001 (no service worker) |
| `npm run build` | Production build into `dist/`, including the service worker |
| `npm run preview` | Serve the production build locally |
| `npm test` | Jest unit tests (jsdom) |
| `npm run test:e2e:ci` | Playwright end-to-end tests on desktop and mobile Chromium, against a production build (what CI runs) |
| `npm run test:e2e` | The same tests on all five browser projects (needs Firefox and WebKit installed) |
| `npm run lint` | ESLint over `src/` |

A pre-commit hook checks that `package.json`'s version was bumped whenever code changes. CI (`.github/workflows/ci.yml`) runs lint, unit tests, the build and the Chromium end-to-end suite.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the project layout, conventions and how to add to it, and [docs/README.md](./docs/README.md) for the architecture.

## Languages

Spoken and written labels in the Play Table: English, Spanish, Mandarin Chinese, Hindi, Arabic, French, Bengali, Portuguese, Russian, Indonesian, Esperanto, and for fun Klingon and Lojban. Speech uses the device's own voices (Web Speech API), so which languages are actually spoken depends on the voices installed; Klingon and Lojban are read with an English voice. Without any speech support the toys still work silently.

## Supported environments

Current Chrome, Edge, Safari and Firefox on desktop, Android and iOS/iPadOS. Automated end-to-end tests run on Chromium (desktop and phone emulation); the other browsers are supported by design but are not part of the automated run.

## Known limitations

- Flag emoji are drawn by the device; desktop Windows shows two-letter codes instead of flags.
- Country outlines are the 1:110m Natural Earth set: very small countries and islands are simplified or missing.
- Card text in the Space Table and continent/ocean labels on the globe are English only.
- Some newer names (the extra animals on the globe, and the element and molecule names in the Atomic Table) have not yet been checked by native speakers. Where a name is missing, English is used.
- The new toys have been tested in a headless browser only, not yet on a tablet or phone with a child.
- Remaining `npm audit` advisories are all in development tooling and need major upgrades of Vite and Jest.

## 🎯 Recommended Settings by Age

### Ages 1-2 (Early Exploration)
- **Content**: Shapes (40%) + Emojis (60%)
- **Emojis**: Animals, Food, Faces
- **Languages**: 1 language (native)
- **Speech**: 0.5x-0.75x speed

### Ages 2-3 (Active Learning)
- **Content**: Shapes, Small Numbers (1-10), UPPERCASE Letters, Emojis
- **Languages**: 1-2 languages
- **Speech**: 0.75x-1.0x speed
- **Try**: Binary Hearts for fun!

### Ages 3-4 (Expanding Horizons)
- **Content**: All content types with balanced weights
- **Numbers**: 0-50 range
- **Languages**: 2-3 languages
- **Advanced**: Enable all number systems, try Grid Mode

### Ages 4+ (Advanced Learning)
- **Content**: All types, emphasize large numbers and letters
- **Numbers**: 0-1000+ range
- **Languages**: 3-4 languages
- **Advanced**: Object Counting (place values), all number systems

## 🔒 Safety Features

ToddleToy is designed with child safety in mind:

- **No ads or external links in toy play**: Optional links are in grown-up settings.
- **Local play, no app-level play tracking**: Settings stay on the device. Hosting receives ordinary requests; browser speech providers may process label text. See the [configuration guide](docs/CONFIG-GUIDE.md#privacy--safety).
- **PWA Installation**: Install as an app to prevent accidental exits
- **Guided Access (iOS) / Screen Pinning (Android)**: Lock device to ToddleToy
- **Age-appropriate content**: Carefully curated emojis and vocabulary

### Setting Up Safety Features

**iOS - Guided Access:**
1. Settings → Accessibility → Guided Access
2. Enable and set a passcode
3. Open ToddleToy, triple-click side button
4. Tap Start to lock the app

**Android - Screen Pinning:**
1. Settings → Security → Advanced → Screen Pinning
2. Enable "Ask for PIN before unpinning"
3. Open ToddleToy, tap Recent Apps (□)
4. Tap app icon → Pin

## 🔒 Keeping a child in the app

- **Install it** (below) so there is no address bar or tabs.
- **iOS – Guided Access:** Settings → Accessibility → Guided Access, set a passcode, open ToddleToy, triple-click the side button.
- **Android – Screen Pinning:** Settings → Security → Screen Pinning, open ToddleToy, Recent Apps → app icon → Pin.

## 📱 Installation as PWA

### Desktop (Chrome, Edge, Firefox)
1. Look for install icon in address bar
2. Click "Install ToddleToy"
3. App appears in applications menu

### iOS (Safari)
1. Tap Share button (⎙)
2. Scroll down and tap "Add to Home Screen"
3. Tap "Add" in top right

### Android (Chrome)
1. Tap menu button (⋮)
2. Tap "Install app" or "Add to Home screen"
3. Tap "Install" to confirm

## ❓ Getting help

- **ⓘ icons** next to each settings section explain it in plain language; the floating **Need Help?** button lists every topic.
- **[Configuration Guide](./docs/CONFIG-GUIDE.md)** explains every setting.

### Troubleshooting

**Problem: Too overwhelming**
- Reduce number of content types
- Use only 1 language
- Disable special number displays
- Lower weights on less important categories

**Problem: Child loses interest**
- Add more variety (enable more types)
- Add a second language
- Enable special number displays
- Try Grid Mode for structure

**Problem: Wrong difficulty level**
- Too easy: Add letters, large numbers, multiple languages
- Too hard: Focus on shapes and emojis, small numbers (1-10), one language

**Problem: Audio issues**
- Adjust volumes separately (speech vs audio tones)
- Try slower speech speed (0.5x-0.75x)
- Mute audio tones if distracting

## 📄 License

MIT — see [LICENSE](./LICENSE). Bundled third-party components are listed in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).

## 🙏 Acknowledgments

- Gentium Kaktovik font (SIL Open Font License) for Kaktovik numerals
- Natural Earth for country outlines
- Phaser 3
- All the toddlers who inspire better learning tools
