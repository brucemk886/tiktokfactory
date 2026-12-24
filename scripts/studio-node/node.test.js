import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { applyBundle } from './apply-bundle.js';
import { buildBundle } from './make-bundle.mjs';
import { createNode, drawingProcesses, nodeId } from './node.js';

const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'node-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const pack = (bundle) => zlib.gzipSync(JSON.stringify(bundle));

test('drawing processes follow free memory and cores', () => {
  const gb = 2 ** 30;
  assert.equal(drawingProcesses({ cores: 16, free: 16 * gb }), 8);
  assert.equal(drawingProcesses({ cores: 4, free: 16 * gb }), 3);
  assert.equal(drawingProcesses({ cores: 16, free: 4 * gb }), 4);
  assert.equal(drawingProcesses({ cores: 16, free: 1 * gb }), 1);
});

test('the bundle holds a complete program, and a damaged one is refused', (t) => {
  const home = temp(t), bundle = buildBundle();
  const version = applyBundle(home, pack(bundle)), app = path.join(home, 'app', version);
  assert.equal(fs.readFileSync(path.join(home, 'app', 'current.txt'), 'utf8'), version);
  // Every local import of the shipped scripts is shipped too.
  const check = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, name] of fs.readFileSync(file, 'utf8').matchAll(/from ['"](\.[^'"]+)['"]/g)) check(path.resolve(path.dirname(file), name), seen);
    return seen;
  };
  assert.ok(check(path.join(app, 'scripts/studio-node/node.js')).size + check(path.join(app, 'scripts/studio-node/film.js')).size > 5);
  assert.ok(fs.existsSync(path.join(app, 'studio-engine/render.py')));
  assert.throws(() => applyBundle(home, pack({ ...bundle, version: 'x' })), /不完整/);
});

test('a copied folder gets its own id', (t) => {
  const home = temp(t), id = nodeId(home);
  assert.match(id, /^studio-[a-z0-9-]+$/);
  assert.equal(nodeId(home), id);
  fs.writeFileSync(path.join(home, 'work', 'id.json'), JSON.stringify({ host: 'other', id: 'studio-other-1' }));
  assert.notEqual(nodeId(home), 'studio-other-1');
});

// The real program against a small factory. Node stands in for Python and ffmpeg.
async function factory(t, { film, answers = {} }) {
  const home = temp(t), bundle = buildBundle(), version = applyBundle(home, pack(bundle)), root = path.join(home, 'app', version), calls = [];
  fs.writeFileSync(path.join(root, 'studio-engine/render.py'), film);
  // Node reads .py as CommonJS only outside a module package.
  fs.writeFileSync(path.join(root, 'studio-engine/package.json'), '{}');
  const tool = path.join(home, 'tool');
  fs.writeFileSync(tool, '#!/bin/sh\necho \'{"streams":[{"codec_type":"video","width":1080,"height":1920},{"codec_type":"audio"}],"format":{"duration":"2.5"}}\'\n', { mode: 0o755 });
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const name = request.url.split('/').pop(), raw = Buffer.concat(chunks);
    calls.push({ name, body: name === 'upload' ? raw.toString() : raw.length ? JSON.parse(raw) : null });
    response.setHeader('content-type', 'application/json');
    if (name === 'studio-engine') return response.end(pack(bundle));
    response.end(JSON.stringify(answers[name] ?? {}));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const settings = { url: `http://127.0.0.1:${server.address().port}`, token: 't' };
  answers.claim ??= { job: { id: 'j1', payload: { renderId: 'r1', spec: { ratio: '9:16', mediaUrl: `${settings.url}/source`, script: { audio: { mode: 'original' }, shots: [] }, words: [] } } } };
  const node = createNode({ home, root, version, settings, log: () => {}, reportMs: 100, retryMs: 1, paths: { studioPython: process.execPath, ffmpeg: tool, ffprobe: tool, voice: false } });
  return { node, calls, home, version, bundle };
}
const names = (calls) => calls.map((call) => call.name);
const DRAW = "require('fs').writeFileSync(process.argv[process.argv.indexOf('--out')+1],'the film');console.log('progress 1/1')";

test('a film is drawn, uploaded and reported', { skip: process.platform === 'win32' }, async (t) => {
  const { node, calls, home } = await factory(t, { film: DRAW });
  assert.equal(await node.turn(), 'drawn');
  assert.equal(calls.find((call) => call.name === 'upload').body, 'the film');
  const { body } = calls.at(-1);
  assert.equal(calls.at(-1).name, 'complete');
  assert.deepEqual([body.error, body.result.results[0].renderId, body.result.results[0].duration], [undefined, 'r1', 2.5]);
  assert.deepEqual(fs.readdirSync(path.join(home, 'work/jobs')), []);
});

test('a drawing error is reported and nothing is uploaded', { skip: process.platform === 'win32' }, async (t) => {
  const { node, calls } = await factory(t, { film: "console.error('script error: shot 2');process.exit(1)" });
  await node.turn();
  assert.equal(calls.at(-1).body.error, 'script error: shot 2');
  assert.ok(!names(calls).includes('upload'));
});

test('a film given to another computer stops at once', { skip: process.platform === 'win32' }, async (t) => {
  const { node, calls } = await factory(t, { film: 'setTimeout(()=>{},60000)', answers: { progress: { cancelled: true } } });
  const started = Date.now();
  await node.turn();
  assert.ok(Date.now() - started < 10_000);
  assert.ok(!names(calls).includes('upload') && !names(calls).includes('complete'));
});

test('a newer engine is fetched before any film', async (t) => {
  const { node, home, bundle } = await factory(t, { film: '', answers: { claim: { job: null, studioVersion: 'newer' } } });
  assert.equal(await node.turn(), 'update');
  assert.equal(fs.readFileSync(path.join(home, 'app/current.txt'), 'utf8'), bundle.version);
});
