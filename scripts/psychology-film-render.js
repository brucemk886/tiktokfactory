// Runs studio-engine (Python) for one job: "film" makes an MP4 from a stored script, "listen" writes down what a recording says.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { generateKokoroSpeech } from './kokoro-tts.js';

const lastLine = (text) => String(text).trim().split(/\r?\n/).filter(Boolean).pop() || '';

function runPython(python, args, { onLine = () => {}, timeout } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, args, { windowsHide: true, timeout, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' } });
    let rest = '', errors = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach(onLine);
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { errors = (errors + chunk).slice(-4000); });
    child.on('error', (error) => reject(new Error(error.code === 'ENOENT' ? `找不到 Python：${python}` : error.message)));
    child.on('close', (code, signal) => (code === 0 ? resolve() : reject(signal ? new Error('Python 超时，已停止') : new Error(lastLine(errors) || `Python 退出码 ${code}`))));
  });
}

async function download(url, file) {
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw new Error(`下载原视频失败（HTTP ${response.status}）`);
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

/** Speaks the narration once per text, voice and speed, so both ratios share one recording. */
function speech(script, { cacheDir, ffmpeg, config, speak }) {
  const text = script.shots.map((shot) => shot.say).join(' '), { voice, speed = 1 } = script.audio;
  const dir = path.join(cacheDir, crypto.createHash('sha256').update(`${voice}\0${speed}\0${text}`).digest('hex').slice(0, 20));
  const wav = path.join(dir, 'speech.wav'), done = path.join(dir, 'words.json');
  if (!fs.existsSync(done)) {
    const result = speak({ text, voice, speed, minimumCharacters: 2, outDir: dir, ffmpeg, config });
    if (!result.words?.length) throw new Error('配音没有返回逐词时间');
    fs.writeFileSync(done, JSON.stringify(result.words));
  }
  return { audio: wav, words: JSON.parse(fs.readFileSync(done, 'utf8')) };
}

export async function renderFilm({ spec, root, workDir, jobDir, outputPath, ffmpeg, ffprobe, config = {}, patch, speak = generateKokoroSpeech }) {
  const file = (name) => path.join(jobDir, name);
  let audio, words;
  if (spec.script.audio.mode === 'original') {
    patch({ percent: 4, message: '正在读取原声…' });
    const source = file(`source${path.extname(spec.mediaName || '') || '.mp4'}`);
    await download(spec.mediaUrl, source);
    audio = file('soundtrack.wav');
    const cut = spawnSync(ffmpeg, ['-y', '-v', 'error', '-i', source, '-vn', '-ac', '2', '-ar', '48000', audio], { windowsHide: true, encoding: 'utf8' });
    if (cut.status !== 0) throw new Error(`原视频里没有可用的声音：${lastLine(cut.stderr)}`);
    words = spec.words;
  } else {
    patch({ percent: 4, message: '正在生成 AI 配音…' });
    ({ audio, words } = speech(spec.script, { cacheDir: path.join(workDir, 'psychology-studio', 'film-voice'), ffmpeg, config, speak }));
  }
  fs.writeFileSync(file('script.json'), JSON.stringify(spec.script));
  fs.writeFileSync(file('words.json'), JSON.stringify(words));
  const args = [path.join(root, 'studio-engine', 'render.py'), '--script', file('script.json'), '--words', file('words.json'), '--audio', audio, '--ratio', spec.ratio, '--out', outputPath, '--ffmpeg', ffmpeg, '--ffprobe', ffprobe];
  if (config.studioJobs) args.push('--jobs', String(config.studioJobs));
  let shown = 0;
  await runPython(config.studioPython || 'python', args, { onLine: (text) => {
    const [, done, total] = text.match(/^progress (\d+)\/(\d+)/) || [];
    if (!total) return;
    const percent = 10 + Math.round((done / total) * 72);
    if (percent > shown) patch({ percent: shown = percent, message: `正在绘制画面 ${Math.round((done / total) * 100)}%` });
  } });
}

export async function listen({ spec, root, jobDir, config = {}, patch = () => {}, timeout }) {
  patch({ percent: 10, message: '正在识别原声文案…' });
  const source = path.join(jobDir, `source${path.extname(spec.mediaName || '') || '.mp4'}`), out = path.join(jobDir, 'heard.json');
  await download(spec.mediaUrl, source);
  await runPython(config.whisperPython || config.studioPython || 'python', [path.join(root, 'studio-engine', 'listen.py'), '--media', source, '--out', out, ...(config.whisperModel ? ['--model', config.whisperModel] : [])], { timeout });
  const { language, words } = JSON.parse(fs.readFileSync(out, 'utf8'));
  return { language, words };
}

/** Listens beside the queue, for proofreading, and leaves no files behind. */
export async function hearWords({ spec, root, workDir, config }) {
  const jobDir = fs.mkdtempSync(path.join(workDir, 'listen-again-'));
  try { return (await listen({ spec, root, jobDir, config, timeout: 10 * 60 * 1000 })).words; } finally { fs.rmSync(jobDir, { recursive: true, force: true }); }
}
