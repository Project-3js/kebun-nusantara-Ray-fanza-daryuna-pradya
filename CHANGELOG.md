# Changelog

All notable changes are recorded here. Dates are in UTC.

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
