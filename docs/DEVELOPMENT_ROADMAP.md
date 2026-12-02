# Development Roadmap and Status

Last updated: 2026-12-02.

## Current: v1.1 — Nature Interaction & Daily Life (branch `feature/v1.1-nature-interaction`)

Built on the user’s instructions on a separate branch from the tagged v1.0 baseline (`v1.0`, app 0.5.2, schema 5). Production (v1.0 on Vercel) is not touched; v1.1 is deployed by the owner only after QA.

### Implemented
1. **Tree cutting, hold to chop:** harvestable trees (sengon, Sumatran pine, teak) chopped by holding E, the action button or the prompt; repeated swings with a woody knock and a progress ring or bar; release, walking, panels or leaving reach stop at once; landed hits are kept and holding again resumes; felled exactly once; wood waits by the stump when the backpack is full; stumps regrow; protected banyans; decorative trees untouched.
2. **Grass and weed clearing:** alang-alang and wild scrub with the sickle (a swish sound since this update), fiber (and compost) rewards all-or-nothing against backpack space, regrowth, cleared ground persists and frees building space; decorative grass is never clearable.
3. **Walk-in farmhouse:** steps, veranda and one room (bed, chest, table, mat); floor heights; solid walls with a door; roof and upper walls fade while the farmer is up on the house.
4. **Sleeping in the bed:** the prompt is at the bed (inside only); the farmer walks to the bed’s side, lies down on the mattress under the blanket, the farm clock moves to 06:00 once through the shared simulation step and is saved, and the farmer gets up beside the bed. Bed hours 18:00–06:00.
5. **Interface:** axe and sickle in the toolbar; contextual prompts; sleep panel, night veil and see-through dawn screen; phone toolbar that fits between the joystick and the action button; toasts that don’t take taps meant for an open panel.
6. **Save compatibility:** schema 6 with a migration from schema 5, tested on a real v1.0 save. The hold-to-chop and bed work added no save fields.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| v1.0 features preserved | Browser-tested | All v1.0 end-to-end flows and unit/integration tests pass (TESTING.md) |
| v1.0 saves load in v1.1 | Integration-tested | `tests/integration/v11Migration.test.ts` loads a save captured from the v1.0 build |
| Holding chops; releasing stops; re-holding resumes; harvested once | Unit- and browser-tested | `tests/unit/chopHold.test.ts`; `e2e/trees.spec.ts` (keyboard, mouse, touch) |
| Camera doesn’t move or interrupt chopping | Browser-tested | Touch hold leaves camera yaw and pitch unchanged (`e2e/trees.spec.ts`) |
| Bed used at the bed, from inside only | Unit- and browser-tested | `tests/unit/farmhouse.test.ts`; `e2e/sleep.spec.ts` (outside west of the house: no bed prompt) |
| Farmer walks to the bed, lies on the mattress, stays there, wakes beside it | Browser-tested and visually verified | `e2e/sleep.spec.ts` checks the pose (pitch −90°, over the bed) through the night and the standing spot after; screenshots checked at normal and close range (head on the pillow, no floating or clipping seen) |
| Time-dependent systems advance once while sleeping | Unit- and integration-tested | `tests/unit/sleep.test.ts`, `tests/integration/sleepPersistence.test.ts` |
| Save/load reliable around sleep | Browser-tested | Reload after waking: morning kept, farmer standing beside the bed (never restored lying) |
| Phone layout: no overlapping controls | Browser-tested (emulation) | Toolbar test at 640×360, 667×375, 844×390, 932×430 |
| Typecheck, lint, unit, integration, E2E, build | Verified | Type check and build pass; lint 0/0; 330 unit and integration tests; 45 end-to-end runs (desktop and Pixel 7 landscape emulation), 0 failures (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox (Chromium emulation only).
- Rain particles keep falling inside the room while its roof is faded.
- The farmer leans into and out of bed in one smooth motion (no separate sit-down animation); the door has no opening animation.
- Villagers never enter the house; workers don’t sleep.
- Game time runs at one game hour per real minute; a night’s sleep is 8–12 real minutes of farm time, so long crops keep growing after waking.

## Investigations (Priority B), not implemented in v1.1

| Reported problem | Root cause found | Proposed correction | Status |
| --- | --- | --- | --- |
| Torches and lanterns glow but don’t light their surroundings | Placed torches and lanterns have only an emissive “glow” mesh whose brightness rises at night (`StructureRenderer`, `glowMat`); emissive materials colour the object itself and never light other surfaces, and there is no bloom. The only point light in the scene is the warm lamp that follows the farmer (`GameRenderer.lantern`). Not a parenting, clock or renderer fault. | A small fixed pool (2–4, by quality) of shadowless point lights assigned each moment to the torches and lanterns nearest the camera, intensity from the same night factor (off by day); a cheap additive light-pool disc under every torch for distant ones. A fixed pool avoids shader recompiles; lights follow moved structures and are released when put away. | Code inspection. Not fixed. Needs night-time visual checks and a phone frame-rate check |
| Camera can’t look up at the sky | `CameraRig` keeps the camera between 10° and 72° above the farmer (`MIN_PITCH = 0.18` rad, `MAX_PITCH = 1.25`); it always looks down at a point just above the farmer, so the sky can only appear at the top edge. | Allow pitch below the farmer (about −20°) with the existing ground clamp and obstruction pull-in, and raise the aim point as pitch goes below zero so the view tilts up into the sky. Same for mouse and swipe. | Code inspection. Not fixed |
| Objects float above the ground | Every object takes the terrain height at one point (its centre), and models sit on their own origin. Measured over all scattered plants (numbers computed from the real placement code, not visually checked): **all 56 ferns float 0.35–0.44 m** because the fern model starts its fronds 0.35 m up with no stem (`fernGeometry`, a model-origin bug); on slopes, 6 of 25 rocks, 6 of 64 bushes and a few hill trees have a downhill edge more than 10 cm above the ground (up to 0.34 m). Palms, bananas, fruit trees, tea, salak and canopy trees are within 5 cm. Facilities sit at height 0, which is right on today’s flat farm but would not follow terrain elsewhere. | Fix the fern model (fronds from the ground, a small base). For rigid objects (rocks, bushes, stumps, placed buildings) sink to the lowest terrain point under their footprint and add a short skirt or plinth, or tilt small rocks to the slope. Place facilities at the terrain height of their site. No single global offset. | Numeric audit and code inspection. Not fixed. Needs a visual pass from several angles |
| Functional well | Watering has no quantity: the watering can waters any plot without limit (`farming.ts`). The well is decoration only. | A water level for the can (state, schema 7 migration), shown on the Water tool, used up per watering, refilled at the well with feedback when full; rain could top it up. A real balance change. | Code inspection. Not designed in detail |
| Region gates only explain themselves after interacting | The gate panel already shows real data (description, level and coin requirements, crops) but only once opened; approaching shows just “Gate to the …”. | Show the same data in the info card as soon as the gate is focused, and a sign with the region’s name at each gate. All data exists in `config/regions.ts` and the crop catalog. | Code inspection. Small and safe; not done without approval |
| Buildings have no visible names | Prompts and panel titles name the buildings, but only the market stall has a signboard. Buildings that exist: farmhouse, barn (the warehouse), market stall, order board, corn mill, sambal kitchen, worker hut. There is no separate warehouse or workshop. | Small low-poly signboards (name plus one line of purpose) in one consistent style, text from a localization table. | Code inspection. Not done |
| Building placement on phones | The preview always sits a few metres in front of the farmer (`Game.updatePlacement`), so placing means walking the farmer; one-finger drags turn the camera. | In placement mode, tap or drag on the terrain to move the preview (raycast to the ground, snapped to the grid, existing validation unchanged); two fingers or the joystick for the camera and farmer; keep the Rotate, Place and Cancel bar. | Code inspection. Not done |
| Day/night and sky | Everything follows the authoritative farm clock: light colour, intensity and direction, sky, stars, weather and ambience are recomputed from `dayPhase(now)` twice a second, so sleeping, reloading and returning stay consistent. There is no visible sun or moon; the one directional light becomes moonlight at night and never sets below the horizon. | Sun and moon discs on the sky dome along the same arc as the light, colours from the same phase; no second timer. | Code inspection. Not done |

## v1.2 backlog (planned, not started)

- Enterable building interiors (the farmhouse is walk-in since v1.1; mill, sambal kitchen, barn and others not).
- NPC daily life and routines on the shared farm clock.
- Torch and lantern lighting (see Investigations).
- Interactive guided tutorial with device-aware highlights and arrows.
- Bahasa Indonesia and English localization (default Bahasa Indonesia).
- Camera vertical rotation (see Investigations).
- World object ground-alignment fixes (see Investigations).
- Region gate information and previews.
- Building names and descriptions on signs.
- Functional well with a water level.
- Mobile building placement by touch on the terrain.
- Sunrise, sunset and moon movement.

## Phase 5 — Polishing & Deployment (complete; tagged `v1.0`)

Started on the user’s instruction after Phase 4 passed all automated acceptance checks.

### Implemented
- PWA: manifest, icons, build-generated service worker, offline loading, update handling, install prompt.
- Save recovery: export and import of save files with full checks; damaged saves can still be exported.
- Performance: adaptive resolution, frozen static transforms, throttled sway, distance culling of outer-region plants, lighter terrain, on-screen stats.
- Gameplay balancing with a tested model and report; steeper XP curve with save migration; animal prices.
- Audio balancing: separate effects bus, documented levels.
- Bug fixes found during this phase (see CHANGELOG).
- GitHub preparation (CI, editor and git settings) and Vercel configuration with a deployment guide.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| The game works as a cohesive experience | Verified in automation | 24 end-to-end flows across every system on the production build |
| Desktop and mobile browser testing pass | Verified in emulation | Desktop Chromium and Pixel 7 landscape emulation. Not yet on physical devices, Safari or Firefox |
| No unresolved critical bugs | Verified as far as tested | No open critical bugs; full suites pass |
| Production build succeeds | Verified | `npm run build`, also from a fresh unzip with `npm ci` |
| Offline behavior is verified | Verified | E2E: after one visit, offline reload opens the game, starts a farm, farms and saves; update flow tested |
| Documentation is updated | Verified | README, CHANGELOG, ARCHITECTURE, GAME_DESIGN, BALANCE, DEPLOYMENT, TESTING, TECHNICAL_DECISIONS, ASSET_CREDITS |
| Deployment is functional | **Not done here** | Vercel and GitHub can’t be reached from the development sandbox. `vercel.json` and `docs/DEPLOYMENT.md` are ready; the owner runs `vercel --prod`. The production build was verified as Vercel would serve it (static `dist/`, HTTPS-equivalent localhost) |

### Performance budget (measured with on-screen stats, desktop Chromium)

| Quality | Draw calls | Triangles | Shadows |
| --- | --- | --- | --- |
| Low | 54 | 119k | off |
| Balanced / High | 118 | 186k | on |

These are scene costs, the same on any device. Frame rates were not measurable here (software rendering); on a phone, use Settings → Show performance stats.

### Known limitations
- No physical-device, Safari or Firefox testing yet.
- Audio levels set by numbers, not tuned by ear.
- Save export downloads don’t work inside the claude.ai preview link (sandboxed); they work in a normal deployment.
- The preview link has no offline or install support by design (see DEPLOYMENT.md).

## Phase 4 — Advanced Gameplay (complete)

Started on the user’s instruction after Phase 3 passed all automated acceptance checks.

### Implemented
- Livestock with timestamped, offline-safe production.
- Grid building system for animal houses, decorations, paths and fences, with validation, moving and putting away.
- Upgrades: backpack size, production speed, animal capacity (storage and worker upgrades already existed).
- Day–night cycle affecting light, sky, stars, lanterns and villagers.
- Deterministic regional weather; rain waters crops.
- Synthesized environmental audio with settings.
- Save schema v4.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Buildings cannot overlap invalidly | Verified | Unit tests for overlaps with the farm, buildings, plots, pond, forage spots, trees and other structures; touching edges allowed; save validation re-checks every structure |
| Invalid placements are rejected | Verified | Unit tests (edge, roads, locked regions, steep ground, off-grid, unknown); E2E: preview on the field shows the reason, Place is disabled, nothing is charged or saved |
| Animal production works | Verified | Unit tests (capacity, atomic feeding, once per feeding, status, upgrades); E2E feed and collect |
| Offline animal production works | Verified | Integration test across save and reload, exactly once; E2E: feed, close the game, return four minutes later, collect two eggs |
| Weather effects are consistent | Verified | Deterministic weather tests, plausible rain share per region, rain waters only before readiness, harvest bonus from rain |
| Saving and loading preserve structures | Verified | Integration round trip; v3 → v4 migration test; E2E placed coop is in the save |
| Tests pass | Verified | 245/245 unit and integration, 22/22 E2E at the end of Phase 4 |

### Known limitations (accepted for Phase 4)
- Fixed farm buildings can’t be moved; only placeables can.
- The placement preview is positioned in front of the farmer (walk to move it); there is no tap-to-place on the ground yet.
- Workers don’t tend animals.
- Audio quality and mix can only be judged by ear; automated tests check the mix logic, not the sound.
- Night and rain visuals were checked in the browser only partly; software rendering made screenshots unreliable (see TESTING.md).
- Bundle about 1.05 MB (285 kB gzipped).

## Phase 3 — World & Progression (complete)

Started on the user’s instruction after Phase 2 passed all automated acceptance checks.

### Implemented

- XP from many activities, levels 1–20 with once-only level rewards and visible next unlocks.
- Three unlockable regions as physical areas behind gates, with their own plots, tree slots, crops and vegetation.
- Villagers with roles: market trader, village head, miller, side-quest givers and ambient walkers.
- Main, side and daily quests; rewards claimable exactly once.
- Exploration: hidden discoveries (rare seeds) and regrowing forage patches.
- Semi-automatic field, production and warehouse workers with training levels and ordered offline rounds.
- Save schema v3 with migration from v2.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Quest progress persists | Verified | Integration round trip of quests, regions, workers and exploration; E2E claim saved to IndexedDB |
| Rewards cannot be claimed twice | Verified | Unit tests for main, side, daily, discoveries and level rewards; E2E main quest and side quest buttons disappear and saves show one claim |
| Regions unlock correctly | Verified | Unit tests (level, coins, once, shop and orders update); E2E gate opens for 500 coins and stays open after reload |
| Workers execute assigned tasks | Verified | Unit tests per worker kind, idle workers do nothing, only assigned region or building, barn-only ingredients; E2E hire, assign, offline harvest into the barn |
| Offline tasks complete exactly once | Verified | Step-by-step and single catch-up give identical results; integration reload after two hours runs zero further rounds |
| Progression remains achievable | Verified | Test walks the main chain checking every requirement is unlocked by earlier steps; every crop unlocks at or after its region; daily tasks only use starting-farm activities |
| Tests pass | Verified | 208/208 unit and integration, 18/18 E2E at the end of Phase 3 |

### Known limitations (accepted for Phase 3)

- NPCs walk straight between route stops and stop to greet the player; there is no path-finding or schedule.
- Hired workers are shown working near their assignment, but the figures are illustrative; the work itself is the timestamped simulation.
- Worker catch-up is limited to 720 rounds per worker (about 18 hours at level 1); older rounds are skipped.
- Quest objectives count player actions only; worker harvests don’t advance quests.
- Regions are compact (radius 28 m) and only the lowland has buildings.
- Bundle size grew to about 995 kB (273 kB gzipped).
- All earlier limitations still apply, including that runtime checks used software rendering only.

## Phase 2 — Economy & Management (complete)

Phase 2 started on the user’s instruction after Phase 1 passed all automated acceptance checks. The Phase 1 physical-device check listed below is still recommended.

### Implemented

- Backpack, barn (warehouse) and per-building production storage, with clearly separate roles.
- Atomic transactions across storages and coins (ledger), persisted in a single IndexedDB transaction.
- Coins; direct selling and a seed and compost shop at the market stall.
- Order board with deterministic, always-achievable orders and no penalties.
- Production buildings (corn mill, sambal kitchen) with data-driven recipes, queues, processing times, storage limits and upgrades; building the kitchen with coins.
- Offline production with safe pausing when storage is full.
- Barn upgrades.
- Save schema v2 with migration from v1 saves.
- Facility models, status cards, sparkles, panels for desktop and phone; tutorial steps for storing and selling.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| No item duplication | Verified | Ledger conservation fuzz test (1,500 random transfers); production idempotency tests; delivery can’t pay twice; E2E saves checked in IndexedDB |
| No negative quantities | Verified | Ledger and inventory tests; schema rejects negative coins and quantities |
| Storage limits work | Verified | Barn slot limits, production storage item limits, partial “store all” and “collect”, buy falls back to the barn, E2E barn flow |
| Failed transactions roll back | Verified | Every failing ledger, market, barn, order and production test asserts the original state is unchanged |
| Production works | Verified | Unit tests for queues, sequencing, pausing, collecting, building, upgrading; E2E corn mill flow |
| Offline progression works | Verified | Integration test (one hour closed, save, reload, no double completion); E2E: production finishes while the game is closed and is reported on return |
| Save/load preserves the economy state | Verified | Integration round-trip of coins, barn, buildings, queues and orders; v1 → v2 migration test on a real Phase 1 save |
| Tests pass | Verified | 147/147 unit and integration, 12/12 E2E at the end of Phase 2 |

### Known limitations (accepted for Phase 2)

- A queued job can’t be cancelled; ingredients are committed when queued.
- Orders come from the board, not from walking NPCs; villagers arrive with the NPC system in Phase 3.
- No backpack upgrades yet.
- Economy balance (prices, times, rewards) is a first pass; Phase 5 includes balancing.
- All Phase 1 limitations still apply, including that runtime checks used software rendering only.

## Phase 1 — Playable Farming Foundation (complete)

### Implemented

- Project initialization (Vite React + TypeScript, strict mode, npm scripts, `.gitignore`).
- Three.js scene, renderer lifecycle, responsive resizing, quality profiles.
- Tropical Lowland world with terrain, structures, vegetation and collisions.
- Player character with movement and procedural animations.
- Hybrid camera.
- Unified keyboard, mouse and touch input, virtual joystick.
- Interaction: proximity focus, tap/click selection, auto-walk, contextual action.
- Farming tools and the hybrid tool system.
- Soil preparation, planting, watering, compost, real-time growth with five visual stages, harvesting.
- Backpack inventory integration (atomic transactions).
- IndexedDB save/load with backup, validation, migration framework and clock protection.
- Main menu over the live 3D world, settings, about, pause menu.
- Initial interactive tutorial.
- Unit, integration and end-to-end tests; documentation.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Player can enter the game | Verified | E2E: New game and Continue on desktop and phone emulation |
| Player can move | Verified | E2E: WASD and joystick drag advance the walk step of the tutorial |
| Camera works | Verified | E2E: mouse drag advances the look-around step; visual review of follow, orbit and occlusion |
| Farming interactions work | Verified | Unit, integration and E2E: till, plant, water, compost, harvest |
| Crops grow and can be harvested | Verified | Unit tests for growth; E2E harvest after advancing the browser clock |
| Core functionality works with desktop controls | Verified | Desktop E2E suite |
| Core functionality is usable with mobile touch controls | Verified in emulation | Phone-landscape E2E (Pixel 7 profile, touch enabled). Not yet tried on a physical phone. |
| Save/load works for the farming state | Verified | Integration tests on IndexedDB; E2E reload keeps the harvest |
| No critical runtime errors | Verified | E2E fails on any console error or uncaught exception |
| Build succeeds | Verified | `npm run build` |
| Tests pass | Verified | 94/94 unit + integration, 7/7 E2E at the end of Phase 1 |

### Still recommended from Phase 1

- **Physical device check.** All runtime verification so far used headless Chromium with software rendering (SwiftShader, about 1–3 frames per second). Frame rate, touch feel and layout should be checked on a real desktop GPU, one mid-range Android phone and one iPhone (Safari) before Phase 2. The rendering budget is small (one shared material, instanced vegetation), so problems are not expected, but this is unmeasured.
- **Safari and Firefox** have not been tested.

### Known limitations (accepted for Phase 1)

- All 3D assets are procedural placeholders built in code, behind `AssetCache` keys, ready to be swapped for GLB models.
- No audio yet (Phase 4/5). The settings panel says so.
- Harvest quality is shown but does not affect item stacks or prices until the economy exists.
- Auto-walk moves in a straight line and slides along obstacles; there is no path-finding. If blocked for 1.4 s it stops and tells the player.
- Camera occlusion only checks the farmhouse, the only building tall enough to block the view.
- Changing graphics quality applies resolution and shadows immediately; plant density applies on next launch.
- The JavaScript bundle is about 875 kB (239 kB gzipped), mostly Three.js. Code splitting is scheduled for Phase 5 with the PWA work.
- Pinch-to-zoom is implemented but not covered by an automated test.

## Next: Phase 6 — Android & iOS

Native packaging (Capacitor or similar), device testing, store preparation. Starts on the user’s instruction; a real-device test of the Vercel deployment should come first. Details in the master brief and in [GAME_DESIGN.md](GAME_DESIGN.md).
