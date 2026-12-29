import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStudioDrawer, drawFilm, joined, merged, pieces } from './studio-drawer.js';
import { createArtists } from './studio-artists.js';
import { plainEnv } from './studio-drawn-film.js';
import { sameIdea } from './studio-style.js';

const block = (code) => '```python\n' + code + '\n```';
const WORK = { id: 'bt-1', title: 'T', narration: 'He pulls away. She waits.', before: { recent: [{ title: 'Old', visuals: ['a man rides a rocket'] }], siblings: [] } };
const WORDS = ['He', 'pulls', 'away.', 'She', 'waits.'].map((text, i) => ({ text, start: i, end: i + 0.5 }));
const plan = (...visuals) => '```json\n' + JSON.stringify({ scenes: [{ say: 'He pulls away.', visual: visuals[0] }, { say: 'She waits.', visual: visuals[1] }] }) + '\n```';
const SCENES = block('PAD = 4\ndef helper(x):\n    return x\ndef scene_02(cv, t, d):\n    helper(2)\ndef scene_01(cv, t, d):\n    helper(PAD)');

function setup(t, replies, results = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drawer-')), asked = [], played = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const play = async (command, ...args) => {
    played.push(command);
    if (command === 'sheets') for (const n of [10, 2, 1]) fs.writeFileSync(path.join(dir, `${args[0]}-${n}.jpg`), '');
    return results[command]?.shift() || { code: 0, text: command === 'flicker' ? '{"flicker":[]}' : command === 'rules' ? '[]' : '' };
  };
  const ask = async ({ prompt, images, thread }) => { asked.push({ prompt, images, thread }); const text = replies.shift(); if (text instanceof Error) throw text; return { text, thread: 'one', who: 'codex' }; };
  return { dir, play, asked, played, replies, draw: () => drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask, play, beat: async () => {}, jobs: 2 }) };
}

test('a film is planned, drawn, looked at and corrected in one conversation', async (t) => {
  const { draw, asked } = setup(t, [
    plan('the man rides a rocket', 'a snail on a clock'), plan('a rubber boat drifts off', 'a snail on a clock'), SCENES,
    block('def scene_01(cv, t, d):\n    helper(PAD, 11)'), block('def scene_02(cv, t, d):\n    broken('), block('def scene_02(cv, t, d):\n    helper(22)'), block('PAD = 5'), block('PAD = 6'),
  ], { check: [{ code: 0 }, { code: 0 }, { code: 1, text: 'SyntaxError' }], flicker: [{ code: 0, text: '{"flicker":[1.5]}' }] });
  const { shots, code } = await draw();
  assert.match(asked[1].prompt, /开头画面和《Old》太像/);
  assert.match(asked[5].prompt, /SyntaxError/);
  assert.match(asked[7].prompt, /flicker.*1\.5/s);
  assert.deepEqual(asked[3].images, ['look1-1.jpg', 'look1-2.jpg', 'look1-10.jpg']);
  assert.deepEqual(asked.slice(1).map((row) => row.thread), Array(7).fill('one'));
  assert.deepEqual(shots.map((shot) => shot.visual), ['a rubber boat drifts off', 'a snail on a clock']);
  assert.equal(code, 'def helper(x):\n    return x\n\n\nPAD = 6\n\n\ndef scene_01(cv, t, d):\n    helper(PAD, 11)\n\n\ndef scene_02(cv, t, d):\n    helper(22)\n');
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

test('the drawer hands in films, waits for an AI and stops when a film is cancelled', async () => {
  const sent = [], work = { id: 'bt-1', title: 'T' };
  let wanted = true, draw = async (_, beat) => { await beat('画'); return { board: { shots: [], code: 'x' }, writer: 'Gemini' }; }, note = '';
  const post = async (address, body) => { sent.push([address.split('/').pop(), body]); return address.endsWith('claim') ? { work: body.ready ? work : null } : { ok: wanted }; };
  const drawer = createStudioDrawer({ post, draw: (...args) => draw(...args), check: async () => note, log() {} });
  const last = () => sent.at(-1);
  assert.equal(await drawer.step(), true);
  assert.deepEqual(last(), ['finish', { id: 'bt-1', board: { shots: [], code: 'x' }, writer: 'Gemini' }]);
  wanted = false;
  await drawer.step();
  assert.equal(last()[0], 'beat', 'nothing is handed in for a removed text');
  wanted = true;
  draw = async () => { throw Object.assign(new Error('x'), { later: 'GPT：额度用完' }); };
  await drawer.step();
  assert.match(last()[1].later, /额度/);
  note = 'GPT：额度用完';
  assert.equal(await drawer.step(), false, 'no film is taken during the pause');
  note = '';
  draw = async () => { throw new Error('画面程序不能运行'); };
  await drawer.step();
  assert.match(last()[1].error, /不能运行/);
});

test('previews of characters are drawn without an AI, and a bad one is reported', async () => {
  const sent = [], preview = { id: 'cast-1', revision: 2, style: 'stick-stage', cast: { id: 'cast-1', name: 'A', look: {} } };
  const post = async (address, body) => { sent.push([address.split('/').pop(), body]); return address.endsWith('claim') ? { work: null, preview } : { ok: true }; };
  let picture = async () => 'data:image/webp;base64,AA==';
  const drawer = createStudioDrawer({ post, draw: () => assert.fail('nothing is drawn'), check: async () => '额度用完', picture: (...args) => picture(...args), log() {} });
  await drawer.step();
  assert.deepEqual([sent[0][1].previews, sent[0][1].ready], [true, false]);
  assert.deepEqual(sent.at(-1), ['preview', { id: 'cast-1', revision: 2, image: 'data:image/webp;base64,AA==' }]);
  picture = async () => { throw new Error('缺文件'); };
  await drawer.step();
  assert.deepEqual(sent.at(-1), ['preview', { id: 'cast-1', revision: 2, error: '缺文件' }]);
});

test('scenes see no keys, and similar ideas are recognised', () => {
  assert.deepEqual(Object.keys(plainEnv({ PATH: '/bin', WORKER_TOKEN: 'x', OPENAI_API_KEY: 'y' })).sort(), ['OPENBLAS_NUM_THREADS', 'PATH', 'PYTHONDONTWRITEBYTECODE', 'PYTHONUTF8']);
  assert.ok(sameIdea('A giant hammer crushes the man', 'the man is crushed... a giant hammer crushes a man'));
  assert.ok(!sameIdea('a giant hammer crushes the man', 'a man paints a tiny house'));
  assert.deepEqual(Object.keys(pieces(block('import os\nA, B = 1, 2\ndef f(x):\n    return x')).found), ['A, B', 'f']);
  assert.equal(joined({ scene_01: 'def scene_01():\n    pass\n' }), 'def scene_01():\n    pass\n');
});

test('corrections leave nothing old behind', async (t) => {
  const parts = pieces(block('A, B = 1, 2\nTABLE = [\n    B,\n]\ndef old():\n    bad\ndef scene_01(cv, t, d):\n    old(TABLE)\nprint(1)'));
  assert.deepEqual(parts.loose, ['print(1)']);
  const now = merged(parts.found, pieces(block('B, A = 3, 4\ndef new():\n    pass\ndef scene_01(cv, t, d):\n    new(TABLE)')).found);
  assert.equal(joined(now), 'def new():\n    pass\n\n\nB, A = 3, 4\n\n\nTABLE = [\n    B,\n]\n\n\ndef scene_01(cv, t, d):\n    new(TABLE)\n');

  // A review that cannot be repaired is undone; the film is still made.
  const fail = (n) => Array.from({ length: n }, () => ({ code: 1, text: 'NameError' })), ideas = plan('a rubber boat drifts off', 'a snail on a clock');
  const review = setup(t, [ideas, SCENES, ...Array(5).fill(block('PAD = 99')), block('PAD = 5'), block('PAD = 6')], { check: [{ code: 0 }, ...fail(5)] });
  assert.match((await review.draw()).code, /PAD = 6/);
  assert.equal(review.asked.length, 9);

  // Drawing that never works goes to another AI, and fails when there is none.
  const crew = (ids) => { const made = createArtists({ ids, log() {}, artists: Object.fromEntries(ids.map((id) => { const replies = id === 'bad' ? [ideas, ...Array(5).fill(block('X = 1'))] : [SCENES, block('PAD = 1'), block('PAD = 2'), block('PAD = 3')]; return [id, { name: id, check: async () => '', ask: async () => ({ text: replies.shift(), thread: id }) }]; })) }); return made.check().then(() => made.ask); };
  const film = async (ids) => { const { dir, play } = setup(t, []); return drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask: await crew(ids), play, beat: async () => {}, jobs: 2 }); };
  assert.equal((await film(['bad', 'good'])).who, 'good');
  await assert.rejects(film(['bad']), /改了 4 次还不能运行：Missing: scene_01, scene_02/);
});

test('another AI goes on with a film when one is used up, and knows what was planned and drawn', async (t) => {
  let now = 0;
  const seen = [], limit = { on: false };
  const replies = [plan('a rubber boat drifts off', 'a snail on a clock'), SCENES, block('PAD = 1'), block('PAD = 2'), block('PAD = 3')];
  const artist = (name) => ({ name, check: async () => '', async ask(prompt, images, thread) {
    if (name === 'A' && limit.on) throw new Error('You have hit your usage limit');
    seen.push([name, thread, images.join(), prompt]);
    if (seen.length === 2) limit.on = true;
    return { text: replies.shift(), thread: `${name}1` };
  } });
  const crew = createArtists({ ids: ['a', 'b', 'nobody'], artists: { a: artist('A'), b: artist('B') }, log() {}, clock: () => now });
  const { dir, play } = setup(t, []);
  assert.equal(await crew.check(), '');
  const film = await drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask: crew.ask, play, beat: async () => {}, jobs: 2 });
  assert.deepEqual(seen.map((row) => row.slice(0, 2)), [['A', ''], ['A', 'A1'], ['B', ''], ['B', 'B1'], ['B', 'B1']]);
  assert.match(seen[2][3], /GUIDE[\s\S]*rubber boat[\s\S]*def helper[\s\S]*art director/);
  assert.match(seen[2][2], /^poses\.jpg,look1-1\.jpg/);
  assert.doesNotMatch(seen[3][3], /GUIDE/);
  assert.equal(film.who, 'b');
  assert.equal(crew.name('b'), 'B');
  await assert.rejects(createArtists({ ids: ['a'], artists: { a: { name: 'A', check: async () => '没有登录' } } }).ask({ prompt: 'x' }), (error) => /A：/.test(error.later));
  now = 31 * 60 * 1000; limit.on = false; replies.push('hi');
  await crew.check();
  assert.equal((await crew.ask({ prompt: 'x' })).who, 'a', 'it is used again after the pause');
});

test('an AI with a quota is looked at again while it can work', async () => {
  let now = 0, note = '';
  const crew = createArtists({ ids: ['a'], clock: () => now, log() {}, artists: { a: { name: 'A', every: 100, check: async () => note } } });
  assert.equal(await crew.check(), '');
  note = '额度不够';
  now = 99; assert.equal(await crew.check(), '');
  now = 100; assert.match(await crew.check(), /额度不够/);
});

test('what breaks a rule for pictures is repaired, at most twice', async (t) => {
  const { dir, play, asked } = setup(t, [], { rules: [{ code: 0, text: '["scene_02: too small"]' }] });
  // The program measures the same fault in every round.
  const measured = async (command, ...args) => { const done = await play(command, ...args); if (command === 'sheets') fs.writeFileSync(path.join(dir, `${args[0]}-notes.json`), '["scene_02: too small"]'); return done; };
  const ask = async ({ prompt, images }) => { asked.push({ prompt, images }); return { text: replies.shift(), thread: 'one', who: 'codex' }; };
  const replies = [plan('a rubber boat drifts off', 'a snail on a clock'), SCENES, ...[1, 2, 3, 4, 5].map((n) => block(`PAD = ${n}`))], logs = [];
  const film = await drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask, play: measured, beat: async () => {}, jobs: 2, log: (line) => logs.push(line) });
  assert.match(film.code, /PAD = 5/);
  assert.match(asked[5].prompt, /must be repaired[\s\S]*scene_02: too small[\s\S]*Repair every line/);
  assert.ok(!asked[5].prompt.includes('art director'));
  assert.deepEqual(asked[6].images, ['rules2-1.jpg', 'rules2-2.jpg', 'rules2-10.jpg']);
  assert.ok(logs.some((line) => /还有 1 处不合画面规则/.test(line)), 'what is left does not stop the film');
});

test('a review that an AI in a folder cannot finish is undone', async (t) => {
  const { dir, play } = setup(t, [], { check: [{ code: 0 }, ...Array.from({ length: 5 }, () => ({ code: 1, text: 'NameError' }))] });
  const { scenes } = JSON.parse(plan('a rubber boat drifts off', 'a snail on a clock').slice(8, -4));
  let n = 0;
  const ask = async () => ({ who: 'files', make: async ({ folder }) => {
    n += 1;
    const put = (name, text) => fs.writeFileSync(path.join(folder, name), text), broken = n > 1 && n < 7;
    put('report.md', 'x'); put('plan.json', JSON.stringify({ scenes: broken ? [{ say: WORK.narration, visual: 'another picture of it' }] : scenes })); put('scenes.py', broken ? 'def scene_01(cv, t, d):\n    bad\n' : joined(pieces(SCENES).found));
    return { thread: 'f' };
  } });
  const film = await drawFilm({ work: WORK, words: WORDS, end: 5.5, dir, guide: 'GUIDE', ask, play, beat: async () => {}, jobs: 2 });
  assert.equal(n, 8, 'drawn once, five attempts at the first review, two more reviews');
  assert.deepEqual([film.shots.length, film.who], [2, 'files']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8')).scenes.length, 2);
});

test('a lost connection is tried again in the same conversation', async () => {
  const waited = [], threads = [];
  const crew = (error, times) => createArtists({ ids: ['a'], log() {}, wait: async (s) => { waited.push(s); }, artists: { a: { name: 'A', check: async () => '', make: async ({ thread }) => { threads.push(thread); if (times-- > 0) throw error; return { thread: 'done' }; } } } });
  const start = async (made) => { await made.check(); return (await made.ask({ prompt: 'x' })).make({ thread: '' }); };
  assert.deepEqual(await start(crew(Object.assign(new Error('network connection lost'), { thread: 'begun' }), 2)), { thread: 'done' });
  assert.deepEqual([waited, threads], [[20, 60], ['', 'begun', 'begun']]);
  waited.length = 0;
  assert.deepEqual(await start(crew(new Error('quota exceeded, service unavailable'), 9)), { out: 'paused' });
  assert.deepEqual(await start(crew(Object.assign(new Error('read ../network'), { crossed: true }), 9)), { out: 'failed' });
  assert.deepEqual(waited, []);
  assert.deepEqual(await start(crew(new Error('ECONNRESET'), 9)), { out: 'paused' });
  assert.deepEqual(waited, [20, 60, 180, 300]);
});

test('model and effort can be set per AI', async () => {
  const seen = [], crew = createArtists({ ids: ['a'], options: { a: { model: 'm', effort: 'low' } }, log() {}, artists: { a: { name: 'A', check: async () => '', ask: async (prompt, images, thread, how) => { seen.push(how); return { text: 'x' }; } } } });
  await crew.check();
  await crew.ask({ prompt: 'x', folder: '/f' });
  assert.deepEqual(seen, [{ dir: '/f', proxy: '', model: 'm', effort: 'low' }]);
});

test('an AI that works on files gets errors and frames in its folder, and the next one takes over when it fails', async (t) => {
  const { dir, play } = setup(t, [], { check: [{ code: 1, text: 'NameError: x' }], flicker: [{ code: 0, text: '{"flicker":[1.5]}' }] }), tasks = [], threads = [];
  const scenes = JSON.parse(plan('a rubber boat drifts off', 'a snail on a clock').slice(8, -4)).scenes, code = joined(pieces(SCENES).found);
  let crash = false, now = 0;
  const first = [plan('a rubber boat drifts off', 'a snail on a clock'), SCENES];
  const files = { name: 'Files', check: async () => (now ? '' : { note: '额度用完', until: 500 }), async make({ folder, thread }) {
    if (crash) throw new Error('crashed');
    const put = (name, text) => fs.writeFileSync(path.join(folder, name), text), n = tasks.push(fs.readFileSync(path.join(folder, 'TASK.md'), 'utf8'));
    threads.push(thread);
    assert.deepEqual(fs.readdirSync(folder).filter((name) => /^\.agents|report/.test(name)), []);
    fs.mkdirSync(path.join(folder, '.agents')); put('.agents/settings.json', '{}');
    if (n === 1) return { thread: 'f', denied: ['write_file'] }; // An action that was not allowed: nothing is written.
    put('report.md', 'done'); put('plan.json', JSON.stringify({ scenes }));
    if (n > 2) put('scenes.py', code);
    if (n > 4 && n < 8) assert.ok(fs.existsSync(path.join(folder, `look${n - 4}-1.jpg`)));
    return { thread: 'f' };
  } }, other = { name: 'Other', check: async () => '', ask: async () => ({ text: first.shift() || block('PAD = 9'), thread: 'o' }) };
  const crew = createArtists({ ids: ['files', 'other'], artists: { files, other }, log() {}, clock: () => now });
  const draw = (at, how) => drawFilm({ work: WORK, words: WORDS, end: 5.5, dir: at, guide: 'GUIDE', ask: crew.ask, play: how, beat: async () => {}, jobs: 2 });
  await crew.check();
  now = 499; await crew.check();
  assert.equal((await crew.ask({ prompt: 'x' })).who, 'other', 'not asked again before its quota is back');
  first.unshift(plan('a rubber boat drifts off', 'a snail on a clock'));
  now = 501; await crew.check();
  const film = await draw(dir, play);
  assert.match(tasks[0], /Draw the whole film/);
  assert.match(tasks[1], /not allowed \(write_file\)[\s\S]*report\.md is missing/);
  assert.ok(tasks[1].includes(path.join(dir, 'task', 'plan.json')));
  assert.match(tasks[2], /lacks scene_01, scene_02/);
  assert.match(tasks[3], /NameError/);
  for (const n of [4, 5, 6]) assert.match(tasks[n], new RegExp(`look${n - 3}-1\\.jpg, look${n - 3}-2\\.jpg, look${n - 3}-10\\.jpg[\\s\\S]*art director`));
  assert.match(tasks[7], /flicker.*1\.5/s);
  assert.equal(tasks.length, 8);
  assert.deepEqual(threads, ['', ...Array(7).fill('f')]);
  assert.equal(film.who, 'files');
  const second = setup(t, []);
  crash = true;
  assert.equal((await draw(second.dir, second.play)).who, 'other');
});
