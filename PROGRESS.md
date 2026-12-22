# Progress

**Done**
- Vite + TypeScript + Three.js r188, WebGPU with WebGL 2 fallback, both played and compared.
- One street built once from fixed seeds, used by the film, the 30 s cut and Explore.
- 60 s film, `?cut=30`, `?record=1`, Explore (mouse, touch, arrow keys), mute, reduced motion, pause when hidden.
- Sound mixed once while loading, so the film clock never slips.

**Review feedback**
1. [x] People rebuilt: proportions, hands, cloth, poses, staging
2. [x] Fruit and stall: varied fruit, chalk tags, worn crates, dial on the scale
3. [x] Doors, handles, windows, shutters; dark rooms now have ceilings
4. [x] Paving, plaster, stains, house numbers; fabric rolls with wound ends
5. [x] Consistency: 6 moments x 2 quality levels x 6 conditions, identical scene underneath
6. [x] Close-ups in `screenshots/closeups`
7. [x] Short sight: near objects sharp, only distance blurs
8. [x] Glaucoma: patch filled with nearby paving colours, soft irregular edge
9. [x] Ground contact for every person and object; feet planted
10. [x] Seller's shirt: loose cloth, no puffed shoulders
11. [x] Ending: slow reveal at mid distance chosen over the close-up; frown lines gone

**What still looks computer-made**
- Oranges are a little too round and even; paving corners are slightly regular.
- Eggplants and the shop interior go very dark.
- Her cardigan bunches a little stiffly at the upper arm.
- Scarf lies flat over the ears; brows look drawn on when very close.
- On slow computers the picture is softer.

**Next**
- Try on a real phone, a modern graphics card, Safari and Firefox.
- Listen to the sound on speakers and headphones.
- Shorten loading (about 15 to 20 s on the test laptop).

**Checks**: `npm run dev`, then `node tools/check.mjs`, `consistency.mjs`, `film.mjs`, `closeups.mjs`, `play.mjs`, `sound.mjs`.
