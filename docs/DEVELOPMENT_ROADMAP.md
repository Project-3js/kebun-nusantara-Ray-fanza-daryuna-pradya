# Development Roadmap and Status

Last updated: 2026-11-30.

## Current phase: 1 — Playable Farming Foundation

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
| Tests pass | Verified | 94/94 unit + integration, 7/7 E2E |

### Outstanding before calling Phase 1 fully done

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

## Next: Phase 2 — Economy and Management

Warehouse and production storage with IndexedDB-transactional transfers, selling, the order board, coins, production buildings and recipes, offline production that pauses safely when storage is full. Phase 2 starts after the Phase 1 device check above.

## Later phases

3 World and progression · 4 Advanced gameplay · 5 Polishing and deployment (PWA, Vercel) · 6 Android and iOS. Details in the master brief and in [GAME_DESIGN.md](GAME_DESIGN.md).
