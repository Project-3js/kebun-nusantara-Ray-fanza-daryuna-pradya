# Testing

## How to run

```bash
npm run typecheck     # strict TypeScript (app, tests, config)
npm test              # unit + integration (Vitest)
npm run build         # production build
npm run test:e2e      # Playwright, against the production build
```

`npm run test:e2e` starts `vite preview` on port 4173 automatically. Install Chromium once with `npx playwright install chromium`, or set `PW_CHROMIUM_PATH` to an existing Chromium.

## Suites

### Unit (tests/unit)
| File | Covers |
| --- | --- |
| crops.test.ts | Catalog integrity, every brief plant present, no oil palm, valid regions and items |
| growth.test.ts | Progress maths, stage thresholds, negative and huge elapsed times, care bonuses, quality, formatting |
| inventory.test.ts | Stacking, capacity, insufficient items, invalid deltas, atomic multi-item changes, 2,000-step conservation fuzz test (no duplication, never negative) |
| farming.test.ts | Every plot transition, invalid actions change nothing, single watering, compost spending, full backpack keeps the crop, inputs never mutated, hybrid tool resolution |
| farmProps.test.ts | Seed crate softlock prevention and abuse limits, compost recipe |
| tutorial.test.ts | Eighteen steps in order starting with the welcome (the paddies and planting rice since v1.4); Next only on explanation steps; early events remembered; completion; skip at any step and replay; every step has keyboard and touch texts and a sensible target per device; the v1.2 step mapping keeps a farm at the same point through both migrations (v1.3, v1.4) |
| i18n.test.ts (v1.3) | Bahasa Indonesia is the default (also for settings saved before v1.3); every text passed to `t()`/`mark()`/`translate()` in the source and every name, description, quest, villager line, sign and tutorial text in the game data has a translation; placeholders match; no unused entries; none empty; switching, placeholders and English fallback |
| clock.test.ts | Monotonic clock, rollback, restore |
| colliders.test.ts | Circle, box, segment and world-boundary push-out |
| schema.test.ts | Schema 8 → 9 (v1.4): the six paddies appended, the tutorial step mapped, the rice seedlings to the backpack or else the barn or else nothing. Schema 7 → 8 (v1.3): only the tutorial step moves, finished and skipped tutorials stay so, odd values are left to validation. Save validation (52 corruption and tampering cases, including forged capacities, duplicate job ids and impossible orders), stripping unknown fields, migrations, checksums, settings sanitization, new-game state |
| ledger.test.ts | Item-limited production storage, upgrades keep contents, atomic transfers across storages, coins never negative, take-planning across backpack and barn, 1,500-step conservation fuzz test |
| economy.test.ts | Prices and recipe margins, selling (backpack then barn; before v1.4's daily prices, at the usual price), shop, buying with barn fallback, barn moves, store-all with partial fit, barn upgrade, order generation only from obtainable items (300 seeds), delivery, set aside, refill |
| progression.test.ts | XP curve, level from XP, level rewards paid once (also after migration), many XP sources, region crops never unlock before the region |
| quests.test.ts | Main quest progress and once-only claims, crop-specific objectives, state objectives, the whole chain is achievable, item rewards fall back to the barn, side quest accept/drop/claim once, active limit, daily tasks per date, reset without penalty, no reset by setting the date back |
| world.test.ts | Region unlock rules and costs, shop and orders follow regions, rare seeds never sold, plots for every crop type in every region, every plot and spot on walkable ground, tree slots, discoveries once, forage regrowth |
| workers.test.ts | Hiring limits and one-time cost, valid assignments, training, field rounds (water, harvest to barn, replant), idle and unassigned workers do nothing, exactly-once rounds (stepwise equals catch-up), pause when the barn is full, production worker uses barn only, warehouse keep amount, catch-up cap |
| placement.test.ts | Footprints and rotation, valid ground, overlaps with fixed farm features and other structures, touching edges, world edge, roads, locked regions, steep ground (searched along the hillside), runtime obstacles, place/move/put away, levels and coins |
| livestock.test.ts | Capacity, atomic feeding (backpack then barn), production once per feeding including offline, waiting when full, status, upgrades, houses with animals can’t be put away |
| environment.test.ts | Deterministic weather, rain share per region, next change, rain waters crops only before readiness, day phase and labels, ambience mix |
| upgrades.test.ts | Backpack upgrade keeps contents; faster production for jobs queued after an upgrade |
| questClaims.test.ts | Daily claims refused at 0/1 and 4/8, paid once when complete, refused twice, 25 rapid attempts pay once, no re-pay past the target; main and side quests validate completion |
| trees.test.ts | Harvestable vs protected trees, chop progress, felling and wood per species, wood kept at the stump when the backpack is full (partial pickup), regrowth only after collection, no extra wood from extra chops, trees under older buildings absent, wood to the barn, no building on tree spots, wooden structures paid atomically, save validation of tree states |
| weeds.test.ts | Clearing gives materials, non-patches refused, one reward per patch even on rapid repeats, all-or-nothing against backpack space, regrowth, standing patches block building and cleared ground frees it, scarecrow from fiber and wood, save validation of weed records |
| chopHold.test.ts | Hold-to-chop timing: a press released at once does nothing; holding swings repeatedly with one hit per swing at the impact moment; release before impact interrupts without a hit, after it keeps the hit; stops when chopping becomes impossible; a long frame never lands two hits; with the real tree rules a sengon falls exactly once with its wood once, progress is kept between holds and a teak resumes from it, holding on a felled tree does nothing |
| farmhouse.test.ts | Floor and steps heights (smooth ramp), house and room tests, walking in up the steps and through the door, solid sides and back from the ground, walls and the veranda edge hold, the bed inside the room, the side spot clear of every collider and reachable from the door, the lying pose on the mattress along the bed |
| sleep.test.ts | Exact 06:00 wake from any time, never zero or negative, configurable wake hour, confirmation text; crops, production, animals, workers, weather and daylight after a night; exactly once (second run no change; one jump equals many steps); no rewards by itself and claimed tasks stay claimed; rain during the night waters crops; bedtime 18:00–06:00 and at most 12 game hours per sleep |
| transfer.test.ts | Save files round trip; reject non-saves, edited and damaged files, invalid data; upgrade older versions; refuse newer ones |
| adaptive.test.ts | Resolution steps down when slow, up after sustained smooth frames, ignores pauses |
| balance.test.ts | Every crop, recipe and animal profitable; pacing within targets; regions affordable at their level; old-curve XP keeps its level (and writes docs/BALANCE.md on request) |
| production.test.ts | Queueing takes ingredients (backpack then barn), queue limits, sequential timestamp completion including offline, idempotency, pause when full and resume on collect, partial collect, building and upgrading keep queue and storage |
| regionPreview.test.ts (v1.2) | A gate's preview lists the region's crops (no rare seeds), the wood and fiber to gather, level and coin requirements with the player's own numbers, and whether each is met |
| groundAlignment.test.ts (v1.2) | Every scattered kind (ferns, rocks and bushes on slopes included) sits within 6 cm of the lowest ground under its footprint; footprint sampling is never above the centre; facilities stay put on the flat farm |
| cameraRig.test.ts (v1.2) | Looking down by default; dragging up tilts into the sky with the farmer still on screen and the camera above ground (also on slopes); limits both ways; smooth through the horizon; obstruction pull-in looking up or down; inverted look |
| skyBodies.test.ts (v1.2) | Sun rises in the east at 06:00, highest at noon, sets in the west at 18:00; the moon on the opposite arc; light from the sun by day and the moon by night; the light turns slowly at dusk and dawn; the same sky for the same time on any day |
| torchLights.test.ts (v1.2) | Nearest flames within reach get the real lights, at most the budget, with a keep margin; dark by day, dim at dusk; smooth hand-over while walking past a row (no level jumps more than one frame of fade, never all dark); a stored torch lets go at once, a moved one is followed; the pool never changes size and casts no shadows; each light sits in its torch's or lantern's flame at every turn; halos and ground pools only at night, following the ground, fainter where a real light shines; a stored torch takes its glow with it |
| placementPointer.test.ts (v1.2) | Ray to ground on flat ground, on a hillside, at the sky and past the far limit; a centre-screen tap lands where the game camera looks on the real terrain; snapping a footprint to the grid around a point; grabbing on and near the preview; drags stop at the reach |
| walkIn.test.ts (v1.5) | The local frame (any turn, boxes into segments); for each walk-in building: every collider and mesh inside its no-build square; clear of villagers' homes and walks, plots, the fence, trees, weeds, discoveries and scattered plants; the spot in front outside and free; walking from the front through the door to the panel and back; walls solid from outside; the whole room in reach of the panel; smooth steps and a level floor; workers' spots inside and walkable; the farmer's head in view of the camera from every point inside (12 directions × 3 heights × 2 zooms, stock at its fullest); the hut's four resting places inside and apart |
| navGrid.test.ts (v1.6) | The walking grid: straight when clear; round a wall with a body's clearance; through a gap, and no way when it is closed; villagers off the crops, workers across; a goal inside something ends at the nearest free spot; the lowland grid builds quickly and a rebuild is quicker still; the farm's main places and the roads home are all connected, off the crops and clear of every collider |
| villagePlaces.test.ts (v1.6) | Warung Mbok Ijah inside her spot's no-build circle, clear of trees, weeds, plots, discoveries and other buildings, room to cook and to sit and stand; the farmer meets the whole market stall while Bu Sari fits behind the counter; every spot villagers use free to stand on and reachable from the roads; the five shelters |
| villagerSchedule.test.ts (v1.6) | Every lowland villager has an activity at every minute and is home at night; the others have none; no warung seat or market place double-booked at any minute; everyone eats at the warung once around midday while Mbok Ijah cooks; what rain interrupts; a label for every activity; the workers' day. What villagers say: their activity first and their old sayings last; the farm (ripe padi, crops, a full lumbung, the mill, the kitchen, workers, each said by the right person); rain, season and hour; lines taking turns, the most fitting most often |
| villagerFocus.test.ts (v1.6) | A villager gone home can't be focused or reached; beside the market stall the stall keeps the prompt (a customer standing by, or a villager walking right in front); alone, the villager gets it. v1.6.1: a whole day (with a shower) with the farmer standing at the market, barn, order board, mill and worker hut: no villager holds the building's prompt for more than a moment |
| sawahWater.test.ts (v1.7) | Rainy season: ploughed paddies flooded, rice counts as watered; dry season (a window with no rain): not flooded, planted rice needs water, not once ripe, not a field plot; the pump floods every paddy that needs it (compost kept) and nothing else, then has nothing to do; the can refused on a paddy with the way to the pump, also picked by hand; compost offered meanwhile; the field still takes the can |
| birds.test.ts (v1.7) | Only ripening or ripe rice not eaten from twice; a flock left alone lands, feeds, eats after 30 s, flies off, then a quiet spell; chased by walking up, by the tali kaleng from anywhere, by a field worker after a few seconds; none at night, in rain, without ripening rice, near the farmer or when the roll misses; nightfall, a shower or the harvest sends them off having eaten nothing; one gabah less per time eaten, at most two, never below one |
| tutorialWait.test.ts (v1.7) | The quick field crop closest to ready, with the time it needs; never a paddy, tree, slow or ripe crop; ripens at once keeping its watering and compost |
| careSpeedup.test.ts (v1.8, v1.9.1) | Watering takes 35% off the growing time and compost 15% (v1.9.1; both: half); corn at 60, 39 and 30 seconds; a crop with both is ready at half its time and not before, watered only at 65%; watering late brings the harvest nearer at once; progress never goes backwards as care is added; rain counts as watering; the growth stage follows; nothing growing has no growth. The v1.8 times against v1.7's: every crop faster, short ones by about half, long ones to about a third, the order kept, nothing over 30 minutes, harvest XP following the time |
| guide.test.ts (v1.8) | The places a new player needs are all named, where they stand, each saying what it is for; the sambal kitchen "not built yet", gates and their regions' fields locked until opened; animal houses labelled, torches not; the nearest labels only (at most seven, fading out, nearest first), a locked region's field never; a lit place labelled however far, first; a place explains itself once, nearest first, fields sharing one; the first word on the field adds the Auto tool for keys or touch; trees, weeds, villagers, the bed and wild food say how for keys or touch; suggestions: start farming on a new farm, ready crops first and where, thirsty crops or first the empty can, a full backpack, bedtime, things to do while crops grow one after another and then nothing; the Guide's list ticked from what was done; labels moved above a nearer one or left out (v1.9: and above the farmer, never over him; never under the HUD's cards and buttons, a lit one stepping below them); a lit place off the screen on the nearest edge, mirrored when behind |
| sawahScene.test.ts (v1.7) | Every point the new scenery stands on is on unbuildable ground; the farmer can stand at the pump and the rope post within reach; the embung's collider keeps the farmer on ground above high water all round (v1.9: but at the kali's two mouths, where its own colliders keep him out) |
| workshops.test.ts (v1.9) | The three region workshops stand in their regions clear of plots, finds, villagers, trees and weeds; the scenery's reserved ground is unchanged and plants in them are cleared instead; their recipes use their own region's crops and are worth more; unbuilt, the site; built for its price, then used like the mill; the Guide shows them once their region is open; the order board only once their crops grow. Schema 10 → 11: the workshops appended in order (and for older saves too), nothing else changed; an animal house on a workshop's site or on the kali moved nearby with its animals, level and goods; a bench or a fence put away; farms with nothing in the way untouched |
| regionVillagers.test.ts (v1.9) | The region villagers' day (field, workshop, home by the hour); Pak Made, Pak Wayan and Ci Mei each at their own region's workshop, which their panel opens; their ways clear of every collider, of the plots, buildable ground and tall scenery; a whole day simulated with the farmer watching: each where their day has them at every check, never jumping; greetings about the work and the workshop; the panel's button ("See where the tea house can be built" / "Use the tea house") |
| kali.test.ts (v1.9) | The water always runs downhill, from the spring outside the basin into the embung above its rainy level, and out below it through the hills; a bed under the water and banks above it everywhere in the basin; clear of the saung, pump, well, chest and every building, the farm's ground unchanged; the farmer walks over the stepping stones and the footbridge (no step bigger than a stair) and never gets into the water elsewhere, walking straight at it or along it; villagers' paths across it only over the bridge; a farmer saved in a stream put on its nearer bank, free to walk; nothing built or grown on it, its banks or the ways onto the crossings |
| fishing.test.ts (v1.10) | The three landings on ground nothing can be built on, dry (clear of the embung and the kali's edge) with the float out on the water 1.2–3.5 m away, no tree, plot or tall plant on them or between farmer and float; the farmer stands on each and walks off it; fish are market items (kind `fish`). What bites by water, hour and season (the southern kali only in the rainy season; every fish catchable somewhere); common fish about six times as often as rare ones. The needle's sweep and the green zone; a whole session (wait, bite, strike, caught; missed; too late, the line out again; got away; reeled in). Landing a fish: in the backpack, the collection, the first-catch flag, five a landing a day and full again the next day, XP, the daily quest and the villager job; a full backpack lets it go. Schema 12: a new farm and the migration have an empty record; bad records (unknown fish or landing, negative or broken counts) are refused |
| villagerMotion.test.ts (v1.7) | Four whole days at 30 frames a second (the farmer far off, at the market, at the warung, at the barn with a shower): no jumps while seen, no spinning, no walk cycle standing still or gliding, no sliding while seated, no jitter, nobody inside another, nobody walking without getting anywhere for 8 s, no greeting longer than 8 s; at most 3 frames of a sideways step and 3 moments of squeezing past the farmer a day |
| ghostClick.test.ts (v1.6.1) | The click a finger's lift sends after a press that acted at once is swallowed (the market's "Sell all" is not pressed); a new press after the lift goes through, from a finger or a mouse; a held press (chopping) waits for the lift, then only a moment; a cancelled press swallows nothing; keyboard clicks are never swallowed; a tap on the game view is armed already lifted |
| villagerDay.test.ts (v1.6) | A whole day simulated (04:30–23:30, with workers): every walk ends within 75 s and nobody skips ahead; nobody inside a wall, tree or stall; no shared seats; the goats stay with Kang Asep and out of everything; in the morning Bu Sari at her stall, Mbok Ijah cooking, Bu Ratna sweeping, workers in the mill and barn, the idle one resting; three at the warung at lunch; at night villagers gone and workers lying in the hut. With the farmer standing by the warung at lunchtime, the three still sit down to eat; standing on Bu Ratna's sweeping line, she greets and carries on. A rainy morning: those outdoors shelter, then go back to their day. Five layouts of 45 random valid buildings: every walk ends, nobody skips ahead, nobody in a wall. A stall walled in: the villager waits in sight and moves on only unseen. v1.6.1: no worker counts as inside a building while out on the farm, and every hired worker is seen out of doors on the way to work |
| interiorContents.test.ts (v1.5) | What the rooms show: barn sacks, corn and baskets from its contents (with caps), the mill's waiting and finished sacks, the kitchen's jars and bottles; the mill's sound falloff; the kitchen's site blocking until built, then its walls; a region workshop's site, then its walls, hidden far away (v1.9); a building's sparkle hidden while inside; the farmhouse's bed side still clear and the farmer's head always in view inside it |
| itemIcons.test.ts (v1.4) | Every item has a picture; every crop has its harvest and its seed sack or sapling drawn |
| paddy.test.ts (v1.4) | Six paddies in two terraces after every other plot; seedlings, gabah, milling 5 → 3 beras worth more; rice only in paddies and nothing else in them; ploughing and the reasons shown; irrigation counts as watering; ducks add one gabah (only to rice); duck count; no building on the paddies and the new no-build ground inside the old embung's; scenery sees the ground as before |
| seasons.test.ts (v1.4) | Ten rainy days then ten dry from 1 December 2026; far more rain in the rains than in the dry season, and the old odds before; every crop with a season exists and rare kinds follow their parents; one more at harvest in season; paddies irrigated in the rains, watered by hand in the dry season |
| marketPrices.test.ts (v1.4) | Usual prices kept and paid before prices began to move; one price per day, the same on every reload; 70–140% bounds, fixed seeds, compost, wood and fiber; the yearly average at the usual price; cheap in season and dear out of it, per kind of goods (chili more than rice, none for all-year crops and eggs, processed goods less); tags only when the price really differs; drift from day to day; one item of the day from the common goods, each having its day; planting in season and selling at once pays at least as well as out of season for every seasonal crop with full care; nothing bought can be sold back for more; the stall sells at today's price |
| wateringCan.test.ts (v1.2) | New games start full; one per watering; an empty can pours nothing; filling to the brim and refusing when full; empty-can watering offered disabled with the way to the well and refused by the rules; the Auto tool composts first while empty; v6 saves migrate to a full can; damaged levels are rejected; the well bucket goes down, fills and comes back up |

### Integration (tests/integration, fake IndexedDB)
| File | Covers |
| --- | --- |
| saveManager.test.ts | Round trip, backup slot, recovery from damaged main save, corruption reporting, refusing invalid writes, concurrent saves, reopen (reload), schema migration on load, settings; v1.8: settings saved before keep everything and get place names and tips on, bad tip records cleaned, the save schema still 10 |
| farmingFlow.test.ts | Full loop with inventory checks, ten-cycle sustainability, offline growth across a save/load, clock rollback after load |
| structuresPersistence.test.ts | A real Phase 3 save migrated to v4 (queued jobs keep durations); structures and animals round trip; offline eggs exactly once across reloads |
| questClaimPersistence.test.ts | A claimed daily task stays claimed after save and reload and can’t be claimed again |
| v11Migration.test.ts | A real save written by the v1.0 build (tests/fixtures/v1.0-save.json) loads with every field unchanged plus empty nature state; tree progress, stumps and cleared weeds survive save and reload |
| sleepPersistence.test.ts | After sleeping and saving, a reload keeps the farm’s later time and processes nothing twice |
| v5Migration.test.ts | A Phase 4 save mid-level 7 keeps level 7 and its claimed rewards on the new curve |
| progressionPersistence.test.ts | A real Phase 2 save migrated to v3 with retroactive XP and once-only level rewards; exact round trip of quests, regions, workers and exploration; offline worker rounds happen once across saves and reloads |
| economyPersistence.test.ts | A real Phase 1 (v1) save migrated to v2 without loss; exact round trip of coins, barn, buildings, queues and orders; production while closed completes once and never again after reload |
| v19Migration.test.ts (v1.9) | A real save written by the v1.8 build (tests/fixtures/v1.8-save.json: every region open, a level-2 coop with three hens and four eggs on the tea house's site, a fence across the kali, a path elsewhere) loads with the three workshops added (not built), the coop moved a few metres within the highlands with its hens, eggs and level, the fence put away, the path and everything else unchanged; saved as schema 11 and loaded again the same |
| v110Migration.test.ts (v1.10) | A real save written by the v1.9.1 build (tests/fixtures/v1.9.1-save.json: the v1.8 fixture's farm, loaded by v1.9.1, played on and saved) loads with an empty fishing record and everything else unchanged; saved as schema 12 and loaded again the same |
| v13Migration.test.ts (v1.3) | A real save written by the v1.2 build (tests/fixtures/v1.2-save.json: step 5 of the old tutorial, corn planted) loads with every field unchanged except the tutorial step, which continues at the new tools explanation and then watering; saving writes schema 8 and a reload keeps it; the v1.1 and v1.0 saves start at the welcome |
| v17Migration.test.ts (v1.7) | A real save written by the v1.6.1 build (tests/fixtures/v1.6-save.json: corn and rice growing, paddies ploughed) loads exactly as saved and saves as schema 10; what birds ate is saved, loaded again and comes off that paddy's harvest |
| v14Migration.test.ts (v1.4) | A real save written by the v1.3 build (tests/fixtures/v1.3-save.json: about to harvest in the v1.3 tutorial, corn growing) loads with every field unchanged except the six new paddies, the rice seedlings and the tutorial step, which goes to the paddies, planting rice, then the harvest; saving writes schema 9 |
| v12Migration.test.ts (v1.2) | Real saves written by the v1.1 build (tests/fixtures/v1.1-save.json: a corn plot planted and watered) and the v1.0 build load through the save manager with every field unchanged plus a full watering can (v1.0 also gets its nature state); saving writes schema 7; the water level survives save and reload |

### End-to-end (e2e, Playwright, production build)
| Project | Test |
| --- | --- |
| desktop (1280×720) | Continue disabled without a save |
| desktop | Till → plant → water → time passes → harvest → save verified in IndexedDB → reload → Continue → harvest still there |
| desktop | WASD walking (also before pressing Start) and mouse-drag camera advance the tutorial; skip tutorial |
| desktop | New game asks before replacing a farm |
| mobile-landscape (Pixel 7) | Joystick and action button present, touch farming, no desktop key hints |
| mobile-landscape | Dragging the joystick walks and advances the tutorial |
| mobile-landscape | Portrait shows the rotate message (in Indonesian, the default) |
| desktop | Market: sell all corn, buy seeds; coins verified in IndexedDB |
| desktop | Mill (the corn mill until v1.4): queue two jobs, close the game, return three minutes later, see the summary, collect |
| desktop | Barn: store all harvest, take one back; barn contents verified in IndexedDB |
| desktop | Order board: deliver a ready order; reward verified in IndexedDB |
| mobile-landscape | Order board opens from the touch action button |
| desktop | Main quest claimed once from the tracker; saved |
| desktop | Highland gate opens at level 5 for 500 coins and stays open after reload |
| desktop | Hire and assign a field worker; they harvest into the barn while the game is closed |
| desktop | Accept and complete Mbok Ijah’s side quest once |
| desktop | Discover the old shrine once and receive rare seeds |
| mobile-landscape | Journal opens from the HUD with three daily tasks |
| desktop | Place a chicken coop; saved and charged once; prompt to open it |
| desktop | A placement on the field is refused with its reason; Place disabled; nothing charged or saved |
| desktop | Feed hens, close the game, return four minutes later, collect two eggs |
| mobile-landscape | Build menu and placement bar by tap; action button hidden while placing |
| desktop and mobile-landscape (dark mode) | Journal: unfinished tasks locked and visibly distinct, forced taps pay nothing, five instant taps on a finished task pay once, Claimed and coins persist after reload |
| mobile-landscape | Panels scroll with real one-finger drags (raw touch events): Backpack, Journal, Market Stall, Mill, Order Board; headers fixed and on screen; buttons at the bottom work; camera and farmer unchanged; a toast over an open panel doesn’t take its taps (v1.1) |
| desktop | Mouse wheel scrolls a long panel without zooming the camera; a fitting panel has no scrollbar |
| desktop | Keyboard focus stays put in a live-updating panel; gameplay keys work right after closing a panel (five rounds) |
| desktop | Offline: after one visit, offline reload opens the game, starts a farm, tills and saves |
| desktop | Update: a changed service worker is offered; Update now saves and switches; the farm is intact |
| desktop (v1.1) | Hold E to chop a sengon: a quick press only explains; release keeps the landed hits and nothing more happens; holding again resumes and fells it once (one Timber, 3 wood); the stump is still there after reload |
| desktop (v1.1) | Hold the prompt with the mouse to chop; walking away stops chopping with the button still down |
| desktop (v1.1) | A protected banyan can’t be cut and nothing changes |
| mobile-landscape (v1.1) | Press and hold the action button (raw touch events) to chop, lift to stop, hold again until it falls; progress ring shown; the camera stays still |
| desktop (v1.1) | Clear alang-alang with the sickle: fiber in the backpack; the patch stays cleared after reload |
| mobile-landscape (v1.1) | Pick the sickle and clear with the action button; the camera stays still |
| desktop (v1.1) | Walk up the farmhouse steps and through the door: floor height, roof open, house level; back down: ground and roof closed |
| desktop (v1.1) | West of the house, near the bed as the crow flies: no bed prompt from outside |
| desktop (v1.1) | Bed by day says when bedtime starts; Stay up cancels; Sleep: controls inert, farmer lies on the mattress (pose checked) through the night, wakes at 06:00 with the save holding the spot beside the bed; gets up beside the bed clear of it; control returns; “Too early for bed”; after reload still morning, farmer standing beside the bed |
| mobile-landscape (v1.1) | Tap the bed’s action, confirm Sleep, the farmer lies down, tap through the morning, the farmer gets up |
| mobile-landscape (v1.1) | All seven tools fit between the joystick and the action button at 640×360, 667×375, 844×390 and 932×430 (no overlap, each tool at least 36 px wide, names shown in full or not at all) |
| desktop (v1.2) | At the highland gate the info card shows the region, its crops, what to gather and the requirements with ✓/✗ against the player; the opened panel lists the same |
| mobile-landscape (v1.2) | A gate's info card stays clear of the action button at 640×360, 667×375 and 844×390; the full details open with one tap |
| desktop (v1.2) | Facing the market shows its name and purpose in the info card |
| desktop and mobile-landscape (v1.2) | Dragging the mouse up (or swiping up with raw touch events) tilts the view up to the sky; dragging down looks down again |
| desktop (v1.2) | A torch placed at night through the build menu takes a real light at its flame within a second; at noon the light is off |
| desktop (v1.2) | Clicking the ground puts the placement preview there; walking away leaves it; dragging it moves it without turning the camera; E places it at the dragged spot (saved) |
| mobile-landscape (v1.2) | Tap the ground (raw touch events) to put the preview there; the hint disappears; the joystick walks without taking it along; dragging the preview moves it, not the camera; a swipe elsewhere still turns the camera; Place saves it at the dragged spot. The placement bar stays clear of the joystick and of the middle of the view at four phone sizes |
| desktop (v1.2) | With an empty can: the Auto tool offers compost; the Water tool shows 0 and refuses with the way to the well; clicking into the well's mouth walks there; E fills it (the bucket goes down and comes up full), saved at 10; a full can is left alone; back at the plot, watering works and uses one (saved at 9) |
| mobile-landscape (v1.2) | The same with taps: the action button is disabled with the reason; tap the well, fill with the action button, tap the plot, water |
| mobile-landscape (v1.3) | Placing by finger: the joystick stays while placing and walks the farmer without moving the building; a one-finger drag elsewhere on the view (raw touch events) moves the building with the finger; two fingers turn the camera without moving it; Place saves it where it was dragged; the placement bar is clear of the joystick at four phone sizes |
| desktop (v1.3) | Languages: Bahasa Indonesia by default on the title screen; English by the switch, remembered after reload; back to Indonesian in Settings (“Bahasa / Language”); tools, prompt and plot card in Indonesian in play; switching in the middle of play changes them at once |
| mobile-landscape (v1.3) | The touch controls in Indonesian: action button and its label, the movement area |
| desktop (v1.3) | Guided tutorial: the welcome in the middle with no ring; Start; the ring on the farmer; no ring for the mouse camera step; a ring or edge arrow for the plot; the ring round the whole toolbar, Next; with the well behind the camera an edge arrow, “Show me” turns the camera until the ring is on the well; the rice paddies with a ring or edge arrow, Next to planting rice (step 11 of 18, v1.4); the ring on Pause, no Skip on the last step, Finish ends it with a message |
| mobile-landscape (v1.3) | Guided tutorial by touch: the ring round the joystick with the card clear of it; the swipe area for the camera; the ring on the action button for tilling and planting (tapped for real); the ring round the toolbar, Next; a panel hides the tutorial and closing it brings it back; Skip |
| desktop and mobile-landscape (v1.5) | For the barn, the mill, the sambal kitchen and the worker hut: the prompt in front of the door; walking in (W, or the joystick) until inside; the building open and its furniture drawn; nothing solid between the camera and the farmer's head; the panel opening from inside; walking out and the building closing again |
| desktop and mobile-landscape (v1.7) | The tutorial's harvest step: the card says how long the corn needs, "Skip the wait" ripens it, harvesting moves on to the backpack; with nothing growing, "Skip this step" moves on (saved). Dry season: on a paddy the prompt is "Needs water" (also with the can picked), nothing happens; at the pump "Start the water pump (1 paddy)", the embung low, the rice watered (saved), the pump running, then nothing to do. Rainy season: the pump says the rains keep the paddies flooded, the embung full. Birds: the tali kaleng prompt says birds are on the rice, pulling it sends them off; a flock left alone eats (message, `pecked` 1 saved). Desktop: walking at the embung stops at its edge. The villagers' reload test checks schema 10 |
| desktop and mobile-landscape (v1.8) | A place explains itself the first time (the barn), remembered in the settings and not in the save, not again after a reload; Show lights its name. Names over the order board and the well (v1.9: on a phone the well's is left out where the plot card covers it, and no name shown overlaps a card or button), then none once Settings → Help turns them off (saved). Skipping the tutorial asks; Back returns to it; "Skip, keep tips": the field says what it is and how (keys or touch), then a suggestion to start farming; replaying and "Skip everything": tips off (saved), names still on, no tip. The Guide (?): Show buttons for the farmhouse, barn, market, mill, well, sawah, pump, warung and field, the sambal kitchen not built yet; What to do with Grow crops and Sell and buy ticked, chopping how for keys or touch; Show Sawah closes it, lights the name with its distance and turns the camera. The first tree says how to chop it. Computer: the morning card's words and bar, and E, Enter and Space getting up; a cassava with both kinds of care shows "Grows 50% faster with its care" (30% before v1.9.1). The sleep tests check the morning card's words (both) and get up with Enter (computer); the tutorial tests skip through the new question |
| desktop and mobile-landscape (v1.9) | The season pill shows "day n/10"; a tap opens the note (the season and its day, what it means, the next season) and a second closes it. Skipping the tutorial on a touch screen opens the Guide's controls once (all six parts, pinching); "Got it, let’s play" closes them; replaying and skipping again shows the note instead; with a keyboard the note as before. The Guide's goal and "Areas open: 1 of 4"; its Controls tab shows the touch map or the keys. In the opened highlands at 20:00 (Pak Made at home), the tea house's site says "Look at the building site", its panel lists the recipes, Build pays 300 (saved), and strawberry jam goes into the queue. The farmer walks over the footbridge (on its deck above the water) and, three metres downstream, is stopped at the water's edge; saved in the middle of the stream, he opens the farm on its bank and walks off. A real v1.8 save put into the browser loads: five buildings, the coop moved with its hens, the fence put away. Since v1.9 every toast assertion looks for its own toast among any others (a season starting can add one), and the tests that set the buildings add the workshops' states |
| desktop and mobile-landscape (v1.10) | Fishing at the embung's landing: "Fish here", cast ("Reel in", "Wait for the float to bob"), a bite ("A bite! Strike now!"), strike, the reel bar with its green zone, stopped in the green: caught (the toast, the collection, saved), the line out again; the next stopped outside the green: "got away"; the Journal's Fish tab "Fish 1/8" with one found and seven silhouettes. Reeling in with the button; walking away ends fishing. The quest card's next step ("Start farming") with Show it; Seeds opens the list ("Which seeds to plant?", where to buy more), choosing closes it, a tap elsewhere closes it; the hoe explains itself the first time only; the Guide lists the seven tools. "Brighter nights" on by default, turned off and saved. A real v1.9.1 save loads with "Fish 0/8". In `v18.spec.ts` the idle suggestion is now looked for in the quest card (glowing), not in a tip |
| mobile-landscape (v1.6.1) | A finger's tap on the action button at the market (held for a moment, through the DevTools touch events): the stall opens with one of its buttons under the finger, and when the finger lifts nothing is sold (coins and stacks unchanged); a tap on the backdrop beside the dialog closes it and presses nothing behind it (the backpack stays shut, the tool under the finger unchanged). Fails on v1.6.0, passes on v1.6.1 |
| desktop and mobile-landscape (v1.6) | Villagers' day: Bu Sari at her stall and Mbok Ijah cooking in the morning, three on the warung's bench at lunch, everyone gone home at night (and the market's own prompt there); talking to Mbok Ijah shows what she is doing; a shower sends Pak Darto under cover while Bu Sari keeps her stall, and he goes back to his day after; workers leave the hut, walk out and go in through the doors of the mill and the barn, and lie back down in the hut in the evening; after a reload at lunchtime the three are on the bench at once; the save is still schema 9 with no villager data. The side quest from Mbok Ijah now picks a morning hour |
| desktop and mobile-landscape (v1.5) | The sambal kitchen can't be entered before it is built; a farmer saved inside the barn loads on its floor, inside, with its prompt; two hired workers with no job lie resting in the worker hut |
| desktop and mobile-landscape (v1.4) | The tutorial's rice step: standing in a paddy with seedlings, plough it and plant rice (E or the action button); the tutorial moves on to the harvest; the paddy is saved planted with rice; the plot card says the pipe irrigates it in the rainy season (and not in the dry season) |
| desktop and mobile-landscape (v1.4) | The season and its day beside the weather, matching the farm clock (the name hidden on phones); moving time to the next season changes it to day 1 of the other season with its message |
| desktop and mobile-landscape (v1.4) | The market's Sell tab names the item of the day, shows chili at today's price (with the usual price when it differs) and its Sell all total; selling pays exactly that, with the message and the coins |

Economy E2E tests start from a prepared save: a new game is started through the UI, then the save is edited in IndexedDB (with the checksum recomputed in the page) to put the farmer at a facility with known items, and continued.

Every E2E test that plays fails on any console error or uncaught exception.

## Note on screenshots

Under software rendering, Playwright’s `page.screenshot` sometimes waits indefinitely for a stable frame. End-to-end tests therefore assert on the DOM and on saved data, not on images. For manual visual review, frames are captured through the Chrome DevTools Protocol (`Page.captureScreenshot`). Running more than one software-rendered browser at a time slows everything dramatically; run end-to-end tests with one worker.

## Skipping time in tests

Tests move a farm’s time forward through the game’s own clock: `advanceGameTime` (in play, via the debug-only `advanceTime`, the same routine sleeping uses) and `advanceSavedClock` (raising the saved farm clock offset before Continue, for time passing while the game is closed). Shifting the browser’s clock with `page.clock.setSystemTime` made long runs flaky: late in a run, pages stopped producing frames after the jump. One test (workers) keeps a real device-clock jump so genuine wall-clock catch-up stays covered.

## Linting

This project pins oxlint 1.93.0. In some environments it picks a terse output format when not attached to a terminal and prints nothing when clean; use `npx oxlint --format default` to always get the “Found N warnings and N errors” summary.

## Touch scrolling in tests

`Input.synthesizeScrollGesture` with a touch source does not scroll anything in headless Chromium (checked on a plain page). Raw `Input.dispatchTouchEvent` touchStart / touchMove / touchEnd sequences are scrolled natively by the browser, like a finger, so `e2e/panels.spec.ts` uses those. It also waits for panels’ opening animations before measuring positions.

## Writing stable end-to-end tests

Under software rendering frames are slow, so a test must wait for the state it needs before acting: for play to resume after Continue (the toolbar is visible), and for a panel to close before pressing gameplay keys. On a phone viewport, dialogs scroll; bring an element into view before a forced click. Three tests were tightened this way in 0.5.1 after intermittent failures; the game itself was verified to accept keys immediately after resuming.

Wait for a panel’s opening animation to finish before tapping inside it. If a tap is held up (for example by something covering the target), Playwright retries after scrolling the target into view, which can leave a scrolling list a few pixels down; in v1.1 this failed the journal scrolling test once on GitHub’s runner (list 6 px down, exactly the Daily tab’s offset), and never locally.

## Latest results (2026-12-14, v1.10.0 on `feature/v1.10-mancing`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 660 passed, 0 failed (75 files). Updated for v1.10: settings (bright nights), the migration helpers (fishing record), the daily and villager quests, schema 12; new: fishing (10), the real v1.9.1 save (1) |
| Production build | Pass |
| End-to-end | Full run on the v1.10 build: 139 passed, 3 failed, 60 skipped in 1.1 hours. Two failures were the villagers test still expecting save schema 11 (both projects; now 12). The third found a real fault: the Guide's Controls tab had two headings called "Tools" (the touch map's and the new list's); the list's is now "What each tool does". Then the villagers, v1.8, v1.9 and v1.10 specs passed on both projects (50 passed, 2 skipped, 22.2 minutes), and the v1.8, v1.9 and v1.10 specs again with the browser's CPU slowed four times (40 passed, 2 skipped, 25.1 minutes). After the last change (names kept off the fishing reel, the landing in use not named) the v1.10 and v1.8 specs passed again on both projects (24 passed, 2 skipped) |
| Found while building, by screenshots and test runs, and fixed | The seed list opened under a tip; the pulsing fishing button moved under the finger (and so could not be tapped by test tools: a glow now, no change of size); a place's name under the reel; "Auto" cut short on narrower tool buttons (the buttons keep their size); a palm frond between the camera and the embung's landing (scenery cleared behind each landing); the fishing cue over the quest card on phones (the cards step aside while fishing); a quest card that grew taller than before (now two short lines) |
| Screenshots (Chromium, software rendering, inspected) | iPhone 13 and Pixel 7 emulation (landscape): the quest card with the next step, a tool's note, the seed list, the Guide's tools, a night before (v1.9.1) and after, fishing at the three landings (cast, bite, reel, catch, toast), the Journal's Fish tab, fishing at night by the kali. Laptop size (1366×657): the farm, the reel, a catch and the Guide with keys and tools |
| Physical devices | Not done (no phone, Safari or Firefox here); every phone result is from emulation in Chromium |

## Results for v1.9.1 (2026-12-10, `feature/v1.9.1-siram`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 648 passed, 0 failed (73 files). The first run found one test to update: the birds test's young paddy (half grown) now counted as ripening when its paddy is flooded, which speeds it 35%; it is now a third grown |
| Production build | Pass |
| End-to-end | Full run on the v1.9.1 build: 132 passed, 0 failed, 60 skipped (each project skips the other device's tests) in 1.2 hours |
| Screenshots (Chromium, software rendering, inspected) | Every map in iPhone 13 emulation (landscape) on a farm with all regions open, the workshops built and crops at every stage: the lowland field, tree plots, market, warung, mill, sawah, kali and the field at night; the highland field with the tea house and Pak Made, and the waterfall; the spice garden with Pak Wayan; the fruit orchard with the fruit kitchen and Ci Mei. Laptop sizes (1366×657, 1920×969): the farm, the season note, the Guide with the keys, walking with W, the highlands and the kali; no page errors |
| Physical devices | Not done (no phone, Safari or Firefox here); every phone result is from emulation in Chromium |

## Results for v1.9.0 (2026-12-09, `feature/v1.9-wilayah`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 647 passed, 0 failed (73 files) |
| Production build | Pass |
| End-to-end | Full run on the v1.9 build: 131 passed, 1 failed, 60 skipped (each project skips the other device's tests) in 1.1 hours. The failure was the v1.8 test of the place names on the phone project: the well's name, which it expected, sat where the plot card covers it, and v1.9 now leaves such names out (on purpose, see below). The test now expects that on a phone and checks that no name shown overlaps a card or button; checking it found the tutorial's card missing from the cards names keep clear of, and the boxes read too seldom on a slow machine (both fixed). Then the v1.8 and v1.9 specs passed on both projects (30 passed, 2 skipped, 13.2 minutes), and again with the browser's CPU slowed four times (30 passed, 2 skipped, 20.4 minutes). An earlier full run (before the last fixes) had 128 passed and 2 failed: the villagers test still expected save schema 10 (fixed: it reads the current schema) |
| New tests seen failing without their fix | The farmer saved in a stream: built without the fix, the end-to-end test fails (he opens the farm 1.2 m inside the water); with it, it passes |
| Screenshots (Chromium, software rendering, through the DevTools protocol), inspected | Phone emulation at iPhone 13 (844×390 landscape) and Pixel 7 (863×360 landscape) sizes, plus Galaxy S9+, Moto G4 and iPhone SE for the top bar: the season note; the Guide's goal and its Controls tab after skipping; the highland waterfall with water; the tea house's site and its panel, the built tea house, spice shed and fruit kitchen from front and back; Pak Made at his field and at the tea house; the kali from above, at the spring, the stepping stones, the footbridge (rainy and dry), the mouth into the embung (rainy and dry), the gorge and at night; the final views again after the last fixes (iPhone 13 and Pixel 7). Found and fixed during v1.9 (by these screenshots and by the tests): the "Field" label half under the quest card on an iPhone 13-sized screen; a farmer saved where the kali now runs standing in its water; the bridge's ends a step above the ground; the water ribbon facing down; the spring stream without colliders; the embung's shore lowered beside its outlet; Ci Mei's way across an orchard plot. A first view of the kali was taken from behind palm fronds (a poor viewpoint, as in v1.8) and was retaken from clear ground |
| Performance (Chromium, software rendering, Low quality; v1.8 and v1.9 builds at the same places at 10:00) | Lowland: draw calls the same at the farm centre, barn and market (55, 95, 94→93), +4 at the sawah (43→47), the embung (35→39) and the far field (26→30), from the kali's water, banks, reeds and stones; triangles +0 to +9%; script time per second the same or lower (39.2→36.5, 35.4→33.9, 39.3→36.5, 44.9→38.5, 46.5→36.3, 49.9→47.1 ms/s), style and layout under 0.3 ms/s. Collision checks: 158.7 → 96.8 ms per 10 000 (the kali's colliders are straight lines every 2 m, each first tested against its box). Regions at 12:30 (villagers at home): highland 23→29 and orchard 26→29 draw calls (the workshop's site and sign, the waterfall's water and foam); at 10:00 more when a villager walks into view (highland 35, orchard 35). The kali is hidden in the regions |
| Physical devices | Not done (no phone, Safari or Firefox here); every phone result is from emulation in Chromium |

## Results for v1.8.0 (2026-12-08, `feature/v1.8-panduan`)

**Follow-up after the owner's CI run (2026-12-08).** The owner's CI results (a run of the v1.7 code: no Guide button, v1.7's tutorial test) had two failures, both also possible on v1.8. (1) The bird test on the phone project: the forced flock left at once. The runner's device clock was in a shower; the title screen had that weather, and after Continue the farm (on its own clock, a dry morning) kept it until the next half-second update, so the birds left "because of the rain". A real fault, fixed: play starts with the farm's own weather and light. A new test picks a farm time with the other weather than the device's and checks what play started with; built without the fix it fails, with it it passes. (2) The worker test on the computer project: the worker was still walking, near the mill, when its minute was up (play time behind the clock on the runner); it now waits up to 150 s. After the fix: unit + integration 621 passed; the full end-to-end run 116 passed, 0 failed, 60 skipped (51.8 minutes); the bird, weather and worker tests also passed on both projects with the browser's CPU slowed four times.

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 621 passed, 0 failed (69 files) |
| Production build | Pass |
| End-to-end | Full run on the v1.8 build: 114 passed, 0 failed, 60 skipped (each project skips the other device's tests) in 54.4 minutes. Before it, runs of the new and changed specs found three failures, all fixed: the skip question's group was named "Skip the tutorial?", which `getByLabel('Tutorial')` also matched (a second "tutorial card"; the group is no longer named); and a real fault: after skipping at the first step and replaying the tutorial, the card asked straight away whether to skip again (the question is now forgotten once answered). After the full run, two waits in `e2e/v18.spec.ts` were made independent of the machine's speed (a suggestion is forced with a debug hook rather than waited for in play time, which runs behind the clock below 10 frames a second); with the browser's CPU slowed four times (as a slow runner), the v1.8 spec then passed on both projects but for one test, which depended on the time of day: a new farm starts at the device's time, and at night the suggestion to go to bed (rightly) comes before "start farming". The test now moves the farm clock to 10:00 first; it then passed on both projects with the CPU slowed, and the whole v1.8 spec passed again (12 passed, 2 skipped). No game code changed after the full run |
| Screenshots (Chromium, software rendering, through the DevTools protocol), inspected | Computer (1280×720) and Pixel 7 landscape emulation: names over the order board, well, seed crate, compost bin and field; a place's first word under the quest card (computer) and in its place (phone); a suggestion; the Guide's places and to-do list; Show Sawah and Show Worker Hut with the lit name on the screen's edge and an arrow; the first tree's word with the hold-to-chop prompt; a locked gate's word; the morning card with its cue and bar; the skip question in the tutorial card; Settings → Help. Found and fixed on the way: the tip first sat in the middle above the toolbar on phones (over the farmer), then in the middle under the top bar (over the view ahead and the gate's sign); it now sits under the quest card (in its place on phones). A lit place off the screen was not shown at all; it now waits on the edge. Names cut by the screen's side or under the top bar or toolbar are left out |
| Performance (Chromium, software rendering; v1.7 and v1.8 builds side by side at the same five places at 10:00, Balanced) | Draw calls and triangles identical (farm centre 147, market and warung 167, barn 162, sawah 140, far field 55; the names are HTML, not in the scene). Script time per second within the noise (24.3→24.9, 24.3→23.2, 27.3→24.4, 29.8→28.5, 30.6→30.1 ms/s), style and layout under 0.3 ms/s in both |
| Balance | `docs/BALANCE.md` regenerated: per-crop figures with the new times; the levelling pace for an engaged player is unchanged (one person's time per plot is the limit) |
| Physical devices | Not done (no phone or Safari/Firefox here); phone results are from Pixel 7 landscape emulation in Chromium |

## Results for v1.7.0 (2026-12-07, `feature/v1.7-sawah`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 594 passed, 0 failed (67 files) |
| Production build | Pass |
| End-to-end | Full run on the final v1.7 build: 102 passed, 0 failed, 58 skipped (each project skips the other device's tests) in 48.9 minutes. A full run on the build before the last fixes had 98 passed and 4 failed (both projects): the v1.4 rice test still looked for v1.4's "Irrigated" on the plot card (now "Rain-fed"), and the workers' test caught a fault in v1.7's making room for the farmer: with the farmer standing on the worker hut's step, workers who had squeezed past and then planned again started from the hut's inside door and stayed stuck behind the farmer. Fixed (passing the step counts as being out; a new plan from outside the door starts outside), with a day of the farmer standing on that step added to the frame-by-frame test; both tests then passed on both projects, and the full run above is on that build |
| Sawah screenshots (Chromium, software rendering, through the DevTools protocol) | Desktop, both seasons: the rainy season with flooded paddies, egrets, puddles in the fallow paddy and the full embung; the dry season with drying clods, dry planted paddies, the low embung (the saung's stilts in mud, the lotus lower); the pump running, the hose pouring into the upper paddy, water through the notches, down the stone step (close-up) and the chute; the tali kaleng and its post; a flock of bondol on the rice from the game camera, with the prompt. Pixel 7 landscape emulation: the pump's action button and its reason after running, the sawah from the game camera, the tutorial's skip card. Not inspected visually: workers leaving the hut (checked by position traces and tests) |
| Performance (Chromium, software rendering; v1.6.1 and v1.7 back to back at the same places at 11:00, median of 20 frames) | Draw calls, Balanced: farm centre 161→167, market and warung 147→149, barn 157→159, the sawah from the embung 115→123, from the rope post 109→117, far field 57→59; Low: 68→72, 66→66, 75→75, 55→61, 40→46, 28→29. Triangles: Balanced +1–6%, Low +0–8% (the most looking at the sawah) |
| Physical devices | Not done (no phone or Safari/Firefox here); phone results are from Pixel 7 landscape emulation in Chromium |
| GitHub's runner (first run of v1.7) | 100 passed, 2 failed, 58 skipped. From the runner's results (error details and traces): the birds test waited on the clock for 30 seconds of play, which the runner (few frames a second, a frame counting for 0.1 s at most) took longer than 45 seconds to give, and its first check could pass before the key press was handled; the phone's market tap test checked what was under the finger 7 ms after the stall appeared, mid-way through its 0.2 s rise. Both tests fixed (the game unchanged but for a debug hook); the two spec files then passed on both projects here (23 passed, 0 failed, 11 skipped), also with the browser's CPU slowed four times; unit tests 594 passed. The runner's own Chromium (159) can't be downloaded here; the local runs use an older build |

## Results for v1.6.1 (2026-12-07, `fix/v1.6.1-e2e`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 567 passed, 0 failed (61 files) |
| Production build | Pass |
| End-to-end | Full run on the final v1.6.1 build: 89 passed, 0 failed, 57 skipped (each project skips the other device's tests) in 34.4 minutes. The two tests that failed on GitHub's runner pass on both projects. The new phone test fails on a v1.6.0 build (twice out of two: the tap sold the 6 rice, coins 100 → 136) and passes on v1.6.1. A full run on the build before the bedside fix failed the sleep test once on the computer (the farmer got up 5 cm from the spot, the test allowed 5 cm); after the fix the sleep tests passed three times in a row, now checked to the centimetre |
| Physical devices | Not done (no phone or Safari/Firefox here); phone results are from Pixel 7 landscape emulation in Chromium |

## Results for v1.6.0 (2026-12-07, `feature/v1.6-npc-hidup`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint`) | 0 warnings, 0 errors |
| Unit + integration | 554 passed, 0 failed (60 files) |
| Production build | Pass |
| End-to-end | Full run on the final v1.6 build: 88 passed, 0 failed, 56 skipped (each project skips the other device's tests) in 38.0 minutes. A full run on the build before the last fixes had 84 passed and 4 failed, none of them a fault in the game: the market test assumed corn always sells for its usual 6 coins (a v1.4 test; that day's price was 7, which is within the daily range), so it now reads the day's price; and three villager tests met a natural shower at the hour they set, so villagers sheltered on the warung's bench beside the farmer, so those tests now set dry weather (the shower test sets rain itself). The same build also fixed a fault found by a new unit test: a villager the farmer stood beside could stop at an instant step (picking up or putting down something) until the farmer moved away |
| Villagers simulated (unit) | A whole day 04:30–23:30 with four workers: every walk under 75 s, nobody inside a wall, tree or stall, no shared seats, the goats always within 6.5 m of Kang Asep and out of everything. Five layouts of 45 random valid player buildings, the camera counting as seeing everything: every walk ended (about 40 s at most), nobody needed to skip ahead unseen. A stall walled in on all sides: the villager waits in sight; unseen, moves on |
| Performance (Chromium, software rendering; v1.5 and v1.6 back to back at the same places at 11:00, median of 20 frames) | Draw calls, Balanced: farm centre 153→155, market and warung 142→158, barn 155→159, mill 139→134, meadow with goats 83→86, far field 53→53; Low: 66→72, 76→82, 68→76, 51→53, 26→26, 36→36. Triangles +0–2%. Time moving villagers and workers: 0.3–0.7 ms per frame (development build). Walking grid: built once in about 70 ms (Node), rebuilt in under 1 ms, a walk across the farm planned in about 2.5 ms |
| Visual checks (screenshots through the DevTools protocol) | Desktop: Bu Sari at her stall and Bu Ratna sweeping, Mbok Ijah cooking, three at lunch on the warung's bench (caping off), Pak Budi with a sack, Kang Asep and his goats grazing, a shower with villagers under the awning and on the bench and two walking under banana leaves, the hut at night with workers inside and the farm empty of villagers. Pixel 7 landscape emulation with the Indonesian interface: the market in the morning and the warung at lunch from the game's camera |
| Physical devices | Not done (no phone or Safari/Firefox here) |

## Results for v1.5.0 (2026-12-04, `feature/v1.5-interiors`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint --format default`) | 0 warnings, 0 errors |
| Unit + integration | 472 passed, 0 failed (55 files) |
| Production build | Pass |
| End-to-end | Full run on the v1.5 code: 77 passed, 1 failed, 56 skipped (each project skipping the other device's tests) in 36.6 minutes. The failure was in a test written for v1.4, not in the game: the farming loop expected 3 corn, but corn planted in the dry season gives one more since v1.4, and the run happened in the dry season (the v1.4 run had been in the rainy season). The test now reads the season from the farm clock and passed on its own rerun, so 78 of 78 flows pass. After the version bump to 1.5.0 the interiors, desktop and phone suites were run again on the final build: 27 passed, 0 failed |
| Camera inside buildings | Unit test: the farmer's head in view from every walkable point inside the barn, mill, kitchen, hut and farmhouse, 12 directions × 3 camera heights × 2 zooms, stock at its fullest: no blocked view. End-to-end: the same check in the running game in each building, desktop and phone emulation |
| Performance (Chromium, software rendering; v1.4 and v1.5 measured back to back at the same places, median of 20 frames) | Draw calls, Balanced: starting spot 158→168, in front of the barn 140→152, the mill 125→133, the hut 114→109, far field 100→104; Low: 76→81, 59→66, 42→48, 46→36, 33→35. Triangles +2–8%. Inside a building (Balanced): 110–136 draw calls |
| Visual checks (screenshots through the DevTools protocol) | Each building outside and inside on desktop by day, with stock, running machines, steam and resting workers; the farmhouse by day and in the evening (lamp and stove lit) and its calendar; all five in Pixel 7 landscape emulation with the Indonesian interface |
| Physical devices | Not done (no phone or Safari/Firefox here) |

## Results for v1.4.0 (2026-12-04, `feature/v1.4-sawah-musim`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint --format default`) | 0 warnings, 0 errors |
| Unit + integration | 424 passed, 0 failed (53 files) |
| Production build (`npm run build`, with service worker) | Pass |
| End-to-end | Full run: 63 passed, 1 failed, 56 skipped (each project skipping the other device's tests) in 31.9 minutes. The failure was in the test, not the game: the panel-focus test clicked the mill's first Make button, which since v1.4 is beras and is disabled without gabah; it now picks its buttons by name and passed on its own rerun. So 64 of 64 flows pass |
| Visual checks (screenshots through the DevTools protocol, desktop and Pixel 7 landscape emulation) | Every item picture on one sheet; the backpack, market, barn and mill with pictures (desktop; backpack and market also on the phone; the market also in dark mode); the paddies at every stage with water, the pipe, the spring box and the ducks (desktop by day, phone at dusk); the season chip in both seasons on desktop and phone (with toasts hidden, since a toast covers it); the ground at noon in the rainy and the dry season; the market's Sell tab with today's prices, tags and the usual price (desktop and phone, light and dark) and the Buy tab's season tags |
| Physical devices | Not done (no phone or Safari/Firefox here) |

## Results for v1.2.0 (2026-12-02, `feature/v1.2-improvements`)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (`oxlint --format default`) | 0 warnings, 0 errors |
| Unit + integration | 383 passed, 0 failed (46 files) |
| Production build (`npm run build`, with service worker) | Pass |
| End-to-end | 54 passed, 0 failed in 18.1 minutes: 53 distinct flows, the journal flow on both desktop and phone (the 52 skips are each project skipping the other device’s tests) |
| Visual checks (screenshots through the DevTools protocol, desktop and phone emulation) | The Highland gate's sign and info card on desktop and phone (the other gates use the same code with their own names); each building plaque, the sambal kitchen site and built; a fern and bushes on a slope after the fix, seen up close (the floating before the fix was measured, not photographed: ferns 0.35–0.44 m up); looking up at the sky (desktop and phone); the sun at 06:20, 07:00, 09:00, 12:00, 17:00 and 17:40, the moon at 19:30, 22:00 and 04:40; torches and lanterns at dusk and night on High (4 real lights) and Low (1 real light), and from above; placing by tap on a phone at 640×360 and 844×390 (bar clear of the joystick and the farmer); the well with the bucket down in the water and back up, the farmer holding out the can; the Water tool at 3 and 10 |
| Physical devices | Not done (no phone or Safari/Firefox here). Frame rate with torch lights not measured on a real phone |

v1.1.0 second round (same day, for reference): unit + integration 330 passed (38 files); end-to-end 45 passed.

Environment: Node 22.23, headless Chrome for Testing 158 with SwiftShader software WebGL.

### Phase 5 results (2026-12-01, for reference)
Type check pass; lint 0/0; unit + integration 268 passed (31 files); build pass; end-to-end 34 passed.

## Not yet covered
- Physical devices, hardware GPUs, Safari and Firefox (see the roadmap).
- Automated pinch-to-zoom.
- Visual regression snapshots (screenshots are reviewed manually for now).
