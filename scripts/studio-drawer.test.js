import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStudioDrawer, drawFilm, joined, pieces } from './studio-drawer.js';
import { plainEnv } from './studio-drawn-film.js';
import { sameIdea } from './studio-style.js';

const block = (code) => '```python\n' + code + '\n```';
const WORK = { id: 'bt-1', title: 'T', narration: 'He pulls away. She waits.', before: { recent: [{ title: 'Old', visuals: ['a man rides a rocket'] }], siblings: [] } };
const WORDS = ['He', 'pulls', 'away.', 'She', 'waits.'].map((text, i) => ({ text, start: i, end: i + 0.5 }));
const plan = (...visuals) => '```json\n' + JSON.stringify({ scenes: [{ say: 'He pulls away.', visual: visuals[0] }, { say: 'She waits.', visual: visuals[1] }] }) + '\n```';
const SCENES = block('PAD = 4\ndef helper(x):\n    return x\ndef scene_02(cv, t, d):\n    helper(2)\ndef scene_01(cv, t, d):\n    helper(1)');

function setup(t, replies, results = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drawer-')), asked = [], played = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const play = async (command, ...args) => {
    played.push(command);
    if (command === 'sheets') for (const n of [10, 2, 1]) fs.writeFileSync(path.join(dir, `${args[0]}-${n}.jpg`), '');
    return results[command]?.shift() || { code: 0, text: command === 'flicker' ? '{"flicker":[]}' : '' };
  };
  const ask = async (prompt, images, thread) => { asked.push({ prompt, images: images.map((name) => path.basename(name)), thread }); const text = replies.shift(); if (text instanceof Error) throw text; return { text, thread: 'one' }; };
  return { dir, asked, played, replies, draw: () => drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask, play, beat: async () => {}, jobs: 2 }) };
}

test('a film is planned, drawn, looked at and corrected in one conversation', async (t) => {
  const { draw, asked } = setup(t, [
    plan('the man rides a rocket', 'a snail on a clock'), plan('a rubber boat drifts off', 'a snail on a clock'), SCENES,
    block('def scene_01(cv, t, d):\n    helper(11)'), block('def scene_02(cv, t, d):\n    broken('), block('def scene_02(cv, t, d):\n    helper(22)'), block('PAD = 5'), block('PAD = 6'),
  ], { check: [{ code: 0 }, { code: 0 }, { code: 1, text: 'SyntaxError' }], flicker: [{ code: 0, text: '{"flicker":[1.5]}' }] });
  const { shots, code } = await draw();
  assert.match(asked[1].prompt, /开头画面和《Old》太像/);
  assert.match(asked[5].prompt, /SyntaxError/);
  assert.match(asked[7].prompt, /flicker.*1\.5/s);
  assert.deepEqual(asked[3].images, ['look1-1.jpg', 'look1-2.jpg', 'look1-10.jpg']);
  assert.deepEqual(asked.slice(1).map((row) => row.thread), Array(7).fill('one'));
  assert.deepEqual(shots.map((shot) => shot.visual), ['a rubber boat drifts off', 'a snail on a clock']);
  assert.equal(code, 'def helper(x):\n    return x\n\n\nPAD = 6\n\n\ndef scene_01(cv, t, d):\n    helper(11)\n\n\ndef scene_02(cv, t, d):\n    helper(22)\n');
});

test('an interrupted drawing goes on where it stopped', async (t) => {
  const { draw, asked, replies } = setup(t, [plan('a rubber boat drifts off', 'a snail on a clock'), SCENES, new Error('usage limit reached')]);
  await assert.rejects(draw(), /usage limit/);
  replies.push(block('PAD = 1'), block('PAD = 2'), block('PAD = 3'));
  assert.match((await draw()).code, /PAD = 3/);
  assert.equal(asked.length, 6);
});

test('a film that keeps flickering is not handed in', async (t) => {
  const flicker = Array.from({ length: 3 }, () => ({ code: 0, text: '{"flicker":[2]}' }));
  const { draw } = setup(t, [plan('a rubber boat drifts off', 'a snail on a clock'), SCENES, ...Array(5).fill(block('PAD = 1'))], { flicker });
  await assert.rejects(draw(), /闪烁/);
});

test('the drawer hands in films, waits for GPT and stops when a film is cancelled', async () => {
  const sent = [], work = { id: 'bt-1', title: 'T' };
  let now = 0, wanted = true, draw = async (_, beat) => { await beat('画'); return { shots: [], code: 'x' }; };
  const post = async (address, body) => { sent.push([address.split('/').pop(), body]); return address.endsWith('claim') ? { work: body.ready ? work : null } : { ok: wanted }; };
  const drawer = createStudioDrawer({ post, draw: (...args) => draw(...args), check: async () => '', log() {}, clock: () => now });
  const last = () => sent.at(-1);
  assert.equal(await drawer.step(), true);
  assert.deepEqual(last(), ['finish', { id: 'bt-1', board: { shots: [], code: 'x' } }]);
  wanted = false;
  await drawer.step();
  assert.equal(last()[0], 'beat', 'nothing is handed in for a removed text');
  wanted = true;
  draw = async () => { throw new Error('You have hit your usage limit'); };
  await drawer.step();
  assert.match(last()[1].later, /额度/);
  assert.equal(await drawer.step(), false, 'no film is taken during the pause');
  now = 31 * 60 * 1000;
  draw = async () => { throw new Error('画面程序不能运行'); };
  await drawer.step();
  assert.match(last()[1].error, /不能运行/);
});

test('scenes see no keys, and similar ideas are recognised', () => {
  assert.deepEqual(Object.keys(plainEnv({ PATH: '/bin', WORKER_TOKEN: 'x', OPENAI_API_KEY: 'y' })).sort(), ['OPENBLAS_NUM_THREADS', 'PATH', 'PYTHONDONTWRITEBYTECODE', 'PYTHONUTF8']);
  assert.ok(sameIdea('A giant hammer crushes the man', 'the man is crushed... a giant hammer crushes a man'));
  assert.ok(!sameIdea('a giant hammer crushes the man', 'a man paints a tiny house'));
  assert.deepEqual(Object.keys(pieces(block('import os\nA, B = 1, 2\ndef f(x):\n    return x'))), ['A, B', 'f']);
  assert.equal(joined({ scene_01: 'def scene_01():\n    pass\n' }), 'def scene_01():\n    pass\n');
});
