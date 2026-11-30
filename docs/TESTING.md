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
| tutorial.test.ts | Order, early events remembered, completion, skip and replay |
| clock.test.ts | Monotonic clock, rollback, restore |
| colliders.test.ts | Circle, box, segment and world-boundary push-out |
| schema.test.ts | Save validation (12 corruption cases), stripping unknown fields, migrations, checksums, settings sanitization, new-game state |

### Integration (tests/integration, fake IndexedDB)
| File | Covers |
| --- | --- |
| saveManager.test.ts | Round trip, backup slot, recovery from damaged main save, corruption reporting, refusing invalid writes, concurrent saves, reopen (reload), schema migration on load, settings |
| farmingFlow.test.ts | Full loop with inventory checks, ten-cycle sustainability, offline growth across a save/load, clock rollback after load |

### End-to-end (e2e, Playwright, production build)
| Project | Test |
| --- | --- |
| desktop (1280×720) | Continue disabled without a save |
| desktop | Till → plant → water → time passes → harvest → save verified in IndexedDB → reload → Continue → harvest still there |
| desktop | WASD walking and mouse-drag camera advance the tutorial; skip tutorial |
| desktop | New game asks before replacing a farm |
| mobile-landscape (Pixel 7) | Joystick and action button present, touch farming, no desktop key hints |
| mobile-landscape | Dragging the joystick walks |
| mobile-landscape | Portrait shows the rotate message |

Every E2E test that plays fails on any console error or uncaught exception.

## Latest results (2026-11-30)

| Check | Result |
| --- | --- |
| Type check (`tsc -b`) | Pass |
| Lint (oxlint) | 0 warnings, 0 errors |
| Unit + integration | 94 passed, 0 failed (11 files) |
| Production build | Pass |
| End-to-end | 7 passed, 0 failed (the 7 skips are each project skipping the other device’s tests) |

Environment: Node 22, headless Chromium 157 with SwiftShader software WebGL.

## Not yet covered
- Physical devices, hardware GPUs, Safari and Firefox (see the roadmap).
- Automated pinch-to-zoom.
- Visual regression snapshots (screenshots are reviewed manually for now).
