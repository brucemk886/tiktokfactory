import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handleJobs } from './jobs.js';
import { handlePsychologyStudio } from './psychology-studio.js';
import { prepareFilmPayload } from './studio-library.js';
import { executeFactoryInput } from './factory-api.js';
import { boardProblem } from '../../scripts/studio-script.js';
import { STUDIO_TEMPLATES } from '../../studio-engine/registry.js';

const ORIGIN = 'https://factory.test';
const ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const stickman = STUDIO_TEMPLATES[0];
const NARRATION = 'He pulls away. She waits for him.';
const BOARD = { cast: { boy: {}, girl: { skirt: '#FF5C4D' } }, shots: [
  { say: 'He pulls away.', set: { name: 'hall' }, cast: [{ who: 'boy', do: [['@pulls', '> sad reachR']] }] },
  { say: 'She waits for him.', set: { name: 'street' }, cast: [{ who: 'girl', do: [['@waits+0.2', '< worry stand']] }] },
] };
const WORDS = NARRATION.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));

async function setup(t) {
  const { env, db, sqlite } = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(ADMIN.sidebarModules), ADMIN.id);
  const files = new Map();
  env.ARCHIVE = {
    async put(key, stream) { files.set(key, Buffer.from(await new Response(stream).arrayBuffer())); },
    async get(key) { const body = files.get(key); return body ? { body, size: body.length } : null; },
  };
  const send = async (path, method, body, headers = {}, actor = ADMIN) => {
    const url = new URL(ORIGIN + path);
    const request = new Request(url, { method, headers, ...(body === undefined ? {} : { body: body instanceof Uint8Array ? body : JSON.stringify(body) }) });
    try { return await handlePsychologyStudio(request, env, url, actor && { user: actor }); }
    catch (error) { if (!error.statusCode) throw error; return Response.json({ error: error.message }, { status: error.statusCode }); }
  };
  const call = async (path, body, method = body === undefined ? 'GET' : 'POST') => {
    const response = await send('/api/psychology-studio/library' + path, method, body);
    return { status: response.status, ...(await response.json()) };
  };
  const upload = async (name = 'source.mp4') => {
    const id = crypto.randomUUID(), bytes = Buffer.from('pretend video');
    const response = await send('/api/psychology-studio/library/media/' + id, 'PUT', bytes, { 'X-File-Name': name, 'X-File-Size': String(bytes.length), 'X-Content-SHA256': crypto.createHash('sha256').update(bytes).digest('hex') });
    assert.equal(response.status, 201);
    return id;
  };
  const worker = async (path, body) => {
    const url = new URL(ORIGIN + path);
    const response = await handleJobs(new Request(url, { method: 'POST', headers: { authorization: 'Bearer test-worker', 'x-factory-worker': 'pc' }, body: JSON.stringify(body) }), env, url, null, {});
    return response.json();
  };
  const claim = (more = {}) => worker('/api/worker/claim', { workerId: 'pc', psychologyStudioRender: true, studioEngine: true, ...more });
  return { env, db, sqlite, send, call, upload, worker, claim };
}

test('the engine sample passes the same checks as a stored storyboard', () => {
  for (const template of STUDIO_TEMPLATES.filter((item) => item.sample)) assert.ok(template.guide.length > 5, `${template.id} tells a writer how to direct`);
  for (const template of STUDIO_TEMPLATES.filter((item) => item.sample)) {
    assert.equal(boardProblem(template.sample, template.sample.shots.map((shot) => shot.say).join(' '), template), '');
  }
  assert.equal(new Set(STUDIO_TEMPLATES.map((item) => item.id)).size, STUDIO_TEMPLATES.length);
  const flaw = (change) => { const board = structuredClone(BOARD); change(board.shots[0], board); return boardProblem(board, NARRATION, stickman); };
  assert.equal(flaw(() => {}), '');
  assert.match(flaw((shot) => { shot.say = 'He runs away.'; shot.cast = []; }), /对不上/);
  assert.match(flaw((shot, board) => { board.shots.pop(); }), /没有覆盖/);
  assert.match(flaw((shot) => { shot.cast[0].do[0][0] = '@waits'; }), /时间点 @waits/);
  assert.match(flaw((shot) => { shot.set.name = 'moon'; }), /场景 moon/);
  assert.match(flaw((shot) => { shot.cast[0].do[0][1] = 'fly'; }), /动作 fly/);
  assert.match(flaw((shot) => { shot.cast[0].who = 'dog'; }), /人物 dog/);
  assert.match(flaw((shot) => { shot.props = [{ type: 'laser' }]; }), /道具 laser/);
});

test('a doll storyboard is checked against the names its template offers', () => {
  const template = STUDIO_TEMPLATES.find((item) => item.id === 'doll-icons'), text = template.sample.shots.map((shot) => shot.say).join(' ');
  const flaw = (change) => { const board = structuredClone(template.sample); change(board.shots[0], board); return boardProblem(board, text, template); };
  assert.equal(flaw((shot) => { delete shot.phrases; }), '');
  assert.match(flaw((shot) => { shot.actors[0].move = 'fly'; }), /动作 fly/);
  assert.match(flaw((shot) => { shot.actors[0].place = 'roof'; }), /位置 roof/);
  assert.match(flaw((shot) => { shot.actors[0].arms = 'fly'; }), /手势 fly/);
  assert.match(flaw((shot) => { shot.actors[1].do[0].eyes = 'laser'; }), /表情 laser/);
  assert.match(flaw((shot) => { shot.items[0].icon = 'laser'; }), /图标 laser/);
  assert.match(flaw((shot) => { delete shot.items[0].at; }), /没写时间/);
  assert.match(flaw((shot) => { shot.items.push({ icon: 'sun', at: '@time' }, { icon: 'gem', at: '@time' }); }), /超过 5 张/);
  assert.match(flaw((shot) => { shot.phrases.pop(); }), /phrases/);
  assert.match(flaw((shot, board) => { board.cast = { a: { color: 'red' } }; }), /#RRGGBB/);
});

test('a silhouette storyboard is checked against the names its template offers', () => {
  const template = STUDIO_TEMPLATES.find((item) => item.id === 'red-silhouette'), narration = template.sample.shots.map((shot) => shot.say).join(' ');
  const flaw = (change) => { const board = structuredClone(template.sample); change(board.shots[0], board); return boardProblem(board, narration, template); };
  assert.equal(flaw(() => {}), '');
  assert.match(flaw((shot) => { shot.actors[0].move = 'fly'; }), /动作 fly/);
  assert.match(flaw((shot) => { shot.actors[0].do[0].fx = 'laser'; }), /效果 laser/);
  assert.match(flaw((shot) => { shot.symbols[0].icon = 'moon'; }), /暗影 moon/);
  assert.match(flaw((shot) => { shot.props[0].kind = 'boat'; }), /道具 boat/);
  assert.match(flaw((shot, board) => { board.ink = 'red'; }), /RRGGBB/);
});

test('an emotion atlas storyboard is checked against the names its template offers', () => {
  const template = STUDIO_TEMPLATES.find((item) => item.id === 'emotion-atlas'), narration = template.sample.shots.map((shot) => shot.say).join(' ');
  const flaw = (change) => { const board = structuredClone(template.sample); change(board.shots[4]); return boardProblem(board, narration, template); };
  assert.equal(flaw(() => {}), '');
  assert.match(flaw((shot) => { shot.world = 'moon'; }), /背景 moon/);
  assert.match(flaw((shot) => { shot.actors[0].look = 'bob'; }), /人物 bob/);
  assert.match(flaw((shot) => { shot.actors[0].do[0].pose = 'fly'; }), /动作 fly/);
  assert.match(flaw((shot) => { shot.actors[0].face = 'laser'; }), /表情 laser/);
  assert.match(flaw((shot) => { shot.props[0].kind = 'boat'; }), /道具 boat/);
  assert.match(flaw((shot) => { shot.props[0].icon = 'boat'; }), /图标 boat/);
});

test('a neon storyboard is checked against the names its template offers', () => {
  const template = STUDIO_TEMPLATES.find((item) => item.id === 'neon-lines'), narration = template.sample.shots.map((shot) => shot.say).join(' ');
  const flaw = (change) => { const board = structuredClone(template.sample); change(board.shots); return boardProblem(board, narration, template); };
  assert.equal(flaw(() => {}), '');
  assert.match(flaw(([shot]) => { shot.back = 'moon'; }), /背景 moon/);
  assert.match(flaw(([shot]) => { shot.signs[0].kind = 'boat'; }), /元素 boat/);
  assert.match(flaw(([shot]) => { shot.signs[0].role = 'red'; }), /颜色 red/);
  assert.match(flaw(([shot]) => { shot.signs[1].do[2].inside = 'cat'; }), /inside cat/);
  assert.match(flaw(([shot]) => { delete shot.signs[1].do[0].at; }), /没写时间/);
  assert.match(flaw(([, shot]) => { shot.people[0].do[0].pose = 'fly'; }), /动作 fly/);
  assert.match(flaw(([, shot]) => { shot.people[0].do[1].core = 'star'; }), /胸口/);
});

test('templates that list people and props together are checked by name', () => {
  const flaw = (id, change) => {
    const template = STUDIO_TEMPLATES.find((item) => item.id === id), board = structuredClone(template.sample), narration = board.shots.map((shot) => shot.say).join(' ');
    change(board.shots[0], board);
    return boardProblem(board, narration, template);
  };
  const add = (item) => (shot) => { shot.show.push(item); };
  for (const id of ['dating-you', 'color-personality', 'wireframe-data']) {
    assert.equal(flaw(id, () => {}), '');
    assert.match(flaw(id, add({ who: 'bob' })), /人物 bob/);
    assert.match(flaw(id, add({ kind: 'boathouse' })), /道具 boathouse/);
    assert.match(flaw(id, (shot) => { shot.show.find((item) => item.who && !item.kind).pose = 'fly'; }), /动作 fly/);
    assert.match(flaw(id, (shot) => { shot.show.find((item) => item.who && !item.kind).do = [{ pose: 'think' }]; }), /没写时间/);
  }
  assert.match(flaw('dating-you', (shot) => { shot.set.name = 'moon'; }), /场景 moon/);
  assert.match(flaw('dating-you', (shot, board) => { board.cast = { mom: { hair: 'mohawk' } }; }), /发型 mohawk/);
  assert.equal(flaw('dating-you', (shot, board) => { board.cast = { mom: { hair: 'bun' } }; shot.show.push({ who: 'mom' }); }), '');
  assert.match(flaw('dating-you', add({ kind: 'cloud', who: [['bob', 0, 'stand', 'smile', 0]] })), /人物 bob/);
  assert.match(flaw('dating-you', add({ kind: 'sign', icon: 'laser' })), /图案 laser/);
  assert.match(flaw('color-personality', (shot) => { shot.world = 'moon'; }), /背景 moon/);
  assert.match(flaw('color-personality', add({ kind: 'label', text: 'HI', hue: 'pink' })), /颜色 pink/);
  assert.match(flaw('color-personality', add({ kind: 'booth' })), /没写 text/, 'the built-in word is Spanish');
  assert.match(flaw('wireframe-data', (shot) => { shot.lines.pop(); }), /lines/);
  assert.match(flaw('wireframe-data', (shot, board) => { board.accent = 'red'; }), /RRGGBB/);
});

test('the ten old templates are gone and the library lists the new ones', async (t) => {
  const { send, call } = await setup(t);
  const old = await (await send('/api/psychology-studio/bootstrap', 'GET')).json();
  assert.equal(old.templates.length, 0);
  const { templates, voices } = await call('/templates');
  assert.deepEqual(templates.filter((item) => item.ready).map((item) => [item.number, item.id, item.ratios]), [[1, 'stickman-story', ['9:16', '16:9']], [2, 'doll-icons', ['9:16']], [3, 'red-silhouette', ['9:16']], [4, 'emotion-atlas', ['9:16']], [8, 'neon-lines', ['9:16']], [13, 'dating-you', ['9:16']], [14, 'color-personality', ['9:16']], [18, 'wireframe-data', ['9:16']]]);
  assert.deepEqual(templates.map((item) => item.number), [1, 2, 3, 4, 5, 8, 13, 14, 18]);
  assert.equal(templates[0].sample, undefined);
  assert.deepEqual([...templates].sort((a, b) => a.rank - b.rank).map((item) => item.number), [2, 14, 4, 8, 13, 18, 3, 1, 5]);
  for (const number of [1, 2, 3, 4, 8, 13, 14]) {
    const { casts, parked } = templates.find((item) => item.number === number);
    assert.equal(new Set(casts.map((look) => look.id)).size, 3);
    assert.equal(parked, undefined);
    assert.ok(casts.every((look) => look.name && look.id));
  }
  assert.ok(voices.length > 5 && voices.every((voice) => voice.language.startsWith('en')));
  assert.equal((await send('/api/psychology-studio/library/templates', 'GET', undefined, {}, { ...ADMIN, role: 'operator' })).status, 403);
  assert.equal((await send('/api/psychology-studio/library/scripts', 'POST', {}, { origin: 'https://evil.example' })).status, 403);
});

test('one text renders vertical and horizontal with an AI voice', async (t) => {
  const { call, claim, sqlite, worker } = await setup(t);
  const { id } = await call('/scripts', { title: 'He pulls away', narration: NARRATION, audio: { voice: 'am_adam', speed: 1.1 } });
  const order = (ratios, template = 'stickman-story') => call('/renders', { items: [{ scriptId: id, template, ratios }] });
  assert.match((await order(['9:16'])).error, /还没有分镜/);
  assert.match((await order(['9:16'], 'candy-people')).error, /制作中/);
  const wrong = await call(`/scripts/${id}/boards/stickman-story`, { board: { ...BOARD, shots: BOARD.shots.slice(1) } }, 'PUT');
  assert.match(wrong.problem, /对不上/);
  assert.match((await order(['9:16'])).error, /对不上/);
  assert.deepEqual(await call(`/scripts/${id}/boards/stickman-story`, { board: BOARD }, 'PUT'), { status: 200, ok: true, shots: 2, problem: '' });
  assert.match((await order(['1:1'])).error, /9:16/);
  assert.equal((await order(['9:16', '16:9'])).created.length, 2);
  const again = await order(['9:16', '16:9']);
  assert.deepEqual([again.status, again.created.length, again.skipped.length], [200, 0, 2]);

  assert.equal((await claim({ studioEngine: false })).job, null, 'an older renderer leaves films alone');
  const { job } = await claim();
  assert.equal(job.payload.spec.kind, 'film');
  assert.deepEqual(job.payload.spec.script.audio, { mode: 'tts', voice: 'am_adam', speed: 1.1 });
  assert.equal(job.payload.spec.script.shots.length, 2);
  assert.equal(job.payload.spec.mediaUrl, undefined);
  await worker(`/api/worker/jobs/${job.id}/progress`, { percent: 40, message: '正在绘制画面 40%' });
  const { renders } = await call('/renders?scriptId=' + id);
  assert.deepEqual(renders.map((row) => [row.ratio, row.width, row.platform]).sort(), [['16:9', 1920, 'youtube_long'], ['9:16', 1080, 'tiktok']]);
  assert.ok(renders.some((row) => row.status === 'running' && row.percent === 40));

  // Removing the text stops what has not started; the running film finishes.
  assert.equal((await call(`/scripts/${id}/remove`, { revision: 1 })).ok, true);
  assert.deepEqual(sqlite.prepare('SELECT status FROM psychology_studio_renders ORDER BY status').all().map((row) => row.status), ['cancelled', 'running']);
  assert.equal((await claim()).job, null);
});

test('original audio is recognised first and reaches the renderer through a signed link', async (t) => {
  const { call, upload, claim, worker, send, env } = await setup(t);
  const mediaId = await upload();
  const { id } = await call('/scripts', { title: 'From a hit', audio: { mode: 'original' }, mediaId });
  assert.equal((await call('/scripts/' + id)).script.problem, '正在识别原声文案');
  const { job } = await claim();
  assert.equal(job.payload.spec.kind, 'listen');
  await worker(`/api/worker/jobs/${job.id}/complete`, { percent: 100, message: 'ok', result: { results: [], heard: { language: 'en', words: WORDS } } });
  const { script } = await call('/scripts/' + id);
  assert.deepEqual([script.problem, script.narration, script.words.length, script.seconds], ['', NARRATION, 7, 3]);

  await call(`/scripts/${id}/boards/stickman-story`, { board: BOARD }, 'PUT');
  assert.equal((await call('/renders', { items: [{ scriptId: id, template: 'stickman-story', ratios: ['16:9'] }] })).created.length, 1);
  const film = (await claim()).job.payload.spec;
  assert.deepEqual(film.words, WORDS);
  assert.equal(film.mediaName, 'source.mp4');
  const link = new URL(film.mediaUrl), read = (search) => send(link.pathname + search, 'GET', undefined, {}, null);
  assert.equal(Buffer.from(await (await read(link.search)).arrayBuffer()).toString(), 'pretend video');
  assert.equal((await read(link.search.replace(/sig=./, 'sig=z'))).status, 401);
  assert.equal((await read('')).status, 401);
  await assert.rejects(prepareFilmPayload(env, 'someone-else', { spec: { mediaId } }), /已删除/);
});

test('a failed recognition explains itself and can be repeated', async (t) => {
  const { call, upload, claim, worker } = await setup(t);
  const { id } = await call('/scripts', { title: 'Quiet', audio: { mode: 'original' }, mediaId: await upload('a.mp3') });
  await worker(`/api/worker/jobs/${(await claim()).job.id}/complete`, { error: '找不到 Python：python', result: {} });
  assert.equal((await call('/scripts/' + id)).script.problem, '找不到 Python：python');
  assert.equal((await call(`/scripts/${id}/listen`, {})).ok, true);
  assert.match((await call(`/scripts/${id}/listen`, {})).error, /正在识别/);
});

test('edits check the revision and an edited text invalidates its storyboard', async (t) => {
  const { call } = await setup(t);
  const { id } = await call('/scripts', { narration: NARRATION, boards: { 'stickman-story': BOARD } });
  const edit = (body) => call('/scripts/' + id, body, 'PATCH');
  assert.equal((await edit({ revision: 9, title: 'x' })).status, 409);
  const { script } = await edit({ revision: 1, narration: NARRATION + ' Always.' });
  assert.match(script.boards[0].problem, /没有覆盖/);
  assert.match((await edit({ revision: 2, audio: { voice: 'nobody' } })).error, /音色/);
  assert.match((await edit({ revision: 2, language: 'es' })).script.problem, /只支持英文/);
  assert.deepEqual((await call('/scripts?q=always')).scripts.map((row) => row.id), [id]);
  assert.equal((await call('/scripts?status=draft')).total, 0);
});

test('automatic storyboards are corrected once and never stored broken', async (t) => {
  const { call, env } = await setup(t);
  const { id } = await call('/scripts', { narration: NARRATION });
  const replies = [{ ...BOARD, shots: BOARD.shots.slice(1) }, BOARD], sent = [];
  env.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return Response.json({ choices: [{ message: { content: '```json\n' + JSON.stringify(replies.shift()) + '\n```' } }] }); };
  assert.equal((await call(`/scripts/${id}/boards/stickman-story/generate`, {})).problem, '');
  assert.equal(sent.length, 2);
  assert.match(sent[1].messages.at(-1).content, /对不上/);
  replies.push({ shots: [] }, { shots: [] });
  assert.equal((await call(`/scripts/${id}/boards/stickman-story/generate`, {})).status, 502);
  assert.equal((await call('/scripts/' + id)).script.boards[0].shots, 2, 'the earlier storyboard stays');
});

test('daily finds fill the copy library and ask once about each new style', async (t) => {
  const { call, sqlite } = await setup(t);
  const find = (externalId, more) => ({ externalId, videoUrl: 'https://www.tiktok.com/@x/video/' + externalId, title: 'Hit ' + externalId, playCount: 1000000, language: 'en', transcript: NARRATION, words: WORDS, ...more });
  const style = { key: 'paper-cutout', name: '剪纸', reason: '模板库里没有' };
  const first = await call('/finds', { items: [find('1', { template: 'doll-icons' }), find('2', { style }), find('3', { style, transcript: '' }), find('4'), find('5', { template: 'nope' }), find('6', { language: 'es' })] });
  assert.deepEqual(first.results.map((row) => row.ok), [true, true, true, true, false, true]);
  let list = await call('/finds');
  assert.deepEqual(list.waiting, { styles: 1 });
  assert.deepEqual(list.finds.filter((row) => row.style).map((row) => row.externalId).sort(), ['2', '3']);
  assert.ok(list.lastImportAt > 0);
  const ids = async (only) => (await call('/finds?only=' + only)).finds.map((row) => row.externalId).sort();
  assert.deepEqual([await ids('silent'), await ids('styles')], [['3'], ['2', '3']]);
  assert.equal((await call('/finds?only=x')).status, 400);
  const { hits } = await call('/scripts');
  assert.deepEqual([hits.silent, hits.waitingStyles, hits.lastImportAt], [1, 1, list.lastImportAt]);
  assert.equal((await call('/scripts?status=draft')).total, 0, 'hits need no review');
  const texts = (await call('/scripts?form=short&sort=plays')).scripts;
  assert.equal((await call('/scripts?form=long')).total, 0);
  assert.equal(texts.find((row) => row.language === 'es').audio.mode, 'original');
  assert.equal(texts.find((row) => row.templateHint === 'doll-icons').title, 'Hit 1');

  assert.equal((await call('/styles/paper-cutout', { decision: 'import' })).ok, true);
  assert.deepEqual((await call('/templates')).wanted.map((row) => row.name), ['剪纸']);
  assert.equal((await call('/styles/other', { decision: 'import' })).status, 404);

  // The monitor sends the same hit again: numbers change, decisions and edited texts do not.
  const { script } = await call('/scripts/' + first.results[1].scriptId);
  await call('/scripts/' + script.id, { revision: script.revision, title: 'My title', status: 'ready' }, 'PATCH');
  await call('/finds', { items: [find('2', { style, playCount: 2000000 })] });
  list = await call('/finds');
  assert.equal(list.styles[0].decision, 'import');
  assert.equal(list.finds.find((row) => row.externalId === '2').playCount, 2000000);
  const edited = (await call('/scripts/' + script.id)).script;
  assert.equal(edited.title, 'My title');
  assert.deepEqual([edited.source.playCount, edited.source.videoUrl], [2000000, edited.sourceUrl], 'the latest numbers show on the text');
  assert.equal((await call('/scripts?sort=plays')).scripts[0].id, script.id);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM psychology_studio_scripts').get().n, 4);
});

test('the copy library is filtered, sorted and paged', async (t) => {
  const { call } = await setup(t), day = 24 * 60 * 60 * 1000;
  const find = (externalId, more) => ({ externalId, videoUrl: 'https://www.tiktok.com/@x/video/' + externalId, title: 'Hit ' + externalId, accountName: 'mind', language: 'en', transcript: NARRATION, words: WORDS, ...more });
  await call('/finds', { items: [
    find('1', { playCount: 1000000, likeCount: 9, publishedAt: Date.now() - day, template: 'stickman-story' }),
    find('2', { playCount: 3000000, likeCount: 5, publishedAt: Date.now() - 6 * day, language: 'es' }),
  ] });
  await call('/scripts', { title: 'Mine', narration: 'word '.repeat(200), form: 'long' });
  const titles = async (query) => (await call('/scripts?' + query)).scripts.map((row) => row.title);
  assert.deepEqual(await titles('sort=priority&film=none'), ['Hit 1', 'Hit 2']);
  assert.deepEqual(await titles('sort=plays'), ['Hit 2', 'Hit 1', 'Mine']);
  assert.deepEqual(await titles('sort=likes&form=short'), ['Hit 1', 'Hit 2']);
  assert.deepEqual(await titles('sort=daily'), ['Hit 1', 'Hit 2', 'Mine'], '1 million in a day beats 3 million in six');
  assert.equal((await titles('sort=found')).at(-1), 'Mine');
  const { source } = (await call('/scripts?plays=2000000')).scripts[0];
  assert.equal(source.dailyPlays, 500000);
  assert.ok(Date.now() - source.foundAt < 60000);
  assert.deepEqual(await titles('plays=2000000'), ['Hit 2']);
  assert.deepEqual(await titles('days=3'), ['Hit 1']);
  assert.deepEqual(await titles('foundDays=1&sort=plays'), ['Hit 2', 'Hit 1'], 'own texts were not found');
  assert.deepEqual(await titles('language=es'), ['Hit 2']);
  assert.deepEqual(await titles('template=stickman-story'), ['Hit 1']);
  assert.deepEqual(await titles('origin=own'), ['Mine']);
  assert.deepEqual(await titles('length=medium'), ['Mine']);
  assert.deepEqual(await titles('film=done'), []);
  assert.equal((await titles('film=none')).length, 3);
  assert.deepEqual(await titles('q=MIND&sort=plays'), ['Hit 2', 'Hit 1'], 'the account is searched too');
  const page = await call('/scripts?sort=plays&pageSize=2&page=2');
  assert.deepEqual([page.total, page.pageSize, page.totals, page.languages, page.scripts.length], [3, 2, { short: 2, long: 1 }, ['en', 'es'], 1]);
  assert.equal((await call('/scripts?length=huge')).status, 400);
});

test('the unified API reaches the library with receipts', async (t) => {
  const { env } = await setup(t), requestId = crypto.randomUUID();
  const run = async (action, params, id) => (await executeFactoryInput(env, ADMIN, { module: 'psychology', action, params, ...(id ? { requestId: id } : {}) }, ORIGIN)).json();
  const body = { narration: NARRATION, boards: { 'stickman-story': BOARD } };
  const made = await run('studio.scripts.create', { body }, requestId);
  assert.deepEqual(await run('studio.scripts.create', { body }, requestId), made);
  assert.equal((await run('studio.scripts.list', { query: { page: 1 } })).total, 1);
  assert.equal((await run('studio.boards.write', { id: made.id, template: 'stickman-story', body: { board: BOARD } }, crypto.randomUUID())).problem, '');
  assert.equal((await run('studio.renders.create', { body: { items: [{ scriptId: made.id, template: 'stickman-story', ratios: ['9:16'] }] } }, crypto.randomUUID())).created.length, 1);
  assert.equal((await run('studio.templates.list')).templates.length, 9);

  await run('studio.remixes.create', { body: { scriptIds: [made.id] } }, crypto.randomUUID());
  const { remix } = await run('studio.remixes.claim', { body: {} }, crypto.randomUUID());
  assert.equal((await run('studio.remixes.finish', { id: remix.id, body: { items: [REMIX] } }, crypto.randomUUID())).scriptIds.length, 1);
});

const REMIX = { title: 'She stopped asking', narration: 'One quiet evening her questions simply ended. No anger, no speeches, only peace. That silence cost you everything you thought was yours.', caption: 'Silence says it all. #psychology' };

test('any AI claims a remix, and the original stays', async (t) => {
  const { call, sqlite } = await setup(t);
  const { id } = await call('/scripts', { title: 'Pulling away', narration: NARRATION, templateHint: 'stickman-story', audio: { voice: 'af_heart' } });
  assert.equal((await call('/remixes', { scriptIds: [id], depth: 'same', count: 1, note: '女生视角' })).created.length, 1);
  assert.deepEqual((await call('/remixes', { scriptIds: [id] })).skipped, [id], 'one request at a time');
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM factory_jobs').get().n, 0, 'the PC has no part in it');
  const { remix } = await call('/remixes/claim', {});
  assert.equal(remix.narration, NARRATION);
  assert.match(remix.prompt, /女生视角/);
  assert.equal((await call('/scripts/' + id)).script.remixes.status, 'writing');
  assert.equal((await call('/remixes/claim', {})).remix, null);
  sqlite.prepare('UPDATE psychology_studio_remixes SET claimed_at=1').run();
  assert.equal((await call('/remixes/claim', { writer: 'gemini' })).remix.id, remix.id, 'an abandoned claim is free again');
  assert.match((await call(`/remixes/${remix.id}/finish`, { items: [{ title: 'Copy', narration: `${NARRATION} ${NARRATION} ${NARRATION}` }] })).error, /太像/);
  assert.equal((await call(`/remixes/${remix.id}/finish`, { items: [REMIX] })).scriptIds.length, 1);
  assert.equal((await call(`/remixes/${remix.id}/finish`, { items: [REMIX] })).status, 409, 'handed in once');
  const { scripts } = await call('/scripts?remixOf=' + id);
  assert.deepEqual([scripts[0].title, scripts[0].audio.mode, scripts[0].audio.voice, scripts[0].templateHint, scripts[0].problem], [REMIX.title, 'tts', 'af_heart', 'stickman-story', '']);
  assert.deepEqual(scripts[0].remixOf, { id, title: 'Pulling away' });
  const { script } = await call('/scripts/' + id);
  assert.deepEqual([script.narration, script.remixes.count, script.remixes.status], [NARRATION, 1, 'done']);
  assert.deepEqual((await call('/scripts?origin=own')).scripts.map((row) => row.id), [id]);

  assert.equal((await call(`/scripts/${id}/remix`, { items: [REMIX] })).status, 201, 'an AI may bring a remix along');
  assert.equal((await call('/scripts?origin=remix')).total, 2);
  const [again] = (await call('/remixes', { scriptIds: [id] })).created;
  await call(`/remixes/${again}/finish`, { error: '话题不适合' });
  assert.deepEqual((({ status, message }) => [status, message])((await call('/scripts/' + id)).script.remixes), ['failed', '话题不适合']);
  await call('/remixes', { scriptIds: [id] });
  await call(`/scripts/${id}/remove`, { revision: 1 });
  assert.equal((await call('/remixes/claim', {})).remix, null, 'removing the text withdraws its request');
});

test('a film waits for the storyboard that any AI writes', async (t) => {
  const { call, sqlite, env } = await setup(t), item = (scriptId, ratios) => ({ scriptId, template: 'stickman-story', ratios });
  const { id } = await call('/scripts', { title: 'Pulling away', narration: NARRATION });
  const order = (ratios) => call('/renders', { boards: 'wait', items: [item(id, ratios)] });
  const first = await order(['9:16']);
  assert.deepEqual([first.status, first.created.length, first.waiting.length], [201, 0, 1]);
  assert.deepEqual((await order(['16:9'])).waiting, first.waiting, 'one task for both ratios');
  assert.equal((await call('/scripts?film=busy')).total, 1);
  assert.equal((await call('/scripts?film=none')).total, 0);
  const { task } = await call('/board-tasks/claim', { writer: 'gpt' });
  assert.deepEqual([task.id, task.ratios], [first.waiting[0], ['9:16', '16:9']]);
  assert.ok(task.prompt.includes(NARRATION) && task.prompt.includes('RULES') && task.prompt.includes('EXAMPLE'));
  assert.equal((await call('/board-tasks/claim', {})).task, null);
  assert.equal((await call('/scripts/' + id)).script.boardTask.status, 'writing');
  const finish = (body, taskId = task.id) => call(`/board-tasks/${taskId}/finish`, body);
  assert.match((await finish({ board: { ...BOARD, shots: BOARD.shots.slice(1) } })).error, /对不上/);
  assert.match((await finish({})).error, /shots/);
  assert.equal((await call('/renders')).renders.length, 0);
  assert.equal((await finish({ board: BOARD })).created.length, 2);
  assert.equal((await finish({ board: BOARD })).status, 409, 'handed in once');
  assert.deepEqual((await call('/renders')).renders.map((row) => row.ratio).sort(), ['16:9', '9:16']);

  // A storyboard written directly also releases the film; a removed text withdraws its task.
  const second = (await call('/scripts', { narration: NARRATION })).id, third = (await call('/scripts', { narration: NARRATION })).id;
  await call('/renders', { boards: 'wait', items: [item(second, ['9:16']), item(third, ['9:16'])] });
  await call(`/scripts/${second}/boards/stickman-story`, { board: BOARD }, 'PUT');
  assert.equal((await call('/renders?scriptId=' + second)).renders.length, 1);
  await call(`/scripts/${third}/remove`, { revision: 1 });
  assert.equal((await call('/board-tasks/claim', {})).task, null);

  // A text that went back to draft meanwhile keeps the storyboard and says why it is not filmed.
  const fourth = (await call('/scripts', { narration: NARRATION })).id;
  await call('/renders', { boards: 'wait', items: [item(fourth, ['9:16'])] });
  await call('/scripts/' + fourth, { revision: 1, status: 'draft' }, 'PATCH');
  const { task: late } = await call('/board-tasks/claim', {});
  assert.match((await finish({ board: BOARD }, late.id)).error, /审核/);
  const { script } = await call('/scripts/' + fourth);
  assert.equal(script.boardTask.status, 'failed');
  assert.match(script.boardTask.message, /审核/);
  assert.equal(script.boards[0].problem, '');
  assert.equal(env.fetch, undefined);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM psychology_studio_board_tasks WHERE status='done'").get().n, 2);
});

test('films of one template take turns with its characters', async (t) => {
  const { call, sqlite } = await setup(t);
  const real = stickman.casts;
  stickman.casts = ['red', 'green', 'blue'].map((id) => ({ id, name: id, cast: {} }));
  t.after(() => { stickman.casts = real; });
  const ids = [];
  for (let i = 0; i < 5; i += 1) ids.push((await call('/scripts', { title: 'Text ' + i, narration: NARRATION, boards: { 'stickman-story': { ...BOARD, look: 'pink' } } })).id);
  const order = (items) => call('/renders', { items: items.map(([i, look, ratios = ['9:16']]) => ({ scriptId: ids[i], template: 'stickman-story', ratios, look })) });
  const looks = (i) => sqlite.prepare("SELECT json_extract(j.payload_json,'$.spec.script.look') look FROM psychology_studio_renders r JOIN factory_jobs j ON j.id=r.job_id WHERE r.script_id=?").all(ids[i]).map((row) => row.look);
  assert.match((await order([[0, 'pink']])).error, /没有这套角色/);
  await order([[0, '', ['9:16', '16:9']], [1]]);
  assert.deepEqual([looks(0), looks(1)], [['red', 'red'], ['green']], 'both ratios of a text show the same people');
  await order([[2]]);
  assert.deepEqual(looks(2), ['blue']);
  await order([[3, 'green']]);
  assert.deepEqual(looks(3), ['green'], 'a choice wins');
  assert.equal((await call('/renders', { items: [{ scriptId: ids[3], template: 'stickman-story', ratios: ['16:9'], look: 'gummy' }] })).created.length, 1);
  assert.deepEqual(looks(3).sort(), ['green', 'red'], 'parked characters give way to the next ones');

  // The choice also survives the wait for a storyboard.
  await call('/scripts/' + ids[4], { revision: 1, narration: NARRATION + ' Always.' }, 'PATCH');
  await call('/renders', { boards: 'wait', items: [{ scriptId: ids[4], template: 'stickman-story', ratios: ['9:16'], look: 'blue' }] });
  const { task } = await call('/board-tasks/claim', {});
  assert.match(task.prompt, /dresses the characters/);
  assert.equal((await call(`/board-tasks/${task.id}/finish`, { board: { ...BOARD, shots: [...BOARD.shots, { say: 'Always.' }] } })).created.length, 1);
  assert.deepEqual(looks(4), ['blue']);
});

test('removed hits, texts and templates stay away, and films stay', async (t) => {
  const { call, sqlite, claim, worker } = await setup(t);
  const find = (id, more) => ({ externalId: id, videoUrl: 'https://www.tiktok.com/@x/video/' + id, title: 'Hit ' + id, playCount: 1000000, language: 'en', transcript: NARRATION, ...more });
  const [one, two, three] = (await call('/finds', { items: ['1', '2', '3'].map((id) => find(id)) })).results.map((row) => row.scriptId);
  assert.deepEqual((({ removed, scripts }) => [removed, scripts])(await call('/finds/remove', { externalIds: ['1'] })), [1, 0]);
  assert.deepEqual((({ removed, scripts }) => [removed, scripts])(await call('/finds/remove', { externalIds: ['2'], scripts: true })), [1, 1]);
  const again = await call('/finds', { items: [find('1', { playCount: 5000000, style: { key: 'paper', name: '纸' } }), find('2')] });
  assert.deepEqual(again.results.map((row) => [row.ok, row.removed]), [[true, true], [true, true]]);
  const list = await call('/finds');
  assert.deepEqual([list.finds.map((row) => row.externalId), list.styles], [['3'], []], 'the monitor does not bring them back');
  assert.equal((await call('/scripts/' + one)).script.source.playCount, 5000000, 'the kept text goes on counting');
  assert.equal((await call('/scripts/' + two)).status, 404);
  assert.equal((await call('/finds/remove', { externalIds: [] })).status, 400);

  for (const id of [one, three]) await call(`/scripts/${id}/boards/stickman-story`, { board: BOARD }, 'PUT');
  const order = (scriptId) => call('/renders', { items: [{ scriptId, template: 'stickman-story', ratios: ['9:16'] }] });
  await order(one);
  await worker(`/api/worker/jobs/${(await claim()).job.id}/progress`, { percent: 40, message: 'x' });
  await order(three);
  const availability = (enabled) => call('/templates/stickman-story', { enabled });
  assert.equal((await availability('false')).status, 400);
  assert.equal((await availability(false)).ok, true);
  const paused = (await call('/templates')).templates[0];
  assert.deepEqual([paused.ready, paused.hidden, paused.disabled], [false, false, true]);
  assert.match((await order(three)).error, /不可用/);
  assert.equal((await call('/renders')).renders.length, 2);
  assert.equal((await availability(true)).ok, true);
  assert.equal((await call('/templates')).templates[0].ready, true);
  assert.equal((await call('/templates/stickman-story', { hidden: true })).ok, true);
  assert.match((await order(three)).error, /已移除/);
  const shelf = async () => (({ ready, hidden }) => [ready, hidden])((await call('/templates')).templates[0]);
  assert.deepEqual(await shelf(), [false, true]);
  assert.equal((await call('/renders')).renders.length, 2, 'earlier orders go on');
  await call('/templates/stickman-story', { hidden: false });
  assert.deepEqual(await shelf(), [true, false]);
  assert.equal((await call('/templates/nope', { hidden: true })).status, 404);

  assert.equal((await call('/scripts/remove', { ids: [one, three] })).removed, 2);
  assert.equal((await call('/scripts')).total, 0);
  await call('/finds', { items: [find('3'), find('4', { transcript: '' })] });
  assert.deepEqual([(await call('/scripts')).total, (await call('/finds?only=silent')).finds.map((row) => row.externalId)], [0, ['4']], 'a removed text neither returns nor counts as a hit without one');
  await call('/finds/remove', { externalIds: ['4'] });
  await call('/finds', { items: [find('4')] });
  assert.equal((await call('/scripts')).total, 0);
  assert.deepEqual(sqlite.prepare('SELECT status FROM psychology_studio_renders ORDER BY status').all().map((row) => row.status), ['cancelled', 'running']);
});

test('several topics are removed at once', async (t) => {
  const { send } = await setup(t), topics = async () => (await (await send('/api/psychology-studio/bootstrap', 'GET')).json()).topics;
  const before = await topics(), ids = before.slice(0, 3).map((topic) => topic.id);
  assert.equal((await (await send('/api/psychology-studio/topics/remove', 'POST', { ids })).json()).removed, 3);
  assert.equal((await topics()).length, before.length - 3);
  assert.equal((await send('/api/psychology-studio/topics/remove', 'POST', { ids: [] })).status, 400);
});

test('the PC takes waiting storyboards and remixes by itself', async (t) => {
  const { call, worker, sqlite } = await setup(t);
  const { id } = await call('/scripts', { title: 'Pulling away', narration: NARRATION });
  await call('/renders', { boards: 'wait', items: [{ scriptId: id, template: 'stickman-story', ratios: ['9:16'] }] });
  await call('/remixes', { scriptIds: [id] });
  assert.deepEqual((await call('/renders')).pcWriters, { online: false, writers: [] });
  const take = (more = {}) => worker('/api/worker/studio-writer/claim', { writers: [{ name: 'Claude', ready: true, note: '' }], ...more });
  const finish = async (body) => { try { return await worker('/api/worker/studio-writer/finish', body); } catch (error) { return { status: error.statusCode, error: error.message }; } };
  assert.equal((await take({ writers: [{ name: 'Claude', ready: false, note: '没有登录' }] })).work, null, 'nothing is held while no program works');
  assert.deepEqual((await call('/renders')).pcWriters, { online: true, writers: [{ name: 'Claude', ready: false, note: '没有登录' }] });

  const { work } = await take({ fresh: true });
  assert.equal(work.kind, 'board');
  assert.ok(work.prompt.includes(NARRATION));
  await finish({ ...work, later: 'Claude：额度用完' });
  assert.deepEqual((({ status, message }) => [status, message])((await call('/scripts/' + id)).script.boardTask), ['waiting', 'Claude：额度用完']);
  await take();
  assert.equal((await take({ fresh: true })).work.id, work.id, 'a restart frees what the PC held');
  const wrong = await finish({ ...work, writer: 'Claude', board: { ...BOARD, shots: BOARD.shots.slice(1) } });
  assert.deepEqual([wrong.status, /对不上/.test(wrong.error)], [400, true]);
  assert.equal((await finish({ ...work, writer: 'Claude', board: BOARD })).created.length, 1);
  assert.equal((await finish({ ...work, writer: 'Claude', board: BOARD })).status, 409);
  assert.equal(sqlite.prepare('SELECT writer FROM psychology_studio_board_tasks').get().writer, 'Claude');

  const { work: remix } = await take();
  assert.equal(remix.kind, 'remix');
  assert.equal((await finish({ ...remix, writer: 'Claude', items: [REMIX] })).scriptIds.length, 1);
  assert.equal((await take()).work, null);
});

test('saved plans, recommendation, history and owner-scoped review decisions', async (t) => {
  const { call, sqlite } = await setup(t), template = 'stickman-story', ratios = ['9:16'];
  const settings = { template, ratios, sound: 'tts' };
  await call('/presets', { name: 'Test', settings });
  assert.deepEqual((await call('/presets')).presets, [{ name: 'Test', settings }]);
  await call('/presets', { name: 'Test', remove: true });
  assert.deepEqual((await call('/presets')).presets, []);
  assert.deepEqual((await call('/scripts?sort=priority')).scripts, []);
  const { id } = await call('/scripts', { narration: NARRATION, audio: { mode: 'tts' }, boards: { [template]: BOARD } });
  await call('/renders', { items: [{ scriptId: id, template, ratios }] });
  const film = (await call('/films')).films[0];
  const review = (previous, review) => call('/review', { id: film.id, previous, review });
  assert.equal((await review('pending','approved')).status, 409);
  sqlite.prepare("UPDATE psychology_studio_renders SET status='done'").run();
  assert.equal((await call('/preflight', { ids: [id] })).matches[0].template, template);
  assert.equal((await call('/films?state=pending')).total, 1);
  assert.equal((await review('pending','approved')).ok, true);
  assert.equal((await review('pending','pending')).status, 409);
  assert.equal((await call('/films?state=approved')).films[0].review, 'approved');
  assert.equal((await review('approved','rejected')).status, 400);
  assert.equal((await review('approved','pending')).ok, true);
  assert.equal((await call('/films?state=pending')).reviews.pending, 1);
  sqlite.prepare("UPDATE psychology_studio_renders SET owner_id='other'").run();
  assert.equal((await review('pending','approved')).status, 409);
  assert.deepEqual((await call('/preflight', { ids: [id] })).matches, []);
});

test('a film uses the original soundtrack unless the order asks for a new voice', async (t) => {
  const { call, upload, sqlite } = await setup(t), template = 'stickman-story', ratios = ['9:16'];
  const { id } = await call('/scripts', { narration: NARRATION, audio: { mode: 'original' }, mediaId: await upload(), words: WORDS, boards: { [template]: BOARD } });
  const last = () => JSON.parse(sqlite.prepare("SELECT payload_json FROM factory_jobs WHERE payload_json LIKE '%\"film\"%' ORDER BY rowid DESC LIMIT 1").get().payload_json).spec;
  const free = () => sqlite.prepare("UPDATE psychology_studio_renders SET status='done'").run();
  await call('/renders', { items: [{ scriptId: id, template, ratios }] });
  assert.deepEqual([last().script.audio.mode, Boolean(last().mediaId)], ['original', true]);
  free();
  assert.match((await call('/renders', { items: [{ scriptId: id, template, ratios, audio: 'tts', voice: 'nobody' }] })).error, /音色/);
  await call('/renders', { items: [{ scriptId: id, template, ratios, audio: 'tts', voice: 'af_heart' }] });
  assert.deepEqual([last().script.audio, last().mediaId], [{ mode: 'tts', voice: 'af_heart', speed: 1 }, undefined]);
  assert.equal((await call('/scripts/' + id)).script.audio.mode, 'original', 'the text keeps its setting');

  // A text without its original video can still be spoken anew, also after waiting for a storyboard.
  const silent = (await call('/scripts', { narration: NARRATION, audio: { mode: 'original' } })).id;
  assert.match((await call('/renders', { boards: 'wait', items: [{ scriptId: silent, template, ratios }] })).error, /原视频/);
  await call('/renders', { boards: 'wait', items: [{ scriptId: silent, template, ratios, audio: 'tts', voice: 'af_heart' }] });
  const { task } = await call('/board-tasks/claim', {});
  assert.equal((await call(`/board-tasks/${task.id}/finish`, { board: BOARD })).created.length, 1);
  assert.equal(last().script.audio.voice, 'af_heart');
});

test('a remix ordered with a film is filmed as soon as it is written', async (t) => {
  const { call } = await setup(t), film = { template: 'stickman-story', ratios: ['9:16'], voice: 'af_heart', audio: 'tts' };
  const { id } = await call('/scripts', { title: 'Pulling away', narration: NARRATION });
  assert.match((await call('/remixes', { scriptIds: [id], film: { ...film, ratios: [] } })).error, /竖版/);
  const [plain] = (await call('/remixes', { scriptIds: [id] })).created;
  assert.deepEqual((await call('/remixes', { scriptIds: [id], film })).created, [plain], 'an open request takes the film along');
  await call('/templates/stickman-story', { enabled: false });
  assert.match((await call('/remixes', { scriptIds: [id], film })).error, /不可用/);
  const { remix } = await call('/remixes/claim', {});
  const [made] = (await call(`/remixes/${remix.id}/finish`, { items: [REMIX] })).scriptIds;
  assert.equal((await call('/scripts/' + made)).script.boardTask.status, 'waiting');
  assert.equal((await call('/board-tasks/claim', {})).task.scriptId, made);
});

test('the film records show each film with its steps, and a failed one is ordered again as it was', async (t) => {
  const { env, call, claim, sqlite, upload } = await setup(t), template = 'stickman-story', film = { template, ratios: ['9:16'], look: 'chalk', voice: 'af_heart', audio: 'tts' };
  const { id } = await call('/scripts', { title: 'Pulling away', narration: NARRATION, audio: { mode: 'original' }, mediaId: await upload(), words: WORDS });
  const names = (row) => row.steps.map((step) => step.name), newest = async (state = '') => (await call('/films?state=' + state)).films[0];
  await call('/remixes', { scriptIds: [id], film });
  assert.deepEqual([(await newest()).kind, (await newest()).status, names(await newest())], ['remix', 'waiting', ['等 AI 写新文案']]);
  const { remix } = await call('/remixes/claim', { writer: 'gpt' });
  await call(`/remixes/${remix.id}/finish`, { items: [REMIX] });
  let row = await newest('busy');
  assert.deepEqual([row.kind, names(row), row.canRetry], ['board', ['等 AI 写新文案', '写新文案', '等 AI 写画面'], false]);
  assert.match(row.sourceUrl, /library\/media/, 'a remix is compared with the video it came from');

  await call(`/board-tasks/${(await call('/board-tasks/claim', {})).task.id}/finish`, { error: '写不了' });
  row = await newest('failed');
  assert.deepEqual([row.message, row.canRetry, row.audio], ['写不了', true, { mode: 'tts', voice: 'af_heart' }]);
  await new Promise((resolve) => setTimeout(resolve, 3));
  assert.equal((await call(`/films/${row.id}/retry`, {})).waiting.length, 1);
  assert.match((await call(`/films/${row.id}/retry`, {})).error, /已经重新提交/);

  const { task } = await call('/board-tasks/claim', {}), says = REMIX.narration.split('. ').map((say, i, list) => ({ say: i < list.length - 1 ? say + '.' : say }));
  assert.equal((await call(`/board-tasks/${task.id}/finish`, { board: { shots: says } })).created.length, 1);
  await claim();
  row = await newest('busy');
  assert.deepEqual([row.kind, row.status, names(row)], ['film', 'running', ['等 AI 写画面', '写画面', '排队', '出片']]);
  sqlite.prepare("UPDATE psychology_studio_renders SET status='failed',error='KeyError'").run();
  await new Promise((resolve) => setTimeout(resolve, 3));
  assert.equal((await call(`/films/${row.id}/retry`, {})).created.length, 1);
  const last = JSON.parse(sqlite.prepare('SELECT spec_json FROM psychology_studio_renders ORDER BY rowid DESC LIMIT 1').get().spec_json);
  assert.deepEqual([last.look, last.audio.voice], ['chalk', 'af_heart']);
  const { counts, films } = await call('/films');
  assert.deepEqual([counts, films.filter((one) => one.retried).length], [{ total: 3, busy: 1, done: 0, failed: 2 }, 2]);
  const dismiss = id => call('/films/'+id+'/dismiss', {});
  const active = await newest('busy');
  assert.equal((await dismiss(active.id)).status,409);
  const { dismissFailure } = await import('./studio-films.js');
  await assert.rejects(dismissFailure(env.DB, 'other', row.id), {statusCode:409});
  for (const failed of films.filter(f=>f.status==='failed')) {
    assert.equal((await dismiss(failed.id)).ok,true);
    assert.equal((await call('/films/'+failed.id+'/retry',{})).status,404);
  }
  assert.deepEqual((await call('/films')).counts,{total:1,busy:1,done:0,failed:0});
  assert.equal((await newest('busy')).id,active.id);
  sqlite.prepare("UPDATE psychology_studio_renders SET status='cancelled' WHERE id=?").run(active.id);
  assert.equal((await dismiss(active.id)).ok,true);
  assert.equal((await call('/films')).total,0);
  sqlite.prepare("UPDATE psychology_studio_renders SET status='done' WHERE id=?").run(active.id);
  assert.equal((await newest('done')).id,active.id);
  assert.equal((await dismiss(active.id)).status,409);
});

test('a report that is sent again changes nothing', async (t) => {
  const { call, claim, worker, sqlite } = await setup(t);
  const { id } = await call('/scripts', { narration: NARRATION, boards: { 'stickman-story': BOARD } });
  await call('/renders', { items: [{ scriptId: id, template: 'stickman-story', ratios: ['9:16'] }] });
  const { job } = await claim(), end = (body) => worker(`/api/worker/jobs/${job.id}/complete`, body), state = () => sqlite.prepare('SELECT status FROM factory_jobs WHERE id=?').get(job.id).status;
  assert.equal((await end({ error: 'first', retry: true })).duplicate, undefined, 'a running job still takes a repeated report');
  assert.deepEqual([(await end({ result: {}, percent: 100, retry: true })).duplicate, state()], [true, 'failed']);
});

test('a prop needs its parameters and somebody in the shot who can hold it', () => {
  const problem = (shot) => boardProblem({ ...BOARD, shots: [{ ...BOARD.shots[0], ...shot }, BOARD.shots[1]] }, NARRATION, stickman);
  const inside = { cast: [{ who: 'boy' }, { who: 'mini', in: 'thought' }] }, thought = { type: 'thought', who: 'boy', x: 0, z: 2.6, start: '@start' };
  assert.equal(problem({ ...inside, props: [thought, { type: 'phone', who: 'mini', hand: 'R' }] }), '');
  assert.match(problem({ ...inside, props: [thought, { type: 'rope', who: 'mini', start: '@start' }] }), /rope 不能给想法/);
  assert.match(problem(inside), /没有 thought 道具/);
  assert.match(problem({ props: [{ type: 'phone', who: 'girl', hand: 'R' }] }), /不在这个镜头里的人物 girl/);
  assert.match(problem({ props: [{ type: 'sparkle', who: 'boy' }] }), /sparkle 没写 start/);
});

test('misheard words are corrected before a film is made from them', async (t) => {
  const { call, upload, worker } = await setup(t), heard = 'He pulls away. But U2 wait for him.', words = heard.split(' ').map((text, i) => ({ text, start: i, end: i + 0.8 }));
  const { id } = await call('/scripts', { narration: heard, audio: { mode: 'original' }, mediaId: await upload(), words });
  const edited = (await call('/scripts', { narration: NARRATION, audio: { mode: 'original' }, mediaId: await upload(), words })).id;
  await call('/renders', { boards: 'wait', items: [{ scriptId: id, template: 'stickman-story', ratios: ['9:16'] }] });
  const take = async (more = {}) => (await worker('/api/worker/studio-writer/claim', { writers: [{ name: 'Claude', ready: true, note: '' }], ...more })).work;
  const finish = async (work, body) => { try { return await worker('/api/worker/studio-writer/finish', { ...work, ...body }); } catch (error) { return { status: error.statusCode, error: error.message }; } };
  const work = await take();
  assert.deepEqual([work.kind, work.id, /4:U2/.test(work.prompt)], ['proof', id, true]);
  assert.match((await finish(work, { items: [{ at: 3, old: ['U2'], new: ['you'] }] })).error, /那里是 But/);
  assert.match((await finish(work, { items: [{ at: 0, old: words.slice(0, 8).map((word) => word.text), new: Array(11).fill('no') }] })).error, /改动太多/);
  await finish(work, { later: '额度用完' });
  assert.equal((await take()).id, id, 'it is read again later');
  assert.equal((await take({ fresh: true })).id, id, 'a restart frees it too');
  assert.equal((await finish(work, { items: [{ at: 4, old: ['U2'], new: ['you', 'two'] }] })).corrected, 1);
  const { script } = await call('/scripts/' + id);
  assert.deepEqual([script.narration, script.proof.note], ['He pulls away. But you two wait for him.', 'U2 → you two']);
  assert.deepEqual(script.words.slice(4, 7).map(({ start, end }) => [start, end]), [[4, 4.4], [4.4, 4.8], [5, 5.8]]);
  assert.equal((await finish(work, { items: [] })).status, 409);

  assert.equal((await take()).kind, 'board', 'the storyboard is written from the corrected text');
  assert.equal(await take(), null, 'a text that somebody edited is left alone');
  assert.equal((await call('/scripts/' + edited)).script.narration, NARRATION);
});

test('the PC cuts covers, and the pages offer them with the links to the videos', async (t) => {
  const { call, upload, worker, send, sqlite, env } = await setup(t), mediaId = await upload(), jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(200)]);
  const { id } = await call('/scripts', { narration: NARRATION, audio: { mode: 'original' }, mediaId, words: WORDS, sourceUrl: 'https://www.tiktok.com/@x/video/1' });
  const cover = async () => (await call('/scripts?form=short')).scripts[0].coverUrl;
  const pc = async (path, method, body, token = 'test-worker') => {
    const url = new URL(ORIGIN + '/api/worker/studio-covers/' + path);
    try { return await handleJobs(new Request(url, { method, headers: { authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) }), env, url, null, {}); }
    catch (error) { return { status: error.statusCode }; }
  };
  assert.equal(await cover(), '');
  assert.equal((await pc('claim', 'POST', {}, 'wrong')).status, 401);
  assert.equal((await pc(mediaId, 'PUT', { image: jpeg.toString('base64') })).status, 409, 'only a claimed cover is taken');
  assert.equal((await worker('/api/worker/studio-covers/claim', {})).cover.id, mediaId);
  assert.equal((await worker('/api/worker/studio-covers/claim', {})).cover, null, 'it is claimed once');
  assert.equal(await (await pc(mediaId + '/video', 'GET')).text(), 'pretend video');
  assert.equal((await pc(mediaId, 'PUT', { image: Buffer.alloc(200).toString('base64') })).status, 400);
  assert.equal((await pc(mediaId, 'PUT', { image: jpeg.toString('base64') })).status, 200);
  const url = await cover(), picture = await send(url, 'GET');
  assert.deepEqual([picture.status, picture.headers.get('content-type'), picture.headers.get('cache-control')], [200, 'image/jpeg', 'private, max-age=86400']);
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), jpeg);
  assert.equal((await send(url, 'GET', undefined, {}, { ...ADMIN, id: 'someone-else' })).status, 404);

  await call(`/scripts/${id}/boards/stickman-story`, { board: BOARD }, 'PUT');
  await call('/renders', { items: [{ scriptId: id, template: 'stickman-story', ratios: ['9:16'] }] });
  const [film] = (await call('/films')).films;
  assert.deepEqual([film.sourceCover, film.sourceLink, film.coverUrl], [url, 'https://www.tiktok.com/@x/video/1', '']);
  // A cover that the PC never finished is offered again, three times in all.
  await upload();
  sqlite.prepare("UPDATE psychology_studio_covers SET state='claimed',tries=2,updated_at=1").run();
  assert.equal((await worker('/api/worker/studio-covers/claim', {})).cover.id, mediaId);
  sqlite.prepare('UPDATE psychology_studio_covers SET updated_at=1').run();
  assert.equal((await worker('/api/worker/studio-covers/claim', {})).cover, null);
});

test('comparison backfill is claimed once and the single MP4 is private to the film owner',async t=>{
  const {call,upload,worker,send,sqlite,env}=await setup(t), mediaId=await upload();
  const {id}=await call('/scripts',{narration:NARRATION,audio:{mode:'original'},mediaId,words:WORDS,boards:{'stickman-story':BOARD}});
  await call('/renders',{items:[{scriptId:id,template:'stickman-story',ratios:['9:16']}]});
  const claim=async()=> (await worker('/api/worker/studio-comparisons/claim',{})).job;
  assert.equal(await claim(),null);
  sqlite.exec("INSERT INTO psychology_video_assets(id,owner,r2_key,file_name,file_size,content_type,status,created_at,updated_at) VALUES('v1','admin','clip','clip.mp4',8,'video/mp4','ready',1,1)");
  sqlite.exec("UPDATE psychology_studio_renders SET status='done',video_asset_id='v1',removed_at=1");
  assert.equal(await claim(),null);
  sqlite.exec("UPDATE psychology_studio_renders SET removed_at=0");
  const job=await claim();
  assert.equal(job.source,mediaId);
  assert.equal(await claim(),null);
  const data=Buffer.alloc(300);
  const url=new URL(ORIGIN+'/api/worker/studio-comparisons/'+job.lease+'?hash='+crypto.createHash('sha256').update(data).digest('hex'));
  const req=new Request(url,{method:'PUT',headers:{authorization:'Bearer test-worker','content-type':'video/mp4','content-length':String(data.length)},body:data});
  assert.equal((await handleJobs(req,env,url,null,{})).status,200);
  const film=(await call('/films')).films[0];
  assert.ok(film.comparisonUrl);
  assert.notEqual(film.comparisonUrl,film.previewUrl);
  assert.equal((await send(film.comparisonUrl,'GET')).status,200);
  assert.equal((await send(film.comparisonUrl,'GET',undefined,{}, {...ADMIN,id:'else'})).status,404);
  sqlite.exec("UPDATE psychology_studio_renders SET removed_at=-1");
  assert.equal((await send(film.comparisonUrl,'GET')).status,404);
});
