# Asset Credits and Licences

## 3D models
All 3D models in this build (terrain, farmhouse, well, fence, crates, compost bin, the lumbung barn, warung market stall, order board, corn mill, sambal kitchen and building site, worker hut, region gates, hidden-place props, forage patches, tea bushes, cemara, jungle canopy, ferns, fruit trees, salak clumps, tree crops, villagers and workers in peci, kerudung and caping, animal houses, chickens, ducks, goats, obor, lampion, penjor, saung, benches, flower beds, paths and fences, sengon, teak, pine and banyan trees, stumps and logs, alang-alang and scrub patches, the axe and sickle, log bench, wooden fence, scarecrow, the walk-in farmhouse room with its bed, pillow, batik blanket, chest, low table, oil lamp, water jug and woven mat, the caping set down on the chest, plants and crops at every growth stage, palms, bananas, bamboo, rocks, clouds, volcano, the farmer and his tools) are generated procedurally in this repository’s source code. No third-party models are used. They are placeholders intended to be replaced by GLB/GLTF assets; any replacement must be original or properly licensed and listed here.

## Icons
All interface icons are original SVG drawings in `src/ui/icons.tsx`, including the coin, drawn after a Balinese kepeng.

## Typeface
Plus Jakarta Sans, designed by Tokotype (Gumpita Rahayu), licensed under the SIL Open Font License 1.1. Bundled via the `@fontsource-variable/plus-jakarta-sans` package.

## Names
Villager and worker names are common Indonesian given names and honorifics, not real people. Kopi Gayo, Nanas Madu and Jahe Merah are generic names of Indonesian varieties.

## Audio
All sound is synthesized at run time in `src/audio/AmbienceEngine.ts` (filtered noise and oscillators), including the axe’s woody knock and the sickle’s swish added in v1.1. No recorded or third-party audio is used.

## Software
React, React DOM (MIT); Three.js (MIT); Vite, Vitest, Playwright, TypeScript, oxlint, fake-indexeddb (development only; MIT or Apache-2.0).
