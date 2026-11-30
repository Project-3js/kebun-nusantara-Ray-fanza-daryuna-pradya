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
- Harvest quality: normal (no care), good (one kind of care), premium (both). Quality is shown now; it will affect prices in Phase 2.
- A full backpack blocks a harvest but the crop stays ready in the field. Nothing is ever deleted silently.
- Every harvest returns at least one seed, and the seed crate gives 3 free corn seeds whenever the player holds fewer than 3 seeds in total, so farming can never stall.

### Hybrid tool system (Built)
Tools: Auto, Hoe, Seeds, Watering can, Compost. With Auto selected the contextual action is always the recommended next step for the focused plot. A manually selected tool is used when it makes sense for that plot; otherwise the recommended action is offered instead, so the player is never blocked by a wrong tool.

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
| Tropical Lowland | Built (starting farm) | Start |
| Highland Plantation | Planned, Phase 3 | Level 8, 2,500 coins |
| Spice Garden | Planned, Phase 3 | Level 10, 5,000 coins |
| Fruit Orchard | Planned, Phase 3 | Level 12, 8,000 coins |

## Controls (Built)

| Action | Desktop | Touch |
| --- | --- | --- |
| Walk / run | W A S D or arrows, Shift to run | Drag on the left side (push to the edge to run) |
| Camera | Drag to orbit, wheel to zoom | Swipe to orbit, pinch to zoom |
| Act | E, or click the focused target again | Round action button, or tap the focused target again |
| Select / walk to | Click a plot or prop | Tap a plot or prop |
| Tools | 1–5; 3 again cycles seeds | Tap the toolbar; tap Seeds again to choose |
| Backpack / pause | B / Escape | Buttons in the top-right corner |

Manual movement always cancels auto-walk. There are no permanent on-screen action buttons beyond the single contextual one.

## Tutorial (Built)

Seven interactive steps: walk, look around, till, plant, water, harvest, open the backpack. Instructions match the device. Steps done early are remembered, so the player is never stuck on an old step. A floating arrow points at the relevant plot. Skippable, saved, replayable from the pause menu. Selling and progression steps will be added with the economy (Phase 2) and levels (Phase 3).

## Planned systems

| System | Phase |
| --- | --- |
| Warehouse, production storage, transfers, selling, orders, coins, production buildings and recipes, offline production | 2 |
| XP and levels, region unlocking, NPCs, main / side / daily quests, exploration, rare seeds, workers | 3 |
| Livestock, building and decoration placement, upgrades, day and night, weather with rain watering, audio | 4 |
| Visual and UI polish, performance profiling, balancing, PWA and offline play, deployment | 5 |
| Android and iOS packaging | 6 |
