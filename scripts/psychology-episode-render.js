// Local production of a long YouTube episode: free local voice per line, real timings, then one Remotion render.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { generateKokoroSpeech, resolveKokoroVoice } from './kokoro-tts.js';
import { EPISODE_LIMITS, buildEpisodeStoryboard, episodeLines, normalizeEpisode } from './psychology-episode.js';
import { generateStudioSoundtrackWav } from './psychology-studio-audio.js';

const RATE = 44100;
const MAX_BYTES = 84 * 1024 * 1024;

function decodeMono(ffmpeg, file) {
  const result = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0 || result.stdout.length < 4000) throw new Error(`配音解码失败：${String(result.stderr).slice(-300)}`);
  return new Float32Array(result.stdout.buffer.slice(result.stdout.byteOffset, result.stdout.byteOffset + result.stdout.length - (result.stdout.length % 4)));
}

/** Speak every line. Finished lines are cached by text and voice, so a retry or a small edit only voices what changed. */
export function voiceEpisode(script, { cacheDir, ffmpeg, config, voice, speak = generateKokoroSpeech, onLine = () => {} }) {
  const chosen = resolveKokoroVoice(voice);
  const lines = episodeLines(script), durations = {}, tracks = {};
  lines.forEach((line, index) => {
    const dir = path.join(cacheDir, crypto.createHash('sha256').update(`${chosen}\0${line.say}`).digest('hex').slice(0, 20));
    const wav = path.join(dir, 'speech.wav');
    if (!fs.existsSync(path.join(dir, 'ok'))) {
      speak({ text: line.say, voice: chosen, minimumCharacters: 2, outDir: dir, ffmpeg, config });
      fs.writeFileSync(path.join(dir, 'ok'), '');
    }
    tracks[line.id] = decodeMono(ffmpeg, wav);
    durations[line.id] = tracks[line.id].length / RATE;
    onLine(index + 1, lines.length);
  });
  return { durations, tracks };
}

export function mixEpisode(storyboard, tracks, file) {
  generateStudioSoundtrackWav(storyboard, file, { theme: 'warm_linen', enableSfx: true });
  const wav = fs.readFileSync(file);
  const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) >> 1);
  for (const cue of storyboard.voice) {
    const track = tracks[cue.id], at = Math.round(cue.start * RATE);
    for (let i = 0; i < track.length && (at + i) * 2 + 1 < pcm.length; i += 1) {
      const add = track[i] * 29000;
      for (let c = 0; c < 2; c += 1) { const k = (at + i) * 2 + c; pcm[k] = Math.max(-32767, Math.min(32767, pcm[k] * 0.6 + add)); }
    }
  }
  fs.writeFileSync(file, wav);
}

export async function renderEpisode({ spec, root, workDir, assetDir, outputPath, ffmpeg, config, remotion, localize, patch, speak }) {
  // Images first: a missing picture should fail in seconds, not after minutes of narration.
  const script = await localize(normalizeEpisode(spec.episode));
  patch({ percent: 8, message: '正在生成英文旁白…' });
  const { durations, tracks } = voiceEpisode(script, { cacheDir: path.join(workDir, 'psychology-studio', 'voice-cache'), ffmpeg, config, voice: spec.voice, speak,
    onLine: (done, total) => patch({ percent: 8 + Math.round(done / total * 30), message: `旁白 ${done}/${total}` }) });
  const storyboard = buildEpisodeStoryboard(script, durations);
  if (storyboard.totalSec < EPISODE_LIMITS.minSec || storyboard.totalSec > EPISODE_LIMITS.maxSec) {
    throw new Error(`配音后全片 ${Math.round(storyboard.totalSec)} 秒，应在 ${EPISODE_LIMITS.minSec}–${EPISODE_LIMITS.maxSec} 秒之间，请增减旁白`);
  }
  const audio = 'episode.wav';
  mixEpisode(storyboard, tracks, path.join(assetDir, audio));
  const lines = Object.fromEntries(episodeLines(script).map((line) => [line.id, line.say]));
  const props = path.join(path.dirname(assetDir), 'props.json');
  fs.writeFileSync(props, JSON.stringify({ spec: { resolution: { width: 1920, height: 1080, fps: 30 }, storyboard, lines }, audioSrc: audio }));
  // The library accepts 95 MB per file, so the bitrate follows the length.
  const kbps = Math.min(2200, Math.floor(MAX_BYTES * 8 / 1000 / storyboard.totalSec) - 160);
  patch({ percent: 42, message: `正在渲染 ${Math.floor(storyboard.totalSec / 60)} 分 ${Math.round(storyboard.totalSec % 60)} 秒长视频…` });
  remotion('PsychologyEpisode', outputPath, props, ['--video-bitrate', `${kbps}K`]);
  return storyboard;
}
