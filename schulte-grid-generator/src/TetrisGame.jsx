import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {PHYSICS_GRID_COLS, PHYSICS_GRID_ROWS, brickPhysicsFrameState, createBrickPhysicsTimeline} from './tetris-engine';

const CELL = 48;
const TEXTURE_SIZE = 240;
const FRAME_WIDTH = 720;
const FRAME_HEIGHT = 1280;
const WALL_WIDTH = PHYSICS_GRID_COLS * CELL;
const WALL_HEIGHT = PHYSICS_GRID_ROWS * CELL;
const HOVER_FRACTION = 0.3;

// Three visual themes share one engine. Each theme brings its own materials, frame,
// cube depth, fragment size, debris look, HUD and sound set.
const THEMES = Object.freeze({
  brick: {
    id: 'brick',
    texture: 'tetris-brick-face.png',
    backdrop: 'tetris-concrete-light.png',
    backdropSize: '360px 320px',
    backdropColor: '#a9a59f',
    frame: 'none',
    inset: {x: 0, top: 0},
    depth: {x: 11, y: 12},
    fragmentSplit: 2,
    textureFilter: 'none',
    topTint: 'rgba(255,226,214,.4)',
    sideTint: 'rgba(60,20,20,.22)',
    shadow: 'rgba(40,14,16,.6)',
    slotDark: 'rgba(36,12,14,.66)',
    dust: 'rgba(118,58,58,.6)',
    dustDots: ['#c98b84', '#b87470', '#a25e5d', '#8b4a4b', '#d9a49c', '#9d5757', '#b06865'],
    ink: '#fff5ee',
    hud: 'score',
    sfx: 'tetris-brick',
    debris: 'rubble',
  },
  gold: {
    id: 'gold',
    texture: 'tetris-gold-face.png',
    backdrop: 'tetris-sandstone-glyphs.png',
    backdropSize: '360px 600px',
    backdropColor: '#c9ad7e',
    frame: 'pillars',
    inset: {x: 42, top: 54},
    depth: {x: 6, y: 7},
    fragmentSplit: 2,
    textureFilter: 'none',
    topTint: 'rgba(255,244,200,.5)',
    sideTint: 'rgba(120,80,20,.28)',
    shadow: 'rgba(70,46,10,.5)',
    slotDark: 'rgba(80,52,10,.7)',
    dust: 'rgba(176,132,48,.55)',
    dustDots: ['#f2d47a', '#e2bb55', '#c99a36', '#b3842a', '#f7e3a1', '#d9ad48', '#a97a24'],
    ink: '#fff4d6',
    hud: 'stone',
    sfx: 'tetris-gold',
    debris: 'flakes',
  },
  wood: {
    id: 'wood',
    texture: 'tetris-oak-face.png',
    backdrop: 'tetris-oak-back.png',
    backdropSize: '360px 320px',
    backdropColor: '#5e3a22',
    frame: 'plywood',
    inset: {x: 46, top: 104},
    depth: {x: 13, y: 14},
    fragmentSplit: 1,
    textureFilter: 'none',
    topTint: 'rgba(255,214,150,.42)',
    sideTint: 'rgba(90,40,10,.32)',
    shadow: 'rgba(30,14,4,.62)',
    slotDark: 'rgba(40,18,6,.72)',
    dust: 'rgba(150,96,44,.5)',
    dustDots: ['#e9b06a', '#d3944e', '#bb7c3c', '#a26630', '#f0c68a', '#c4853f', '#8d5526'],
    ink: '#fff1dc',
    hud: 'level',
    sfx: 'tetris-wood',
    debris: 'blocks',
  },
});

// Older jobs stored colour palettes instead of themes; map them onto the brick theme.
function resolveTheme(value) {
  return THEMES[value] || THEMES.brick;
}

export const TetrisGame = ({
  seed = 42817,
  durationSeconds = 60,
  speed = 1.4,
  startLevel = 1,
  palette = 'brick',
  headline = '挑战极限 · 预测下一次坍塌',
  banner = '自动生成的砖块物理模拟',
  cta = '你能猜中下一块会落在哪里吗？',
  backgroundMusicEnabled = false,
  backgroundMusicVolume = 0.1,
  backgroundMusicFile = 'focus-ambient.wav',
  soundEffectsEnabled = true,
  soundEffectsVolume = 0.9,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const colors = resolveTheme(palette);
  const brickTexture = staticFile(colors.texture);
  const concreteTexture = staticFile(colors.backdrop);
  const patternId = `brick-face-${colors.id}`;
  const sceneScale = (FRAME_WIDTH - colors.inset.x * 2) / WALL_WIDTH;
  const sceneBottom = colors.inset.top + WALL_HEIGHT * sceneScale;
  const timeline = useMemo(
    () => createBrickPhysicsTimeline({seed, durationSeconds, fps, speed, startLevel}),
    [seed, durationSeconds, fps, speed, startLevel],
  );
  const state = brickPhysicsFrameState(timeline, frame);
  const event = state.event;
  const blastSeconds = event ? (frame - event.blastFrame) / fps : -1;
  const pieceY = event ? fallingPieceRow(event, state.fallProgress, frame) : 0;
  const pieceFade = event ? clamp((frame - event.startFrame) / 6, 0, 1) : 1;
  const musicDuck = event && frame >= event.landFrame - 2 && frame < event.blastFrame + fps * 1.2 ? 0.42 : 1;
  const wall = useMemo(
    () => (event ? buildOccupancy(event, state.phase !== 'falling', blastSeconds) : null),
    [event, state.phase, blastSeconds],
  );
  // Fragments of the fractured row keep flying across the event boundary; the wall is
  // static so every blast shares one coordinate space.
  const fragments = useMemo(
    () => state.activeBlasts.flatMap((blast) => blastFragments(blast, (frame - blast.blastFrame) / fps, colors.fragmentSplit, colors.depth)),
    [state.activeBlasts, frame, fps, colors.fragmentSplit, colors.depth],
  );

  return (
    <AbsoluteFill style={{background: colors.backdropColor, color: colors.ink, fontFamily: 'Arial, Microsoft YaHei, sans-serif', overflow: 'hidden'}}>
      {backgroundMusicEnabled ? <Audio src={staticFile(backgroundMusicFile || 'focus-ambient.wav')} volume={clamp(Number(backgroundMusicVolume) || 0, 0, 1) * musicDuck} loop /> : null}
      {soundEffectsEnabled ? <SoundEffects timeline={timeline} fps={fps} volume={soundEffectsVolume} prefix={colors.sfx} /> : null}
      <Backdrop colors={colors} texture={concreteTexture} sceneBottom={sceneBottom} />

      <div style={{position: 'absolute', left: colors.inset.x, top: colors.inset.top, width: WALL_WIDTH, height: WALL_HEIGHT, transform: `scale(${sceneScale})`, transformOrigin: 'top left'}}>
        <div style={{position: 'absolute', inset: 0}}>
          {event && wall ? (
            <WallCubes
              grid={wall.grid}
              fragments={fragments}
              colors={colors}
              patternId={patternId}
              brickTexture={brickTexture}
            />
          ) : null}
          {event && state.phase === 'falling' ? (
            <div style={{position: 'absolute', inset: 0, opacity: pieceFade}}>
              <FallingPiece event={event} y={pieceY} colors={colors} patternId={`${patternId}-piece`} brickTexture={brickTexture} />
            </div>
          ) : null}
          {state.activeBlasts.map((blast) => (
            <div key={blast.index} style={{position: 'absolute', inset: 0}}>
              <BlastHaze event={blast} frame={frame} fps={fps} colors={colors} />
              <DebrisField event={blast} frame={frame} fps={fps} colors={colors} brickTexture={brickTexture} />
            </div>
          ))}
        </div>
      </div>

      <Frame colors={colors} sceneBottom={sceneBottom} />
      <Hud colors={colors} state={state} event={event} headline={headline} timeline={timeline} />
      <div style={{position: 'absolute', left: 40, right: 40, bottom: 18, textAlign: 'center', color: '#fff', fontSize: 14, fontWeight: 800, lineHeight: 1.4, textShadow: '0 2px 5px rgba(20,8,8,.9), 0 0 2px #000'}}>
        <div>{banner}</div>
        <div>{cta}</div>
      </div>
    </AbsoluteFill>
  );
};

// Full-frame background behind the wall: concrete, carved sandstone or the dark inside
// of a wooden box.
const Backdrop = ({colors, texture, sceneBottom}) => {
  if (colors.frame === 'none') {
    return (
      <>
        <div style={{position: 'absolute', inset: 0, backgroundImage: `url(${texture})`, backgroundSize: colors.backdropSize, backgroundRepeat: 'repeat'}} />
        <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.16), transparent 55%), radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(46,34,32,.34) 100%)'}} />
      </>
    );
  }
  const interior = {position: 'absolute', left: colors.inset.x, right: colors.inset.x, top: colors.inset.top, height: sceneBottom - colors.inset.top};
  if (colors.frame === 'pillars') {
    return (
      <>
        <div style={{...interior, backgroundImage: `url(${texture})`, backgroundSize: colors.backdropSize, backgroundRepeat: 'repeat', backgroundPosition: 'center top'}} />
        <div style={{...interior, background: 'linear-gradient(180deg, rgba(60,40,10,.35), transparent 18%), radial-gradient(ellipse at 50% 40%, transparent 55%, rgba(60,40,10,.3) 100%)'}} />
      </>
    );
  }
  return (
    <>
      <div style={{...interior, backgroundImage: `url(${texture})`, backgroundSize: colors.backdropSize, backgroundRepeat: 'repeat'}} />
      <div style={{...interior, background: 'radial-gradient(ellipse at 50% 35%, rgba(255,210,160,.12), transparent 55%), linear-gradient(90deg, rgba(0,0,0,.55), transparent 12%, transparent 88%, rgba(0,0,0,.55)), linear-gradient(180deg, rgba(0,0,0,.6), transparent 10%, transparent 92%, rgba(0,0,0,.5))'}} />
    </>
  );
};

// Stone pillars or a plywood box around the playfield.
const Frame = ({colors, sceneBottom}) => {
  if (colors.frame === 'pillars') {
    const stone = 'linear-gradient(90deg, #a98d62 0%, #d8c194 18%, #c5ab7c 32%, #e2cd9f 46%, #bfa273 60%, #d6be90 78%, #9f8258 100%)';
    const flutes = 'repeating-linear-gradient(90deg, rgba(70,48,18,.35) 0 2px, transparent 2px 9px)';
    const pillar = {position: 'absolute', top: 0, bottom: 0, width: colors.inset.x, backgroundImage: `${flutes}, ${stone}`, boxShadow: 'inset -3px 0 6px rgba(50,30,6,.45), inset 3px 0 6px rgba(255,240,200,.25)'};
    const lintel = {position: 'absolute', left: 0, right: 0, background: 'linear-gradient(180deg, #d9c395, #bda27a 40%, #d5bd8c 70%, #9f8358)', boxShadow: '0 4px 10px rgba(40,26,6,.5)'};
    return (
      <>
        <div style={{...pillar, left: 0}} />
        <div style={{...pillar, right: 0}} />
        <div style={{...lintel, top: 0, height: colors.inset.top}} />
        <div style={{...lintel, top: sceneBottom, bottom: 0, boxShadow: '0 -4px 10px rgba(40,26,6,.5)'}} />
      </>
    );
  }
  if (colors.frame === 'plywood') {
    const plywood = staticFile('tetris-plywood.png');
    const board = {position: 'absolute', backgroundImage: `url(${plywood})`, backgroundSize: '240px 240px'};
    const edge = 'inset 0 0 0 2px rgba(120,80,40,.35)';
    return (
      <>
        <div style={{...board, left: 0, top: 0, right: 0, height: colors.inset.top, boxShadow: `${edge}, 0 6px 12px rgba(20,8,0,.55)`}} />
        <div style={{...board, left: 0, top: sceneBottom, right: 0, bottom: 0, boxShadow: `${edge}, 0 -6px 12px rgba(20,8,0,.55)`}} />
        <div style={{...board, left: 0, top: colors.inset.top, width: colors.inset.x, height: sceneBottom - colors.inset.top, boxShadow: `${edge}, 6px 0 12px rgba(20,8,0,.55)`}} />
        <div style={{...board, right: 0, top: colors.inset.top, width: colors.inset.x, height: sceneBottom - colors.inset.top, boxShadow: `${edge}, -6px 0 12px rgba(20,8,0,.55)`}} />
      </>
    );
  }
  return null;
};

const Hud = ({colors, state, event, headline, timeline}) => {
  if (colors.hud === 'level') {
    const level = event ? event.level : timeline.startLevel;
    const cleared = event ? event.index % 12 : 0;
    return (
      <>
        <div style={{position: 'absolute', left: 60, right: 60, top: 26, height: 44, borderRadius: 10, background: 'linear-gradient(180deg, #3a2412, #22140a)', boxShadow: '0 3px 0 rgba(255,220,170,.18), inset 0 2px 4px rgba(0,0,0,.7)', display: 'flex', alignItems: 'center', padding: '0 16px', gap: 14}}>
          <span style={{color: '#f6d98a', fontSize: 20, fontWeight: 900, letterSpacing: 1, textShadow: '0 1px 0 #000'}}>level:{level}</span>
          <div style={{flex: 1, display: 'flex', gap: 4}}>
            {Array.from({length: 12}, (_, index) => (
              <span key={index} style={{flex: 1, height: 16, borderRadius: 2, background: index < cleared ? 'linear-gradient(180deg, #ffe37a, #e6a822)' : 'rgba(255,255,255,.08)', boxShadow: index < cleared ? '0 0 6px rgba(255,200,80,.6)' : 'none'}} />
            ))}
          </div>
          <span style={{color: '#d9b97a', fontSize: 22, lineHeight: 1}}>⚙</span>
        </div>
        <div style={{position: 'absolute', left: '50%', top: 82, transform: 'translateX(-50%)', maxWidth: 620, padding: '7px 22px 8px', borderRadius: 8, color: '#fff3dc', background: 'rgba(48,26,10,.92)', boxShadow: '0 4px 12px rgba(0,0,0,.45)', fontSize: 22, fontWeight: 900, whiteSpace: 'nowrap', letterSpacing: 1}}>{headline}</div>
      </>
    );
  }
  if (colors.hud === 'stone') {
    return (
      <>
        <div style={{position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', color: '#5a3d12', fontSize: 40, lineHeight: 1.1, fontWeight: 900, letterSpacing: 3, textShadow: '0 1px 0 rgba(255,244,210,.7), 0 -1px 0 rgba(60,36,6,.5)'}}>{state.score}</div>
        <div style={{position: 'absolute', left: '50%', top: 48, transform: 'translateX(-50%)', maxWidth: 620, padding: '6px 20px 7px', borderRadius: 6, color: '#ffe9a8', background: 'rgba(58,38,12,.9)', boxShadow: '0 6px 16px rgba(40,26,6,.45), inset 0 0 0 2px rgba(255,220,140,.35)', fontSize: 20, fontWeight: 900, whiteSpace: 'nowrap', letterSpacing: 1}}>{headline}</div>
      </>
    );
  }
  return (
    <>
      <div style={{position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', color: 'rgba(76,68,64,.92)', fontSize: 42, lineHeight: 1.1, fontWeight: 900, letterSpacing: 2, textShadow: '0 1px 0 rgba(255,255,255,.42), 0 -1px 0 rgba(0,0,0,.24)'}}>{state.score}</div>
      <div style={{position: 'absolute', left: '50%', top: 48, transform: 'translateX(-50%)', maxWidth: 640, padding: '6px 20px 7px', borderRadius: 8, color: '#fff', background: 'rgba(8,8,8,.9)', boxShadow: '0 6px 16px rgba(0,0,0,.32)', fontSize: 20, fontWeight: 900, whiteSpace: 'nowrap', letterSpacing: 1}}>{headline}</div>
    </>
  );
};

function fallingPieceRow(event, fallProgress, frame) {
  if (fallProgress < HOVER_FRACTION) return event.spawnY + Math.sin(frame * 0.21) * 0.05;
  const drop = (fallProgress - HOVER_FRACTION) / (1 - HOVER_FRACTION);
  return event.spawnY + (event.targetY - event.spawnY) * drop ** 1.85;
}

// The blast destroys the completed row, the locked tetromino and the shoulder cells in
// the next socket. Each cell fractures after a small delay that spreads outward from
// the impact column.
function destroyedCells(event) {
  const impactColumn = event.targetX + (event.shapeWidth - 1) / 2;
  const cells = [];
  const push = (col, row, extraDelay) => {
    cells.push([col, row, Math.abs(col - impactColumn) * 0.016 + hashFraction(col, row, event.index, 3) * 0.02 + extraDelay]);
  };
  for (let col = 0; col < PHYSICS_GRID_COLS; col++) push(col, event.blastRow, 0);
  for (const [col, row] of event.craterCells || []) push(col, row, 0.04 + Math.abs(row - event.blastRow) * 0.02);
  return cells;
}

// A destroyed cell crumbles in place for LINGER seconds — its fragments jitter and
// split apart but stay on the cell — before they drop. A row cell that comes back does
// so REFILL_LAG seconds after it fractured, while its own fragments still cover it, so
// the swap is never visible: when the rubble slides off, bricks are underneath.
const LINGER = 0.36;
const REFILL_LAG = 0.14;
const FRAGMENT_FALL = 0.95;

// Occupancy grid for the current frame: wall cells, the locked tetromino, minus the
// cells the blast has already destroyed, plus the row cells that are back.
function buildOccupancy(event, includePiece, blastSeconds) {
  const grid = Array.from({length: PHYSICS_GRID_ROWS}, () => new Uint8Array(PHYSICS_GRID_COLS));
  event.layout.rows.forEach((segments, row) => {
    for (const [start, end] of segments) for (let col = start; col <= end; col++) grid[row][col] = 1;
  });
  if (includePiece) {
    for (const [col, row] of event.shape) grid[event.targetY + row][event.targetX + col] = 1;
  }
  if (blastSeconds >= 0) {
    const refill = new Set((event.refillCells || []).map(([col, row]) => `${col}:${row}`));
    for (const [col, row, delay] of destroyedCells(event)) {
      if (blastSeconds < delay) continue;
      grid[row][col] = refill.has(`${col}:${row}`) && blastSeconds >= delay + REFILL_LAG ? 1 : 0;
    }
  }
  return {grid};
}

// Fragments of the cells one blast destroyed, in wall coordinates: first crumbling in
// place, then falling as a curtain with little sideways drift and almost no lift.
function blastFragments(event, blastSeconds, split = 2, depth = {x: 0, y: 0}) {
  const fragments = [];
  if (blastSeconds < 0) return fragments;
  const impactColumn = event.targetX + (event.shapeWidth - 1) / 2;
  const size = CELL / split;
  // The wall as it stood before the blast: a destroyed cube whose top or right face
  // was exposed gets fragments that also cover that face, so nothing pops when the
  // cube leaves the grid and comes back underneath.
  const before = buildOccupancy(event, true, -1).grid;
  for (const [col, row, delay] of destroyedCells(event)) {
    const age = blastSeconds - delay;
    if (age < 0 || age > LINGER + FRAGMENT_FALL) continue;
    const outward = col < impactColumn ? -1 : 1;
    const crumble = Math.min(1, age / LINGER);
    const time = Math.max(0, age - LINGER);
    const coverTop = row > 0 && before[row - 1][col] === 0 ? depth.y : 0;
    const coverRight = col + 1 < PHYSICS_GRID_COLS && before[row][col + 1] === 0 ? depth.x : 0;
    for (let quad = 0; quad < split * split; quad++) {
      const seedA = hashFraction(col, row, quad, event.index);
      const seedB = hashFraction(col, row, quad, event.index + 7);
      const vx = (seedA - 0.5) * 220 + outward * 30;
      const vy = -30 + seedB * 200;
      const gravity = 1700 + hashFraction(col, row, quad, event.index + 11) * 600;
      // While crumbling, quads split away from the cell centre by a few pixels and
      // rock back and forth; they never leave the cell.
      const spreadX = ((quad % split) - (split - 1) / 2) * 5 * crumble;
      const spreadY = (Math.floor(quad / split) - (split - 1) / 2) * 5 * crumble;
      const wobble = Math.sin(age * 42 + seedA * 12) * 2.2 * crumble * Math.max(0, 1 - time / 0.1);
      const topQuad = Math.floor(quad / split) === 0 ? coverTop : 0;
      const rightQuad = quad % split === split - 1 ? coverRight : 0;
      // Quads are drawn 12 % oversize so the crumbling cell stays fully covered.
      fragments.push({
        key: `${event.index}-${col}-${row}-${quad}`,
        x: col * CELL + (quad % split) * size - size * 0.06,
        y: row * CELL + Math.floor(quad / split) * size - size * 0.06 - topQuad,
        width: size * 1.12 + rightQuad,
        height: size * 1.12 + topQuad,
        dx: spreadX + wobble + vx * time,
        dy: spreadY + vy * time + 0.5 * gravity * time * time,
        rotation: (seedB - 0.5) * 16 * crumble + (hashFraction(col, row, quad, event.index + 13) - 0.5) * (split === 1 ? 520 : 900) * time,
        // Crack lines darken between the quads as the cell crumbles.
        crack: Math.min(0.85, crumble * 1.1),
        opacity: time < 0.5 ? 1 : Math.max(0, 1 - (time - 0.5) / 0.4),
      });
    }
  }
  return fragments;
}

// Builds cube geometry for the rows accepted by `includeRow`. Every filled run gets a
// drop shadow, a textured front, a lit top face where nothing sits above it, and a
// lit right face where the run ends; one-cell gaps between bricks get slot shading.
function collectCubeGeometry(grid, depth) {
  const DEPTH_X = depth.x;
  const DEPTH_Y = depth.y;
  const fronts = [];
  const shadows = [];
  const tops = [];
  const sides = [];
  const slots = [];

  for (let row = 0; row < PHYSICS_GRID_ROWS; row++) {
    const cells = grid[row];
    const y = row * CELL;
    const above = row > 0 ? grid[row - 1] : null;
    let runStart = -1;
    let topRunStart = -1;
    for (let col = 0; col <= PHYSICS_GRID_COLS; col++) {
      const filled = col < PHYSICS_GRID_COLS && cells[col] === 1;
      if (filled && runStart < 0) runStart = col;
      if (!filled && runStart >= 0) {
        const x = runStart * CELL;
        const width = (col - runStart) * CELL;
        shadows.push(<rect key={`s${row}-${runStart}`} x={x - 14} y={y + 20} width={width} height={CELL} />);
        fronts.push(<rect key={`f${row}-${runStart}`} x={x} y={y} width={width} height={CELL} />);
        if (col < PHYSICS_GRID_COLS) {
          const right = x + width;
          sides.push(<polygon key={`r${row}-${runStart}`} points={`${right},${y} ${right + DEPTH_X},${y - DEPTH_Y} ${right + DEPTH_X},${y + CELL - DEPTH_Y} ${right},${y + CELL}`} />);
        }
        runStart = -1;
      }
      const exposedTop = filled && (!above || above[col] === 0);
      if (exposedTop && topRunStart < 0) topRunStart = col;
      if (!exposedTop && topRunStart >= 0) {
        const x = topRunStart * CELL;
        const width = (col - topRunStart) * CELL;
        tops.push(<polygon key={`t${row}-${topRunStart}`} points={`${x},${y} ${x + width},${y} ${x + width + DEPTH_X},${y - DEPTH_Y} ${x + DEPTH_X},${y - DEPTH_Y}`} />);
        topRunStart = -1;
      }
      if (!filled && col > 0 && col < PHYSICS_GRID_COLS - 1 && cells[col - 1] === 1 && cells[col + 1] === 1) {
        slots.push(<rect key={`g${row}-${col}`} x={col * CELL} y={y} width={CELL} height={CELL} />);
      }
    }
  }
  return {shadows, slots, sides, fronts, tops};
}

const CubeLayer = ({geometry, colors, patternId}) => (
  <>
    <g fill={colors.shadow} filter={`url(#${patternId}-shadow)`}>{geometry.shadows}</g>
    <g fill={`url(#${patternId}-slot)`}>{geometry.slots}</g>
    <g fill={`url(#${patternId})`}>{geometry.sides}</g>
    <g fill={colors.sideTint}>{geometry.sides}</g>
    <g fill={`url(#${patternId})`}>{geometry.fronts}</g>
    <g fill={`url(#${patternId})`}>{geometry.tops}</g>
    <g fill={colors.topTint}>{geometry.tops}</g>
  </>
);

const WallCubes = ({grid, fragments = [], colors, patternId, brickTexture}) => {
  const geometry = collectCubeGeometry(grid, colors.depth);

  return (
    <svg width={WALL_WIDTH} height={WALL_HEIGHT} viewBox={`0 0 ${WALL_WIDTH} ${WALL_HEIGHT}`} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
      <defs>
        <pattern id={patternId} width={TEXTURE_SIZE} height={TEXTURE_SIZE} patternUnits="userSpaceOnUse">
          <image href={brickTexture} width={TEXTURE_SIZE} height={TEXTURE_SIZE} preserveAspectRatio="none" style={{filter: colors.textureFilter}} />
        </pattern>
        <filter id={`${patternId}-shadow`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <linearGradient id={`${patternId}-slot`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={colors.slotDark} stopOpacity=".35" />
          <stop offset="1" stopColor={colors.slotDark} stopOpacity="1" />
        </linearGradient>
      </defs>
      <CubeLayer geometry={geometry} colors={colors} patternId={patternId} />
      <g fill={`url(#${patternId})`} stroke={colors.slotDark} strokeWidth="1.6" strokeLinejoin="round">
        {fragments.map((fragment) => (
          <g key={fragment.key} opacity={fragment.opacity} transform={`translate(${fragment.dx} ${fragment.dy}) rotate(${fragment.rotation} ${fragment.x + fragment.width / 2} ${fragment.y + fragment.height / 2})`}>
            <rect x={fragment.x} y={fragment.y} width={fragment.width} height={fragment.height} strokeOpacity={fragment.crack} />
          </g>
        ))}
      </g>
    </svg>
  );
};

const FallingPiece = ({event, y, colors, patternId, brickTexture}) => {
  const grid = Array.from({length: PHYSICS_GRID_ROWS}, () => new Uint8Array(PHYSICS_GRID_COLS));
  for (const [col, row] of event.shape) grid[event.targetY + row][event.targetX + col] = 1;
  const offsetY = (y - event.targetY) * CELL;
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: WALL_WIDTH, height: WALL_HEIGHT, transform: `translateY(${offsetY}px)`, filter: `drop-shadow(-13px 20px 9px ${colors.shadow})`}}>
      <WallCubes grid={grid} colors={{...colors, shadow: 'transparent'}} patternId={patternId} brickTexture={brickTexture} />
    </div>
  );
};

const SoundEffects = ({timeline, fps, volume, prefix}) => {
  const gain = clamp(Number(volume) || 0, 0, 1);
  return timeline.events.map((event) => (
    <React.Fragment key={event.index}>
      <Sequence from={Math.max(event.startFrame, event.landFrame - Math.round(fps * 0.58))} durationInFrames={Math.max(12, Math.round(fps * 0.62))}>
        <Audio src={staticFile(`${prefix}-drop.wav`)} volume={gain * 0.05} />
      </Sequence>
      <Sequence from={event.landFrame} durationInFrames={Math.max(6, Math.round(fps * 0.5))}>
        <Audio src={staticFile(`${prefix}-lock.wav`)} volume={gain * 0.6} />
      </Sequence>
      <Sequence from={event.blastFrame} durationInFrames={Math.max(12, Math.round(fps * 0.6))}>
        <Audio src={staticFile(`${prefix}-crack.wav`)} volume={gain * 0.75} />
      </Sequence>
      {/* The row cracks in place for LINGER seconds; the pour (and its knocking) starts when the fragments drop. */}
      <Sequence from={event.blastFrame + Math.round(fps * (LINGER - 0.04))} durationInFrames={Math.max(12, Math.round(fps * 1.3))}>
        <Audio src={staticFile(`${prefix}-clear.wav`)} volume={gain * 0.95} />
      </Sequence>
      <Sequence from={event.blastFrame + Math.round(fps * LINGER) + 2} durationInFrames={Math.max(16, Math.round(fps * 2.1))}>
        <Audio src={staticFile(`${prefix}-debris.wav`)} volume={gain * 0.7} />
      </Sequence>
    </React.Fragment>
  ));
};

const DebrisField = ({event, frame, fps, colors, brickTexture}) => {
  const blastAgeSeconds = (frame - event.blastFrame) / fps;
  return event.debris.map((particle) => {
    const time = blastAgeSeconds - particle.delay;
    if (time < 0 || time > 1.85) return null;
    const x = particle.originX * CELL + particle.velocityX * time;
    const y = particle.originY * CELL + particle.velocityY * time + 0.5 * particle.gravity * time * time;
    if (y > WALL_HEIGHT + 40) return null;
    const isDust = particle.kind === 'dust';
    const opacity = isDust ? Math.max(0, 0.5 - time * 0.36) : 1;
    // Wooden blocks are much bigger than brick chunks, so only a quarter of them render.
    if (colors.debris === 'blocks' && particle.kind === 'brick' && particle.index % 4) return null;
    const look = debrisLook(colors, particle);
    return <span key={particle.index} style={{
      position: 'absolute',
      left: x,
      top: y,
      width: particle.width * CELL * look.widthScale,
      height: particle.height * CELL * look.heightScale,
      borderRadius: isDust ? '50%' : look.radius,
      backgroundColor: isDust ? colors.dustDots[particle.shade] : look.color,
      backgroundImage: isDust || !look.textured ? undefined : `url(${brickTexture})`,
      backgroundSize: isDust || !look.textured ? undefined : `${TEXTURE_SIZE}px ${TEXTURE_SIZE}px`,
      backgroundPosition: isDust || !look.textured ? undefined : `${-(particle.index * 37 % 210)}px ${-(particle.index * 53 % 210)}px`,
      boxShadow: isDust ? 'none' : look.shadow,
      clipPath: isDust ? undefined : look.clip,
      filter: isDust ? 'blur(3px)' : look.filter,
      opacity,
      transform: `rotate(${particle.rotation + particle.rotationSpeed * time}deg)`,
    }} />;
  });
};

// Per-theme debris shapes: brick rubble, thin bright gold flakes, or whole wooden
// blocks with splinters.
function debrisLook(colors, particle) {
  const chip = particle.kind === 'chip';
  const tone = particle.tone ?? 0.85;
  if (colors.debris === 'flakes') {
    return {
      widthScale: chip ? 0.9 : 0.75,
      heightScale: chip ? 0.42 : 0.55,
      radius: 1,
      textured: true,
      shadow: 'inset 0 -1px 0 rgba(90,60,10,.5), inset 0 1px 0 rgba(255,250,210,.7)',
      clip: chip ? 'polygon(0 30%,70% 0,100% 55%,40% 100%)' : 'polygon(0 10%,88% 0,100% 84%,14% 100%)',
      filter: `brightness(${0.95 + tone * 0.4}) saturate(1.15)`,
    };
  }
  if (colors.debris === 'blocks') {
    if (chip) {
      return {
        widthScale: 1.7,
        heightScale: 0.32,
        radius: 1,
        textured: false,
        color: particle.shade % 2 ? '#c98a44' : '#9d5f2a',
        shadow: 'inset 0 -1px 0 rgba(60,28,8,.55)',
        clip: 'polygon(0 45%,100% 0,96% 70%,8% 100%)',
        filter: 'none',
      };
    }
    return {
      widthScale: 1.75,
      heightScale: 1.75,
      radius: 5,
      textured: true,
      shadow: 'inset -4px -4px 0 rgba(60,28,8,.5), inset 3px 3px 0 rgba(255,214,150,.35), 4px 6px 8px rgba(20,8,0,.45)',
      clip: undefined,
      filter: `brightness(${0.8 + tone * 0.3})`,
    };
  }
  // Brick rubble: dark, heavy chunks with a lit top edge and a deep shaded underside so
  // the mass reads as solid rock tumbling in front of the wall.
  return {
    widthScale: 1,
    heightScale: 1,
    radius: particle.index % 5 === 0 ? '50% 18% 44% 12%' : 3,
    textured: true,
    shadow: 'inset -4px -5px 0 rgba(36,10,12,.62), inset 2px 2px 0 rgba(255,226,214,.34)',
    clip: chip ? 'polygon(4% 22%,82% 0,100% 67%,30% 100%)' : 'polygon(0 8%,91% 0,100% 82%,12% 100%)',
    filter: `brightness(${0.55 + tone * 0.45}) saturate(1.1)`,
  };
}

const BlastHaze = ({event, frame, fps, colors}) => {
  const progress = clamp((frame - event.blastFrame) / (fps * 1.1), 0, 1);
  if (progress >= 1) return null;
  const height = 70 + progress * 260;
  const top = event.blastRow * CELL - 30 + progress * 150;
  return (
    <div style={{
      position: 'absolute',
      left: -60,
      width: WALL_WIDTH + 120,
      top,
      height,
      opacity: (1 - progress) * 0.42,
      filter: 'blur(16px)',
      background: `radial-gradient(ellipse at 20% 50%, ${colors.dust} 0 24%, transparent 52%), radial-gradient(ellipse at 50% 50%, ${colors.dust} 0 30%, transparent 58%), radial-gradient(ellipse at 80% 50%, ${colors.dust} 0 24%, transparent 52%)`,
      mixBlendMode: 'multiply',
    }} />
  );
};

function hashFraction(...values) {
  let result = 2166136261;
  for (const value of values) {
    result ^= Math.trunc(Number(value) || 0);
    result = Math.imul(result, 16777619);
  }
  return ((result >>> 0) % 10007) / 10007;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
