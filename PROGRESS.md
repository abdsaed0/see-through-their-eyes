# Progress

**Now: realism round, stage 1 (people) finished, waiting for approval. Stage 2 not started.**

Backup of the version before this round: git tag `before-real-people` on `main`. This work is on branch `real-people`.

**Stage 1**
- [x] All code-made people replaced by six photographed-skin models (Microsoft Rocketbox, MIT), reshaped and re-dressed
- [x] Body movement from motion capture (CMU and Rocketbox), baked to small files
- [x] Close pictures and clips in `screenshots/people`
- [x] Sources and licences in `CREDITS.md`

**Who was compared in the street light**
- Grandmother: three MakeHuman aged faces, Business_Female_02, Female_Adult_06 with old skin (chosen)
- Seller: Male_Adult_05 (face chosen), 08 (body chosen), 14, Gardener_Male_01
- Child: Male_Child_01, Male_Child_02 (chosen), Female_Child_01
- Walkers: Female_Adult_06, 09, 14; Male_Adult_03, 12, 14, 15; Business_Female_02

**Made by hand, not captured**
- Faces: smile, blinks, eye movement and head tilt are animated here
- Hands and fingers: guided to the apple, the apron and the wave on top of captured motion
- The raise of the wave is the captured lowering, played backwards
- The ball's path is calculated, not simulated

**Changed along the way**
- One back crate holds red apples instead of lemons, so the seller can reach one
- The boy wears a mustard shirt

**Tested on the laptop (Intel UHD 620, Chrome)**
- Full film in real time: no console errors, 44 to 58 fps in 5 s averages, always at the lowest quality level. Target is 60
- Drawing cost against the old people: about the same at high quality, about 18 ms instead of 15 ms at the lowest level
- Film, Explore, touch, record, cut and reduced-motion checks pass on the production build
- WebGL 2 fallback (6 moments) and the 30 s cut in 9:16 (6 moments): no errors
- One street: identical under all six conditions, same objects at all quality levels. About 1 draw in 100 has a few stray pixels, also with no condition and also in the old version, so the test now counts only differences that repeat
- Foot slip: 0.02 to 0.1 cm/s standing or kicking, 0.8 to 1.2 cm/s walking. Foot meets ball within 1.6 cm on the frame it moves
- Loading 13 to 19 s; whole build 25 MB

**Not tested**: real phone, modern graphics card, Safari, Firefox, sound on speakers.

**Weakest now**
- The grandmother's smile is gentle and her cheeks move little
- The woman's fringe looks painted very close up
- The walkers have slightly fixed stares in close-up
- In 9:16 her shoulder is cut by the left edge in the last seconds
- Apples, other fruit and the puffy paving (stage 2)

**Rebuild the people**: `node tools/people/build.mjs`, `perform.mjs`; pictures with `portrait.mjs`, `clips.mjs`. Needs the downloaded sources in `.tmp/assets`.

**Checks**: `npm run dev`, then `node tools/check.mjs`, `consistency.mjs`, `perf.mjs`, `play.mjs`.
