import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from './psychology-studio.js';
import { canAccessPath } from './sidebar.js';
import { STUDIO_TEMPLATES } from '../../studio-engine/registry.js';
import wardrobe from '../../studio-engine/wardrobe.json' with { type: 'json' };

const ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const SAY = 'This is Adrian.', BOARD = { shots: [{ say: SAY, set: { name: 'plain' }, show: [{ who: 'adrian', x: 540 }, { who: 'you', x: 200 }] }] };

async function setup(t) {
  const { env, sqlite } = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(ADMIN.sidebarModules), ADMIN.id);
  const call = async (path, body, method = body === undefined ? 'GET' : 'POST') => {
    const url = new URL('https://factory.test/api/psychology-studio/library' + path);
    try { const res = await handlePsychologyStudio(new Request(url, { method, body: body && JSON.stringify(body) }), env, url, { user: ADMIN }); return { status: res.status, ...(await res.json()) }; }
    catch (error) { if (!error.statusCode) throw error; return { status: error.statusCode, error: error.message }; }
  };
  const looks = async (id = 'dating-you') => (await call('/templates')).templates.find((row) => row.id === id);
  const film = async (look) => {
    const { id } = await call('/scripts', { narration: SAY, boards: { 'dating-you': { ...BOARD, dress: { you: { color: '#000000' } } } } });
    const made = await call('/renders', { items: [{ scriptId: id, template: 'dating-you', ratios: ['9:16'], ...(look ? { look } : {}) }] });
    assert.equal(made.created?.length, 1, made.error);
    return JSON.parse(sqlite.prepare('SELECT j.payload_json p FROM psychology_studio_renders r JOIN factory_jobs j ON j.id=r.job_id WHERE r.id=?').get(made.created[0]).p).spec.script;
  };
  return { call, looks, film };
}

test('a set can be switched off, and a full template asks which one makes room', async (t) => {
  const { call, looks, film } = await setup(t), url = (look) => `/templates/dating-you/looks/${look}`;
  assert.deepEqual((await looks()).looks.map((row) => [row.id, row.on]), [['classic', true], ['town', true], ['city', true], ['paper', false]]);
  assert.match((await call(url('paper'), { on: true })).error, /换下哪一套/);
  await call(url('paper'), { on: true, replace: 'town', name: '  剪纸  ' });
  assert.deepEqual((await looks()).casts, [{ id: 'classic', name: '经典棕发' }, { id: 'city', name: '夜色都市长腿' }, { id: 'paper', name: '剪纸' }], 'the film dialog offers what is in use');
  assert.notEqual((await film('town')).look, 'town', 'a set that is off gives way');
  await call(url('city'), { on: false }); await call(url('paper'), { on: false });
  assert.match((await call(url('classic'), { on: false })).error, /至少/);
  assert.equal((await film()).look, 'classic'); assert.equal((await film()).look, 'classic');
  assert.equal((await call(url('nobody'), { on: true })).status, 404);
  assert.equal((await call('/templates/wireframe-data/looks/classic', { on: true })).status, 404);
});

test('colours and hair reach the film, are checked, and the version before comes back', async (t) => {
  const { call, looks, film } = await setup(t), change = (body) => call('/templates/dating-you/looks/classic', body);
  assert.equal((await film('classic')).dress, undefined, 'a storyboard cannot bring its own');
  const dress = { adrian: { color: '#2F62B5', hair: 'curly' } };
  assert.equal((await change({ dress: { adrian: { color: '#2f62b5', hair: 'curly', skin: '#FFE4D2' } } })).status, 200);
  assert.deepEqual((await film('classic')).dress, dress, 'only what differs is kept');
  for (const bad of [{ adrian: { color: 'red' } }, { adrian: { hair: 'wig' } }, { adrian: { beard: '#000000' } }, { nobody: { color: '#000000' } }, [], { adrian: null }]) assert.equal((await change({ dress: bad })).status, 400);
  await change({ dress: { you: { under: '#3F7F5F' } } });
  await change({ name: '新名字' });
  const now = async () => (await looks()).looks[0];
  assert.deepEqual((await now()).before, dress, 'a new name is no new version');
  await change({ back: true });
  assert.deepEqual([(await now()).dress, (await now()).before, (await now()).name], [dress, { you: { under: '#3F7F5F' } }, '新名字']);
  await change({ dress: {} });
  assert.deepEqual((await now()).dress, {});
});

test('the wardrobe fits the templates and has its pictures', () => {
  const folder = new URL('../../public/studio-looks/', import.meta.url);
  for (const template of STUDIO_TEMPLATES) for (const look of [...(template.casts || []), ...(template.parked || [])]) {
    for (const n of [1, 2, 3]) assert.ok(fs.existsSync(new URL(`${template.id}-${look.id}-${n}.webp`, folder)), `run studio-engine/wardrobe.py ${template.id}`);
    if (wardrobe[template.id]) assert.ok(wardrobe[template.id][look.id] && fs.existsSync(new URL(`${template.id}-${look.id}.webp`, folder)));
  }
  assert.ok(canAccessPath(ADMIN, '/studio-looks/dating-you-classic.webp'));
});
