import fs from "node:fs";
import path from "node:path";

const sampleRate = 48000;
const outputDir = path.resolve(process.cwd(), "schulte-grid-generator", "public");

// Three dry, music-free sound sets, one per visual theme. The reference videos are
// ASMR-like: every sound is a discrete hard impact (many small bricks knocking), there
// is no noise wash, and between events the mix is silent. So every cue here is built
// from individual resonant impacts — a short click transient plus a few damped modes —
// fired with a density envelope that follows the picture: a handful on landing, a dense
// burst when the row fractures, a wide hump while the rubble pours, a sparse tail.
// Material models. `ratios` are the partials of one impact relative to its fundamental,
// `decay` is the 1/e damping range in 1/s (stone is dead, metal rings, wood is hollow),
// `sink` is how much the pitch drops right after the hit, `click` the transient level,
// `lowpass` the overall tone.
const STONE = {
  seed: 30917,
  low: 320,
  high: 2400,
  ratios: [1, 1.83, 2.94],
  partialGains: [1, 0.55, 0.28],
  decay: [48, 120],
  sink: 0.08,
  click: 0.32,
  lowpass: 3600,
  body: {low: 70, high: 150, decay: 9},
};

const METAL = {
  seed: 51307,
  low: 1200,
  high: 5600,
  ratios: [1, 2.31, 3.76, 5.4],
  partialGains: [1, 0.6, 0.35, 0.18],
  decay: [12, 40],
  sink: 0.0,
  click: 0.4,
  detune: 0.012,
  lowpass: 12000,
  body: {low: 110, high: 190, decay: 12},
};

const WOOD = {
  seed: 24107,
  low: 230,
  high: 980,
  ratios: [1, 1.58, 2.41],
  partialGains: [1, 0.42, 0.2],
  decay: [26, 70],
  sink: 0.16,
  click: 0.6,
  lowpass: 3400,
  body: {low: 80, high: 140, decay: 8},
};

fs.mkdirSync(outputDir, {recursive: true});
for (const [name, effect] of Object.entries(buildSet(STONE))) writeEffect(`tetris-brick-${name}.wav`, effect);
for (const [name, effect] of Object.entries(buildSet(METAL))) writeEffect(`tetris-gold-${name}.wav`, effect);
for (const [name, effect] of Object.entries(buildSet(WOOD))) writeEffect(`tetris-wood-${name}.wav`, effect);
for (const legacy of ["tetris-drop.wav", "tetris-lock.wav", "tetris-crack.wav", "tetris-clear.wav", "tetris-debris.wav"]) {
  fs.rmSync(path.join(outputDir, legacy), {force: true});
}

function buildSet(material) {
  const rng = seededRandom(material.seed);
  return {
    // Almost nothing while the piece falls: the reference is silent until the hit.
    drop: tone(material, createStereo(0.5, whisper(seededRandom(material.seed + 1)), 0.18)),
    // Landing: the tetromino's cubes hit one after another plus a low body thud.
    lock: tone(material, mix(0.45, [
      impacts(material, rng, {count: 7, start: 0.0, spread: 0.09, curve: 1, gain: [0.5, 1], seconds: 0.45}),
      thud(material, seededRandom(material.seed + 2), {start: 0.004, gain: 0.7, seconds: 0.45}),
    ])),
    // Fracture: a short dense burst as the row cracks, over one body thud.
    crack: tone(material, mix(0.45, [
      impacts(material, rng, {count: 36, start: 0.0, spread: 0.18, curve: 1.1, gain: [0.35, 1], seconds: 0.45}),
      thud(material, seededRandom(material.seed + 3), {start: 0.0, gain: 0.9, seconds: 0.45}),
    ])),
    // Collapse: the rubble arrives in two waves like the reference — a first clump
    // right after the fracture and a second when the far ends let go — each a dense
    // hump of knocks with a few heavy chunks inside, and a breath between them.
    clear: tone(material, mix(1.3, [
      hump(material, rng, {count: 150, start: 0.05, spread: 0.42, peak: 0.16, gain: [0.3, 1], seconds: 1.3}),
      hump(material, rng, {count: 140, start: 0.58, spread: 0.5, peak: 0.18, gain: [0.3, 1], seconds: 1.3}),
      impacts(material, rng, {count: 3, start: 0.1, spread: 0.3, curve: 1, gain: [0.9, 1], seconds: 1.3, heavy: true}),
      impacts(material, rng, {count: 3, start: 0.65, spread: 0.35, curve: 1, gain: [0.9, 1], seconds: 1.3, heavy: true}),
      thud(material, seededRandom(material.seed + 5), {start: 0.62, gain: 0.55, seconds: 1.3}),
    ])),
    // Tail: the last pieces settle, sparse and quieter, then silence.
    debris: tone(material, mix(2.05, [
      impacts(material, rng, {count: 90, start: 0.9, spread: 1.0, curve: 0.8, gain: [0.15, 0.7], seconds: 2.05, fade: true}),
      impacts(material, rng, {count: 3, start: 1.15, spread: 0.55, curve: 1, gain: [0.7, 0.9], seconds: 2.05, heavy: true}),
    ])),
  };
}

// `count` impacts whose start times follow start + spread * u^curve (curve < 1 front-
// loads, > 1 back-loads). `heavy` picks the lowest octave of the material.
function impacts(material, rng, {count, start, spread, curve, gain, seconds, heavy = false, fade = false}) {
  const list = Array.from({length: count}, () => {
    const time = start + spread * rng() ** curve;
    const level = gain[0] + rng() * (gain[1] - gain[0]);
    return makeImpact(material, rng, time, fade ? level * (1 - (time - start) / spread * 0.6) : level, heavy);
  });
  return renderImpacts(material, rng, list, seconds);
}

// Impacts distributed as a hump: density ramps up to `peak` seconds after `start`
// and decays after it (sum of two uniforms, skewed), like rubble arriving in a wave.
function hump(material, rng, {count, start, spread, peak, gain, seconds}) {
  const skew = Math.log(0.5) / Math.log(peak / spread);
  const list = Array.from({length: count}, () => {
    const u = ((rng() + rng()) / 2) ** (1 / skew);
    const time = start + spread * u;
    const level = gain[0] + rng() * (gain[1] - gain[0]);
    return makeImpact(material, rng, time, level, rng() < 0.18);
  });
  return renderImpacts(material, rng, list, seconds);
}

function makeImpact(material, rng, time, level, heavy) {
  const span = Math.log(material.high / material.low);
  const octave = heavy ? rng() * 0.35 : 0.25 + rng() * 0.75;
  return {
    start: time,
    frequency: material.low * Math.exp(span * octave),
    decay: material.decay[0] + rng() * (material.decay[1] - material.decay[0]),
    gain: level * (heavy ? 1.35 : 1),
    pan: rng() * 1.5 - 0.75,
    phase: rng() * Math.PI * 2,
    detune: 1 + (material.detune || 0) * (rng() - 0.5),
  };
}

// Sums the impacts sample by sample. Each impact is a click transient (differentiated
// noise under a 3 ms envelope) plus the material's damped partials; the fundamental
// sinks slightly right after the hit so stone and wood do not sound like bells.
function renderImpacts(material, rng, list, seconds) {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const maxLength = 0.35;
  let previousNoise = 0;
  let cursor = 0;
  return createStereo(seconds, (time) => {
    let left = 0;
    let right = 0;
    let clickEnvelope = 0;
    while (cursor < sorted.length && sorted[cursor].start + maxLength < time) cursor++;
    for (let index = cursor; index < sorted.length; index++) {
      const impact = sorted[index];
      const local = time - impact.start;
      if (local < 0) break;
      if (local > maxLength) continue;
      const pitch = impact.frequency * (1 - material.sink * (1 - Math.exp(-local * 60)));
      let toneValue = 0;
      for (let partial = 0; partial < material.ratios.length; partial++) {
        const ratio = material.ratios[partial] * (partial % 2 ? impact.detune : 1);
        toneValue += Math.sin(impact.phase + Math.PI * 2 * pitch * ratio * local) * material.partialGains[partial] * Math.exp(-local * impact.decay * (1 + partial * 0.45));
      }
      const sample = toneValue * impact.gain;
      left += sample * (1 - Math.max(0, impact.pan));
      right += sample * (1 + Math.min(0, impact.pan));
      clickEnvelope += Math.exp(-local * 330) * impact.gain;
    }
    const noise = rng() * 2 - 1;
    const click = (noise - previousNoise) * clickEnvelope * material.click;
    previousNoise = noise;
    return [left + click, right + click * 0.85];
  }, 0.9);
}

// Low body of a big hit: sine with a fast pitch sink, a touch of second partial.
function thud(material, rng, {start, gain, seconds}) {
  const frequency = material.body.low + rng() * (material.body.high - material.body.low);
  let phase = 0;
  return createStereo(seconds, (time) => {
    const local = time - start;
    if (local < 0) return [0, 0];
    const current = frequency * (0.55 + 0.45 * Math.exp(-local * 18));
    phase += Math.PI * 2 * current / sampleRate;
    const body = (Math.sin(phase) + Math.sin(phase * 2.02) * 0.18) * Math.exp(-local * material.body.decay) * gain;
    return [body, body];
  }, gain);
}

// Faint air movement for the fall, well below the impacts.
function whisper(rng) {
  let low = 0;
  return (time) => {
    const noise = rng() * 2 - 1;
    low += (noise - low) * 0.06;
    const envelope = Math.sin(Math.PI * Math.min(1, time / 0.5)) ** 2;
    const signal = low * envelope * 0.8;
    return [signal, signal * 0.9];
  };
}

// Overall tone: one-pole lowpass at the material cutoff, applied twice for a gentle
// 12 dB slope, then re-normalized.
function tone(material, audio) {
  const coefficient = 1 - Math.exp(-2 * Math.PI * material.lowpass / sampleRate);
  for (const channel of [audio.left, audio.right]) {
    let a = 0;
    let b = 0;
    for (let index = 0; index < channel.length; index++) {
      a += (channel[index] - a) * coefficient;
      b += (a - b) * coefficient;
      channel[index] = b;
    }
  }
  return normalize(audio, 0.95);
}

function normalize(audio, target) {
  let peak = 0;
  for (let index = 0; index < audio.left.length; index++) peak = Math.max(peak, Math.abs(audio.left[index]), Math.abs(audio.right[index]));
  const gain = peak > 0 ? target / peak : 1;
  for (let index = 0; index < audio.left.length; index++) {
    audio.left[index] *= gain;
    audio.right[index] *= gain;
  }
  return audio;
}

// Sums several rendered layers and normalizes the result.
function mix(seconds, layers) {
  const length = Math.ceil(seconds * sampleRate);
  const left = new Float64Array(length);
  const right = new Float64Array(length);
  for (const layer of layers) {
    for (let index = 0; index < Math.min(length, layer.left.length); index++) {
      left[index] += layer.left[index];
      right[index] += layer.right[index];
    }
  }
  return normalize({left, right}, 0.95);
}

function createStereo(seconds, synth, targetPeak) {
  const length = Math.ceil(seconds * sampleRate);
  const left = new Float64Array(length);
  const right = new Float64Array(length);
  let peak = 0;
  for (let index = 0; index < length; index++) {
    const [leftSample, rightSample] = synth(index / sampleRate, index);
    left[index] = leftSample;
    right[index] = rightSample;
    peak = Math.max(peak, Math.abs(leftSample), Math.abs(rightSample));
  }
  const gain = peak > 0 ? targetPeak / peak : 1;
  for (let index = 0; index < length; index++) {
    left[index] *= gain;
    right[index] *= gain;
  }
  return {left, right};
}

function writeEffect(fileName, audio) {
  const channels = 2;
  const bitsPerSample = 16;
  const blockAlign = channels * bitsPerSample / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = audio.left.length * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let index = 0; index < audio.left.length; index++) {
    buffer.writeInt16LE(floatToPcm(audio.left[index]), 44 + index * 4);
    buffer.writeInt16LE(floatToPcm(audio.right[index]), 46 + index * 4);
  }
  fs.writeFileSync(path.join(outputDir, fileName), buffer);
}

function floatToPcm(value) {
  return Math.round(Math.max(-1, Math.min(1, value)) * 32767);
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
