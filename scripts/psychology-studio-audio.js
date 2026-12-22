// Pure Node stereo 16-bit WAV soundtrack generator synced to Psychology Studio storyboard beats.
// Produces warm subtle ambient pad + crisp countdown ticks + stamp thuds + reveal chimes with zero external APIs.
import fs from 'node:fs';

const SAMPLE_RATE = 44100;
const COUNTDOWN_TYPES = new Set([
  'elim_countdown',
  'versus_countdown',
  'yt_countdown',
  'pick_countdown',
  'score_countdown',
  'tot_countdown',
  'hcut_countdown',
  'vmf_countdown',
  'auc_countdown',
  'ep_choose',
]);
const STAMP_TYPES = new Set(['elim_cut', 'hcut_cut', 'auc_claim']);
const CHIME_TYPES = new Set([
  'score_points',
  'score_result',
  'vmf_points',
  'vmf_result',
  'pick_spotlight',
  'yt_reveal',
  'tot_reveal',
  'versus_reveal',
  'rank_item',
  'elim_final',
  'hcut_final',
  'auc_cta',
]);

function addSine(bufL, bufR, startSec, durSec, freqStart, freqEnd, amp = 0.14, pan = 0) {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const count = Math.max(1, Math.floor(durSec * SAMPLE_RATE));
  const endIdx = Math.min(bufL.length, startIdx + count);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);
  let phase = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const t = (i - startIdx) / count;
    const freq = freqStart + (freqEnd - freqStart) * t;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const attack = Math.min(1, (i - startIdx) / (SAMPLE_RATE * 0.008));
    const decay = Math.pow(1 - t, 1.85);
    const s = Math.sin(phase) * amp * attack * decay;
    bufL[i] += s * gL;
    bufR[i] += s * gR;
  }
}

function addTick(bufL, bufR, timeSec, urgent = false) {
  const base = urgent ? 1040 : 780;
  addSine(bufL, bufR, timeSec, 0.055, base, base * 0.72, urgent ? 0.17 : 0.12, urgent ? 0.08 : -0.05);
  addSine(bufL, bufR, timeSec, 0.03, base * 2.02, base * 1.6, urgent ? 0.06 : 0.04, 0.05);
}

function addStamp(bufL, bufR, timeSec) {
  addSine(bufL, bufR, timeSec, 0.22, 165, 42, 0.34, 0);
  addSine(bufL, bufR, timeSec, 0.09, 320, 95, 0.15, 0);
}

function addChime(bufL, bufR, timeSec, bright = false) {
  const root = bright ? 659.25 : 523.25;
  addSine(bufL, bufR, timeSec, 0.38, root, root, 0.12, -0.18);
  addSine(bufL, bufR, timeSec + 0.055, 0.44, root * 1.25, root * 1.25, 0.11, 0.18);
  addSine(bufL, bufR, timeSec + 0.11, 0.55, root * 1.5, root * 1.5, 0.09, 0);
}

function addAmbientBed(bufL, bufR, totalSec, mood = 'warm') {
  const chords = mood === 'dark'
    ? [[130.81, 196.0, 233.08, 311.13], [116.54, 174.61, 207.65, 293.66]]
    : [[174.61, 220.0, 261.63, 329.63], [146.83, 220.0, 261.63, 349.23]];
  const totalSamples = bufL.length;
  const chordLenSamples = Math.floor(SAMPLE_RATE * 6.0);
  const fadeOutSamples = Math.floor(SAMPLE_RATE * 1.2);
  const fadeInSamples = Math.floor(SAMPLE_RATE * 0.6);

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / SAMPLE_RATE;
    const chord = chords[Math.floor(i / chordLenSamples) % chords.length];
    const localPos = (i % chordLenSamples) / chordLenSamples;
    const swell = 0.72 + 0.28 * Math.sin(localPos * Math.PI);
    let env = 1.0;
    if (i < fadeInSamples) env *= i / fadeInSamples;
    if (i > totalSamples - fadeOutSamples) env *= Math.max(0, (totalSamples - i) / fadeOutSamples);
    let sampleL = 0;
    let sampleR = 0;
    for (let k = 0; k < chord.length; k += 1) {
      const f = chord[k];
      const v1 = Math.sin(2 * Math.PI * f * t);
      const v2 = Math.sin(2 * Math.PI * (f * 1.0025) * t + k);
      sampleL += v1 * 0.015;
      sampleR += v2 * 0.015;
    }
    bufL[i] += sampleL * swell * env;
    bufR[i] += sampleR * swell * env;
  }
}

export function generateStudioSoundtrackWav(storyboard, outputPath, { theme = 'warm_linen', enableSfx = true } = {}) {
  const totalSec = Math.max(4, Number(storyboard?.totalSec || 12));
  const totalSamples = Math.ceil(totalSec * SAMPLE_RATE);
  const bufL = new Float32Array(totalSamples);
  const bufR = new Float32Array(totalSamples);

  const darkTheme = theme === 'dark_gold' || theme === 'midnight_mood';
  addAmbientBed(bufL, bufR, totalSec, darkTheme ? 'dark' : 'warm');

  if (enableSfx && Array.isArray(storyboard?.beats)) {
    for (const beat of storyboard.beats) {
      const start = Number(beat.start || 0);
      const dur = Number(beat.dur || 2);
      if (COUNTDOWN_TYPES.has(beat.type)) {
        const wholeSecs = Math.max(1, Math.floor(dur));
        for (let s = 0; s < wholeSecs; s += 1) {
          const remaining = wholeSecs - s;
          addTick(bufL, bufR, start + s, remaining <= 2);
        }
      } else if (STAMP_TYPES.has(beat.type)) {
        addStamp(bufL, bufR, start + 0.06);
      } else if (CHIME_TYPES.has(beat.type)) {
        addChime(bufL, bufR, start + 0.04, beat.type === 'score_result' || beat.type === 'vmf_result' || beat.isTopOne);
      } else if (beat.index === 0) {
        addChime(bufL, bufR, 0.08, false);
      }
    }
  }

  // Write standard 16-bit PCM WAV
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = totalSamples * numChannels * bytesPerSample;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * numChannels * bytesPerSample, 28);
  header.writeUInt16LE(numChannels * bytesPerSample, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  const pcm = Buffer.allocUnsafe(dataSize);
  for (let i = 0; i < totalSamples; i += 1) {
    const l = Math.max(-0.98, Math.min(0.98, Math.tanh(bufL[i] * 1.15)));
    const r = Math.max(-0.98, Math.min(0.98, Math.tanh(bufR[i] * 1.15)));
    pcm.writeInt16LE(Math.round(l * 32767), i * 4);
    pcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  fs.writeFileSync(outputPath, Buffer.concat([header, pcm]));
  return { path: outputPath, durationSec: totalSec, sampleRate: SAMPLE_RATE };
}
