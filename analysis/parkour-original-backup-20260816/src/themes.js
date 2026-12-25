const THEMES = ["village", "library", "canyon", "cave", "checker", "honey", "sunset"];

const SKY = {
  village: 0x7eb6ff,
  library: 0x6f8eb0,
  canyon: 0x7eb6ff,
  cave: 0x111015,
  checker: 0x7eb6ff,
  honey: 0x2a2218,
  sunset: 0xffb36b,
};

const FOG = {
  village: { near: 28, far: 80 },
  library: { near: 16, far: 42 },
  canyon: { near: 24, far: 70 },
  cave: { near: 12, far: 36 },
  checker: { near: 28, far: 80 },
  honey: { near: 14, far: 40 },
  sunset: { near: 26, far: 74 },
};

export function themeSky(name) {
  return SKY[name] ?? 0x87c6f0;
}

export function themeFog(name) {
  return FOG[name] ?? { near: 8, far: 36 };
}

export function buildCourse(world, options) {
  const rng = mulberry32(hashSeed(options.seed || "reddit"));
  const selected = options.theme === "tour" ? THEMES : [options.theme];
  const platforms = [];
  let x = 0;
  let y = 16;
  let z = 0;

  const perTheme = options.theme === "tour" ? 40 : 180;
  for (const theme of selected) {
    for (let i = 0; i < perTheme; i++) {
      const prevX = x;
      const prevY = y;
      const prevZ = z;
      const gap = 2 + (rng() < 0.35 ? 1 : 0);
      x = clamp(x + Math.floor(rng() * 3) - 1, -3, 3);
      y = clamp(y + (rng() < 0.07 ? 1 : rng() < 0.07 ? -1 : 0), 15, 18);
      z += gap;
      const block = pickPathBlock(theme, rng);
      const shape = theme === "library" ? "full" : rng() < 0.28 ? "slab" : "full";
      world.set(x, y, z, block, shape);
      platforms.push({
        x: x + 0.5,
        y: y + (shape === "slab" ? 0.5 : 1),
        z: z + 0.5,
        theme,
      });
      const span = Math.max(1, z - prevZ);
      for (let zz = prevZ + 1; zz <= z; zz++) {
        const t = (zz - prevZ) / span;
        const ix = Math.round(prevX + (x - prevX) * t);
        const iy = Math.round(prevY + (y - prevY) * t);
        decorateAround(world, theme, ix, iy, zz, rng, i);
      }
    }
  }
  return platforms;
}

function pickPathBlock(theme, rng) {
  const table = {
    village: ["cobble", "oak_plank", "stone", "oak_plank"],
    library: ["oak_plank", "oak_plank", "oak_log"],
    canyon: ["gold", "oak_plank", "cobble", "sandstone"],
    cave: ["oak_plank", "stone", "cobble"],
    checker: ["stone", "cobble", "gold", "oak_plank"],
    honey: ["oak_plank", "honeycomb", "stone"],
    sunset: ["sandstone", "oak_plank", "gold", "quartz"],
  };
  const list = table[theme] || ["stone"];
  return list[Math.floor(rng() * list.length)];
}

function decorateAround(world, theme, x, y, z, rng, index) {
  if (theme === "village") villageDecor(world, x, y, z, rng, index);
  if (theme === "library") libraryDecor(world, x, y, z, rng, index);
  if (theme === "canyon") canyonDecor(world, x, y, z, rng, index);
  if (theme === "cave") caveDecor(world, x, y, z, rng, index);
  if (theme === "checker") checkerDecor(world, x, y, z, rng, index);
  if (theme === "honey") honeyDecor(world, x, y, z, rng, index);
  if (theme === "sunset") sunsetDecor(world, x, y, z, rng, index);
}

function villageDecor(world, x, y, z, rng, index) {
  for (let dx = -8; dx <= 8; dx++) {
    if (dx === 0) continue;
    world.set(x + dx, y - 1, z, Math.abs(dx) === 1 ? "cobble" : "grass");
    world.set(x + dx, y - 2, z, "dirt");
    if (Math.abs(dx) >= 2 && rng() < 0.1) {
      world.set(x + dx, y, z, rng() < 0.5 ? "flower_red" : "flower_yellow", "cross");
    }
  }

  thickWall(world, x - 6, y, z, 2, 6, () => (rng() < 0.25 ? "oak_log" : "oak_plank"));
  thickWall(world, x + 5, y, z, 2, 6, () => (rng() < 0.2 ? "brick" : "oak_plank"));
  if (index % 2 === 0) {
    world.set(x - 6, y + 2, z, "glass");
    world.set(x + 6, y + 2, z, "glass");
  }
  if (index % 3 === 0) {
    world.set(x - 3, y, z, "oak_log", "fence");
    world.set(x + 3, y, z, "oak_log", "fence");
  }
  if (index % 4 === 0) lampPost(world, x + 3, y, z, 0xffe08a);
  if (index % 6 === 0) tree(world, x - 8, y, z);
  if (index % 8 === 0) house(world, x + 7, y - 1, z - 1);
}

function libraryDecor(world, x, y, z, rng, index) {
  for (let dx = -4; dx <= 4; dx++) {
    world.set(x + dx, y - 1, z, "oak_plank");
    world.set(x + dx, y + 4, z, rng() < 0.15 ? "oak_log" : "oak_plank");
  }
  thickWall(world, x - 4, y, z, 2, 4, () => (rng() < 0.65 ? "bookshelf" : "oak_plank"));
  thickWall(world, x + 3, y, z, 2, 4, () => (rng() < 0.65 ? "bookshelf" : "oak_plank"));
  if (index % 3 === 0) {
    world.set(x - 3, y + 1, z, "glass");
    world.set(x + 3, y + 1, z, "glass");
  }
  if (index % 2 === 0) world.set(x - 2, y, z, "oak_log");
  if (index % 2 === 1) world.set(x + 2, y, z, "oak_log");
  if (index % 3 === 0) {
    world.set(x, y + 3, z, "lamp");
    world.addLight(x, y + 3, z, 0xffc56a, 2.2, 7);
  }
}

function canyonDecor(world, x, y, z, rng, index) {
  thickWall(world, x - 5, y - 2, z, 2, 10, () => (rng() < 0.12 ? "stone" : "sandstone"));
  thickWall(world, x + 4, y - 2, z, 2, 10, () => (rng() < 0.1 ? "brick" : "sandstone"));
  for (let dx = -2; dx <= 2; dx++) {
    if (dx === 0) continue;
    world.set(x + dx, y - 1, z, rng() < 0.3 ? "oak_plank" : "cobble");
  }
  if (index % 2 === 0) {
    world.set(x - 2, y, z, "oak_log", "fence");
    world.set(x + 2, y, z, "oak_log", "fence");
  }
  if (index % 3 === 0) {
    world.set(x + 2, y + 3, z, "lamp");
    world.addLight(x + 2, y + 3, z, 0xffe6a0, 2, 7);
  }
  if (index % 9 === 0) tower(world, x + 7, y - 1, z, "quartz");
}

function caveDecor(world, x, y, z, rng, index) {
  for (let dx = -5; dx <= 5; dx++) {
    if (dx !== 0) world.set(x + dx, y - 1, z, rng() < 0.2 ? "lava" : "stone");
    world.set(x + dx, y + 5, z, rng() < 0.2 ? "cobble" : "stone");
  }
  thickWall(world, x - 5, y, z, 2, 5, () => (rng() < 0.2 ? "cobble" : "stone"));
  thickWall(world, x + 4, y, z, 2, 5, () => (rng() < 0.2 ? "cobble" : "stone"));
  if (index % 2 === 0) {
    world.set(x + 2, y, z, "oak_log", "fence");
    world.set(x + 2, y + 1, z, "lamp");
    world.addLight(x + 2, y + 1, z, 0xffd27a, 2, 6);
  }
}

function checkerDecor(world, x, y, z, rng, index) {
  for (let h = 0; h < 7; h++) {
    const a = ((z + h) & 1) === 0 ? "wool_red" : "wool_white";
    const b = a === "wool_red" ? "wool_white" : "wool_red";
    world.set(x - 5, y + h, z, a);
    world.set(x - 6, y + h, z, b);
    world.set(x + 5, y + h, z, b);
    world.set(x + 6, y + h, z, a);
  }
  for (let dx = -4; dx <= 4; dx++) {
    if (dx === 0) continue;
    world.set(x + dx, y - 1, z, "grass");
    if ((dx + z) % 5 === 0) world.set(x + dx, y, z, "flower_red", "cross");
  }
  if (index % 4 === 0) lampPost(world, x + 3, y, z, 0xffe08a);
  if (index % 7 === 0) house(world, x - 9, y - 1, z);
}

function honeyDecor(world, x, y, z, rng, index) {
  for (let dx = -4; dx <= 4; dx++) {
    if (dx !== 0) world.set(x + dx, y - 1, z, rng() < 0.4 ? "honeycomb" : "stone");
    world.set(x + dx, y + 5, z, rng() < 0.4 ? "honeycomb" : "stone");
  }
  thickWall(world, x - 5, y, z, 2, 5, () => (rng() < 0.45 ? "honeycomb" : "stone"));
  thickWall(world, x + 4, y, z, 2, 5, () => (rng() < 0.45 ? "honeycomb" : "stone"));
  if (index % 2 === 0) {
    world.set(x + 2, y, z, "oak_log", "fence");
    world.set(x + 2, y + 1, z, "lamp");
    world.addLight(x + 2, y + 1, z, 0xffe08a, 2.2, 6);
  }
  if (rng() < 0.18) world.addBee(x + 1, y + 2, z + 1);
}

function sunsetDecor(world, x, y, z, rng, index) {
  thickWall(world, x - 6, y, z, 2, 7, () => {
    if (rng() < 0.2) return "leaves";
    if (rng() < 0.15) return "quartz";
    return "sandstone";
  });
  thickWall(world, x + 5, y, z, 2, 7, () => (rng() < 0.2 ? "oak_log" : "sandstone"));
  for (let dx = -4; dx <= 4; dx++) {
    if (dx === 0) continue;
    world.set(x + dx, y - 1, z, rng() < 0.3 ? "oak_plank" : "sandstone");
  }
  if (index % 2 === 0) world.set(x - 6, y + 2, z, "glass");
  if (index % 3 === 0) {
    world.set(x + 3, y + 2, z, "lamp");
    world.addLight(x + 3, y + 2, z, 0xffb14a, 2.3, 7);
  }
  if (index % 8 === 0) tower(world, x + 8, y - 1, z, "sandstone");
}

function thickWall(world, x, y, z, depth, height, typeFn) {
  for (let dx = 0; dx < depth; dx++) {
    for (let dy = 0; dy < height; dy++) {
      world.set(x + dx, y + dy, z, typeFn());
    }
  }
}

function lampPost(world, x, y, z, color) {
  world.set(x, y, z, "oak_log", "fence");
  world.set(x, y + 1, z, "lamp");
  world.addLight(x, y + 1, z, color, 2.1, 7);
}

function tree(world, x, y, z) {
  world.set(x, y, z, "oak_log");
  world.set(x, y + 1, z, "oak_log");
  world.set(x, y + 2, z, "oak_log");
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      world.set(x + dx, y + 3, z + dz, "leaves");
      world.set(x + dx, y + 4, z + dz, "leaves");
    }
  }
}

function house(world, x, y, z) {
  for (let dx = 0; dx < 5; dx++) {
    for (let dz = 0; dz < 4; dz++) {
      for (let dy = 0; dy < 5; dy++) {
        const wall = dx === 0 || dx === 4 || dz === 0 || dz === 3 || dy === 0 || dy === 4;
        if (!wall) continue;
        if (dy === 2 && (dx === 2 || dz === 1)) world.set(x + dx, y + dy, z + dz, "glass");
        else if (dy === 0) world.set(x + dx, y + dy, z + dz, "oak_plank");
        else world.set(x + dx, y + dy, z + dz, dx === 0 || dx === 4 ? "oak_log" : "oak_plank");
      }
    }
  }
}

function tower(world, x, y, z, type) {
  for (let h = 0; h < 12; h++) {
    world.set(x, y + h, z, type);
    world.set(x + 1, y + h, z, type);
    world.set(x, y + h, z + 1, type);
    if (h % 3 === 0) world.set(x + 1, y + h, z + 1, "glass");
  }
  world.set(x, y + 12, z, "lamp");
}

export function hashSeed(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function mulberry32(a) {
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
