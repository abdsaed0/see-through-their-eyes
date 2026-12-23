# Progress

**Life round finished: movements approved, all four videos rendered again. Nothing uploaded or published.**

The version before it is kept: git tag `v1-approved`, videos in `videos/v1`.

**Life round**
- [x] Boy: juggles between knees and chest, steps back, a light kick from his own walking steps, runs on without a pause
- [x] Glaucoma: the ball is seen, gone for about 1.2 seconds, rolls out into open space, then he reaches it
- [x] Seller: calm work with the fruit; open relaxed eyes, soft brows and a very small smile when he looks at us
- [x] Man at the door: one walking speed, knocks 3 and 2 times on the wood, goes in, the door closes
- [x] Man by the sea: rope lowered into the crate, lift from the knees, carries it away
- [x] Woman: softer face, small smile at the boy. Lemon tag reads 30
- [x] Peeling plaster: fewer, larger patches
- [x] Quiet sounds for ball, knocks and door; the rest of the mix is unchanged

**Found and fixed during the final render**
- The seller's eyes were rolled up under the lids; he now lifts his head a little instead
- The new peeling also put white chips on the stall cloth. Cloth no longer peels
- The grandmother shifted by about a pixel in the last tenth of a second. This was in v1 too

**Realism round (before)**

Backup from before this round: git tag `before-real-people` on `main`. This work is on branch `real-people`.

**People, small fixes**
- [x] Grandmother: kind from the moment her face clears, wider and more even smile, soft shadow under the scarf, small glint in the eyes, slimmer cardigan
- [x] Her hands: open relaxed palm, four different waves from the forearm, resting hand touches the cloth, knitted cuffs
- [x] Boy: one straight kicking line, loose arms, jog after the ball, natural stop, small steps toward the ball
- [x] Ball: 18.5 cm, stitched panels, small squash, four small bounces, then a roll. Only the ball's sounds changed; the rest of the mix is identical sample for sample
- [x] Woman: no grey streak, no red shadow edge, relaxed eyes, looks around
- [x] Upright format: her shoulder stays in the picture at the end, and the seller stays longer at the stall

**Stage 2**
- [x] Fruit from CC0 scans, several of each kind, also in the seller's hand. Red and green apples still match in the colour blindness scene
- [x] Flat, worn, irregular paving with tight joints; scanned stone, plaster, wood and metal
- [x] A little lamp light inside the shops
- [x] One street: the picture is identical under all six conditions, on WebGPU and WebGL 2
- [x] End screen text, Credits link and panel
- [x] Everything heavy is made at build time and packed
- [x] Videos rendered frame by frame

**Found and fixed on the way**
- The 30 second cut flashed clear sight for a moment at every join, and showed her face too early
- Caption shading had a visible edge over bright fog; the end title touched her scarf
- Stage 2 first made live playback slower (39 to 43 fps); distant people and plants are now simpler
- Glaucoma looked like smoke: it was made of shifted copies of the picture, bent by waves. Each missing area is now a calm blur filled from the colours right beside it, fixed to the gaze
- In the short cut the kick was hidden by the dissolve. That join is now 0.6 s earlier and the walk comes to rest first. The sound was not moved

**Videos** (in `videos/`, 30 fps, not in git; every frame rendered again in the life round)
- `film_60s_1920x1080.mp4`: the walk, exactly 60 seconds
- `film_66s_with_end_screen_1920x1080.mp4`: the same film plus the end screen, which starts at 60 seconds
- `cut_30s_1920x1080.mp4` and `cut_30s_1080x1920.mp4`
- 16 renders averaged per frame for smooth edges, soft shadows and true motion blur. About 2 seconds a frame here
- Sound raised by 5 dB with a limiter: film -17.7 LUFS, cuts -16.6 LUFS, peaks at -2 dBFS. It fades out over the last 1.5 seconds. The sound on the web page is not raised

**Numbers on this laptop** (Intel UHD 620, Chrome without a window, production build)
- Total size: 29.74 MB (limit 30)
- Live playback, life round, before the last two small fixes: 48 to 55 frames a second at the lowest quality level. The goal was 60
- Final build, measured on battery in energy saver (processor at half speed, picture held at 30): ready in 7.4 seconds with WebGPU and 13.7 with WebGL 2, playback a steady 30 frames a second. v1 measured the same way: 7.1 and 13.6 seconds
- v1 on mains power: ready in 4.4 to 5.2 seconds with WebGPU, about 8 with WebGL 2. Files came from this laptop, so download time is not included

**Checked**
- One street: the picture is identical under all six conditions, WebGPU and WebGL 2, and all 130 meshes match at every quality level
- Film, Explore, touch, mute, pause when hidden, reduced motion, recording mode, no console errors
- All videos as frame sequences, and the change between every two frames: no jumps
- Sound in each video against the mix: exactly in time, ball and knocks on their frames

**Not checked**
- Loading and speed of the final build on mains power
- A real phone, Safari, Firefox, and other graphics cards
- Loading over a real network
- The sound by ear: only compared by measurement

**Weakest points**
- At the moment of the kick his knee is still bent; it straightens just after
- The ball overlaps his leg by up to 2.6 cm for a few frames, mostly around 13.3 seconds
- The last two knocks are hard to hear over the sea
- With `?record=1` the opening title stays for about 2.5 seconds while the sound loads. The finished videos are not affected
- Live playback on this laptop is softer than the videos, with slightly rough edges on moving arms
- The grandmother's cuff folds a little sharply at the wrist in extreme close-up
- In the upright cut, the left glaucoma area lies over bright sky and sea, so it is less obvious than in the wide one

**How to repeat**
- `npm run build` packs the street if something changed, then builds
- `node tools/bake.mjs` makes the packs and the full-quality sound again
- Serve the build on port 4173, then `node tools/export.mjs film|cut|cut_tall` and `node tools/join.mjs film 0 60 videos/name.mp4`
