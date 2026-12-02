# Technical Decisions

Each entry records what was decided, why, and what would make us revisit it.

## TD-01 Stack: React + Three.js (no React Three Fiber) + TypeScript + Vite
Mandated by the brief. Three.js is used directly so the render loop is fully independent of React; React only renders menus and the HUD from low-frequency snapshots. React Three Fiber was not added: it would put scene updates in React’s reconciler, which the brief rules out for high-frequency work.

## TD-02 Dependency versions pinned and at least two weeks old
All packages are pinned to exact versions installed with `npm install --before=<date two weeks earlier>`. Newly published releases are where supply-chain attacks usually land; a short delay lets the community catch them. Runtime dependencies are only `react`, `react-dom`, `three` and a self-hosted font. Phase 2 added no dependencies.

## TD-03 Strict TypeScript
`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noUnusedLocals/Parameters` and `erasableSyntaxOnly` (from the template) are on for the app, tests and config. No `any` in the codebase. TypeScript 7 (the native compiler) is what the current Vite template ships.

## TD-04 Pure rules, one mutator
Farming, inventory, growth, tutorial and schema logic are pure functions that return new values or an error. Only `Game` writes to `GameState`. This makes integrity rules (no duplication, no negative quantities, failed actions change nothing) testable without a browser.

## TD-05 Time from timestamps and a monotonic clock
Growth is computed from `plantedAt` and the wall clock, never from timers, so it is identical after reloads and offline. `GameClock` refuses to go backwards (persisted `lastSeenAt`), so device clock changes cannot produce negative progress or undo growth. It reads `Date.now()` at call time so browser and test clock changes are honoured. Clock moving forward cannot be detected without a server; for a local single-player game that is acceptable.

## TD-06 IndexedDB with main + backup slots in one transaction
The previous good save is moved to `backup` and the new one written to `main` in a single read-write transaction, so an interrupted write never leaves the player without a valid save. Checksums detect damaged payloads; validation rebuilds a clean state from known fields only. No IndexedDB wrapper library: the needed surface is three small helpers.

## TD-07 Save immediately on item and plot changes
Originally saves were debounced by 1.5 s. End-to-end testing showed a harvest could be lost if the tab closed in that window. Now every item or plot change triggers a save immediately; concurrent requests coalesce into one follow-up write. Movement is saved every 10 s and on pause, page hide and quit.

## TD-08 Procedural low-poly placeholders behind an asset cache
No licensed GLB assets exist yet. All models are built from primitives with baked vertex colours and one shared flat-shaded material, which keeps draw calls and texture memory low. Every model is requested from `AssetCache` by a stable key, so GLB files can replace them without touching gameplay code.

## TD-09 Instancing and quality profiles
Vegetation uses `InstancedMesh` (one draw call per plant type). Shadows follow the player with a tight frustum. Quality profiles (High / Balanced / Low) control pixel ratio, shadows and vegetation density; Auto picks Balanced on touch devices. Three.js r187 removed `PCFSoftShadowMap`; `PCFShadowMap` is used.

## TD-10 Unified input
`InputManager` turns every device into one `InputFrame` (move vector, run, look, zoom, interact, tap, tool slot). The on-screen joystick and action button call the same manager. Gameplay never reads DOM events, which keeps native packaging (Phase 6) straightforward.

## TD-11 Interaction buffering
At low frame rates a key press during the previous action’s animation was dropped. One interaction is now queued while the farmer is busy and runs when the animation ends; manual movement clears the queue.

## TD-12 Collision on the ground plane
Circles, segments and boxes in 2D with iterative push-out. No physics engine: farming needs predictable sliding along fences and trees, not rigid bodies.

## TD-13 Camera look-ahead
The camera aims 1.7 m ahead of the farmer at a slightly higher default angle, so the plot being worked is not hidden behind the character.

## TD-14 Self-hosted font
Plus Jakarta Sans (SIL OFL) is bundled through `@fontsource-variable` rather than loaded from a CDN, so the game keeps working offline once it becomes a PWA.

## TD-15 PWA deferred to Phase 5
As instructed. The app shell is a single static build, assets are bundled, and saving is local, so adding a service worker later needs no architectural change.

## TD-16 End-to-end tests run on Low quality
CI browsers render in software. Tests choose Low quality through the real Settings UI, which keeps them fast without test-only code paths. Elapsed time is simulated with Playwright’s `clock.setSystemTime`, which only moves the wall clock and leaves real timers running.

## TD-17 Atomic economy through one ledger and one save record
Every action that moves items or coins builds a list of per-storage changes plus a coin change and applies it through `applyLedger`, which validates everything on copies first. On disk, the whole `GameState` (all containers and coins) is one IndexedDB record written in a single transaction, together with the backup copy. This satisfies the brief’s rule that multi-record inventory changes be atomic: there is no state in which one container is updated and the other isn’t, in memory or on disk. Splitting containers into separate IndexedDB records would add cross-record transactions without adding safety; revisit only if saves grow large enough to make whole-state writes slow (currently a few kilobytes).

## TD-18 Production from timestamps, with explicit pause semantics
Jobs store `startedAt` and `blockedAt`. Completion time is derived; a job whose output doesn’t fit waits in the queue (paused) and resumes when the player collects. Because storage only shrinks through collection, which advances the building first, finished jobs are never back-dated past a pause, and a job is removed in the same step that stores its output (idempotent completion). Ingredients are taken at queue time so a queued job can always finish.

## TD-19 Deterministic orders limited to obtainable items
Orders are generated from a seeded RNG keyed by the order counter, so offline refills are reproducible and testable. The pool contains only crops the player can grow and products of owned buildings made from them, which guarantees no order depends on an unavailable item or locked feature.

## TD-20 Schema v2 and forward migration
Phase 2 added coins, the barn, buildings, orders and a job counter. `MIGRATIONS[1]` upgrades a v1 save in place with defaults; validation then checks every new field, including that capacities match their upgrade level, so a hand-edited save can’t grant extra storage.

## TD-21 End-to-end tests start from prepared saves
Economy E2E tests start a game through the UI, then edit the save in IndexedDB (recomputing the checksum in the page, exactly as the game does) to place the farmer at a facility with known items. This keeps tests fast under software rendering without adding any test-only code to the game.

## TD-22 Level derived from XP; rewards tracked separately
The save stores total XP and the highest level whose reward was paid. The level is always computed from XP, so the two can’t disagree; `addXp` pays any unpaid levels in order and advances the counter in the same update. Calling it with zero XP settles rewards after a migration.

## TD-23 One event pipeline for XP and quests
Player actions become `GameEvent`s; `applyEvents` adds their XP and advances quest counters together. New activities only need an event and an XP value. Event objectives count from when a quest becomes active; state objectives (level, building, region, workers, items) are read live, so they can’t drift.

## TD-24 Daily tasks keyed by local date and the monotonic clock
Tasks for a date are chosen deterministically from the date string. A new day only replaces the list when the date moves forward; because the game clock never goes backwards, setting the device date back can’t restore claimed tasks. No streaks, so missing days costs nothing.

## TD-25 Regions as walkable zones plus gate colliders
The world is one terrain with plateaus. Walkable space is the union of the lowland circle, each pass and each region circle; locked regions are closed by a segment collider at the gate, removed on unlock. This keeps one continuous world without loading screens and is trivial to test.

## TD-26 Ordered, idempotent worker rounds
All due rounds for all workers are processed in time order before production and orders are advanced, and before any player action that touches items. Each worker’s `lastRoundAt` advances in the same state update. Stepwise and single catch-up produce identical states (tested). Workers use barn-only sources, so they can never spend what the player carries.

## TD-27 Camera occlusion from the head
The camera aims 1.7 m ahead of the farmer, but occlusion is tested from the farmer’s head. Starting a ray inside a building missed its walls (back faces are ignored), which let the camera end up inside a nearby barn.

## TD-28 Weather and time as pure functions of the clock
No weather state is saved. Each 8-minute slot’s weather comes from a hash of the slot number; the day phase is the wall clock modulo 24 minutes. Rain watering is computed from planting time to readiness. This makes offline progression and reloads agree by construction, and makes tests deterministic.

## TD-29 Grid placement with a pure validator
Placement is validated by one pure function using footprints on a 1 m grid. The same function guards the UI preview, placement, moving and save loading, so a hand-edited save can’t smuggle in overlapping buildings. Trees are passed in at run time because vegetation is generated by the renderer.

## TD-30 Animals produce once per feeding
Animal houses are parallel slots: feeding sets `fedAt`, and when the time has passed the product goes to storage and the animal is hungry again. With no chaining between animals, offline correctness and the “waits when full” rule are simple and tested.

## TD-31 Procedural audio
Ambience is synthesized with WebAudio (filtered noise loops, scheduled oscillator chirps). No audio files means no licensing and a tiny download. The mix is a pure function of time of day and weather, so its logic is unit-tested.

## TD-32 Handwritten service worker generated at build time
A small Vite plugin writes `sw.js` from `pwa/sw-template.js` with the exact list of built files and a version hashed from their content. No Workbox or PWA plugin dependency is needed for this one strategy (precache everything, cache-first for hashed assets, network-first for the page). The worker never activates itself; the page asks the player and saves first.

## TD-33 Adaptive resolution only in Auto
Lowering resolution is the cheapest lever on weak GPUs. It applies only when the player chose Auto, so a fixed choice is respected.

## TD-34 Balance by model, with tests
Balance is checked by an explicit model of an engaged player (handling time per plot, best crop per region, region purchases) rather than by feel. Tests pin the intended pacing range; the report documents the numbers.

## TD-35 Curve changes migrate saves
Because level is derived from XP, changing the curve would silently change players’ levels and break the `levelRewardsClaimed` invariant. Schema v5 converts XP so each player keeps the same level and share of progress.

## TD-36 Deployment left to the owner’s accounts
The sandbox used for development cannot reach GitHub or Vercel, and pushing code needs the owner’s accounts and decisions (repository visibility, licence). The repository, CI and `vercel.json` are ready; `docs/DEPLOYMENT.md` lists the steps.

## TD-37 Interactive nature as fixed, hand-placed data
Harvestable trees and weed patches are listed in `config/nature.ts` with stable ids, separate from the seeded decorative vegetation. Saves store only what changed (chops, felling time, logs, clearing time), so v1.0 saves need nothing more than an empty record. Decorative plants near them are filtered out after placement, so the seeded layout of all other scenery is unchanged. Anything an older farm built on such a spot wins: the tree or patch is simply absent.

## TD-38 Nothing harvested is ever lost
Wood that doesn’t fit in the backpack waits by its stump; weeds aren’t cleared unless all their rewards fit. Both are decided inside the pure rules, so the interface can’t bypass them.

## TD-39 Sleep moves the farm clock, not a separate timer
Sleeping raises a saved, forward-only clock offset and then runs the same catch-up as Continue (`advanceSimulation`). Because every system already derives from timestamps, sleep needs no special cases, cannot run anything twice, and cannot move time backwards. Bed is limited to 18:00–06:00 so one sleep skips at most 12 game hours; otherwise sleeping repeatedly would be an unlimited fast-forward of the economy.

## TD-40 Tests skip time through the game clock
Shifting the browser’s clock made long end-to-end runs flaky. Tests now advance farm time through the same routine sleeping uses (behind a debug flag) or by raising the saved offset before Continue.

## TD-41 Hold-to-chop keeps whole hits as its progress
Chop progress is stored as landed hits (`hits`, as since schema 6), not as a fraction of a hold. Each swing lands its hit at the impact moment, so releasing keeps every hit that landed and loses only a swing still in the air, which the farmer lowers without effect. This needed no save change, keeps `chopTree` the single authority over felling and wood, and makes "harvested exactly once" a property of the existing rules. The fill during a swing is drawn by the browser (a CSS transition timed to the impact), so React updates only at the start and end of each swing.

## TD-42 A walk-in farmhouse instead of a full interior system
The bed had to be inside the farmhouse, but enterable interiors are planned for v1.2. Only the farmhouse was opened up: its floor and steps are height surfaces in the same world, walls and the platform rim are ordinary 2D colliders, and the roof and upper walls fade while the farmer is up on the house. There is no scene switch, no second world, and nothing to load. Interaction targets got a level (ground or house) so the bed can't be used through the floor from outside and ground targets don't react from the veranda.

## TD-43 Lying in bed is visual only
The lying pose is drawn on top of the farmer's logical position, which stays on the spot beside the bed. Saves, collisions and the camera only ever see a farmer standing beside the bed, so a reload or a crash mid-sleep can't leave the farmer stuck in bed or inside its collider, and the wake-up spot is guaranteed clear. The bed's centre, side spot and lying pose are derived from the bed's transform in house-local coordinates, not written as world coordinates.
