// Runs the drawing program of a style (studio-engine/drawn/play.py) on scenes that an AI wrote: for a look while they are
// being made, and for the finished film. The scenes run without keys or network and only inside their job folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { cleanLook } from '../studio-engine/styles/cast.js';

/** An original recording is used until shortly after its last word. The pictures are designed for this length too. */
const TAIL = 0.8, FADE = 0.4;
export const spokenUntil = (words) => words.at(-1).end + TAIL;

const FPS = 30, FILE_MAX = 88 * 1024 * 1024; // The factory takes films up to 95 MB.
const PLAIN = new Set(['SYSTEMROOT', 'WINDIR', 'PATH', 'TEMP', 'TMP', 'TMPDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOME', 'LANG', 'NUMBER_OF_PROCESSORS']);
/** What the scenes' process sees of the environment: enough for Python to start, and none of the factory's settings. */
export const plainEnv = (env = process.env) => ({ ...Object.fromEntries(Object.entries(env).filter(([key]) => PLAIN.has(key.toUpperCase()))), PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', OPENBLAS_NUM_THREADS: '1' });

/** Returns `(command, ...args) => { code, text }` for one job folder. `text` is the output, or the reason of a failure. */
export function player({ python = 'python', root, style, dir }) {
  return (command, ...args) => new Promise((resolve) => {
    const child = spawn(python, [path.join(root, 'studio-engine', 'drawn', 'play.py'), command, dir, ...args.map(String), '--style', path.join(root, 'studio-engine', 'styles', style)],
      { cwd: dir, env: plainEnv(), windowsHide: true, timeout: command === 'frames' ? 3 * 60 * 60 * 1000 : 10 * 60 * 1000 });
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { err = (err + text).slice(-8000); });
    child.on('error', (error) => resolve({ code: -1, text: error.code === 'ENOENT' ? `找不到 Python：${python}` : error.message }));
    child.on('close', (code) => resolve({ code: code ?? -1, text: code === 0 ? out.trim() : out.trim() || err.trim().split('\n').slice(-6).join('\n') || '画图程序超时，已停止' }));
  });
}

/** The files that play.py reads. */
export function writeJob(dir, { shots, code, words, end }) {
  const put = (name, value) => fs.writeFileSync(path.join(dir, name), value);
  put('words.json', JSON.stringify({ end, words }));
  if (shots) put('plan.json', JSON.stringify({ scenes: shots.map(({ say }) => ({ say })) }));
  if (code) put('scenes.py', code);
}

/** Other people, colours and captions than the usual ones of the style. Without a cast the file must be gone: play.py goes by it. */
export function writeCast(dir, style, cast) {
  const file = path.join(dir, 'cast.json');
  if (cast?.look) fs.writeFileSync(file, JSON.stringify({ look: cleanLook(style, cast.look) })); else fs.rmSync(file, { force: true });
}

export function duration(ffprobe, file) {
  const run = spawnSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true }), value = Number(run.stdout);
  if (run.status !== 0 || !(value > 0)) throw new Error('读不到声音的长度');
  return value;
}

export const drawingJobs = (config) => config.studioJobs || Math.max(1, Math.min(6, os.cpus().length - 1));

/** Draws all frames in several processes. Resolves with the reason why it did not work, or ''. */
export async function drawFrames(play, dir, jobs, total, onDone = () => {}) {
  const folder = path.join(dir, 'frames');
  fs.rmSync(folder, { recursive: true, force: true });
  const watch = setInterval(() => { try { onDone(fs.readdirSync(folder).length / total); } catch { /* The folder comes with the first frame. */ } }, 5000);
  try { return (await Promise.all(Array.from({ length: jobs }, (_, part) => play('frames', part, jobs)))).find((run) => run.code !== 0)?.text || ''; } finally { clearInterval(watch); }
}

export async function renderDrawn({ script, words, audio, root, jobDir, outputPath, ffmpeg, ffprobe, config, patch }) {
  const full = duration(ffprobe, audio), end = script.audio?.mode === 'original' ? Math.min(full, spokenUntil(words)) : full, cut = end < full, total = Math.round(end * FPS), dir = path.join(jobDir, 'drawing');
  fs.mkdirSync(dir, { recursive: true });
  writeJob(dir, { shots: script.shots, code: script.code, words, end });
  writeCast(dir, script.template, script.cast);
  const play = player({ python: config.studioPython, root, style: script.template, dir }), checked = await play('check');
  if (checked.code !== 0) throw new Error(checked.text);
  try {
    const problem = await drawFrames(play, dir, drawingJobs(config), total, (share) => patch({ percent: 10 + Math.round(share * 72), message: `正在绘制画面 ${Math.round(share * 100)}%` }));
    if (problem) throw new Error(problem);
    const drawn = fs.readdirSync(path.join(dir, 'frames')).length;
    if (drawn !== total) throw new Error(`画面不完整：${drawn}/${total} 帧`);
    const peak = Math.min(20000, Math.floor(FILE_MAX * 8 / 1000 / end) - 200);
    const args = ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'frames', '%05d.jpg'), '-i', audio, '-map', '0:v', '-map', '1:a', '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-maxrate', `${peak}k`, '-bufsize', `${peak * 4}k`, '-c:a', 'aac', '-b:a', '192k', ...(cut ? ['-af', `afade=t=out:st=${(end - FADE).toFixed(3)}:d=${FADE}`, '-t', end.toFixed(3)] : ['-shortest']), '-movflags', '+faststart', outputPath];
    await new Promise((resolve, reject) => {
      const child = spawn(ffmpeg, args, { windowsHide: true });
      let err = '';
      child.stderr.setEncoding('utf8').on('data', (text) => { err = (err + text).slice(-2000); });
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.trim().split('\n').pop() || 'ffmpeg 没有合成视频'))));
    });
  } finally { fs.rmSync(path.join(dir, 'frames'), { recursive: true, force: true }); } // A long film leaves more than a gigabyte.
}
