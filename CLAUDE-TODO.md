# CLAUDE-TODO.md

## Project Implementation Plan

This document tracks the structured implementation of the toddler-toy PWA following TDD principles.

**📋 Completed Tasks**: All completed phases have been moved to [CLAUDE-TODONE.md](./CLAUDE-TODONE.md) for reference.

---

## 🎯 ACTIVE TASKS

### ✅ Phase 13: Grid Mode Implementation (COMPLETED v1.0.35)

**Status**: Core functionality complete! Grid mode is fully integrated and functional.

**What's Working**:
- ✅ Grid mode configuration in ConfigManager
- ✅ Grid mode UI in ConfigScreen (Advanced section)
- ✅ GridManager integration in GameScene
- ✅ Visual grid overlay with lines
- ✅ Grid object spawning and management
- ✅ Pointer/touch input mapped to grid cells
- ✅ Auto-populate grid feature
- ✅ Cell replacement logic
- ✅ 30/38 grid tests passing

**Remaining (Optional Enhancements)**:
- Keyboard/gamepad navigation for grid cells
- Cell highlighting animations
- Visual focus indicators

### Phase 26: Sandbox 10x (ACTIVE — plan in docs/SANDBOX-10X-PLAN.md)

- [x] Stage 0 — Clear the ground: dead code, ready-promise, config races, debug hook (v2.0.2–2.0.3)
- [x] Stage 1 — Sharp and big: backdrop (v2.1.0–2.1.3), device-pixel rendering and screen-relative sizes (v2.2.0); calm number default brought forward from Stage 5 (v2.3.0–2.3.1)
- [x] Stage 2 — It feels alive: coloured pooled particles (v2.4.0), pop-in/idle/tap reactions/pop-out (v2.5.0), throw and bounce, no overlap, screen capacity (v2.6.0–2.6.2)
- [x] Stage 3 — It sounds good: speech queue, voices, word order (v2.7.0), musical sound engine and event sounds (v2.8.0), taps always spawn (v2.8.1). Open: Russian/Arabic/Hindi agreement needs a native speaker; real-device listen
- [x] Stage 4 — Many fingers, many keys: multi-touch with palm handling (v2.9.0), baby keyboard and up to four gamepads (v2.10.0). Open: real-device check of the 50 ms palm window and thresholds, iOS multi-touch, real controllers
- [ ] Stage 5 — Something to discover, for longer than toddling (design: docs/COMBINING.md)
  - [x] 5a Combining (colours, sums, spelling, letter matches, surprises) (v2.11.0); the scrapbook, which replaced the discovery book, and "Find it" removed from both toys (v2.12.0). Open: play test with a 5-8 year old; native-speaker check of the 42 new emoji names; real-tablet feel of the 600 px/s drop limit
  - [ ] 5b Tap a number to cycle its displays (calm default done in v2.3)
  - [ ] 5c Attract mode
  - [ ] 5d ~250 emoji, no recent repeats, weights honoured
- [ ] Stage 6 — Parents: presets, live preview, docs
- [ ] Stage 7 — Family voices: voice packs (record; clone on a computer; clone on the phone if a real-device trial works), review screen, top-ups for new words

### Phase 13.999: Implement some kind of analytics

**Problem**
- We need insight on who is using ToddleToy, and for what.

**Possible solution**
- Begin using an analytics service, like Google Analytics.

### ✅ Phase 14: Numeral Positioning & Cistercian Numerals (COMPLETED v1.0.88)

- [x] Numeral rows (Cistercian, Kaktovik, binary hearts) are measured and stacked with consistent gaps above the number (`src/game/systems/NumberModeLayout.js`), with the Kaktovik/Cistercian rows lifted slightly as requested.
- [x] Cistercian numerals are drawn procedurally from the historical system (`CistercianGlyph.js` model + `CistercianNumeral.js` drawing layer): one glyph per four decimal digits (0–9999), further groups side by side. This replaces the CC BY-NC-ND font, which has been removed from the repo.

### Phase 18: Code Refactoring (Mostly complete — v1.0.79)

**Goal**: Refactor large files to follow the "wide and shallow" principle (files kept under ~300 lines).

**Done (v1.0.79, behaviour-preserving, all unit tests unchanged and green):**
- [x] `src/game.js` 1,705 → 391 lines. Extracted to `src/game/`: `systems/GridModeController.js`, `systems/ContentSelector.js`, `systems/GameStateStore.js`, `systems/SceneInputHandler.js`, `systems/NumberModeRenderer.js`, `objects/ObjectFactory.js`, `objects/ObjectLifecycle.js`, `ResponsiveGameManager.js`. `GameScene` keeps one-line delegators so existing tests/spies still work.
- [x] `src/config/ConfigScreen.js` 893 → 349 lines (`ui/ConfigForm.js`, `ui/ConfigEvents.js`, `ui/PWAInstall.js`)
- [x] `src/config/HelpSystem.js` 666 → 153 lines (`help/HelpTopics.js`, `help/HelpModals.js`, `help/DocViewer.js`, `help/HelpIcons.js`)
- [x] `src/config/ConfigManager.js` 524 → 275 lines (`manager/ConfigDefaults.js`, `ConfigMigration.js`, `ConfigValidation.js`, `ConfigWeights.js`)
- [x] ESLint config added (`.eslintrc.cjs`); `npm run lint` passes with 0 errors
- [x] Fixed drag bug found during browser verification (v1.0.81): drag start/stop used `scene.scene.tweens` and threw on every drag

**Remaining:**
- [ ] Files still over ~300 lines: `DocumentationContent.js` (614, mostly content), `ui/AdvancedSection.js` (520), `ui/LanguageSection.js` (499), `systems/ObjectCountingRenderer.js` (469), `toys/GlobeToy.js` (360), `objects/ObjectManager.js` (355), `positioning/PositioningSystem.js` (343), `toys/OrreryToy.js` (336), `systems/SpeechManager.js` (328), `ui/ConfigForm.js` (313), `ConfigScreen.js` (349), `game.js` (391)
- [x] Clean up the ~43 `no-unused-vars` lint warnings (v2.0.0, lint is clean)
- [x] Null-guard element lookups in `ui/ConfigEvents.js` / `ui/ConfigForm.js` (v1.0.83, `ui/domHelpers.js`)
- [ ] `game.js create()` calls `restoreGameState()` before data preload finishes and relies on setTimeout polling (pre-existing)

---

## 🚀 PLANNED ENHANCEMENTS

### Phase 15: Configuration Page System Remaining Tasks

#### Phase 15.5: User Experience Polish (Medium Priority)
- [ ] Add responsive design for mobile/tablet/desktop
- [ ] Implement accessibility features (ARIA labels, keyboard nav)
- [ ] Create helpful annotations and examples for each section
- [ ] Add preview functionality and hover effects
- [ ] Implement skip-config functionality

#### Phase 15.6: Testing & Documentation (Medium Priority)
- [ ] Fix config-system.test.js import syntax for Jest compatibility
- [ ] Write unit tests for configuration validation logic
- [ ] Create browser tests for configuration interface
- [ ] Update README.md with configuration system documentation
- [ ] Test cross-device compatibility

#### Phase 15.7: Future Language Support (Low Priority)
- [ ] Add translations for Mandarin Chinese (中文)
- [ ] Add translations for Hindi (हिन्दी)
- [ ] Add translations for Modern Standard Arabic (العربية)
- [ ] Add translations for French (Français)
- [ ] Add translations for Bengali (বাংলা)
- [ ] Add translations for Portuguese (Português)
- [ ] Add translations for Russian (Русский)
- [ ] Add translations for Indonesian (Bahasa Indonesia)
- [ ] Add translations for Klingon (tlhIngan Hol) - fun language
- [ ] Add translations for Lojban (la .lojban.) - fun language
- [ ] Add translations for Esperanto (Esperanto) - fun language

#### Phase 15.8: Canadian English Support (Stretch Goal - Low Priority)
**Goal**: Add Canadian English regional variant with distinctive Canadian vocabulary and maple leaf flag

- [ ] Add en-CA language code to configuration system
- [ ] Create Canadian English translations in things.json and emojis.json
- [ ] Add distinctive Canadian vocabulary differences:
  - "Grey" vs "Gray" (Canadian spelling like British)
  - "Colour" vs "Color" (Canadian spelling like British)  
  - "Centre" vs "Center" (Canadian spelling like British)
  - "Toque" for winter hat (distinctly Canadian)
  - "Loonie" and "Toonie" for Canadian coins
  - "Chesterfield" for sofa/couch (older Canadian term)
- [ ] Add maple leaf flag (🍁) as spawnable object for en-CA
- [ ] Update ConfigManager to support en-CA in language selection
- [ ] Test en-CA language switching and flag spawning
- [ ] Add Canadian cultural content (maple syrup, hockey, etc.)

### Phase 15.9: PWA Fullscreen & Refresh Prevention (Medium Priority)

**Goal**: Prevent accidental page refreshes during fullscreen gaming sessions and improve PWA behavior for uninterrupted play.

- [ ] Detect fullscreen mode on desktop browsers (document.fullscreenElement)
- [ ] Detect PWA "pinned" mode on mobile devices (display-mode: standalone)
- [ ] Implement refresh prevention during fullscreen/pinned sessions
- [ ] Add beforeunload event handler to warn about leaving during active play
- [ ] Create visual indicator showing refresh prevention is active
- [ ] Add configuration toggle for refresh prevention feature
- [ ] Handle edge cases: accidental F5, Ctrl+R, browser back button
- [ ] Ensure emergency exit methods remain available (ESC key, browser UI)
- [ ] Test across different browsers and mobile PWA implementations

**Expected Outcome**: 
- Toddlers can play in fullscreen without accidentally refreshing and losing progress
- Parents can confidently hand device to child knowing page won't refresh unexpectedly
- PWA maintains session state during extended play sessions

### Phase 16: Auto-Cleanup Timer Feature (Medium Priority)

**Goal**: Implement a time-since-last-touched feature to automatically remove objects that haven't been interacted with in a configurable amount of time.

#### Phase 16.1: Configuration Interface
- [ ] Add auto-cleanup timer configuration field to config screen
- [ ] Include appropriate annotations/description explaining the feature
- [ ] Add input validation for reasonable time ranges (30 seconds to 10 minutes)
- [ ] Integrate with existing ConfigManager system

#### Phase 16.2: Core Implementation
- [ ] Add lastTouchedTime property to all spawned objects 
- [ ] Update interaction methods to refresh lastTouchedTime on touch/click/voice
- [ ] Implement cleanup timer that runs periodically to check for stale objects
- [ ] Each thing when spawned gets a timer (configurable in config). That timer resets if the thing is interacted with. If the timer expires, the thing despawns with a cute sound effect (maybe a pop?) and particle effects (fireworks?)
- [ ] Add smooth fade-out animation before object removal
- [ ] Ensure cleanup respects currently speaking objects (don't remove during speech)
- [ ] Add cute despawn sound effect (pop sound)
- [ ] Add despawn particle effects (fireworks/celebration style)

#### Phase 16.3: Testing & Polish
- [ ] Write tests for auto-cleanup functionality
- [ ] Test edge cases (objects being cleaned up during interaction)
- [ ] Add visual feedback when objects are about to be cleaned up
- [ ] Ensure cleanup doesn't interfere with drag operations or speech

### Phase 17: Object Counting Number Mode (Medium Priority)

**Goal**: Implement a new number display mode using visual object counting to help toddlers understand place value concepts through familiar objects.

**Design**: Use emoji objects to represent place values:
- 🍎 (Apple) = 1s place
- 🛍️ (Shopping Bag) = 10s place  
- 📦 (Box) = 100s place
- 🚛 (Truck) = 1000s place

**Examples**:
- Number 5: Display 5 apples stacked vertically
- Number 15: Display 1 shopping bag with 5 apples stacked above it
- Number 234: Display 2 boxes, 3 shopping bags, 4 apples (stacked in columns)
- Number 1,567: Display 1 truck, 5 boxes, 6 shopping bags, 7 apples

#### Phase 17.1: Core Implementation
- [ ] Write failing test for object counting numeral rendering
- [ ] Create `renderObjectCountingNumeral()` method in game.js
- [ ] Implement place value decomposition (extract 1s, 10s, 100s, 1000s digits)
- [ ] Create vertical stacking layout for each place value column
- [x] Add proper spacing between place value columns (left to right: 1000s, 100s, 10s, 1s) (v1.0.16)
- [ ] Ensure objects are properly sized and aligned for readability

#### Phase 17.2: Configuration Integration  
- [ ] Add objectCounting toggle to numberModes configuration in ConfigManager
- [ ] Update ConfigScreen advanced section to include Object Counting checkbox
- [ ] Add object counting to getNumberModes() method
- [ ] Test configuration persistence and UI toggle functionality

#### Phase 17.3: Game Engine Integration
- [ ] Update spawnObjectAt() to call renderObjectCountingNumeral() when enabled
- [ ] Add object counting components to componentLayout system for movement preservation
- [ ] Ensure object counting numerals move as cohesive unit during dragging
- [ ] Add proper cleanup for object counting components in removeObject()

#### Phase 17.4: Testing & Polish
- [ ] Write comprehensive tests for place value decomposition logic
- [ ] Test edge cases: 0, 1, 10, 100, 1000, 9999, etc.
- [ ] Test visual layout with browser testing (Playwright)
- [ ] Ensure object counting works with speech synthesis (reads main number, not individual objects)
- [ ] Test interaction with other number modes (should display alongside binary, Kaktovik, Cistercian)

### Phase 19: Voice Recognition Integration (Stretch Goal - Low Priority)

**Goal**: Implement voice recognition that listens for spoken words and highlights matching objects with particle effects.

**Features**:
- Always-on voice recognition mode (configurable, default off)
- Real-time speech-to-text using Web Speech API
- Automatic word matching against displayed object labels
- Visual highlighting of matching words with special particle effects
- Multi-language voice recognition support for all enabled languages

#### Phase 19.1: Core Voice Recognition
- [ ] Add voice recognition toggle to configuration screen
- [ ] Implement Web Speech API integration with continuous listening
- [ ] Create word matching algorithm that compares spoken words to displayed labels
- [ ] Add voice recognition permissions handling and error states
- [ ] Test cross-browser compatibility (Chrome, Firefox, Safari, Edge)

#### Phase 19.2: Visual Feedback System
- [ ] Create special particle effect for voice-activated highlighting
- [ ] Implement word highlighting animation when voice match detected
- [ ] Add audio feedback (pleasant chime) when word is recognized
- [ ] Create visual indicator showing voice recognition is active/listening
- [ ] Add confidence threshold for voice recognition accuracy

#### Phase 19.3: Multi-language Support
- [ ] Map voice recognition languages to enabled toy languages
- [ ] Handle accent and pronunciation variations
- [ ] Add fuzzy matching for close-but-not-exact pronunciations
- [ ] Test voice recognition accuracy across different languages
- [ ] Add vocabulary training/learning mode

#### Phase 19.4: Advanced Features
- [ ] Add phrase recognition (e.g., "red car", "big dog")
- [ ] Implement context-aware matching (prioritize recently spawned objects)
- [ ] Add voice command support ("clear all", "spawn car", "change language")
- [ ] Create voice recognition analytics and learning improvements
- [ ] Add background noise filtering and voice isolation

### Phase 20: Physics & Gravity System (Stretch Goal - Low Priority)

**Goal**: Add realistic physics simulation with device accelerometer support for gravity-based object movement.

**Features**:
- Real-time accelerometer data integration
- Realistic physics simulation using Phaser physics engine
- Objects fall and move according to device orientation
- Collision detection between objects
- Bounce, friction, and gravity effects

#### Phase 20.1: Accelerometer Integration
- [ ] Add device orientation API integration
- [ ] Request accelerometer permissions with fallback handling
- [ ] Create smooth gravity vector calculation from accelerometer data
- [ ] Add calibration system for different device orientations
- [ ] Test accelerometer support across devices (mobile, tablet, laptop)

#### Phase 20.2: Physics Engine Setup
- [ ] Enable Phaser Matter.js physics in game scene
- [ ] Convert all spawned objects to physics bodies
- [ ] Add realistic mass, bounce, and friction properties to objects
- [ ] Implement object-to-object collision detection
- [ ] Add world boundaries and edge collision handling

#### Phase 20.3: Gravity Effects Implementation
- [ ] Map accelerometer data to physics world gravity vector
- [ ] Add smooth gravity transitions when device orientation changes
- [ ] Implement object stacking and pile formation
- [ ] Add gentle physics dampening to prevent chaos
- [ ] Create gravity toggle for devices without accelerometer support

#### Phase 20.4: Advanced Physics Features
- [ ] Add object size/mass variation based on content type
- [ ] Implement magnetic attraction effects between related objects
- [ ] Add wind/air resistance simulation
- [ ] Create object clustering behaviors (similar objects attract)
- [ ] Add physics-based animations for spawn/despawn effects

#### Phase 20.5: User Experience Polish
- [ ] Add physics enable/disable toggle in configuration
- [ ] Create visual indicators showing gravity direction
- [ ] Add haptic feedback for collisions (on supported devices)
- [ ] Implement smooth transitions between physics and static modes
- [ ] Add physics-based sound effects for collisions and movements

#### Phase 20.6: Performance Optimization
- [ ] Optimize physics calculations for mobile devices
- [ ] Add object sleeping/waking for inactive objects
- [ ] Implement efficient collision detection algorithms
- [ ] Add frame rate monitoring and physics quality scaling
- [ ] Create physics LOD (level of detail) system for many objects

**Expected Outcomes**:
- **Voice Recognition**: Natural speech interaction where saying "dog" highlights any dog emojis on screen with special effects
- **Physics & Gravity**: Objects realistically fall toward the bottom of the device when tilted, creating an engaging physical play experience
- **Enhanced Immersion**: Combined with existing features creates a truly interactive learning environment
- **Accessibility**: Voice recognition provides alternative interaction method for users with motor difficulties

### Phase 21: Multi-Mode Game System Architecture (High Priority)

**Goal**: Create an extensible game mode system that transforms ToddleToy from a single sandbox experience into a comprehensive collection of educational mini-games.

#### Phase 21.1: Core Mode Registry System
- [ ] Create `src/modes/index.js` with extensible mode registry exporting array of mode objects `{ id, name, initFn }`
- [ ] Add "Game Mode" selector to admin configuration panel
- [ ] Implement persistent game mode selection with settings storage
- [ ] Create hot-swap system to switch between modes without page reload
- [ ] Add `settings.enableStretchModes` toggle to show/hide advanced modes
- [ ] Ensure current "Sandbox" free-play remains as default mode (`id: 'sandbox'`)

#### Phase 21.2: Mode Lifecycle Management
- [ ] Implement mode initialization system with `initFn(game)` interface
- [ ] Create mode disposal system to clean up listeners/sprites when switching modes
- [ ] Add mode state management to prevent conflicts between different game modes
- [ ] Ensure all modes respect current language settings and numeral systems
- [ ] Maintain compatibility with existing input systems (touch, keyboard, gamepad)

### Phase 22: Six Educational Game Modes (High Priority)

**Implementation Order**: Build in exact priority order for optimal learning progression.

#### Phase 22.1: Find & Pop Mode (`id: 'findPop'`)
**Concept**: Voice-guided object identification with positive reinforcement
- [ ] Write failing test for Find & Pop game loop
- [ ] Implement object spawning system (6-10 random objects respecting content filters)
- [ ] Create target selection and voice prompt system ("Find the blue circle!")
- [ ] Add correct tap detection with "pop" animation and celebration
- [ ] Implement gentle feedback for wrong taps (speak object name, continue waiting)
- [ ] Support all input methods (touch, mouse, controller "A" button)
- [ ] Add self-correction mechanics with no penalties - child retries until success

#### Phase 22.2: Animal Parade Mode (`id: 'animalParade'`)
**Concept**: Sequential memory game with drag-and-drop animal ordering
- [ ] Write failing test for Animal Parade sequence verification
- [ ] Create side-tray system with 6+ animal emoji selection
- [ ] Implement voice ordering system (e.g., "Cat, Dog, Monkey")
- [ ] Add drag-and-drop mechanics for parade line positioning
- [ ] Create sequence verification system that checks order after each drop
- [ ] Implement gentle correction hints for wrong order placement
- [ ] Add victory celebration with confetti effects and new order generation

#### Phase 22.3: Emoji Countdown Mission (`id: 'countdown'`)
**Concept**: Number sequence learning with rocket launch reward
- [ ] Write failing test for countdown sequence validation
- [ ] Create rocket sprite display system at top-center
- [ ] Implement shuffled number display (1-10 or user-configurable max)
- [ ] Add descending tap sequence detection and validation
- [ ] Create voice feedback for each number tap with fueling bar animation
- [ ] Implement rocket launch sequence with fireworks when reaching "0"
- [ ] Add automatic restart cycle for continuous play

#### Phase 22.4: Counting Adventure - Feed the Animal (`id: 'feedAnimal'`)
**Concept**: Quantity matching with drag-and-drop food counting
- [ ] Write failing test for food counting validation
- [ ] Create friendly animal emoji positioning system (left side)
- [ ] Implement random count (1-10) and food emoji selection
- [ ] Add voice prompting ("Feed the monkey 5 bananas!") with numeral display
- [ ] Create drag-and-drop food item system with mouth hit-box detection
- [ ] Implement live counting feedback ("one... two...") during dragging
- [ ] Add exact match detection with happy animal animation and celebration
- [ ] Provide continuous counting feedback until correct amount reached

#### Phase 22.5: Emoji Pizza Kitchen (`id: 'pizzaKitchen'`)
**Concept**: Multi-ingredient counting with visual recipe completion
- [ ] Write failing test for pizza order completion validation
- [ ] Create pizza crust canvas system in center area
- [ ] Implement side-tray topping selection (🍄,🫑,🧀, etc.)
- [ ] Add order generation system (up to 3 toppings, 1-6 units each)
- [ ] Create voice ordering ("Two mushrooms, three peppers!")
- [ ] Implement drag-and-drop topping placement with live counters
- [ ] Add order completion detection with "Perfect pizza!" celebration
- [ ] Create pizza slice animation and automatic new order generation

#### Phase 22.6: Emoji Orchard Mode (`id: 'emojiOrchard'`)
**Concept**: Category sorting and counting with fruit collection
- [ ] Write failing test for fruit collection validation
- [ ] Create fruit tree system (🍎,🍌,🍇) with random fruit quantities
- [ ] Implement labeled basket system for each fruit type
- [ ] Add Goal Variant A: Category sorting ("Pick all the apples")
- [ ] Add Goal Variant B: Quantity collection ("Collect 4 bananas")
- [ ] Create drag-and-drop mechanics from trees to appropriate baskets
- [ ] Implement basket glow effects and count voicing on completion
- [ ] Add automatic new layout generation for continuous play

### Phase 23: Advanced Mode Features (Medium Priority)

#### Phase 23.1: Mode Persistence & Settings
- [ ] Implement mode selection persistence across browser sessions
- [ ] Add mode-specific configuration options (difficulty levels, content filters)
- [ ] Create mode progress tracking and achievements system
- [ ] Add parental controls for mode accessibility

#### Phase 23.2: Cross-Mode Compatibility
- [ ] Ensure all modes work with existing multilingual speech system
- [ ] Test all modes with different numeral display systems (Cistercian, Binary, etc.)
- [ ] Verify controller, keyboard, and touch input compatibility across all modes
- [ ] Add accessibility features for each mode (screen reader support, motor assistance)

#### Phase 23.3: Mode Analytics & Learning
- [ ] Add learning analytics for each mode (completion rates, error patterns)
- [ ] Implement adaptive difficulty based on child's performance
- [ ] Create progress visualization for parents/educators
- [ ] Add educational value documentation for each mode

### Phase 24: Future Mode Extensibility (Low Priority)

#### Phase 24.1: Mode Development Framework
- [ ] Create mode development template and documentation
- [ ] Add hot-reload support for mode development
- [ ] Create mode testing utilities and helpers
- [ ] Implement mode validation system for quality assurance

#### Phase 24.2: Community & Expansion
- [ ] Design API for community-contributed modes
- [ ] Create mode sharing and import system
- [ ] Add mode rating and review system
- [ ] Implement age-appropriate mode recommendations

**Expected Outcomes**:
- **Comprehensive Learning Platform**: Transform single sandbox into 7 distinct educational experiences
- **Progressive Skill Development**: Modes ordered by complexity for optimal learning progression  
- **Extensible Architecture**: Easy addition of new modes through registry system
- **Maintained Compatibility**: All existing features (multilingual, numerals, inputs) work across all modes
- **Educational Value**: Each mode targets specific learning objectives (identification, sequencing, counting, categorization)
- **Positive Reinforcement**: All modes use encouragement-based learning with no penalties

### Phase 25: Family Photo Mode & Custom Emoji Features (Medium Priority)

**Goal**: Enable parents to photograph or upload family member photos and add them as interactive objects for their child to touch and name.

#### Phase 25.1: Family Photo Mode (`id: 'familyPhoto'`)
**Concept**: Personal family member photo integration with speech recognition

- [ ] Write failing tests for photo upload and family member management
- [ ] Implement camera API integration for taking family photos
- [ ] Add file upload system for existing family photos  
- [ ] Create family member naming interface with text input
- [ ] Implement photo cropping/resizing system (square format optimized)
- [ ] Add family member gallery management (add/edit/delete)
- [ ] Create on-device storage system (localStorage + IndexedDB for photos)
- [ ] Implement import/export functionality for family data backup
- [ ] Add photo-as-spawnable-object integration with existing game engine
- [ ] Ensure speech synthesis reads family member names correctly
- [ ] Add privacy controls and data deletion options

#### Phase 25.2: Custom Unicode Emoji Feature
**Concept**: User-selectable custom Unicode emojis beyond the default set

- [ ] Write failing tests for custom emoji management
- [ ] Create Unicode emoji picker interface with search functionality
- [ ] Implement custom emoji category system (user-defined groups)
- [ ] Add custom emoji storage and persistence (localStorage)
- [ ] Integrate custom emojis with existing weighted spawning system
- [ ] Create custom emoji import/export for sharing between devices
- [ ] Add emoji validation to ensure proper Unicode support
- [ ] Implement custom emoji weight configuration 
- [ ] Ensure custom emojis work with speech synthesis
- [ ] Add custom emoji management interface (organize, rename, delete)

#### Phase 25.3: Advanced Family Features
- [ ] Add relationship labels (Mom, Dad, Grandpa, etc.) with multilingual support
- [ ] Implement family member grouping (immediate family, extended family, friends)
- [ ] Create family tree visualization mode
- [ ] Add voice recording for family member names (parents can record pronunciations)
- [ ] Implement age-appropriate family member filtering
- [ ] Add family story mode (sequence family members in stories)

#### Phase 25.4: Data Management & Privacy
- [ ] Implement secure on-device photo storage with encryption
- [ ] Add photo compression for efficient storage
- [ ] Create backup/restore functionality for family data
- [ ] Implement data deletion and privacy controls
- [ ] Add export format for transferring between devices
- [ ] Ensure COPPA compliance for child data protection
- [ ] Add parental controls for family member visibility

**Expected Outcomes:**
- **Personal Connection**: Children can interact with photos of their actual family members
- **Learning Enhancement**: Familiar faces reinforce name recognition and family relationships
- **Custom Content**: Parents can add culturally relevant emojis and family photos
- **Privacy First**: All family data stored locally with optional encrypted backup
- **Extensible System**: Framework supports adding custom visual content beyond family photos
- **Educational Value**: Reinforces family relationships, names, and personal identity development

---

## 📝 Notes

- Following TDD: Write failing test first, implement minimal code to pass, commit, repeat
- Each feature tested independently
- Code files kept under 300 lines (see Phase 18 "Remaining" for the files still over)
- Need to develop an optional "Grid" mode that makes a grid (larger or smaller depending on screen size) with an array of things for the baby to poke and make voice. Things don't move in grid mode. Must discuss.
- Frequent commits with clear messages
- All tests passing ✅
- Ready for core functionality deployment, enhancement phases in progress

---

**🎯 Current Focus**: Phase 26 (Sandbox 10x), Stage 5a awaiting play test, 5b next. See PICK-UP-HERE.md.
