# Game Design

Status legend: **Built** means implemented and covered by tests in Phase 1. **Planned** means designed but not yet implemented, with the phase it belongs to.

## Identity

Kebun Nusantara (“Archipelago Garden”) is a cozy single-player 3D farming game on an Indonesian tropical plantation. Stylized low-poly visuals, a semi-open world of connected regions, landscape-first on desktop and mobile. It borrows gameplay principles from casual farming games (real-time growth, gentle progression, orders and production) but has its own characters, art, UI and world. Farming is always the centre; everything else supports it.

Visual signatures: the farmer’s woven caping hat, a rumah panggung stilt house with a two-tier roof, coconut palms, banana groves, bamboo, and a volcano on the horizon. UI palette: daun (leaf green), santan (coconut cream), kunyit (turmeric) and tanah (earth brown), set in Plus Jakarta Sans, a typeface drawn in Jakarta.

Oil palm is excluded from the game entirely.

## Core loop (Built)

1. Till a wild plot with the hoe.
2. Plant a seed (corn, chili or tomato to start).
3. Optionally water it and add compost for a bigger, better harvest.
4. The crop grows through five visible stages in real time, including while the game is closed.
5. Harvest when it sparkles: produce plus seeds go to the backpack.
6. Turn spare produce into compost; replant.

### Casual rules (Built)
- Crops never die or wilt, however long the player is away.
- Watering and compost are optional bonuses: each adds 1 produce. Neither stacks: one watering and one compost per crop.
- Harvest quality: normal (no care), good (one kind of care), premium (both). Quality is announced at harvest and its reward is the extra produce. Items are not split into quality grades, which keeps storage simple; that can be revisited during Phase 5 balancing.
- A full backpack blocks a harvest but the crop stays ready in the field. Nothing is ever deleted silently.
- Every harvest returns at least one seed, and the seed crate gives 3 free corn seeds whenever the player holds fewer than 3 seeds in total, so farming can never stall.

### Hybrid tool system (Built)
Tools: Auto, Hoe, Seeds, Watering can, Compost. With Auto selected the contextual action is always the recommended next step for the focused plot. A manually selected tool is used when it makes sense for that plot; otherwise the recommended action is offered instead, so the player is never blocked by a wrong tool.

## Economy (Built in Phase 2)

Coins are the currency. The player starts with 60. XP and levels arrive in Phase 3; until then the player counts as level 1, which decides which seeds the shop sells and which crops orders ask for.

### Storage
| Storage | Holds | Capacity |
| --- | --- | --- |
| Backpack | What the farmer carries | 12 slots |
| Barn (lumbung) | Main farm storage | 16 slots; upgrades to 24 (120 coins), 32 (300), 40 (600) |
| Production storage | Finished goods waiting at each building | 6 items; 10 and 15 after upgrades |

Rules: items stack (50 produce, 30 seeds, products and compost per stack); full storage refuses additions with a message and never deletes anything; upgrades keep existing contents.

### Market stall (warung)
Sells produce and products for their base price, taking from the backpack first, then the barn. The shop sells seeds of growable crops (half the crop’s price, at least 2 coins) and compost (10 coins). Seeds are never bought back, so seeds can’t be farmed for coins.

### Order board
Three orders from villagers (Bu Sari, Pak Budi, Warung Mbok Ijah and others), each for one to three items. Rewards are 1.4× market value plus 5 coins. A delivered order is replaced after 30 seconds; one set aside after 60 seconds. There is no penalty and no streak. Orders never ask for anything the player can’t make yet.

### Production
| Building | Cost | Recipe | Ingredients | Time | Sells for |
| --- | --- | --- | --- | --- | --- |
| Corn mill (penggilingan) | Owned | Corn flour (tepung jagung) | 3 corn | 1 min | 26 |
| | | Chili powder (bubuk cabai) | 3 chili | 1 min 20 s | 38 |
| Sambal kitchen (dapur sambal) | 150 coins | Tomato sambal (sambal tomat) | 2 chili, 2 tomato | 2 min | 65 |
| | | Tomato sauce (saus tomat) | 3 tomato | 1 min 30 s | 48 |
| | | Spiced corn crisps (marning jagung) | 3 corn, 1 chili | 1 min 40 s | 42 |

Every product is worth more than its ingredients. Levels: 2/3/4 queue slots and 6/10/15 storage; upgrades cost 100 then 250 (mill) and 200 then 400 (kitchen). Ingredients are taken when a job is queued. Production runs while the game is closed and pauses when storage is full until the player collects. The products of the brief (mango juice, chocolate, packaged coffee, banana chips, coconut products, ginger drink) need crops and buildings from later regions and arrive with them.

## Plant catalog (Built as data)

24 plants, each with id, name, category, seed requirement, growth duration, stage thresholds, base yield, seed return, base price, care bonuses, regions, indoor/outdoor suitability, plot type (field or orchard), unlock level and visual description.

| Category | Plants |
| --- | --- |
| Food crops and vegetables | Corn, Chili, Tomato, Sweet Potato, Cassava |
| Tropical fruits | Pineapple, Banana, Mango, Coconut, Durian, Rambutan, Mangosteen, Salak, Strawberry |
| Plantation crops | Coffee, Tea, Cacao, Vanilla |
| Indonesian spices | Ginger, Turmeric, Lemongrass, Pepper, Cloves, Nutmeg |

Phase 1 playable crops: Corn (90 s), Chili (4 min), Tomato (6 min). The others unlock with levels and regions in Phase 3; tree crops need orchard slots (Phase 3).

## World

| Region | Status | Unlock (configurable) |
| --- | --- | --- |
| Tropical Lowland | Built (starting farm with barn, market, order board, corn mill, sambal kitchen) | Start |
| Highland Plantation | Planned, Phase 3 | Level 8, 2,500 coins |
| Spice Garden | Planned, Phase 3 | Level 10, 5,000 coins |
| Fruit Orchard | Planned, Phase 3 | Level 12, 8,000 coins |

## Controls (Built)

| Action | Desktop | Touch |
| --- | --- | --- |
| Walk / run | W A S D or arrows, Shift to run | Drag on the left side (push to the edge to run) |
| Camera | Drag to orbit, wheel to zoom | Swipe to orbit, pinch to zoom |
| Act | E, or click the focused target again | Round action button, or tap the focused target again |
| Close a panel | Escape or the close button | Close button |
| Select / walk to | Click a plot or prop | Tap a plot or prop |
| Tools | 1–5; 3 again cycles seeds | Tap the toolbar; tap Seeds again to choose |
| Backpack / pause | B / Escape | Buttons in the top-right corner |

Manual movement always cancels auto-walk. There are no permanent on-screen action buttons beyond the single contextual one.

## Tutorial (Built)

Nine interactive steps: walk, look around, till, plant, water, harvest, open the backpack, store in the barn, sell at the market. Instructions match the device. Steps done early are remembered, so the player is never stuck on an old step. A floating arrow points at the relevant plot. Skippable, saved, replayable from the pause menu. A progression step will be added with levels in Phase 3.

## Planned systems

| System | Phase |
| --- | --- |
| XP and levels, region unlocking, NPCs, main / side / daily quests, exploration, rare seeds, workers | 3 |
| Livestock, building and decoration placement, upgrades, day and night, weather with rain watering, audio | 4 |
| Visual and UI polish, performance profiling, balancing, PWA and offline play, deployment | 5 |
| Android and iOS packaging | 6 |
