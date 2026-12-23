import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listen, renderFilm } from './psychology-film-render.js';

// The engine is replaced by a script that records its arguments. Node runs it instead of Python.
function setup(t, program) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'studio-engine'));
  for (const name of ['render.py', 'listen.py']) fs.writeFileSync(path.join(root, 'studio-engine', name), program);
  const jobDir = path.join(root, 'job'), patches = [];
  fs.mkdirSync(jobDir);
  return { root, jobDir, patches, base: { root, jobDir, workDir: root, ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', config: { studioPython: process.execPath }, patch: (value) => patches.push(value) } };
}
const script = { audio: { mode: 'tts', voice: 'am_adam', speed: 1 }, shots: [{ say: 'He pulls away.' }, { say: 'She waits.' }] };

test('both ratios of one text share a single AI recording', async (t) => {
  const { root, jobDir, patches, base } = setup(t, "require('fs').writeFileSync(process.argv[process.argv.indexOf('--out')+1],process.argv.slice(2).join('|'));console.log('progress 60/120');console.log('progress 120/120');");
  const spoken = [];
  const speak = ({ text, outDir }) => { spoken.push(text); fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, 'speech.wav'), ''); return { words: [{ text: 'He', start: 0, end: 0.2 }] }; };
  for (const ratio of ['9:16', '16:9']) {
    const outputPath = path.join(root, ratio.replace(':', 'x'));
    await renderFilm({ ...base, spec: { ratio, script }, outputPath, speak });
    assert.match(fs.readFileSync(outputPath, 'utf8'), new RegExp(`--ratio\\|${ratio}`));
  }
  assert.deepEqual(spoken, ['He pulls away. She waits.']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(jobDir, 'words.json'), 'utf8'))[0].text, 'He');
  assert.deepEqual(patches.filter((item) => item.percent > 4).map((item) => item.percent), [46, 82, 46, 82]);
});

test('the reason the engine gives is reported', async (t) => {
  const { base, root } = setup(t, "console.error('Traceback');console.error('script error: shot 2: no word');process.exit(1)");
  const speak = ({ outDir }) => { fs.mkdirSync(outDir, { recursive: true }); return { words: [{ text: 'He', start: 0, end: 1 }] }; };
  await assert.rejects(renderFilm({ ...base, spec: { ratio: '9:16', script }, outputPath: path.join(root, 'x.mp4'), speak }), /^Error: script error: shot 2: no word$/);
  await assert.rejects(renderFilm({ ...base, config: { studioPython: '/no/such/python' }, spec: { ratio: '9:16', script }, outputPath: path.join(root, 'x.mp4'), speak }), /找不到 Python/);
});

test('listening downloads the recording and returns timed words', async (t) => {
  const { base } = setup(t, "const a=process.argv,f=require('fs');f.writeFileSync(a[a.indexOf('--out')+1],JSON.stringify({language:'en',words:[{text:f.readFileSync(a[a.indexOf('--media')+1],'utf8'),start:0,end:1}]}))");
  t.mock.method(globalThis, 'fetch', async () => new Response('hello'));
  assert.deepEqual(await listen({ ...base, spec: { mediaUrl: 'https://factory.test/x', mediaName: 'a.mp3' } }), { language: 'en', words: [{ text: 'hello', start: 0, end: 1 }] });
});
