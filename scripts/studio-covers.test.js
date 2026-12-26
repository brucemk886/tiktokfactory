import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeCover } from './studio-covers.js';

function setup(t, { cover = { id: 'v1' }, good = () => true } = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'covers-')), 'work'), calls = [], limits = [];
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));
  return { dir, calls, limits, options: { dir, ffmpeg: 'ffmpeg',
    request: async (url, { method, body }) => { calls.push([method, url.split('studio-covers/')[1], body.image]); return { cover }; },
    download: async (url, limit) => { limits.push(limit); return Buffer.from('video'); },
    cut: async (ffmpeg, input, output) => { const ok = good(limits.at(-1)); if (ok) fs.writeFileSync(output, 'jpeg'); return ok; } } };
}

test('a cover is cut from the beginning of the video and the files are removed', async (t) => {
  const { dir, calls, limits, options } = setup(t);
  assert.equal(await makeCover(options), true);
  assert.deepEqual(calls, [['POST', 'claim', undefined], ['PUT', 'v1', Buffer.from('jpeg').toString('base64')]]);
  assert.deepEqual([limits, fs.existsSync(dir)], [[3 * 1024 * 1024], false]);
});

test('a video with its index at the end is read whole; one that cannot be read is reported once', async (t) => {
  const late = setup(t, { good: (limit) => limit === 0 });
  await makeCover(late.options);
  assert.deepEqual([late.limits.length, late.calls.at(-1)[0]], [2, 'PUT']);
  const broken = setup(t, { good: () => false });
  await makeCover(broken.options);
  assert.deepEqual(broken.calls.at(-1).slice(0, 2), ['POST', 'v1/failed']);
});

test('nothing is loaded when no cover is waiting', async (t) => {
  const { limits, options } = setup(t, { cover: null });
  assert.deepEqual([await makeCover(options), limits], [false, []]);
});
