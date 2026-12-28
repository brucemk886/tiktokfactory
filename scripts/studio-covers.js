// Cuts cover pictures of original videos and finished films, one at a time, so that the pages need not load the videos.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const START = 3 * 1024 * 1024, IDLE = 5 * 60 * 1000, PAUSE = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The first picture after half a second, 480 pixels high. */
export function cutCover(ffmpeg, input, output, run = spawn) {
  return new Promise((resolve, reject) => {
    const child = run(ffmpeg, ['-y', '-v', 'error', '-ss', '0.5', '-i', input, '-frames:v', '1', '-vf', 'scale=-2:480', '-q:v', '5', output], { windowsHide: true, stdio: 'ignore' });
    child.on('error', reject); // No ffmpeg here: that says nothing about the video.
    child.on('close', (code) => resolve(code === 0 && fs.existsSync(output) && fs.statSync(output).size > 100));
  });
}

/** Makes one cover. Returns false when none is waiting. `download` fetches a path, up to `limit` bytes when it is given. */
export async function makeCover({ request, download, dir, ffmpeg, cut = cutCover }) {
  const { cover } = await request('/api/worker/studio-covers/claim', { method: 'POST', body: {} });
  if (!cover) return false;
  const base = `/api/worker/studio-covers/${encodeURIComponent(cover.id)}`, video = path.join(dir, 'video.bin'), picture = path.join(dir, 'cover.jpg');
  fs.mkdirSync(dir, { recursive: true });
  try {
    // Our films and most originals keep their index in front, so their beginning is enough.
    for (const limit of [START, 0]) {
      fs.rmSync(picture, { force: true });
      fs.writeFileSync(video, await download(base + '/video', limit));
      if (await cut(ffmpeg, video, picture)) {
        await request(base, { method: 'PUT', body: { image: fs.readFileSync(picture).toString('base64') } });
        return true;
      }
    }
    await request(base + '/failed', { method: 'POST', body: {} });
    return true;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** Runs beside rendering for as long as the factory program runs. */
export async function runStudioCovers(options) {
  // Without ffmpeg nothing is claimed, so that no video uses up its tries.
  if (spawnSync(options.ffmpeg, ['-version'], { windowsHide: true, stdio: 'ignore' }).status !== 0) throw new Error('没有找到 ffmpeg');
  while (true) {
    let more = false;
    try { more = await makeCover(options); } catch (error) { console.error('视频封面：', error.message || error); }
    await sleep(more ? PAUSE : IDLE);
  }
}
