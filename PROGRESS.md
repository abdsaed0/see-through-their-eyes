# Progress

**Videos approved. The project is finished.**

**Now: realism round, stage 1 (people) approved and touched up, stage 2 done. Nothing uploaded or published.**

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

**Videos** (in `videos/`, 30 fps, not in git)
- `film_60s_1920x1080.mp4`: the walk, exactly 60 seconds
- `film_66s_with_end_screen_1920x1080.mp4`: the same film plus the end screen, which starts at 60 seconds
- `cut_30s_1920x1080.mp4` and `cut_30s_1080x1920.mp4`
- 16 renders averaged per frame for smooth edges, soft shadows and true motion blur. About 2 seconds a frame here
- Music that rings on after the last frame is cut off at the end of each file
- Sound raised by 5 dB with a limiter: film -17.7 LUFS, cuts -16.7 LUFS, peaks at -2 dBFS. Same mix and dynamics; the picture was copied, not encoded again. The sound on the web page is unchanged

**Numbers on this laptop** (Intel UHD 620, Chrome without a window, production build)
- Ready to play: 4.4 to 5.2 seconds with WebGPU, about 8 seconds with WebGL 2. Before: 13 to 19 seconds. Files came from this laptop, so download time is not included
- Total size: 29.6 MB
- Live playback: 48 to 54 frames a second, at the lowest quality level. The goal was 60

**Checked**
- One street: the picture is identical under all six conditions, WebGPU and WebGL 2, and all 118 meshes match at every quality level
- Film, Explore, touch, mute, pause when hidden, reduced motion, recording mode, no console errors
- All videos as frame sequences, and the change between every two frames: no jumps
- Sound in each video against the original mix, before and after the 5 dB

**Not checked**
- A real phone, Safari, Firefox, and other graphics cards
- Loading over a real network
- The sound by ear: only compared by measurement

**Weakest points**
- With `?record=1` the opening title stays for about 2.5 seconds while the sound loads. The finished videos are not affected
- Live playback on this laptop is softer than the videos, with slightly rough edges on moving arms
- The grandmother's cuff folds a little sharply at the wrist in extreme close-up
- In the upright cut, the left glaucoma area lies over bright sky and sea, so it is less obvious than in the wide one

**How to repeat**
- `npm run build` packs the street if something changed, then builds
- `node tools/bake.mjs` makes the packs and the full-quality sound again
- Serve the build on port 4173, then `node tools/export.mjs film|cut|cut_tall` and `node tools/join.mjs film 0 60 videos/name.mp4`
