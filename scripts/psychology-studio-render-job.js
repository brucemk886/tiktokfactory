// Local Remotion MP4 Renderer for Psychology Studio (quiz layouts, long episodes and studio-engine films).
// Invoked automatically by scripts/factory-cloud-worker.js OR directly via CLI:
//   node scripts/psychology-studio-render-job.js <payload.json> <job.json>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readConfig } from './video-core.js';
import { resolveStorageDirs } from './storage-paths.js';
import { generateStudioSoundtrackWav } from './psychology-studio-audio.js';
import { renderEpisode } from './psychology-episode-render.js';
import { listen, renderFilm } from './psychology-film-render.js';
import { writeRemix } from './studio-remix-writer.js';

const root = process.cwd();
const payloadPath = process.argv[2];
const jobPath = process.argv[3];
if (!payloadPath || !jobPath) {
  throw new Error('Usage: node scripts/psychology-studio-render-job.js <payload.json> <job.json>');
}

const payload = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));
const config = readConfig(root);
const { outputDir, workDir } = resolveStorageDirs(root, config);
const studioOutDir = path.join(outputDir, 'psychology-studio');
const cardCacheDir = path.join(workDir, 'psychology-studio', 'card-cache');
const safeId = String(payload.renderId || payload.spec?.renderId || `psr-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
const jobDir = path.join(workDir, 'psychology-studio', safeId);

fs.mkdirSync(studioOutDir, { recursive: true });
fs.mkdirSync(cardCacheDir, { recursive: true });
fs.mkdirSync(jobDir, { recursive: true });

function patchJob(patch) {
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(jobPath, 'utf8')); } catch {}
  const next = { ...prev, ...patch, updatedAt: Date.now() };
  fs.writeFileSync(jobPath, JSON.stringify(next, null, 2), 'utf8');
}

function findBinary(name) {
  const candidates = [
    path.join(root, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', `${name}.exe`),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'ffmpeg-8.0.1-full_build', 'bin', `${name}.exe`),
  ];
  for (const cand of candidates) {
    if (cand && fs.existsSync(cand)) return cand;
  }
  return name;
}

function extFromUrlOrType(url, contentType = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('webp')) return '.webp';
  if (ct.includes('png')) return '.png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return '.jpg';
  const m = String(url || '').match(/\.(webp|png|jpe?g)(?:\?|$)/i);
  return m ? `.${m[1].toLowerCase()}` : '.webp';
}

async function cacheImageUrl(url, assetDir, urlMap) {
  const clean = String(url || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return clean;
  if (urlMap.has(clean)) return urlMap.get(clean);

  const hash = crypto.createHash('sha1').update(clean).digest('hex').slice(0, 16);
  // Check local cache for any matching extension
  let cachedFile = '';
  for (const ext of ['.webp', '.jpg', '.png', '.jpeg']) {
    const p = path.join(cardCacheDir, `${hash}${ext}`);
    if (fs.existsSync(p) && fs.statSync(p).size > 256) {
      cachedFile = p;
      break;
    }
  }
  if (!cachedFile) {
    const res = await fetch(clean, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`下载卡片图失败 (${res.status}): ${clean.split('?')[0]}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length < 256) throw new Error(`卡片图文件异常: ${clean.split('?')[0]}`);
    const ext = extFromUrlOrType(clean, res.headers.get('content-type'));
    cachedFile = path.join(cardCacheDir, `${hash}${ext}`);
    fs.writeFileSync(cachedFile, bytes);
  }
  const fileName = `card-${hash}${path.extname(cachedFile)}`;
  fs.copyFileSync(cachedFile, path.join(assetDir, fileName));
  urlMap.set(clean, fileName);
  return fileName;
}

async function localizeSpecImages(obj, assetDir, urlMap) {
  if (Array.isArray(obj)) {
    const out = [];
    for (const item of obj) out.push(await localizeSpecImages(item, assetDir, urlMap));
    return out;
  }
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if ((k === 'imageUrl' || k === 'url') && typeof v === 'string' && /^https?:\/\//i.test(v)) {
        out[k] = await cacheImageUrl(v, assetDir, urlMap);
      } else {
        out[k] = await localizeSpecImages(v, assetDir, urlMap);
      }
    }
    return out;
  }
  return obj;
}

function probeVideo(filePath) {
  const ffprobeBin = findBinary('ffprobe');
  const res = spawnSync(ffprobeBin, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', filePath], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (res.status !== 0) {
    throw new Error(`ffprobe 校验失败: ${String(res.stderr || res.stdout || '').slice(-800)}`);
  }
  const data = JSON.parse(res.stdout || '{}');
  const video = (data.streams || []).find((s) => s.codec_type === 'video');
  const audio = (data.streams || []).find((s) => s.codec_type === 'audio');
  if (!video) throw new Error('成片缺少视频流');
  if (!audio) throw new Error('成片缺少音频流');
  return {
    width: Number(video.width || 0),
    height: Number(video.height || 0),
    duration: Number(data.format?.duration || video.duration || 0),
    videoCodec: video.codec_name || '',
    audioCodec: audio.codec_name || '',
  };
}

async function main() {
  const spec = payload.spec;
  const progress = (value) => patchJob({ status: 'running', ...value });
  if (spec?.kind === 'listen') {
    const heard = await listen({ spec, root, jobDir, config, patch: progress });
    fs.rmSync(jobDir, { recursive: true, force: true });
    return patchJob({ status: 'done', percent: 100, message: `识别到 ${heard.words.length} 个词`, heard, results: [] });
  }
  if (spec?.kind === 'remix') {
    const remix = await writeRemix({ spec, dir: jobDir, config, patch: progress });
    fs.rmSync(jobDir, { recursive: true, force: true });
    return patchJob({ status: 'done', percent: 100, message: `写好 ${remix.items.length} 条二创`, remix, results: [] });
  }
  if (spec?.kind === 'film') {
    const name = `${safeId}-${spec.ratio === '16:9' ? '16x9' : '9x16'}.mp4`, output = path.join(studioOutDir, name);
    await renderFilm({ spec, root, workDir, jobDir, outputPath: output, ffmpeg: findBinary('ffmpeg'), ffprobe: findBinary('ffprobe'), config, patch: progress });
    return finish(output, name);
  }
  if (spec?.kind === 'episode') {
    const assetDir = path.join(jobDir, 'public');
    fs.mkdirSync(assetDir, { recursive: true });
    const name = `${safeId}-episode-16x9.mp4`, output = path.join(studioOutDir, name);
    await renderEpisode({ spec, root, workDir, assetDir, outputPath: output, ffmpeg: findBinary('ffmpeg'), config,
      localize: (value) => localizeSpecImages(value, assetDir, new Map()), patch: (value) => patchJob({ status: 'running', ...value }),
      remotion: (composition, file, props, quality) => runRemotion(composition, file, props, assetDir, quality) });
    return finish(output, name);
  }
  if (!spec || !spec.storyboard?.beats?.length) {
    throw new Error('缺少有效的心理学渲染配置 spec.storyboard.beats');
  }

  const assetDir = path.join(jobDir, 'public');
  const propsPath = path.join(jobDir, 'remotion-props.json');
  fs.mkdirSync(assetDir, { recursive: true });

  patchJob({ status: 'running', percent: 12, message: '正在缓存卡片高清素材…' });
  const urlMap = new Map();
  const localizedSpec = await localizeSpecImages(spec, assetDir, urlMap);

  patchJob({ status: 'running', percent: 26, message: '正在合成同步音效与环境配乐…' });
  const audioFileName = `${safeId}.soundtrack.wav`;
  const audioPath = path.join(assetDir, audioFileName);
  generateStudioSoundtrackWav(localizedSpec.storyboard, audioPath, {
    theme: localizedSpec.template?.theme || 'warm_linen',
    enableSfx: localizedSpec.template?.config?.showTickSound !== false,
  });

  fs.writeFileSync(propsPath, JSON.stringify({
    spec: localizedSpec,
    audioSrc: audioFileName,
  }, null, 2), 'utf8');

  const ratioTag = localizedSpec.ratio === '16:9' ? '16x9' : '9x16';
  const layoutTag = String(localizedSpec.template?.layout || 'studio').replace(/[^a-z0-9_-]/gi, '');
  const outFileName = `${safeId}-${layoutTag}-${ratioTag}.mp4`;
  const outputPath = path.join(studioOutDir, outFileName);

  patchJob({ status: 'running', percent: 42, message: `Remotion 正在渲染 ${localizedSpec.resolution?.width || 1080}×${localizedSpec.resolution?.height || 1920} MP4…` });
  runRemotion('PsychologyStudioVideo', outputPath, propsPath, assetDir, ['--crf', '20']);
  finish(outputPath, outFileName);
}

function runRemotion(composition, outputPath, propsPath, assetDir, quality) {
  const remotionCli = path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
  if (!fs.existsSync(remotionCli)) throw new Error('Remotion CLI 不存在，请先运行 npm install');
  const args = [remotionCli, 'render', path.join(root, 'remotion', 'index.jsx'), composition, outputPath,
    '--props=' + propsPath, '--public-dir=' + assetDir, '--overwrite', '--codec', 'h264', ...quality, '--concurrency', '2'];
  const chromePath = [process.env.REMOTION_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
  if (chromePath) args.push('--browser-executable', chromePath);
  const renderProc = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 20 * 1024 * 1024 });
  if (renderProc.status !== 0) throw new Error(`Remotion 渲染失败: ${String(renderProc.stderr || renderProc.stdout || '').slice(-1500)}`);
}

function finish(outputPath, outFileName) {
  patchJob({ status: 'running', percent: 84, message: '正在校验 MP4 视频流与音频流…' });
  const meta = probeVideo(outputPath);
  const stat = fs.statSync(outputPath);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(outputPath)).digest('hex');

  try { fs.rmSync(jobDir, { recursive: true, force: true }); } catch {}

  patchJob({
    status: 'done',
    percent: 92,
    message: `本地成片已生成 (${meta.width}×${meta.height}, ${meta.duration.toFixed(1)}s)，准备上传入库…`,
    results: [
      {
        renderId: safeId,
        filePath: outputPath,
        fileName: outFileName,
        size: stat.size,
        sha256,
        width: meta.width,
        height: meta.height,
        duration: Number(meta.duration.toFixed(2)),
        videoCodec: meta.videoCodec,
        audioCodec: meta.audioCodec,
      },
    ],
  });
}

main().catch((err) => {
  patchJob({
    status: 'failed',
    percent: 100,
    message: String(err?.message || err),
    error: String(err?.stack || err),
    results: [],
  });
  process.exitCode = 1;
});
