import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Deterministic material textures for the tetris brick-wall template.
// All face textures tile seamlessly at 240 px and are aligned to the 48 px render
// cell (5 cubes per tile), so one rect per wall segment already shows bevelled cubes
// and mortar grooves.
const CELL = 48;
const BRICK_CELLS = 5;
const outputDir = path.resolve(process.cwd(), "schulte-grid-generator", "public");

let crcTable = null;

main();

function main() {
  fs.mkdirSync(outputDir, {recursive: true});
  writePng("tetris-brick-face.png", renderBrickFace());
  writePng("tetris-concrete-light.png", renderConcrete(360, 320));
  writePng("tetris-gold-face.png", renderGoldFace());
  writePng("tetris-sandstone-glyphs.png", renderSandstoneGlyphs(360, 600));
  writePng("tetris-oak-face.png", renderOakFace());
  writePng("tetris-oak-back.png", renderOakBoard(360, 320, [96, 60, 36], 22));
  writePng("tetris-plywood.png", renderOakBoard(240, 240, [226, 194, 150], 30));
}

// Gold theme: every 48 px cell holds a 2x2 patch of 24 px gold bricks with thin dark
// mortar, so one tetromino cell reads as four small bricks like the reference.
function renderGoldFace() {
  const size = CELL * BRICK_CELLS;
  const mini = CELL / 2;
  const rng = seededRandom(51307);
  const image = createImage(size, size);
  const mottle = valueNoise(size, size, 12, 3313);
  const grain = valueNoise(size, size, 3, 8807);
  for (let by = 0; by < size / mini; by++) {
    for (let bx = 0; bx < size / mini; bx++) {
      const tint = (rng() - 0.5) * 30;
      const sheen = rng() * 0.6 + 0.4;
      for (let y = 0; y < mini; y++) {
        for (let x = 0; x < mini; x++) {
          const px = bx * mini + x;
          const py = by * mini + y;
          const index = py * size + px;
          if (x >= mini - 2 || y >= mini - 2) {
            const dark = 96 + grain[index] * 26;
            setPixel(image, px, py, dark + 30, dark * 0.72, dark * 0.24);
            continue;
          }
          const highlight = Math.max(0, 1 - Math.abs(x / (mini - 3) - 0.34) * 2.4) * 26 * sheen;
          let shade = 0;
          if (y <= 1) shade += 30;
          else if (y === 2) shade += 12;
          if (x <= 1) shade += 18;
          if (y === mini - 3) shade -= 30;
          else if (y === mini - 4) shade -= 12;
          if (x === mini - 3) shade -= 22;
          const base = tint + (mottle[index] - 0.5) * 28 + (grain[index] - 0.5) * 14 + highlight + shade;
          setPixel(image, px, py, 222 + base, 184 + base * 0.9, 84 + base * 0.55);
        }
      }
    }
  }
  return image;
}

// Sandstone slab covered in carved glyph-like marks, arranged in vertical registers.
function renderSandstoneGlyphs(width, height) {
  const rng = seededRandom(70931);
  const image = createImage(width, height);
  const broad = valueNoise(width, height, 60, 1201);
  const fine = valueNoise(width, height, 3, 5501);
  const columnWidth = 60;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const column = x % columnWidth;
      const separator = column < 3 ? -26 : column < 5 ? -10 : 0;
      const value = (broad[index] - 0.5) * 30 + (fine[index] - 0.5) * 14 + separator;
      setPixel(image, x, y, 204 + value, 176 + value * 0.95, 128 + value * 0.8);
    }
  }
  const pitch = 13;
  for (let gy = 4; gy < height - 8; gy += pitch) {
    for (let column = 0; column < width / columnWidth; column++) {
      for (let slot = 0; slot < 4; slot++) {
        if (rng() < 0.18) continue;
        const gx = column * columnWidth + 9 + slot * 12;
        const kind = Math.floor(rng() * 5);
        const alpha = 0.32 + rng() * 0.3;
        const dark = [118, 92, 56];
        if (kind === 0) fillRect(image, gx, gy, 6, 8, dark, alpha);
        else if (kind === 1) { fillRect(image, gx, gy, 8, 2, dark, alpha); fillRect(image, gx, gy + 4, 8, 2, dark, alpha); fillRect(image, gx, gy + 8, 8, 2, dark, alpha); }
        else if (kind === 2) { fillRect(image, gx + 3, gy, 2, 9, dark, alpha); fillRect(image, gx, gy + 3, 8, 2, dark, alpha); }
        else if (kind === 3) fillEllipse(image, gx + 4, gy + 4, 4, 4, dark, alpha);
        else { fillRect(image, gx, gy + 1, 3, 7, dark, alpha); fillRect(image, gx + 5, gy + 1, 3, 7, dark, alpha); }
        fillRect(image, gx - 1, gy - 1, 8, 1, [236, 214, 170], alpha * 0.5);
      }
    }
  }
  return image;
}

// Wood theme: orange oak cubes with horizontal grain, rounded bevels and a dark groove.
function renderOakFace() {
  const size = CELL * BRICK_CELLS;
  const rng = seededRandom(24107);
  const image = createImage(size, size);
  const grainNoise = valueNoise(size, size, 6, 9203);
  const fine = valueNoise(size, size, 2, 6113);
  const groove = 3;
  const faceEnd = CELL - groove;
  const radius = 8;
  for (let cellY = 0; cellY < BRICK_CELLS; cellY++) {
    for (let cellX = 0; cellX < BRICK_CELLS; cellX++) {
      const tint = (rng() - 0.5) * 34;
      const streakPhase = rng() * Math.PI * 2;
      const streakFrequency = 0.35 + rng() * 0.3;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const px = cellX * CELL + x;
          const py = cellY * CELL + y;
          const index = py * size + px;
          const outsideFace = x >= faceEnd || y >= faceEnd || !insideRoundedRect(x, y, faceEnd, radius);
          if (outsideFace) {
            const dark = 58 + fine[index] * 16;
            setPixel(image, px, py, dark + 14, dark * 0.62, dark * 0.3);
            continue;
          }
          const streak = Math.sin(streakPhase + y * streakFrequency + grainNoise[index] * 5.5) * 16 + (fine[index] - 0.5) * 14;
          const edge = Math.min(x, y, faceEnd - 1 - x, faceEnd - 1 - y);
          const bevel = edge <= 2 ? (x <= 2 || y <= 2 ? 24 : -30) : edge <= 5 ? (x <= 5 || y <= 5 ? 10 : -12) : 0;
          const base = tint + streak + bevel;
          setPixel(image, px, py, 212 + base, 128 + base * 0.8, 40 + base * 0.45);
        }
      }
    }
  }
  return image;
}

// Plain wooden board with long wavy grain; used for the dark backboard and the plywood frame.
function renderOakBoard(width, height, [r, g, b], contrast) {
  const image = createImage(width, height);
  const wave = valueNoise(width, height, 40, 4409);
  const fine = valueNoise(width, height, 3, 1109);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const grain = Math.sin(y * 0.42 + wave[index] * 9 + Math.sin(x * 0.02) * 1.6);
      const value = grain * contrast * 0.5 + (fine[index] - 0.5) * contrast * 0.6 + (wave[index] - 0.5) * contrast * 0.4;
      setPixel(image, x, y, r + value, g + value * 0.85, b + value * 0.6);
    }
  }
  return image;
}

function insideRoundedRect(x, y, size, radius) {
  const cx = x < radius ? radius : x >= size - radius ? size - 1 - radius : x;
  const cy = y < radius ? radius : y >= size - radius ? size - 1 - radius : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius;
}

function fillRect(image, x, y, width, height, [r, g, b], alpha) {
  for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) blendPixel(image, x + dx, y + dy, r, g, b, alpha);
}

function fillEllipse(image, cx, cy, rx, ry, [r, g, b], alpha) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const d = (dx / rx) ** 2 + (dy / ry) ** 2;
      if (d <= 1 && d >= 0.35) blendPixel(image, cx + dx, cy + dy, r, g, b, alpha);
    }
  }
}

function renderBrickFace() {
  const size = CELL * BRICK_CELLS;
  const rng = seededRandom(30917);
  const image = createImage(size, size);
  const mottle = valueNoise(size, size, 16, 1187);
  const grain = valueNoise(size, size, 4, 4451);
  const groove = 3;
  const faceEnd = CELL - groove;

  for (let cellY = 0; cellY < BRICK_CELLS; cellY++) {
    for (let cellX = 0; cellX < BRICK_CELLS; cellX++) {
      const tint = (rng() - 0.5) * 34;
      const originX = cellX * CELL;
      const originY = cellY * CELL;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const px = originX + x;
          const py = originY + y;
          if (x >= faceEnd || y >= faceEnd) {
            const dark = 30 + grain[py * size + px] * 14;
            setPixel(image, px, py, dark + 12, dark * 0.5, dark * 0.5);
            continue;
          }
          // Deep terracotta like the reference rather than pink.
          let r = 160 + tint + (mottle[py * size + px] - 0.5) * 34 + (grain[py * size + px] - 0.5) * 18;
          let g = 80 + tint * 0.7 + (mottle[py * size + px] - 0.5) * 24 + (grain[py * size + px] - 0.5) * 12;
          let b = 72 + tint * 0.65 + (mottle[py * size + px] - 0.5) * 22 + (grain[py * size + px] - 0.5) * 11;
          const bevel = bevelShade(x, y, faceEnd);
          r += bevel;
          g += bevel * 0.85;
          b += bevel * 0.85;
          setPixel(image, px, py, r, g, b);
        }
      }
      sprinkleSpeckles(image, rng, originX, originY, faceEnd);
    }
  }
  return image;
}

function bevelShade(x, y, faceEnd) {
  let shade = 0;
  if (y <= 1) shade += 34;
  else if (y <= 3) shade += 16;
  if (x <= 1) shade += 18;
  else if (x <= 3) shade += 8;
  if (y >= faceEnd - 2) shade -= 30;
  else if (y >= faceEnd - 4) shade -= 14;
  if (x >= faceEnd - 2) shade -= 20;
  else if (x >= faceEnd - 4) shade -= 9;
  return shade;
}

function sprinkleSpeckles(image, rng, originX, originY, faceEnd) {
  const palette = [
    [240, 212, 206],
    [230, 186, 180],
    [212, 152, 148],
    [126, 60, 64],
    [108, 48, 52],
    [204, 192, 188],
    [236, 226, 222],
  ];
  const count = 110 + Math.floor(rng() * 50);
  for (let index = 0; index < count; index++) {
    const [r, g, b] = palette[Math.floor(rng() * palette.length)];
    const size = rng() < 0.6 ? 1 : rng() < 0.85 ? 2 : 3;
    const x = 2 + Math.floor(rng() * (faceEnd - 4 - size));
    const y = 2 + Math.floor(rng() * (faceEnd - 4 - size));
    const alpha = 0.55 + rng() * 0.4;
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        if (size === 3 && ((dx === 0 || dx === 2) && (dy === 0 || dy === 2)) && rng() < 0.5) continue;
        blendPixel(image, originX + x + dx, originY + y + dy, r, g, b, alpha);
      }
    }
  }
}

function renderConcrete(width, height) {
  const rng = seededRandom(60211);
  const image = createImage(width, height);
  const broad = valueNoise(width, height, 48, 911);
  const medium = valueNoise(width, height, 14, 2203);
  const fine = valueNoise(width, height, 3, 7717);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const value = 170 + (broad[index] - 0.5) * 26 + (medium[index] - 0.5) * 16 + (fine[index] - 0.5) * 12;
      setPixel(image, x, y, value + 5, value + 1, value - 6);
    }
  }
  const pits = 420;
  for (let index = 0; index < pits; index++) {
    const x = Math.floor(rng() * width);
    const y = Math.floor(rng() * height);
    const size = rng() < 0.8 ? 1 : 2;
    const dark = 22 + rng() * 26;
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        blendPixel(image, (x + dx) % width, (y + dy) % height, 120 - dark, 118 - dark, 114 - dark, 0.6);
      }
    }
  }
  const lightFlecks = 260;
  for (let index = 0; index < lightFlecks; index++) {
    blendPixel(image, Math.floor(rng() * width), Math.floor(rng() * height), 214, 211, 206, 0.5 + rng() * 0.3);
  }
  return image;
}

function valueNoise(width, height, cellSize, seed) {
  const latticeW = Math.ceil(width / cellSize);
  const latticeH = Math.ceil(height / cellSize);
  const rng = seededRandom(seed);
  const lattice = Float32Array.from({length: latticeW * latticeH}, () => rng());
  const result = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const gy = y / cellSize;
    const y0 = Math.floor(gy) % latticeH;
    const y1 = (y0 + 1) % latticeH;
    const ty = smooth(gy - Math.floor(gy));
    for (let x = 0; x < width; x++) {
      const gx = x / cellSize;
      const x0 = Math.floor(gx) % latticeW;
      const x1 = (x0 + 1) % latticeW;
      const tx = smooth(gx - Math.floor(gx));
      const top = lerp(lattice[y0 * latticeW + x0], lattice[y0 * latticeW + x1], tx);
      const bottom = lerp(lattice[y1 * latticeW + x0], lattice[y1 * latticeW + x1], tx);
      result[y * width + x] = lerp(top, bottom, ty);
    }
  }
  return result;
}

function createImage(width, height) {
  return {width, height, data: Buffer.alloc(width * height * 4, 255)};
}

function setPixel(image, x, y, r, g, b) {
  const offset = (y * image.width + x) * 4;
  image.data[offset] = clampByte(r);
  image.data[offset + 1] = clampByte(g);
  image.data[offset + 2] = clampByte(b);
  image.data[offset + 3] = 255;
}

function blendPixel(image, x, y, r, g, b, alpha) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const offset = (y * image.width + x) * 4;
  image.data[offset] = clampByte(image.data[offset] * (1 - alpha) + r * alpha);
  image.data[offset + 1] = clampByte(image.data[offset + 1] * (1 - alpha) + g * alpha);
  image.data[offset + 2] = clampByte(image.data[offset + 2] * (1 - alpha) + b * alpha);
}

function writePng(fileName, image) {
  const filePath = path.join(outputDir, fileName);
  fs.writeFileSync(filePath, encodePng(image));
  console.log(`wrote ${filePath} (${image.width}x${image.height})`);
}

function encodePng({width, height, data}) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, {level: 9})),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, body) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length, 0);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, body])), 0);
  return Buffer.concat([length, typeBuffer, body, crc]);
}

function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function seededRandom(seed) {
  let state = (Math.abs(Math.trunc(seed)) >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}
