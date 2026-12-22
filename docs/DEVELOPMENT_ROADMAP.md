# Development Roadmap and Status

Last updated: 2026-12-22.

## Current: v1.14.1 — the picture squashed at the stall, fixed (branch `feature/v1.14.1`, on top of 1.14.0 on `main`)

Serving at the stall, 1.14.0 drew the picture square and stretched it over the screen, and left it so after the stall was closed (TD-111). Fixed, with tests that fail on 1.14.0; the stall's camera placed again; the stall's panel fitted to short screens (under 330 px high). Tested in emulation only (Chromium), as before.

## v1.14 — A market with people, a market square by the west gapura, a seed kiosk, the Journal's badges (done; merged to `main` in PR #13)

From the owner's QA after trying v1.13 (see CHANGELOG.md). The owner chose: buyers walk up to the stall and queue; the market by the west gapura; a seed kiosk of its own at the market; buyers at a pace that makes sense, not without end.

### Implemented
1. The Journal: a red badge with the count on each tab with a reward to claim; it opens on the first of them (TD-110).
2. Buyers as people: walking in from outside the west gapura, waiting in line (three at most), served at the counter, walking off; open 06:00–18:00, 14 a day, 20–50 s apart, only while the farmer is there with something to sell (TD-109).
3. Serving watched: the farmer behind the counter, the camera on the counter and the line, the stall's panel down the left (TD-109).
4. The market square by the west gapura: the stall, the seed kiosk, the warung, a fruit stall, an arch, paving, pennants, shoppers; the workers' hut south of the field; schema 15 (TD-108).
5. A seed kiosk apart from the stall (TD-110).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| A tab with a reward shows it, without opening it | Browser-tested; screenshots inspected (emulation) | `e2e/v114.spec.ts`, TESTING.md |
| Buyers are people who come to the stall and wait | Unit- and browser-tested; screenshots inspected (emulation) | `tests/unit/marketDay.test.ts`, `e2e/v114.spec.ts`, TESTING.md |
| Buyers don't keep coming: by day only, a few at a time, a limited number a day | Unit- and browser-tested | `tests/unit/marketDay.test.ts`, `e2e/v114.spec.ts` |
| Buildings spaced out; the market apart from the houses and livelier | Unit-tested (places, routes, colliders); screenshots inspected (emulation) | `tests/unit/marketDay.test.ts`, `tests/unit/villagerDay.test.ts`, `tests/unit/walkIn.test.ts`, TESTING.md |
| Seeds bought at a different shop from where the harvest is sold | Browser-tested | `e2e/economy.spec.ts`, `e2e/v114.spec.ts` |
| Old saves load; anything built on the new square moved or put away | Integration-tested | `tests/integration/v114Migration.test.ts` |

### Known limitations
- Not tested on physical phones, Safari or Firefox (emulation in Chromium only).
- Buyers walk fixed ways (checked against everything solid) and don't step round villagers; they wait if the farmer stands in their way.
- The buyers in line are not saved: after loading a farm the line starts empty and the first buyer comes a few seconds after the farmer reaches the market.

## v1.13 — A village you can read, sowing that counts, a quieter screen, less waiting (done; branch `feature/v1.13`, on top of v1.12)

From the owner's QA after trying v1.12 (see CHANGELOG.md). The owner chose: the seed swings slower; a missed seed is lost and the hole tried again; the exploring quest leaves the main quests.

### Implemented
1. Sowing: a slower swing; a seed beside its hole lost and the hole tried again; planted only with all three holes filled (TD-102).
2. The village: roads, earth inside and grass outside, boundary stones, a gapura on each road out, twelve street lamps lighting up at night; saved buildings keep their place (TD-103).
3. Brighter nights; the embung's water like the kali's (TD-104).
4. A quieter screen: level and save in the Menu; smaller messages and tips (TD-105).
5. "Secrets of the lowland" out of the main quests; schema 14 (TD-106).
6. Less of the same: buyers in a hurry, hagglers and bulk buyers; a perfect streak at the workshops; the wait said while crops grow, with something to do (TD-107).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| The seed swings slower; a missed seed doesn't plant and costs a seed | Unit- and browser-tested | `tests/unit/minigames.test.ts`, `e2e/v113.spec.ts` |
| Street lamps light the roads at night; nights brighter | Unit- and browser-tested; screenshots inspected (emulation) | `tests/unit/village.test.ts`, `e2e/v113.spec.ts`, TESTING.md |
| Smaller messages; no "1" or dot in the top bar | Browser-tested; screenshots inspected (emulation) | `e2e/v113.spec.ts`, TESTING.md |
| No main quest outside the village; old saves keep their place | Integration-tested | `tests/integration/v113Migration.test.ts` |
| Clear roads; earth in the village, grass outside, a visible edge | Unit-tested; screenshots inspected (emulation) | `tests/unit/village.test.ts`, TESTING.md |
| The embung's water like the kali's | Screenshots inspected (emulation) | TESTING.md |
| Fewer boring stretches (buyer kinds, streak, the wait) | Unit- and browser-tested | `tests/unit/boredom.test.ts`, `e2e/v113.spec.ts` |

### Known limitations
- Not tested on physical phones, Safari or Firefox (emulation in Chromium only).
- The roads are scenery: villagers keep their own ways, and nothing makes the farmer keep to a road.
- The village's edge follows the terrain's triangles (about 2.7 m), so it is stepped, not smooth.

## v1.12 — A cleaner screen, a short tutorial, and doing it yourself (done; branch `feature/v1.12-interaktif`, on top of v1.11)

From the owner's mentor, in two rounds (see CHANGELOG.md). The wish to play upright was built and turned back at the owner's call; the game stays sideways.

### Implemented
1. Only the backpack and the Menu (☰) on screen; the Guide, the Journal, Build and Settings in the Menu (TD-95). One layout for phones on their side and computers (TD-94).
2. The core tutorial: seven steps, no skip, its words in one card under the top bar, the tool rung before the place, seeds chosen before planting; schema 13 maps old progress (TD-96).
3. Messages one at a time (TD-97).
4. Serving buyers at the stall, asking for more, tips; the tengkulak buys in bulk at 70% (TD-98).
5. Making goods by hand: pound, turn, grind, keep the fire; one extra for a great job; the queue as before (TD-99).
6. Sowing a seed at a time, with a head start for seeds in their holes (TD-100).
7. The flow said plainly: Grow › Make › Sell › Expand in the Guide and the tutorial's last card (TD-101).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Only the backpack and the Menu on screen; Guide, Journal, Build, Settings reachable from the Menu | Browser-tested | `e2e/helpers.ts` (`fromMenu`), every spec that opens them |
| Tutorial: core loop only, no skip, words in one place, choose seeds before planting | Unit- and browser-tested | `tests/unit/tutorial.test.ts`, `e2e/tutorial.spec.ts` |
| Old saves carry on in the new tutorial (schema 13) | Integration-tested, on a real v1.11 save | `tests/integration/v112Migration.test.ts` and every older migration test |
| Selling is done by the player; bulk selling costs 30% | Unit- and browser-tested | `tests/unit/buyers.test.ts`, `e2e/economy.spec.ts`, `e2e/v112.spec.ts` |
| Making goods needs a task, different by kind; a great job pays | Unit- and browser-tested | `tests/unit/minigames.test.ts`, `tests/unit/buyers.test.ts`, `e2e/v112.spec.ts` |
| Planting needs the player (sowing) | Unit- and browser-tested | `tests/unit/minigames.test.ts`, `e2e/v112.spec.ts`, every spec that plants |
| Messages don't pile down the screen | Browser-tested | `e2e/v112.spec.ts` |
| It all fits on a phone on its side and a laptop | Screenshots inspected (emulation) | TESTING.md |

### Known limitations
- Not tested on physical phones, Safari or Firefox (emulation in Chromium only).
- Hired warehouse assistants still sell at the day's price (they are a purchase).
- A buyer, a sowing or a hand task in progress is not saved.

## v1.11 — Fishing you can feel: a tug of war, the catch shown, keep it or let it go (done; branch `feature/v1.11-tarik-ikan`, on top of v1.10; merged into `main` through PR #11)

Asked for by the owner after trying v1.10 on his phone (a real Android phone, in Chrome): a pulling back and forth before a catch, the fish shown, then a choice to keep it or let it go; and whether fish can be sold (they can, at the market stall). He chose "hold and let go" for the pulling.

### Implemented
1. The tug: hold to reel in, let go while the fish thrashes (shown 0.3 s before it pulls), or the line snaps; tuned by simulated players (TD-91).
2. The farmer leans back and braces, the rod bends, the float is dragged under, the water splashes, the fish leaps in a thrash; sounds for the reel, splashes and a snapped line.
3. The catch held up and shown on a card: keep in backpack or let it go; counted as caught either way (TD-92).
4. The camera frames the water over the farmer's shoulder while fishing, closer with a fish held up, and goes back after (TD-93).
5. Fixes: fish listed in the backpack (they weren't), Store all harvest with only fish or materials, the Seeds ▾ after the name.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Holding reels in; a thrash is shown at once; letting go eases the line; holding through snaps it | Unit- and browser-tested | `tests/unit/fishing.test.ts`, `e2e/v111.spec.ts` |
| Difficulty: forgiving for common fish, sharper for rare ones; holding throughout fails | Unit-tested by simulation | `tests/unit/fishing.test.ts` |
| The catch is shown; let go it counts but isn't in the bag; kept it is; a full bag can only let go | Unit- and browser-tested | `tests/unit/fishing.test.ts`, `e2e/v111.spec.ts` |
| Fish listed in the backpack, stored with the harvest, sold at the market | Browser-tested | `e2e/v111.spec.ts` |
| The fight and the catch can be seen on a phone screen | Screenshots inspected (phone emulation and laptop size) | TESTING.md |
| No save change | Unit-tested | schema stays 12; `tests/unit/fishing.test.ts` |

### Known limitations
- Not tested on physical phones, Safari or Firefox (emulation in Chromium only). The owner's own phone screenshot of v1.10 is the first sight of the game on a real phone.
- A fish waiting on the card is not saved: closing the game then loses that one fish (it was counted as caught).

## v1.10 — From the QA notes: a clearer start, each tool explained, brighter nights, seed choice in sight, fishing (done; branch `feature/v1.10-mancing`, on top of v1.9.1)

A QA round on an older build listed six problems: the screen too full, the way forward unclear, little variety, the tools unexplained, nights too dark, no choice of seeds. Approved: fix all six; fishing for the new activity.

### Implemented
1. The quest card carries the next step with Show it; idle suggestions glow in it instead of opening a tip; smaller cards on phones (TD-86).
2. Each tool explains itself on first use, on a long press and in the Guide (TD-87).
3. Brighter nights, with a setting (TD-88).
4. Seeds opens the seed list at once (TD-89).
5. Fishing: three landings, eight fish, a float, a reel, five fish a landing a day, the Journal's Fish tab, a daily quest and two villager jobs; save schema 12 (TD-90).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| The next step is always shown with the quest, with Show it | Browser-tested | `e2e/v110.spec.ts`, `e2e/v18.spec.ts` |
| Every tool is explained (first use, long press, Guide) | Browser-tested | `e2e/v110.spec.ts` |
| Nights brighter, with a setting kept | Browser-tested; screenshots inspected | `e2e/v110.spec.ts`, `tests/integration/saveManager.test.ts`; TESTING.md |
| The seed list opens from Seeds and says where to buy more | Browser-tested | `e2e/v110.spec.ts` |
| Fishing from cast to Journal; a missed fish; reeling in; walking away | Unit- and browser-tested | `tests/unit/fishing.test.ts`, `e2e/v110.spec.ts` |
| Landings on ground nothing can be built on; the farmer can stand on and leave each | Unit-tested | `tests/unit/fishing.test.ts` |
| Saves from v1.9.1 load (schema 12) | Integration- and browser-tested | `tests/integration/v110Migration.test.ts` (a real v1.9.1 save), `e2e/v110.spec.ts` |

### Known limitations
- Not tested on physical phones, Safari or Firefox (emulation in Chromium only).
- Fishing has no sound of its own yet (it reuses the swish and harvest sounds). (v1.11 gives it its own.)

## v1.9.1 — Watering makes crops grow much faster (done; branch `feature/v1.9.1-siram`, on top of v1.9)

Asked for by the owner after a comparison ("50–60 seconds, watered 30–40"). Approved: "watering stronger" rather than every crop at about a minute.

### Implemented
1. Watering takes 35% off a crop's growing time (was 15%), compost 15%, both half; rain and flooded paddies count as watering (TD-85). Texts give the new numbers; the balance report is regenerated.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| A watered corn grows in about 40 seconds, 30 with compost | Unit- and browser-tested | `tests/unit/careSpeedup.test.ts`; `e2e/v18.spec.ts` (the plot card says "Grows 50% faster with its care") |
| Nothing else changes: prices, XP, levelling pace, saves | Unit-tested | `tests/unit/balance.test.ts`, docs/BALANCE.md; save schema unchanged |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- As for v1.9: not tested on physical phones, Safari or Firefox.

## v1.9 — Phones first; a workshop and a villager's day in each region; the kali (done; branch `feature/v1.9-wilayah`, on top of v1.8; not deployed)

After the v1.8 review (a newcomer's view, "a river must start and end somewhere", the other regions checked for bugs) the owner asked for every finding to be fixed, and set the game as phones only (Android and iPhone): new work for phones, the computer left working as it is. Approved: a workshop and a villager in each region; the kali from the east hill into the embung; phones first.

### Implemented
1. Fixes from the review: the waterfall's water (it stood inside the rock) and the pine through its rock; a place's name over the farmer; the top bar cut off on small phones (TD-78).
2. The season pill says "day 6/10" and explains itself on a tap; the Guide states the goal and shows the controls; the touch controls once after skipping the tutorial (TD-84).
3. A workshop in each region with ten new goods (TD-80); the region villagers' days, their panel opening the workshop, nine side quests and three main quests (TD-82).
4. The kali: a spring stream into the embung, the spill out of it through the hills, stepping stones and a footbridge, dry in the dry season (TD-83).
5. Save schema 11 with an explicit migration that clears the way (TD-81); scenery cleared without moving the rest (TD-79).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| The review's bugs fixed | Unit-tested, visually checked | Screenshots of the waterfall, the field's name above the farmer, the top bar at five phone sizes; `tests/unit/guide.test.ts` (labels keep off the farmer) |
| A newcomer on a phone learns the goal and the controls | Browser-tested, visually checked | `e2e/v19.spec.ts` (season note, controls once after skipping, the Guide's goal and controls); screenshots in phone emulation |
| Each region has a workshop and a villager with a day and jobs | Unit- and browser-tested, visually checked | `tests/unit/workshops.test.ts`, `tests/unit/regionVillagers.test.ts`, `e2e/v19.spec.ts` (building the tea house, making jam); screenshots |
| The kali starts and ends somewhere, and runs downhill | Unit- and browser-tested, visually checked | `tests/unit/kali.test.ts` (levels, channel, colliders, crossings, villagers' paths), `e2e/v19.spec.ts` (crossing the bridge, stopped beside it); screenshots in both seasons |
| Old saves load (schema 11, explicit migration) | Unit-, integration- and browser-tested | `tests/unit/workshops.test.ts`, `tests/integration/v19Migration.test.ts` (a real v1.8 save), every older fixture, `e2e/v19.spec.ts` |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox (phone sizes in Chromium emulation only).
- A player's paths, fences or decorations standing where the new things are, are put away rather than moved (placed again for free); a fully built-up region could leave an occupied animal house with nowhere to go (TD-81).
- The region villagers do not take shelter from rain or chat with each other.
- The workshops have no interiors.

## v1.8 — Finding the way without the tutorial; faster crops (done; branch `feature/v1.8-panduan`, on top of v1.7; not deployed)

Asked for by the owner: players who skip the tutorial should still understand the game and its places (the house, the lumbung…), the morning card should show it is to be tapped, players should learn that trees can be chopped, and crops grow too slowly (his mentor's view). Approved: a tiered cut in growing times with care that speeds growth, XP following the time and prices unchanged.

### Implemented
1. Faster crops: short ones about half the time, long ones about a third; watering and compost each 15% faster; harvest XP follows the time; prices unchanged (TD-74).
2. Names over the farm's places, drawn as HTML over the view (TD-75).
3. Tips: a first word on each place and on trees, weeds, villagers, wild food and the bed; suggestions of what to do next after a while with nothing done; Show turns the camera and lights the place (TD-77).
4. The Guide (?): every place with Show, and what there is to do, ticked as done.
5. Skipping the tutorial asks whether to keep tips; Settings → Help (names, tips, show every tip again); all of it device settings, the save schema unchanged (TD-76).
6. The morning card says how to start the day, takes Enter, Space and E, and shows when it will go on by itself (8 s).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| A player who skipped the tutorial learns the places | Unit- and browser-tested, visually checked | `tests/unit/guide.test.ts`; `e2e/v18.spec.ts` (first visit, names, the Guide, Show); screenshots on the computer and in phone emulation |
| The morning card shows it is to be tapped | Browser-tested, visually checked | `e2e/sleep.spec.ts` (its words, Enter, a tap), `e2e/v18.spec.ts` (E, Enter, Space); screenshots (computer and phone emulation) |
| Players learn that trees can be chopped | Unit- and browser-tested, visually checked | The first tree's tip (`e2e/v18.spec.ts`); the Guide's "Chop trees"; a suggestion while crops grow |
| Crops grow faster as approved | Unit-tested | `tests/unit/careSpeedup.test.ts` (times against v1.7's, care, never backwards); `docs/BALANCE.md` regenerated |
| Save schema unchanged; old settings load | Unit- and integration-tested | `tests/unit/schema.test.ts`, `tests/integration/saveManager.test.ts` (schema still 10, settings from before v1.8) |
| Not slower | Measured | Against v1.7 at five places (TESTING.md): the same draw calls and triangles, script time within the noise; not on a real phone |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox.
- Place names show through buildings in front of them (no occlusion test).
- Tips seen are remembered per device (settings), not per farm.
- Growing crops in an existing farm follow the new, shorter times at once.

## v1.7 — The sawah reworked (done; branch `feature/v1.7-sawah`, on top of v1.6.1; not deployed)

Agreed with the owner as the second update after v1.5 (v1.6 was the villagers): check the paddies' water properly, a new look for the sawah, bird pests (birds may eat gabah: save schema 10, approved), a way past the wait in the tutorial's harvest step, and a check of the villagers for odd movements.

### Implemented
1. Water that makes sense: rain-fed in the rainy season, the pump on the embung's bank in the dry season; the can refuses paddies; ploughed paddies flooded only when there is water; the embung lower in the dry season; the farmer kept out of the embung (TD-67, TD-68).
2. Birds: flocks of bondol on ripening rice, chased off by walking up, the tali kaleng or a field worker; left alone they eat (`pecked`, schema 10) (TD-69).
3. A new look: stone-faced step, earthen dikes and notches with running water, drain chute, swaying rice, saung, scarecrow, egrets, lotus, all on unbuildable ground (TD-70, TD-71).
4. The tutorial's harvest step can skip the wait (TD-73).
5. Villagers and workers checked frame by frame over whole days; what looked wrong is fixed (TD-72).

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| The paddies' water is logical in both seasons | Unit- and browser-tested, visually checked | `tests/unit/sawahWater.test.ts`; `e2e/v17.spec.ts` (the can refused, the pump, the rainy season); screenshots in both seasons, with the pump running |
| Birds can eat gabah, and can be chased off | Unit-, integration- and browser-tested | `tests/unit/birds.test.ts`; `tests/integration/v17Migration.test.ts`; `e2e/v17.spec.ts` (tali kaleng, a flock that eats, saved) |
| Old saves load (schema 9 → 10) | Integration-tested with a real v1.6.1 save | `tests/fixtures/v1.6-save.json`, loaded unchanged and saved as schema 10 |
| New scenery never in the way of saved buildings | Unit-tested | `tests/unit/sawahScene.test.ts` (every point on unbuildable ground) |
| Tutorial: skip the wait for the harvest | Unit- and browser-tested, visually checked | `tests/unit/tutorialWait.test.ts`; `e2e/v17.spec.ts`; screenshots (computer and phone emulation) |
| Villagers without odd movements | Unit-tested | `tests/unit/villagerMotion.test.ts` (four whole days frame by frame) |
| Phones not slower | Measured | Against v1.6.1 (TESTING.md): +0 to +8 draw calls, the most only looking at the sawah; not on a real phone |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox.
- A ploughed paddy the pump flooded is dry again after a reload (its rice's watering is saved).
- The saung over the embung can't be entered.
- Villagers and workers still don't block the farmer (they make room for the farmer instead).
- A save made by v1.7 can't be opened by v1.6 or earlier.

## v1.6.1 — Fixes from the GitHub test run (done; branch `fix/v1.6.1-e2e`, on top of v1.6.0; not deployed)

Two end-to-end tests failed on GitHub's runner after v1.6; both came from faults in the game (CHANGELOG 1.6.1, TD-65, TD-66). On a phone, the tap that opened a panel could press a button in it (at the market, "Sell all"), and a tap beside a dialog could press the button behind it; workers walking across the farm still counted as inside the building they had left. The full run for the fix also found the farmer stopping up to 8 cm short of the spot beside the bed. All three are fixed and tested (TESTING.md).

## v1.6 — Villagers with a daily life (done; branch `feature/v1.6-npc-hidup`, on top of v1.5; not deployed)

Agreed with the owner after v1.5, as the first of two updates (v1.7 will rework the sawah): the villagers stood still or walked one loop all day. Now they keep a daily schedule, chat, shelter from the rain and go home at night, with lines that fit the moment; workers walk to their jobs. The risk named up front: villagers stuck on buildings the player put down.

### Implemented
1. A walking grid built from the colliders (player buildings included), with A*, string pulling and exact last steps; re-planning when stuck or when buildings change; wait in sight, skip ahead only unseen.
2. Schedules for the six lowland villagers (stall, warung, rounds, goats, sweeping, sacks, shopping, lunch, home), Warung Mbok Ijah, chats, rain shelters and banana leaves, goats, greetings from the moment and the farm, the activity in the villager panel.
3. Workers' day: out to the plots or into their building through the door, lunch break, baskets to the barn, back to the hut.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Villagers move about with a daily schedule | Unit- and browser-tested, visually checked | `tests/unit/villagerDay.test.ts` (a whole day simulated: where everyone is in the morning, at lunch, at night); `e2e/villagers.spec.ts` on desktop and Pixel 7 landscape emulation; screenshots |
| Nobody gets stuck, also with player buildings | Unit-tested | Full-day simulations with 45 random valid buildings (five layouts), the camera counting as seeing everything: every walk ends within 75 s (about 40 s in practice) and nobody skips ahead; a stall walled in on all sides: the villager waits in sight and moves on only unseen; nobody ever inside a wall, tree or stall; no shared seats |
| Old saves load unchanged | Unit- and browser-tested | No schema change (`e2e/villagers.spec.ts` checks schema 9 with no villager data); the warung inside Mbok Ijah's no-build circle, other fixed spots inside facility no-build squares (`tests/unit/villagePlaces.test.ts`); scenery and placement unchanged |
| Phones not slower | Measured | Against v1.5 at the same places and hour (Chromium, software rendering): −5 to +16 draw calls at Balanced (the +16, +11%, only by the market and warung where villagers gather at that hour), 0 to +8 at Low, triangles +0–2%; moving everyone 0.3–0.7 ms a frame; the grid built once at start (about 70 ms in Node), rebuilt in under 1 ms. Not on a real phone |
| Chats, rain, greetings, workers walking | Unit- and browser-tested, visually checked | `tests/unit/villagerDay.test.ts` (rainy day), `e2e/villagers.spec.ts` (shower, talking, workers); screenshots |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox.
- The villagers of the other regions (Pak Made, Pak Wayan, Ci Mei) have no schedule yet; they stay at their places.
- The villages themselves aren't on the map: villagers walk home along the roads and leave the world out of sight.
- Villagers walk through each other and the farmer (they keep a little apart while walking, but don't collide).
- While a villager is gone home, their side quests can't be accepted (quests can still be claimed from the journal).

## v1.5 — Walk-in buildings (done; branch `feature/v1.5-interiors`, not deployed)

Agreed with the owner after v1.4: the barn, the mill, the sambal kitchen and the worker hut can be entered, furnished as in an Indonesian village, with contents that follow the game; the farmhouse gets a pawon and a ruang tamu. The owner's conditions: no bugs, old saves safe, phones not slower, the camera fine in small rooms.

### Implemented
1. A shared walk-in framework (floors, steps, rooms, colliders, fading roof and upper walls, camera occluders, furniture drawn nearby only) and four buildings in it.
2. Contents that follow the state: the barn's sacks, corn and baskets; the mill's sacks, flywheel, shaking and sound; the kitchen's jars, bottles, steam and fire; workers resting in the hut and working inside buildings.
3. The farmhouse's pawon and ruang tamu, wall calendar (season and day), lamp and stove at the right times.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Old saves load unchanged | Unit-tested | No schema change; every building inside its site's no-build square (`tests/unit/walkIn.test.ts`), so no placed structure can be in the way; placement, scenery and villagers untouched; a farmer saved where the barn now stands loads on its floor (`e2e/interiors.spec.ts`) |
| Can walk in and out; panel opens inside and in front | Unit- and browser-tested | `tests/unit/walkIn.test.ts`; `e2e/interiors.spec.ts` on desktop and Pixel 7 landscape emulation |
| Camera keeps the farmer in view inside | Unit- and browser-tested, visually checked | Ray test from every walkable point × 12 directions × 3 heights × 2 zooms with full stock, all five buildings; in-game check in `e2e/interiors.spec.ts`; screenshots on desktop and in phone emulation |
| Phones not slower | Measured | +2–12 draw calls (+4–14%) and 2–8% more triangles near the buildings vs v1.4 at Balanced and Low quality, fewer at the worker hut; fewer inside a building than at the farm's starting spot (Chromium with software rendering; not on a real phone) |
| Contents follow the game | Unit- and browser-tested, visually checked | `tests/unit/interiorContents.test.ts`; resting workers in `e2e/interiors.spec.ts`; screenshots |
| Earlier features preserved | Browser-tested | Full end-to-end run (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox.
- Workers teleport to their spots when their job changes (as before), rather than walking there; they rest in the hut by day and night alike. (Done in v1.6: workers walk.)
- Furniture inside is decoration apart from what follows the state; only the bed (farmhouse) and the room as a whole (panel) can be used.

## v1.4 — Pictures, sawah, seasons, daily market prices (done; branch `feature/v1.4-sawah-musim`, not deployed)

Agreed with the owner after v1.3, with the rule that everything must make sense the way Indonesian farming and markets work, and that the usual prices stay as they are (only the daily movement follows market logic). Production (v1.0 on Vercel) is not touched; deployment is the owner's decision.

### Implemented
1. **A picture for every item** (harvests, goods, seeds, saplings, materials) wherever items are listed.
2. **Rice paddies (sawah)** by the embung, open from the start, in the tutorial: seedlings, flooded paddies fed by a bamboo pipe, gabah milled into beras at the mill (5 → 3), ducks adding gabah, two side quests; schema 9 with a migration (paddies appended, tutorial step mapped, 4 seedlings as a gift).
3. **Seasons:** ten game days of rain, ten dry; rain odds, each crop's best season with one more at harvest, irrigation in the rains, HUD chip, message, dry ground, seed tags.
4. **Daily market prices** around the unchanged usual prices: seasonal swing per kind of goods, drift, item of the day, 70–140%, yearly average at the usual price; tags and the usual price on the Sell tab; the barn assistant sells at the day's price.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Earlier features preserved | Browser-tested | All earlier end-to-end flows and unit/integration tests pass (TESTING.md) |
| v1.3 (and older) saves load in v1.4 | Integration-tested | `tests/integration/v14Migration.test.ts` loads a save captured from the real v1.3 build: every field unchanged except the paddies, the gift and the tutorial step; the v1.2, v1.1 and v1.0 saves load through every step |
| Old buildings and scenery stay valid | Measured | All 181,490 placements valid in v1.3 are still valid; scenery colliders identical at every density except the spots now under the paddies and the moved embung (TECHNICAL_DECISIONS TD-54) |
| Item pictures | Unit-tested and visually verified | `tests/unit/itemIcons.test.ts`; screenshots of every picture on a sheet, of the backpack, market, barn and mill (desktop), of the backpack and market in phone emulation, and of the market in dark mode |
| Rice and paddies, in the tutorial | Unit-, integration- and browser-tested, visually verified | `tests/unit/paddy.test.ts`, `tests/unit/tutorial.test.ts`, `tests/integration/v14Migration.test.ts`; `e2e/v14.spec.ts` and `e2e/tutorial.spec.ts`; screenshots of the terraces, the water, the pipe and the ducks (desktop by day, phone emulation at dusk) |
| Seasons | Unit- and browser-tested, visually verified | `tests/unit/seasons.test.ts`; `e2e/v14.spec.ts` (chip and change of season); screenshots of the chip on desktop and phone and of the ground in both seasons |
| Daily prices make sense | Unit- and browser-tested, visually verified | `tests/unit/marketPrices.test.ts`; `e2e/v14.spec.ts` (selling at today's price); screenshots of the Sell tab (desktop and phone emulation, light and dark) |
| Typecheck, lint, unit, integration, E2E, build | Verified | Type check and build pass; lint 0/0; 424 unit and integration tests (53 files); 64 end-to-end flows pass (desktop and Pixel 7 landscape emulation; one test fixed and rerun, TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox (Chromium emulation with software WebGL only).
- Seasons and prices are shared by every farm and follow the clock; a player cannot change them, and there is no calendar view of coming seasons or a price history yet.
- Coins are whole numbers, so cheap goods (corn and gabah at 6) move by at most a coin or two; their tags only show when the price really differs.
- Planting out of season has no penalty (no crop failure), so the seasonal price swings are kept modest on purpose (TD-56).
- Orders keep rewards based on the usual prices.

## v1.2 — Improvements (done; branch `feature/v1.2-improvements`)

Built on the user's approval to make the eight investigated problems (below) work, on a branch on top of v1.1 so v1.1 can ship on its own. Production (v1.0 on Vercel) is not touched; deployment is the owner's decision after QA.

### Implemented
1. **Region gates:** name signs; an info card on approach with crops, what to gather and the requirements checked against the player; compact on short phone screens; the gate panel lists what to gather too.
2. **Building names:** plaques on the farmhouse, barn, market stall, order board, corn mill, worker hut and sambal kitchen (and its site); the purpose in the info card.
3. **Ground alignment:** everything standing on the ground takes the lowest terrain under its footprint; ferns fixed at the model.
4. **Looking up:** the camera tilts up into the sky below level pitch, keeping the farmer in frame.
5. **Sun and moon** along the farm clock, with the light following them and a gentle change-over at dusk and dawn.
6. **Torch and lantern lighting:** a fixed pool of real lights for the nearest flames (by quality), halos and ground pools for all; also the farmer's own light no longer makes the hat glow.
7. **Placing by tap and drag** on the ground (phones and desktop), with the placement bar moved clear of the joystick on phones.
8. **A working well:** a watering can with a water level, filled at the well with an animation and sound; schema 7 with a migration that gives existing farms a full can.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| v1.0 and v1.1 features preserved | Browser-tested | All earlier end-to-end flows and unit/integration tests pass (TESTING.md) |
| v1.1 and v1.0 saves load in v1.2 | Integration-tested | `tests/integration/v12Migration.test.ts` loads saves captured from the real v1.1 and v1.0 builds: every field unchanged plus a full can |
| Gate info before interacting; signs readable | Browser-tested and visually verified | `e2e/progression.spec.ts`, `e2e/mobile.spec.ts` (card clear of the action button at three phone sizes); screenshots of the Highland gate's sign and card (desktop and phone) |
| Building names | Browser-tested and visually verified | `e2e/economy.spec.ts` (purpose in the card); screenshots of each plaque |
| Nothing floats | Unit-tested and visually verified | `tests/unit/groundAlignment.test.ts` (every scattered kind within 6 cm of the lowest ground under it); close-up screenshots of a fern and of bushes on a slope after the fix (the floating before it was measured numerically) |
| Camera looks up, farmer stays in frame | Unit- and browser-tested | `tests/unit/cameraRig.test.ts`; `e2e/camera.spec.ts` (mouse and raw touch swipe) |
| Sun and moon follow the clock | Unit-tested and visually verified | `tests/unit/skyBodies.test.ts`; screenshots at 06:20, 07:00, 09:00, 12:00, 17:00, 17:40, 19:30, 22:00 and 04:40 |
| Torches light their surroundings at night only; pool bounded | Unit- and browser-tested, visually verified | `tests/unit/torchLights.test.ts`; `e2e/building.spec.ts` (a placed torch lit at 22:00, dark at 12:00); night screenshots on High and Low quality |
| Tap and drag placement; camera still turns; rules unchanged | Unit- and browser-tested (emulation) | `tests/unit/placementPointer.test.ts`; `e2e/building.spec.ts` (click, drag, E); `e2e/mobile.spec.ts` (tap, joystick, drag, swipe, Place; bar layout at four phone sizes) |
| Well and watering can | Unit-, integration- and browser-tested, visually verified | `tests/unit/wateringCan.test.ts`; `e2e/well.spec.ts` (desktop and phone); screenshots of the bucket down in the well and back up |
| Typecheck, lint, unit, integration, E2E, build | Verified | Type check and build pass; lint 0/0; 383 unit and integration tests (46 files); 54 end-to-end runs (desktop and Pixel 7 landscape emulation), 0 failures (TESTING.md) |

### Known limitations
- Not tested on physical phones, Safari or Firefox (Chromium emulation with software WebGL only). Frame rate with torch lights on real phones is not measured; Balanced quality (the phone default) uses 2 real lights.
- The sun and moon are flat discs; there is no lens flare, eclipse or moon phase, and the moon is drawn at the same size whatever its height.
- One well, by the farmhouse. Watering the outer regions means filling up before going (one full can covers any outer region's plots).
- Region signs and building plaques are in English, like the rest of the interface (localization is still planned).
- Placement by tap only moves the preview; rotating is still the Turn button (or R).

## v1.1 — Nature Interaction & Daily Life (branch `feature/v1.1-nature-interaction`; complete, awaiting deployment by the owner)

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

## Investigations (Priority B) from v1.1 — all fixed in v1.2

The root causes below were found in v1.1; v1.2 implements the proposed corrections (see the v1.2 section above and CHANGELOG.md).

| Reported problem | Root cause found | Proposed correction | Status |
| --- | --- | --- | --- |
| Torches and lanterns glow but don’t light their surroundings | Placed torches and lanterns have only an emissive “glow” mesh whose brightness rises at night (`StructureRenderer`, `glowMat`); emissive materials colour the object itself and never light other surfaces, and there is no bloom. The only point light in the scene is the warm lamp that follows the farmer (`GameRenderer.lantern`). Not a parenting, clock or renderer fault. | A small fixed pool (2–4, by quality) of shadowless point lights assigned each moment to the torches and lanterns nearest the camera, intensity from the same night factor (off by day); a cheap additive light-pool disc under every torch for distant ones. A fixed pool avoids shader recompiles; lights follow moved structures and are released when put away. | Fixed in v1.2 |
| Camera can’t look up at the sky | `CameraRig` keeps the camera between 10° and 72° above the farmer (`MIN_PITCH = 0.18` rad, `MAX_PITCH = 1.25`); it always looks down at a point just above the farmer, so the sky can only appear at the top edge. | Allow pitch below the farmer (about −20°) with the existing ground clamp and obstruction pull-in, and raise the aim point as pitch goes below zero so the view tilts up into the sky. Same for mouse and swipe. | Fixed in v1.2 |
| Objects float above the ground | Every object takes the terrain height at one point (its centre), and models sit on their own origin. Measured over all scattered plants (numbers computed from the real placement code, not visually checked): **all 56 ferns float 0.35–0.44 m** because the fern model starts its fronds 0.35 m up with no stem (`fernGeometry`, a model-origin bug); on slopes, 6 of 25 rocks, 6 of 64 bushes and a few hill trees have a downhill edge more than 10 cm above the ground (up to 0.34 m). Palms, bananas, fruit trees, tea, salak and canopy trees are within 5 cm. Facilities sit at height 0, which is right on today’s flat farm but would not follow terrain elsewhere. | Fix the fern model (fronds from the ground, a small base). For rigid objects (rocks, bushes, stumps, placed buildings) sink to the lowest terrain point under their footprint and add a short skirt or plinth, or tilt small rocks to the slope. Place facilities at the terrain height of their site. No single global offset. | Fixed in v1.2 |
| Functional well | Watering has no quantity: the watering can waters any plot without limit (`farming.ts`). The well is decoration only. | A water level for the can (state, schema 7 migration), shown on the Water tool, used up per watering, refilled at the well with feedback when full; rain could top it up. A real balance change. | Fixed in v1.2 |
| Region gates only explain themselves after interacting | The gate panel already shows real data (description, level and coin requirements, crops) but only once opened; approaching shows just “Gate to the …”. | Show the same data in the info card as soon as the gate is focused, and a sign with the region’s name at each gate. All data exists in `config/regions.ts` and the crop catalog. | Fixed in v1.2 |
| Buildings have no visible names | Prompts and panel titles name the buildings, but only the market stall has a signboard. Buildings that exist: farmhouse, barn (the warehouse), market stall, order board, corn mill, sambal kitchen, worker hut. There is no separate warehouse or workshop. | Small low-poly signboards (name plus one line of purpose) in one consistent style, text from a localization table. | Fixed in v1.2 |
| Building placement on phones | The preview always sits a few metres in front of the farmer (`Game.updatePlacement`), so placing means walking the farmer; one-finger drags turn the camera. | In placement mode, tap or drag on the terrain to move the preview (raycast to the ground, snapped to the grid, existing validation unchanged); two fingers or the joystick for the camera and farmer; keep the Rotate, Place and Cancel bar. | Fixed in v1.2 |
| Day/night and sky | Everything follows the authoritative farm clock: light colour, intensity and direction, sky, stars, weather and ambience are recomputed from `dayPhase(now)` twice a second, so sleeping, reloading and returning stay consistent. There is no visible sun or moon; the one directional light becomes moonlight at night and never sets below the horizon. | Sun and moon discs on the sky dome along the same arc as the light, colours from the same phase; no second timer. | Fixed in v1.2 |

## v1.3 — Bahasa Indonesia, guided tutorial, placing by finger (done; branch `feature/v1.3-bahasa-tutorial`, on the owner's GitHub; not deployed)

Asked for after the first test of the v1.2 preview on a phone. Done: Bahasa Indonesia as the default with an English switch; a guided tutorial with a glowing ring around buttons and places and an explanation of each; on phones, a building being placed follows the finger while the joystick keeps walking the farmer. Verified with unit, integration and end-to-end tests and screenshots in desktop and phone emulation (Pixel 7 landscape); the first preview was tried on a real phone by the owner, which led to the compact language switch and to keeping the joystick.

## Backlog (planned, not started)

- Enterable building interiors (the farmhouse is walk-in since v1.1; mill, sambal kitchen, barn and others not).
- NPC daily life and routines on the shared farm clock.
- Furniture and interiors to buy and place inside buildings (placing them would use the same finger-drag placement as buildings).
- Frame-rate check of torch lighting on real mid-range phones.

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
