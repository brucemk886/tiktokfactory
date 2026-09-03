// 15 chunky cubes across the 720 px frame (48 px each), like the reference walls.
export const PHYSICS_GRID_COLS = 15;
export const PHYSICS_GRID_ROWS = 27;

const BASE_PIECES = Object.freeze({
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  T: [[0, 0], [1, 0], [2, 0], [1, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
});

const PIECE_IDS = Object.keys(BASE_PIECES);
export const BRICK_PIECE_ROTATIONS = Object.freeze(Object.fromEntries(
  PIECE_IDS.map((pieceId) => [pieceId, buildRotations(BASE_PIECES[pieceId])]),
));

// Orientations whose every column starts at the top row drop into a socket that
// matches their silhouette exactly, which is how the reference footage reads.
// S and Z have no such orientation, so they fall back to every rotation.
const FLUSH_TOP_ROTATIONS = Object.freeze(Object.fromEntries(
  PIECE_IDS.map((pieceId) => {
    const flush = BRICK_PIECE_ROTATIONS[pieceId].filter(isFlushTopShape);
    return [pieceId, flush.length ? flush : BRICK_PIECE_ROTATIONS[pieceId]];
  }),
));

export function createBrickPhysicsTimeline({
  seed = 42817,
  durationSeconds = 60,
  fps = 30,
  speed = 1.4,
  startLevel = 1,
} = {}) {
  const normalizedSeed = clampInteger(seed, 1, 999999, 42817);
  const normalizedDuration = clampNumber(durationSeconds, 12, 180, 60);
  const normalizedFps = clampInteger(fps, 1, 120, 30);
  const normalizedSpeed = clampNumber(speed, 0.6, 2.5, 1);
  const normalizedLevel = clampInteger(startLevel, 1, 20, 1);
  const totalFrames = Math.round(normalizedDuration * normalizedFps);
  const cycleFrames = Math.max(80, Math.round(normalizedFps * 4.1 / normalizedSpeed));
  const rng = createSeededRandom(normalizedSeed);
  const bag = [];
  let score = normalizedLevel * 100;
  const events = [];

  // Like the reference videos, the wall is static for the whole video: shoulders,
  // channel and wall height never move and the camera never moves. The cavity at the
  // valley bottom is permanent: whatever a socket carves out of the shoulders stays
  // carved, and since placement prefers positions that carve nothing, the cavity settles
  // into a stable cave after a few cycles. The blast destroys the completed row, the
  // locked tetromino and any shoulder cells in the next socket's footprint. The row's
  // cells come back while their own fragments still sit in place on top of them, so
  // when the rubble slides away it reveals bricks — the "skin peels off" look of the
  // reference — and the next event starts from exactly the state this one ends in.
  const blastRow = 10 + Math.floor(rng() * 2);
  const shoulderRow = 3 + Math.floor(rng() * 2);
  const center = clampInteger(Math.floor(PHYSICS_GRID_COLS / 2) + Math.floor(rng() * 5) - 2, 5, PHYSICS_GRID_COLS - 6, 7);
  const tunnelPath = buildTunnelPath({seed: normalizedSeed, blastRow, center, length: PHYSICS_GRID_ROWS});
  const upper = buildShoulders({seed: normalizedSeed, blastRow, shoulderRow, center});
  const gapBelow = tunnelPath[blastRow + 1];
  let placement = choosePlacement({rng, bag, upper, blastRow, gapBelow, center});

  for (let startFrame = 0, index = 0; startFrame < totalFrames + cycleFrames; startFrame += cycleFrames, index++) {
    const {pieceId, shape, targetX, targetY, completionLocalRow} = placement;
    const shapeWidth = Math.max(...shape.map(([x]) => x)) + 1;
    const shapeHeight = Math.max(...shape.map(([, y]) => y)) + 1;
    for (const [col, row] of placement.footprint) upper[row][col] = 0;
    const completionCells = shape.filter(([, row]) => row === completionLocalRow).map(([col]) => targetX + col);
    const layout = snapshotLayout({upper, blastRow, shoulderRow, tunnelPath, eventIndex: index, completionCells});

    const next = choosePlacement({rng, bag, upper, blastRow, gapBelow, center});
    const nextCompletion = new Set(next.shape.filter(([, row]) => row === next.completionLocalRow).map(([col]) => next.targetX + col));
    // Cells above the row that fracture with it: the tetromino's remains and shoulder
    // bricks standing where the next piece has to pass.
    const craterCells = shape
      .filter(([, row]) => targetY + row < blastRow)
      .map(([col, row]) => [targetX + col, targetY + row]);
    for (const [col, row] of next.footprint) {
      if (upper[row][col] === 1) craterCells.push([col, row]);
    }
    // Row cells that come back underneath their own lingering fragments: the whole row
    // except the next socket's completion holes.
    const refillCells = [];
    for (let col = 0; col < PHYSICS_GRID_COLS; col++) {
      if (!nextCompletion.has(col)) refillCells.push([col, blastRow]);
    }

    // The next event starts at least 0.7 s after the blast so the cleared row has fully
    // grown back under the rubble before the layout switches.
    const landFrame = startFrame + Math.round(cycleFrames * 0.62);
    const lockHoldFrames = Math.max(11, Math.round(normalizedFps * 0.45));
    const blastFrame = Math.min(startFrame + cycleFrames - Math.round(normalizedFps * 0.7), landFrame + lockHoldFrames);
    const scoreIncrement = index < 6 ? 100 : 100 * (1 + Math.floor(index / 5)) + Math.floor(rng() * 3) * 50;
    const scoreStart = score;
    score += scoreIncrement;
    const event = {
      index,
      pieceId,
      shape,
      shapeWidth,
      shapeHeight,
      targetX,
      targetY,
      spawnX: targetX,
      spawnY: clampInteger(shoulderRow - shapeHeight - 1, 2, 3, 2),
      startFrame,
      landFrame,
      lockHoldFrames,
      blastFrame,
      endFrame: startFrame + cycleFrames,
      blastRow,
      blastRows: 1,
      completionLocalRow,
      completionCells,
      craterCells,
      refillCells,
      scoreStart,
      scoreEnd: score,
      level: normalizedLevel + Math.floor(index / 7),
      layout,
    };
    event.debris = createDebrisParticles(normalizedSeed, event, 700 + (index % 3) * 40);
    events.push(event);
    placement = next;
  }

  return {
    seed: normalizedSeed,
    durationSeconds: normalizedDuration,
    totalFrames,
    fps: normalizedFps,
    speed: normalizedSpeed,
    startLevel: normalizedLevel,
    initialScore: normalizedLevel * 100,
    cycleFrames,
    events,
  };
}

export function brickPhysicsFrameState(timeline, frame) {
  const events = timeline?.events || [];
  const safeFrame = Math.max(0, Number(frame) || 0);
  if (!events.length) return {event: null, fallProgress: 0, blastProgress: 0, score: timeline?.initialScore || 0, activeBlasts: []};
  let event = events[0];
  for (const candidate of events) {
    if (candidate.startFrame > safeFrame) break;
    event = candidate;
  }
  const fallProgress = clampNumber(
    (safeFrame - event.startFrame) / Math.max(1, event.landFrame - event.startFrame),
    0,
    1,
    0,
  );
  const blastProgress = safeFrame < event.blastFrame ? 0 : clampNumber(
    (safeFrame - event.blastFrame) / Math.max(1, event.endFrame - event.blastFrame),
    0,
    1,
    0,
  );
  // The counter snaps to the new total the moment the row bursts, like the reference.
  const scoreProgress = blastProgress > 0 ? 1 : 0;
  const lockProgress = safeFrame < event.landFrame ? 0 : clampNumber(
    (safeFrame - event.landFrame) / Math.max(1, event.blastFrame - event.landFrame),
    0,
    1,
    0,
  );
  const activeBlasts = events.filter((candidate) => {
    const age = safeFrame - candidate.blastFrame;
    return age >= 0 && age <= timeline.fps * 2.6;
  });
  return {
    event,
    phase: safeFrame < event.landFrame ? 'falling' : safeFrame < event.blastFrame ? 'locked' : 'clearing',
    fallProgress,
    lockProgress,
    blastProgress,
    score: Math.round(event.scoreStart + (event.scoreEnd - event.scoreStart) * scoreProgress),
    level: event.level,
    activeBlasts,
  };
}

export function isCompletedRowFull(event, {includeLockedPiece = true} = {}) {
  if (!event?.layout?.rows || !Number.isInteger(event.blastRow)) return false;
  const occupied = new Set();
  for (const [start, end] of event.layout.rows[event.blastRow] || []) {
    for (let col = start; col <= end; col++) occupied.add(col);
  }
  if (includeLockedPiece) {
    for (const [col, row] of event.shape || []) {
      if (event.targetY + row === event.blastRow) occupied.add(event.targetX + col);
    }
  }
  return occupied.size === PHYSICS_GRID_COLS;
}

export function canPlacePieceAt(event, x, y) {
  if (!event?.layout?.rows || !Array.isArray(event.shape)) return false;
  return event.shape.every(([col, row]) => {
    const boardCol = Math.round(x) + col;
    const boardRow = Math.round(y) + row;
    if (boardCol < 0 || boardCol >= PHYSICS_GRID_COLS || boardRow >= PHYSICS_GRID_ROWS) return false;
    if (boardRow < 0) return true;
    return !rowContainsColumn(event.layout.rows[boardRow], boardCol);
  });
}

// The cleared row bursts outward and then falls as a dense curtain in front of
// the wall, so most fragments start with little upward velocity and heavy gravity.
export function createDebrisParticles(seed, event, count = 460) {
  const rng = createSeededRandom(seed + event.index * 104729 + 17);
  const impactX = event.targetX + event.shapeWidth / 2;
  return Array.from({length: count}, (_, index) => {
    const kind = index < count * 0.5 ? 'brick' : index < count * 0.9 ? 'chip' : 'dust';
    const originX = rng() * PHYSICS_GRID_COLS;
    const outward = originX < impactX ? -1 : 1;
    // The collapse spreads outward from the impact: the far ends let go up to 0.26 s later.
    const distanceDelay = Math.abs(originX - impactX) / PHYSICS_GRID_COLS * 0.26;
    // Sizes are in cells (48 px): chunks are a third to two thirds of a cube.
    const size = kind === 'brick' ? 0.34 + rng() * 0.3 : kind === 'chip' ? 0.15 + rng() * 0.18 : 0.3 + rng() * 0.4;
    const spread = kind === 'brick' ? 150 : kind === 'chip' ? 230 : 200;
    const liftMin = kind === 'brick' ? -70 : kind === 'chip' ? -130 : -60;
    const liftRange = kind === 'brick' ? 240 : kind === 'chip' ? 360 : 170;
    return {
      index,
      kind,
      originX,
      originY: event.blastRow + 0.5 + (rng() - 0.5) * (kind === 'dust' ? 1.6 : 1.2),
      width: size * (0.78 + rng() * 0.44),
      height: size * (0.72 + rng() * 0.5),
      velocityX: (rng() - 0.5) * spread + outward * 26,
      velocityY: liftMin + rng() * liftRange,
      gravity: (kind === 'dust' ? 520 : 1650) + rng() * (kind === 'dust' ? 380 : 750),
      rotation: rng() * 360,
      rotationSpeed: (rng() - 0.5) * (kind === 'brick' ? 480 : 960),
      shade: index % 7,
      // The row crumbles in place for about 0.3 s before it pours, then fragments keep
      // coming out of the seam for a while, producing a cascading curtain.
      delay: 0.28 + distanceDelay + rng() ** 1.6 * 0.42,
      tone: 0.66 + rng() * 0.34,
    };
  });
}

// Initial shoulders: two steep stepped peaks with a deep V valley between them, like
// the reference walls; the valley bottom sits two rows above the cleared row so a
// typical two-row tetromino needs almost no extra carving.
function buildShoulders({seed, blastRow, shoulderRow, center}) {
  // About four to five rows of drop over the seven columns from the frame edge to the
  // centre, so the peaks sit at the edges of the frame.
  const slope = 0.72 + (hash(seed, 41) % 3) * 0.08;
  const skew = ((hash(seed, 43) % 3) - 1) * 0.08;
  const upper = Array.from({length: blastRow}, () => new Uint8Array(PHYSICS_GRID_COLS));
  for (let col = 0; col < PHYSICS_GRID_COLS; col++) {
    const distance = Math.abs(col - center);
    const sideSlope = Math.max(0.6, slope + (col < center ? skew : -skew));
    const bump = hash(seed, col, 53) % 6 === 0 ? 1 : 0;
    const surface = clampInteger(blastRow - 2 - Math.floor(distance * sideSlope) + bump, shoulderRow, blastRow, blastRow);
    for (let row = surface; row < blastRow; row++) upper[row][col] = 1;
  }
  return upper;
}

// One-cell staircase channel below the cleared row, starting under the valley centre
// and wandering at most four columns from it: vertical runs joined by single-column
// shifts. Rows at or above the cleared row are never channel rows.
function buildTunnelPath({seed, blastRow, center, length}) {
  const path = new Array(length).fill(center);
  const minCenter = Math.max(2, center - 3);
  const maxCenter = Math.min(PHYSICS_GRID_COLS - 3, center + 3);
  let current = center;
  let direction = hash(seed, 3) % 2 ? 1 : -1;
  let runRemaining = 2 + hash(seed, 5) % 3;
  let shiftsLeft = 3 + hash(seed, 7) % 5;
  for (let row = blastRow + 1; row < length; row++) {
    if (runRemaining === 0) {
      current = clampInteger(current + direction, minCenter, maxCenter, current);
      runRemaining = 1 + hash(seed, row) % 3;
      shiftsLeft--;
      if (shiftsLeft <= 0 || current <= minCenter || current >= maxCenter) {
        direction *= -1;
        shiftsLeft = 3 + hash(seed, row, 11) % 5;
      }
    } else {
      runRemaining--;
    }
    path[row] = current;
  }
  return path;
}

// Picks the next tetromino and where it lands. Its bottom row always completes the
// cleared row. Positions near the valley centre are tried in random order; among the
// ones that keep the piece supported, a random pick from the cheapest (fewest shoulder
// bricks to blow out) wins, so the cavity wanders without digging into the shoulders.
function choosePlacement({rng, bag, upper, blastRow, gapBelow, center}) {
  if (!bag.length) bag.push(...shuffled(PIECE_IDS, rng));
  const pieceId = bag.shift();
  const offsets = shuffled([-3, -2, -1, 0, 1, 2, 3], rng);
  const evaluate = (id, shape, targetX) => {
    const shapeWidth = Math.max(...shape.map(([x]) => x)) + 1;
    if (targetX < 2 || targetX + shapeWidth > PHYSICS_GRID_COLS - 2) return null;
    const completionLocalRow = chooseCompletionRow(shape);
    const targetY = blastRow - completionLocalRow;
    const footprint = socketFootprint(shape, targetX, targetY, blastRow);
    if (!isSupported({shape, targetX, targetY, upper, footprint, blastRow, gapBelow})) return null;
    const cost = footprint.reduce((sum, [col, row]) => sum + upper[row][col], 0);
    return {pieceId: id, shape, targetX, targetY, completionLocalRow, footprint, cost};
  };
  const candidates = [];
  for (const shape of shuffled(FLUSH_TOP_ROTATIONS[pieceId], rng)) {
    const shapeWidth = Math.max(...shape.map(([x]) => x)) + 1;
    for (const offset of offsets) {
      const candidate = evaluate(pieceId, shape, center - Math.floor(shapeWidth / 2) + offset);
      if (candidate) candidates.push(candidate);
    }
  }
  if (!candidates.length) {
    for (const targetX of [center, center - 1]) {
      const candidate = evaluate('O', BRICK_PIECE_ROTATIONS.O[0], targetX);
      if (candidate) candidates.push(candidate);
    }
  }
  const minCost = Math.min(...candidates.map((candidate) => candidate.cost));
  const cheap = candidates.filter((candidate) => candidate.cost <= minCost + 1);
  return cheap[Math.floor(rng() * cheap.length)];
}

// The piece must stop on the cleared row: at least one cell has a brick directly
// beneath it once the socket has been carved.
function isSupported({shape, targetX, targetY, upper, footprint, blastRow, gapBelow}) {
  const carved = new Set(footprint.map(([col, row]) => `${col}:${row}`));
  const own = new Set(shape.map(([col, row]) => `${targetX + col}:${targetY + row}`));
  return shape.some(([col, row]) => {
    const boardCol = targetX + col;
    const below = targetY + row + 1;
    if (own.has(`${boardCol}:${below}`)) return false;
    if (below < blastRow) return upper[below][boardCol] === 1 && !carved.has(`${boardCol}:${below}`);
    if (below === blastRow) return true;
    return boardCol !== gapBelow;
  });
}

// Cells above the cleared row that must be empty for the piece to drop straight in:
// the piece's own cells plus everything above them in the same columns, widened by one
// column on each side over the two rows above the seam so the socket reads as a cave
// like the reference rather than a tight silhouette.
function socketFootprint(shape, targetX, targetY, blastRow) {
  const bottomByColumn = new Map();
  for (const [col, row] of shape) bottomByColumn.set(col, Math.max(bottomByColumn.get(col) ?? -1, row));
  const cells = [];
  for (const [col, bottom] of bottomByColumn) {
    const limit = Math.min(blastRow - 1, targetY + bottom);
    for (let row = 0; row <= limit; row++) cells.push([targetX + col, row]);
  }
  const shapeWidth = Math.max(...shape.map(([x]) => x)) + 1;
  for (const col of [targetX - 1, targetX + shapeWidth]) {
    if (col < 0 || col >= PHYSICS_GRID_COLS) continue;
    for (let row = Math.max(0, blastRow - 2); row < blastRow; row++) cells.push([col, row]);
  }
  return cells;
}

function snapshotLayout({upper, blastRow, shoulderRow, tunnelPath, eventIndex, completionCells}) {
  const completion = new Set(completionCells);
  const rows = [];
  const tunnel = [];
  const surfaceRows = new Array(PHYSICS_GRID_COLS).fill(blastRow + 1);
  for (let row = 0; row < PHYSICS_GRID_ROWS; row++) {
    const cells = [];
    const gap = row > blastRow ? tunnelPath[row] : -1;
    const column = tunnelPath[Math.max(blastRow + 1, row)];
    tunnel.push({left: column, right: column});
    for (let col = 0; col < PHYSICS_GRID_COLS; col++) {
      const filled = row < blastRow ? upper[row][col] === 1 : row === blastRow ? !completion.has(col) : col !== gap;
      if (!filled) continue;
      cells.push(col);
      if (row <= blastRow && surfaceRows[col] > blastRow) surfaceRows[col] = row;
    }
    rows.push(toSegments(cells));
  }
  return {index: eventIndex, surfaceRows, tunnel, rows, blastRow, shoulderRow};
}

function isFlushTopShape(shape) {
  const topByColumn = new Map();
  for (const [col, row] of shape) {
    topByColumn.set(col, Math.min(topByColumn.has(col) ? topByColumn.get(col) : Infinity, row));
  }
  return [...topByColumn.values()].every((row) => row === 0);
}

function chooseCompletionRow(shape) {
  return Math.max(...shape.map(([, row]) => row));
}

function rowContainsColumn(segments, column) {
  return (segments || []).some(([start, end]) => column >= start && column <= end);
}

function toSegments(cells) {
  const segments = [];
  for (const col of cells) {
    const last = segments.at(-1);
    if (last && last[1] === col - 1) last[1] = col;
    else segments.push([col, col]);
  }
  return segments;
}

function buildRotations(shape) {
  const rotations = [];
  let current = normalizeShape(shape);
  for (let index = 0; index < 4; index++) {
    const signature = JSON.stringify(current);
    if (!rotations.some((item) => JSON.stringify(item) === signature)) rotations.push(current);
    current = normalizeShape(current.map(([x, y]) => [-y, x]));
  }
  return rotations;
}

function normalizeShape(shape) {
  const minX = Math.min(...shape.map(([x]) => x));
  const minY = Math.min(...shape.map(([, y]) => y));
  return shape
    .map(([x, y]) => [x - minX, y - minY])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

function createSeededRandom(seed) {
  let state = (Math.abs(Math.trunc(Number(seed) || 1)) >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffled(values, rng) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function hash(...values) {
  let result = 2166136261;
  for (const value of values) {
    result ^= Number(value) || 0;
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function clampInteger(value, min, max, fallback) {
  return Math.round(clampNumber(value, min, max, fallback));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
