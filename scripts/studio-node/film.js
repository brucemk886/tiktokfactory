// Draws one film in its own process, so that node.js can stop it: node film.js <payload.json> <status.json>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { renderFilm } from '../psychology-film-render.js';

const [payloadPath, statusPath] = process.argv.slice(2);
const { spec, root, workDir, ffmpeg, ffprobe, config } = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));
const jobDir = path.dirname(payloadPath), outputPath = path.join(jobDir, 'film.mp4');
const patch = (value) => {
  fs.writeFileSync(`${statusPath}.tmp`, JSON.stringify(value));
  fs.renameSync(`${statusPath}.tmp`, statusPath);
};

function probe(file) {
  const run = spawnSync(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  if (run.status !== 0) throw new Error('成片无法读取');
  const { streams, format } = JSON.parse(run.stdout), video = streams.find((item) => item.codec_type === 'video');
  if (!video || !streams.some((item) => item.codec_type === 'audio')) throw new Error('成片缺少画面或声音');
  return { width: video.width, height: video.height, duration: Number(Number(format.duration).toFixed(2)) };
}

// Closing the window ends node.js but not the hidden processes below it.
const parent = process.ppid;
setInterval(() => {
  try { process.kill(parent, 0); } catch {
    if (process.platform === 'win32') spawnSync('taskkill.exe', ['/PID', String(process.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-process.pid, 'SIGKILL');
  }
}, 3000).unref();

try {
  await renderFilm({ spec, root, workDir, jobDir, outputPath, ffmpeg, ffprobe, config, patch });
  const bytes = fs.readFileSync(outputPath);
  patch({ done: true, percent: 92, message: '画完了，正在上传', film: { filePath: outputPath, size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), ...probe(outputPath) } });
} catch (error) {
  patch({ done: true, error: String(error.message || error).slice(0, 500) });
}
