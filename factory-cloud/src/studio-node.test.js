import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { enqueueJob, handleJobs, STUDIO_NODE_LOST_MS } from './jobs.js';

async function setup(t) {
  const { env, db, sqlite } = await fixture(t);
  env.ASSETS = { fetch: async (request) => (new URL(request.url).pathname === '/studio-node/version.json' ? Response.json({ version: 'v2' }) : new Response('bundle')) };
  const call = async (worker, path, body) => {
    const url = new URL('https://factory.test/api/worker/' + path);
    const response = await handleJobs(new Request(url, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer test-worker', 'x-factory-worker': worker }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, url, null, {});
    return path === 'studio-engine' ? response.text() : response.json();
  };
  const claim = (worker, more = {}) => call(worker, 'claim', { workerId: worker, types: ['psychology-studio-render'], psychologyStudioRender: true, studioEngine: true, studioNode: true, studioVersion: 'v2', studioVoice: true, ...more });
  const film = (mode = 'original', kind = 'film') => enqueueJob(db, { type: 'psychology-studio-render', title: 'x', payload: { renderId: 'r', spec: { kind, script: { audio: { mode } } } }, createdBy: 'admin' });
  const row = (id) => sqlite.prepare('SELECT * FROM factory_jobs WHERE id=?').get(id);
  return { sqlite, call, claim, film, row };
}

test('a node with an old engine gets the new version instead of a film', async (t) => {
  const { call, claim, film, row } = await setup(t);
  const job = await film();
  assert.deepEqual(await claim('studio-a', { studioVersion: 'v1' }), { job: null, studioVersion: 'v2' });
  assert.equal(row(job.id).status, 'queued');
  assert.equal(await call('studio-a', 'studio-engine'), 'bundle');
  assert.equal((await claim('studio-a')).job.id, job.id);
});

test('two computers never get the same film, and nodes only get films they can draw', async (t) => {
  const { claim, film } = await setup(t);
  await film('original', 'listen');
  await film('original', 'episode');
  const spoken = await film('tts'), original = await film();
  assert.equal((await claim('studio-a', { studioVoice: false })).job.id, original.id);
  assert.equal((await claim('studio-b')).job.id, spoken.id);
  assert.equal((await claim('studio-a')).job, null);
});

test('a film of a computer that went away is drawn elsewhere and the late computer changes nothing', async (t) => {
  const { sqlite, call, claim, film, row } = await setup(t);
  const { id } = await film();
  await claim('studio-a');
  assert.equal((await claim('studio-b')).job, null);
  sqlite.prepare('UPDATE factory_jobs SET updated_at=? WHERE id=?').run(Date.now() - STUDIO_NODE_LOST_MS - 1000, id);
  // The main computer asks without the node fields and may take over as well.
  assert.equal((await claim('windows-local', { studioNode: undefined })).job.id, id);
  assert.equal((await call('studio-a', `jobs/${id}/progress`, { percent: 50 })).cancelled, true);
  assert.equal((await call('studio-a', `jobs/${id}/complete`, { error: 'x' })).duplicate, true);
  assert.deepEqual([row(id).status, row(id).worker_id], ['running', 'windows-local']);
});

test('films of the main computer are never taken away', async (t) => {
  const { sqlite, claim, film, row } = await setup(t);
  const { id } = await film();
  await claim('windows-local', { studioNode: undefined });
  sqlite.prepare('UPDATE factory_jobs SET updated_at=1 WHERE id=?').run(id);
  assert.equal((await claim('studio-a')).job, null);
  assert.equal(row(id).status, 'running');
});
