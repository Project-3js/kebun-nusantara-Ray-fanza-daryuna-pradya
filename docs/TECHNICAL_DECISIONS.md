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
