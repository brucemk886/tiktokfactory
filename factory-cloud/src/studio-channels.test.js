import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from './psychology-studio.js';
import { handleJobs } from './jobs.js';
import { STUDIO_STYLES } from '../../studio-engine/styles/registry.js';

const ORIGIN = 'https://factory.test', ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const SOURCE = 'He pulls away when you get close. She waits by the phone every single night.';
const CODE = 'def scene_01(cv, t, d):\n    wash(cv, "#FFFFFF", "#FFFFFF")\n    floor(cv, 1400, BLUE)\n';
const [CHUBBY, DUO, SKETCH] = STUDIO_STYLES.map((style) => style.id);
const TEXTS = {
  a: 'Closeness scares some people more than losing you. Watch how quickly the messages stop after one perfect evening together.',
  b: 'Mia counted eleven unanswered calls before breakfast. Tom was fine, he only panicked because dinner had felt like home.',
  c: 'Picture a rubber band between two people. Stretch it with one honest talk and it snaps back toward distance.',
};

async function setup(t, ready = true) {
  const { env, sqlite } = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(ADMIN.sidebarModules), ADMIN.id);
  for (const style of STUDIO_STYLES) { const was = style.ready; style.ready = ready; t.after(() => { style.ready = was; }); }
  const answer = async (run) => { try { const response = await run(); return { status: response.status, ...(await response.json()) }; } catch (error) { if (!error.statusCode) throw error; return { status: error.statusCode, error: error.message }; } };
  const call = (path, body, method = body === undefined ? 'GET' : 'POST') => {
    const url = new URL(`${ORIGIN}/api/psychology-studio/library${path}`);
    return answer(() => handlePsychologyStudio(new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, url, { user: ADMIN }));
  };
  const worker = (path, body) => {
    const url = new URL(`${ORIGIN}/api/worker/${path}`);
    return answer(() => handleJobs(new Request(url, { method: 'POST', headers: { authorization: 'Bearer test-worker', 'x-factory-worker': 'pc' }, body: JSON.stringify(body) }), env, url, null, {}));
  };
  const text = async () => (await call('/scripts', { title: 'Pulling away', narration: SOURCE })).id;
  /** Writes the next version that waits and returns the request. */
  const write = async (narration) => {
    const { remix } = await call('/remixes/claim', { writer: 'gpt' });
    const done = await call(`/remixes/${remix.id}/finish`, { items: [{ title: 'Version', narration, caption: 'x' }] });
    return { ...remix, ...done };
  };
  const take = async (more = {}) => (await worker('studio-drawer/claim', { ready: true, note: '', ...more })).work;
  const film = (narration, visuals) => ({ shots: narration.match(/[^.]+\./g).map((say, i) => ({ say: say.trim(), visual: visuals[i] })), code: CODE });
  return { env, sqlite, call, worker, text, write, take, film };
}

test('one text becomes one film per style, each with its own words, voice and pictures', async (t) => {
  const { call, worker, text, write, take, film } = await setup(t), id = await text();
  const picks = [CHUBBY, DUO].map((style) => ({ style, sound: 'remix' }));
  assert.deepEqual(await call('/channels/order', { scriptIds: [id], picks }), { status: 201, ok: true, versions: 2, originals: 0, long: 0, skipped: 0 });
  assert.equal((await call('/channels/order', { scriptIds: [id], picks })).skipped, 2, 'the same order is not taken twice');

  const first = await write(TEXTS.a);
  assert.ok(first.prompt.includes(STUDIO_STYLES[0].telling));
  assert.ok(!first.prompt.includes('OTHER VERSIONS'));
  const { remix } = await call('/remixes/claim', { writer: 'gpt' });
  assert.ok(remix.prompt.includes(STUDIO_STYLES[1].telling) && remix.prompt.includes(TEXTS.a), 'the second writer sees the first version');
  const finish = (narration) => call(`/remixes/${remix.id}/finish`, { items: [{ title: 'Version', narration }] });
  assert.match((await finish(`${TEXTS.a} Nothing else changed at all here.`)).error, /另一个版本太像/);
  assert.match((await finish('Closeness scares some people more than losing anybody else. Notice their silence following every honest and tender conversation you share.')).error, /开头/);
  const [second] = (await finish(TEXTS.b)).scriptIds;

  const scripts = await Promise.all([first.scriptIds[0], second].map(async (one) => (await call('/scripts/' + one)).script));
  assert.deepEqual(scripts.map((s) => [s.audio.mode, s.audio.voice, s.remixOf.id]), [['tts', 'am_puck', id], ['tts', 'af_heart', id]]);

  assert.equal((await call('/board-tasks/claim', {})).task, null, 'only the PC draws');
  assert.equal((await worker('studio-writer/claim', { writers: [{ name: 'Claude', ready: true }] })).work, null, 'an older PC program does not take it either');
  const work = await take();
  assert.deepEqual([work.style, work.narration, work.audio], [CHUBBY, TEXTS.a, { mode: 'tts', voice: 'am_puck', speed: 1 }]);
  const pictures = ['a giant hedgehog hugs a balloon man', 'phone messages fall into a black hole'];
  assert.match((await call(`/board-tasks/${work.id}/finish`, { board: film(TEXTS.a, pictures) })).error, /只能由出片电脑/, 'programs from elsewhere are not run');
  assert.match((await call(`/scripts/${first.scriptIds[0]}/boards/${CHUBBY}`, { board: film(TEXTS.a, pictures) }, 'PUT')).error, /制作中/);
  assert.match((await worker('studio-drawer/finish', { id: work.id, board: { ...film(TEXTS.a, pictures), code: '' } })).error, /code/);
  assert.equal((await worker('studio-drawer/beat', { id: work.id, message: '画第 1–4 个镜头' })).ok, true);
  assert.equal((await call('/films')).films.find((f) => f.id === work.id).message, '画第 1–4 个镜头');
  assert.equal((await worker('studio-drawer/finish', { id: work.id, board: film(TEXTS.a, pictures) })).created.length, 1);

  const next = await take();
  assert.equal(next.style, DUO);
  assert.deepEqual(next.before.siblings.map((row) => row.visuals), [pictures]);
  assert.match((await worker('studio-drawer/finish', { id: next.id, board: film(TEXTS.b, ['balloon man hugs a giant hedgehog', 'tom hides under a dinner table']) })).error, /开头画面/);
  assert.equal((await worker('studio-drawer/finish', { id: next.id, writer: 'GPT（Codex）', board: film(TEXTS.b, ['mia stacks phones into a shaky tower', 'tom hides under a dinner table']) })).created.length, 1);
  assert.ok((await call('/films')).films.some((row) => row.steps.some((step) => step.by === 'GPT（Codex）')), 'the film record names the AI that drew');

  const { job } = await worker('claim', { workerId: 'pc', psychologyStudioRender: true, studioEngine: true });
  assert.deepEqual([job.payload.spec.script.template, job.payload.spec.script.code], [CHUBBY, CODE]);
  const { channels } = await call('/channels?scripts=' + id);
  assert.deepEqual(channels.map((c) => c.made), STUDIO_STYLES.map((_, i) => (i < 2 ? [id] : [])));
  assert.deepEqual([channels[0].used[0].visuals, channels[0].used[0].opening], [pictures, 'Closeness scares some people more than losing you.']);
});

test('an account does not repeat its latest openings and pictures', async (t) => {
  const { call, worker, text, write, take, film } = await setup(t), picks = [{ style: SKETCH, sound: 'remix' }];
  await call('/channels/order', { scriptIds: [await text()], picks });
  await write(TEXTS.a);
  await worker('studio-drawer/finish', { id: (await take()).id, board: film(TEXTS.a, ['two magnets push each other away', 'a phone sinks in water']) });
  const { id: other } = await call('/scripts', { title: 'Other', narration: 'Something about trust that nobody ever tells you, until it is far too late to matter.' });
  await call('/channels/order', { scriptIds: [other], picks });
  const { remix } = await call('/remixes/claim', {});
  assert.ok(remix.prompt.includes('OPENINGS') && remix.prompt.includes('Closeness scares some people'));
  assert.match((await call(`/remixes/${remix.id}/finish`, { items: [{ title: 'x', narration: 'Closeness scares some people more than losing trust. Every promise you break teaches them to expect the following one broken too.' }] })).error, /最近用过/);
  await call(`/remixes/${remix.id}/finish`, { items: [{ title: 'x', narration: TEXTS.c }] });
  const work = await take();
  assert.equal(work.before.recent.length, 1);
  assert.match((await worker('studio-drawer/finish', { id: work.id, board: film(TEXTS.c, ['two magnets push away each other', 'a hand pulls a bow']) })).error, /开头画面/);
  assert.equal((await worker('studio-drawer/finish', { id: work.id, board: film(TEXTS.c, ['a rubber band connects two houses', 'a hand pulls a bow']) })).status, 201);
});

test('films speak with the original sound, and the owner decides about long recordings and shared ones', async (t) => {
  const { call, worker, sqlite, text, take, film } = await setup(t), id = await text(), words = SOURCE.split(' ').map((word, i) => ({ text: word, start: i, end: i + 0.5 }));
  const order = (picks, more = {}) => call('/channels/order', { scriptIds: [id], picks: picks.map((style) => ({ style })), ...more });
  assert.match((await call('/channels/order', { scriptIds: [id], picks: [{ style: CHUBBY }, { style: DUO, sound: 'remix' }] })).error, /原声/);
  assert.equal((await call('/remixes?status=waiting')).remixes.length, 0, 'a refused order leaves nothing behind');
  sqlite.prepare("INSERT INTO psychology_studio_media(id,owner_id,file_name,content_type,size,digest,r2_key,created_at) VALUES('m1','admin','a.mp4','video/mp4',1,'','k',1)").run();
  const record = (script, pace) => sqlite.prepare("UPDATE psychology_studio_scripts SET media_id='m1',audio_mode='original',words_json=? WHERE id=?").run(JSON.stringify(words.map((word, i) => ({ ...word, start: i * pace, end: i * pace + 0.5 }))), script);
  record(id, 1);
  assert.deepEqual(await order([CHUBBY]), { status: 201, ok: true, versions: 0, originals: 1, long: 0, skipped: 0 });
  assert.deepEqual((await call('/channels?scripts=' + id)).channels.map((c) => c.heard), STUDIO_STYLES.map((_, i) => (i ? [] : [id])));
  assert.equal((await order([DUO, SKETCH])).originals, 2, 'several accounts may use it');
  assert.equal((await order([DUO])).skipped, 1);
  const work = await take();
  assert.deepEqual([work.style, work.audio, work.words.length], [CHUBBY, { mode: 'original' }, words.length]);
  const board = film(SOURCE, ['a cactus man backs away', 'she sits under a giant phone']);
  assert.equal((await worker('studio-drawer/finish', { id: work.id, board })).created.length, 1);

  // Once more: drawn anew, not the same film again.
  sqlite.prepare("UPDATE psychology_studio_renders SET status='done'").run();
  assert.equal((await order([CHUBBY], { again: true })).originals, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM psychology_studio_board_tasks WHERE template=? AND status='waiting'").get(CHUBBY).n, 1);
  // A film that failed uses its finished drawing.
  sqlite.exec("UPDATE psychology_studio_renders SET status='failed'; DELETE FROM psychology_studio_board_tasks");
  assert.equal((await order([CHUBBY])).originals, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM psychology_studio_board_tasks").get().n, 0);

  const { id: long } = await call('/scripts', { title: 'Long', narration: SOURCE });
  record(long, 9);
  assert.deepEqual(await call('/channels/order', { scriptIds: [long], picks: [{ style: CHUBBY }] }), { status: 201, ok: true, versions: 0, originals: 0, long: 1, skipped: 0 });
  assert.equal((await call('/channels/order', { scriptIds: [long], picks: [{ style: CHUBBY }], long: true })).originals, 1);

  // A full order: twenty texts in every style.
  const many = [];
  for (let i = 0; i < 20; i += 1) { many.push((await call('/scripts', { title: 'T' + i, narration: SOURCE })).id); record(many[i], 1); }
  assert.equal((await call('/channels/order', { scriptIds: many, picks: STUDIO_STYLES.map(({ id: style }) => ({ style })) })).originals, 20 * STUDIO_STYLES.length);
});

test('a film never lasts longer than two minutes', async (t) => {
  const { call, worker, sqlite, write, take } = await setup(t), many = (n, start = 'Nobody') => `${start} ${Array.from({ length: n - 1 }, (_, i) => `${start}${i}`).join(' ')}.`;
  const { id } = await call('/scripts', { title: 'Long', narration: many(500, 'source') });
  await call('/channels/order', { scriptIds: [id], picks: [{ style: CHUBBY, sound: 'remix' }] });
  const { remix } = await call('/remixes/claim', {});
  assert.match(remix.prompt, /with about 285 to 330 words[\s\S]*Condense it/);
  const finish = (narration) => call(`/remixes/${remix.id}/finish`, { items: [{ title: 'x', narration }] });
  assert.match((await finish(many(400))).error, /400 个词.*285 到 330/);
  const { scriptIds: [first] } = await finish(many(340)), work = await take();
  // The voice is slower than expected: the same request writes a shorter text, with the same opening if it likes.
  assert.equal((await worker('studio-drawer/finish', { id: work.id, seconds: 136 })).rewrite, true);
  assert.equal((await call('/scripts/' + first)).status, 404);
  assert.match((await call('/films')).films[0].message, /配音 136 秒/);
  for (const [count, seconds] of [[299, 130], [270, 125]]) {
    const next = await write(many(count));
    assert.match(next.prompt, /took \d+ seconds/);
    assert.equal((await worker('studio-drawer/finish', { id: (await take()).id, seconds })).rewrite, true);
  }
  const { remix: last } = await call('/remixes/claim', {});
  assert.match((await call(`/remixes/${last.id}/finish`, { items: [{ title: 'x', narration: many(300) }] })).error, /300 个词/, 'counted with the measured speed');
  await call(`/remixes/${last.id}/finish`, { items: [{ title: 'x', narration: many(255) }] });
  await worker('studio-drawer/finish', { id: (await take()).id, seconds: 121 });
  const { films } = await call('/films');
  assert.deepEqual([films.length, films[0].status], [1, 'failed']);
  assert.match(films[0].message, /超过 2 分钟/);

  // Short texts stay short, and what the owner has edited is kept.
  const { id: short } = await call('/scripts', { title: 'Short', narration: SOURCE });
  await call('/channels/order', { scriptIds: [short], picks: [{ style: CHUBBY, sound: 'remix' }] });
  const version = await write(TEXTS.a);
  assert.ok(!version.prompt.includes('Condense') && version.prompt.includes('13 to 17 words'));
  sqlite.prepare('UPDATE psychology_studio_scripts SET revision=2 WHERE id=?').run(version.scriptIds[0]);
  await worker('studio-drawer/finish', { id: (await take()).id, seconds: 130 });
  assert.equal((await call('/scripts/' + version.scriptIds[0])).status, 200);
});

test('settings, unfinished styles, restarts and retries', async (t) => {
  const { call, worker, sqlite, text, write, take } = await setup(t), id = await text(), picks = [{ style: CHUBBY, sound: 'remix' }];
  assert.match((await call('/channels/' + CHUBBY, { voice: 'af_heart' })).error, /双人剧情/);
  assert.equal((await call('/channels/' + CHUBBY, { account: '@mind', voice: 'am_echo', speed: 1.1 })).ok, true);
  const [channel] = (await call('/channels')).channels;
  assert.deepEqual([channel.account, channel.voice, channel.speed], ['@mind', 'am_echo', 1.1]);
  STUDIO_STYLES[2].ready = false;
  assert.match((await call('/channels/order', { scriptIds: [id], picks: [{ style: SKETCH, sound: 'remix' }] })).error, /制作中/);

  await call('/channels/order', { scriptIds: [id], picks });
  // An ordinary remix of the same text is another request and does not take over the version.
  assert.equal((await call('/remixes', { scriptIds: [id] })).created.length, 1);
  sqlite.prepare("UPDATE psychology_studio_remixes SET created_at=1 WHERE style<>''").run(); // Both may come in the same millisecond.
  const { remix } = await call('/remixes/claim', {});
  await call(`/remixes/${remix.id}/finish`, { error: '写不了' });
  assert.equal((await call(`/films/${remix.id}/retry`, {})).created.length, 1);
  await call(`/remixes/${(await call('/remixes/claim', {})).remix.id}/finish`, { error: 'the ordinary one' });
  const { scriptIds: [version] } = await write(TEXTS.a);
  assert.deepEqual((await call('/scripts/' + version)).script.audio, { mode: 'tts', voice: 'am_echo', speed: 1.1 });

  assert.equal((await take({ ready: false, note: 'GPT 没有登录' })) , null);
  assert.deepEqual((await call('/channels')).drawer, { online: true, ready: false, note: 'GPT 没有登录' });
  const work = await take();
  assert.equal(await take(), null);
  assert.equal((await take({ fresh: true })).id, work.id, 'a restarted program gets its film back');
  await worker('studio-drawer/finish', { id: work.id, later: 'GPT 额度用完或太忙' });
  assert.equal((await take()).id, work.id);
  sqlite.prepare('UPDATE psychology_studio_board_tasks SET claimed_at=1').run();
  assert.equal(await take(), null, 'a drawing that still reports keeps its claim');
  await call(`/scripts/${version}/remove`, { revision: 1 });
  assert.equal((await worker('studio-drawer/beat', { id: work.id })).ok, false, 'a removed text stops the drawing');
});

test('every style has a sample that is published with the site', () => {
  const files = execFileSync('git', ['ls-files', 'public/studio-styles'], { cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8' }).split('\n');
  assert.equal(new Set(STUDIO_STYLES.map((style) => style.voice)).size, STUDIO_STYLES.length, 'every style has a voice of its own');
  for (const { id } of STUDIO_STYLES) for (const type of ['mp4', 'webp']) assert.ok(files.includes(`public/studio-styles/${id}.${type}`), `${id}.${type} is not in Git`);
});
