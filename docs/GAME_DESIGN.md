# Game Design

Status legend: **Built** means implemented and covered by tests in Phase 1. **Planned** means designed but not yet implemented, with the phase it belongs to.

## Identity

Kebun Nusantara (“Archipelago Garden”) is a cozy single-player 3D farming game on an Indonesian tropical plantation. Stylized low-poly visuals, a semi-open world of connected regions, landscape-first on desktop and mobile. It borrows gameplay principles from casual farming games (real-time growth, gentle progression, orders and production) but has its own characters, art, UI and world. Farming is always the centre; everything else supports it.

Visual signatures: the farmer’s woven caping hat, a rumah panggung stilt house with a two-tier roof, coconut palms, banana groves, bamboo, and a volcano on the horizon. UI palette: daun (leaf green), santan (coconut cream), kunyit (turmeric) and tanah (earth brown), set in Plus Jakarta Sans, a typeface drawn in Jakarta.

Oil palm is excluded from the game entirely.

## Core loop (Built)

1. Till a wild plot with the hoe.
2. Choose the seeds and sow them (corn, chili or tomato to start): since v1.12 three holes, one press each while the swinging seed is over its hole. Since v1.13 the seed swings slower (2.1 s there and back) and a seed pressed beside its hole is lost (one seed fewer) while the hole waits for another; the plot is planted when all three holes are filled, with a 12% head start if no seed was lost, 5% if one was.
3. Optionally water it and add compost for a bigger, better harvest.
4. The crop grows through five visible stages in real time, including while the game is closed.
5. Harvest when it sparkles: produce plus seeds go to the backpack.
6. Turn spare produce into compost; replant.
7. (v1.12) Make goods by hand in a workshop, serve the buyers at the market stall, and spend the coins on seeds, workshops and new regions: grow, make, sell, expand.

### Casual rules (Built)
- Crops never die or wilt, however long the player is away.
- Watering and compost are optional bonuses: each adds 1 produce and makes the crop grow faster for its whole growth: watering 35% (v1.9.1; 15% in v1.8), compost 15%, both together half the time (corn: 60 s, 39 s watered, 30 s with both). Neither stacks: one watering and one compost per crop. Rain and the paddies' water count as watering.
- The watering can holds 10 waterings (v1.2), shown on the Water tool as a number and a water line (red at 0). Each watering by hand uses one; rain and hired workers don't. An empty can refuses to water and says where the well is; the well by the farmhouse fills it to the brim (the bucket goes down and comes up full while the farmer holds out the can). A new farm, and every farm updated from v1.1 or earlier, starts with a full can.
- Harvest quality: normal (no care), good (one kind of care), premium (both). Quality is announced at harvest and its reward is the extra produce. Items are not split into quality grades, which keeps storage simple; that can be revisited during Phase 5 balancing.
- A full backpack blocks a harvest but the crop stays ready in the field. Nothing is ever deleted silently.
- Every harvest returns at least one seed, and the seed crate gives 3 free corn seeds whenever the player holds fewer than 3 seeds in total, so farming can never stall.

### Hybrid tool system (Built)
Tools: Auto, Hoe, Seeds, Watering can, Compost (and since v1.1 Axe, Sickle). With Auto selected the contextual action is always the recommended next step for the focused plot; with an empty can, Auto adds compost first (if the player has any) and then asks for water again. A manually selected tool is used when it makes sense for that plot; otherwise the recommended action is offered instead, so the player is never blocked by a wrong tool.

## Economy (Built in Phase 2)

Coins are the currency. The player starts with 60. The shop sells seeds and saplings for crops unlocked by the player’s level in regions they have opened; orders ask only for those crops and the products of owned buildings.

### Storage
| Storage | Holds | Capacity |
| --- | --- | --- |
| Backpack | What the farmer carries | 12 slots |
| Barn (lumbung) | Main farm storage | 16 slots; upgrades to 24 (120 coins), 32 (300), 40 (600) |
| Production storage | Finished goods waiting at each building | 6 items; 10 and 15 after upgrades |

Rules: items stack (50 produce, 30 seeds, products and compost per stack); full storage refuses additions with a message and never deletes anything; upgrades keep existing contents.

### Market stall (warung)
Since v1.12 the player sells by hand. Since v1.14 the stall stands on the market square by the west gapura, buyers are people who walk up to it and wait in line (see "A market with people" below), and seeds are sold at the seed kiosk across the square. Two tabs (three until v1.14):
- **Serve buyers.** Buyers come one at a time (Mbak Ayu, Kang Ujang, Nek Siti…; since v1.14 none has a villager's name), each asking for 1–5 of a harvest, fish or product the player has (1–2 of a product; the day's wanted item three times as often). The player taps the crate of what was asked for once per piece, onto the scale, and taps **Hand over**. The buyer offers 80–92% of the day's price and would pay up to 100–132% of it: **Ask for more** raises the offer by a tenth of the day's price while there is room; the buyer's face shows whether there is (pleased: yes; unsure: no). Asked too much once, the buyer is cross and keeps the offer; twice, they walk off. A buyer waits 32 seconds (a wrong pick costs 4); served within 14 seconds they tip 10%. The next buyer comes 1.2 seconds later; **Not today** sends one away. Since v1.13, once 8 pieces have been sold, some buyers are of another kind, named under their face: **In a hurry** (18 s, wants one or two, tips 30% within 11 s, walks off at the first refusal), **Loves to haggle** (opens at 62–72% of the day's price but would pay 105–130%, takes three refusals, never tips), **Buys in bulk** (5–10 pieces of something the player has plenty of, or 3–4 products; 48 s; a 15% bonus for the whole lot instead of a tip). About two buyers in five are ordinary; the tutorial's buyer always is.
- **Tengkulak.** The middleman buys any amount of anything sellable at once, at 70% of the day's price (rounded down, at least 1): quick, and cheaper.
- **Buy** (until v1.14; since then the **seed kiosk**). Seeds and compost.
Sales take from the backpack first, then the barn (see “Market prices” below for the day's price). The shop (the seed kiosk since v1.14) sells seeds of growable crops (half the crop’s price, at least 2 coins) and compost (10 coins). Seeds are never bought back, so seeds can’t be farmed for coins.

### Order board
Three orders from villagers (Bu Sari, Pak Budi, Warung Mbok Ijah and others), each for one to three items. Rewards are 1.4× market value plus 5 coins. A delivered order is replaced after 30 seconds; one set aside after 60 seconds. There is no penalty and no streak. Orders never ask for anything the player can’t make yet.

### Production
| Building | Cost | Recipe | Ingredients | Time | Sells for |
| --- | --- | --- | --- | --- | --- |
| Mill (penggilingan; the corn mill until v1.4) | Owned | Milled rice (beras) | 5 gabah | 1 min 30 s | 13 each, 3 made |
| | | Corn flour (tepung jagung) | 3 corn | 1 min | 26 |
| | | Chili powder (bubuk cabai) | 3 chili | 1 min 20 s | 38 |
| Sambal kitchen (dapur sambal) | 150 coins | Tomato sambal (sambal tomat) | 2 chili, 2 tomato | 2 min | 65 |
| | | Tomato sauce (saus tomat) | 3 tomato | 1 min 30 s | 48 |
| | | Spiced corn crisps (marning jagung) | 3 corn, 1 chili | 1 min 40 s | 42 |

Every product is worth more than its ingredients. Since v1.12 a recipe is **made by hand**: a short task (5–8 seconds) that depends on the recipe, then the batch is in the backpack (or the barn) at once; a great job makes one extra. Since v1.13 every third great batch in a row (by hand, any recipe) makes one more again (a perfect streak, shown as three dots under the result; anything less starts it again). Or it is **queued** as before and the building makes it in the time above, with no bonus. Levels: 2/3/4 queue slots and 6/10/15 storage; upgrades cost 100 then 250 (mill) and 200 then 400 (kitchen). Ingredients are taken when a job is queued or the hand task is done.

| Task | How | Recipes |
| --- | --- | --- |
| Pound in the lesung | The pestle rises and falls; tap (E, Space) while it is at the top. Five pounds; each miss counts against the job, taps in quick succession are ignored. | Milled rice, wedang jahe, ground coffee, Gayo coffee, spice mix |
| Turn the millstone | Go round the stone with a finger or the mouse, three turns, at a steady pace (0.3–1.6 turns a second; faster spills). | Corn flour, chili powder, strawberry jam, es buah, durian dodol |
| Grind on the cobek | Swipe from one side of the cobek to the other and back (← and → on a keyboard), eight strokes in an easy rhythm (0.26–1 s each). | Tomato sambal, jamu |
| Keep the fire right | Hold to fan the fire (it flares unevenly), let go to let it settle; the pan cooks while the heat is in the green band (3.6 s), too hot burns. | Tomato sauce, marning, banana chips, dried tea, cured vanilla, candied salak |

A score of 0.8 or more is great (one extra), 0.5 or more good, less rough; every job makes its batch. Production runs while the game is closed and pauses when storage is full until the player collects. The products of the brief (mango juice, chocolate, packaged coffee, banana chips, coconut products, ginger drink) need crops and buildings from later regions and arrive with them.

## Progression (Built in Phase 3)

### Levels
Levels 1–20, derived from total XP. Level 2 needs 50 XP and each step needs 50 more than the last (level 5 at 500, level 9 at 1,800, level 20 at 9,025). Every level pays 15 × level coins once. Pacing is checked against a model in docs/BALANCE.md.

| Level | Unlocks |
| --- | --- |
| 2 | Sweet potato |
| 3 | Cassava, pineapple, hiring workers |
| 4 | Banana saplings |
| 5 | Highland Plantation gate, strawberry, tea |
| 6 | Mango, coconut, coffee, a second worker |
| 7 | Spice Garden gate, lemongrass, ginger, turmeric |
| 8 | Cacao, pepper |
| 9 | Fruit Orchard gate, vanilla, cloves, salak, rambutan, a third worker |
| 10 | Nutmeg, mangosteen |
| 11 | Durian |
| 12 | A fourth worker |

XP sources: till, plant, water, compost (1 each; compost bin 2), harvest (2–40 by crop length), selling (1 per 20 coins), collected products (3 each), orders (1 per 6 coins of reward), foraging (3), discoveries (25–50), building (30), hiring (10), opening a region (40), quest rewards.

### Regions
| Region | Gate | Plots | Crops |
| --- | --- | --- | --- |
| Tropical Lowland | Start | 12 field, 4 tree slots | Corn, chili, tomato, sweet potato, cassava, pineapple; banana, mango, coconut, cacao |
| Highland Plantation (north) | Level 5, 500 coins | 6 field | Strawberry, tea, coffee |
| Spice Garden (west) | Level 7, 1,000 coins | 4 field, 2 tree slots | Lemongrass, ginger, turmeric, pepper, vanilla; cloves, nutmeg |
| Fruit Orchard (east) | Level 9, 1,600 coins | 2 field, 4 tree slots | Salak; rambutan, mangosteen, durian |

Each gate carries a sign with its region's name (v1.2). Walking up to a gate shows an info card with the region, what grows there, what can be gathered (wood, fiber, forage) and the level and coin requirements, each ticked or crossed against the player's own; on short phone screens the card keeps the name and requirements and the rest is one tap away in the gate panel.

### Quests
Main quests (16) tell the story of the farm becoming part of the village, from the first harvest to the king of fruits. Each needs only what earlier steps and levels unlock. Side quests (11) come from Mbok Ijah, Kang Asep, Pak Made, Pak Wayan and Ci Mei; up to three at once, dropped at no cost, and “bring” quests take the items when claimed. Three daily tasks are picked for each local date from seven possibilities that all work in the starting farm; unfinished ones simply disappear at midnight. Rewards: coins, XP and sometimes seeds; item rewards go to the backpack or, if full, the barn.

### Exploration
Eight hidden places (one-time rewards; three hold the only rare seeds) and five forage patches that regrow in 10–15 minutes. Exploration is never needed for basic farming.

### Workers
| Kind | Cost | Job |
| --- | --- | --- |
| Field worker | 120 | One region’s plots: harvest into the barn, replant with barn seeds (toggle), water |
| Production worker | 150 | One building: collect into the barn, keep a chosen recipe going with barn ingredients |
| Warehouse assistant | 100 | Sell barn produce and products above a keep amount (10, 20, 50 or 100) |

Levels 1–3: a round every 90, 60 or 40 seconds with 2, 3 or 4 tasks; training costs 150 then 300. One-time hiring cost, no wages, and the player can still do every job by hand.

## Advanced gameplay (Built in Phase 4)

### Building
Placeables on a 1 m grid, rotatable in quarter turns. Fixed farm buildings (house, barn, market, mill, kitchen, worker hut) stay where they are and carry a name plaque (v1.2); facing one shows its name and purpose in the info card.

Placing (v1.2): the preview starts in front of the farmer. A tap or click on the ground puts it there, and it stays while the farmer walks; pressing on the preview and dragging slides it over the ground (a drag anywhere else still turns the camera, two fingers still zoom). Taps more than 25 m from the farmer are refused. E or Place confirms. On phones the placement bar sits bottom right, clear of the joystick and the farmer. Since v1.3, on phones a finger dragged anywhere on the view (not on the joystick) moves the building as if the finger were on it, the joystick keeps walking the farmer, and two fingers turn and zoom the camera.

| Item | Size | Cost | Level |
| --- | --- | --- | --- |
| Chicken coop (kandang ayam) | 3×3 | 120 | 2 |
| Duck pen (kandang bebek) | 4×3 | 180 | 4 |
| Goat shed (kandang kambing) | 4×4 | 260 | 6 |
| Obor torch | 1×1 | 25 | 1 |
| Flower bed | 2×1 | 30 | 1 |
| Bamboo bench | 2×1 | 35 | 1 |
| Lampion lantern | 1×1 | 40 | 2 |
| Penjor | 1×1 | 30 | 2 |
| Saung | 3×3 | 150 | 3 |
| Stone path (walkable) | 1×1 | 5 | 1 |
| Bamboo fence | 2×1 | 8 | 1 |

### Livestock
| Animal | Price | Eats | Produces | Time | Sells for |
| --- | --- | --- | --- | --- | --- |
| Chicken (ayam kampung) | 60 | 1 corn | Egg | 3 min | 16 |
| Duck (bebek) | 90 | 1 sweet potato | Duck egg | 5 min | 30 |
| Goat (kambing) | 150 | 1 cassava | Goat milk | 8 min | 48 |

Houses hold 3/5/8 chickens or ducks and 2/4/6 goats by level, and 8/12/18 (goats 6/10/14) finished goods. Animals never get sick or die; unfed animals simply wait.

### Day, night and weather
A game day lasts 24 real minutes (one real minute is one game hour): morning 05:17–11:17, afternoon to 17:17, evening to 20:10, then night. Nights are dark blue but readable and the farmer carries a warm light. The sun rises in the east at 06:00, crosses the sky and sets in the west at 18:00; the moon follows the opposite arc at night, among the stars (v1.2). Both fade behind clouds and rain. Torches and lanterns light their surroundings at night (v1.2): the nearest few cast real light (4 on High quality, 2 on Balanced, 1 on Low), and every flame has a halo and a soft pool of light on the ground. Weather changes every 8 minutes; rain chance per slot is 16% in the lowland, 28% in the highlands, 22% in the spice garden and 14% in the orchard. Rain waters every growing crop in its region; it never harms crops. Since v1.4 the season changes the odds (see below).

### Sound
Synthesized ambience follows time and weather: birds by day (quieter when cloudy, almost silent in rain), crickets at night, rain, and wind. Mute, master volume and nature volume in Settings.

Mix (peak gain before the master volume): rain 0.22 (band-limited, so perceived as a soft bed), wind 0.06, bird notes 0.05, crickets 0.018; effects 0.07–0.12 on their own bus, about 6–8 dB above the birds so feedback stays clear. The nature-sounds slider affects only ambience. Levels were set from these numbers and the mix logic is unit-tested; they have not been tuned by ear on real speakers.

### Upgrades
Backpack 12/16/20/24 slots (150, 400, 800 coins). Production buildings: level 2 is 15% faster, level 3 30% faster, for jobs queued after the upgrade. Animal houses: more animals and storage.

## Nature and daily life (v1.1)

### Trees
| Tree | Where | Chops | Wood | Regrows |
| --- | --- | --- | --- | --- |
| Sengon | Village woodlot south-west of the farm; spice garden; orchard | 3 | 3 | 15 min |
| Teak (jati) | Woodlot; spice garden; orchard | 5 | 6 | 40 min |
| Sumatran pine (tusam) | Highland Plantation | 4 | 4 | 25 min |
| Banyan (beringin) | Village; spice garden | Protected: never cut | — | — |

Every other tree is decorative scenery and not interactive. **Chopping is press-and-hold**: hold E, the action button (touch) or the prompt (mouse) and the farmer swings again and again; each swing lands one hit (a woody knock) at the moment the blade meets the trunk. A ring around the action button (or a bar under the desktop prompt) fills toward the next hit in time with the swing. Letting go, walking, opening a panel or the backpack, or moving out of reach stops at once; a swing that hasn't landed does nothing, and the hits already landed are kept (the prompt shows them, e.g. 1/3), so holding again carries on. The last hit fells the tree, exactly once, and leaves a stump. A press too short to land a hit explains how to chop. Wood goes to the backpack; whatever doesn’t fit waits by the stump until collected (a press picks it up). A stump grows back once its wood is collected and the time has passed. Tree spots can’t be built on.

### Weeds
| Weed | Gives | Regrows |
| --- | --- | --- |
| Alang-alang (cogon grass: tall pale blades, fluffy white seed heads) | 2 fiber | 45 min |
| Semak liar (wild scrub with yellow flowers) | 1 fiber, 1 compost | 60 min |

Nine patches grow in a meadow just south and east of the farm and two in each outer region. Short lawn grass and flowers are scenery and never clearable. One sickle swing clears a patch; rewards are all or nothing against backpack space. A standing patch blocks building on its spot; cleared ground is free to build on until it grows back.

### Materials and building
Wood (kayu) and fiber (serat) are materials: they appear under Materials in the backpack, go to the barn with Store all, and sell at the market (4 and 2 coins). New buildables use them: log bench (4 wood, 10 coins), wooden fence (2 wood, 2 coins) and scarecrow (3 fiber and 1 wood, 5 coins). Materials are taken from the backpack first, then the barn, together with the coins or not at all.

### Sleeping
The farmhouse (a rumah panggung on stilts) can be entered: up the steps, across the veranda and through the door into one room with a bed, a chest, a low table with an oil lamp and a woven mat. While the farmer is up on the house, the roof and the upper half of the walls fade so the room can be seen; walking back down the steps restores them. The house is solid from the ground (no walking under it) and its walls hold.

In the room, from 18:00 to 06:00, the bed offers “Sleep in bed” (only from inside the house; by day it says when bedtime starts). A confirmation shows the time now, the wake time and how long you’ll sleep, with Stay up and Sleep. On Sleep the farmer walks to the bed’s side, puts the caping on the chest, lies down on the mattress under the batik blanket, and night falls over the screen. The farm’s time moves to 06:00 and everything time-based catches up once: crops grow, rain still waters them, workers work, animals and buildings finish their jobs, the order board and daily tasks refresh. The farm is saved. A see-through dawn screen sums up what finished while the farmer is still in bed; tap it (or wait) and the farmer gets up beside the bed and play continues. Since v1.8 it says so on a pulsing line ("Tap anywhere to start the day"; with a keyboard "Click or press Enter to start the day"; Enter, Space and E work), and a bar under it runs down the 8 seconds until the farmer gets up by themself. Controls are paused throughout. Sleep is optional, there is no energy system, nothing is lost or harmed, and one sleep skips at most 12 game hours.

XP: 1 per chop, 6 per tree felled, 2 per weed patch cleared.

## Villagers' days (v1.6)

The lowland villagers live in the village beyond the farm and keep a day on the farm clock (one game hour is one real minute). They walk in along the roads in the morning and walk home between 17:00 and 19:30. Nothing about them is saved: after a load or a night's sleep everyone is where the hour has them.

| Villager | Their day |
| --- | --- |
| Bu Sari (trader) | 05:45 market stall, beside her counter (behind it in the rain), serving whoever comes to buy and taking Pak Budi's sacks; 11:30 lunch at the warung; back to the stall; 17:15 packs up; home 17:45 |
| Mbok Ijah | 05:15–19:30 cooks at her warung (stirs the wok; serves whoever sits down; talks with visitors) |
| Pak Darto (village head) | 06:30 rounds of the farm (four of: the field gate, the field from the east, the orchard, the paddies, the embung, the mill and kitchen, the barn; a different set each day); 10:30 waits by the farmhouse; 12:15 lunch; 13:00 by the farmhouse; 15:30 shops at the market; 16:15 a short round; home 17:30 |
| Kang Asep | 06:00 herds three goats round the east meadow (six grazing places, a different order each day); 12:00 lunch; 13:00 herding; home 17:00 |
| Bu Ratna | 06:15 sweeps the yard in front of the barn and market; 08:00 a walk; 09:30 shops (and carries a basket home); 10:15 chats at the warung; 12:15 lunch, then rests on the bench; 14:30 a walk; 16:30 chats at the warung; home 17:15 |
| Pak Budi (miller) | 06:00 ties sacks at the mill; 07:00–10:30 and 14:00–16:00 carries flour on his shoulder to Bu Sari; 11:15 lunch; home 17:15 |

- **Warung Mbok Ijah:** table with a glass case of gorengan, charcoal stove and wok, kerupuk tin, a long bench for three under a blue tarp. Three eat there at a time; a caping comes off to eat.
- **Chats:** two villagers who meet while walking or standing about may stop and talk for 6–10 seconds (a speech bubble over whoever is speaking), then not again for a while.
- **Rain:** those outdoors go under the market's awning (since v1.14: the fruit stall's umbrella on the market square) or onto the warung's bench, whichever is free and nearest; walking in the rain, a villager in a peci or kerudung holds a banana leaf over the head (a caping is a rain hat already). If every shelter is taken they carry on.
- **The farmer:** villagers stop and turn to the farmer within about 3 m; walkers carry on after a few seconds. The panel shows what they are doing and a line that fits the moment: their activity, the time of day, rain, the season, and the farm (crops or padi ready, a nearly full lumbung, the mill at work, the sambal kitchen, hired workers), mixed with their old sayings. A villager walking past doesn't take the prompt from a building or plot beside the farmer; tap them to talk. While they're gone home they can't be talked to; quests can still be claimed from the journal.
- **Finding the way:** villagers walk round anything solid, the player's buildings included, and plan again when something is put down in their way. With no way at all they wait, and move on only where the camera can't see it.
- **Workers:** out of the hut at 05:45, to the plots, or in through the door of the mill, kitchen or barn; lunch 12:00–12:45 sitting down with a bowl; lowland field workers carry a basket to the barn at 10:00 and 15:00; back to their place in the hut at 17:30. Workers sent to a far region walk out along its road. Workers with no job rest in the hut.
- The villagers of the other regions (Pak Made, Pak Wayan, Ci Mei) stay at their places and work there now and then.

## Walk-in buildings (v1.5)

The barn, the mill, the sambal kitchen (once built) and the worker hut can be entered like the farmhouse. From the spot in front of the door, E (or the action button) still opens the building's panel at once; inside, it opens from anywhere in the room. Inside, the roof and the upper half of the walls fade so the camera keeps the farmer in view.

| Building | What it looks like | What follows the game |
| --- | --- | --- |
| Lumbung (barn) | Raised on stilts with rat guards, porch and steps, plank walls, steep thatched roof; para-para along the back wall, sacks on the left, corn on the right wall, seed padi by the door | A gabah sack (brown) or beras sack (white) for every 5 stored, up to 12; a bunch of corn for every 3 ears, up to 8; a basket for each other kind of item, most plentiful first, fuller the more there is, up to 8 |
| Penggilingan (mill) | Plastered walls, clay-tile roof; huller with hopper, diesel engine and flywheel with a belt, platform scale, small corn and chili grinder, husk heap, bran basket | A sack by the hopper for each queued job; a sack by the outlet for each item waiting to be collected; while it runs the flywheel turns, the machines shake and the engine and huller can be heard within about 16 m |
| Dapur sambal (sambal kitchen) | Bamboo half walls, open above, thatched roof with a smoke vent; clay stove with wajan and pot, work table with cobek and ulekan, spice rack, water jar, firewood | Jars (sambal, marning, chips) and bottles (sauce, wedang jahe) on the rack for each item waiting; steam from the wajan and fire in the stove while cooking |
| Pondok pekerja (worker hut) | Low wooden floor, woven bamboo walls, thatched roof; two bale-bale, a floor mat, kendi, hoes and caping, task board, bench outside | Hired workers with no job lie resting on the bale-bale or the mat; workers at the mill, kitchen or barn work inside their building |
| Rumah (farmhouse) | The bed's corner (chest at its foot), a pawon with stove, kettle, rice pot, dish rack and water jar, a ruang tamu with rattan chairs, tea table, cabinet with radio, a picture | The wall calendar shows the season and its day; the lamp is lit after dark; the stove burns 05:00–07:30 and 17:00–20:00 |

The buildings fit inside the ground that was already kept free of player buildings around each site, so no saved farm changes.

## Sawah, seasons and market prices (v1.4)

### Rice and the paddies
Six paddies on two terraces beside the embung, open from the start. Rice is planted out as seedlings (bibit padi, 3 coins; 4 in the starter kit), grows only in a paddy (and nothing else does), takes 7 minutes and yields 5 gabah (unhulled rice, 6 coins). The mill hulls 5 gabah into 3 beras (13 coins each), as a real rice mill gives about 60%. Ducks kept in a duck pen forage in the flooded paddies and add one gabah to every rice harvest. Kang Asep asks for 10 gabah and Mbok Ijah for 6 beras (side quests).

### Water (v1.7)
Where the water comes from follows the season, as on a rain-fed Indonesian sawah:
- **Rainy season:** the paddies are rain-fed (tadah hujan). Ploughed and planted paddies stand under water; the overflow runs through notches from paddy to paddy (westwards on the upper terrace), over the stone-faced step to the lower terrace (eastwards) and out through a bamboo chute into the embung. Rice planted in the rainy season counts as watered.
- **Dry season:** nothing comes by itself, so ploughed paddies are drying clods and planted rice waits for water ("Needs water"). A small diesel pump on the embung's north-west bank lifts the water the embung kept (it runs lower in the dry season) through a hose to the upper east paddy, and it takes the same way down. Starting the pump floods every paddy whose rice needs water; ploughed paddies stay flooded for half a day (not saved), and rice planted into them starts out watered. A field worker in the lowland runs the pump too. A shower waters rice as before.
- The watering can is for fields only; on a paddy it points to the pump. Paddies are drained (dry) once the rice is ripe, for the harvest.

### Birds (v1.7)
Flocks of bondol come down on rice at least three-quarters grown, in daylight (06:00–18:00), never in the rain, and only while the game is being played: every 20 seconds of play there is a 35% chance, one flock at a time, never on a paddy within 4 m of the farmer, and a quiet minute after each flock. A message says so. They fly off when the farmer comes within 2.6 m of the paddy, when the tali kaleng is pulled (the post north of the paddies; the cans rattle across all of them), or after 4 seconds when a field worker is at work in the lowland. Left alone for 30 seconds they eat: that paddy's harvest gives one gabah less (at most two less, never below one), shown on its plot card, also for workers' harvests. Nightfall, rain or the harvest sends them off having eaten nothing.

### Around the paddies (v1.7)
A stone-faced step between the terraces, narrow earthen dikes with grassed crowns, swaying rice, a saung on stilts over the embung, a scarecrow, egrets wading in flooded paddies (they move off when the farmer comes close), lotus on the embung, and the farmer's ducks. The farmer can't walk into the embung. All of it stands on ground where nothing can be built.

### Seasons
Ten game days of rainy season (musim hujan), then ten of dry season (musim kemarau): four real hours each, counted from 1 December 2026, starting with the rains as the real calendar does. In the rainy season rain is about 1.9× as likely (capped at 55% a slot) and clouds 1.3×; in the dry season rain is about 0.35× and clouds 0.7×. Crops follow the Indonesian planting calendar:

| Best season | Crops |
| --- | --- |
| Rainy | Rice, cassava, sweet potato, pineapple, ginger, turmeric, durian, rambutan, mangosteen, salak, tea |
| Dry | Corn (palawija after the rice), chili, tomato, strawberry, coffee, cloves, pepper, vanilla, mango |
| All year | Coconut, banana, cacao, nutmeg, lemongrass |

Rare kinds follow their parents. Planted in its season a crop gives one more at harvest; out of season it grows as usual (no penalty). A paddy planted in the rainy season is kept flooded by the rain (it counts as watered); in the dry season the pump waters it (v1.7; until then the can did). The HUD shows the season and its day (1–10) beside the weather; a message says when the season turns; the ground is a paler, drier green in the dry season; the shop marks seeds “In season” or names the season they do best in.

### Market prices
The usual price of every item is the one in the item list and does not change. Each day (at midnight on the farm clock) the market pays a price around it, as prices move at a pasar:

| Goods | Seasonal swing | Day-to-day jitter |
| --- | --- | --- |
| Chili, tomato, strawberry (perishable, everyone harvests at once) | ±11% | ±8% |
| Rice, corn, cassava, sweet potato (keep for months; Bulog's floor price) | ±8% | ±3% |
| Fruit | ±7% | ±5% |
| Estate crops: coconut, cacao, tea, coffee, vanilla, cloves, nutmeg, pepper (traders, world prices) | ±6% | ±5% |
| Rhizomes: ginger, turmeric, lemongrass | ±8% | ±5% |
| Eggs, duck eggs, goat milk | none | ±5% |
| Processed goods | half of their main ingredient's | ±4% |
| Seeds, compost, wood, fiber | fixed | fixed |

A harvest is cheapest in the middle of its own season (panen raya, “Panen raya” tag) and dearest in the middle of the other (“Langka”, scarce); a crop that bears all year has no seasonal swing. The jitter drifts (each day leans on the two before it). One common harvest or product a day is most wanted (“Laris hari ini”, +20%). A day's price stays within 70–140% of the usual one, and averages out at it over the year. The swings are small enough that planting in season and selling at once pays at least as well as planting out of season, even for well-tended rambutan; storing the harvest in the barn and selling it when it is scarce pays more. Nothing the shop sells can be sold back for more than it costs. Orders keep their rewards (1.4× the usual value plus 5). Prices are a function of the clock, not saved; the barn assistant sells at the day's price of its round.

## Plant catalog (Built as data)

25 plants, each with id, name, category, seed requirement, growth duration, stage thresholds, base yield, seed return, base price, care bonuses, regions, indoor/outdoor suitability, plot type (field, orchard or paddy), unlock level and visual description.

| Category | Plants |
| --- | --- |
| Food crops and vegetables | Corn, Chili, Tomato, Rice (v1.4), Sweet Potato, Cassava |
| Tropical fruits | Pineapple, Banana, Mango, Coconut, Durian, Rambutan, Mangosteen, Salak, Strawberry |
| Plantation crops | Coffee, Tea, Cacao, Vanilla |
| Indonesian spices | Ginger, Turmeric, Lemongrass, Pepper, Cloves, Nutmeg |

Growth times range from 1 minute (corn) to 30 minutes (durian); since v1.8 short crops take about half their earlier time and long ones about a third (corn 1, chili 2, tomato 3, rice 4, pineapple 10, mango 15, durian 30 minutes), and watering takes 35% off (v1.9.1), compost 15%. Harvest XP is the growing minutes (2 to 40); prices did not change. Rare varieties: Honey Pineapple (Nanas madu), Gayo Coffee (Kopi Gayo), Red Ginger (Jahe merah).

## World

| Region | Status | Unlock (configurable) |
| --- | --- | --- |
| Tropical Lowland | Built (starting farm with barn, market, order board, mill, sambal kitchen, embung, sawah and the kali) | Start |
| Highland Plantation | Built (tea house, Pak Made, waterfall) | Level 5, 500 coins |
| Spice Garden | Built (spice drying shed, Pak Wayan) | Level 7, 1,000 coins |
| Fruit Orchard | Built (fruit kitchen, Ci Mei) | Level 9, 1,600 coins |

## Controls (Built)

| Action | Desktop | Touch |
| --- | --- | --- |
| Walk / run | W A S D or arrows, Shift to run | Drag on the left side (push to the edge to run) |
| Camera | Drag to orbit (drag up to look up at the sky), wheel to zoom | Swipe to orbit (swipe up to look up), pinch to zoom |
| Place a building | Click the ground, or walk; drag the preview to slide it; E to place | Tap the ground; drag the preview to slide it; Place |
| Act | E, or click the focused target again | Round action button, or tap the focused target again |
| Chop a tree (hold) | Hold E, or hold the prompt with the mouse | Press and hold the action button |
| Close a panel | Escape or the close button | Close button |
| Select / walk to | Click a plot or prop | Tap a plot or prop |
| Tools | 1–7 (6 axe, 7 sickle); 3 again cycles seeds | Tap the toolbar; tap Seeds again to choose |
| Backpack / journal / Menu | B / J / Escape | The backpack button and the Menu (☰) at the top right (v1.12) |
| Sow (v1.12) | E as each seed swings over its hole | The action button, or a tap on the row of holes |
| Hand tasks (v1.12) | Click or E / Space (pound), drag round (turn), drag or ← → (grind), hold the button, E or Space (fire) | Tap, go round, swipe, hold |

Manual movement always cancels auto-walk. There are no permanent on-screen action buttons beyond the single contextual one.

## Tutorial (Built; guided since v1.3; the core loop only since v1.12)

Since v1.12 the tutorial teaches only the core of farming, can't be skipped, and leaves the rest to the player. Seven steps to do, between a welcome and a closing card. Its words are in one card that always stays in the same place, under the top bar, and say exactly what to do (choose the seeds first, then plant):

| # | Step | Ring around | Moves on when |
| --- | --- | --- | --- |
| – | Welcome | nothing | Start |
| 1 | Walk | the farmer (computer) / the joystick (phone) | the farmer walks |
| 2 | Hoe the soil | the Hoe tool until it is picked, then the nearest grassy plot | a plot is tilled |
| 3 | Choose your seeds | the Seeds tool; its list opens | corn (or any seed) is chosen |
| 4 | Plant | the tilled plot | a seed is sown (three presses, see the core loop) |
| 5 | Water | the Water tool until it is picked, then the plot | the crop is watered |
| 6 | Harvest | the plot; "Skip the wait" ripens the corn at once | a harvest |
| 7 | Sell | the market stall (an arrow at the screen's edge when it is off screen) | something is sold, by serving a buyer or to the tengkulak |
| – | Your farm now! | nothing; "Grow, make, sell, expand. Your next goal is in the card at the top; the rest is in ☰." | Play |

Activities done early are remembered, so the player is never stuck on an old step. The tutorial can be replayed from the Menu. Farms in the middle of the old eighteen-step tutorial carry on at the first core step they haven't done (schema 13).

## Finding the way (v1.8)

For players who skip the tutorial, or forget it:

- **Names over places.** The house, lumbung, market stall, order board, mill, sambal kitchen, worker hut, well, seed crate, compost bin, Mbok Ijah's warung, the field, the tree plots, the sawah, the water pump, the tali kaleng, the region gates and the player's animal houses carry their names within about 15 m (the nearest seven, fading out by 18 m). A place not built or not open yet is greyed. Off in Settings → Help.
- **A first word.** The first time near a place, a tip says what it is for; the first time next to a tree it says how to chop it (axe, hold E or the action button), and likewise for weeds, villagers, wild food and the bed. Once per device.
- **Suggestions.** After about 35 seconds with nothing done, a tip suggests what to do, from what needs doing now (harvest, a full backpack, bedtime, dry paddies, an empty can, thirsty crops, empty plots, starting out) to what can be done while crops grow (chop trees, the order board, villagers, compost). At most one every 90 seconds.
- **Show it.** Tips about a place, and every place in the Guide, have a button that turns the camera there and lights the place's name for a few seconds, with its distance; off the screen, the name waits on the screen's edge with an arrow.
- **The Guide** (? at the top): the places with what each is for, and what there is to do with how, ticked once done on this farm.
- **Skipping the tutorial** asks whether to keep the tips ("Skip, keep tips") or skip everything (tips off); both can be changed in Settings, where "Show every tip again" also lives.
- Tips are one at a time and never during the tutorial or over a panel.

## The regions filled, the kali (v1.9)

### Workshops
Each outer region has a workshop beside its field, built from a pegged-out site once the region is open: the **tea house** (highlands, 300 coins: dried tea, strawberry jam, ground coffee, ground Kopi Gayo), the **spice drying shed** (spice garden, 450: turmeric jamu, spice mix, cured vanilla) and the **fruit kitchen** (orchard, 600: candied salak, es buah, durian dodol). They work like the mill: three levels, a queue, storage, production workers. Their goods are worth about one and a half times what goes in, and come into the market's daily prices and the order board once their crops can be grown. Three main quests after "King of fruits" ask for each to be built.

### Region villagers
Pak Made, Pak Wayan and Ci Mei tend their field from 6:00 to 9:00 and 13:00 to 16:00, work at the workshop from 9:00 to 12:00 and 16:00 to 18:00, and rest at home otherwise. Their panel opens the workshop (or shows its site). Each offers three new jobs for the workshop's goods, once it is built.

### The kali
A spring at the foot of the east hills feeds a stream into the embung; in the rainy season the full embung spills into a stream that runs south and out through the hills (its bed dry in the dry season). Stepping stones cross the spring stream and an arched footbridge the spill; nothing may be built on the water, its banks or the ways onto the crossings. The south-east meadow with the chest by the pond lies across the water.

### Phones first
The game is made for phones (TD-78). The season pill explains itself on a tap; the Guide states the goal ("Your goal") and the controls; the touch controls appear once after skipping the tutorial; a place's name never covers the farmer.

## From the QA notes (v1.10)

### A clear next step, a lighter screen
The quest card shows the main quest and, under it, the next step with Show it (ready crops to harvest, thirsty crops, the night, an empty can, where to start, what to do while crops grow). It replaced the bigger quest card and the suggestion tips beside it; after a while with nothing done, the card glows. On phones the cards are smaller and step aside while fishing (TD-86).

### Tools explained, seeds in sight, brighter nights
Each tool says what it is for the first time it is chosen, again on a long press, and in the Guide's Controls tab (TD-87). Seeds opens the list of seeds at once, says more are sold at the market, and closes when tapping elsewhere (TD-89). Nights are lit by a brighter moon unless "Brighter nights" is turned off (TD-88).

### Fishing
Three landings: the embung (carp, tilapia, rare gourami by day; catfish at night), the kali from the spring (wader by day, eel at night, rare river prawn), the southern kali in the rainy season (snakehead, wader, eel, catfish). Cast with the action button, wait 3–7 s for the float to bob, strike within 1.8 s, then reel it in (v1.10: a needle to stop in a green zone; since v1.11 a tug of war, below). Five fish per landing per farm day. Fish sell for 10–70 coins and give 3–10 XP; the Journal's Fish tab is the collection. A daily quest (catch 3 fish) and two villager jobs (catfish for Mbok Ijah's pecel lele, carp for Kang Asep's ikan bakar) (TD-90).

## Fishing, felt (v1.11)

After the strike the fish is fought: hold to reel it in, let go while it thrashes, or the line snaps; let go too long and it swims off. The bar shows how far out it is and how tight the line is. Rare fish thrash harder and more often. A landed fish is held up and shown (its picture, rarity, price, "A new fish!"), then kept in the backpack or let go; either way it counts as caught. The camera frames the water over the farmer's shoulder while fishing (TD-91, TD-92, TD-93).

## A cleaner screen, and doing it yourself (v1.12)

From the mentor's review: too many buttons on the screen, a tutorial that was too long, and a wish to play upright (built, then turned back at the owner's call: the game stays sideways); then, after trying it, a flow that still confused, gameplay that felt automatic and samey, and achievement messages piling down the screen.

- **Fewer buttons.** On the right of the top bar only the backpack and the Menu (☰), which holds the Guide, the Journal, Build and Settings. Under the top bar, on the left, one column of cards (the tutorial's words, fishing, sowing, the quest card and a tip); on the right the plot's card; along the bottom the joystick (touch screens only), the tools and the action button. One layout for phones on their side and computers.
- **Doing it yourself.** Sowing (core loop), serving buyers (market stall), making goods by hand (production). The old quick ways stay but cost something: the tengkulak pays 70%, the queue takes its time with no bonus, hired workers are a mid-game purchase.
- **One message at a time.** Messages (a quest done, a level, a sale) are shown one at a time in one place above the controls, with "+2" for those waiting; while others wait each stays 1.8 s, the last 3.2 s (warnings 4.2 s); a tap sends one away.
- **The flow.** The Guide opens with how the game goes: Grow (till, sow, water, harvest) › Make (goods by hand in a workshop) › Sell (serve buyers at the stall) › Expand (level up, open new regions); the quest card at the top always shows the next step, and the tutorial's last card says the same.

## A village you can read, and less waiting (v1.13)

From the owner's QA after trying v1.12: sowing too fast and missed seeds planted anyway, nights too dark, messages too big, a main quest out where not everyone goes, a "1" and a dot nobody understood, green ground hiding what can be used, a world that felt endless, the embung's water unlike the river's, and the boring stretches.

- **The village.** Bare earth inside an oval of about 54 × 44 m round the farm, grass outside, white boundary stones along the edge. Pale roads with darker edges join the farmhouse, well, field gate, order board, barn, market, warung, workers' hut, mill, sambal kitchen, fruit trees, paddies and the embung's landing; three main roads go out through a **gapura** (whitewashed pillars, red brick footings and caps, red and white pennants, a lantern) to the region passes. Twelve **street lamps** at the junctions glow at night with a pool of light, the nearest lighting their surroundings. Roads are scenery: walking is free, and villagers keep their ways. The meadow's weed patches, the woodlot, the old shrine and the far kali are out in the grass.
- **Nights** are brighter; the **embung's water** is the kali's.
- **A quieter screen.** The top bar shows only coins and the day, season and weather; the level, XP and the save state are in the Menu. Messages and tips are smaller; a message sits at the top, just before the backpack and the Menu.
- **Main quests** stay in the village: "Secrets of the lowland" is gone from the chain (the places and their rewards stay).
- **Less of the same.** Buyers of different kinds once the stall is known; a perfect streak at the workshops; while crops grow, after 10 s of doing nothing the game says how long the wait is and suggests something livelier first (fishing, making goods, serving buyers).

## A market with people (v1.14)

From the owner's QA after trying v1.13: a Journal that hides its rewards behind tabs, selling that is boring ("make it like real people coming"), buildings crammed together with the market lost among the houses, and seeds bought where the harvest is sold. And buyers should come at a pace that makes sense, not without end.

- **The Journal's badges.** A tab with rewards to claim shows a red badge with how many; the Journal opens on it.
- **Buyers are people.** They come from other villages along the west road, through the gapura, to Bu Sari's stall, and wait in line in front of the counter (three at most). The one at the counter is served as before (the scale, the offer, asking for more, the tip or the bulk bonus); then they walk off and the next steps up. The market is open 06:00–18:00; a buyer sets off only while the farmer is at the market with something they want: the first a few seconds after the farmer arrives, then one every 20–50 seconds, 14 a day. Patience starts at the counter; those further back leave after 90 seconds. At night the tengkulak still buys.
- **Serving, watched.** The farmer steps behind the counter, the camera looks over the square along the road from the gapura, and the stall's panel is a narrow one down the left, so the buyers walking up and waiting are always in view.
- **The market square.** At the west end of the village, inside the west gapura, on its own paved square: Bu Sari's stall, the **seed kiosk** across from it (seeds and compost, with its own seller), Mbok Ijah's warung, a fruit stall under an umbrella, a bamboo arch with flags where the road from the farm comes in, pennants and a few shoppers by day. The workers' hut moved south of the field. The farm's buildings and the market are apart, with open ground between.

## Languages (v1.3)

Bahasa Indonesia is the default; English is one tap away on the title screen and in Settings. The choice is a device setting (remembered on the device), applies at once, also in the middle of play, and covers everything including the signs drawn in the world. Regional names the game already used (lumbung, warung, sambal, wedang jahe, Nanas Madu, Kopi Gayo) stay as they are.

## Planned systems

| System | Phase |
| --- | --- |
| Visual and UI polish, performance profiling, balancing, PWA and offline play, deployment | 5 |
| Android and iOS packaging | 6 |
