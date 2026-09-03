# 俄罗斯方块中视频模板

## Goal

Use the supplied 720x1280 gameplay reference as visual direction and add a new local mid-video module named `俄罗斯方块`.

## Decisions

- The reference was treated as visual input only. Its on-screen promotional text was not copied.
- The reusable motif is a reference-scaled 24x43 brick wall with a deep V-shaped landing pit, winding lower channel, falling rotating tetrominoes, score progression, horizontal structural blasts, camera shake, dust, and dense falling debris.
- The original classic 10x20 implementation was rejected after comparison with the supplied video. It was replaced with a deterministic physics-style timeline: a seeded 7-bag drives repeated impact cycles and spawns at least 260 independently animated fragments. The clear row is incomplete before landing, the locked tetromino fills it to exactly 40/40 cells, the completed row remains visible for about 0.45 seconds, and only then does clearing begin.
- The default output remains 60 seconds at 720x1280 and 30 FPS. The UI also exposes duration, speed, starting level, seed, 1-10 sample count, three palettes, editable hook/CTA text, and built-in-music volume.
- Each final-shape path is collision-tested one grid row at a time: every position from spawn to target is empty and `targetY + 1` must collide, preventing pieces from passing the first support row. Default timing is about 4.1 seconds per cycle with roughly 2.8 seconds of visible vertical fall.
- Existing Schulte Remotion dependencies and the bundled `focus-ambient.wav` are reused. Four deterministic local WAV effects (`tetris-drop.wav`, `tetris-lock.wav`, `tetris-clear.wav`, and `tetris-debris.wav`) add falling air, a crisp two-stage lock, a bright tonal clear, and 52 stereo granular rubble impacts. The music bed is ducked around gameplay feedback, and the UI exposes a separate sound-effects toggle and volume. No paid provider was added.
- The latest defaults use 1.4x speed (about 2 seconds of visible fall and roughly 3 seconds per cycle) and disable background music so physical feedback is not masked.
- Synthetic CSS brick gradients were replaced with a clean 8x8 brick mosaic and concrete texture extracted from uncaptioned regions of the user-supplied reference. Falling pieces, locked cells, wall rows and non-dust debris all sample those materials.
- Damage is staged: a jagged crack appears during the locked hold, the completed row fractures cell by cell from the impact point, then whole bricks, irregular chips and blurred dust follow different velocities and gravity. A fifth `tetris-crack.wav` layer supplies 28 stereo stone snaps before the clear and rubble tails.
- Existing administrator accounts receive the new sidebar item once through local-auth store migration version 27.

### Visual rework (same day, v6–v8)

The v5 output was compared frame-by-frame against the reference and judged too far off: flat tiled texture with baked-in grid lines, a dark muddy background, a 15-row-deep V pit with the cleared row at rows 20–22, a glowing "beam" on clear, and sparse upward-flying debris. The rework keeps the engine contract (deterministic events, collision-tested vertical path, completed row only after lock) and changes the look:

- Materials are now generated locally by `scripts/generate-tetris-textures.js` with a minimal PNG encoder: `tetris-brick-face.png` (240×240, 8×8 cells aligned to the 30 px render cell, terrazzo speckles, baked bevel and mortar groove) and `tetris-concrete-light.png` (360×320 warm light-grey concrete). The previous reference-cropped `tetris-brick-mosaic.png` / `tetris-concrete-texture.png` were removed.
- Bricks render as 2.5D cubes in one SVG: one textured front rect per run, a lit top face where nothing sits above, a lit right face where a run ends, blurred drop shadow to the lower-left, and gradient "slot" shading inside one-cell gaps. Rows above the cleared row are drawn as a second layer so they cover exposed top faces while settling.
- Wall profile: shoulders at rows 6–7, a shallow stepped valley whose bottom is the socket, cleared row at rows 13–15, and a one-cell staircase channel (vertical runs joined by single-column shifts) below. Pieces prefer flush-top orientations so the socket matches their silhouette; S/Z keep all rotations.
- Motion: the piece hovers for the first 30% of its fall window, then drops with ease-in; no rotation. On clear, each row cell fractures into four textured quads, the upper wall settles one row after 0.22 s over 0.26 s, the camera shakes on landing and on settle impact, and the score snaps to the new total.
- Debris: 700+ particles per event, 40% brick chunks / 48% chips / 12% dust, mostly downward initial velocity with 1650–2400 px/s² gravity, emission spread over ~0.4 s so the seam keeps pouring, per-particle darkening for contrast. The glow beam and screen flash were removed; a faint multiply haze remains.
- Palettes keep the same ids (`brick`, `slate`, `sand`); slate/sand apply CSS filters to the shared textures and concrete.

## Files changed

- `schulte-grid-generator/src/tetris-engine.js`
- `schulte-grid-generator/src/TetrisGame.jsx`
- `schulte-grid-generator/src/WebRoot.jsx`
- `schulte-grid-generator/public/tetris-{brick,gold,wood}-{drop,lock,crack,clear,debris}.wav` (gitignored, regenerate with the SFX script)
- `schulte-grid-generator/public/tetris-brick-face.png`
- `schulte-grid-generator/public/tetris-concrete-light.png`
- `schulte-grid-generator/public/tetris-gold-face.png`
- `schulte-grid-generator/public/tetris-sandstone-glyphs.png`
- `schulte-grid-generator/public/tetris-oak-face.png`
- `schulte-grid-generator/public/tetris-oak-back.png`
- `schulte-grid-generator/public/tetris-plywood.png`
- `scripts/generate-tetris-sfx.js`
- `scripts/generate-tetris-textures.js`
- `scripts/tetris-render-job.js`
- `scripts/server.js`
- `scripts/sidebar-modules.js`
- `scripts/local-auth.js`
- `public/tetris.html`
- `public/tetris.css`
- `public/tetris.js`
- `public/mid-video.html`
- `scripts/tetris-template.test.js`
- `scripts/sidebar-modules.test.js`
- `scripts/local-auth.test.js`
- `jobs/tetris-template/manifest.json`
- `docs/CURRENT_STATE.md`

## Tests performed

- `node --test scripts/tetris-template.test.js scripts/sidebar-modules.test.js scripts/local-auth.test.js` — 24 passed, including 5 physics-timeline/template tests.
- `node --check` passed for the server, render worker, browser controller, and shared physics engine; `git diff --check` also passed.
- Determinism and boundary tests cover repeated destruction cycles, the 40x68 wall, continuous channel motion, target/blast bounds, falling/impact/debris phases, score growth, and tetromino rotations.
- The superseded classic QA render is preserved at `outputs/tetris-template-qa.mp4` for comparison.
- Reference-matched Remotion QA render completed at `outputs/tetris-physics-qa-v2.mp4`.
- Five-frame contact sheet inspected at `outputs/tetris-physics-qa-v2-contact-sheet.jpg`; it confirms the dense brick wall, winding void, horizontal blast bands, and debris field across repeated cycles.
- Alignment/audio correction render completed at `outputs/tetris-physics-qa-v3-aligned-sfx.mp4`. Its six-frame sheet at `outputs/tetris-physics-qa-v3-aligned-sfx-contact-sheet.jpg` covers pre-lock, locked hold, clear, debris, and the second clear.
- First-cycle timing is explicit: land frame 34, locked frames 34-47, clear frame 48. Automated occupancy checks prove the row is incomplete before lock and complete only after the tetromino is included.
- Audio transient QA: 0.80-1.00 s baseline max -61.4 dB; landing window max -18.8 dB; clear window max -14.0 dB, confirming both effects are present above the music bed.
- Collision/ASMR correction render completed at `outputs/tetris-physics-qa-v4-collision-asmr.mp4`; the six-frame sheet at `outputs/tetris-physics-qa-v4-collision-asmr-contact-sheet.jpg` confirms a continuous top-to-pit descent, stationary first-contact lock, clear, and debris phases.
- First v4 event: spawn row 6, target row 19, land frame 84, clear frame 98. Automated tests verify the whole path is empty and row 20 blocks the next downward step. The same invariant passes across every event and all seven tetromino families.
- V4 audio QA: background max -66.2 dB, falling air -10.7 dB, lock -2.6 dB, clear -0.9 dB, debris -2.2 dB, with clear-band energy above 2.2 kHz reaching -5.5 dB. Full decode passes without clipping errors.
- A transient local `node_modules` omission of the lockfile-declared `@babel/parser@7.24.1` blocked the first v4 render attempt. It was restored offline from the existing package lock without changing package manifests; the normal Remotion composition check now succeeds without a temporary module path.
- Textured damage QA rendered at `outputs/tetris-physics-qa-v5-textured-crack.mp4`; eight inspected frames cover spawn, fast fall, pre-impact, lock, crack spread, cell-by-cell fracture, debris and the next spawn. The shared sheet is `outputs/tetris-physics-qa-v5-textured-crack-contact-sheet.jpg`.
- Final mix QA rendered at `outputs/tetris-physics-qa-v5b-textured-crack-mix.mp4` with background music disabled. AAC transient peaks: falling -10.5 dB, lock -2.6 dB, stone crack -0.6 dB and rubble -2.6 dB. Full FFmpeg decode passed; the peak stays below 0 dB.
- `ffprobe`: 720x1280, 30 FPS, H.264 video, AAC 48 kHz stereo audio, 12.053 seconds.
- Full FFmpeg null decode completed without errors.

### Visual rework QA (v6–v8)

- `node --test scripts/tetris-template.test.js scripts/sidebar-modules.test.js scripts/local-auth.test.js` — 25 passed. New assertions cover the 13–15 cleared-row range, shoulder rows 6–7, one-cell tunnel, spawn above the shoulders, flush-top orientations for I/O/T/L/J, and the new texture files/generator.
- `node --check` passed for the texture generator, render worker and engine; `git diff --check` clean.
- Reference frames were extracted from the supplied 60 s 720×1280 gameplay video (dense sheet at 0.3 s and a 0.1 s clear sequence) and compared side by side with each render.
- `outputs/tetris-physics-qa-v6-cubes.mp4` — first cube render; confirmed 3D wall, light concrete, shallow valley, stair channel. Debris judged too thin and same-colour as the wall.
- `outputs/tetris-physics-qa-v7-cubes-tuned.mp4` — muted rose brick, warmer concrete, chunkier debris, score snap.
- `outputs/tetris-physics-qa-v8-cubes-curtain.mp4` — final: 700+ darkened fragments with staggered emission form a cascading curtain like the reference. `ffprobe`: H.264 720×1280 30 fps, AAC 48 kHz stereo, 12.053 s; full FFmpeg null decode passed with zero errors. Slate and sand palettes checked with stills at frame 86.
- Render cost rose to roughly 2.9 s of wall-clock per output second at concurrency 4; the worker's estimate was raised to 3200 ms/s.

### Persistent wall (same day, v9)

The v8 output still regenerated the whole wall for every event, so the shoulder profile and channel visibly changed about 0.5 s after each clear. v9 makes the wall one state for the whole video:

- `createBrickPhysicsTimeline` now picks one cleared row (13–15), one shoulder row and one valley centre per seed, builds the shoulders once (`buildShoulders`) and an infinite one-cell staircase channel in wall coordinates (`buildTunnelPath`, wandering at most four columns from the centre). The region above the cleared row is a mutable grid that carries over between events.
- After a clear the wall *below* the cleared row rises one row (instead of the upper wall dropping), so the shoulders stay put, the channel scrolls up and a new row enters from below. When the channel top reaches the cleared row, the next piece's bottom cells must cover that gap, so pieces follow the channel's staircase and plug the crack.
- `choosePlacement` evaluates the drawn tetromino's flush-top rotations at every position compatible with the gap, rejects positions where the piece would not be supported (`isSupported`), and picks the one that destroys the fewest existing bricks; an O block is the guaranteed fallback.
- The next socket is carved by the current blast: `event.craterCells` lists the leftover cells above the row and the completion holes in the row below that fracture together with the completed row. `buildOccupancy` in `TetrisGame.jsx` destroys and fragments them with a small extra delay; `WallCubes` offsets rows below the cleared row upward by the settle amount.
- `snapshotLayout` derives each event's `layout.rows` from the persistent state, so `canPlacePieceAt` / `isCompletedRowFull` keep working unchanged.

QA: `node --test scripts/tetris-template.test.js` — 7 passed, including a new continuity test that rebuilds the post-clear grid (piece added, crater removed, rows below shifted up) and asserts it equals the next event's layout for every event in a 90 s timeline, with craters ≤ 12 cells. `outputs/tetris-physics-qa-v9-continuous.mp4` (12 s) was rendered; frames 86/88 and 174/176 (last frame of one event vs first frame of the next) show identical wall geometry with only the debris curtain changing, and the blast close-up shows the row and the crater fracturing together before the lower wall closes the gap.

### Gravity direction and camera follow (v10)

The user rejected the rising lower wall: gravity must pull the upper wall down. v10 keeps the engine model (cleared row fixed in model space) and changes only the renderer: `WallCubes` now offsets rows *above* the cleared row downward by the settle amount, and the whole scene is drawn one cell low at the start of every event after the first, easing back to zero over the next piece's hover and fall (`cameraOffset`, ease-in-out over `startFrame..landFrame`, about 2 s). Debris layers from earlier blasts are offset by `(blast.index - event.index) * CELL + cameraOffset` so the curtain does not jump at the boundary. Net effect: the shoulders drop with the clear, then the camera tilts down slowly and the framing is restored before the next landing. `outputs/tetris-physics-qa-v10-gravity.mp4`: frames 87/88 continuous, frame 148 back at the resting framing.

### Three themes, one engine (v11)

Three new reference videos were analysed (contact sheets, clear sequences, RMS envelopes): a red-brick/concrete wall (already matched), an Egyptian gold wall between sandstone pillars where every tetromino cell is a 2x2 patch of small gold bricks and clears throw bright flake bands, and a plywood box with large rounded orange oak cubes that tumble out. All three have no music, near silence between events, a sharp impact on landing and a 1.5–2 s granular debris tail.

- `TetrisGame.jsx` now has a `THEMES` table (`brick`, `gold`, `wood`) keyed by the existing `palette` prop; unknown values fall back to `brick`. A theme defines textures, backdrop, frame type (`none` / `pillars` / `plywood`), playfield inset, cube depth, fragment split (wood fractures whole cells), tints, debris look, HUD variant (`score` / `stone` / `level`) and sound prefix. The playfield is scaled into the frame interior (`sceneScale`), so the engine's 24x43 grid is unchanged.
- `Backdrop`, `Frame` and `Hud` components render the theme surroundings; the wood HUD shows `level:N` with a 12-segment bar like the reference.
- `debrisLook` switches particle shapes: brick rubble, thin bright gold flakes, or oversized textured oak blocks (one in four brick-kind particles) plus splinters.
- `scripts/generate-tetris-textures.js` adds `tetris-gold-face.png` (16x16 mini bricks per 240 px tile), `tetris-sandstone-glyphs.png` (carved registers of glyph marks), `tetris-oak-face.png` (rounded bevels, horizontal grain), `tetris-oak-back.png` and `tetris-plywood.png`.
- `scripts/generate-tetris-sfx.js` renders three five-cue sets `tetris-<theme>-{drop,lock,crack,clear,debris}.wav`. Brick: stone thud, band-passed crunch grains, sub boom and a 2 s rumble tail. Gold: inharmonic clank, dense metallic pings 1.4–7.6 kHz, rising shimmer. Wood: hollow knocks with fast pitch sink, snappy filtered bursts, 84-knock clatter. Legacy `tetris-{drop,lock,...}.wav` files are deleted by the generator. Cue lengths in `SoundEffects` were extended (lock 0.6 s, debris 2.1 s) and the lock is louder.
- `public/tetris.html/.js/.css` and `scripts/tetris-render-job.js` expose the three themes as 水泥红砖 / 埃及金砂岩 / 木箱橡木; the old `slate` / `sand` palettes are gone.

QA: `node --test scripts/tetris-template.test.js` — 7 passed (asserts all 15 wav cues, 7 textures, theme prefixes and the worker whitelist). Stills at frame 80 for all three themes were compared with the references; 12 s renders `outputs/tetris-physics-qa-v11-{brick,gold,wood}.mp4` were produced for review.

### Static wall, re-carved cavity (v12) — how the references really work

The user still saw a "scene change" after every clear in v11. A frame-by-frame difference curve (`tblend=difference` + `signalstats` YAVG) of v11 showed an isolated spike of ~17 at every event boundary (frames 87, 175, 263, 351) on top of the 2 s camera pan; the same analysis of the brick reference shows a flat ~5 baseline, a smooth 50-frame hump during each debris fall and a single hard cut at frame 100 (the reference is a montage of clips). Zooming into the reference cavity across 126→140→160→185→246→285 settled the mechanic:

- Shoulders, channel, wall height and camera never move. There is no settle and no pan.
- The cleared band fractures and pours down the wall face; **the band grows back in place under the rubble** (by frame 185 the wall is solid again at the same height), and only the cavity at the valley bottom changes shape to the next piece's socket.

v12 rebuilds engine and renderer on that model, replacing v9/v10's rising/dropping wall and camera:

- `tetris-engine.js`: `shoulders` and `tunnelPath` are built once and never change; the channel no longer scrolls (`snapshotLayout` uses `tunnelPath[row]` directly). Each event's `layout` is `shoulders − footprint` above the row, row minus completion holes, static channel below. `choosePlacement` tries seven offsets around the valley centre for every flush-top rotation, keeps supported positions, and picks randomly among those within one brick of the cheapest carve, so the cavity wanders without digging into the shoulders. `event.craterCells` now lists the locked tetromino's remains plus shoulder bricks inside the next footprint; new `event.refillCells` lists what grows back (the row except the next completion holes, and old-cavity shoulder bricks the next piece does not need). `landFrame` moved to 62 % of the cycle and the boundary is at least 0.7 s after the blast so the refill completes before the layout switches.
- `TetrisGame.jsx`: `settle`, `cameraOffset`, `blastOffset`, `shakeOffset` and `easeInOut` are gone; the scene is drawn at rest. `destroyedCells(event)` drives both occupancy and `blastFragments(event, seconds, split)`; fragments are computed for every entry in `state.activeBlasts`, so the fractured row keeps flying across the event boundary (this was the v11 spike). `buildOccupancy` removes destroyed cells as they fracture and adds refill cells back once `refillProgress` reaches 1 (per-cell start 0.24–0.46 s after the blast, 0.16 s growth, opacity + scale 0.55→1 while growing, drawn under the fragments). The new piece fades in over 6 frames.
- `public/tetris.html` copy now describes the static wall and the band growing back under the curtain.

QA: `node --test scripts/tetris-template.test.js` — 7 passed. The continuity test now asserts for every consecutive pair in a 90 s timeline: identical channel, identical rows below the seam, and `next.layout == (current + piece − row − craterCells + refillCells)` cell for cell, craters ≤ 12, refills within four rows of the seam, ≥ 8 distinct piece/position pairs, ≥ 21 frames between blast and boundary. `outputs/tetris-physics-qa-v12-{brick,gold,wood}.mp4` (12 s each): the brick difference curve has no isolated spikes (max 8, boundary frame 88 reads 7.4 between 7.3 and 7.1 neighbours), wood likewise; gold's flagged frames are encoder re-quantisation on the static pillars (static crops differ by 1–2 levels, visually identical). Contact sheets of frames 64→100 for all three themes show identical shoulders/channel before and after each clear with only the cavity changing.

### Reference scale, heavy rubble and ASMR impacts (v13)

With continuity solved, a side-by-side of v12 against the brick reference still differed in four visible ways (cube scale, rubble mass, wall relief, colour) and the audio differed in kind: the reference's waveform is discrete hard knocks in clusters with silence between; ours was a smooth filtered-noise wash. v13 addresses both.

Picture:
- Grid changed from 24x43 (30 px) to **15x27 (48 px)** — `PHYSICS_GRID_COLS/ROWS` in the engine, `CELL` in `TetrisGame.jsx`. Wall width is still 720 px so theme insets and `sceneScale` are unchanged. Cleared row 10–11, shoulder (peak) row 3–4, spawn row 2–3; placement bounds 2..COLS-2; channel wanders ≤ 3 columns.
- `buildShoulders` now makes two steep peaks at the frame edges with a deep V (slope 0.72–0.88 rows per column, rare bumps). `socketFootprint` widens the socket by one column on each side over the two rows above the seam, so the valley bottom reads as a cave like the reference (crater bound in the test raised to 18).
- Textures regenerated at the 48 px cell (`CELL=48`, `BRICK_CELLS=5`, still 240 px tiles): brick face is deeper terracotta (160/80/72 base) with a 3 px darker mortar, scaled bevels and 2.5x speckles; gold mini-bricks are 24 px with 2 px mortar; oak radius 8 / groove 3.
- Cube depths and shadows scaled (`depth` 11/12, 6/7, 13/14; shadow offset -14/+20, blur 7; piece drop-shadow -13/20/9). Rubble look is darker (`brightness 0.55–1.0`) with a deep shaded underside and lit top edge; debris mix is 50 % chunks / 40 % chips / 10 % dust with chunks a third to two thirds of a cube. Row fragments barely lift (`vy -30..170`) and the collapse propagates outward from the impact (`distanceDelay` up to 0.26 s, fragment delay 0.016 s per column) so the rubble arrives in waves rather than the whole width letting go at once.
- HUD score/headline were compacted (score 40–42 px at top 0, headline at top 48) so the hovering piece at row 2 (y ≥ 96) never crosses the headline box.

Audio (`scripts/generate-tetris-sfx.js` rewritten):
- Three material models — `STONE`, `METAL`, `WOOD` — each an impact recipe: fundamental range, partial ratios and gains, damping range, pitch sink, click level, lowpass (3.6 kHz / 12 kHz / 3.4 kHz) and a low body thud. `renderImpacts` sums individual impacts (differentiated-noise click under a 3 ms envelope plus damped partials with a fast pitch sink); `impacts()` places them along a power curve, `hump()` as a skewed density hump.
- The five cues per theme are now: `drop` a barely audible air whisper (played at 5 %); `lock` seven knocks plus a body thud; `crack` a 36-impact burst over one thud; `clear` two dense humps (150 impacts peaking at 0.16 s, 140 peaking at 0.76 s) with heavy chunks and a second thud between them; `debris` a sparse fading tail of 90 knocks. No hiss, rumble or shimmer layers remain. `SoundEffects` volumes rebalanced: lock 0.6, crack 0.75, clear 0.95, debris 0.7.

QA: `node --test scripts/tetris-template.test.js` — 7 passed with the new grid bounds. `outputs/tetris-physics-qa-v13-{brick,gold,wood}.mp4` (12 s each): frame-difference curves have no isolated spikes (brick max 12.2 during the collapse; gold's flagged frames are again encoder re-quantisation on static pillars). Side-by-side stills against the reference at the same phases show matching cube scale, wall relief, cavity, terracotta colour and a comparable rubble mass. Spectrograms of one clear (reference vs ours) now both show discrete vertical transients concentrated below ~2 kHz in two bursts with a sparse tail and silence between events; the reference's bursts are still somewhat louder relative to the landing than ours.

### Peel-off refill, permanent cavity (v14)

The user still saw the row "being born" after v13: the refill was an animated 0.16 s scale/opacity grow-in that ran while the rubble was already thin, so it read as new bricks appearing out of nowhere. The reference never shows a refill at all — the cracked row sits in place, then slides off as rubble and there are bricks underneath. v14 reproduces that mechanically instead of hiding it:

- `TetrisGame.jsx`: `blastFragments` now has two phases per destroyed cell. For `LINGER = 0.36 s` the quads stay on the cell (split 5 px apart, ±2 px wobble, ±8° rock, dark crack strokes fading in, drawn 12 % oversize and extended over any exposed top/right cube face computed from the pre-blast grid), then they drop with the previous kinematics for `FRAGMENT_FALL = 0.95 s`. `buildOccupancy` flips a refilled row cell back to 1 exactly `REFILL_LAG = 0.14 s` after it fractured — while its own fragments still cover it — with no animation. The `growing` layer, `REFILL_START/SPREAD/DURATION` and `refillProgress` are gone. Because every swap (cell out, cell back) happens under quads that cover that cell, no frame can show either transition; the difference curve is the proof (below).
- `tetris-engine.js`: only the cleared row comes back (`refillCells` ⊂ row), because only row cells have fragments sitting on them. The cavity above is now permanent: `upper` is carved in place each event and never restored. Since `choosePlacement` prefers zero-carve positions, the cave stops growing after 1–2 events (2–3 shoulder cells total for seeds 42817/7/99) and then only the tetromino's remains fracture with the row. Debris particles start 0.28 s later so the curtain pours when the quads let go; `activeBlasts` window widened to 2.6 s.
- Audio: the `clear` cue now starts at blast + 0.32 s and `debris` at blast + 0.36 s + 2 frames, so the crack burst plays while the row cracks in place and the dense knocking arrives with the pour. Music duck extended to 1.2 s after the blast.
- `tetris-template.test.js`: refills must all lie in the cleared row and cover at least COLS − 4 cells; the wall-equality check is unchanged and still passes with the permanent cavity.

QA: `node --test scripts/tetris-template.test.js` — 7 passed. `outputs/tetris-physics-qa-v14-{brick,gold,wood}.mp4` (12 s each): frame-difference curves are smooth 50-frame humps per clear with no isolated spikes (brick max 12.4, gold 8.5, wood 9.6). 1:1 crops of brick frames 73/78 show the row cracked into quarters in place and then quads sliding off with intact bricks underneath; frames 66→100 show identical wall everywhere except the enlarged cavity. Brick waveform of one cycle: landing knock, crack burst, dense pour starting ~0.33 s later, second wave at ~1.1 s, sparse tail, silence. One transient Chrome render glitch (a single fully blank frame at 265 in one of four identical renders, absent in the sequence render and in the two re-renders) was observed; it is not deterministic and not caused by the composition, but production renders should still be spike-checked with the `tblend=difference` curve before publishing.

## Unfinished work

- The module generates and downloads local samples. It is not yet registered as a scheduled auto-publish task type.
- The reference collapse looks like a single heavy 3D rigid-body mass; ours is a dense 2D particle curtain. If more weight is wanted, the next lever is fewer, larger chunks (0.5–0.9 cell) with slower rotation and a short pile-up at the bottom of the frame.
- The reference-inspired physics effect intentionally uses original copy and programmatically rendered materials rather than the source video's promotion banner or proprietary assets.
- `*.wav` is gitignored, so a fresh checkout must run `node scripts/generate-tetris-sfx.js`; textures can be regenerated with `node scripts/generate-tetris-textures.js`.
- With the permanent cavity the cave shape settles after two events and then only the piece variety changes; if more variation is wanted, let `choosePlacement` occasionally accept a one-brick carve (the row-refill mechanism does not depend on it).

## Recommended next step

Open `/tetris`, render one 60-second production sample per theme with the preferred copy, review them against `outputs/tetris-physics-qa-v14-{brick,gold,wood}.mp4` and the reference videos, then decide whether this template should also join the scheduled official-publishing queue. If the wood theme should match its reference more closely, the next step is a wider (2–3 cell) channel and rigid-body toppling of the cleared row, which needs engine support.
