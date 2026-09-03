import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {
  BRICK_PIECE_ROTATIONS,
  PHYSICS_GRID_COLS,
  PHYSICS_GRID_ROWS,
  brickPhysicsFrameState,
  canPlacePieceAt,
  createBrickPhysicsTimeline,
  isCompletedRowFull
} from "../schulte-grid-generator/src/tetris-engine.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("brick physics timeline is deterministic and runs repeated destruction cycles", () => {
  const first = createBrickPhysicsTimeline({seed: 42817, durationSeconds: 60, fps: 30, speed: 1, startLevel: 1});
  const second = createBrickPhysicsTimeline({seed: 42817, durationSeconds: 60, fps: 30, speed: 1, startLevel: 1});
  assert.deepEqual(first, second);
  assert.ok(first.events.length >= 14);
  assert.ok(first.events.every((event) => event.landFrame < event.blastFrame && event.blastFrame < event.endFrame));
  assert.ok(first.events.every((event) => event.blastFrame - event.landFrame >= 11));
  assert.ok(first.events.at(-1).scoreEnd > 2000);
  assert.ok(first.events.every((event) => event.debris.length >= 260));
});

test("wall layouts fill a 15 by 27 brick field around a continuous winding tunnel", () => {
  const timeline = createBrickPhysicsTimeline({seed: 99173, durationSeconds: 90, speed: 1.6, startLevel: 8});
  for (const event of timeline.events) {
    assert.equal(event.layout.surfaceRows.length, PHYSICS_GRID_COLS);
    assert.equal(event.layout.tunnel.length, PHYSICS_GRID_ROWS);
    assert.equal(event.layout.rows.length, PHYSICS_GRID_ROWS);
    assert.ok(event.layout.rows.flat().every(([start, end]) => start >= 0 && start <= end && end < PHYSICS_GRID_COLS));
    const centers = event.layout.tunnel.map((gap) => (gap.left + gap.right) / 2);
    assert.ok(centers.slice(1).every((center, index) => Math.abs(center - centers[index]) <= 1.5));
    assert.ok(event.targetX >= 2 && event.targetX + event.shapeWidth <= PHYSICS_GRID_COLS - 2);
    assert.ok(event.blastRow >= 10 && event.blastRow <= 11);
    assert.ok(event.layout.shoulderRow >= 3 && event.layout.shoulderRow <= 4);
    assert.ok(event.layout.surfaceRows.every((row) => row >= event.layout.shoulderRow && row <= event.blastRow + 1));
    assert.ok(event.layout.tunnel.every((gap) => gap.left === gap.right));
    assert.ok(event.layout.rows.slice(event.blastRow + 1).every((segments) => segments.reduce((sum, [start, end]) => sum + end - start + 1, 0) === PHYSICS_GRID_COLS - 1));
    assert.ok(event.spawnY >= 2 && event.spawnY <= 3);
    assert.equal(event.spawnX, event.targetX);
    for (let row = event.spawnY; row <= event.targetY; row++) assert.equal(canPlacePieceAt(event, event.targetX, row), true);
    assert.equal(canPlacePieceAt(event, event.targetX, event.targetY + 1), false);
    assert.equal(isCompletedRowFull(event, {includeLockedPiece: false}), false);
    assert.equal(isCompletedRowFull(event), true);
    assert.deepEqual(event.completionCells, event.shape.filter(([, row]) => event.targetY + row === event.blastRow).map(([col]) => event.targetX + col));
  }
});

test("frame state exposes falling, impact, debris and score growth", () => {
  const timeline = createBrickPhysicsTimeline({seed: 42817, durationSeconds: 60, startLevel: 4});
  const first = timeline.events[0];
  assert.equal(brickPhysicsFrameState(timeline, first.startFrame).fallProgress, 0);
  assert.equal(brickPhysicsFrameState(timeline, first.landFrame).fallProgress, 1);
  assert.equal(brickPhysicsFrameState(timeline, first.landFrame).phase, "locked");
  assert.equal(brickPhysicsFrameState(timeline, first.blastFrame - 1).blastProgress, 0);
  assert.equal(brickPhysicsFrameState(timeline, first.blastFrame - 1).phase, "locked");
  const impact = brickPhysicsFrameState(timeline, first.blastFrame + 8);
  assert.ok(impact.blastProgress > 0);
  assert.equal(impact.phase, "clearing");
  assert.equal(impact.activeBlasts[0].index, first.index);
  assert.ok(impact.score > first.scoreStart);
  assert.equal(brickPhysicsFrameState(timeline, 0).score, 400);
});

test("all seven falling pieces retain normalized tetromino shapes", () => {
  assert.deepEqual(Object.keys(BRICK_PIECE_ROTATIONS).sort(), ["I", "J", "L", "O", "S", "T", "Z"]);
  assert.equal(BRICK_PIECE_ROTATIONS.O.length, 1);
  assert.equal(BRICK_PIECE_ROTATIONS.I.length, 2);
  assert.equal(BRICK_PIECE_ROTATIONS.T.length, 4);
  assert.ok(Object.values(BRICK_PIECE_ROTATIONS).flat().every((shape) => shape.length === 4));
});

test("tetris module exposes brick physics controls and the local render worker", () => {
  const html = fs.readFileSync(path.join(root, "public", "tetris.html"), "utf8");
  const browser = fs.readFileSync(path.join(root, "public", "tetris.js"), "utf8");
  const server = fs.readFileSync(path.join(root, "scripts", "server.js"), "utf8");
  const worker = fs.readFileSync(path.join(root, "scripts", "tetris-render-job.js"), "utf8");
  assert.match(html, /<h1>俄罗斯方块视频<\/h1>/);
  assert.match(html, /24 × 43/);
  assert.match(html, /补齐消行/);
  assert.match(html, /启用游戏音效/);
  assert.match(html, /data-palette="gold"/);
  assert.match(html, /data-palette="wood"/);
  assert.doesNotMatch(html, /data-palette="slate"|data-palette="sand"/);
  assert.match(browser, /\/api\/tetris\/start/);
  assert.match(browser, /\/api\/tetris\/progress/);
  assert.match(server, /url\.pathname === "\/tetris"/);
  assert.match(server, /url\.pathname === "\/api\/tetris\/start"/);
  assert.match(server, /tetris-render-job\.js/);
  assert.match(worker, /TetrisGameWeb/);
  assert.match(worker, /soundEffectsEnabled/);
  for (const theme of ["brick", "gold", "wood"]) {
    for (const cue of ["drop", "lock", "crack", "clear", "debris"]) {
      const file = `tetris-${theme}-${cue}.wav`;
      assert.ok(fs.statSync(path.join(root, "schulte-grid-generator", "public", file)).size > 1000, `${file} should contain rendered audio`);
    }
  }
  const textures = ["tetris-brick-face.png", "tetris-concrete-light.png", "tetris-gold-face.png", "tetris-sandstone-glyphs.png", "tetris-oak-face.png", "tetris-oak-back.png", "tetris-plywood.png"];
  const textureGenerator = fs.readFileSync(path.join(root, "scripts", "generate-tetris-textures.js"), "utf8");
  const composition = fs.readFileSync(path.join(root, "schulte-grid-generator", "src", "TetrisGame.jsx"), "utf8");
  for (const file of textures) {
    assert.ok(fs.statSync(path.join(root, "schulte-grid-generator", "public", file)).size > 1000, `${file} should contain generated material texture`);
    assert.ok(textureGenerator.includes(file), `generator should write ${file}`);
    assert.ok(composition.includes(file), `composition should reference ${file}`);
  }
  assert.doesNotMatch(composition, /tetris-brick-mosaic|tetris-concrete-texture/);
  for (const theme of ["brick", "gold", "wood"]) assert.match(composition, new RegExp(`sfx: 'tetris-${theme}'`));
  assert.match(worker, /\["brick", "gold", "wood"\]/);
});

test("the wall is static between clears: next layout = locked wall - destroyed + refilled", () => {
  const timeline = createBrickPhysicsTimeline({seed: 42817, durationSeconds: 90, fps: 30, speed: 1.4});
  const toGrid = (layout) => layout.rows.map((segments) => {
    const row = new Uint8Array(PHYSICS_GRID_COLS);
    for (const [start, end] of segments) for (let col = start; col <= end; col++) row[col] = 1;
    return row;
  });
  const first = timeline.events[0];
  assert.ok(timeline.events.every((event) => event.blastRow === first.blastRow));
  assert.ok(timeline.events.every((event) => event.endFrame - event.blastFrame >= 21), "the refill needs 0.7 s before the layout switches");
  for (let index = 0; index + 1 < timeline.events.length; index++) {
    const event = timeline.events[index];
    const next = timeline.events[index + 1];
    // Shoulders and channel never change: everything below the cleared row is
    // identical between events; above it only the cavity cells may differ (checked below).
    assert.deepEqual(next.layout.tunnel, first.layout.tunnel);
    const current = toGrid(event.layout);
    const following = toGrid(next.layout);
    for (let row = event.blastRow + 1; row < PHYSICS_GRID_ROWS; row++) {
      assert.deepEqual([...following[row]], [...current[row]], `event ${index + 1} row ${row} below the seam must not move`);
    }
    // Blast: full row + tetromino remains + shoulder bricks in the next socket vanish;
    // then the row and the unused part of the old cavity grow back.
    const after = current.map((row) => Uint8Array.from(row));
    for (const [col, row] of event.shape) after[event.targetY + row][event.targetX + col] = 1;
    assert.ok(after[event.blastRow].every((cell) => cell === 1), "row must be full after the piece locks");
    for (let col = 0; col < PHYSICS_GRID_COLS; col++) after[event.blastRow][col] = 0;
    for (const [col, row] of event.craterCells) {
      assert.equal(after[row][col], 1, "crater cells must be existing bricks");
      assert.ok(row < event.blastRow);
      after[row][col] = 0;
    }
    for (const [col, row] of event.refillCells) {
      assert.equal(after[row][col], 0, "refilled cells must be empty after the blast");
      assert.ok(row <= event.blastRow);
      after[row][col] = 1;
    }
    for (let row = 0; row < PHYSICS_GRID_ROWS; row++) {
      assert.deepEqual([...following[row]], [...after[row]], `event ${index + 1} row ${row} should equal the previous wall minus destroyed plus refilled`);
    }
    assert.ok(event.craterCells.length <= 18, `crater should stay small, got ${event.craterCells.length}`);
      assert.ok(event.refillCells.every(([, row]) => row === event.blastRow), "only the cleared row comes back, under its own fragments");
      assert.ok(event.refillCells.length >= PHYSICS_GRID_COLS - 4, "most of the row comes back");
  }
  // The cavity wanders instead of always sitting in one place.
  assert.ok(new Set(timeline.events.map((event) => `${event.pieceId}:${event.targetX}`)).size >= 8);
});

test("flush-top orientations drop into sockets that match their silhouette", () => {
  const timeline = createBrickPhysicsTimeline({seed: 5150, durationSeconds: 120, speed: 1.4});
  for (const event of timeline.events) {
    if (event.pieceId === "S" || event.pieceId === "Z") continue;
    const topByColumn = new Map();
    for (const [col, row] of event.shape) topByColumn.set(col, Math.min(topByColumn.get(col) ?? Infinity, row));
    assert.ok([...topByColumn.values()].every((row) => row === 0), `${event.pieceId} should use a flush-top orientation`);
  }
});
