# Changelog

All notable changes are recorded here. Dates are in UTC.

## [1.14.1] — 2026-12-22 — Fix: the picture squashed at the market stall, and after it (branch `feature/v1.14.1`, on top of 1.14.0 on `main`)

From the owner's phone after 1.14.0 went live: at the stall "everything looks squashed" (a photo from a phone on its side, its screen about 860 × 290 with the browser's bars).

### Fixed
- **The picture was squashed while serving at the stall, and stayed so after closing it** until the phone was turned or the window resized: people, hats and buildings drawn too wide. To keep the buyers in view beside the stall's panel, 1.14.0 moves the picture sideways with three.js's view offset; that call takes the camera's width-over-height from the size of the "full view" it is given, and it was given a square one, so the picture was drawn square and stretched over the wide screen (about 2.4 times on a Pixel 7, 3 times on the owner's screen); clearing the offset did not put the shape back. Now the full view has the screen's shape, and the shape is restored when the picture moves back (TD-111). The screenshots checked for 1.14.0 showed it, and I did not see it.

### Changed
- **The stall's camera** is nearer and lower (1.14.0's was chosen while the picture was squashed): the buyer at the counter in the lower middle of the view, the line and the road behind them, the gapura at the top.
- **On a short screen** (under 330 px high: a phone on its side with the browser's bars showing) the stall's panel fits a buyer and the sale without scrolling: the buyer on one row, the two buttons side by side, smaller crates.

### Tests
- Unit (`cameraRig.test.ts`): with the picture moved by a quarter of the screen, the drawn shape stays the screen's (16:9, 2.2, 3.0 and a tall 0.6), the picture moves by exactly that share, and after moving back there is no offset and the shape is still the screen's; a new screen shape while moved is taken at once. These fail on 1.14.0 (5 of them) and pass now.
- End-to-end (`e2e/v114.spec.ts`): the drawn shape matches the canvas's while serving and after closing the stall (`__kebunDebug.camera()` now gives `drawnAspect` and `canvasAspect`).

## [1.14.0] — 2026-12-21 — A market with people: buyers who walk up and wait in line, a market square by the west gapura, a seed kiosk; the Journal marks its rewards (branch `feature/v1.14`, on top of v1.13)

From the owner's QA after trying v1.13: the Journal should mark a tab that has a reward to claim, so nobody has to open each one; selling is boring, it should feel like real people coming to buy; the buildings are crammed together, they should be spaced out, with a livelier market area clearly apart from the houses; and buying seeds and selling the harvest should be different shops. The owner chose: buyers walk up to the stall and queue; the market by the west gapura; a seed kiosk of its own at the market. And buyers should not keep coming without end: they come at a pace that makes sense.

### Added: the Journal says where the rewards are
- A tab with a reward to claim (Main, Side, Daily) shows a **red badge with how many**, and its name turns red. The Journal opens on the first such tab. Claimed, the count goes down and the badge goes. Screen readers hear "Daily (2 rewards ready)".

### Changed: buyers are people
- Buyers are villagers from elsewhere who **walk in** along the west road, through the gapura, to Bu Sari's stall, and **wait in line** in front of the counter: the first at the counter, up to two more behind. The one at the counter is served (the scale, the offer, asking for more, as before); served or sent away, they walk off back the way they came and the next steps up.
- **At a pace that makes sense**: the market is open from 06:00 to 18:00 on the farm's clock; buyers come only while the farmer is at the market with something they want; the first sets off a few seconds after the farmer arrives, then one every 20 to 50 seconds, three in line at most, **14 a day**. Patience starts when a buyer reaches the counter; those further back give up after 90 seconds. At night the stall says when buyers come ("The market is closed for the night…"); the tengkulak buys at any hour. While nobody is at the counter the stall says who is on the way, or when the next one comes.
- **Serving at the stall**: the farmer steps behind the counter and the camera looks over the square from its east end, along the road: the buyers coming in through the gapura, the line and the one at the counter are in view; the stall's panel is a narrow one down the left side (the buyer, the scale and the price, the crates in one row that swipes sideways), and the top bar, the tools and the joystick step aside meanwhile. Closing it gives the camera back.
- "In demand today" is now shown on the tengkulak's tab (the serving side is the short panel beside the buyers).
- Buyers no longer share a villager's name ("Bu Sari" and "Pak Budi" were among them): Bu Wati and Pak Joko instead.

### Added: the market square
- The market has a **square of its own** at the west end of the village, inside the west gapura (which moved out with it), about 13 × 11 m on levelled ground with stone paving: **Bu Sari's stall** on its south side, the **seed kiosk** across from it, **Mbok Ijah's warung**, a **fruit stall** under an orange and white umbrella with its seller, a bamboo **market arch** with flags and a sign ("Village Market · Buyers · seeds · warung") where the road comes in from the farm, strings of pennants, a couple of street lamps, and a few shoppers browsing by day.
- **More room between buildings.** The stall and the warung left the barn's side for the square; the **workers' hut** moved south of the field by the fruit trees. The farm (house, barn, order board, field) is on one side, the market on the other, with open ground and the road between. The village's ground reaches further west to take the square in; the west road runs through it.
- A farm saved before v1.14 with something built where the square or the hut now is: an animal house is moved to the nearest free spot (with its animals and goods), anything else is put away to be placed again for free from Build. Nothing new can be built on the square.

### Added: a seed kiosk
- **Buying is a shop of its own**: a small green kiosk with a tiled roof, open sacks of seed and packets on its shelves, across the square from the stall, with its own seller. It sells seeds and compost (the same prices and season tags as before); the stall only buys (Serve buyers, Tengkulak). Prompts, the Guide, tips and the tools' help now send the player to the kiosk for seeds and to the stall to sell.

### Save
- **Schema 14 → 15** (explicit, tested): placed structures in the way of the market square or the hut's new place are moved (animal houses) or put away (anything else), as v1.9's migration did. Nothing else changes. The buyers, the line and the day's count are not saved: buyers are passers-by.

### Tests
- Unit: the market day (open hours, who may set off and why not, the gaps between buyers, a step of walking, a walk's time); the buyers' way in from outside the gapura to each place in the line and back out, through nothing solid; the line on the square in front of the counter, a step apart, across from the farmer. Updated: the villagers' days and places round the moved stall, warung and hut (shelters under the fruit stall's umbrella), the stall's and the hut's stand, the kiosk's colliders, the village's roads, lamps and gapura.
- Integration: the schema 15 migration (a coop with hens moved off the square with its hens, benches on the square and on the hut's site put away, one out of the way kept; nothing can be built on the square).
- End-to-end on a computer and a phone on its side (`e2e/v114.spec.ts`): the Journal's badges (count, accessible name, opening on that tab, counting down as rewards are claimed); a buyer setting off from outside the gapura, on the way, at the counter, served, and walking off with nobody stepping up straight away; the buyer at the counter on screen beside the panel, the farmer behind the counter, the top bar hidden and back; no buyers at night, the tengkulak still buying; the seed kiosk selling seeds. Older specs: the stall's prompt, card and tabs; seeds bought at the kiosk; buyers called straight to the counter (`callBuyer`) where a test serves one; the new places to stand at the stall, the warung and the hut. `moveToDryWeather` now leaves a minute of dry weather before the farm's clock too: a sowing's head start dates a crop back, and landing one second into a dry slot after rain the crop counted as watered by it (the phone's well test failed this way on v1.13 too, at such an hour).
- After the first run on GitHub (PR #13), three tests made robust for a slow machine (no change to the game): a buyer's walk is on the game's clock, and where the browser draws only a few frames a second the game runs slower, so the market tests wait up to 90 seconds for the buyer (and up to 3 minutes in all); after serving, a second buyer may already have set off, so they check that nobody is at the counter at once rather than that nobody has set off; and the quest-card test sends the field's first-meeting tip away first, since the card steps aside while it shows and on a slow machine it comes before the checks (this one failed on v1.13 too).

## [1.13.0] — 2026-12-21 — A village you can read: roads, a gapura on each road out, street lamps; sowing that counts; a quieter screen; less waiting (branch `feature/v1.13`, on top of v1.12)

From the owner's QA after trying v1.12: the sowing seed still swings too fast; a seed that misses its hole is planted anyway, so pressing at random works just as well; nights are too dark (street lamps, say); messages are too big; the main quest out beyond the village is easy to miss (its gold sparkle looks like a lantern) and not everyone wants to explore; the "1" and the dot in the top bar look like money and nobody knows what they are; the roads should be clear and the ground not green, so what can be used stands out; the village's ground should differ from outside it (the world feels endless, and sometimes as if there is nothing more); the embung's water should look like the river's; and the boring stretches should be fixed. The owner chose: the seed swings slower while sowing; a missed seed is lost and the hole tried again; the exploring quest is taken out of the main quests (the places stay).

### Changed: sowing counts
- The seed swings **slower**: 2.1 s there and back (was 1.3 s).
- A press with the seed **beside** its hole: the seed is **lost** (one seed fewer in the backpack, "Missed: −1 seed" over the row, "1 lost" beside it) and the **same hole** waits for another. The plot is planted only when all three holes are filled. No seed lost: a 12% head start; one lost: 5%; more: none. Out of seeds after a miss, the sowing ends ("Out of seeds: the ones that missed their holes are lost.") and the plot stays tilled. Walking off stops it; only seeds already missed are gone.

### Added: the village
- **Roads.** Pale packed-earth roads with darker worn edges join the farmhouse, the well, the field gate, the order board, the barn, the market, the warung, the workers' hut, the mill, the sambal kitchen, the fruit trees, the paddies and the embung's landing. Three main roads leave the village for the region passes (west, east and north). The roads are drawn on the ground: nobody has to keep to them, and the villagers walk the ways they always did.
- **Village ground.** Inside the village the ground is bare, swept earth (the field's beds a darker earth); outside, the grass begins. The edge is marked by small white boundary stones. Grass tufts mostly stay outside; no tree, bush or rock stands on a road.
- **A gapura** where each main road leaves the village: two whitewashed pillars with red brick footings and caps, a beam with red and white pennants, and a lantern.
- **Street lamps.** Twelve lamps (a wooden post, an arm over the road, a tin shade) at the junctions and by the places the farmer works at night. After dark they glow with a pool of light on the ground, and the nearest share the real lights with the farmer's torches and lanterns (as many as the graphics quality allows).
- A farm saved before v1.13 with a building where a lamp, a gapura or a stone now stands keeps its building; the lamp, gapura or stone makes way. New buildings can't be put on them.

### Changed: brighter nights, and the embung's water
- With **Brighter nights** on (the default) the moonlight and the sky's light at night are stronger (sun 0.9 → 1.2, sky 1.55 → 1.95, exposure 0.95 → 1.0); off, a little brighter too.
- The **embung** has the same water as the kali that runs into it: the same blue, the same light streaks (as soft ripples that drift slowly), the same transparency.

### Changed: a quieter screen
- The top bar's left keeps only the **coins** and the **day, season and weather**. The **level** ("1") and the **save dot** are gone from the screen: the **Menu** now shows the level, the XP bar ("{into} / {needed} XP to the next level"; on a phone on its side, one line with the numbers only), the region and whether the farm is saved ("Saved automatically", "Saving…", "Last save failed").
- **Messages are smaller**: narrower (at most 340 px or 34% of the width, 33% on a narrow phone; was 440 px or 46%), smaller text (12.5 px) and less padding, and they sit in the top bar's free stretch just before the backpack and the Menu, so they no longer cover the coins or the day. Tips too: smaller text and buttons, three lines at most.

### Changed: the main quests stay in the village
- "Secrets of the lowland" (discover two hidden places) is no longer a main quest: the next one follows straight on. The hidden places are still there to find, with their rewards.

### Added: less of the same
- **Buyers of different kinds**, once the stall is known (8 pieces sold): **In a hurry** (18 s of patience, wants one or two, tips 30% if served within 11 s), **Loves to haggle** (opens low, has room above the day's price, walks off only after the third refusal, never tips), **Buys in bulk** (5 to 10 pieces of something you have plenty of, or 3 to 4 products; 48 s of patience; a 15% bonus for the whole lot instead of a tip). A label under the buyer's name says which, and the line under the patience bar says what it means. The tutorial's buyer is always an ordinary one.
- **A perfect streak** at the workshops: every third perfect batch in a row, by hand, gives one more on top of the great job's extra ("Perfect streak! You made … two extra."). Three dots under the result show the streak; anything less than perfect starts it again. Not saved: a streak lasts a session.
- **While crops grow**: with everything planted watered and growing, the game suggests something to do after 10 seconds of doing nothing (was 35), and says how long the wait is ("Next harvest in about 2 min."). The livelier things come first: fishing, making goods at the mill, serving buyers, the order board, the villagers, compost, then chopping wood.

### Save
- **Schema 13 → 14** (explicit, tested): main quests are kept by their place in the list, so a farm that was on the removed quest moves on to the next one with its progress at 0; a farm past it keeps its place; a farm before it is unchanged. Nothing else changes. Buyers, the perfect streak and a sowing in progress are not saved.

### Tests
- Unit: the village (earth inside and grass outside, the farm and the market inside, the meadow, the woodlot and the old shrine outside; every road off the water and the paddies and through the villagers' roads home; every lamp beside a road and clear of everything on the farm; a gapura on each main road at the edge, its pillars off the road; the boundary stones; lamps and gapura giving way to a building saved before, and coming back when it moves; placement rules unchanged so saved buildings always load). Sowing's slower swing and head starts by seeds lost. Buyers of each kind (when they come, what they ask, patience, tips, refusals, the bulk bonus, paid in one go). The perfect streak. The wait (time to the next harvest, the order of suggestions, when it counts as waiting).
- Integration: the schema 14 migration (before, on, past and after the removed quest).
- End-to-end on a computer and a phone on its side (`e2e/v113.spec.ts`): a missed seed lost and the hole tried again, a smaller head start, out of seeds ends it; sowing by pressing E in time and by tapping the row in time (the presses timed in the page against the swing); street lamps lighting up at night and going dark by day; the top bar with only coins and the weather, the level and the save in the Menu; a bulk buyer and its bonus; a buyer in a hurry served by taps; the wait said while crops grow. Older specs: the sowing helper now times each press over its hole; the torch test shares its light with the lamps.

## [1.12.0] — 2026-12-18 — A cleaner screen, a short tutorial, and doing it yourself: sowing, serving buyers, making goods by hand (branch `feature/v1.12-interaktif`, on top of v1.11)

From the owner's mentor, in two rounds. First: too many buttons on the screen (put them in a menu), a tutorial that is too long (make it mandatory, only the core, words in one place, say to choose the seed before planting), and the game should be played upright, truly for phones (built, then turned back at the owner's call: the game stays sideways). Then, after trying it: the flow still confuses, the gameplay feels automatic and samey, selling and milling are just pressing a button, and achievement messages pile down the screen. The owner chose: only the backpack on screen and the rest in a Menu; the game played sideways (a phone held upright is asked to turn, a computer fills its window); the tutorial's words under the top bar; all of it in one v1.12; serving buyers at the stall; a different hand task per kind of work; the old quick ways kept but costing something.

### Changed: fewer buttons, one layout
- One layout for phones and computers, played **sideways** as before (a phone held upright is still asked to turn). On a computer the round action button carries its key (E) and the tools their numbers; W A S D walk, so there is no joystick there.
- **Fewer buttons.** On the right of the top bar only the **backpack** and the **Menu (☰)** are left. The Menu (it pauses the game) holds the **Guide**, the **Journal** (its badge shows on the Menu button), **Build** and **Settings**, plus Replay the tutorial and Save and return to title.
- Under the top bar, on the left, one column of cards (the tutorial, fishing, sowing, the quest card and a tip); on the right the plot's card; along the bottom the joystick (on a touch screen), the seven tools and the action button. On a phone on its side, the quest card steps aside while the tutorial, fishing or sowing needs the room. The region's name is no longer repeated in the top bar. Panel rows keep the item's name on its own line, with prices under it. The stall and the hand tasks are laid out across the width, so on a phone on its side nothing has to be scrolled to.

### Changed: a short tutorial that can't be skipped
- Seven things to do, between a welcome and a closing card: walk, **hoe** (pick the Hoe first), **choose your seeds** (Seeds opens its list: pick corn), **plant** (sow), **water** (pick Water first), **harvest** ("Skip the wait" ripens the corn at once), **sell** at the market stall. Everything else (the barn, the journal, building, rice, fishing…) is left for the player to find, with the quest card and the Guide.
- The tutorial's words are always in the same place, under the top bar, short and exact ("Step 3 of 7 · Choose your seeds: Tap Seeds and choose corn from the list."). A ring shows the tool to pick, then the place. There is no skip button. It can be replayed from the Menu.
- The closing card: "Grow, make, sell, expand. Your next goal is in the card at the top; the rest is in ☰."

### Added: sowing, a seed at a time
- Planting starts a **sowing**: a seed swings along a row of three holes; press the action button (or E, or tap the row) as it passes over the glowing hole, three times. All three in their holes: the crop gets a head start (12% of its growing time); two: 5%. Every sowing plants. Walking off stops it with nothing used.

### Added: serving buyers at the market stall
- The stall's first tab is **Serve buyers**. One buyer at a time asks for some of what you have ("I'd like 3 corn, please. 9 each?"). Tap the crate of what they want once per piece to put it on the **scale**, then **Hand over**. **Ask for more** raises their offer while their face looks pleased; when they look unsure, asking again makes them cross, and a second time they walk off. Served quickly (within 14 s) they tip 10%; kept waiting too long (32 s) they leave. **Not today** sends one away. Buyers want harvest, fish and products, the day's wanted item most often.
- **Tengkulak** (second tab): sells everything of a kind at once, as "Sell all" did, but at 70% of the day's price. The day's price, its trend and the usual one are shown beside it. **Buy** (third tab): seeds and compost, unchanged.

### Added: making goods by hand
- In the mill and every workshop, **Make** starts a short task, different by recipe: **pound** in the lesung (tap when the pestle is at the top: milled rice, wedang jahe, coffee, spice mix), **turn** the millstone (go round steadily: corn flour, chili powder, jam, es buah, dodol), **grind** on the cobek (swipe side to side in an easy rhythm: sambal, jamu), **keep the fire right** (hold to fan, let go when hot: tomato sauce, marning, banana chips, dried tea, vanilla, candied salak). On a keyboard: E or Space, the mouse, ← and →.
- The batch goes straight into the backpack (or the barn); **a great job makes one extra**. "Make another" or "Done" after each. **Queue** still leaves it to the building, at its own pace and with no bonus.

### Changed: one message at a time; the flow said plainly
- Messages (a quest done, a level, a sale) appear **one at a time** in one place above the controls, with "+2" when more wait, instead of stacking down the screen.
- The Guide opens with **how the game goes**: Grow › Make › Sell › Expand. The main quest "The millstone turns" now asks to make two products (by hand or queued). The Guide's texts follow the new buttons and ways.

### Save
- **Schema 12 → 13** (explicit, tested): the tutorial's progress is mapped onto the new core tutorial. A finished or skipped tutorial stays finished; one in the middle carries on at the first core step not yet done. Nothing else changes. Buyers, sowing and hand tasks in progress are not saved; a sowing's head start is a planting time moved back.

### Tests
- Unit: the core tutorial (order, texts within 90 characters, events done early, every old save's step mapped); the hand tasks' rules (pounding hits, misses and ignored taps; turns in either direction, too fast is rough, going back counts nothing; grinding rhythm; the fire's band, burning, long frames; sowing's swing, holes and head start); buyers (what they ask for, picking, asking more until they leave, tips, the sale, the tengkulak's price); making by hand (into the backpack or the barn, one extra for great, refused without ingredients or the building, with a full queue).
- Integration: every migration test now also checks the tutorial mapped to schema 13; a real save written by the v1.11 build in the middle of the tutorial.
- End-to-end on a computer (1280×720) and a phone on its side (Pixel 7 landscape): the core tutorial played through to serving the first buyer; sowing (head start, walking off); serving buyers, asking too much, the tengkulak; pounding with E and by taps, turning with the mouse, grinding with arrow keys (great and rough), keeping the fire; messages one at a time; every older test moved to the Menu, the core tutorial and the new ways.

## [1.11.0] — 2026-12-16 — Fishing you can feel: a tug of war, the catch shown, keep it or let it go (branch `feature/v1.11-tarik-ikan`, on top of v1.10)

Asked for by the owner after trying v1.10 on his phone: catching a fish should not drop it straight into the bag. There should be a pulling back and forth, the fish shown first, and a choice to keep it or let it go. Of three ways to pull (hold and let go, tap quickly, or the v1.10 needle with an animation), he chose hold and let go.

### Changed: reeling in is a tug of war
- After the strike, **hold** the action button (E on a keyboard) to reel the fish in. Every so often it **thrashes**: the rod twitches first, then it pulls. Holding against a thrash strains the line until it snaps; letting go eases the line, but the fish swims back out a little. Never holding, it gets away.
- A bar shows how far out the fish is and how tight the line is (green, then yellow, then red); its words and the button change the moment the fish thrashes ("It’s thrashing: let go!"). On a phone it sits top left, clear of the water. The phone buzzes when a thrash is coming.
- Common fish forgive a slow hand; uncommon and rare fish thrash harder and more often. A catch takes about 5 to 9 seconds. The needle and green zone of v1.10 are gone.
- In the world: the farmer leans back on the rod and braces; the rod bends with the strain; the float is dragged under; the water rings and splashes; in a thrash the fish leaps clear of the water. The reel clicks, splashes splash, a snapped line twangs (fishing had borrowed other sounds in v1.10).
- The camera comes round over the farmer's shoulder, lower and closer, so the water is in view, and goes back to the player's own view afterwards (tilting or zooming yourself takes over).

### Added: the catch is shown, to keep or let go
- A landed fish is held up on the line, and a card shows it: its picture and name, whether it is common, uncommon or rare, its market price, "A new fish!" for one not caught before, and how many more bite here today.
- **Keep in backpack** or **Let it go**. Kept, it goes in the backpack; let go, it drops back into the water. Either way it counts as caught: the Journal, XP, the daily quest and the spot's five a day. With the backpack full, Keep is off and the card says so. On a keyboard, E keeps it. The buttons wait a moment, so a tap meant for the reel doesn't choose.
- If fishing ends with a fish in hand (quitting to the title, say), it is kept if there is room.

### Fixed
- **Fish didn't appear in the backpack.** They were in it (counted in its slots) but the Backpack panel listed only harvest, products, materials, seeds and supplies. Fish now have their own group.
- The barn's **Store all harvest** button stayed off when the backpack held only fish or materials, although it stores those too.
- The ▾ on the Seeds button sat alone in its corner (and, on a keyboard, beside the slot number); it now follows the seed's name.

### Save
- **No save change** (schema stays 12). A fish waiting on the card is not saved; closing the game then loses that one fish (it was already counted as caught).

### Tests
- Unit: the tug (a calm fish held comes in and the line settles; let go it swims off; a thrash is shown before it pulls, held it snaps the line, let go it eases; long frames are taken in steps); simulated players over 300 fish of each kind (never holding: all get away; letting go within 0.4 s of a thrash: all landed in 4–11 s; holding throughout: under 60% of common, under 15% of uncommon and no rare fish; a 0.8 s hand: all common fish, not all rare ones); a session from cast to landed, snapped, got away, too late, reeled in; a catch counts when landed and goes in the bag only when kept; a full backpack; the fish comes in over water at each landing.
- End-to-end (`e2e/v111.spec.ts`, computer and phone): holding reels a fish in, the thrash shown on the bar and the button, letting go eases the line, holding through snaps it; the card, let go and kept, the backpack's Fish group; a full backpack can only let go; fish sold at the market; Store all harvest with only fish; the ▾ after the seed's name. `e2e/v110.spec.ts`'s fishing test now lands its fish by holding and keeps it from the card.

## [1.10.0] — 2026-12-14 — From the QA notes: a clearer start, each tool explained, brighter nights, seed choice in sight, and fishing (branch `feature/v1.10-mancing`, on top of v1.9.1)

A QA round on an older build found six things. Checked against v1.9.1: the flow was mostly covered already (tutorial, Guide, quests), the rest was not. v1.10 covers all six. Approved: "do it all", and fishing for the new activity (recommended over daily orders, which the order board already gives, or daily events).

### Changed: a lighter HUD (QA 1) and a clear next step (QA 2)
- **The quest card says what to do next.** One small card holds the main quest (title, goal, progress) and, under it, the next step ("➜ 12 crops are ready: harvest them") with Show it. It replaced the bigger quest card *and* the suggestion tips that popped up beside it after a while doing nothing; now the card glows instead.
- Only a first meeting with a place or a thing still opens a tip of its own.
- On phones: the plot card and the tips are smaller and the toolbar a little tighter, so more of the farm shows; while fishing the side cards step aside.

### Added: every tool explained (QA 4)
- The first time each tool is chosen, a line above the toolbar says what it is for (the hoe tills a grassy plot so it can be planted; the sickle clears weeds for fiber; …). Holding a tool's button shows it again; on a computer, hovering does.
- The Guide's Controls tab lists all seven tools with what each does.

### Changed: brighter nights (QA 5)
- A brighter moon and sky light at night: fields, paths and buildings stay readable. Settings → "Brighter nights" (on by default) turns it back to the darker look. By day nothing changes.

### Changed: the seed choice in plain sight (QA 6)
- The list of seeds has always been there, but only on a second tap of Seeds. Now Seeds opens it at once ("Which seeds to plant?"), the button shows a ▾, the list says more kinds are sold at the market stall, and a tap anywhere else closes it.

### Added: fishing (QA 3)
- Three fishing landings: by the embung, on the kali from the spring, and on the southern kali (which only has water in the rainy season). Stand on one and tap the action button to cast; when the float bobs ("A bite! Strike now!"), tap to strike; then tap when the needle is in the green zone. A late strike lets the fish take the bait (the line goes out again); a needle outside the green, or no tap, lets it get away.
- Eight fish: carp, tilapia, gourami (rare) and, at night, catfish in the embung; wader, eel (at night) and river prawn (rare) in the kali; snakehead in the southern kali in the rainy season. Rare fish have a smaller green zone and a faster needle.
- Each landing gives 5 fish a day (it fills again the next morning), so fishing adds to farming rather than replacing it. Fish sell at the market (10 to 70 coins), go into the barn with the harvest, and give a little XP.
- The Journal has a Fish tab: every fish, found or still a silhouette, with where and when it bites.
- A daily quest "Gone fishing" (catch 3 fish), and two villager jobs: Mbok Ijah wants 3 catfish for pecel lele, Kang Asep 2 carp for ikan bakar. The Guide lists fishing; while crops grow, the next step can be to go fishing.

### Save
- **Schema 11 → 12** (explicit, tested with a real save written by the v1.9.1 build): a fishing record (nothing caught yet, every landing full of fish) is added. Nothing else changes; the landings stand on ground where nothing could ever be built, so no building is moved.
- Settings get "Brighter nights" (on); settings saved before keep everything else.
- A save from v1.10 cannot be opened by v1.9.1.

### Tests
- Unit: fishing (the landings are dry and free of buildings, trees and plots, and the farmer can stand on and leave each; what bites by water, hour and season; common fish more often than rare; the reel's needle and zone; a whole session: wait, bite, strike, catch, miss, too late, got away, reeled in; landing a fish: backpack, collection, five a day per landing, a full backpack; schema 12); labels; settings.
- Integration: a real v1.9.1 save loads with nothing caught and saves as schema 12.
- End-to-end (`e2e/v110.spec.ts`, computer and phone): fishing at the embung from cast to Journal; reeling in and walking away; the next step in the quest card, the seed list and a tool's explanation; brighter nights setting; the v1.9.1 save. The v1.8 tips test now finds the suggestion in the quest card.

## [1.9.1] — 2026-12-10 — Watering makes crops grow much faster (branch `feature/v1.9.1-siram`, on top of v1.9.0; with it every update from v1.1 on goes into `main`)

Asked by the owner after a comparison: "a crop takes 50–60 seconds, watered 30–40 seconds". The growing times stay as v1.8 set them (corn a minute); watering now matters much more. Approved: "watering stronger".

### Changed
- **Watering makes a crop grow 35% faster** (was 15%). Compost stays at 15%; with both, a crop grows in half its time. Corn: 60 seconds, 39 watered, 30 watered and composted; strawberry 6 minutes, 3.9 watered, 3 with both; durian 30, 19.5, 15. Rain and the paddies' water count as watering, as before, so rice in flooded paddies grows in 2.6 minutes rather than 3.4.
- The plot card, the thirsty-crop suggestion and the Guide's "Water and compost" give the new numbers ("Water it to grow 35% faster, compost adds 15%").
- Harvest XP, prices, yields and the levelling pace stay as they were; coins per hour of active play rise by about a quarter, as crops come round sooner (docs/BALANCE.md, now also listing the v1.9 workshop goods).
- Save schema unchanged (11): a crop already growing simply finishes sooner if it was watered.

### Tests
- `careSpeedup` checks 35% for watering, 15% for compost, half the time with both, corn at 60/39/30 seconds and a crop watered past 65% of its time ready at once; the birds test's young paddy is a third grown (it was half, which a flooded paddy now passes as ripening); the guide and plot-card texts give 35% and 50%.

## [1.9.0] — 2026-12-09 — Phones first; a workshop and a villager's day in each region; the kali (branch `feature/v1.9-wilayah`, on top of v1.8.0; not yet deployed)

After the v1.8 review ("would someone who skipped the tutorial understand the game?", "a river must start and end somewhere", "check the other regions for bugs"), the owner asked for every finding to be fixed, and said the game is for Android and iPhone only: new work is designed and checked for phones, the computer keeps working as before. Approved: "a workshop and a villager in each region", "east hill → embung" for the kali, "phones first, computer left as it is".

### Fixed
- **The waterfall in the highlands now has water.** Its sheet of water stood inside the rock, so only a rock and a puddle showed, and a pine grew through the rock. Now water pours over a stone lip, down the cliff between two boulders into a pool, with white water where it lands; the streaks slide down. It faces into the region. Scenery no longer grows through it.
- **A place's name no longer covers the farmer.** Standing in the field, "Field" sat on top of him; any name that would cover the farmer now moves up above him.
- **Place names no longer hide half under the cards and buttons.** On an iPhone 13-sized screen "Field" sat half under the quest card. A name that would sit under the quest card, a tip, the tutorial's card, the plot card, the joystick, the action button or the bars is now left out; one the Guide lights steps below the card instead.
- **The top bar fits small phones.** On phones narrower than about 720 px (e.g. Galaxy S9+, small iPhones in landscape) the backpack and Pause buttons were cut off at the right edge. Below 820 px the pills and buttons tighten and the level's progress becomes a ring round its number; below 620 px the weather icon goes (the clock stays). Checked in emulation down to 568 px wide.

### Changed
- **The season says what it is.** The pill shows "day 6/10" beside the season's icon (on wider screens after the season's name), and a tap opens a short note: the season and its day, what it means for the farm (rain waters the crops, or water them and start the pump; which crops give one more when planted now), when the next season comes, and the time and weather. It closes by itself.
- **The Guide says what the game is for** ("Your goal": grow, sell or process, level up to open the three regions, each with its own workshop and villager; the main quest shows the next step; areas open so far) and has a **Controls** tab: on a touch screen a little map of the screen with its controls numbered (joystick, dragging and pinching the view, tapping things, the big button, the tools, the top buttons); with a keyboard, the keys.
- **Skipping the tutorial on a touch screen shows the controls once** (they were what the tutorial taught first), instead of the note about tips; "Got it, let's play" closes them. With a keyboard nothing changes.

### Added: a workshop in each region
- **Tea house (Rumah teh & kopi)** in the Highland Plantation: dried tea, strawberry jam, ground coffee and ground Kopi Gayo. 300 coins.
- **Spice drying shed (Jemuran rempah)** in the Spice Garden: turmeric jamu, spice mix and cured vanilla. 450 coins.
- **Fruit kitchen (Dapur buah)** in the Fruit Orchard: candied salak, es buah and durian dodol. 600 coins.
- Each stands beside its region's field on a pegged-out site with a sign until built, works like the mill (three levels, a queue, storage, production workers can be assigned to it: they walk out along the region's road), and is drawn in its region's style. Ten new goods, each worth about one and a half times what goes into it, with their own pictures; they come into the market's prices and the order board once their crops can be grown.

### Added: the region villagers' days and jobs
- **Pak Made, Pak Wayan and Ci Mei** now tend their field in the morning and afternoon, work at their region's workshop before and after lunch, and rest at home in between and at night, walking between the three along ways kept clear (nothing grows or may be built on them). They say what they are doing, ask for their workshop until it is built, and their panel opens it ("See where the tea house can be built" / "Use the tea house").
- **Nine new side quests**, three each, for the workshops' goods (jam for the market in town, jamu for the pickers, dodol for a wedding…), and **three main quests** after "King of fruits": build each workshop (one already built counts at once).

### Added: the kali
- **Where the embung's water comes from and goes.** A spring at the foot of the east hills feeds a stream that winds west along the meadow's natural low into the embung; in the rainy season the full embung spills over its south rim into a second stream that runs south and leaves the basin through a gorge in the southern hills. Its water only ever runs downhill (levels worked out from the ground and checked by tests). In the dry season the spring still runs (with a little fall into the low embung), and the southern stream's bed lies dry.
- **Stepping stones** over the spring stream and an arched **wooden footbridge** over the spill; the farmer cannot walk into the water elsewhere, and villagers find their way over the bridge. The bridge, the stones and the spring carry names and explain themselves the first time.
- Reeds and stones along the banks; four draw calls in all. The stream is hidden in the regions, and its edge colliders are cheap to test: collisions in the lowland cost less than in v1.8 (measured: 159 → 97 ms per 10 000 checks).

### Save (schema 10 → 11)
- **Explicit migration, tested.** Farms saved before get the three workshops, not built. Anything a player built where v1.9 now needs the ground (a workshop's site, the kali and its banks, a region villager's way) could otherwise not be loaded, so it is moved: **an animal house to the nearest free spot in the same region, with its animals, level and goods; anything else (a path, fence, bench…) is put away and can be placed again for free from the build menu.** Everything else in the save is untouched. Checked with a real save written by the v1.8 build (a coop with hens on the tea house's site, a fence across the kali).
- A farmer saved standing where the kali now runs is put on its nearer bank when the farm opens (the save's position itself is not migrated).
- A save from v1.9 cannot be opened by v1.8 (as with every schema change).

### Tests
- New unit tests: the workshops (sites clear of everything, scenery unchanged, recipes from their own region and worth more, built from their site, the Guide, the order board), the migration (`workshops`); the region villagers' days, clear ways, getting where their day has them while seen, greetings and their panel (`regionVillagers`); the kali (always downhill, a channel with banks, clear of the farm, the farmer kept out of the water but crossing on the stones and the bridge, villagers' paths, nothing built or grown on it) (`kali`); labels keeping off the farmer and from under the HUD's cards (`guide`); a farmer saved in a stream put on its bank (`kali`); the sambal kitchen's and the workshops' colliders (`interiorContents`).
- New integration test: a real v1.8 save loads into v1.9 (`v19Migration`).
- New end-to-end tests (computer and phone emulation): the season note; the controls after skipping on a touch screen, once; the Guide's goal and controls; building the tea house and making jam; crossing the footbridge (and being stopped by the water beside it); a v1.8 save loading with its coop moved.
- End-to-end tests made sturdier: a season can change during a long test and show its own message, so tests look for their message among the messages shown rather than expecting only one; tests that set up a farm's buildings include the three workshops. The v1.8 test of the place names now expects, on a phone, the well's name to be left out where the plot card covers it, and checks that no name shown overlaps a card or button.

### Compatibility
- **Save schema 11** (see above). Settings unchanged.
- The computer keeps working as before; new work was designed for and checked in phone emulation (Pixel 7, Galaxy S9+, Moto G4, iPhone SE, iPhone 13 sizes in Chromium), not on physical phones.

## [1.8.0] — 2026-12-08 — Finding the way without the tutorial; faster crops (branch `feature/v1.8-panduan`, on top of v1.7.0; not yet deployed)

The owner asked for players who skip the tutorial to still understand the game and its places (the house, the lumbung and so on), for the morning card to show that it is to be tapped, for players to learn that trees can be chopped, and, after his mentor found crops slow to grow, for shorter growing times. Approved: "tiered cut" (short crops about half, long ones about a third; watering and compost each make a crop grow about 15% faster) and "XP follows the time, prices stay".

### Changed: crops grow faster
- **New growing times.** Corn 1 minute (was 1.5), chili 2 (4), tomato 3 (6), rice 4 (7), sweet potato 5 (10), cassava 7 (15), pineapple 10 (25); banana 9 (20), mango 15 (40), coconut 16 (45), cacao 18 (50); strawberry 6 (12), tea 10 (25), coffee 15 (40); lemongrass 5 (10), ginger and turmeric 7 (15), pepper 12 (30), vanilla 16 (45), cloves 20 (60), nutmeg 24 (70); salak 12 (30), rambutan 18 (50), mangosteen 20 (60), durian 30 (90); Nanas Madu 12 (30), Kopi Gayo 16 (45), Jahe Merah 9 (20). The order of the crops by time is unchanged.
- **Watering and compost each make a crop grow 15% faster** (both: 30%), on top of the bigger harvest they already gave. It counts for the whole growth, so watering a crop late brings its harvest nearer at once; rain and the paddies' water count as watering. A crop only ever gains care, so its growth never goes backwards. The plot card says "Grows 30% faster with its care", or that watering or compost would speed it up.
- **Prices are unchanged; harvest XP follows the time** (it was always the growing minutes, from 2 to 40), so a quick crop gives less XP per harvest and more harvests. The balance model (docs/BALANCE.md) shows the same pace of levelling as v1.7 for an engaged player: one person can only tend so many plots a minute. Crops already growing in a saved farm follow the new times at once (they are ready sooner).
- The tutorial says corn takes about a minute.

### Added: finding the way without the tutorial
- **Names over the farm's places.** The house, lumbung, market stall, order board, mill, sambal kitchen ("not built yet" until it is), worker hut, well, seed crate, compost bin, Mbok Ijah's warung, the field, the tree plots, the sawah, the water pump, the tali kaleng, the region gates (open or not) and the animal houses the player built carry their names when the farmer is within about 15 m: the nearest seven, fading with distance, never on top of each other, nor under the top bar or the toolbar. Drawn as page text over the 3D view, so nothing is added to the scene (no extra draw calls). Hidden inside buildings, in bed, while building and with a panel open. Can be turned off in Settings.
- **A word the first time.** The first time the farmer comes near a place, a tip says what it is for ("Barn: Store your harvest here so your backpack never fills up."); the first time next to a tree, it says how to chop it ("Pick the axe (6) and hold E to chop; the tree grows back"; on a phone, the action button); the same for weeds, villagers, wild food and the bed. Each is said once per device. The tip sits under the top bar on a computer, and over the quest card on a phone (out of the way of the farmer, the joystick and the action button). "Show it" turns the camera to the place and lights its name, with the distance; a place off the screen gets its name on the screen's edge with an arrow.
- **What to do next.** After about 35 seconds with nothing done, a tip suggests what to do: harvest what is ready, store or sell a full backpack, go to bed at night, start the pump for dry paddies, fill an empty can, water thirsty crops, plant tilled plots, start farming on a new farm, sell a pile of harvest, claim a reward; while crops grow, chop trees, look at the order board, talk to villagers or make compost. At most one every 90 seconds, and the same one not again for four minutes.
- **The Guide** (the new ? button at the top): every place with what it is for, its distance and a "Show it" button; and what there is to do (grow crops, water and compost, sell, store, chop trees, clear weeds, grow rice, orders, goods, villagers, build, sleep, explore, quests, new regions), each with how, ticked once done on this farm.
- **Skipping the tutorial asks** "Skip, keep tips" or "Skip everything" (tips off; place names stay; both can be changed in Settings), or go back to the tutorial. Keeping tips, the first suggestion comes soon after.
- **Settings → Help:** place names on or off, tips on or off, and "Show every tip again".
- Tips never show during the tutorial, and one at a time.

### Changed: the morning card
- **It says it is to be tapped.** A pulsing green button-like line: "Tap anywhere to start the day" on a touch screen, "Click or press Enter to start the day" with a keyboard; Enter, Space or E get up, as do a click or tap anywhere. A bar under it runs down to when the farmer gets up by themself, now after 8 seconds (was 4, with no sign of it).

### Fixed (found by the tests for this update)
- After skipping at the first step and replaying the tutorial, the card asked straight away whether to skip again. The question is forgotten once answered.
- **The farm's own weather from the first moment.** The title screen shows the device's time; after Continue, a farm whose clock runs elsewhere (after sleeping) kept the device's weather and light for up to half a second. With rain on the device clock, birds on a farm in a dry morning flew off at once "because of the rain", and rain and dusk could flash on the screen. Play now starts with the farm's own weather and light. Found by the bird test on the owner's CI runner (a v1.7 run, the same code); a new test reproduces it deterministically (it fails without the fix).
- The worker test (hut to mill and back) waits longer for the walk: on the CI runner, where play time runs behind the clock, the worker was still on its way, close to the mill, when the minute was up.

### Tests
- New unit tests: care and growth (`careSpeedup`: the 15% per care, readiness at 70%, late watering, never backwards, rain counts, the new times against v1.7's, XP follows the time); places, tips, suggestions, the Guide's list and the labels' layout (`guide`); the three tests whose crops no longer fit their scenarios use crops that do (`sleep`, `workers`); settings sanitised (new fields, bounded list).
- New integration test: settings saved before v1.8 keep everything and get place names and tips on; save schema unchanged (10).
- New end-to-end tests (computer and phone emulation): a place explains itself once and is remembered across a reload; Show lights its name; names over nearby places and the setting that turns them off; skipping the tutorial both ways (with going back); the first tip and a suggestion; the Guide with Show and the ticked list; the first tree; the morning card's keys (computer) and its words (both, in the sleep tests); the plot card's speed line.

### Compatibility
- **Save schema unchanged (10).** Place names, tips and the tips already seen are device settings, kept apart from the save like the language; settings saved before load with them on.
- Saves of every earlier version load as before; growing crops follow the new times.

## [1.7.0] — 2026-12-07 — The sawah reworked: water that makes sense, birds, a new look (branch `feature/v1.7-sawah`, on top of v1.6.1; not yet deployed)

Agreed after v1.6 as the second of two updates. The owner asked for the paddies' water to be checked properly, new sawah visuals and bird pests (approved: birds can eat gabah, save schema 10), a way past the wait in the tutorial's harvest step, and a check of the villagers for odd movements.

### Changed: where the paddies' water comes from
- **The bamboo pipe is gone.** It came from a "spring box" lower than the pipe itself (the water surface at about 0.56 m, the pipe at 1.03 m), so the water ran uphill; and ploughed paddies stood under water in the dry season with no source at all.
- **Rainy season: rain-fed (sawah tadah hujan).** The dikes hold the rain; the overflow runs through notches from paddy to paddy, down the stone-faced step to the lower terrace and out through a bamboo chute into the embung. Rice planted in the rainy season counts as watered, as before.
- **Dry season: the pump.** A small diesel pump on the embung's bank lifts the water kept there through a hose to the upper terrace; from there it takes the same way down. Pressing E (or the action button) at the pump floods every paddy whose rice needs water ("Start the water pump (2 paddies)"); with nothing to do it says why. A field worker in the lowland runs it too (shown running). Ploughed paddies stay flooded for half a day after the pump has run (not saved: after a reload they are dry again; the rice's watering is saved), and rice planted into such a paddy starts out watered.
- **The watering can is no use on a paddy.** The prompt says "Needs water" and points to the pump; compost is offered meanwhile if there is any. Fields are watered with the can as before.
- **Ploughed paddies are flooded only while the rains keep them full**; in the dry season they are drying clods and stubble, and fallow paddies lose their puddles.
- **The embung runs lower in the dry season** (the lotus follow it down, the saung's stilts stand in mud).
- **The farmer can no longer walk into the embung** (before, they walked in under the water).

### Added
- **Birds (save schema 10).** Flocks of bondol come down on rice that is three-quarters grown or ripe, in daylight, never in the rain, only while the game is being played (a chance every 20 seconds of play, one flock at a time, a quiet minute after each). A message says so. Walk within a few metres of the paddy, or pull the **tali kaleng** (ropes of rattling cans across the paddies, from a post north of them), and they fly off; a field worker at work in the lowland shoos them off after a few seconds. Left alone for half a minute they eat some of the grain: one gabah less at that paddy's harvest, at most twice, never below one; the plot card shows it. Workers' harvests count it too.
- **A new look for the sawah:** a stone-faced step between the terraces; narrow earthen dikes (pematang) with a grassed crown; notches with water running through them and a little fall down the step; a bamboo drain chute into the embung; rice that sways in the wind; clearer paddy water; a saung on stilts over the embung; a scarecrow; the tali kaleng; egrets wading in flooded paddies (they move off when the farmer comes close); lotus on the embung. All of it stands where nothing could ever be built, so no building in a saved farm is in its way.
- **The tutorial's harvest step can skip the wait.** With nothing ripe, the card says how long the corn still needs and offers "Skip the wait": the quick crop closest to ready (corn, chili or tomato) ripens at once, and harvesting it finishes the step as usual. With nothing quick growing, "Skip this step" moves on.
- Sounds for the pump, the cans, the birds arriving and flying off.

### Fixed (from a frame-by-frame check of the villagers over whole days)
- **Workers walked out of the hut's door inside each other**, and two of them stood inside each other getting up (their places in the hut were 0.28 m apart). Their places are spread out, and workers leaving the same building go out one after another, nearest the door first.
- **Villagers and workers walked into the farmer** (or stood inside them at a spot the farmer was standing on, such as a bench place at the warung or the barn's door). They now walk round the farmer, stop short of a spot the farmer stands on, and squeeze past one standing in a doorway only after a moment.
- (Found by the full test run for this update: with the farmer standing on the worker hut's step, workers who had squeezed past and planned their way again started from inside the door and stayed stuck. Passing the step now counts as being out.)
- **Villagers at work stared at the farmer for as long as they stood nearby.** They turn to greet, then go back to their work after a few seconds (talking to them, they keep facing the farmer). Bu Sari serves the farmer at her stall, and Mbok Ijah has a word for them now and then.
- **Someone turning back set off walking backwards for a moment**; they now turn first. Walkers no longer step backwards when making room, and one following another falls in behind instead of walking into them.
- Bu Ratna no longer sweeps through the farmer.
- A plan with no action but a reason (the paddy waiting for the pump) now shows its reason instead of "Growing".

### Tests
- New unit tests: the paddies' water by season, the pump and the can (sawahWater); the birds' rules and what they eat (birds); the tutorial's skip (tutorialWait); the new scenery keeps to unbuildable ground, the pump and post are in reach, the embung keeps the farmer dry (sawahScene); villagers and workers watched frame by frame over four whole days, the farmer standing at different places, with a shower (villagerMotion); schema 9 → 10.
- New integration test: a real save written by the v1.6.1 build loads unchanged, saves as schema 10, and what birds ate is kept and comes off the harvest.
- New end-to-end tests (computer and phone emulation): the tutorial's skip both ways; the can refused on a paddy in the dry season; the pump; the rainy season; the tali kaleng and a flock that eats (saved); the farmer stopped at the embung's edge.

### Tests: after the first run on GitHub's runner
Two end-to-end tests failed on GitHub's runner (both passed here); the runner's results showed both were timing in the tests, not faults in the game:
- **Birds:** the test waited 45 seconds of the clock for a flock to eat after its 30 seconds. On the runner the game drew few frames a second, and a frame counts for at most 0.1 s of play, so play time ran well behind the clock (the farm clock, which follows real time, went on as it should). The flock now comes down in the test as if it had fed for 29 seconds (a debug hook); the 30 seconds are unit-tested. The test's check that the tali kaleng had chased the first flock off could also pass before the key press had been handled, so the second flock was sometimes the one chased; it now waits for the first to be off.
- **The phone's tap at the market (v1.6.1):** the check that a button of the stall is under the finger came 7 ms after the stall appeared, in the middle of its 0.2 s rise into place, with a gap between rows under the finger. It now waits for the rise to finish. (In play the guard swallows the lift's click whatever is under the finger.)
- The embung test also checks that the farmer walked right up to the edge.

### Compatibility
- **Save schema 9 → 10.** A planted plot may now carry what birds ate (`pecked`, 0–2). Older saves load unchanged (nothing to convert; tested with a real v1.6.1 save). A save made by v1.7 can't be opened by v1.6 or earlier (they refuse newer saves instead of losing the field).
- Paddies watered with the can in v1.4–v1.6 keep that watering.

## [1.6.1] — 2026-12-07 — Fixes from the GitHub test run (branch `fix/v1.6.1-e2e`, on top of v1.6.0; not yet deployed)

Two end-to-end tests failed on GitHub's runner after v1.6 (a worker test on the computer, the market test in phone emulation). Both came from real faults in the game, not only in the tests.

### Fixed
- **On a phone, the tap that opened a panel could press a button in it.** The action button acts the moment it is pressed; when the finger lifted, the browser's click went to whatever was under the finger by then. At the market that could be a "Sell all" button, selling a whole stack without asking (the failing test sold 6 rice it never meant to); any panel the action button opens had the same risk wherever one of its buttons lay under the finger. The same happened with a tap beside a dialog: the dialog closed and the button behind it (the backpack, a tool) was pressed too. That click is now swallowed after such a press (only that one; a new tap works as before, and so do keyboard presses). A tap on the game itself is guarded the same way. The action button has acted on the press since v1.1 (hold to chop); closing a dialog with a tap beside it has worked this way since v1.0, so the live v1.0 game has that half of the fault.
- **Workers walking across the farm still counted as inside the hut** (or the building they had left) until they reached their next goal. They now count as outside once through the door: they get a banana leaf in the rain, keep apart from others, and if they have to find a new way they start from where they are instead of walking back to the hut's door.
- **Going to bed, the farmer could stop up to 8 cm short of the spot beside the bed**, and so got up (and was saved) a little off it. Found by the full test run for this fix (the sleep test failed once on the computer, 5 cm off); the farmer now steps onto the spot itself. Not visible in play.

### Tests
- New: a phone test that taps the action button at the market the way a finger does (held for a moment) and checks nothing is sold, then taps beside the dialog and checks nothing behind it is pressed; it fails on v1.6.0 and passes now. A unit test for the click guard. A simulated day checks no worker counts as inside a building while out on the farm, and that every hired worker is seen out of doors on the way to work. A simulated day (with a shower) with the farmer standing at the market, barn, order board, mill and worker hut checks that no villager takes the building's prompt for more than a moment.
- The worker test now starts at 05:00 and skips the clock to just before the workers get up, so it no longer depends on how long the game takes to load, and it can see them out of the door for the whole walk.
- The market test checks that opening the stall sold nothing.
- The sleep test checks the spot beside the bed to the centimetre instead of to 5 cm.

### Compatibility
- No save change (schema 9). No change to how the game looks or plays apart from the fixes above.

## [1.6.0] — 2026-12-07 — Villagers with a daily life; workers walk to work (branch `feature/v1.6-npc-hidup`, on top of v1.5.0; not yet deployed)

Agreed after v1.5: the villagers stood still or walked the same loop all day. Now the lowland village keeps a daily schedule on the farm clock, and hired workers walk to their jobs. The risk named up front was villagers getting stuck on buildings the player put down; they find their way round them instead, and tests check it.

### Added
- **Daily schedules** for the six lowland villagers. They walk in from the village along the roads in the morning and walk home between 17:00 and 19:30; between, each has their own day:
  - **Bu Sari** keeps the market stall beside her counter, serving whoever comes to buy and taking Pak Budi's sacks, has lunch at the warung, packs up at 17:15.
  - **Mbok Ijah** cooks at her new **warung** from 05:15 to 19:30, stirring the wok and serving whoever sits down.
  - **Pak Darto** walks round the farm in the morning and late afternoon (the field, the orchard, the paddies, the embung, the mill and kitchen, the barn; a different round each day), waits by the farmhouse at midday, eats at the warung, shops at the market.
  - **Kang Asep** herds **three goats** round the east meadow; they follow in his footsteps and graze where he stops.
  - **Bu Ratna** sweeps the yard in front of the barn and the market with a sapu lidi, goes for walks, shops (and goes home with a basket), chats at the warung, rests on its bench after lunch.
  - **Pak Budi** ties sacks at the mill and carries flour to Bu Sari on his shoulder, twice a day.
- **Warung Mbok Ijah**: a food stall under a blue tarp with a table, a glass case of gorengan, a charcoal stove with a wok, a kerupuk tin and a long bench. Three villagers eat there at lunchtime (a caping comes off to eat).
- **Villagers chat when they meet**, turning to each other with a speech bubble, and **take shelter when it rains** (under the market's awning or on the warung's bench); those in a peci or kerudung walk under a **banana leaf**. Bu Sari moves behind her counter while it rains.
- **What they say fits the moment**: what they are doing, the time of day, rain, the season, and the farmer's farm (crops or padi ready, a nearly full lumbung, the mill running, the sambal kitchen, hired workers); their old sayings still come up. The villager panel shows what they are doing (“Menyapu halaman”).
- **Workers walk to work**: out of the hut in the morning, along the farm and in through the door of the mill, kitchen or barn, or out to the plots; a lunch break sitting down with a bowl; lowland field workers carry a basket of the harvest to the barn twice a day; back to their place in the hut in the evening. Workers sent to a far region walk out along its road. Workers with no job rest in the hut, as before.

### Changed
- Villagers find their way with a walking grid built from everything solid, the player's own buildings included, and plan again when something is put down in their way. If there is no way at all, they wait where they are and move on only where the camera can't see it happen.
- A villager walking past no longer takes the prompt from a building or plot beside the farmer (tap them to talk); villagers walking stop for the farmer for a few seconds, then carry on.
- Walking up to a villager on the move follows them.
- The farmer meets the warung as one block (like the market stall), so the camera never loses the farmer under its roof.

### Compatibility and performance
- **No save change** (schema 9). Schedules follow the farm clock, so after a load or a night's sleep everyone is simply where their day has them. The warung stands inside the circle round Mbok Ijah's spot where nothing could ever be built; every other place villagers stand (behind the market counter, at the mill) is inside a facility's no-build square, and the places out on the farm are walked to around anything built there. Scenery and placement rules are unchanged.
- Measured in Chromium (software rendering) against v1.5 at the same places and hour (11:00), back to back: draw calls at Balanced 153→155 at the farm's centre, 142→158 by the market and warung (where villagers gather at that hour), 155→159 at the barn, 139→134 at the mill, 83→86 in the meadow with the goats, 53→53 far out; at Low 66→72, 76→82, 68→76, 51→53, 26→26, 36→36; triangles +0–2%. Moving everyone takes 0.3–0.7 ms a frame there (development build). The walking grid is worked out once at the start (about 70 ms in Node, behind the title screen); a rebuild when something is built takes under 1 ms, and a walk across the whole farm about 2.5 ms to plan. Not measured on a real phone.

### Tests
- Unit tests: the walking grid; every place villagers use free to stand on and reachable from the roads; the warung inside its no-build circle and the farmer kept out from under its tarp; schedules (every minute covered, no seat or market place double-booked) and what villagers say; a whole day simulated (nobody stuck or inside anything, no shared seats, the goats with Kang Asep; where everyone is in the morning, at lunch and at night), a rainy morning, five layouts of 45 random player buildings (nobody needs to skip ahead), a stall walled in on every side; the prompt with villagers about.
- End-to-end, on a computer and in phone emulation: the villagers' day, talking to Mbok Ijah, a shower, workers walking to work and back, a reload at lunchtime (save schema 9, no villager data). The side quest from Mbok Ijah now picks a morning hour, since she goes home in the evening.
- The market test (from v1.4) now reads the day's corn price instead of assuming the usual 6 coins; villager tests that meet people at a set hour also set dry weather.
- Debug-only hooks: villagers' state, forcing rain, the time spent on villagers per frame.

## [1.5.0] — 2026-12-04 — Walk into the barn, the mill, the sambal kitchen and the worker hut; a furnished farmhouse (branch `feature/v1.5-interiors`, on top of v1.4.0; not yet deployed)

Agreed after v1.4: the farm's buildings become places you can walk into, furnished the way such places are in an Indonesian village, and what is inside follows the game, so there is a reason to go in. Three things had to hold: no saved farm may break (the buildings may not grow into ground where a player could have built), phones must not get slower, and the camera must keep the farmer in view in small rooms.

### Added
- **The lumbung (barn)** is a rice barn on stilts with rat guards, a small porch and steps, plank walls and a steep thatched roof. Inside, along the back wall, a para-para holds baskets of whatever is stored; gabah sacks (brown jute) and beras sacks (white) are piled on the left, bunches of corn hang on the right wall, and seed padi hangs by the door. **The stock follows the barn's contents**: a sack for every five gabah or beras, a bunch for every three ears of corn, a basket for each other kind of item, fuller the more there is.
- **The penggilingan (mill)** has plastered walls and a clay-tile roof. Inside: a huller with its hopper, driven by a belt from a diesel engine's flywheel; sacks waiting by the hopper (one per job in the queue) and finished sacks by the outlet (one per item waiting to be collected); a platform scale, a small corn and chili grinder, a heap of husk and a basket of bran. **While it runs, the flywheel turns, the machines shake and you hear the engine and the huller**, louder the closer you are.
- **The dapur sambal (sambal kitchen)**, once built, is a bamboo kitchen open above the half walls: a clay stove with a wajan and a pot, a work table with the cobek and ulekan, chilies and tomatoes, a spice rack whose lower shelves hold **the jars of sambal and bottles of sauce waiting to be collected**, a water jar and firewood. **Steam rises from the wajan and the fire glows while something cooks.**
- **The pondok pekerja (worker hut)** has a low wooden floor, woven bamboo walls and a thatched roof: two bale-bale with mats and a wide mat on the floor, a kendi on a low table, hoes and caping on the wall, the task board, a bench outside. **Hired workers with no job rest there, lying on the bale-bale or the mat**; workers at the mill, the kitchen or the barn now **work inside**, at the huller, the stove or the barn's rack.
- **The farmhouse** has three corners: the bed (unchanged; the chest moved to its foot), a **pawon** at the back with a clay stove, kettle and rice pot, a dish rack and a water jar, and a **ruang tamu** at the front with two rattan chairs round a low table set with tea and pisang goreng, a cabinet with a radio, a small picture and a **wall calendar showing the season and its day** (in the player's language). The oil lamp is lit after dark and the stove burns at mealtimes.
- In every building the panel opens from anywhere inside (the shelves, the machine, the table, the task board); from the spot in front of the door it opens at once, as before.

### Changed
- Inside a building, its roof and the upper half of its walls fade and stop pushing the camera in, as in the farmhouse; things outside can't be used from inside and the other way round. A building's sparkle hides while the farmer is inside it.
- The farmhouse's corner posts now fade above the lower walls like the rest, so a low camera never loses the farmer behind one.

### Compatibility and performance
- **No save change** (schema 9, as in v1.4). Every building stays inside the square around its site where nothing could ever be built, so no building a player placed is in the way; placement rules, scenery, villagers' homes and walks are unchanged. A farmer saved standing where a building now is stands on its floor (tested).
- Furniture inside is one merged mesh per building plus a few instanced meshes for the stock, casts no shadows and is only drawn within 14 m. Measured in Chromium against v1.4 at the same places, back to back: 2–12 more draw calls (+4–14%) and 2–8% more triangles near the buildings, fewer at the worker hut, and fewer inside any building than at the starting spot.

### Tests
- Unit tests: every building inside its no-build square and clear of villagers, their walks, plots, the fence, trees, weeds and scattered plants; walking from the front through the door to the panel and back; no way in but the door; smooth steps; the whole room in reach; **the farmer's head in view of the camera from every point inside, from 12 directions, 3 camera heights and 2 zoom levels, with the stock at its fullest** (and the same for the farmhouse); workers' places; what each room shows; the kitchen's site and walls; the mill's sound falloff.
- End-to-end, on a computer and in phone emulation: walking into each building, the roof fading, nothing between camera and farmer, the panel opening inside, walking out; the kitchen closed until built; a farmer saved inside the barn; workers resting in the hut.

## [1.4.0] — 2026-12-04 — Pictures for every item, rice paddies, seasons, daily market prices (branch `feature/v1.4-sawah-musim`, on top of v1.3.0; not yet deployed)

Four additions agreed after v1.3, with one rule from the brief: everything has to make sense the way Indonesian farming and markets work, and the usual prices stay as they are (only the day-to-day movement follows market logic).

### Added
- **A picture for every item** instead of a coloured square: all harvests (corn cob, chili, tomato, gabah sheaf, durian, salak, cloves…), goods (corn flour, sambal in a cobek, wedang jahe, eggs, milk, beras in a bakul…), compost, wood and fiber, seed sacks with the crop on the label and saplings for the orchard trees. Shown in the backpack, the barn, the market, the mill and kitchen recipes, orders and the seed picker; small flat drawings that read at 16–32 px, with a light outline in dark mode.
- **Rice paddies (sawah)** beside the embung, open from the start: six paddies on two terraces with grassy dikes, water let in from the spring through a bamboo pipe and spilling from the upper terrace to the lower one. Rice is planted out as seedlings (bibit padi, 4 in the starter kit), grows only in a paddy, and is harvested as gabah. A ploughed or planted paddy is flooded. The mill (was the corn mill) hulls 5 gabah into 3 beras, as a real rice mill gives about 60%; beras sells for about twice gabah. Ducks kept in a duck pen forage in the flooded paddies and add one gabah to every rice harvest (itik in the sawah, as farmers do). Two new side quests (Kang Asep wants gabah, Mbok Ijah wants beras) and Pak Budi talks about the mill.
- **The tutorial shows the paddies:** two new steps after the status bar: the rice paddies (the ring or the edge arrow points at them) and planting rice in a paddy. Eighteen steps in all.
- **Seasons, kemarau and hujan:** ten game days of rainy season, then ten of dry season (four real hours each), counted from 1 December 2026, starting with the rains as the real calendar does. The rainy season makes rain about twice as likely, the dry season about a third. Crops follow the Indonesian planting calendar: rice, tubers, pineapple, the rhizomes, durian, rambutan, mangosteen, salak and tea do best in the rains; corn, chili, tomatoes, strawberries, coffee, cloves, pepper, vanilla and mango in the dry season; coconut, banana, cacao, nutmeg and lemongrass bear all year. Planted in its season a crop gives one more at harvest; out of season it grows as usual. Paddies planted in the rains are kept flooded by the pipe; in the dry season rice needs watering like any crop. The HUD shows the season and its day beside the weather (icon and day on phones), a message says when the season turns, the ground dries to a paler green in kemarau, the market's Buy tab marks seeds “In season” or the season they do best in, and the plot card says when a crop was planted in its season.
- **Market prices that move every day.** The usual prices are unchanged; each day's price moves around them: a harvest is plentiful and cheaper in its own season (lowest in the middle, panen raya) and scarce and dearer out of it; chili, tomatoes and strawberries swing most, rice, corn and tubers least, estate crops follow traders more than the weather, processed goods half as much as what they are made from, eggs and milk have no season; a little drift from day to day; and one common item a day that buyers want more of (“Laris hari ini”, +20%). Prices stay within 70–140% of the usual price and average out at it over the year; seeds, compost, wood and fiber never move. The swings are kept small enough that planting in season and selling at once still pays at least as well as planting out of season; keeping the harvest in the barn and selling it when it is scarce pays better. The Sell tab shows today's price with an arrow and the usual price when it differs, “Panen raya”, “Langka” and “Laris hari ini” tags, the item of the day and a tip; a message on a new market day names the item of the day when the player has some or can grow it. The barn assistant sells at the price of the day its round falls on, also when catching up offline. Prices change at midnight on the farm clock.

### Changed
- The corn mill is now **the mill** (penggilingan): it mills gabah into beras as well as corn and chili.
- The embung moved a little to make room for the paddies. The scenery (trees, rocks, grass) stays where it was, except the plants that stood where the paddies and the moved embung are now, which are cleared; every building place that was valid in v1.3 is still valid (checked over all 181,490 of them).

### Save compatibility
- Schema 9. Farms from v1.3 get the six paddies (wild, after every other plot, so plots keep their order), the tutorial step moves past the two new rice steps (or stays at them if the player had not yet reached that point), and a gift of 4 rice seedlings (into the backpack, or the barn if the backpack is full; nothing if both are). Nothing else changes. Seasons and prices are not saved; they follow the farm clock. Tested with a save captured from the real v1.3 build, and with the v1.2, v1.1 and v1.0 saves through every step. App version 1.4.0.

### Tests and tools
- Unit tests for the item pictures (every item has one), the paddies (layout, seedlings, milling, irrigation, ducks, no building on them, scenery unchanged), the seasons (calendar, rain odds, crops, the season bonus, irrigation), the market prices (bounds, the yearly average, the seasonal logic per kind of goods, drift, the item of the day, planting in season still pays, no buy-and-sell-back profit, selling at today's price) and the schema 8 → 9 migration; an integration test loading a real v1.3 save.
- End-to-end tests for the tutorial's rice steps, ploughing and planting a paddy, the season chip and the change of season, and selling at today's price (computer and phone emulation); updated tests for the 18-step tutorial and the mill (the panel-focus test now picks the mill's buttons by name, since its first recipe, beras, is disabled without gabah).
- Debug-only hook reading the farm clock.

## [1.3.0] — 2026-12-03 — Bahasa Indonesia, a guided tutorial, placing by finger (branch `feature/v1.3-bahasa-tutorial`, on top of v1.2.0; not yet deployed)

From the first test of the v1.2 preview on a phone: there was no Indonesian, the tutorial was only text in the top-left corner, and placing a building on a phone should follow the finger rather than the joystick.

### Added
- **Bahasa Indonesia (the default) and English.** A language switch on the title screen and in Settings (“Bahasa / Language”). Everything the game shows is translated: menus, the HUD, prompts and messages, panels, item, crop, animal and building names, quests, villagers, regions, the building plaques and gate signs drawn in the world, and the tutorial. Switching applies at once, also in the middle of play, and is remembered on the device. Local names that are already Indonesian (lumbung, sambal, wedang jahe) are kept as they are.
- **A guided tutorial with a glowing ring.** Sixteen steps (was ten): a welcome, then each step puts a pulsing ring around the thing it is about and a small card next to it saying what it is for: the joystick (phone) or the farmer (computer), the side of the screen that turns the camera, the plot to work on and then the action button, the toolbar, the well, the status bar (level, region, coins, time and weather), the backpack, the barn, the market, the journal, the build button and the pause button. When a place in the farm is off the screen, an arrow on the screen's edge shows which way it is, and tapping it turns the camera there. Explanations have a Next button; actions move on when the player does them, also when done early. The card stays clear of the ring, of the other controls where it can and of the middle of the view; it hides while a panel is open. Skippable at every step and replayable from the pause menu, as before.
- **Placing buildings by finger on phones**: while placing or moving, the building follows a finger dragged anywhere on the view, keeping the offset from where the finger went down. The joystick stays and walks the farmer meanwhile (a first version hid it; after testing on a real phone it is back). Two fingers turn the camera (drag) and zoom (pinch). On a computer, click and drag as in v1.2.
- The language switch on the title screen is a small pill as wide as its two names, with the chosen one in yellow (a first version stretched across half the screen on a real phone, because a later general rule overrode its width and colours).

### Save compatibility
- Schema 8. The only change is the tutorial's step number: a farm that was in the middle of the old ten-step tutorial carries on at the same point of the new one (at the new explanation just before it, where there is one); a finished or skipped tutorial stays finished or skipped. Nothing else in the save changes. Tested with a save captured from the real v1.2 build. The language is a device setting, not part of the farm save. App version 1.3.0.

### Tests and tools
- Unit tests for the translations (every text in the source and in the game data has a translation, placeholders match, no unused entries, switching), the new tutorial (order, Next, early events, skipping, the v1.2 step mapping) and the schema 7 → 8 migration; an integration test loading a real v1.2 save.
- End-to-end tests for the language switch (title screen, settings, in the middle of play; phone controls in Indonesian), the guided tutorial on a computer (the welcome, the ring on the farmer, Next, the edge arrow turning the camera, Finish) and on a phone (rings round the joystick, the action button and the toolbar, the card never covering them, hiding behind panels, Skip), and placing with one and two fingers.
- Debug-only hook to jump to a tutorial step.

## [1.2.0] — 2026-12-02 — v1.2 improvements (branch `feature/v1.2-improvements`, on top of v1.1.0; not yet deployed)

The eight problems investigated in v1.1 (see `docs/DEVELOPMENT_ROADMAP.md`) are fixed, one at a time, each with tests and a visual check. The larger backlog items (other building interiors, villager routines, a guided tutorial, Bahasa Indonesia) are not part of this release.

### Added
- **Region gate previews and signs:** each gate has a sign with its region's name. Walking up to a gate shows an info card with the region, its crops, what can be gathered there (wood from which trees, fiber, forage) and the level and coin requirements, ticked or crossed against the player's own. On short phone screens the card keeps the name and requirements so it stays clear of the action button; the gate panel lists everything, now including what to gather.
- **Building name plaques:** the farmhouse, barn, market stall, order board, corn mill, worker hut and sambal kitchen (and its building site) carry a plaque with their name, drawn in the game's typeface. Facing a building shows its purpose in the info card.
- **Looking up at the sky:** dragging up (mouse or finger) past level tilts the view up into the sky; the camera stays at shoulder height and comes a little closer, so the farmer stays at the bottom of the frame. Ground clamp and the pull-in at buildings still work.
- **Sun and moon:** the sun rises in the east at 06:00, crosses the sky and sets in the west at 18:00; the moon follows the opposite arc at night among the stars. Both come from the farm clock only, so loading, catching up and sleeping show the right sky. The light (and shadows) follow whichever is up and swing over gently at dusk and dawn; the discs fade behind clouds and rain.
- **Torches and lanterns light their surroundings at night:** the nearest flames get real (shadowless) lights, 4 on High, 2 on Balanced and 1 on Low quality, fading over as the farmer walks; every flame also has a halo and a soft pool of light on the ground, following slopes. Lights follow a moved torch and go when it is put away. All of it is off by day.
- **Placing buildings by tap:** while placing or moving, tap (or click) the ground to put the preview there; it stays while the farmer walks. Press on the preview and drag to slide it; a drag elsewhere still turns the camera, two fingers still zoom. Taps more than 25 m from the farmer are refused with a message. The rules are unchanged. On phones the placement bar sits bottom right, clear of the joystick and of the farmer, with a one-line hint until the player has used it.
- **A working well:** the watering can holds 10 waterings, shown on the Water tool as a number and a water line (red when empty). Each watering by hand uses one; an empty can refuses to water and points to the well, and the Auto tool adds compost first (if any) before asking for water again. At the well, the farmer holds out the can while the bucket goes down and comes up full, with a splash and a gurgle; a full can is left as it is, with a message. Rain and hired workers still water without the can.

### Fixed
- **Floating objects:** ferns floated 0.35–0.44 m (their fronds started in mid-air); on slopes, rocks, bushes, some trees, stumps and props had a downhill edge in the air. Everything now stands on the lowest ground under its footprint (measured: nothing scattered more than 6 cm above it), and ferns grow from the ground with a small base. Facilities on the flat farm move by less than a centimetre.
- **The farmer's hat glowed like a lamp at night:** the farmer's own night light hung just above the hat; it now hangs higher.
- **Tapping into the well's open mouth missed it** (the tap went through to the ground behind); a tap anywhere on the well now counts.

### Save compatibility
- Schema 7 adds `wateringCan { water }` (0–10, checked on load). Farms from v1.1 (schema 6) and v1.0 (schema 5) load with a full can and everything else unchanged; tested with saves captured from the real v1.1 and v1.0 builds. App version 1.2.0.

### Tests and tools
- New unit tests for region previews, ground alignment, the camera, the sky, torch lights, pointing at the ground and the watering can; an integration test for the v1.1 → v1.2 migration; end-to-end tests for gate cards (desktop and phone sizes), building purposes, looking up (mouse and touch), a torch at night and noon, placing by click and drag (desktop) and by tap and drag (phone, with the bar's layout at four phone sizes), and the well (desktop and phone).
- Debug-only hooks for tests and visual checks: a free camera, instance positions, torch light state, the placement preview, world-to-screen positions, turning the camera toward a point, and the well.

## [1.1.0] — 2026-12-02 — v1.1 “Nature Interaction & Daily Life” (branch `feature/v1.1-nature-interaction`, not yet deployed)

Baseline: tag `v1.0` (app 0.5.2, schema 5). Modules were added one at a time.

### Second round (from the v1.1 improvement brief)
- **Hold to chop:** standing trees are chopped by holding E, the action button (touch) or the prompt (mouse). The farmer swings again and again; each swing lands one hit at its impact moment through the existing tree rules. Releasing, walking, opening a panel or the backpack, placing, auto-walking or leaving reach stops at once; a swing that hasn’t landed is lowered smoothly and does nothing. Landed hits are the saved progress, so holding again resumes. Felling happens exactly once and ends the hold. A ring around the action button and a bar under the prompt fill toward the next hit in time with the swing. A press too short to land a hit explains how to chop. Stump wood is still picked up with a press. No save change.
- **Sounds:** a synthesized woody knock for each axe hit and a swish for the sickle (clearing used the harvest chime before).
- **Walk-in farmhouse:** the stilt house now has walkable steps and veranda, a taller doorway and one room with a bed, pillow, batik blanket, chest, low table with an oil lamp and a water jug, and a woven mat. The roof and upper walls fade while the farmer is up on the house so the room can be seen. Floor heights, solid walls, a platform rim open only at the steps, and furniture colliders. Nobody walks under the house.
- **Sleeping in the bed** (replaces sleeping from the doorway): the bed’s prompt appears at the bed and only from inside the house. After confirming, the farmer walks to the bed’s side, sets the caping on the chest, lies down on the mattress under the blanket, night falls over the screen, the farm clock moves to 06:00 once through the shared step and the farm is saved, a see-through dawn screen shows the farmer still in bed, and then the farmer gets up beside the bed and control returns. Controls are inert throughout. The lying pose is visual only; the saved position is the spot beside the bed, so a reload never restores a farmer in bed. The 18:00–06:00 rule is re-checked when the night starts.
- **Interaction levels:** targets are either on the ground or up in the farmhouse; only those on the farmer’s level react, so the bed can’t be used through the floor and ground targets don’t react from the veranda.
- **Investigations** of torch lighting, camera pitch, floating objects, the well, region gates, building names, phone placement and the sky are recorded with root causes and proposals in `docs/DEVELOPMENT_ROADMAP.md`; none of those are changed in this release.

### Module 1: Tree cutting
- **Harvestable trees** with stable ids: a village woodlot south-west of the farm (sengon and teak), Sumatran pines in the highlands, and a few in the spice garden and orchard. Each species takes a set number of axe chops (sengon 3, pine 4, teak 5) and gives wood (3, 4, 6). Chop progress is kept.
- **Protected trees:** old banyans (beringin) refuse the axe with an explanation. **Decorative trees** remain scenery and are never interactive.
- **Axe** as tool 6 (key 6, toolbar, tool icon, model in the farmer’s hands, chop swing); like the hoe for tilling, chopping takes up the axe automatically.
- **Stumps** regrow on a timer (15, 25 and 40 minutes) once their wood is collected. If the backpack is full, the wood waits by the stump; nothing is ever lost.
- **Wood** (kayu) is a new material: backpack Materials group, barn (Store all includes materials), market (4 coins), and building: a log bench (4 wood) and a wooden fence (2 wood), paid with coins atomically from backpack then barn.
- Nothing can be built on tree spots. Decorative plants near interactive trees are no longer drawn, without changing the seeded layout of anything else. A tree whose spot is covered by a building placed in v1.0 stays absent, so older farms are never disturbed.
- XP: 1 per chop, 6 for felling.
- Save schema 6 (nature state), with migration tested on a real save written by v1.0.

### Module 2: Grass and weed clearing
- **Clearable weed patches**: alang-alang (cogon grass: tall pale blades with fluffy white seed heads; gives 2 fiber) and semak liar (wild scrub with small yellow flowers; gives 1 fiber and 1 compost). Nine in a meadow just south and east of the farm, two in each outer region. Short decorative grass is scenery and never clearable.
- **Sickle** as tool 7 (key 7, toolbar, model, low sweeping swing); clearing takes up the sickle automatically. One swing clears a patch.
- Rewards are given all at once, or not at all if the backpack can’t hold them; a cleared patch can’t be cleared again until it grows back (45 or 60 minutes). Cleared ground stays cleared after a reload.
- A standing patch blocks building on its spot; clearing it frees the ground (all other placement rules still apply).
- **Fiber** (serat) is a new material (barn, market at 2 coins) and builds a **scarecrow** (orang-orangan sawah) with wood.
- XP: 2 per patch cleared. Decorative plants near patches are no longer drawn, so patches read clearly (seeded layout of everything else unchanged).

### Module 3: Sleeping (first round; the bed moved inside the house in the second round above)
- **Go to bed** at the farmhouse door (the bed was inside a house without a walkable interior at the time). A confirmation shows the time now, the wake time and how long you’ll sleep, with **Stay up** to cancel and **Sleep** to confirm.
- Sleeping moves the farm’s clock forward to exactly 06:00 (configurable `WAKE_HOUR`) and runs the shared simulation step once: worker rounds, animal houses, production queues, order board and daily tasks. Crops, weather, rain watering and daylight follow because they are computed from the clock. The farm is then saved and a dawn wake-up screen summarises what finished overnight; tap (or wait) to continue.
- Optional, no energy system, nothing is lost or harmed. Bed is available from 18:00 to 06:00 (configurable `BEDTIME_HOUR`), so one sleep skips at most 12 game hours, once per game night; this stops sleep from becoming an unlimited fast-forward of the economy. The rule is enforced by the sleep logic, not only the interface.
- Note: game time runs at one game hour per real minute, so a night’s sleep moves the farm clock 8 to 12 real minutes; crops that take longer keep growing afterwards.
- The catch-up used by live play, returning after time away and sleeping is now one pure function (`advanceSimulation`), tested to be idempotent and to give the same result in one jump as in small steps.

### Module 4: Interface
- Axe and sickle are quick tools in the toolbar (keys 6 and 7 on desktop); trees, stumps, weed patches and the farmhouse door each get their own prompt, with the reason shown when something can’t be done (protected tree, stump regrowing, too early for bed).
- **Phone toolbar fit:** with seven tools the toolbar was 414 px wide and, on phones narrower than about 780 px in landscape (for example 667×375), slid under the joystick. On touch screens it now sits in the gap between the joystick and the action button, and the tool buttons shrink (to no less than 36 px) instead of overlapping. Where a button gets too narrow for its name (phones below about 720 px wide), it shows the icon only rather than a cut-off name like “C…”; the name stays available to screen readers and the action button still spells out each step. Where there is room, phone tools are 56 px so “Compost” is no longer cut off. The empty part of the strip passes touches through to the joystick area. Checked by a browser test at four phone sizes (overlap, sizes, and no cut-off names), which fails on the old layout.

- **Toasts over open panels** (found by GitHub CI): up to three toasts can stack far enough down a 360 px-tall phone screen to cover a panel's tabs, and they took the tap. While a panel or the backpack is open, toasts now stay visible but let taps through to the panel. The journal scrolling test checks this (it fails without the fix) and now waits for the panel to finish opening before tapping a tab.

### Module 5: Save compatibility
- Schema 6 adds `nature` (trees and weed patches) and `clockOffsetMs`; schema 5 saves migrate with empty nature state and no offset. Verified on a save captured from the v1.0 build. App version 1.1.0.

### Tests
- Two end-to-end tests that expect a “Water” step (desktop farming loop, phone touch farming) silently assumed dry weather; since Phase 4 rain waters crops, so they failed whenever it rained at test time (about 16% of the time). They now move the farm to the next dry spell through the game clock first. Checked by starting a farm during rain.

### Groundwork for Module 3 (sleeping)
- Each farm’s clock can run ahead of the device clock by a saved, forward-only offset (`clockOffsetMs`, schema 6). Game time is the device clock plus the offset and still never goes backwards; switching farms re-bases the clock. A single routine moves farm time forward and runs the normal catch-up (workers, production, animals, orders, daily tasks); crops, weather and daylight follow from the clock.
- End-to-end tests now skip time through the game’s own clock (in play, behind the debug flag; or in the save, for time passing while closed) instead of shifting the browser’s clock. Three tests that shifted the browser clock had failed intermittently late in long runs; with this change the full suite passes and runs about 25% faster. The workers test still uses a real device-clock jump.

## [0.5.2] — 2026-12-01 — Scrollable panels on phones (from mobile testing)

### Fixed
- **Panels could run past the screen or clip their last lines on phones** (Backpack, Journal, Market Stall, Corn Mill and other buildings, Order Board, Settings). Dialogs scrolled as one block, header included, and the backpack had no inner scroll area. Every panel now keeps its header and Close button fixed and scrolls only its body, vertically, and only when the content is taller than the space.
- Scroll areas use `touch-action: pan-y` for one-finger scrolling and `overscroll-behavior: contain` so scrolling never chains to the page. Touches and the mouse wheel inside a panel never reach the 3D view.

- **Keyboard focus jumped back to the first button** several times a second inside panels that update live (for example a building with a job running). The dialog re-ran its setup on every render; it now runs once per opening.

### Added
- Read-only diagnostics for automated tests (camera angle and zoom, farmer position), enabled only with `?debug` or localStorage `kebun-debug` = `1`.

### Tests
- End-to-end, phone landscape with real one-finger touch drags: Backpack to its last line, Journal through its cards (then Claim on the last), Market Stall with 12 items (then Sell on the last row), Corn Mill with queue, goods, recipes and upgrade (then Upgrade), Order Board; headers and Close buttons stay in place and on screen; camera and farmer unchanged.
- End-to-end, desktop: the mouse wheel scrolls a long panel without zooming the camera; a panel whose content fits has no scrollbar.
- End-to-end, desktop: keyboard focus stays on the chosen button in a live-updating panel; gameplay keys work immediately after closing a panel, five rounds in a row.
- The new tests fail against the previous layout and dialog, so they detect the original problems.
- The livestock test now opens the backpack from the HUD; it had failed intermittently only inside the full suite, while 14 isolated reproductions of closing a panel and pressing B all worked. The dedicated keyboard test above guards that behaviour.

## [0.5.1] — 2026-12-01 — Quest claim button fix (from mobile testing)

### Fixed
- **Claim buttons on unfinished quests looked active.** They were already disabled and the reward handler already refused unfinished or repeated claims, but a disabled primary button kept its turmeric fill at half opacity, which on a dark card read as tappable. Disabled primary buttons are now hollow, dashed and muted everywhere (also Deliver, Open the gate and others).
- Quest cards now show three distinct states: a locked Claim while unfinished (with progress in its accessible label), an active Claim when finished, and a green ✓ Claimed badge afterwards.
- One Claim button now sends at most one request per quest state, so rapid taps no longer produce “Already claimed” warnings. Rewards were never paid twice; the handler re-checks completion and the claimed flag on every attempt.

### Tests
- Unit: claims at 0/1 and 4/8 refused, completed claim paid once, second claim refused, 25 rapid attempts pay once, progress past the target can’t re-pay, main and side quests validate completion.
- Integration: a claimed task stays claimed after save and reload and can’t be claimed again.
- End-to-end (desktop and phone, dark mode): locked buttons disabled and visibly different, forced taps pay nothing, five instant taps pay once, claimed state and coins survive a reload.
- Stabilized two existing end-to-end tests that pressed keys before play had resumed or before a panel had closed.

## [0.5.0] — 2026-12-01 — Phase 5: Polishing & Deployment

### Added
- **Progressive Web App:** web app manifest, icons (including maskable and Apple touch), and a service worker generated at build time from the exact list of built files. The app shell and all assets are cached on the first visit; the game then opens and plays fully offline (tested). Hashed assets are served cache-first; the page is network-first with the cached shell as fallback.
- **Update handling:** new versions download in the background and wait; a banner offers “Update now”, which saves the farm before switching and reloading. Old caches are removed.
- **Install:** “Install app” on the title screen where the browser offers it; “Ready to play offline” once cached.
- **Save recovery:** export the farm to a save file from Settings (title screen or pause); import a save file from the title screen with a confirmation showing its level, coins and date. Imports go through the same integrity check, migration and validation as normal loads, and the replaced farm is kept as the backup.
- **Performance:** adaptive render resolution in Auto quality (steps down below 30 fps, back up after sustained smooth play); transforms of static objects frozen; vegetation sway at 30 Hz; outer-region plants skipped when far away; terrain grid trimmed. Optional on-screen performance stats (fps, draw calls, triangles, resolution).
- **Balance model** (`src/balance/analysis.ts`) with tests and a generated report (`docs/BALANCE.md`).
- **Repository preparation:** GitHub Actions CI, `.nvmrc`, `.editorconfig`, `.gitattributes`, `vercel.json`, `docs/DEPLOYMENT.md`.
- Version shown in About.

### Changed
- **Steeper XP curve** (level 5 at 500 XP, level 9 at 1,800, level 20 at 9,025): the old curve let an engaged player reach level 9 in about 40 minutes. Saves migrate to schema v5 keeping each player’s level and progress within it.
- **Animal products pay more** (egg 16, duck egg 30, goat milk 48): animals previously earned only 6 coins over their feed.
- **Audio:** effect sounds now go straight to the master volume instead of through the nature-sounds volume, so turning nature down no longer silences feedback; effect levels evened out.

## [0.4.0] — 2026-12-01 — Phase 4: Advanced Gameplay

### Added
- **Building and decorating** on a 1 m grid from a hammer menu (Animals, Decor, Paths & fences): live green/red preview in front of the farmer, rotate with R or the Turn button, place with E or Place. Placement is refused on the field, buildings, plots, the pond, forage spots, villagers’ spots, trees, steep ground, the roads to the regions, the world edge and locked regions, with the reason shown. Placed items can be moved or put away and placed again for free.
- **Livestock:** chicken coop (eggs, eats corn), duck pen (duck eggs, sweet potato) and goat shed (goat milk, cassava). Buy animals, feed them from the backpack or barn, collect into the backpack or barn. One product per feeding, from timestamps, offline too; a full house keeps the product waiting. Houses upgrade to hold more animals and goods. Animals wander their pens.
- **Decorations:** obor (bamboo torch) and lampion (lantern post), which glow after dark, flower bed, bamboo bench, penjor pole, saung; stone paths and bamboo fences.
- **Day and night:** a 24-minute game day with a moving sun, sky gradients from dawn to dusk, stars, a warm lantern light around the farmer after dark, and villagers heading home at night. HUD chip shows the time and weather.
- **Weather:** sun, clouds and rain per 8-minute slot, decided by the clock so every reload and offline catch-up agrees; the highlands are wetter. Rain waters crops that are still growing (shown as wet soil and “Watered by rain”). Rain streaks, darker skies and shorter view distance while it rains.
- **Environmental audio**, synthesized live with WebAudio (no audio files): birdsong by day, crickets at night, rain and wind, plus small harvest, coin and placement sounds. Mute and volume settings.
- **Upgrades:** bigger backpack (12 → 16 → 20 → 24 slots) from the barn; production buildings get faster with each level (a queued job keeps the time it was queued with); animal houses hold more.
- Save schema v4 with migration from v3; validation re-checks every placed structure for overlaps and rules.
- 245 unit and integration tests (was 208); 22 end-to-end tests (was 18).

### Fixed during Phase 4 verification
- A “too wet” rule treated ordinary low ground as the pond and blocked building on much of the farm.
- Save validation accepted production jobs faster than any building level allows.
- A freshly placed building was exactly at the edge of interaction reach.
- Placed structures had no action prompt.
- On phones the save indicator was hidden along with the region name.

## [0.3.0] — 2026-11-30 — Phase 3: World & Progression

### Added
- **XP and levels 1–20.** XP comes from tilling, planting, watering, harvesting (more for longer crops), composting, selling, collecting products, delivering orders, foraging, discoveries, hiring, building and opening regions. Each level pays coins once and unlocks crops, region gates or worker places; the next unlock is always shown in the journal.
- **Three new regions** on their own plateaus beyond the hills, reached through passes with bamboo gates: Highland Plantation (level 5, 500 coins), Spice Garden (level 7, 1,000 coins) and Fruit Orchard (level 9, 1,600 coins). Each has field plots and/or tree slots, its own vegetation (terraced tea and cemara; jungle canopy and ferns; fruit trees and salak) and its own villager.
- **Tree slots** in the lowland and the outer regions for banana, mango, coconut, cacao, cloves, nutmeg, rambutan, mangosteen and durian, with tree and palm models for every growth stage. Crops only grow in their regions and plot types.
- **Rare varieties** (Nanas Madu, Kopi Gayo, Jahe Merah), found only by exploring; never sold or requested.
- **Quests:** a 16-step main story from Pak Darto, 11 side quests from five villagers (accept, drop without penalty, hand over items), and three daily tasks that change at local midnight with no streaks or penalties. Every reward can be claimed exactly once.
- **Villagers:** Bu Sari (market trader), Pak Darto (village head), Pak Budi (miller), Mbok Ijah and Kang Asep (side quests), Bu Ratna (walks the village), Pak Made, Pak Wayan and Ci Mei in the outer regions. They turn to greet you; talking opens their dialog, quests or shop.
- **Exploration:** eight hidden places with one-time rewards and five forage patches that regrow on a timer.
- **Workers** (from level 3, up to four by level 12) hired once at the new worker hut: field workers water, harvest into the barn and replant from barn seeds; production workers collect into the barn and keep a recipe going with barn ingredients; the warehouse assistant sells barn stock above a chosen amount. Three training levels. Work rounds run from timestamps in time order, offline too, each exactly once; they pause when the barn is full and never touch the backpack. Hired workers appear in the world at their jobs.
- New recipes: banana chips (keripik pisang) and ginger drink (wedang jahe).
- HUD: level badge with XP bar, current region name, journal button with a badge for claimable rewards, main quest tracker. Journal panel (main, side, daily, places), gate panel with visible requirements, villager dialog, worker hut panel.
- Save schema v3 with migration from v2: new regions’ plots added, and work already done counts as XP.
- 208 unit and integration tests (was 147); 18 end-to-end tests (was 12).

### Changed
- Crops rebalanced so each region’s crops unlock at or after the region’s level; shop and orders follow level and opened regions.
- The world grew from 180 m to 340 m across, with the backdrop volcano moved further out.

### Fixed
- The camera could end up inside a nearby building when a wall stood behind the player; occlusion now starts from the farmer’s head and slides the camera toward the shoulder.
- Progress made while the game was closed is now saved immediately on Continue.

## [0.2.0] — 2026-11-30 — Phase 2: Economy & Management

### Added
- Coins (start with 60) shown in the HUD and every facility panel, with a kepeng coin icon.
- **Barn (lumbung)**: main farm storage, 16 slots, upgradable to 24, 32 and 40 with coins. Move one or all of an item either way, or store all harvest in one tap (seeds and compost stay in the backpack).
- **Market stall (warung)**: sell produce and products from the backpack and barn; buy seeds of growable crops and compost.
- **Order board**: three requests from villagers at a time, paying about 40% more than the market. Orders only ask for crops the player can grow and products of buildings they own. Delivering takes from the backpack first, then the barn. Setting an order aside is free; a replacement arrives in a minute.
- **Production**: corn mill (owned from the start: corn flour, chili powder) and sambal kitchen (built for 150 coins: sambal tomat, saus tomat, marning jagung). Recipes, times, queues, storage limits and upgrade costs are data in `config/production.ts`.
- Production queues run from timestamps, continue while the game is closed, and pause when production storage is full without losing anything; collecting resumes them. Each job completes exactly once.
- Facility upgrades (more queue slots and storage) that keep queued jobs and stored goods.
- Atomic multi-storage ledger (`inventory/ledger.ts`): item changes across backpack, barn and building storages plus coins succeed together or not at all.
- Five new procedural buildings with colliders: lumbung with saddle roof, striped warung, order board, corn mill with a millstone that turns while working, open-air kitchen with steam while cooking, and a pegged-out building site before the kitchen is built. Gold sparkles mark buildings with goods to collect and a board with an order ready to deliver.
- Status cards for facilities (barn fill, production progress, paused state, ready goods).
- Welcome-back summary of production finished while away.
- Tutorial steps for storing in the barn and selling at the market (nine steps in total).
- Save schema v2 with an automatic migration from Phase 1 saves; validation of coins, barn, buildings, queues and orders (forged capacities and duplicate job ids are rejected).
- 147 unit and integration tests (was 94); 12 end-to-end tests (was 7).

### Changed
- Item and plot changes still save immediately; economy actions and finished production also save immediately.
- Facility panels pause player movement while open and hide the action prompt behind them. Toasts appear above dialogs.

## [0.1.0] — 2026-11-30 — Phase 1: Playable Farming Foundation

### Added
- Project initialized from scratch with the Vite React + TypeScript template (create-vite 9.3.4), strict TypeScript, Vitest, Playwright and oxlint. Dependencies pinned to exact versions published at least two weeks before installation.
- Three.js renderer with sky dome, fog, hemisphere and sun lighting, follow-the-player shadows and High / Balanced / Low quality profiles.
- Tropical Lowland world: rolling terrain with a flat farm clearing, pond, distant volcano and hills, rumah panggung (stilt house) with a two-tier roof, well, fenced 4×3 field, seed crate, compost bin, gate sign, instanced coconut palms, banana plants, bamboo, flowering shrubs, rocks and grass with gentle sway, drifting clouds.
- Farmer character in a caping hat with procedural walk, idle and tool animations, collision against buildings, trees and fences.
- Hybrid camera: follows, orbits on drag or swipe, zooms on wheel or pinch, looks slightly ahead of the farmer, pulls in when the house blocks the view.
- Unified input for keyboard, mouse and touch, floating virtual joystick, contextual action button.
- Interaction system: proximity and facing-based focus, tap or click to select, auto-walk to distant targets with stuck detection, manual movement cancels auto-walk.
- Farming: till, plant, water, compost, harvest; hybrid tool system (Auto recommends; manual tools apply when valid); five visual growth stages per crop; real-time growth from timestamps, including while the game is closed.
- Data-driven catalog of 24 plants across four categories and four regions (oil palm excluded and guarded by a test).
- Backpack inventory with stacking, capacity and atomic all-or-nothing transactions.
- Seed crate (free seeds when nearly out) and compost bin (4 produce → 1 compost).
- IndexedDB saves: immediate save on item and plot changes, periodic save for movement, backup slot written in the same transaction, checksums, validation before write and after read, schema versioning with migrations, recovery from a damaged main save, device clock rollback protection.
- Title screen over the live 3D farm with Continue, New game (with confirmation), Settings and About; pause menu; settings for graphics quality, camera speed and vertical inversion.
- Seven-step interactive tutorial, skippable and replayable from the pause menu.
- Rotate-device message for phones in portrait.
- 94 unit and integration tests; 7 end-to-end tests across desktop and phone-landscape emulation.

### Fixed during Phase 1 verification
- New game and Continue crashed because menu buttons passed unbound methods.
- Key presses during an animation were dropped; one interaction is now queued.
- The game clock captured the original `Date.now`, ignoring time changes made by the browser or tests.
- A harvest made in the last 1.5 seconds before closing the tab could be lost; item and plot changes now save immediately.
- The farmer blocked the view of the plot being worked; the camera now looks ahead.
- Flowering shrubs were tinted brown; petal colours are now baked per variant.
- The plot card showed through the open backpack panel.
