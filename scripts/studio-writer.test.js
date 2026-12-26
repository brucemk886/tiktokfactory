import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioWriter, pauseReason, readReply } from './studio-writer.js';
import { heardInPauses, secondListening } from './studio-second-listening.js';

/** A cloud with some tasks. `judge` answers a storyboard with a problem, or ''. */
function cloud(tasks, judge = () => '') {
  const claims = [], done = [];
  return { claims, done, async post(path, body) {
    if (path.endsWith('/claim')) { claims.push(body); return { work: body.writers.some((row) => row.ready) ? tasks.shift() || null : null }; }
    const problem = body.board ? judge(body.board) : '';
    if (problem) throw Object.assign(new Error(problem), { statusCode: 400 });
    done.push(body);
    return { ok: true };
  } };
}
const tool = (name, replies, note = '') => ({ name, asked: [], check: async () => note, async write(prompt) { this.asked.push(prompt); tool.last = prompt; const next = replies.shift(); if (next instanceof Error) throw next; return { text: next }; } });
const task = (id, kind = 'board') => ({ kind, id, title: id, prompt: 'PROMPT ' + id });
const make = (post, writers, more = {}) => createStudioWriter({ post, dir: '.', writers, log: () => {}, ...more });

test('a rejected storyboard is corrected with the reason of the cloud', async () => {
  const { post, done, claims } = cloud([task('a')], (board) => (board.ok ? '' : '动作 fly 不存在'));
  const step = make(post, { claude: tool('Claude', ['```json\n{"bad":1}\n```', '{"ok":1}']) }).step;
  assert.equal(await step(), true);
  assert.deepEqual(done, [{ kind: 'board', id: 'a', writer: 'Claude', board: { ok: 1 } }]);
  assert.match(tool.last, /^PROMPT a[\s\S]*rejected: 动作 fly 不存在[\s\S]*"bad"/);
  assert.equal(await step(), false);
  assert.deepEqual(claims.map((row) => row.fresh), [true, false], 'only a restart gives back what was held');
});

test('a program without quota hands over, and nobody loses the task when all are out', async () => {
  let now = 1e12;
  const { post, done, claims } = cloud([task('a'), task('b', 'remix'), task('c')]);
  const { step } = make(post, { claude: tool('Claude', [new Error("You've hit your session limit"), '{"back":1}']), codex: tool('Codex', ['{"ok":1}', new Error('429 Too Many Requests')]) }, { clock: () => now });
  await step();
  assert.deepEqual(done.pop(), { kind: 'board', id: 'a', writer: 'Codex', board: { ok: 1 } });
  await step();
  assert.match(done.pop().later, /Claude：额度用完.*再试；Codex：额度用完/);
  assert.equal(await step(), false);
  assert.deepEqual(claims.at(-1).writers.map((row) => row.ready), [false, false], 'nothing is taken while no program works');
  now += 31 * 60 * 1000;
  await step();
  assert.deepEqual(done.pop().board, { back: 1 });
});

test('a task that no program can write fails with the reasons', async () => {
  const { post, done } = cloud([task('a')], () => '缺少镜头');
  await make(post, { claude: tool('Claude', [], '没有登录'), codex: tool('Codex', ['{}', 'no json', '{}']) }).step();
  assert.equal(done[0].error, '本机 AI 没有写成。Codex：缺少镜头');
});

test('a storyboard survives a broken connection, a withdrawn task does not matter', async () => {
  let drops = 1;
  const lost = cloud([task('a')]);
  const post = (path, body) => { if (path.endsWith('/finish') && drops) { drops -= 1; throw new Error('fetch failed'); } return lost.post(path, body); };
  await make(post, { claude: tool('Claude', ['{"ok":1}']) }).step();
  assert.equal(lost.done.length, 1);
  const gone = cloud([task('b')]), writer = tool('Claude', ['{"ok":1}']);
  await make((path, body) => { if (path.endsWith('/finish')) throw Object.assign(new Error('已交过'), { statusCode: 409 }); return gone.post(path, body); }, { claude: writer }).step();
  assert.equal(writer.asked.length, 1);
});

test('a text to proofread is heard once more, and is proofread without that when it fails', async () => {
  const listen = { mediaUrl: 'https://factory.test/x', mediaName: 'a.mp4', intro: 'SECOND' }, heard = [{ text: 'you', start: 0, end: 1 }, { text: 'two', start: 1, end: 2 }];
  const run = async (hear) => {
    const { post, done } = cloud([{ ...task('a', 'proof'), listen }]), writer = tool('Claude', ['no json', '{"items":[]}']);
    await make(post, { claude: writer }, { hear }).step();
    return [writer.asked, done];
  };
  let times = 0;
  const [asked, done] = await run(async (spec) => { times += 1; assert.equal(spec.mediaName, 'a.mp4'); return heard; });
  assert.deepEqual([times, asked[0], asked[1].startsWith('PROMPT a\nSECOND\nyou two\n')], [1, 'PROMPT a\nSECOND\nyou two', true]);
  assert.deepEqual(done, [{ kind: 'proof', id: 'a', writer: 'Claude', items: [], heard }]);
  const [alone, sent] = await run(async () => { throw new Error('no model'); });
  assert.deepEqual([alone[0], sent[0].heard], ['PROMPT a', undefined]);
});

test('words heard in a pause of the first text are pointed out', () => {
  const timed = (rows) => rows.map(([text, start, end]) => ({ text, start, end }));
  const words = timed([["she's", 1, 1.4], ['fine.', 1.4, 2], ['And', 5, 5.2]]), heard = timed([["she's", 1.05, 1.5], ['fine', 1.5, 2.1], ['say', 3, 3.2], ['it', 3.2, 3.3], ['and', 4.9, 5.3], ['go', 7, 7.2]]);
  assert.deepEqual(heardInPauses(words, heard), [{ after: 1, text: 'say it' }, { after: 2, text: 'go' }]);
  assert.match(secondListening({ intro: 'SECOND', words }, heard), /^SECOND\nshe's fine say it and go\n.*\nafter 1:fine\. it heard: say it\nafter 2:And it heard: go$/);
});

test('errors of the programs are told apart from bad replies', () => {
  assert.equal(pauseReason("You've hit your usage limit. Try again at 3pm"), 'limit');
  assert.equal(pauseReason('Not logged in · Please run /login'), 'login');
  assert.equal(pauseReason('stream disconnected before completion: error sending request'), 'network');
  assert.equal(pauseReason('超过 10 分钟没有写完'), '');
  assert.equal(readReply('no'), null);
});

test('a lost connection does not lose the result of a job', async (t) => {
  const { complete } = await import('./factory-cloud-worker.js'), sent = [], context = { settings: { url: 'https://factory.test', token: 'x' }, workerId: 'pc' };
  const answers = [() => { throw new TypeError('fetch failed'); }, () => new Response('{}', { status: 502 }), () => Response.json({ ok: true })];
  t.mock.method(globalThis, 'fetch', async (url, { body }) => { sent.push(JSON.parse(body)); return answers.shift()(); });
  await complete(context, 'job', { percent: 100 }, async () => {});
  assert.deepEqual(sent.map((body) => body.retry), [undefined, true, true]);
  answers.push(() => Response.json({ error: 'no' }, { status: 409 }));
  await assert.rejects(complete(context, 'job', {}, async () => {}), /no/);
});
