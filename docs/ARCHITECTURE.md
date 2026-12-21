# Architecture

## Principles

The game is one cohesive application with strictly separated layers. React draws menus and the HUD. Three.js draws the world. Gameplay rules are plain TypeScript functions with no knowledge of either. The render loop never goes through React state.

```
          DOM events                         React UI (src/ui, src/app)
              │                                ▲            │
              ▼                                │ snapshots  │ commands
       InputManager ──InputFrame──►  Game (src/game/Game.ts)  ◄┘
                                      │   │   │   │
            ┌─────────────────────────┘   │   │   └──────────────┐
            ▼                             ▼   ▼                  ▼
   Pure rules (farming, inventory,   World / Player /      SaveManager
   growth, tutorial, schema)          Camera / PlotRenderer   (IndexedDB)
                                      (Three.js scene)
```

## Modules and responsibilities

| Module | Responsibility |
| --- | --- |
| `game/Game.ts` | Owns the frame loop, the current `GameState`, mode (menu / playing / paused), interaction dispatch, HUD publishing and saving. The only place that mutates game state. Implements `GameCommands`, the API the UI may call. |
| `game/state.ts` | `GameState` (exactly what is saved), new-game factory, `GameSettings`. |
| `app/uiStore.ts` | A tiny external store. The game patches a `UiSnapshot` about 8 times a second and on events; only changed fields notify React (`useSyncExternalStore`). |
| `ui/*` | React components. They read snapshots and call commands; they never touch Three.js or game state. |
| `input/InputManager.ts` | Converts keyboard, mouse, touch and on-screen joystick input into a device-independent `InputFrame` consumed once per frame. Gameplay never reads DOM events. A `grab` callback can claim a press (the building preview), so that pointer's drag arrives as `drag` instead of turning the camera (v1.2). |
| `input/ghostClick.ts` | After a press that acted at once (the action button, a tap beside a dialog, a tap on the game view), swallows the click the browser sends when that finger lifts, so it can't press a button that has just opened under it (v1.6.1, TD-65). |
| `interaction/InteractionSystem.ts` | Focus by proximity and facing, raycast picking of taps, auto-walk goals with stuck detection. Targets have a level (ground or up in the farmhouse); only targets on the farmer's level can be focused, reached or tapped. |
| `farming/farming.ts`, `growth.ts`, `farmProps.ts` | Pure rules: plot state transitions, action planning and the hybrid tool system, growth from timestamps, harvest outcomes, seed crate and compost. Every function returns new values or an error; inputs are never mutated. |
| `farming/wateringCan.ts`, `world/well.ts` | v1.2 watering can: water level, pouring one per watering, filling at the well (refusing when full). The action context carries the level so the farming rules refuse watering with an empty can. The well's bucket on its rope, lowered and raised when the can is filled. |
| `inventory/inventory.ts` | Immutable containers with slot capacity and an optional total-item limit. `applyDeltas` validates a whole change set and applies all of it or none of it. |
| `inventory/ledger.ts` | Atomic transactions across several containers (backpack, barn, each building’s storage) plus the coin balance. Every inventory-moving economy action goes through it. |
| `economy/*` | Pure economy rules on `GameState`: market (sell, buy), barn (move, store all, upgrade), order board (generate, refresh, deliver, set aside), production (queue, advance, collect, build, upgrade). Each returns a whole new state or a message with no change. |
| `economy/prices.ts`, `config/market.ts` | v1.4 daily market prices: a pure function of the item and the market day (seasonal swing per kind of goods, drifting jitter, the item of the day), clamped and rounded around the usual price. `sellItem` takes the time it sells at. |
| `config/seasons.ts` | v1.4 seasons: ten game days of rain, ten dry, from 1 December 2026; the season's effect on rain odds; each crop's best season and the bonus for planting in it. |
| `world/sawah.ts`, `world/layout.ts` (`SAWAH`, `sawahGround`) | The rice paddies' setting (v1.4, reworked in v1.7): terraces with a stone-faced step, earthen dikes with notches, water drawn running through them and down a bamboo chute into the embung (rainy season, or while the pump runs), the pump (`PUMP`) and its hoses, the tali kaleng (`ROPE_POST`), saung, scarecrow, egrets, lotus, the flock of bondol and the ducks. `EMBUNG_LEVEL` (by season) and `POND_COLLIDER`. `Sawah.footprint()` lists where it stands, for the no-build check. Terrace heights are shared by the terrain, the paddy water and the ducks. |
| `world/walkIn.ts`, `world/buildings/*` | v1.5 walk-in buildings: the shared framework (local frame, floors and steps, room, colliders, fading roof and upper walls, camera occluders, furniture drawn only nearby) and the barn, mill, kitchen and hut, each with its contents (`stock.ts` decides what they show from the game state). |
| `rendering/calendar.ts` | v1.5: the farmhouse's wall calendar, a canvas texture showing the season and its day. |
| `world/workshops.ts`, `world/layout.ts` (`WORKSHOP_IDS`, `isWorkshop`) | v1.9 region workshops (tea house, spice drying shed, fruit kitchen): their sites in `FACILITY_SITES` (with a `region`), models drawn in each region's style, plaques and sparkle heights. `facilities.ts` pegs each out until built and swaps colliders (`dynamicColliders`); they are hidden while the farmer is far away. Production workers assigned to one walk out along the region's road (`world/npcs.ts`, remote stops). `nearFacility` still means the farm's six only (TD-79). |
| `world/clearings.ts` | v1.9 ground kept clear of scenery after it was scattered (the waterfall, the workshops, the region villagers' ways, the kali): a plant there is not drawn and gets no collider, but is still placed and draws its random numbers, so nothing else moves (TD-79). |
| `npc/regionDay.ts` | v1.9 the region villagers' days: three spots each (home, field, workshop), what they do at an hour, the straight ways between the spots (kept clear of scenery and of building). `NpcManager.updateRegional` walks them there, or places them while unseen and far. |
| `world/kali.ts`, `world/kaliView.ts` | v1.9 the kali: two streams as curves sampled every half metre, water levels worked out once from the natural ground (always falling downstream), the channel, banks and valley cut into `terrainHeight` (`carveKali`; `naturalHeight` is the ground without it), the crossings and the keep-out band. The view draws the water ribbons (`rendering/water.ts`), the banks over the lowered terrain mesh, reeds and stones, the spring, the stepping stones and the footbridge (four draw calls), the water's edges as colliders and the crossings' floors for `World.heightAt` (TD-83). |
| `config/fishing.ts`, `fishing/fishing.ts`, `fishing/FishingController.ts`, `world/fishingView.ts` | v1.10 fishing: the eight fish and three landings; what bites by water, hour and season; a catch recorded (collection, five a day per landing) and kept (backpack) apart (v1.11); the session (wait, bite, strike, the tug, landed) as a pure state machine; the landings' meshes, the line, float, splashes and the fish leaping and held up (TD-90, TD-92). |
| `fishing/tug.ts`, `world/fishModels.ts` | v1.11 the tug of war: distance and tension stepped with the frame's time, held or not, calm spells and thrashes (TD-91); a low-poly model of each fish, for the line and the catch. |
| `crafting/minigames.ts`, `ui/CraftGame.tsx` | v1.12 making by hand: the four tasks (pound, turn, grind, the fire) and sowing as pure functions of time and input, with a score and quality (great gives one extra); drawn in the building's panel, input timed by event time stamps (TD-99, TD-100). |
| `economy/buyers.ts`, `ui/MarketStall.tsx` | v1.12 the stall: a buyer's wish, the scale, asking for more and the buyer's limit, patience and tips, the tengkulak's price (TD-98); the stall's tabs (serve, tengkulak; v1.14: buying moved to the seed kiosk, `SeedShopPanel`). The buyer lives in `Game`, not in the save. |
| `economy/marketDay.ts`, `world/marketCrowd.ts` | v1.14 buyers as people (TD-109): the market's day as pure rules (open 06–18, 14 buyers a day, one setting off every 20–50 s while the farmer is at the market with something to sell, three in line at most, those behind the counter giving up after 90 s); the people drawn: buyers walking in from outside the west gapura to their place in the line and back out, the seed kiosk's and the fruit stall's sellers, a few shoppers browsing by day. The line itself (`stallLine`) lives in `Game`, not in the save. |
| `world/marketSquare.ts` | v1.14 the market square by the west gapura (TD-108): its paving, the fruit stall with its umbrella, the bamboo market arch with flags and its sign, the pennant strings; their colliders. The square is a fixed no-build area (`MARKET_SQUARE`) on levelled ground (`LEVEL_GROUND`). |
| `ui/rowBits.tsx` | v1.12: an item's picture and name, coins and prices, shared by the facility panels. |
| `ui/toolHelp.ts` | v1.10 the tools' names and what each is for, shared by the toolbar's notes and the Guide (TD-87). |
| `persistence/v11.ts` | v1.9 migration to schema 11: adds the workshops' states, moves an animal house standing where v1.9 needs the ground to the nearest free spot of its region, puts anything else away (TD-81). |
| `ui/itemDrawings.tsx`, `ui/ItemIcon.tsx` | v1.4: a 32×32 SVG picture for every item (seeds and saplings built from the crop drawings), used wherever items are listed. |
| `game/economyView.ts` | Pure builders that turn state into what facility panels, prompts and status cards show. |
| `progression/*` | XP and levels (level derived from total XP), level rewards paid exactly once (`levelRewardsClaimed`), and the `GameEvent` pipeline: every player action becomes an event that adds XP and advances quests in one step. |
| `quests/quests.ts` | Main chain, side quests and daily tasks. Event objectives count events after a quest becomes active; state objectives (level, building, region, workers, items held) read the state. Claims pay through the ledger and mark or remove the quest in the same step. |
| `regions/regions.ts`, `config/worldMap.ts`, `world/walkable.ts` | Region unlocking, the physical layout (plateaus, passes, gates) and the walkable zones the player is kept inside. |
| `exploration/exploration.ts` | One-time discoveries and timed forage patches. |
| `workers/workers.ts` | Hiring, assignment, training, and `runWorkers`, which processes every due work round in time order. |
| `world/npcs.ts` | Villagers and hired workers (v1.6): each follows a plan of steps (walk, wait, sit, lie, sweep, gear up, vanish, far region) made from their schedule; walks follow paths from the walking grid, re-planned when stuck or when the colliders change; chats between villagers, rain shelters, greeting the farmer, goats, and putting everyone where the hour has them after a load or a skip. |
| `npc/navGrid.ts`, `npc/lowland.ts` | v1.6 walking grid: 0.5 m cells over the lowland, solid from the colliders grown by a body's radius (player buildings included), crops soft (villagers keep off, workers may cross), paths cheaper, wall-side cells dearer; A* with string pulling, exact last steps into snug spots; the ground layer is worked out once and rebuilds only mark colliders. The roads home. |
| `npc/schedule.ts`, `npc/places.ts`, `npc/greetings.ts`, `npc/goats.ts`, `npc/bubble.ts` | v1.6 villagers' days as pure functions of the hour (and the workers' day), the spots they use (market, warung, mill, rounds, grazing, sweeping, shelters), what they say from the moment and the farm, Kang Asep's goats, the chat bubble. |
| `world/warung.ts` | v1.6 Warung Mbok Ijah: model, villagers' colliders (table, bench, drum, poles) and the farmer's single block, seats; inside her spot's no-build circle. |
| `structures/placement.ts` | Grid footprints with rotation and every placement rule (terrain, region, roads, fixed obstacles, other structures, runtime obstacles such as trees). Place, move and put away. |
| `structures/placementPointer.ts` | v1.2: where a screen ray meets the terrain height function (march and bisect), the cell that centres a footprint on a point, whether a press grabs the preview, and the farmer's reach. `Game` anchors the preview at a tapped or dragged point. |
| `livestock/animals.ts` | Animal houses: buying, feeding (ledger transaction), timestamped production, collection, upgrades. |
| `environment/environment.ts` | Weather per 8-minute slot from a hash of the slot number, with the season's odds since v1.4; `seasonAt` and `plantedInSeason`; `rainedOn` for crop watering; day phase, time-of-day labels, daylight and the ambience mix; `skyBodies` for the sun, moon and light direction (v1.2). |
| `audio/AmbienceEngine.ts` | WebAudio graph: looping filtered noise for rain and wind, scheduled synthesized birdsong and crickets, effect tones. Starts on the first user gesture. |
| `world/StructureRenderer.ts`, `world/structureModels.ts` | Placed structures, their animals, glow at night and the placement preview. Each torch or lantern has a light anchor at its flame; at night it gets a halo and a painted pool of light on the ground. |
| `world/torchLights.ts` | v1.2: a fixed pool of shadowless point lights (4, 2 or 1 by quality) handed to the flames nearest the farmer, with fades and a keep margin; never grows with the number of torches. |
| `world/village.ts`, `world/villageView.ts` | v1.13 the village: its oval of earth (`villageGround`, used by the terrain's colours and the grass), the roads (`VILLAGE_ROADS`, drawn as their own strips over the ground), the gapura, the street lamps and the boundary stones; what a saved building stands on is left out (with its collider and light); their lights join the torches' pool through `StructureRenderer.setFixedLights` (TD-103). |
| `rendering/RainEffect.ts` | Instanced rain streaks around the camera. |
| `pwa/registerServiceWorker.ts`, `pwa/sw-template.js`, `vite.config.ts` | The build writes `sw.js` with every built file and a content-hash version. Registration only in production over a secure context; update waits for the player; install prompt captured for the title screen. |
| `persistence/transfer.ts` | Save files: export the stored record unchanged; import runs checksum, migration and validation like a normal load. |
| `rendering/adaptiveResolution.ts` | Frame-rate driven render resolution for Auto quality; `freeze` for static transforms. |
| `balance/analysis.ts` | Economy and pacing model for balance tests and the balance report. |
| `config/nature.ts`, `nature/trees.ts`, `nature/weeds.ts` | v1.1 trees and weed patches as data with stable ids; pure rules for chopping, felling, wood kept at stumps, regrowth, clearing with all-or-nothing rewards, and the spots kept clear of building. |
| `world/NatureRenderer.ts` | Interactive trees (standing, stump, waiting logs) and weed patches; their colliders and interaction meshes. |
| `sleep/sleep.ts`, `game/simulation.ts` | Wake-time and bedtime rules; the single catch-up step shared by live play, Continue and sleeping. |
| `nature/chopHold.ts` | Pure hold-to-chop timing: swings while held, one hit per swing at the impact moment (never two in one frame), stop on release or when chopping becomes impossible, with whether a swing was interrupted. `Game` applies each hit through `chopTree`. |
| `world/farmhouse.ts` | The walk-in farmhouse in house-local coordinates with one transform: geometry (base and lower walls; upper walls and roof that fade while the farmer is up on the house; the bed as its own pickable mesh; folded and spread blankets; the hat on the chest), the floor and steps heights (fed into `World.heightAt`), colliders (platform rim open only at the steps, walls with a door, furniture), the level test, and the bed's centre, side spot and lying pose derived from the bed transform. |
| `game/worldView.ts` | Pure builders for the journal, gate, villager and worker hut panels. |
| `persistence/*` | IndexedDB wrapper, `SaveManager` (main + backup slots, checksums, queueing, migrations), `schema.ts` (validation and sanitization). |
| `tutorial/tutorial.ts` | Pure tutorial state machine driven by gameplay events; since v1.3 each step also names what its ring points at per device (a HUD control or a place in the farm) and whether it is an explanation (Next) or an action. |
| `ui/TutorialCoach.tsx` | The guided tutorial overlay (v1.3): pulsing ring, card with a pointer, edge arrow (v1.12: the card is `TutorialCard`, static in the column under the top bar; the ring and arrow stay an overlay). Positions every animation frame from `[data-tour]` elements or `Game.tutorialAnchor()` (a projected world point); picks the card's side to avoid the ring, other controls and the middle of the view. |
| `i18n/i18n.ts`, `i18n/id.ts`, `ui/useT.ts` | Languages (v1.3): `t()` / `translate()` with English text as the key and `{placeholders}`, `mark()` for constants translated where shown, the current language with listeners (canvas signs redraw), `useT()` for components. `id.ts` is the Bahasa Indonesia table. |
| `world/*` | Terrain height field and mesh, structures, instanced vegetation, ground colliders, farm layout constants. Everything that stands on the ground takes the lowest terrain under its footprint (`groundUnder`, `groundUnderRect`; v1.2). Region gates and buildings carry name signs (`regionProps.ts`, `facilities.ts`, `config/buildingInfo.ts`). |
| `player/*` | Procedural farmer rig, movement with collision, procedural animation. A chop swing can be lowered smoothly when interrupted. Lying in bed is a visual pose on top of the logical position (which stays beside the bed), with lie-down and get-up transitions and a hat-less head. |
| `camera/CameraRig.ts` | Follow / orbit / zoom camera with occlusion pull-in and menu orbit. Below level pitch the camera stays at shoulder height, comes closer and tilts its aim up to the sky (v1.2). A framing to ease into and back out of (fishing, v1.11), given up as soon as the player tilts or zooms (TD-93). v1.14: `screenShift` moves the picture sideways (an eased view offset), so what the camera looks at sits beside a side panel; at the stall `Game` eases the camera to a fixed view of the counter (TD-109). |
| `farming/PlotRenderer.ts`, `cropModels.ts` | Field visuals derived from plot state: soil, crop stage meshes, ready sparkles, focus ring, tutorial arrow. Paddies by season (v1.7: flooded, drying clods, puddles); rice sways through a vertex-shader material. |
| `farming/birds.ts` | Birds at the sawah (v1.7): pure rules for flocks (when they come, chasing them off, eating) stepped with the frame time; `peckPlot` adds to a paddy's `pecked`. |
| `farming/farming.ts` (`growthSeconds`, `plotProgress`, `plotStage`, `plotRemainingMs`, `isReady`) | v1.8: a crop's growing time with its care (watering, rain or the paddies' water take `WATER_SPEEDUP` = 35% off the whole growth since v1.9.1, compost `COMPOST_SPEEDUP` = 15%). Everything that asks how far a crop has grown goes through these (plot visuals, birds, the plot card, workers, offline catch-up, the tutorial's skip), so they always agree (TD-74). |
| `guide/places.ts`, `guide/advice.ts` | v1.8, finding the way: the farm's places as they are now (`guidePlaces`: name, what it is for, where, how high its label, its first-visit radius, open / locked / not built), which labels show from where (`visibleLabels`), which place is due its first word (`dueFirstVisit`); the first word on things (`thingHint`: tree, weeds, villager, wild food, bed); suggestions of what to do next (`suggestion`, first that applies, skipping those said recently); the Guide's list with what has been done (`guideActivities`). Pure; `Game` decides when (TD-75–TD-77). |
| `rendering/PlaceLabels.ts` | v1.8: the names over places, as plain HTML elements over the canvas, positioned every frame by writing each element's transform (only when it changed); nearest first, a label that would cover a nearer one moves above it or stays hidden (`layoutLabels`); a lit place off the screen sits on the screen's edge with an arrow (`clampToScreen`). Not in the 3D scene, so no draw calls (TD-75). |
| `ui/GuidePanel.tsx`, `HintChip` in `ui/Hud.tsx` | v1.8: the Guide panel (places with Show, what to do with ticks) and the tip (with Show it and Got it). |
| `rendering/*` | WebGL renderer, quality profiles, sky and lights, geometry helpers. Sun, its glow and the moon are unlit discs in a group that follows the camera, placed from `skyBodies(phase)` along with the light direction (v1.2). Canvas-texture signs (`signText.ts`) and a shared glow texture. |
| `assets/AssetCache.ts` | Every geometry and material is requested by a stable key and built once. Procedural placeholders today; GLB models later under the same keys. |
| `config/*` | Data: plant catalog, items and prices, production buildings and recipes, regions, economy and field tuning. |
| `core/*` | Monotonic game clock, math helpers, deterministic RNG. |

## Frame loop

Each `requestAnimationFrame`:

1. Compute `dt` (clamped to 0.1 s) and read the monotonic game clock.
2. Consume one `InputFrame`.
3. Villagers and workers (also behind the title screen): plans follow the hour and the lowland's weather; their targets follow them, are hidden while they're gone home and count for a little less while they walk (v1.6).
4. If playing: camera, movement or auto-walk, collisions, tap handling, focus, interaction (including one queued press), tutorial arrow; every 0.4 s the tips (v1.8: a first word on what the farmer is next to or near, else a suggestion after a while with nothing done).
5. Every 0.25 s re-derive plot visuals from timestamps; every 0.5 s advance production and refill the order board from timestamps; animate sparkles, the mill wheel, kitchen steam and vegetation.
6. Render; then the place labels are positioned for this frame's camera (v1.8; the places themselves are refreshed once a second).
7. Every 0.125 s publish the HUD snapshot; run the periodic autosave if anything moved.

## Time and offline progression

Nothing gameplay-relevant depends on running timers. A crop stores `plantedAt`; its progress is `(now − plantedAt) / duration`, clamped to [0, 1]. `GameClock` never goes backwards: it holds at the latest time seen (persisted as `lastSeenAt`), so a device clock set back pauses growth rather than reversing it. On Continue the same functions run with the current time, which is the offline progression.

Since v1.1 each farm’s clock may run ahead of the device clock by a saved, forward-only offset (`clockOffsetMs`), raised only by sleeping. `GameClock.useFarm` starts timing a farm from its offset and last-seen time; `GameClock.advance` raises the offset. Every catch-up (each frame tick, Continue, and sleeping) goes through one pure function, `advanceSimulation` in `game/simulation.ts`: worker rounds in time order, animal houses, production queues, order board, daily tasks. Crops, weather, rain watering and daylight need no step because they are computed from the clock. The function is idempotent and gives identical results in one jump or many small steps (tested).

Sleeping is a short sequence in `Game` (walk to the bed's side, turn, lie down, night, one time advance and save, dawn, get up), driven by the frame loop with input disabled. The time advance happens once, when night has fallen, through the same `advanceGameTime` path (clock offset plus `advanceSimulation`) and is saved before the dawn screen. The lying pose never reaches the save: the saved position is the spot beside the bed, so an interrupted or reloaded sleep always resumes with the farmer standing; leaving the game mid-sequence resets it.

## Economy and atomic transactions

All stored items live in containers: the backpack, the barn and one storage per production building. A `Ledger` view groups these with the coin balance. Every action that moves items or coins (selling, buying, moving between backpack and barn, queuing a recipe, collecting products, delivering an order, building, upgrading) builds a list of per-storage changes plus a coin change and calls `applyLedger`. That validates every part against copies and returns either a complete new ledger or an error with nothing changed. The result is written back into a new `GameState` in one assignment.

Persistence keeps this atomic on disk too: the whole `GameState`, including every container and the coin balance, is one IndexedDB record written in one read-write transaction (together with the backup copy). A transfer is therefore either fully saved or not saved at all; there is no window in which one container is updated on disk and the other is not.

### Production timeline

Each building runs its queue one job at a time. The head job stores `startedAt`; the others wait with `startedAt = null`. Advancing to time *t* repeatedly finishes the head job if `startedAt + duration ≤ t`, puts its output into the building’s storage, and starts the next job at the moment the output was stored. If storage is full the job records `blockedAt` and waits; nothing is discarded. Storage only shrinks through `collectProducts`, which advances first, so “room now” always implies “room when the job finished”, and a blocked job resumes exactly at collection time. Jobs are removed from the queue in the same step that stores their output, so advancing twice, or after a reload, never produces a job twice.

### Order board

Three slots. Empty slots hold a refill time; when it passes, an order is generated deterministically from the order counter, using only items the player can obtain now (growable crops, and products of owned buildings made from growable crops). Delivery takes items from the backpack, then the barn, and pays the reward in one ledger transaction.

## Saving

- `GameState` is validated before every write. An invalid state throws `SaveValidationError` and the existing save is untouched.
- Each write is one IndexedDB transaction that copies the current `main` record to `backup` (only if its checksum still verifies) and writes the new `main`.
- Records carry `schemaVersion`, `appVersion`, `savedAt` and an FNV-1a checksum of the payload.
- Loading verifies the checksum, migrates older schema versions step by step, then validates and rebuilds a clean state. A damaged `main` falls back to `backup`; if both are unreadable the menu explains that the save can’t be continued, without deleting anything.
- Item and plot changes save immediately; writes coalesce so at most one is in flight and one more follows. Movement is saved every 10 s, on pause, on leaving the page and when returning to the title.
- Settings live in their own store and are sanitized on read. Since v1.8 they include place names on/off, tips on/off and the tips already given (`hintsSeen`, at most 200 ids); none of it is in the save, so the save schema stays 10.

## Workers and time

`Game.tickEconomy` (every 0.5 s, and before any player action that touches items) advances time in a fixed order: worker rounds first, then production, then the order board, then daily tasks. Worker rounds are listed for every assigned worker from their `lastRoundAt` up to now, sorted by time, and each is applied to the state as it was at that moment (crops ready by then, production advanced to then). Because the player’s own actions always run after this catch-up, workers never act “in the past” relative to the player. A round is identified by its worker and time; `lastRoundAt` moves forward in the same state update that applies the round, so a round can’t run twice, and running in small steps or one big catch-up gives identical results (tested). A catch-up processes at most 720 rounds per worker; older rounds are skipped, never queued.

## Environment

Time of day and weather are pure functions of the wall clock. Weather for an 8-minute slot comes from a hash of the slot number compared with per-region odds, using the same hash for every region so rain sweeps across the map together. A crop counts as watered if it was watered by hand or by a worker, or if `rainedOn` finds rain in its region between planting and the moment it became ready; a paddy also if it was planted in a rainy season (the pipe keeps it flooded). Because nothing is random at run time, the answer is the same live, after reload and after any offline gap.

Since v1.4 the season (`seasonAt`) and the market's price of the day (`economy/prices.ts`) are also pure functions of the farm clock: the season scales the per-slot rain and cloud odds, and a day's price depends only on the item and the day number. Neither is saved; a worker's offline round sells at the price of its own day.

## Schema versions

| Version | Phase | Change |
| --- | --- | --- |
| 1 | 1 | Farm, backpack, plots, tutorial, stats |
| 2 | 2 | Coins, barn, production buildings and queues, order board, job counter, economy stats. Migration from v1 keeps everything and adds defaults. |
| 11 | v1.9 | The three region workshops' building states appended (not built). Placed structures that v1.9's new ground (a workshop site, the kali, a region villager's way) makes invalid are moved: an animal house to the nearest valid spot in its region (animals, level and goods kept), anything else put away into `storedStructures`. Tested on a real save written by v1.8 and on every older fixture. |
| 12 | v1.10 | `fishing: { caught: {}, day: -1, bySpot: {} }` added: nothing caught yet, every landing full. Tested on a real save written by v1.9.1 and on every older fixture. |
| 13 | v1.12 | The tutorial's progress mapped onto the nine-step core tutorial (`migrateV14Tutorial`): finished or skipped stays finished; in progress carries on at the first core step not yet done. Tested on a real save written by v1.11 in the middle of the tutorial and on every older fixture. |
| 14 | v1.13 | The main quest "Secrets of the lowland" removed (`RETIRED_EXPLORE_INDEX = 9`): a farm past it moves back one place (same quest, same progress), a farm on it goes on to the next with progress 0, a farm before it is unchanged. Tested before, on, past and after it. |
| 15 | v1.14 | The market square by the west gapura, the workers' hut's new place south of the field: a placed structure in their way is moved (an animal house, to the nearest valid spot in its region, with its animals, level and goods) or put away into `storedStructures` (anything else), as for schema 11 (`clearTheWay`). Nothing else changes. Tested with a coop with hens and benches on the square, on the hut's site and out of the way. |
| 10 | v1.7 | A planted plot may carry `pecked` (0–2): what birds ate. No data changes. |
| 9 | v1.4 | Six paddies appended to the plots (wild); the tutorial step moved past the two new rice steps (`V13_STEP_TO_V14`); 4 rice seedlings as a gift (backpack, else barn, else none). Tested on a real save written by v1.3 and on the older fixtures through every step. |
| 8 | v1.3 | The tutorial's step number mapped to the longer guided tutorial (`V12_STEP_TO_V13`). Tested on a real save written by v1.2. |
| 7 | v1.2 | The watering can's water level (`wateringCan.water`, 0–10). Migration from v6 gives a full can; tested on real saves written by v1.1 and v1.0. |
| 6 | v1.1 | Nature state (tree chops, felled trees, wood waiting at stumps, cleared weed patches) and the farm clock offset. Migration from v5 starts with every tree standing, nothing cleared and no offset; tested on a real save written by v1.0. |
| 5 | 5 | XP converted to the steeper curve, keeping level and progress. |
| 4 | 4 | Placed structures (with animal houses), stored structures, backpack level, per-job production duration. Migration from v3 gives queued jobs their base recipe time. |
| 3 | 3 | XP, level rewards claimed, unlocked regions, quests, workers, exploration, 22 new plots and tree slots. Migration from v2 appends the new plots as wild ground and converts recorded work into XP. |

## Extending

New crops are data in `config/crops.ts`. New production buildings and recipes are data in `config/production.ts` plus a model and site in `world/`. New interactables add a target in `Game.boot` and a pure rule function. Future systems (warehouse, production, quests, workers) follow the same pattern: pure rules with tests, state in `GameState` with a schema bump and migration, visuals in a renderer that reads state, UI through snapshots and commands.
