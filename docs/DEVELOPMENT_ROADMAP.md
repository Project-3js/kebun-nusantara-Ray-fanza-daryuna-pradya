# Development Roadmap and Status

Last updated: 2026-12-02.

## Current: v1.1 — Nature Interaction & Daily Life (branch `feature/v1.1-nature-interaction`)

Built on the user’s instruction on a separate branch from the tagged v1.0 baseline (`v1.0`, app 0.5.2, schema 5). Production (v1.0 on Vercel) is not touched; v1.1 is deployed by the owner only after QA.

### Implemented, one module at a time
1. **Tree cutting:** harvestable trees (sengon, Sumatran pine, teak) with saved chop progress, wood, stumps that regrow, protected banyans, decorative trees untouched; axe tool; wood waits by the stump when the backpack is full.
2. **Grass and weed clearing:** alang-alang and wild scrub patches with fiber (and compost) rewards, all-or-nothing when the backpack is full, regrowth timers, cleared ground persists and frees building space; decorative grass is never clearable; sickle tool.
3. **Sleeping:** bed at the farmhouse door (18:00–06:00), confirmation with times, wake at 06:00 through the farm’s own forward-only clock and the shared simulation step (no separate sleep timer), saved before the wake-up screen.
4. **UI:** axe and sickle in the toolbar (keys 6 and 7), contextual prompts for trees, stumps, weeds and the bed, sleep panel and wake-up screen. On phones the seven tools shrink to fit between the joystick and the action button instead of overlapping them.
5. **Save compatibility:** schema 6 with a migration from schema 5; tested on a real save written by the v1.0 build; tampered nature state and clock offsets are rejected.
6. **Tests:** unit, integration and end-to-end tests for each module, desktop and phone.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| v1.0 features preserved | Verified in automation | All v1.0 end-to-end flows and unit/integration tests still pass (see TESTING.md) |
| v1.0 saves load in v1.1 | Verified | `tests/integration/v11Migration.test.ts` loads a save captured from the v1.0 build, migrates it to schema 6 and plays it |
| Trees, weeds and sleep persist across reloads | Verified | Unit and integration tests; browser tests reload the page and check the stump, the cleared patch and the morning |
| Sleep advances time exactly once, never backwards | Verified | `tests/unit/sleep.test.ts`, `tests/unit/clock.test.ts`, `tests/integration/sleepPersistence.test.ts` |
| No item duplication; full backpack is safe | Verified | Unit tests for chopping, stump pickup and clearing with a full backpack |
| Phone layout: no overlapping controls | Verified in emulation | Browser test measures toolbar, joystick and action button at 640×360, 667×375, 844×390 and 932×430 |
| Typecheck, lint, unit, integration, E2E, production build | Verified | Type check and build pass; lint 0/0; 309 unit and integration tests; 42 end-to-end runs (desktop and Pixel 7 landscape), 0 failures (TESTING.md) |

### Known limitations
- Same as v1.0: no physical-device, Safari or Firefox testing from here.
- The farmhouse has no walkable interior, so the bed is used from the door.
- Game time runs at one game hour per real minute; a night’s sleep is 8–12 real minutes of farm time, so long crops keep growing after waking.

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
