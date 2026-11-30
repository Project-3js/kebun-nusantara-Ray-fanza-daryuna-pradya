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
| `input/InputManager.ts` | Converts keyboard, mouse, touch and on-screen joystick input into a device-independent `InputFrame` consumed once per frame. Gameplay never reads DOM events. |
| `interaction/InteractionSystem.ts` | Focus by proximity and facing, raycast picking of taps, auto-walk goals with stuck detection. |
| `farming/farming.ts`, `growth.ts`, `farmProps.ts` | Pure rules: plot state transitions, action planning and the hybrid tool system, growth from timestamps, harvest outcomes, seed crate and compost. Every function returns new values or an error; inputs are never mutated. |
| `inventory/inventory.ts` | Immutable containers. `applyDeltas` validates a whole change set and applies all of it or none of it. |
| `persistence/*` | IndexedDB wrapper, `SaveManager` (main + backup slots, checksums, queueing, migrations), `schema.ts` (validation and sanitization). |
| `tutorial/tutorial.ts` | Pure tutorial state machine driven by gameplay events. |
| `world/*` | Terrain height field and mesh, structures, instanced vegetation, ground colliders, farm layout constants. |
| `player/*` | Procedural farmer rig, movement with collision, procedural animation. |
| `camera/CameraRig.ts` | Follow / orbit / zoom camera with occlusion pull-in and menu orbit. |
| `farming/PlotRenderer.ts`, `cropModels.ts` | Field visuals derived from plot state: soil, crop stage meshes, ready sparkles, focus ring, tutorial arrow. |
| `rendering/*` | WebGL renderer, quality profiles, sky and lights, geometry helpers. |
| `assets/AssetCache.ts` | Every geometry and material is requested by a stable key and built once. Procedural placeholders today; GLB models later under the same keys. |
| `config/*` | Data: plant catalog, items, regions, field layout and tuning values. |
| `core/*` | Monotonic game clock, math helpers, deterministic RNG. |

## Frame loop

Each `requestAnimationFrame`:

1. Compute `dt` (clamped to 0.1 s) and read the monotonic game clock.
2. Consume one `InputFrame`.
3. If playing: camera, movement or auto-walk, collisions, tap handling, focus, interaction (including one queued press), tutorial arrow.
4. Every 0.25 s re-derive plot visuals from timestamps; animate sparkles and vegetation.
5. Render.
6. Every 0.125 s publish the HUD snapshot; run the periodic autosave if anything moved.

## Time and offline progression

Nothing gameplay-relevant depends on running timers. A crop stores `plantedAt`; its progress is `(now − plantedAt) / duration`, clamped to [0, 1]. `GameClock` never goes backwards: it holds at the latest time seen (persisted as `lastSeenAt`), so a device clock set back pauses growth rather than reversing it. On Continue the same functions run with the current time, which is the offline progression.

## Saving

- `GameState` is validated before every write. An invalid state throws `SaveValidationError` and the existing save is untouched.
- Each write is one IndexedDB transaction that copies the current `main` record to `backup` (only if its checksum still verifies) and writes the new `main`.
- Records carry `schemaVersion`, `appVersion`, `savedAt` and an FNV-1a checksum of the payload.
- Loading verifies the checksum, migrates older schema versions step by step, then validates and rebuilds a clean state. A damaged `main` falls back to `backup`; if both are unreadable the menu explains that the save can’t be continued, without deleting anything.
- Item and plot changes save immediately; writes coalesce so at most one is in flight and one more follows. Movement is saved every 10 s, on pause, on leaving the page and when returning to the title.
- Settings live in their own store and are sanitized on read.

## Extending

New crops are data in `config/crops.ts`. New interactables add a target in `Game.boot` and a pure rule function. Future systems (warehouse, production, quests, workers) follow the same pattern: pure rules with tests, state in `GameState` with a schema bump and migration, visuals in a renderer that reads state, UI through snapshots and commands.
