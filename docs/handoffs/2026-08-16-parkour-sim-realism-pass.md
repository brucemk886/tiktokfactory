# ParkourSim Realism Pass

## Goal

Make `D:/cursor/minecraft/release/ParkourSim/ParkourSim.exe` produce Minecraft-style vertical parkour footage closer to the two supplied reference videos, with less synthetic movement and lighting.

## Decisions

- Kept the product as a packaged Electron desktop app; browser preview was used neither as the deliverable nor the final validation target.
- Replaced sine/linear-looking auto movement with deterministic parabolic jumps, landing spring, head sway, turn lean, pitch tracking, and sprint FOV response.
- Switched voxel surfaces from unlit basic materials to physically lit materials with soft dynamic shadows, emissive lava/lamps, sky atmosphere, fog, bloom, saturation/contrast grading, and a subtle vignette.
- Expanded the procedural material set and course decoration while preserving deterministic seeds and reachable jump distances.
- Increased recording bitrate to 9 Mbps at 720p and 16 Mbps at 1080p; MP4 conversion now uses H.264 CRF 18, medium preset, high profile, and fixed 30 fps.
- Added an exact output-path guard to the portable pack script before it removes/recreates `release/ParkourSim`.

## Files changed

- `D:/cursor/minecraft/src/main.js`
- `D:/cursor/minecraft/src/player.js`
- `D:/cursor/minecraft/src/motion.js`
- `D:/cursor/minecraft/src/world.js`
- `D:/cursor/minecraft/src/themes.js`
- `D:/cursor/minecraft/src/textures.js`
- `D:/cursor/minecraft/src/recorder.js`
- `D:/cursor/minecraft/electron/main.cjs`
- `D:/cursor/minecraft/index.html`
- `D:/cursor/minecraft/package.json`
- `D:/cursor/minecraft/scripts/pack-portable.ps1`
- `D:/cursor/minecraft/tests/course.test.mjs`
- `D:/cursor/minecraft/tests/motion.test.mjs`
- `D:/cursor/minecraft/tests/recorder.test.mjs`
- Repacked `D:/cursor/minecraft/release/ParkourSim/ParkourSim.exe`

Original source backup: `analysis/parkour-original-backup-20260816/`.

## Tests performed

- `npm test`: 5/5 tests passed (course determinism/reachability, motion arc, shortest turn, frame-rate-independent damping, recorder bitrate).
- `npm run build`: Vite production build passed.
- Packaged Electron smoke test: loaded the packaged `file:///.../release/ParkourSim/resources/app/dist/index.html`, started auto parkour, reported `电影级自动跑酷中`, rendered 720x1280, and produced no page errors.
- Measured about 56.8 FPS at 720p and 56.9 FPS at 1080p on this machine during desktop Electron tests.
- Verified the packed production bundle matched the built bundle before the final recorder-only refactor; the final refactor was then covered by unit test, rebuilt, and repacked successfully.

## Unfinished work

- No long recording was created, to avoid writing an unsolicited sample into the user's Videos folder.
- This remains a custom Three.js Minecraft-style renderer, not the Minecraft engine itself; exact shader-pack parity would require licensed texture/shader assets or direct Minecraft capture.

## Recommended next step

Generate a 30-second 1080x1920 clip from the packaged EXE with the default cinematic tour, compare retention-ready framing against the supplied references, then tune only bloom/exposure or individual scene density if the user wants a specific look.

## High-speed scene follow-up

- User reported that short recordings did not show the reference videos' rapid scene changes or obvious upward/downward progression.
- Default tour segments were reduced from 32 jumps to 9 jumps and expanded into 28 interleaved scene segments.
- Each segment now follows a deliberate three-block climb and three-block descent profile; jump duration is 0.31–0.44 seconds with stronger pitch, landing dip, and sprint FOV feedback.
- Desktop timing validation over 12.5 seconds observed five scenes with 3.04–3.14 second intervals. Player height ranged from 16.90 to 20.91.
- `npm test` remained 5/5 and the Vite production build passed.
- The user closed the previous app instance and authorized direct replacement. The high-speed build was packed over `D:/cursor/minecraft/release/ParkourSim/ParkourSim.exe`; the packed bundle hash matches the production build.

## Real Minecraft continuous-library pass (2026-08-17)

### Goal

Make the real Java Edition capture hold attention like the supplied reference: continuous forward movement, frequent purposeful left/right and vertical changes, fewer unnecessary jumps, and one coherent 2–3 minute theme instead of ten repeated corridors.

### Decisions

- Replaced the low-amplitude sine route with ten deterministic, continuous route profiles. Each profile returns to the center at its boundary while varying laterally up to five blocks and vertically up to four blocks.
- Varied gap positions by section. The 480-block route now has 27 real two-block gaps; normal turns and stairs no longer trigger the jump animation.
- Set walk timing to four ticks per physical block, reduced jump height, shortened camera look-ahead, increased controlled yaw/pitch response, and allowed upward pitch for stair/vertical reveals.
- Rebuilt `library` as ten connected micro-scenes: lobby, shelf maze, stair atrium, reading gallery, archive, broken stacks, high-window gallery, balcony, attic, and domed exit hall.
- Kept narrower lava/nether/honey/cherry themes within theme-specific lateral safety limits so the new route does not intersect their walls.

### Files changed

- `D:/cursor/minecraft/minecraft-mod/src/main/java/com/parkoursim/director/CourseBuilder.java`
- `D:/cursor/minecraft/minecraft-mod/src/client/java/com/parkoursim/director/client/ParkourDirectorClient.java`
- Rebuilt and deployed `parkour-director-1.0.0.jar` to the installed Minecraft mods directory, the development runtime, and both packaged EXE runtime directories.

### Verification

- Gradle `build`: successful; main and client Java compilation passed.
- Deterministic route audit: 427 waypoints, 606 physical route blocks, 27 jumps, zero turn/stair false jumps, approximately 129.7 seconds one-way and 4.67 physical blocks/second.
- SHA-256 matched across the build artifact and all four deployed JAR copies (`C03820C61CAE79C...`).

### Unfinished work

- A live Minecraft capture comparison has not yet been performed because the new JAR requires the game process to restart before it can load.
- Geometry and camera rhythm should be materially closer to the reference. Exact lighting/material parity still requires a suitable resource pack and shader configuration.

### Recommended next step

Restart Java Edition, keep the EXE theme on `高层图书馆`, enter a single-player world, and let the director auto-build/run. Capture 20–30 seconds for the next comparison pass; tune only camera response and local obstacle density from that footage before adding shaders.

## Route clipping fix (2026-08-17)

- User footage showed spectator-camera X-ray/cutaway artifacts when the route intersected generated walls, overhead decoration, or natural terrain.
- `CourseBuilder.addPath` now writes a four-block-wide, four-block-high local air corridor directly above every traversed path block after decoration placement.
- Gap clearance is now six blocks wide and extends through `baseY + 9`, covering the complete jump arc and camera height.
- The change is limited to the route volume; it does not clear the surrounding landscape or change route geometry, speed, duration, or jump count.
- Gradle `build` passed. The rebuilt JAR was deployed to the installed mod directory, development runtime, and both EXE runtime directories. All copies match SHA-256 `AD793C258E5F5A0E58417D3131A657B4039D54CEA365A34D24706DBB5582268F`.
- Java Edition must be restarted and a fresh course generated before the fix is visible; previously generated blocks remain in the old course area.

## Reference-driven 2D route pass (2026-08-17)

### Evidence

- Compared two local captures (`06-58` lava and `06-29` library) with the 214-second reference at identical 720x1280/30 fps sampling.
- Encoding was not the limiting factor: both local captures had higher video bitrates than the reference.
- Estimated global image translation was 13.77 / 6.75 pixels per 0.1 seconds locally versus 26.92 in the reference. Mean camera rotation was 0.70 / 0.24 degrees per 0.1 seconds locally versus 2.70 in the reference.
- Reference palette change per three seconds measured 0.572 versus 0.390 (lava) and 0.120 (library). Local files had no audio stream; the reference included AAC audio and dynamic text overlays.

### Decisions and implementation

- Replaced the monotonic-Z course layout with a grid-folded two-dimensional route. Every 24 model blocks the course makes a real 90-degree turn, producing 19 cardinal turns across the full route.
- Route keyframes now return to center at every turn, preventing discontinuities. Gap locations were moved away from corner boundaries.
- Increased vertical profiles to a maximum eight-block elevation change while preserving smooth stair movement and gap-only jump animation.
- Increased FOV from 82 to 92, reduced walk/jump tick multipliers, shortened look-ahead from four to three waypoints, and increased smooth yaw/pitch response.
- Added a final route-protection pass after all theme geometry so later folded sections cannot overwrite earlier path blocks or camera headroom.
- Reworked lava visuals into 12-block palette bands (sandstone, red sandstone, stone, blackstone, deepslate, Nether brick, basalt, obsidian) with ten named sub-scenes.
- Reworked library shell/floor/path palettes by sub-scene and raised ceilings for the expanded vertical route. Wood, stone, cherry, deepslate, quartz, glass, and bookshelf regions now change within one coherent library theme.

### Verification

- Gradle `build` passed after the route transform and again after the final protection pass.
- Deterministic route audit: 427 waypoints, 19 true cardinal turns, 27 real gap jumps, zero false turn jumps, maximum adjacent horizontal segment 2.236 blocks, approximately 620.7 physical route blocks and 120.1 seconds one way.
- Route footprint is compact (`x=-5..29`, `z=0..245` relative to origin) and reaches eight blocks of planned elevation.
- All deployed JAR copies match SHA-256 `F72503964AC6A81D228EF74072916BF2A6B54CD522EDA2BDC13D40642487DB5E`.

### Recommended next step

Restart Java Edition, generate a fresh lava or library course, and record 20–30 seconds. Compare turn cadence and vertical reveals before adding shaders/resource packs or social-video overlays.

## Integrated shader, capture, and packaging pass (2026-08-17)

### Goal

Close the remaining visual gap in one deployment: improve real-game lighting, recorded color and sharpness, keep the output as clean gameplay-only footage, and remove the separate manual shader-download step.

### Decisions and implementation

- Bundled the exact Minecraft 26.2 releases `Iris 1.11.2+26.2`, `Sodium 0.9.1`, and `Complementary Reimagined r5.8.1` from Modrinth.
- The EXE installer now installs/replaces all managed Fabric components, copies the shader ZIP, enables it in `config/iris.properties`, and writes Complementary's MEDIUM profile values. Heavy colored-lighting and world-space reflection passes stay disabled to avoid the earlier black-screen/freeze behavior.
- Added a separate graphics readiness row in the EXE. The installer is now labeled as an install/repair action for the whole engine; the old shader-download button is only an official-project link.
- Switched real-window capture to Electron's display-media handler so the recorder still auto-selects the Minecraft game window. Capture explicitly requests `audio: false`.
- Removed the Reddit card, title/body fields, dynamic captions, and audio controls after the user clarified that only clean gameplay footage is wanted.
- Added high-quality canvas scaling, lightweight color/contrast enhancement, and a subtle recorded vignette. MP4 output now maps only the video stream and uses H.264 CRF 17 plus a mild unsharp pass.
- The Fabric director maximizes the Minecraft window once after entering a world, increasing the source resolution available to the vertical center crop.
- Installed the new files directly into `%APPDATA%/.minecraft` and synchronized them into the development runtime plus both packaged EXE runtime folders.

### Files changed

- `D:/cursor/minecraft/index.html`
- `D:/cursor/minecraft/src/style.css`
- `D:/cursor/minecraft/src/main.js`
- `D:/cursor/minecraft/src/minecraft.js`
- `D:/cursor/minecraft/electron/main.cjs`
- `D:/cursor/minecraft/tests/minecraft.test.mjs`
- `D:/cursor/minecraft/minecraft-mod/src/client/java/com/parkoursim/director/client/ParkourDirectorClient.java`
- Runtime and packaged copies of the director, Iris, Sodium, and Complementary files.

### Verification

- `npm test`: 8/8 tests passed after removing the caption-only test.
- `npm run build`: Vite production build passed.
- Gradle `build`: passed with the new GLFW maximize call.
- Both packaged `main.cjs` and `preload.cjs` hashes match their sources; Node syntax checks passed.
- All three runtime copies of every bundled JAR/ZIP match. Final SHA-256 values: director `19FEF30C7BC02BA076C590B469F9C89C5CC74548C8ED8FDEB1445955F06AE43D`, Iris `DF0E2CCDDAEA17B191EDA32B21C979E131BC9D4EF4F831113B50B461FC4A3804`, Sodium `DE406C7A0CA5E748DFBE44740278400882A44E3109E2584B243EC02D4003344B`, Complementary `3F1CD389E717B2E62F58EDFF222059B9C60DE71B14BB49B517EB58318CE35B15`.
- The final packaged entry points contain no Reddit/card/caption/system-audio controls; the active capture request is video-only. A 720x1280/30-fps conversion smoke test produced exactly one H.264 video stream and no audio stream.

### Remaining validation

- A live Minecraft render has not been launched automatically after deployment because shader/mod changes require a clean game restart and the launcher uses the user's Microsoft session.
- First live launch should confirm the GPU accepts the MEDIUM shader profile. If it still stalls on this machine, change only the profile to LOW; do not remove Iris/Sodium or revert the route/capture changes.

### Video-only capture compatibility fix

- The first video-only revision still used `navigator.mediaDevices.getDisplayMedia`, originally introduced for Windows loopback audio. The packaged runtime returned `Not supported` when recording.
- Restored the previously working Chromium desktop-window capture path: `getUserMedia` with `chromeMediaSource: desktop` and the selected Minecraft window source ID.
- Capture constraints explicitly set `audio: false`; the display-media session handler was removed.
- Added a regression test for the exact source ID and video-only constraints. Final suite: 9/9 passing; both packaged builds were rebuilt and synchronized.

## Latest live-capture comparison (07:58 clip)

- Compared the first 60 seconds of `minecraft-parkour-2026-08-17T07-58-32-504Z.mp4` with the original 214-second reference at 10 samples/second.
- Motion is now close: global translation `22.58` vs `26.92` pixels/0.1s, rotation `2.39` vs `2.70` degrees/0.1s, horizontal translation `14.99` vs `17.56`, and vertical translation `13.97` vs `16.85`.
- Darkness is the primary defect: 37.7% of sampled frames average below luminance 40, versus 6.3% in the reference; 42.6% of local pixels are below luminance 32, versus 13.0%.
- Mean saturation is `122.5` versus `175.6`. The lava course changes palettes frequently (`0.629` vs reference `0.572` per three seconds), but much of that change is an abrupt shift between bright sandstone and near-black stone rather than richer recognizable scenery.
- Full-frame sharpness is distorted by the reference's persistent outlined captions. Excluding the central caption band, the local gameplay measured `338.3` versus reference `286.2`; encoding/sharpness is not the current bottleneck.
- Visual review: the local route is often boxed in by close dark walls and the next landing point blends into the environment. The reference repeatedly exposes open depth, clear destinations, vegetation, buildings, windows, fences, lamps, and other readable landmarks.
- No implementation followed this comparison. Recommended order: lift shadow/ambient exposure and weaken the recorder vignette/contrast; add clear landing markers and camera clearance; replace material-only bands with continuous landmark-rich micro-scenes; optionally increase movement only 8–12% after lighting/composition is fixed.

## Shadow, landmark, and pacing pass (2026-08-17)

### Goal

Implement the four issues identified in the 07:58 comparison while preserving video-only capture: lift crushed shadows, make the lava theme warmer and more readable, expose clear landing destinations and coherent landmarks, and increase speed without restoring the earlier camera shake.

### Decisions and implementation

- Complementary now uses exposure `1.20`, contrast `0.95`, saturation `1.25`, vibrance `1.20`, ambient light `140`, cave lighting `180`, bloom `0.15`, and reduced lava fog. Colored lighting and world-space reflections remain disabled for GPU safety.
- Recorded frames now use `saturate(1.22) contrast(0.97) brightness(1.08)`. The edge vignette was reduced from `0.22` to `0.07`, removing the second layer of shadow crushing.
- The lava canyon's open interior widened from nine to seventeen model blocks. Lava remains beneath the route while the nearest enclosing walls are pushed farther from the camera.
- Removed 12-block full-wall palette flips. Each 48-block micro-scene now keeps one coherent shell palette and gains four wide illuminated gateways plus three side towers using scene-specific materials.
- Lava routes use a consistently readable sandstone family. Warm shroomlight landing markers now identify both sides of every real gap plus periodic navigation points.
- Normal route clearance increased to six blocks wide and five blocks high; lava clearance is eight blocks wide and six blocks high. Gateway supports and towers are deliberately outside that protected volume, while crossbeams sit above it.
- Walk/jump multipliers changed from `3.7/4.6` to `3.4/4.25`. Segment timing now preserves fractional tick remainder instead of rounding every segment, giving a measured model increase of `8.7%` rather than the `13.9%` integer-rounding spike.
- Opening the Launcher through the EXE reapplies the managed shader profile, so the visibility settings persist without asking the operator to adjust Complementary manually.

### Files changed

- `D:/cursor/minecraft/minecraft-mod/src/main/java/com/parkoursim/director/CourseBuilder.java`
- `D:/cursor/minecraft/minecraft-mod/src/client/java/com/parkoursim/director/client/ParkourDirectorClient.java`
- `D:/cursor/minecraft/src/minecraft.js`
- `D:/cursor/minecraft/electron/main.cjs`
- `D:/cursor/minecraft/tests/minecraft.test.mjs`
- Installed Complementary options at `%APPDATA%/.minecraft/shaderpacks/ComplementaryReimagined_r5.8.1.zip.txt`
- Rebuilt frontend and director copies in both packaged EXE directories.

### Verification

- Gradle `build`: successful after the final fractional-timing change.
- Frontend `npm test`: 11/11 passed, including new recorded-color and safe shader-profile checks.
- Vite production build: successful and synchronized to both packaged applications.
- Deterministic route timing audit: 427 points, 27 real jumps, 577.1 horizontal blocks, approximately 102.3 seconds one way, 5.64 horizontal blocks/second, and an 8.7% pacing increase.
- Director SHA-256 matches the build artifact, installed game mod, development runtime, and both packaged runtimes: `1D0652CE615F973BC70901F9776AAB8412FD08DF65111C3C77BDD92F394A13D9`.
- Both packaged `main.cjs` files match the source and pass `node --check`. Both packed frontend bundles contain the new color filter and contain no Reddit/card/caption/system-audio controls.

### Unfinished live validation

- The existing Java Edition process remained open during deployment and therefore still has the previous JAR loaded. A clean Java Edition restart and a freshly generated lava course are required before visual comparison.
- After restart, record 30–60 seconds. Re-run the established video metrics against the reference; expected focus is remaining semantic-scene density, not sharpness or encoding.

## 08:26 live comparison and output-directory pass (2026-08-17)

### New-video findings

- Analyzed `minecraft-parkour-2026-08-17T08-26-44-016Z.mp4`: 127.97 seconds, 720x1280/30 fps, H.264 video only, approximately 6.16 Mbps and 94 MB.
- The shadow fix succeeded. First-60-second luminance rose from `60.0` to `101.1`; dark frames below luminance 40 fell from 37.7% to zero and dark pixels fell from 42.6% to 2.8%.
- The correction now overshoots the reference: active-motion luminance is `107.3` versus `76.0`, saturation `129.9` versus `175.6`, and contrast `46.7` versus `37.1`. Visual review confirms blown shroomlight/glowstone highlights, an orange-monochrome route, and repeated illuminated tower motifs.
- The first roughly ten seconds are build/warm-up footage. Removing that interval changes motion from an apparently weak `18.44` global pixels/0.1s to `22.63`, close to the reference's `26.92`. Active frame change is `22.15` versus `22.93`, rotation `2.33` versus `2.70`, and palette change `0.601` versus `0.572`. The next pacing fix should therefore delay recording until the director signals ready, not increase raw movement speed.
- Some folded-route corners expose the original overworld/sky. A future visual pass should add distant corner backdrops while preserving the newly widened camera corridor.

### User-requested product changes

- Removed the director's one-time `glfwMaximizeWindow` call and its state field. Minecraft will now retain the user's own window state instead of maximizing every time a world opens.
- Added a persistent video output-directory picker to the EXE. On Windows with a D drive, the first-run default is `D:/方块跑酷模拟器视频`; otherwise it falls back to the user's Videos folder.
- The selected folder is stored in the app's small settings JSON, shown in the UI, reused by both real-Minecraft and simulator recordings, and opened by the existing folder button.
- Output filenames are reduced to a basename before joining the selected directory, preventing a suggested name from escaping the configured output folder.
- Existing videos are not moved from the old C-drive folder.

### Verification and deployment

- Frontend `npm test`: 13/13 passed, including output-directory integration and no-forced-maximize regression tests.
- Vite production build succeeded and was synchronized to both packaged EXE directories.
- Gradle `build` succeeded. All installed/runtime director copies match SHA-256 `F60C8B7359085DF7A68FD363C1AE79A0CE81F90777D76F60E05244B20EBD8CC6`.
- Both packaged `main.cjs` and `preload.cjs` copies match their sources and pass Node syntax checks; both packaged bundles contain the directory picker.

### Resource observation

- Current Java process: about 0.9 GB private memory / 0.73 GB working set.
- Two ParkourSim application instances were open (eight Electron processes total), using about 0.93 GB private memory / 1.08 GB working set together. One normal instance should use roughly half that application memory.
- RTX 4060 reported 1.71 GB of 8.19 GB VRAM in use, 8% GPU utilization, and 50 C after recording. The 720p MEDIUM-shader workload has comfortable headroom; duplicate EXE instances are the avoidable pressure.

### Automation state

- Current director has ten authored theme categories. `random` chooses one of those categories on each rebuild, but layouts remain deterministic and batch recording is not yet zero-touch.
- One direction takes approximately 102.3 seconds, each endpoint turnaround takes about 1.2 seconds, and the director reverses indefinitely. A full forward/back loop is approximately 207 seconds (3:27) and repeats until F9 or game exit.
- Full batch automation is feasible via an EXE-to-mod job/status protocol: choose a nonrepeating theme plus procedural seed, build in a reserved region, wait for `ready`, record for the selected duration, save MP4 to the configured directory, and advance to the next job. Seed-driven layout variation is required to produce more than the ten current fixed theme layouts.

## Seeded streaming routes and zero-touch recording (2026-08-17)

### Goal

Make every recording use a new route, support a single coherent theme for 10–15 minutes without reversing, and let the EXE automatically build, wait, record, save, and continue with the next video.

### Decisions and implementation

- `CourseBuilder` now accepts a 64-bit seed and generates an unbounded sequence of 48-block stages. Lateral keyframes, height profiles, gap positions, and micro-scene order are deterministic for that seed but differ between jobs.
- The director builds four opening stages before movement, then maintains four stages ahead of the camera. A 10- or 15-minute job gets enough one-way stages for its duration plus a 25-second safety buffer; endpoint reversal was removed.
- Every streamed stage reapplies the protected route corridor for itself and the immediately preceding folded stage, preventing a new foundation from overwriting the prior turn boundary.
- Added an EXE-to-mod properties protocol under `.minecraft/config`: the desktop app writes job ID, action, theme, seed, and duration; the mod writes building/running/finished/error status and progress. Recording starts only after the matching job reports `running`, eliminating the previous opening build footage.
- The real recorder now streams each MediaRecorder chunk directly into the selected D-drive output file instead of retaining the complete recording in renderer memory. On stop it converts the WebM to video-only H.264 MP4, removes the temporary WebM on success, then starts the next batch item.
- Added 5-, 10-, and 15-minute duration choices plus automatic 1/3/5/10-video batches. Every batch item receives a fresh cryptographic route seed; `random` also resolves to a fresh theme per item.
- A stopped or completed capture tells the mod to stop generating before MP4 conversion, preventing unnecessary world growth while encoding.
- Reduced the over-bright live result: Complementary exposure `1.10`, saturation `1.30`, vibrance `1.25`, bloom `0.10`; capture brightness reduced from `1.08` to `1.03`. The installed shader option file was updated too.
- Kept output video-only: no computer audio, captions, Reddit cards, or overlays.

### Files changed

- `D:/cursor/minecraft/minecraft-mod/src/main/java/com/parkoursim/director/CourseBuilder.java`
- `D:/cursor/minecraft/minecraft-mod/src/client/java/com/parkoursim/director/client/ParkourDirectorClient.java`
- `D:/cursor/minecraft/electron/main.cjs`
- `D:/cursor/minecraft/electron/preload.cjs`
- `D:/cursor/minecraft/src/main.js`
- `D:/cursor/minecraft/src/minecraft.js`
- `D:/cursor/minecraft/index.html`
- `D:/cursor/minecraft/tests/minecraft.test.mjs`
- Installed Complementary options and all packaged/runtime copies.

### Verification and deployment

- Gradle `compileJava compileClientJava` and full `build`: successful.
- Frontend `npm test`: 14/14 passed. Vite production build: successful.
- Packaged `main.cjs` and `preload.cjs` pass Node syntax checks.
- Source, installed-game, development-runtime, and both packaged director JARs match SHA-256 `733B7CBF008E73505995968950969F779EA9D4472802ECFFFF52CEF866BA3747`.
- Source and both packaged Electron main-process copies match SHA-256 `B9C36B275416969...`.
- Updated files are deployed to `D:/cursor/minecraft/release/ParkourSim` and `D:/cursor/minecraft/release/ParkourSim-Fixed-20260817`.

### Remaining live validation

- Minecraft must be restarted once so Fabric loads the new JAR and Complementary reloads the adjusted profile.
- A live 10-minute recording has not been produced automatically because it would create a large unsolicited file. First validation should use a 2-minute, one-video batch, confirm the opening begins after movement starts and the route never reverses, then use 10 or 15 minutes.

## Capture-source lock and custom batch count (2026-08-17)

- Investigated `minecraft-parkour-checker-2026-08-17T09-55-59-393Z.mp4`. The 179.97-second file recorded a Chrome/GitHub page for its full duration because the repository tab title contained `minecraft`; the old selector accepted any window title containing that word.
- Capture selection now accepts only real versioned game titles such as `Minecraft 26.2 - Singleplayer` or `Minecraft* 26.2`, and explicitly rejects Launcher, Chrome, Edge, Firefox, GitHub, VS Code, and Cursor titles.
- If the locked Minecraft capture track ends, recording stops immediately rather than continuing with invalid content.
- Replaced the fixed 1/3/5/10 batch selector with a numeric 1-999 field. Renderer validation normalizes non-integer or out-of-range input before starting.
- `npm test`: 14/14 passed, including GitHub/Chrome false-positive regressions. Vite production build passed and was synchronized to both packaged EXE directories.
- Minecraft does not need a restart for this desktop-only fix; the ParkourSim EXE must be closed and reopened to load the new bundle.
