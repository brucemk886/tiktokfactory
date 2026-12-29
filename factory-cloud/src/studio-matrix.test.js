import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from './psychology-studio.js';
import { handleJobs } from './jobs.js';
import { castFields } from '../../studio-engine/styles/cast.js';

const ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const CODE = 'def scene_01(cv, t, d):\n    wash(cv, "#FFFFFF", "#FFFFFF")\n    floor(cv, 1400, BLUE)\n';
const D1 = '2026-12-30', D2 = '2026-12-31', D4 = '2027-01-02';
const WEBP = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

async function setup(t) {
  const { env, sqlite } = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(ADMIN.sidebarModules), ADMIN.id);
  sqlite.prepare("INSERT INTO psychology_studio_media(id,owner_id,file_name,content_type,size,digest,r2_key,created_at) VALUES('m1','admin','a.mp4','video/mp4',1,'','k',1)").run();
  const answer = async (run) => { try { const response = await run(); return { status: response.status, ...(await response.json()) }; } catch (error) { if (!error.statusCode) throw error; return { status: error.statusCode, error: error.message }; } };
  const call = (path, body, method = body === undefined ? 'GET' : 'POST', user = ADMIN) => {
    const url = new URL(`https://factory.test/api/psychology-studio/library${path}`);
    return answer(() => handlePsychologyStudio(new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, url, { user }));
  };
  const worker = (path, body) => {
    const url = new URL(`https://factory.test/api/worker/${path}`);
    return answer(() => handleJobs(new Request(url, { method: 'POST', headers: { authorization: 'Bearer test-worker', 'x-factory-worker': 'pc' }, body: JSON.stringify(body) }), env, url, null, {}));
  };
  /** A hit whose recording lasts `seconds`. */
  const hit = async (title, seconds = 70) => {
    const narration = `${title} explained in one sentence. Then another thought follows here.`, words = narration.split(' '), { id } = await call('/scripts', { title, narration });
    sqlite.prepare("UPDATE psychology_studio_scripts SET media_id='m1',audio_mode='original',words_json=? WHERE id=?").run(JSON.stringify(words.map((text, i) => ({ text, start: seconds * i / words.length, end: seconds * (i + 1) / words.length }))), id);
    return id;
  };
  const view = () => call(`/matrix?from=${D1}`);
  const account = async (name, look) => { await call('/matrix/accounts', { accounts: [{ name }] }); const { id } = (await view()).accounts.find((row) => row.name === name); if (look) assert.equal((await call(`/matrix/accounts/${id}`, look)).status, 200); return id; };
  const take = async () => (await worker('studio-drawer/claim', { ready: true, note: '' })).work;
  const finish = (work, look = 'a') => worker('studio-drawer/finish', { id: work.id, writer: 'Gemini', board: { shots: work.narration.match(/[^.]+\./g).map((say, i) => ({ say: say.trim(), visual: `${look} ${['whale swallowing a clock tower', 'tiny gardener watering an umbrella'][i]} number ${i}` })), code: CODE } });
  return { env, sqlite, call, worker, hit, view, account, take, finish };
}

test('the owner gives accounts their look and picks what they show', async (t) => {
  const { sqlite, call, hit, view, account, take, finish } = await setup(t);
  assert.equal((await call('/matrix/accounts', { accounts: [{ name: 'One', connectionId: 'c1' }, { name: 'Two', connectionId: 'c2' }] })).added, 2);
  assert.equal((await call('/matrix/accounts', { accounts: [{ name: 'One again', connectionId: 'c1' }] })).added, 0, 'a TikTok account is added once');
  let { accounts } = await view();
  assert.deepEqual(accounts.map((row) => [row.name, row.style, row.problem]), [['One', '', '还没选画风'], ['Two', '', '还没选画风']]);
  const [one, two] = accounts.map((row) => row.id), three = await account('Three', { style: 'stick-dolls' }), a = await hit('Pulling away'), b = await hit('Seven minds'), short = await hit('Favourite colour', 50), long = await hit('Bad boss', 150);
  assert.match((await call('/matrix/plan', { account: one, day: D1, scriptId: a })).error, /选画风/);
  for (const id of [one, two]) await call(`/matrix/accounts/${id}`, { style: 'chubby-crew', theme: '恋爱' });

  assert.deepEqual(await call('/matrix/plan', { account: one, day: D1, scriptId: a }), { status: 201, ok: true, slot: 1, note: '' });
  assert.match((await call('/matrix/plan', { account: one, day: D2, scriptId: a })).error, /已经排过/);
  assert.match((await call('/matrix/plan', { account: two, day: D4, scriptId: a })).error, /“One”用同一款画风/);
  assert.match((await call('/matrix/plan', { account: three, day: D2, scriptId: a })).note, /“One” 12-30 也发这条，建议至少隔 3 天/);
  assert.match((await call('/matrix/plan', { account: two, day: D1, scriptId: short })).error, /不到 1 分钟/);
  const { sounds } = await call(`/matrix/sounds?account=${two}&day=${D1}`), of = (id) => sounds.find((row) => row.id === id);
  assert.match(of(a).stop, /同一款画风/);
  assert.deepEqual([of(b).stop, of(b).note], [undefined, undefined]);
  assert.match(of(long).note, /超过 2 分钟/);
  assert.equal(sounds.at(-1).id, short, 'what is too short comes last');
  assert.equal((await call(`/matrix/sounds?account=${two}&day=${D1}&q=seven`)).total, 1);

  // Another recording takes the place, and a full day says so.
  assert.equal((await call('/matrix/plan', { account: one, day: D1, slot: 1, scriptId: b })).status, 201);
  assert.equal((await call('/matrix/plan', { account: two, day: D4, slot: 2, scriptId: a })).status, 201, 'the recording is free again');
  let { plan } = await view();
  assert.deepEqual(plan.map((row) => [row.day, row.slot, row.title, row.state]), [[D1, 1, 'Seven minds', 'planned'], [D2, 1, 'Pulling away', 'planned'], [D4, 2, 'Pulling away', 'planned']]);

  // Only a press orders, and the film carries the look of the account.
  const done = await call('/matrix/order', { ids: plan.map((row) => row.id) });
  assert.deepEqual([done.ordered, done.refused], [3, []]);
  const work = await take();
  assert.deepEqual([work.style, work.title, work.cast, work.audio.mode], ['chubby-crew', 'Seven minds', null, 'original']);
  plan = (await view()).plan;
  assert.deepEqual(plan.map((row) => row.state), ['drawing', 'waiting', 'waiting']);
  assert.equal((await call(`/matrix/plan/${plan[0].id}`, {})).status, 409);
  assert.equal((await finish(work)).status, 201);
  const film = sqlite.prepare('SELECT * FROM psychology_studio_renders').get();
  assert.equal(film.account_id, one);
  assert.equal((await view()).plan[0].state, 'rendering');
  sqlite.prepare("UPDATE psychology_studio_renders SET status='done',review='approved'").run();
  assert.equal((await view()).plan[0].state, 'approved');

  // An account that goes takes its open plans along, not its films.
  await call('/matrix/plan', { account: three, day: D4, scriptId: b });
  await call(`/matrix/accounts/${three}`, { remove: true });
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM studio_plan WHERE account_id=?').get(three).n, 1);
  assert.equal((await call('/matrix?from=x')).status, 400);
  assert.equal((await call(`/matrix?from=${D1}`, undefined, 'GET', { ...ADMIN, role: 'member' })).status, 403);
});

test('a failed film can be ordered again or give way', async (t) => {
  const { call, worker, hit, view, account, take } = await setup(t), one = await account('One', { style: 'duo-drama' }), a = await hit('Pulling away');
  await call('/matrix/plan', { account: one, day: D1, scriptId: a });
  const [{ id }] = (await view()).plan;
  await call('/matrix/order', { ids: [id] });
  await worker('studio-drawer/finish', { id: (await take()).id, error: 'broken' });
  let [row] = (await view()).plan;
  assert.deepEqual([row.state, row.note], ['failed', 'broken']);
  assert.equal((await call('/matrix/order', { ids: [id] })).ordered, 1);
  [row] = (await view()).plan;
  assert.equal(row.state, 'waiting');
  await worker('studio-drawer/finish', { id: (await take()).id, error: 'broken' });
  assert.equal((await call(`/matrix/plan/${id}`, {})).status, 200);
  assert.deepEqual((await view()).plan, []);
});

test('the owner makes sets of characters, and a film keeps the set it was drawn with', async (t) => {
  const { sqlite, call, worker, hit, view, account, take, finish } = await setup(t), style = 'stick-stage', field = castFields(style).find((row) => row.type === 'text') || castFields(style)[0];
  assert.match((await call('/matrix/casts', { style: 'sketch-notes', name: 'X' })).error, /不能换角色/);
  assert.match((await call('/matrix/casts', { style, name: '' })).error, /名字/);
  const { id } = await call('/matrix/casts', { style, name: 'Office', theme: '职场' }), cast = async () => (await view()).styles.find((row) => row.id === style).casts.find((row) => row.id === id);
  assert.equal((await cast()).previewState, 'waiting');

  const { preview } = await worker('studio-drawer/claim', { ready: false, note: '', previews: true });
  assert.deepEqual([preview.id, preview.style, preview.cast.name], [id, style, 'Office']);
  assert.equal((await worker('studio-drawer/claim', { ready: false, note: '' })).preview, undefined, 'an older PC is not asked');
  assert.equal((await worker('studio-drawer/preview', { id, revision: 1, image: 'data:text/html;base64,AAAA' })).status, 400);
  await worker('studio-drawer/preview', { id, revision: 1, image: WEBP });
  assert.deepEqual([(await cast()).previewState, (await cast()).preview], ['done', WEBP]);

  const one = await account('One', { style, cast: id }), a = await hit('Pulling away');
  assert.match((await call(`/matrix/casts/${id}`, { used: false })).error, /One 正在用/);
  assert.match((await call('/matrix/styles/stick-stage', { open: false })).error, /One 正在用/);
  await call('/matrix/plan', { account: one, day: D1, scriptId: a });
  await call('/matrix/order', { ids: [(await view()).plan[0].id] });
  await call(`/matrix/casts/${id}`, { name: 'Renamed' });
  assert.equal((await cast()).previewState, 'done', 'a new name needs no new picture');
  const work = await take();
  assert.deepEqual([work.cast.id, work.cast.name, Object.keys(work.cast.look).includes(field.key)], [id, 'Office', true]);
  await finish(work);
  const spec = JSON.parse(sqlite.prepare("SELECT payload_json FROM factory_jobs WHERE type='psychology-studio-render'").get().payload_json).spec;
  assert.equal(spec.script.cast.name, 'Office');
  assert.equal(spec.script.cast.id, id);

  // The account changes its look; the set can be put away then, and no account can choose it.
  await call(`/matrix/accounts/${one}`, { style, cast: '' });
  assert.equal((await call(`/matrix/casts/${id}`, { used: false })).status, 200);
  assert.match((await call(`/matrix/accounts/${one}`, { cast: id })).error, /已停用/);
});

test('fixed layouts are opened by the owner, and new styles are noted', async (t) => {
  const { call, hit, view, account, take, sqlite } = await setup(t), id = 'color-personality';
  const one = await account('One'), layout = async () => (await view()).styles.find((row) => row.id === id);
  assert.deepEqual([(await layout()).kind, (await layout()).open], ['layout', false]);
  assert.match((await call(`/matrix/accounts/${one}`, { style: id, cast: 'fruit' })).error, /停用/);
  await call(`/matrix/styles/${id}`, { open: true });
  assert.equal((await call(`/matrix/accounts/${one}`, { style: id, cast: 'fruit' })).status, 200);
  await call('/matrix/plan', { account: one, day: D1, scriptId: await hit('Pulling away') });
  assert.equal((await call('/matrix/order', { ids: [(await view()).plan[0].id] })).ordered, 1);
  assert.equal(await take(), null, 'the PC draws nothing for a fixed layout');
  assert.deepEqual({ ...sqlite.prepare('SELECT template,look,account_id FROM psychology_studio_board_tasks').get() }, { template: id, look: 'fruit', account_id: one });

  assert.match((await call('/matrix/requests', { name: 'Clay', kind: 'drawn' })).error, /对标视频/);
  assert.equal((await call('/matrix/requests', { name: 'Clay', kind: 'drawn', sourceUrl: 'javascript:alert(1)' })).status, 400);
  await call('/matrix/requests', { name: 'Clay', kind: 'drawn', sourceUrl: 'https://www.tiktok.com/@a/video/1' });
  const [wish] = (await view()).requests;
  assert.deepEqual([wish.name, wish.state], ['Clay', 'new']);
  await call(`/matrix/requests/${wish.id}`, { state: 'making' });
  assert.equal((await view()).requests[0].state, 'making');
  await call(`/matrix/requests/${wish.id}`, { remove: true });
  assert.deepEqual((await view()).requests, []);
});
