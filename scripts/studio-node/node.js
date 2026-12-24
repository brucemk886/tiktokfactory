// An extra computer that only draws films for the factory. Started and restarted by start.mjs in the portable folder:
//   <home>/settings.json   {"url","token"}
//   <home>/runtime         Node, Python, ffmpeg and, when present, the Kokoro voice
//   <home>/app/<version>   this program and studio-engine, replaced whenever the factory has a newer one
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyBundle } from './apply-bundle.js';

export const RESTART = 75; // Exit code that asks start.mjs to start the version in current.txt.
const REPORT_MS = 20_000, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);

/** One drawing process per core but one, as far as free memory allows. Measured: 60–270 MB each, plus 1.2 GB for ffmpeg. */
export function drawingProcesses({ cores = os.availableParallelism(), free = os.freemem() } = {}) {
  return Math.max(1, Math.min(8, cores - 1, Math.floor((free / 1048576 - 2500) / 350)));
}

/** Remembers this computer's id. A folder copied from another computer gets a new one. */
export function nodeId(home) {
  const file = path.join(home, 'work', 'id.json'), host = os.hostname();
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.host === host) return saved.id;
  } catch { /* first start */ }
  const id = `studio-${host.toLowerCase().replace(/[^a-z0-9-]+/g, '').slice(0, 30) || 'pc'}-${crypto.randomBytes(3).toString('hex')}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ host, id }));
  return id;
}

export function runtimePaths(home) {
  const runtime = path.join(home, 'runtime'), kokoro = path.join(runtime, 'kokoro');
  const python = (dir) => path.join(dir, 'python', exe('python'));
  return { studioPython: python(runtime), ffmpeg: path.join(runtime, 'ffmpeg', exe('ffmpeg')), ffprobe: path.join(runtime, 'ffmpeg', exe('ffprobe')), kokoroRoot: kokoro, kokoroPython: python(kokoro), voice: fs.existsSync(python(kokoro)) };
}

function stopTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
}

export function createNode({ home, root, version, settings, paths = runtimePaths(home), log = console.log, reportMs = REPORT_MS, retryMs = 5000 }) {
  const id = nodeId(home), work = path.join(home, 'work');
  const request = async (pathname, { body, timeout = 60_000, ...init } = {}) => {
    const response = await fetch(settings.url + pathname, {
      method: body === undefined ? 'GET' : 'POST', ...init, signal: AbortSignal.timeout(timeout),
      headers: { authorization: `Bearer ${settings.token}`, 'x-factory-worker': id, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...init.headers },
      body: init.raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    if (response.ok) return response;
    const { error } = await response.json().catch(() => ({}));
    throw Object.assign(new Error(error || `工厂返回 ${response.status}`), { status: response.status });
  };
  const post = async (pathname, body) => (await request(pathname, { body })).json();
  const insist = async (work, tries = 6) => {
    for (let n = 1; ; n += 1) {
      try { return await work(); } catch (error) {
        if (n === tries || (error.status >= 400 && error.status < 500)) throw error;
        log(`连接不稳，稍后重试：${error.message}`);
        await sleep(retryMs * n);
      }
    }
  };

  async function draw(job) {
    const jobDir = path.join(work, 'jobs', String(job.id).replace(/[^a-zA-Z0-9_-]/g, '')), payload = path.join(jobDir, 'payload.json'), statusFile = path.join(jobDir, 'status.json');
    fs.rmSync(jobDir, { recursive: true, force: true });
    fs.mkdirSync(jobDir, { recursive: true });
    const jobs = drawingProcesses();
    fs.writeFileSync(payload, JSON.stringify({ spec: job.payload.spec, root, workDir: work, ffmpeg: paths.ffmpeg, ffprobe: paths.ffprobe, config: { ...paths, studioJobs: jobs } }));
    log(`开始出片：${job.payload.spec.template?.name || ''}（${job.payload.spec.ratio}，${jobs} 个进程）`);
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'studio-node', 'film.js'), payload, statusFile], {
      cwd: root, stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32',
      // Another Python on this computer must not mix with the one in the folder.
      env: { ...process.env, PYTHONHOME: undefined, PYTHONPATH: undefined, PYTHONNOUSERSITE: '1', ...(paths.voice ? { HF_HOME: path.join(paths.kokoroRoot, 'hf'), HF_HUB_OFFLINE: '1' } : {}) },
    });
    let ended = false, status = { percent: 2, message: '出片电脑已接单' }, reportedAt = 0, shown = -1;
    child.on('close', () => { ended = true; });
    child.on('error', (error) => { ended = true; status = { done: true, error: error.message }; });
    const read = () => { try { status = JSON.parse(fs.readFileSync(statusFile, 'utf8')); } catch { /* not written yet */ } };
    const report = async () => (await post(`/api/worker/jobs/${encodeURIComponent(job.id)}/progress`, { percent: status.percent || 2, message: status.message || '' })).cancelled;
    try {
      while (!ended) {
        await sleep(500);
        read();
        const step = Math.floor((status.percent || 0) / 10);
        if (step !== shown) { shown = step; log(`  ${status.percent || 0}%  ${status.message || ''}`); }
        if (Date.now() - reportedAt < reportMs) continue;
        reportedAt = Date.now();
        // A short network failure must not stop the drawing.
        if (await report().catch(() => false)) { log('任务已取消或转给别的电脑，停止这一条。'); stopTree(child); return; }
      }
      read();
      const finish = (body) => insist(() => post(`/api/worker/jobs/${encodeURIComponent(job.id)}/complete`, body));
      if (status.error || !status.film) {
        log(`这一条失败：${status.error || '画图程序意外退出'}`);
        return await finish({ error: status.error || '画图程序意外退出，可能是内存不足', percent: 0 });
      }
      const film = status.film, renderId = job.payload.renderId, name = `${renderId}-${job.payload.spec.ratio === '16:9' ? '16x9' : '9x16'}.mp4`;
      if (await insist(report)) { log('任务已取消或转给别的电脑，不上传。'); return; }
      const beat = setInterval(() => report().catch(() => {}), reportMs);
      try {
        await insist(() => request(`/api/worker/psychology-studio-renders/${encodeURIComponent(renderId)}/upload`, {
          method: 'PUT', raw: fs.readFileSync(film.filePath), timeout: 15 * 60_000,
          headers: { 'content-type': 'video/mp4', 'x-file-name': encodeURIComponent(name), 'x-file-size': String(film.size), 'x-content-sha256': film.sha256, 'x-video-duration': String(film.duration), 'x-video-width': String(film.width), 'x-video-height': String(film.height) },
        }));
      } catch (error) {
        log(`上传失败：${error.message}`);
        return await finish({ error: `画完了但上传失败：${error.message}`, percent: 92 });
      } finally { clearInterval(beat); }
      const { filePath, ...facts } = film;
      await finish({ message: `成片已入库（${film.width}×${film.height}, ${film.duration}s）`, percent: 100, result: { results: [{ ...facts, renderId, fileName: name }] } });
      log('完成，已传回工厂。');
    } finally {
      if (!ended) stopTree(child);
      fs.rmSync(jobDir, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  /** Asks for one film. Returns 'update' after fetching a newer program, 'drawn' or 'idle'. */
  async function turn() {
    const claim = await post('/api/worker/claim', { workerId: id, types: ['psychology-studio-render'], psychologyStudioRender: true, studioEngine: true, studioNode: true, studioVersion: version, studioVoice: paths.voice });
    if (claim.studioVersion && claim.studioVersion !== version) {
      log('工厂更新了模板，正在下载…');
      applyBundle(home, Buffer.from(await (await request('/api/worker/studio-engine', { timeout: 10 * 60_000 })).arrayBuffer()));
      return 'update';
    }
    if (!claim.job) return 'idle';
    await draw(claim.job);
    return 'drawn';
  }
  return { id, turn, draw };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), home = path.resolve(root, '../..');
  const settings = JSON.parse(fs.readFileSync(path.join(home, 'settings.json'), 'utf8'));
  const log = (text) => console.log(`${new Date().toLocaleTimeString('zh-CN', { hour12: false })}  ${text}`);
  fs.rmSync(path.join(home, 'work', 'jobs'), { recursive: true, force: true });
  const paths = runtimePaths(home), node = createNode({ home, root, version: path.basename(root), settings, paths, log });
  log(`这台电脑的编号：${node.id}${paths.voice ? '' : '（没有配音程序，只接原声的片）'}`);
  let waiting = false;
  while (true) {
    try {
      const result = await node.turn();
      if (result === 'update') process.exit(RESTART);
      if (result === 'idle') {
        if (!waiting) log('已连上工厂，正在等任务。');
        waiting = true;
        await sleep(30_000);
      } else waiting = false;
    } catch (error) {
      waiting = false;
      log(error.status === 401 ? '工厂不认这台电脑的密钥，请重新拷贝出片文件夹。' : `出错了，1 分钟后再试：${error.cause?.code || ''} ${error.message}`);
      await sleep(60_000);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
