# Kebun Nusantara — Tropical Plantation Simulator

A cozy, stylized low-poly 3D farming game set on an Indonesian tropical plantation. Built with React, Three.js and TypeScript on Vite, saving locally to IndexedDB, designed landscape-first for desktop and mobile browsers, and headed for Android and iOS packaging later.

**Version 1.14.1** (a fix to 1.14.0: the picture was drawn squashed while serving at the stall and after it; the stall's camera and its panel on short screens) — **1.14.0: a market with people (buyers who walk up to the stall and wait in line, at a sensible pace), a market square by the west gapura with a seed kiosk of its own, the Journal's badges** on branch `feature/v1.14.1` (1.14.0 is on `main`), built on v1.13.0 (a village you can read: roads, a gapura on each road out, street lamps, earth inside and grass outside; sowing that counts; a quieter screen; less waiting), v1.12.0 (a cleaner screen, a short tutorial, and doing it yourself: sowing, serving buyers, making goods by hand), v1.11.0 (fishing you can feel), v1.10.0 (a clearer start, each tool explained, brighter nights, seed choice in sight, and fishing), v1.9.1 (watering makes crops grow much faster; with it every update from v1.1 on goes into `main`), v1.9.0 (phones first; a workshop and a villager's day in each region; the kali), v1.8.0 and earlier. Save schema 15. See CHANGELOG.md.

## What you can do today

Walk around the Tropical Lowland starting farm, till the twelve plots of the starting field, plant corn, chili or tomato, plant rice seedlings in the six terraced paddies (sawah) by the embung, water them and add compost for bigger harvests, and harvest when they sparkle. Crops grow in real time, including while the game is closed: corn in a minute, the slowest tree (durian) in half an hour, and watering makes a crop grow 35% faster (corn in 39 seconds), compost another 15% (both: half the time).

Around the field: store harvest in the **lumbung** (rice barn), sell it for coins at the **warung** market stall and buy seeds and compost there, fill requests from villagers on the **order board**, hull gabah into beras and grind corn flour and chili powder at the **mill** (penggilingan), and build the **sambal kitchen** to make sambal tomat, saus tomat and marning jagung. Production keeps running while the game is closed and pauses safely when a building’s storage is full. The barn and both buildings can be upgraded with coins.

Level up from 1 to 20 by farming, trading, producing and exploring; every level pays coins and unlocks new crops, workers or region gates. Open the **Highland Plantation** (tea, coffee, strawberries), the **Spice Garden** (ginger, turmeric, lemongrass, pepper, vanilla, cloves, nutmeg) and the **Fruit Orchard** (salak, rambutan, mangosteen, durian) through gates in the hills. Follow Pak Darto’s main quests, help villagers with side quests, pick up three small daily tasks, find eight hidden places (some hide rare seeds: Nanas Madu, Kopi Gayo, Jahe Merah) and forage wild patches that regrow. From level 3, hire field workers, production workers and a warehouse assistant who keep working while the game is closed.

Build on a 1 m grid from the Build menu (in the Menu ☰ since v1.12): a chicken coop, duck pen and goat shed (feed them crops; they produce eggs, duck eggs and goat milk, offline too), decorations (obor torches and lampion lanterns that glow at night, flower beds, a bamboo bench, a penjor pole, a saung) and stone paths and bamboo fences. Days pass in 24 real minutes with sunrise, dusk and starry nights; deterministic sun, cloud and rain sweep across the regions, and rain waters crops. Birds, crickets, rain and wind are synthesized live. Upgrade the backpack, animal houses and production speed.

The game is an installable, offline-first PWA: after one visit it starts with no connection, and new versions are offered with your farm saved first. Export a save file from Settings at any time; import one from the title screen.

A seed crate by the field gate gives free corn seeds whenever you run low, and a compost bin turns spare harvest into fertilizer, so you can never get stuck. A short guided tutorial (v1.12: the core loop, seven steps, not skippable, replayable from the Menu) puts a glowing ring around each tool and place a new player needs, with its words in one card under the top bar. After it, the farm's places carry their names, each says what it is for the first time the farmer comes near (trees say how to chop them), the quest card says what to do next, and the Guide (in the Menu ☰) says how the game goes and lists every place with a Show button and everything there is to do.

The game speaks Bahasa Indonesia by default, and English with one tap (title screen or Settings).

Nature and daily life (v1.1): hold to chop sengon, teak and pine trees with the axe for wood (old banyans are protected), clear alang-alang and wild scrub with the sickle for fiber, build a log bench, wooden fence or scarecrow from them, and walk into the farmhouse to sleep in its bed from 18:00 until 06:00 while the farm keeps working.

Improvements (v1.2): the watering can holds 10 waterings and is filled at the well; torches and lanterns light their surroundings at night; the sun and moon cross the sky with the farm clock; the camera can look up at the sky; region gates and buildings carry name signs, and walking up to a gate shows what the region offers and what it takes to open; on phones, tap the ground to put a building there and drag it to adjust; trees, rocks and plants no longer float on slopes.

Sawah, seasons and the market (v1.4): every item has its own picture; rice grows in flooded paddies, ducks in the paddies add gabah, and the mill turns gabah into beras; ten game days of rainy season alternate with ten of dry season, with more or less rain and crops that do best in one or the other, as the Indonesian planting calendar goes; and market prices move every day around the usual price: cheaper when a crop is in season, dearer when it is scarce, with one item a day that buyers want more of, so the barn is worth filling.

Walk-in buildings (v1.5): the barn, the mill, the sambal kitchen and the worker hut can be entered like the farmhouse, furnished as in a village: the barn's sacks, corn and baskets follow what is stored, the mill's huller shakes and rumbles while it works, steam rises from the kitchen's wajan, workers with no job rest on the hut's bale-bale, and the farmhouse has a pawon, a ruang tamu and a calendar showing the season.

Villagers with a daily life (v1.6): the lowland villagers walk in from the village in the morning and home in the evening; Bu Sari keeps her stall, Mbok Ijah cooks at her new warung where three of them have lunch, Pak Darto walks round the farm, Kang Asep herds his goats, Bu Ratna sweeps the yard and goes shopping, Pak Budi carries flour to the market. They chat when they meet, shelter from the rain (under a banana leaf on the way), say things that fit the moment and the farm, and find their way round anything built. Hired workers walk to their jobs and back to the hut.

The sawah reworked (v1.7): the paddies' water makes sense. In the rainy season they are rain-fed (sawah tadah hujan) and the overflow runs through notches from paddy to paddy, down the stone-faced step and out through a bamboo chute into the embung; in the dry season nothing comes by itself, so a small diesel pump on the embung's bank lifts the water kept there to the upper terrace (the embung runs lower then), and the watering can is no use on a paddy. Flocks of bondol come down on ripening rice in daylight; walk up to them or pull the tali kaleng (ropes of rattling cans across the paddies) before they eat some of the grain (at most twice per paddy, never the last sack). A new look: narrow earthen dikes, swaying rice, a saung over the embung, a scarecrow, egrets and lotus. The farmer can no longer walk into the embung. The tutorial's harvest step can skip the wait. Villagers no longer walk into the farmer or stare at him for as long as he stands there, and workers come out of the hut one after another.

Finding the way (v1.8): names float over the house, lumbung, market, mill and every other place near the farmer; the first time near a place, a tree, a villager or the bed, a short tip says what it is and how to use it; when the player seems unsure, a tip suggests what to do next, with a Show button that turns the camera there; the Guide (?) lists every place and what there is to do, ticked as it is done; skipping the tutorial asks whether to keep the tips. Crops grow faster (short ones in about half the time, long ones in about a third), and watering and compost each make them grow 15% faster. The morning card says "Tap anywhere to start the day" (or Enter on a keyboard), with a bar running down to when the farmer gets up.

From the QA notes (v1.10): the quest card says what to do next, with Show it, instead of tips popping up beside it; each tool says what it is for the first time it is chosen (and on a long press, and in the Guide); Seeds opens the list of seeds at once; nights are brighter (a setting). And fishing: three landings by the embung and the kali, eight fish by place, hour and season, a float to watch and a reel to stop in the green, a Fish tab in the Journal, a daily quest and two villager jobs. Save schema 12 (an explicit migration adds the fishing record).

A cleaner screen, and doing it yourself (v1.12): only the backpack and a Menu (☰) on screen: the Guide, the Journal, Build and Settings are in the Menu. The tutorial is the core loop only, seven steps that can't be skipped, its words always under the top bar. Seeds are sown one at a time (drop each over its hole for a head start); buyers at the market stall are served by hand (pick what they ask for onto the scale, ask for a better price while their face allows, a tip for quick service), or everything goes to the tengkulak for 70%; goods are made by hand in the workshops, with a task for each kind (pound in the lesung, turn the millstone, grind on the cobek, keep the fire right), at once and one extra for a great job, or queued as before. Messages come one at a time. Save schema 13.

A market with people (v1.14): buyers walk in from other villages through the west gapura to Bu Sari's stall and wait in line; the one at the counter is served by hand while the camera watches the counter and the line beside the stall's panel. They come by day (06:00–18:00), one every 20 to 50 seconds while the farmer is at the market with something to sell, three in line at most, 14 a day. The market has its own paved square by the west gapura: the stall, a seed kiosk across from it (seeds are bought there now, the harvest sold at the stall), Mbok Ijah's warung, a fruit stall, a bamboo arch with flags; the workers' hut moved south of the field, so the farm's buildings stand apart from the market. The Journal shows a red badge with the count on each tab that has a reward to claim. Save schema 15.

A village you can read (v1.13): pale roads join the farm's places and leave through a gapura (whitewashed pillars, red and white pennants, a lantern) on each side; inside the village the ground is bare earth, outside it grass, with white boundary stones at the edge; twelve street lamps light the roads at night, and nights are brighter. The embung's water looks like the kali's. A seed sown beside its hole is lost and the hole waits for another (the swing is slower). The level and the save are in the Menu, messages are smaller, and the exploring quest left the main quests. Once the stall is known, some buyers are in a hurry, some haggle, some buy in bulk; every third perfect batch in a row at a workshop gives one more; and while crops grow the game says how long the wait is and what to do meanwhile. Save schema 14.

Fishing, felt (v1.11): after the strike, hold to reel the fish in and let go while it thrashes, or the line snaps; the farmer leans back, the rod bends, the fish splashes and leaps; the camera frames the water. A landed fish is held up and shown, then kept in the backpack or let go. Fish now show in the backpack. No save change.

Phones first; the regions filled; the kali (v1.9): the game is made for Android and iPhone. The top bar fits phones down to 568 px wide; the season pill says "day 6/10" and explains itself when tapped; the Guide says what the game is for and shows the touch controls on a little map of the screen, which also appears once after skipping the tutorial on a touch screen; a place's name never covers the farmer. Each region has a workshop to build (tea house, spice drying shed, fruit kitchen) with ten new goods, and its villager (Pak Made, Pak Wayan, Ci Mei) now tends the field, works at the workshop and rests at home through the day, with three new jobs each. The highland waterfall has running water. The kali: a spring in the east hills feeds a stream into the embung, and the full embung spills into a second stream that runs south under a wooden footbridge and out through the hills (dry in the dry season); stepping stones and the bridge cross them. Save schema 11 (an explicit migration moves anything built in the new things' way).

Controls on desktop: W A S D to walk, Shift to run, drag to turn the camera (drag up to look at the sky), scroll to zoom, E to act (hold E to chop; Enter, Space or E also start the day on the morning card), B for the backpack, J for the journal, R to rotate while building, 1–7 for tools (press 3 again to cycle seeds; 6 is the axe, 7 the sickle), Escape for the Menu. Click or tap a plot to walk to it. While building, click the ground to put the preview there and drag it to slide it. On phones, held sideways: drag on the left side to walk, swipe elsewhere to look, pinch to zoom, tap the round action button (press and hold it to chop); while building, tap the ground and drag the preview.

## Requirements

Node.js 22 or newer and npm. A browser with WebGL 2.

## Getting started

```bash
npm install
npm run dev          # development server at http://localhost:5173
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite development server with hot reload |
| `npm run typecheck` | Strict TypeScript check of the app, tests and config |
| `npm test` | Unit and integration tests (Vitest, fake IndexedDB) |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run test:e2e` | Playwright end-to-end tests against the production build (run `npm run build` first) |
| `npm run lint` | oxlint |

For end-to-end tests, install a browser once with `npx playwright install chromium`. If that download is blocked, point `PW_CHROMIUM_PATH` at an existing Chromium binary.

## Project layout

```
src/
  app/          React root, UI store (game → UI bridge), context
  ui/           React components: menu, HUD, joystick, dialogs, styles
  game/         Game orchestrator (loop, commands, saving) and GameState
  config/       Data: crops, items and prices, buildings and recipes, regions, economy tuning
  core/         Clock, math, RNG
  farming/      Farming rules, growth maths, field props, crop models, plot renderer
  economy/      Market, barn, order board and production rules (pure, atomic)
  progression/  XP, levels, level rewards and the game-event pipeline
  quests/       Main, side and daily quests with once-only claims
  regions/      Region unlocking
  exploration/  Hidden discoveries and forage patches
  workers/      Semi-automatic workers and their ordered offline rounds
  structures/   Grid placement rules: overlap, terrain, region and road checks
  livestock/    Animal houses, feeding and timestamped production
  environment/  Deterministic weather and the day–night cycle
  audio/        Synthesized ambience and effects (WebAudio)
  balance/      Economy and pacing model used by balance tests and docs/BALANCE.md
  nature/       Tree cutting and weed clearing (v1.1)
  sleep/        Wake time and bedtime rules (v1.1)
  game/simulation.ts  The one catch-up step used by live play, returning and sleeping
  pwa/          Service worker registration, update and install handling
pwa/sw-template.js              Service worker; the build fills in the file list and version
  inventory/    Atomic inventory containers and the multi-storage ledger
  interaction/  Targeting, tap selection, auto-walk
  input/        Unified keyboard / mouse / touch input
  player/       Farmer model and controller
  camera/       Hybrid follow/orbit camera
  world/        Terrain, regions, gates, structures, vegetation, villagers, colliders, walkable zones
  npc/          Villagers' walking grid, schedules, places, greetings, goats
  rendering/    WebGL renderer, quality profiles, geometry helpers, place labels over the view (v1.8), flowing water (v1.9)
  assets/       Shared geometry/material cache
  persistence/  IndexedDB save manager, schema validation, migrations
  tutorial/     Tutorial steps and state machine
  guide/        The farm's places, first-time tips, suggestions and the Guide's list (v1.8)
  i18n/         Bahasa Indonesia and English (English text is the key; id.ts holds the translations)
tests/unit, tests/integration   Vitest suites
e2e/                            Playwright suites (desktop and phone landscape)
docs/                           Architecture, design, roadmap, decisions, testing, credits
```

## Deploying

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): push to GitHub (CI included) and deploy to Vercel with `vercel --prod`. `vercel.json` sets the caching headers the service worker needs.

## Documentation


test build

[Architecture](docs/ARCHITECTURE.md) · [Game design](docs/GAME_DESIGN.md) · [Roadmap and status](docs/DEVELOPMENT_ROADMAP.md) · [Technical decisions](docs/TECHNICAL_DECISIONS.md) · [Testing](docs/TESTING.md) · [Balance](docs/BALANCE.md) · [Deployment](docs/DEPLOYMENT.md) · [Asset credits](docs/ASSET_CREDITS.md) · [Changelog](CHANGELOG.md)

Test
