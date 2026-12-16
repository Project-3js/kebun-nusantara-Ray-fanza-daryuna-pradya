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

## TD-44 Objects stand on the lowest ground under their footprint
Scattered plants and rocks, trees, weed patches, stumps, props, facilities and placed structures used the terrain height at their centre, so on a slope the downhill edge hung in the air. Each now takes the lowest terrain height under its footprint (a ring of samples for round things, a 3×3 grid for rectangles), and sinks a little into the uphill side instead. This is a placement rule, not a global offset, so flat ground is unchanged (facilities move by less than a centimetre). The fern model was the one origin bug: its fronds started 0.35 m up; they now start at the ground with a small base.

## TD-45 Looking up is a tilt of the aim, not an orbit under the farmer
Below zero, the camera's pitch no longer lowers the orbit (that would put the camera under the ground or behind the farmer's feet). The camera stays at shoulder height, comes a little closer and raises its aim point, so the view tilts up to the sky while the farmer stays in frame at the bottom. Ground clamp and obstruction pull-in are unchanged and still apply.

## TD-46 Sun, moon and light from the phase alone
The sun's and moon's positions, and the direction of the one shadow-casting light, are pure functions of the day phase (`skyBodies`). Nothing is animated by a separate timer, so a loaded, caught-up or slept-through farm shows exactly the sky of its clock. At dusk and dawn the light swings from sun to moon over about an hour and a half of game time, dimmed while it crosses, so shadows never jump. The discs sit in a group that follows the camera, as things infinitely far away should.

## TD-47 A fixed pool of torch lights
Every point light in a forward renderer is evaluated by every lit material, and changing how many there are rebuilds every shader. So the number of real lights is fixed by graphics quality (4, 2, 1) and never by how many torches exist; the pool hands its lights to the flames nearest the farmer, fading over 0.6 s when one moves to another flame, with a 2 m margin so two equally near torches don't trade it back and forth. Every flame also gets a halo and a painted pool of light on the ground (additive, following the terrain), fainter where a real light already shines, so far torches still read as lit at almost no cost. Lights stay in the scene by day at zero intensity, for the same reason (no shader rebuild at dusk).

## TD-48 Placement by pointing at the ground
A tap or click during placement is cast against the terrain height function by marching along the ray and bisecting (no terrain mesh raycast, so it also works on the farmhouse floor and costs nothing to keep). The preview is then anchored at that point instead of following the farmer. Dragging is decided at the press: if the press lands on or right around the preview, the input layer hands that pointer's movement to the preview instead of the camera, keeping the offset between finger and preview so it doesn't jump. The placement rules are untouched; only the farmer-in-the-way check moved to every frame, because an anchored preview can be walked into.

## TD-49 The watering can is state; the migration gives a full can
Water is a number in the save (`wateringCan.water`, schema 7), checked in the pure farming rules (`performAction` refuses watering with an empty can; workers and rain use `waterPlot` directly and never touch it). Existing farms migrate to a full can so an update never leaves a player unable to water. Tested with saves captured from the real v1.0 and v1.1 builds.

## TD-50 English text is the translation key
Every text the player sees is written in English in the code and passed through `t()` (or `mark()` for constants translated where they are shown); `i18n/id.ts` maps each English text to Bahasa Indonesia, with `{name}` placeholders. Game data (crops, items, quests, villagers, signs) keeps its English names and is translated where it is displayed, so saves never contain translated text and switching language needs no reload: the React UI re-renders from the language setting and the canvas signs redraw on a change. A unit test reads the source and the game data and fails on any text without a translation, on placeholders that differ and on entries nobody uses, so a new English text cannot ship untranslated. The choice is a device setting (localStorage and the settings record), not part of the farm save. Bahasa Indonesia is the default because the players are Indonesian; unit tests run in English, and end-to-end tests switch to English through the real title-screen switch.

## TD-51 The tutorial ring finds its target by name or by projection
Each tutorial step names what it is about per device: a HUD control (found by a `data-tour` attribute on the element, so layout changes need no coordinates) or a place in the farm (the game projects a world point to the screen every animation frame; the farmer is followed live). A place becomes the action button or prompt once the farmer stands at it, because that is the next thing to press. The overlay is one React component positioned with `requestAnimationFrame` and refs (no re-render per frame); the ring ignores the pointer, so the control under it stays usable. The card is put on whichever side covers least of the ring, other controls and the middle of the view. Steps that only explain something have a Next button; steps that teach an action wait for it, as before. Old saves keep their place through a step mapping (schema 8).

## TD-52 On phones, a building being placed follows the finger
In placement on a touch screen, a one-finger press anywhere grabs the preview and moves it as if the finger were on it (the preview's screen position plus the finger's movement, cast to the ground), so it never jumps and the finger never covers it; two fingers turn and zoom the camera. The joystick stays: it is an element of its own over the view, so a finger on it walks the farmer and never reaches the view's input, while a finger anywhere else moves the building (first hidden, put back after testing on a real phone: players still want to walk while placing). A mouse still grabs only on the preview, since clicking elsewhere places it there and dragging elsewhere turns the camera (TD-48).

## TD-53 Item pictures are drawn as small SVGs in code
Every item's picture is a 32×32 flat SVG written as a React element (`src/ui/itemDrawings.tsx`), with a shared outline colour and a few helpers (shine, sparkle for rare kinds, a seed sack with the crop on its label, a sapling for orchard trees). No image files: nothing to download or cache, they scale crisply from 16 to 32 px, they follow the item list (a unit test fails if an item has no picture), and seeds and saplings are built from the crop drawings so a new crop needs one drawing. In dark mode a thin light drop shadow keeps the dark outline readable.

## TD-54 The paddies leave old saves and old scenery untouched
Saves store plots in the order of `plotLayout()`, so the six paddies are appended after every other plot and the schema 9 migration only appends the missing ones. Loading re-runs the placement rules on every saved building, so new no-build ground (the terraces, the bamboo pipe, the moved embung) lies entirely inside the old embung's no-build circle: every placement that was valid in v1.3 is still valid (checked over all 181,490 grid placements; 2,659 became newly buildable). Scenery is scattered from a seeded random sequence and blocks building, so it still sees the ground as it was before the paddies (`isReservedForScenery`, `POND_BEFORE_V14`); spots that now fall in the paddies or the new embung are hidden without skipping their random draws, so every other tree, rock and plant stays exactly where it was (colliders compared at every density). Terrace and dike heights come from `sawahGround`, shared by the terrain, the water surfaces and the ducks.

## TD-55 Seasons are a function of the clock, not state
Like the weather (TD-28), the season is computed from the farm clock (`seasonAt`), so every reload, offline catch-up and sleep agrees, and nothing is saved. Seasons began on 1 December 2026; before that the weather is exactly as it was, so a crop planted before the update keeps the rain it had and gets no season bonus. The season multiplies the per-slot odds of rain and clouds, with caps, rather than drawing a second random number, so the same slot noise decides the weather as before. A paddy counts as watered by the pipe when it was planted in a rainy season, decided by its planting time, so the answer never changes while the crop grows.

## TD-56 Daily prices move around unchanged usual prices
The usual prices stay the source of truth (orders, balance figures and recipes still use them). A day's price is the usual price times a factor computed from the item and the market day (`src/economy/prices.ts`): a seasonal cosine (lowest mid-season for the crop's own season), a drifting jitter (each day leans on the two before it, from a hash of item and day), and a bonus for the one item of the day, clamped to 70–140% and rounded to whole coins. Being a pure function of the clock, it needs no save change, and the barn assistant's offline rounds sell at the price of the day each round falls on. Amplitudes per kind of goods follow how Indonesian markets behave, but are capped so that planting in season and selling at once never pays less than planting out of season (the season bonus is one more at harvest and planting out of season has no penalty in this game); a unit test checks this for every seasonal crop with full care. The “Panen raya” and “Langka” tags are shown only when the rounded price really differs from the usual one.

## TD-57 Walk-in buildings share one framework and stay inside their no-build squares
The barn, the mill, the sambal kitchen and the worker hut are `WalkInBuilding`s (`src/world/walkIn.ts`): a building module (`src/world/buildings/*`) describes, in a local frame with the door towards +z, its floor and steps, its room, its colliders, four meshes (base, upper walls, roof, interior) and where inside the panel opens; the framework turns it into the world (any rotation, so the kitchen at −0.5 rad needs nothing special), gives walking heights, decides when the farmer is inside, fades the roof and upper walls, and keeps the occluder list for the camera. The farmhouse keeps its own class (bed and sleep) with the same behaviour. Old saves had to keep working without a migration, so instead of growing buildings into new ground, each one stays inside the square around its site that `structures/placement.ts` already reserved (max(width, depth)/2 + 1.2 m): no structure a player placed can be in the way, and placement rules, scenery scattering and villagers are untouched. Fronts stay where they were so the spot in front of each door, where E opens the panel at once, didn't move. A unit test checks every collider and mesh of every building against its square and against villagers' homes and walks, plots, the fence, trees, weeds and scattered plants.

## TD-58 Levels per building; a room-wide target opens the panel inside
`interaction.level` is now 'ground', 'house' or a building's id: a building on stilts counts from its floor, one on the ground from just inside its walls. Each building has one interior target that opens its facility's panel (`opens`), reaches every corner of the room and is focused whichever way the farmer faces (`wide`), so inside, E always opens the panel; outside targets can't be used from inside and the other way round, as with the farmhouse.

## TD-59 The camera never loses the farmer inside
Only the parts below 0.95–1.0 m above the floor stay solid while the farmer is inside; everything above (walls, posts, beams, gables, roof) is in the fading meshes, and furniture is kept low (shelves, boards and hats were lowered where the test found them in the way). The rule is enforced by a unit test that raycasts from the camera, as `CameraRig` places it, to the farmer's head from every walkable point inside every building and the farmhouse, from 12 directions, 3 camera heights and 2 zoom levels, with the stock at its fullest; an end-to-end test checks the same in the running game on a computer and in phone emulation.

## TD-60 Furniture is cheap to draw, and contents follow the state
Each building's furniture is one merged mesh with baked colours; the stock that changes (sacks, corn, baskets and their heaps, jars, bottles) uses instanced meshes with per-instance colours, updated only when what they show changes (pure functions in `buildings/stock.ts`, tested). Furniture casts no shadows (it stands under a roof) and is drawn only within 14 m. Measured against v1.4 at the same places: +4–14% draw calls and 2–8% more triangles near the buildings, fewer at the worker hut. Workers with no job lie on the hut's bale-bale using the farmer's own lying pose; workers at the mill, kitchen and barn work at spots inside, facing the machine or stove. The mill's sound is synthesized (a muffled sawtooth pulsing like a small diesel, plus band-passed noise for the huller), like the rest of the game's audio.

## TD-61 Villagers walk on a grid built from the colliders
Villagers and workers find their way on a 0.5 m grid over the lowland (`npc/navGrid.ts`): a cell is solid if a body of the farmer's radius standing at its centre would touch a collider, which takes in the player's own buildings, trees, the farmhouse, the walk-in buildings and the market counter. Crops are soft (villagers keep off them, workers cross them at a cost), the dirt path and roads are a little cheaper, cells beside walls a little dearer. A* finds the way and the path is pulled straight between corners still in plain sight; a spot in a snug place (behind the counter, in front of a bench) is reached with a short last step from the nearest free cell, checked against the colliders themselves. The ground layer (water, crops, paths) is worked out once (about 70 ms in Node); when a building is put down or a tree falls, the grid is rebuilt by copying it and marking the colliders again (under 1 ms), and everyone walking plans again. A walk across the whole farm takes about 2.5 ms to plan, and plans are made only when someone sets off or gets stuck. Rejected: steering along fixed routes (the v1.0 approach), which a single fence across the route would block for good.

## TD-62 No way at all: wait in sight, skip ahead unseen
If a villager is pressed against something for a while they plan again; after a few tries, or if no path exists (the player has walled a spot in), they wait and try again, and move to where they were going only if the camera can see neither where they are nor where they are going. They leave for home and arrive in the morning at the edges of the world along the roads, and vanish only when out of sight or well away from the farmer. In simulated working days with 45 random valid buildings on the farm (five different layouts, the camera counted as seeing everything), nobody needed to skip ahead and every walk ended within about 40 seconds.

## TD-63 The day is a function of the clock; nothing is saved
Schedules (`npc/schedule.ts`) are blocks of game hours per villager; what someone is doing is a pure function of the farm clock (and of the weather for shelter). A change of block or of the rain starts a new plan; reservations (warung seats, shelters) are given up by everyone whose plan changes before anyone takes a new one, so seats can't be double-booked. After a load, a night's sleep or a time skip (the clock jumping by more than 30 s), everyone is put straight where their plan has them: at the place, seated or lying down, or gone home. So the save schema stays at 9 and an old farm simply shows the villagers where the hour has them.

## TD-64 Separate colliders for villagers where they need room
The farmer meets the market stall and the warung each as one block, so the farmer stays out from under their roofs (where the camera would lose them); villagers meet the counter, bench, table and poles, so Bu Sari can step behind her counter in the rain and Mbok Ijah can stand at her stove. `World.npcColliders` holds the villagers' list; everything else is shared.

## TD-65 A press that acts at once swallows its own click (v1.6.1)
The on-screen action button acts on the press (pointerdown), so ordinary actions feel immediate and chopping can be held; a tap beside a dialog closes it on the press too. On a touch screen the browser still sends a click when the finger lifts, aimed at whatever is under the finger by then. At the market that was the stall's own "Sell all" button (a phone tap sold a whole stack of rice); beside a dialog it was the button behind it (the backpack opened). After such a press, `input/ghostClick.ts` swallows the next click in the capture phase, before React sees it, if it comes within 600 ms of that finger lifting and no new press has begun; keyboard clicks (`detail` 0) pass. A tap on the game view is acted on when the finger lifts, so it arms the same guard at the lift. Rejected: acting on the click instead of the press (a noticeable delay on the most-pressed button, and holding to chop needs the press), and `preventDefault` on `touchend` (React's touch listeners and Safari's handling make it unreliable, and it would not cover a mouse on a touch-layout device).

## TD-66 Out of the door is out (v1.6.1)
A figure leaving a walk-in building walks a route that starts inside, through the doorway, then across the farm. It used to count as inside the building until it reached its next goal, so workers walking from the hut to the mill were still "in the hut": no banana leaf in the rain, no keeping apart from others, and a new plan after getting stuck started again from the hut's door. The route now records where the doorway ends; past the step outside the door, the figure is out. The end-to-end test of workers walking to work had only caught them out of doors in the last seconds before the mill, and failed on GitHub's faster runner, where the walk started later relative to the test's wait. It now also waits for the hour by skipping the clock, so it no longer depends on how long the game takes to load.

## TD-67 The paddies' water: rain in the rainy season, the pump in the dry season (v1.7)
v1.4's bamboo pipe came from a "spring box" whose water stood lower than the pipe (it ran uphill), and ploughed paddies stood under water in the dry season with nothing feeding them. Nothing could be added north of the paddies to make a spring believable: that ground is only a 1 m strip where nothing can be built, and a hill there would cover ground players may have built on. So the sawah is rain-fed (tadah hujan) in the rainy season, as many Indonesian terraces are, with the overflow drawn running down to the embung; in the dry season a pump on the embung's bank lifts the water the embung kept. The rule stays what it was for rice (planted in the rainy season counts as watered; in the dry season it needs water), only the way of giving it changes: the pump instead of the can. The can refuses paddies, because carrying cans of water to a paddy is not how a sawah is watered. Ploughed paddies are flooded by season, which needs no saved state.

## TD-68 What the pump floods is saved only on planted paddies (v1.7)
Planted paddies record their watering already (`wateredAt`), so the pump sets that. A ploughed paddy has no field for it, and the save schema change agreed for v1.7 was for birds only, so a ploughed paddy the pump has flooded stays under water for half a game day in memory only; after a reload it is dry again until it rains or the pump runs. Rice planted into it meanwhile starts out watered (saved), so the player loses nothing.

## TD-69 Birds: only `pecked` is saved, flocks come only while playing (v1.7)
A flock is a short event of play (half a minute), so it isn't saved; what it ate is (`pecked`, 0–2, on the planted plot, schema 10). Flocks come only in playing time (not while asleep, paused or away), so nobody comes back to a farm eaten bare, and offline growth is unchanged. The rules (`farming/birds.ts`) are pure and stepped with the frame time, so tests drive them directly; the game only draws them and adds `pecked`. The harvest takes `pecked` off (never below one) in `harvestPlot`, so workers' harvests count it too. Chasing them is walking up (within 2.6 m), the tali kaleng from anywhere, or a field worker at work.

## TD-70 New fixed scenery only where nothing can be built (v1.7)
The pump, hoses, drain chute, saung, scarecrow, rope post and poles stand only on ground inside the fixed no-build areas (the sawah's rectangle, the strip north of it, the embung's and the paddies' circles). `noBuildAt` in `structures/placement.ts` answers that for a point, and a unit test checks every point the scenery stands on (`Sawah.footprint`). So no building placed in any earlier version can be in the way, and no placement rule had to change. The hose was routed through the narrow overlap of the embung's and the east paddy's circles for this reason.

## TD-71 Swaying rice in the vertex shader (v1.7)
Rice sways by a small change to the low-poly material's vertex shader (`onBeforeCompile`): the plant leans with the square of its height, in a slow wave across the paddies, from one shared time uniform. Instancing or moving meshes per plot would cost draw calls or CPU every frame; this costs neither. The shadow pass uses the unchanged depth material, so shadows don't sway; at the sway's few centimetres that doesn't show.

## TD-72 Villagers checked frame by frame; the farmer is someone to make room for (v1.7)
`tests/unit/villagerMotion.test.ts` runs whole days at 30 frames a second and flags what looks wrong to a player: jumps while seen, walking backwards, spinning, a walk cycle standing still or gliding, two people inside each other, someone inside the farmer, walking without getting anywhere, and greeting without end. What it found was fixed rather than allowed: workers' places in the hut 0.28 m apart, workers leaving a building at the same moment, villagers walking into the farmer, staring at the farmer, setting off backwards when turning, walking into someone ahead. The farmer is a soft obstacle: people steer round them, stop short of a spot they stand on, and squeeze past one in a doorway after a moment (a farmer standing in the barn's door would otherwise keep a worker out for as long as they stood there). Villagers and workers still don't block the farmer.

## TD-73 The tutorial's harvest step ripens rather than skips (v1.7)
"Skip the wait" ripens the quick crop closest to ready instead of passing the step, so the harvest itself is still learnt and the next steps (backpack, barn, market) have something to work with. Only quick crops (six minutes at most: the starter corn, chili, tomato) in field plots, never rice or trees, so replaying the tutorial gives nothing worth having. With nothing quick growing (a farm that carried an old tutorial into v1.4, say), "Skip this step" moves on.

## TD-74 Faster growth: a tiered cut, and care that speeds growth (v1.8)
The owner's mentor found crops slow to grow. Agreed: cut short crops to about half and long ones to about a third (a flat cut would leave durian at 45 minutes; a deep flat cut would make corn trivial), and let watering and compost each take 15% off the growing time, so care is felt as speed as well as a bigger harvest. The speed-up applies to the whole growth (`growthSeconds`), so a crop watered late is at once further along; care is only ever gained (watering and rain stay, compost stays), so progress never goes backwards. Rain's watering is still judged over the crop's base time (`isWatered`), which keeps the two from depending on each other. Harvest XP stays the growing minutes, so it follows the shorter times; prices stay, which keeps coins per harvest and the market as they were. The balance model shows the same levelling pace for an engaged player, because one person's time per plot, not the growing time, is the limit there; waiting is what got shorter. Everything that needs a crop's progress (plot visuals, birds, the plot card, workers, offline catch-up) goes through the same functions, so they always agree.

## TD-75 Place names as HTML over the canvas, not in the scene (v1.8)
Floating names could be sprites or canvas textures in the 3D scene (like the building plaques), but each would be a draw call, blurry at some sizes, and redrawn for every language. Plain HTML elements over the canvas are crisp, translate like the rest of the UI, and cost no draw calls: measured against v1.7 at five places on Balanced quality, draw calls and triangles are identical and script time per second is within the noise (TESTING.md). They are positioned after each render by writing a transform, only when it changed; the places are refreshed once a second. At most seven, the nearest, fading from 15 to 18 m, never over the top bar or the toolbar, and a label that would cover a nearer one moves above it or is left out. Inside buildings, in bed, while building and with a panel open they are hidden. Rejected: occlusion tests (labels show through buildings in front; acceptable for name tags and cheaper than raycasts every frame).

## TD-76 Tips are device settings, not save data (v1.8)
Which tips were given (`hintsSeen`), and whether tips and names are on, are kept with the language in the settings store, not in the save: the save schema stays 10 (as agreed, no silent schema change), an imported or replaced farm doesn't bring tips back, and a player who knows the game on this device isn't told again on a second farm. Settings saved before v1.8 load with names and tips on. The list is cleaned on read (strings only, no duplicates, at most 200).

## TD-77 When tips speak (v1.8)
One at a time, never during the tutorial or over a panel, the backpack, building or sleep. First words before suggestions: what the farmer is next to (a tree, weeds, a villager, wild food, the bed) and then the nearest place within its radius that hasn't explained itself; places of one kind share one (all fields, all gates). Suggestions only after 35 s with no action (pressing E or the action button, or opening a panel), at most one every 90 s, the same one not again for four minutes, and they are worked out from the farm as it is (`suggestion` is pure and tested): what needs doing now comes before what can be done while crops grow. Skipping the tutorial while keeping tips brings the first suggestion forward. A first word is marked as given when it is shown, not when it is closed, so it is never repeated even if the player ignores it.

## TD-78 Phones first (v1.9)
The owner said the game is for Android and iPhone only. New work is designed for touch on a landscape phone and checked in phone emulation at several sizes (568–863 px wide); the computer keeps working as it does, its end-to-end tests keep running, and where a feature differs (the controls card after skipping, the Guide's controls) the keyboard gets the plain equivalent. Hover titles are no use on a phone, so the season pill explains itself on a tap. Place names are page text under the HUD; on a small phone the quest card, a tip, the joystick and the action button cover a good part of the view, so a name that would hide (even half) under one of them, or under the tutorial's card, is left out (their boxes are read from the page about three times a second of real time, so a slow phone does not leave a name under a card that has just appeared), and a name the Guide lights steps below the card instead. The top bar compacts in steps (below 820 px and below 620 px) rather than wrapping or scrolling, so Pause is never cut off.

## TD-79 Scenery is cleared after it is scattered, never re-scattered (v1.9)
Where trees, bushes and grass grow is decided by one random sequence over the whole world, and what may grow where (`isReservedForScenery`, through `nearFacility`) is part of that sequence: changing it moves every plant. So the new things (the waterfall's rock, the workshops, the region villagers' ways, the kali) do not change it; `nearFacility` keeps meaning the farm's six facilities. Instead, a plant that would stand in one of them is not drawn and gets no collider, but is still placed with its random numbers drawn (`world/clearings.ts`, as the paddies did in v1.4), so every other plant keeps its place and look. Tall scenery (trees, bushes, rocks, tea) is kept further off than grass and flowers.

## TD-80 The region workshops are simple buildings (v1.9)
They are open pavilions drawn in each region's style, not walk-in buildings: the farmer works them from the front like the market, so no interiors, floors or occluders are needed, and production is the same code as the mill (data in `config/production.ts`). Unbuilt, the site is pegged out with a sign, as the sambal kitchen's was. They are hidden while the farmer is more than 90 m away (behind the hills). A production worker assigned to one walks out along the region's road and works at its front, out of sight of the lowland, like a field worker in a far region.

## TD-81 Schema 11: add the workshops, clear the way (v1.9)
Building states are a fixed list, so the three workshops need a schema change (approved, explicit). Loading also checks every placed structure against the placement rules, and v1.9 adds ground where nothing may be built (the workshops' sites, the kali and its banks, the region villagers' ways); a farm with something there would fail to load. The migration therefore moves it: an animal house goes to the nearest free spot of its own region with its animals, level and goods (searched ring by ring, keeping its turn if it can); anything else, which can be placed again for free, is put away. Only what is actually invalid is touched. If an animal house could find no free spot anywhere in its region, it is put away only if empty and not upgraded; otherwise it is left and the farm would not load (the game offers the backup): this needs a region filled to the last metre and is accepted. Checked on a real v1.8 save with a coop on the tea house's site and a fence across the kali.

## TD-82 The region villagers walk between three spots (v1.9)
The nav grid covers the lowland only. The region villagers' days are three spots (home, the field's edge, the workshop's corner) and the time of day picks one; they walk the straight line there, which tests check is clear of everything solid, of the plots, of anything built (no-build) and of scenery (cleared). Far from the farmer and out of view they are simply placed where their day has them, so they never walk while nobody looks and never jump while someone does. Near the farmer they stop and turn to him, as before.

## TD-83 The kali is cut into the ground, its banks drawn over it (v1.9)
The water levels are worked out once from the natural ground (`naturalHeight`): a little below the lowest ground across each sample, never higher than upstream, so the water only runs downhill. The spring stream never sinks below the embung's rainy level (low ground gets banks instead, little levees) and enters a hair above it, so in the dry season it drops into the low embung by a small fall; the spill leaves just below it and, with the embung low, lies dry in the dry season. `terrainHeight` carves the bed, banks and, through higher ground, valley sides; everything that stands on the ground follows. The terrain mesh's triangles are about 2.7 m across, wider than the stream, so they could cover its water: the mesh is kept below the water within 1.4 m of it, and the banks are drawn over it with the terrain's own colours and material (season tint included). The farmer is kept out by colliders along the water's edges, open at the stepping stones and the footbridge, whose sides are closed by low guards; their walking surfaces are floors in `World.heightAt`, flush with the ground at the ends. The villagers' walking grid treats the water as solid but for the crossings. The edge colliders are straight lines every 2 m (they follow the gentle bends to within a few centimetres), each first tested against its bounding box, so collisions cost less than before the kali; the stream's meshes are hidden beyond 90 m (in the regions). A save cannot place the farmer in the water by migration (positions are not touched): when a farm opens, a farmer standing in a stream is put on its nearer bank (`outOfKali`).

## TD-84 The touch controls are shown once after skipping (v1.9)
The tutorial's first steps teach the joystick and the camera; a phone player who skips at once never learns them. Skipping on a touch screen therefore opens the Guide on its Controls tab, once (remembered with the tips seen, a device setting), in place of the note about tips; it closes with one tap and is always in the Guide (?). With a keyboard the note stays, as before.

## TD-85 Watering is the strong speed-up, compost the small one (v1.9.1)
After v1.8 the owner was shown a comparison: crops of 50–60 seconds that, watered, take 30–40 seconds. The growing times already match (corn a minute; longer crops longer, which keeps the regions' crops worth growing), so the difference was care: at 15% a watered corn took 51 seconds, hardly felt. Watering now takes 35% off and compost stays at 15% (`WATER_SPEEDUP`, `COMPOST_SPEEDUP`): a watered corn is ready in 39 seconds, with compost in 30, and any crop with both in half its time. Watering is the everyday act (a can and the well), compost costs four crops, so the bigger reward sits with what is done most. Flattening every crop to about a minute was offered and not taken: prices, XP and the regions' long crops would all have had to be redone. The cut still applies to the whole growth and care is only ever gained, so progress never goes backwards (TD-74). Rain and a flooded paddy count as watering, so the rainy season and the sawah speed crops up as much; birds still come only to rice three-quarters grown.

## TD-86 The quest card carries the next step (v1.10)
QA found the screen too full and the way forward unclear. Since v1.8 the game knew the next step (`suggestion` in `guide/advice.ts`) but only said it in a tip that popped up after 35 seconds of doing nothing, beside a quest card that only said what the quest was. Now the quest card holds both, in two short lines: the quest with its progress, and the next step with Show it (worked out once a second, kept while it says the same so the card doesn't redraw). The idle suggestion no longer opens a card of its own: the quest card glows. Tips for a first meeting with a place or a thing stay as they were, since they explain something new. With tips turned off, the card shows only the quest.

## TD-87 Each tool explains itself once, and on a long press (v1.10)
QA did not know what Auto, Hoe, Axe and Sickle were for: the tutorial said it in one sentence, and skipping it left only "choose a tool yourself". The explanation now comes where the question arises: the first time a tool is chosen, a line above the toolbar (remembered in the settings' `hintsSeen` as `tool:<id>`, like the other first-meeting tips, so no save change). Holding a button shows it again (a press of half a second, which doesn't also choose the tool); on a computer the button's title does. The Guide's Controls tab lists all seven. The texts live in one place (`ui/toolHelp.ts`) and take the speed-ups from the farming constants, so they can't disagree.

## TD-88 Brighter nights, as a setting (v1.10)
At night the sky light was a little over a third of the day's and the moon a seventh of the sun; with the farmer's lantern and the torches that is atmospheric on a monitor in a dark room, but too dark on a phone outdoors. The night's sky light and moon are now about twice as strong, the sky light bluish rather than deep blue, and the exposure a touch higher; by day every value is as before. It is a setting ("Brighter nights", on by default; settings are separate from the save) for anyone who prefers the dark look.

## TD-89 Seeds opens the seed list (v1.10)
The seed list has been there since the first phase, but a second tap on Seeds opened it, and nothing said so; QA concluded there was no choice. Choosing Seeds now opens the list at once (a second tap closes it), the button carries a ▾, the list asks "Which seeds to plant?" and says where more kinds are sold, and a tap anywhere else closes it. A long press on Seeds explains the tool instead.

## TD-90 Fishing (v1.10, schema 12)
A new activity, chosen with the owner over daily orders (the order board gives those) and daily events (they change numbers, not what the player does). Shape:
- **Where.** Three landings, each a plank platform with a rod rest and a fish basket: by the embung's outlet, on the kali from the spring, on the southern kali. Each stands on ground where nothing can be built (`noBuildAt`, tested), so no saved building is ever in the way and no migration has to move anything; scenery is cleared around them and behind the farmer, where the camera looks from.
- **How.** A session (`fishing/FishingController.ts`) is pure, with the clock and the dice passed in: cast and wait 3 to 7 seconds, a bite to strike within 1.8 seconds, then the reel. The reel's needle moves in real time (`performance.now()`) on the screen and in the check alike, so what the player sees is what counts even when frames drop; the game's own clock could fall behind on a slow phone. While a line is out, the action button is the rod whatever is in front; moving away, opening a panel or sleeping reels in. The button glows (no change of size, so it doesn't move under the thumb, and test tools can press it).
- **What.** Eight fish by water, hour (day 6:00–18:00) and season, common ones about six times as often as rare ones; rare fish have a smaller zone and a faster needle. Fish are items of their own kind (`fish`): sold at the market at fixed prices, stored in the barn with the harvest, not composted.
- **How much.** Five fish per landing per farm day, so about 15 a day at most: a modest income beside farming (a single corn plot earns about as much per hour) and a reason to come back.
- **Saved.** `fishing: { caught, day, bySpot }`: the collection for the Journal and what each landing has given today. Schema 11 → 12 adds it empty; a real v1.9.1 save is tested.

## TD-91 Reeling in is a tug of war: hold, and let go while it thrashes (v1.11)
The owner tried v1.10's needle on his phone and asked for "a pulling back and forth" before a catch; offered three ways (hold and let go; tapping fast; the needle with an animation), he chose hold and let go. The tug (`fishing/tug.ts`) is pure and stepped with the frame's time (in steps of at most 0.1 s, so a stalled frame can't skip a thrash): the fish is `distance` out (it starts at 0.8, is landed at 0, gets away at 1) on a line at some `tension` (it snaps at 1). Calm spells (1–2 s) alternate with thrashes (0.7–1.2 s). A thrash is shown for 0.3 s before it pulls (the rod twitches, the bar turns red, the phone buzzes) and reaches full strength over 0.25 s at 75–100% of the fish's pull, so reaction is what counts and a slow phone's touch delay is allowed for. Held: the fish comes in (hardly, against a thrash) and the line strains with the thrash, or settles to an easy tightness when calm. Not held: the line eases and the fish drifts or, in a thrash, runs back out. The numbers were tuned by simulating players (and are tested that way): a player who lets go within 0.4 s of a thrash lands every fish, common ones in about 6 s and rare ones in about 8.5 s; one who holds throughout loses most common fish (44% landed) and all others; a 0.8 s hand lands every common fish and 85% of rare ones, a 1 s hand none of the rare. Watching the line alone, without the fish, is not enough: the thrash is the cue, so the words change the moment it starts (the bar is drawn every frame from the game, not from the 8-per-second HUD update). The prompt is "holdable" from the bite on, so the finger that strikes can stay down to reel; a press during the tug does nothing.

## TD-92 The catch is shown, then kept or let go (v1.11)
A landed fish is caught at once: the collection, XP, quests and the spot's five a day are counted when it reaches the landing (`recordCatch`), so letting it go never costs progress and can't be used to fish one spot forever. Whether it goes into the backpack (`keepFish`) is the card's choice. The farmer holds it up on the line, side-on to the camera and a little larger than life, and the camera comes closer; the card sits to the left so the fish stays in sight. While the card is up, play waits (controls off, the action button hidden). Its buttons wait 450 ms, so a reflex tap meant for the reel can't choose. Anything that ends fishing with a fish in hand keeps it if there is room (else lets it go), quietly. The fish on the card is not saved: no save change was wanted for a moment's choice, and the catch is already counted.

## TD-93 The camera frames fishing (v1.11)
Phone screenshots showed the fight hidden: the default camera looks down from behind, so the farmer covered the water and the fish was a speck. Casting now eases the camera round (`turnToward`) to 0.6 rad off the line, over the farmer's shoulder, and lower and closer (`frameShot`: pitch 0.42, 6.5 m); landing a fish brings it closer still (0.3, 4.6 m). When fishing ends the camera eases back to the player's own pitch and distance; tilting or zooming during fishing gives the camera back to the player and nothing eases afterwards. The tug bar sits top left on a phone (the quest card steps aside while fishing), clear of the water on the right.
