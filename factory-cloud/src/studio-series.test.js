import test from 'node:test';
import { seedLegacyTemplates } from './studio-legacy-templates.fixture.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio, handleStudioWorkerUpload, tickStudioPlans } from './psychology-studio.js';
import { hitVideoInventory } from './psychology-video-hit-publishing.js';
import { variantProblem } from './studio-series.js';

const admin = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits', 'psychology-publish'] };

async function setup(t) {
  const { env, sqlite } = await fixture(t);
  env.ARCHIVE = { objects: new Map(), async put(k, v) { const bytes = Buffer.from(await new Response(v).arrayBuffer()); this.objects.set(k, bytes); return { key: k, size: bytes.length, etag: 'e' }; }, async head(k) { const b = this.objects.get(k); return b ? { size: b.length } : null; }, async delete() {}, async get() { return null; } };
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(admin.sidebarModules), admin.id);
  const call = async (path, body, expected = 200) => {
    const url = new URL('https://factory.test/api/psychology-studio' + path);
    let res;
    try { res = await handlePsychologyStudio(new Request(url, { method: body ? 'POST' : 'GET', headers: { origin: url.origin }, body: body && JSON.stringify(body) }), env, url, { user: admin }); }
    catch (e) { if (!e.statusCode) throw e; res = Response.json({ error: e.message }, { status: e.statusCode }); }
    const data = await res.json();
    assert.equal(res.status, expected, path + ' ' + (data.error || ''));
    return data;
  };
  // The local renderer finishes every queued job.
  const finishRenders = async () => {
    for (const row of sqlite.prepare("SELECT id,duration_sec FROM psychology_studio_renders WHERE status='queued'").all()) {
      const bytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom00000000mp41isom'), crypto.randomBytes(64)]);
      const url = new URL(`https://factory.test/api/worker/psychology-studio-renders/${row.id}/upload`);
      const res = await handleStudioWorkerUpload(new Request(url, { method: 'PUT', body: bytes, headers: { 'Content-Type': 'video/mp4', 'X-File-Name': row.id + '.mp4', 'X-File-Size': String(bytes.length),
        'X-Content-SHA256': crypto.createHash('sha256').update(bytes).digest('hex'), 'X-Video-Duration': String(row.duration_sec), 'X-Video-Width': '1080', 'X-Video-Height': '1920' } }), env, url);
      assert.equal(res.status, 201, await res.clone().text());
    }
  };
  await seedLegacyTemplates(env.DB);
  const { topics, templates } = await call('/bootstrap');
  const love = topics.find(x => x.title.includes('只能保留一项'));
  const tpl = layout => templates.find(x => x.layout === layout).id;
  const ready = async source => (await hitVideoInventory(env, admin, { limit: 1000, importSource: source })).videos.length;
  return { env, sqlite, call, finishRenders, love, topics, tpl, ready };
}

test('a series publishes nothing until its samples are approved, then refills unique stock by itself', async t => {
  const { env, sqlite, call, finishRenders, love, tpl, ready } = await setup(t);
  const { id, created } = await call('/series', { name: 'Love Cut', topicIds: [love.id], templateId: tpl('grid_elimination'), goal: 'site_traffic', target: 'love-elimination', stock: 12 }, 201);
  assert.equal(created, 3);
  const get = async () => (await call('/series')).series[0];
  assert.equal((await get()).samples.length, 3);
  await call(`/series/${id}/approve`, {}, 409);
  await finishRenders();
  const source = (await get()).importSource;
  assert.equal(await ready(''), 0, 'plans without a source cannot pick up unreviewed samples');
  await tickStudioPlans(env);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM psychology_studio_renders WHERE status='queued'").get().n, 0, 'no refill before approval');

  await call(`/series/${id}/approve`, {});
  assert.equal(await ready(source), 3);
  await tickStudioPlans(env);
  assert.equal((await get()).rendering, 9, 'fills up to the stock target');
  await tickStudioPlans(env);
  assert.equal((await get()).rendering, 9, 'rendering videos count towards the target');
  await finishRenders();
  assert.equal(await ready(source), 12);

  const drafts = sqlite.prepare('SELECT draft_json FROM psychology_studio_versions WHERE series_id=?').all(id).map(r => JSON.parse(r.draft_json));
  const keys = drafts.map(d => [d.hookEn, ...d.options.map(o => o.label)].join('|'));
  assert.equal(new Set(keys).size, 12);
  assert.ok(drafts.every(d => d.site.endsWith('/quiz/love-elimination')));
  assert.equal((await call('/versions')).items.length, 0, 'series output does not flood the manual review list');

  await call(`/series/${id}/pause`, {});
  await call(`/series/${id}/stock`, { stock: 20 });
  await tickStudioPlans(env);
  assert.equal((await get()).rendering, 0);
});

test('a series reports when its combinations run out, and pauses when rendering keeps failing', async t => {
  const { env, sqlite, call, finishRenders, love, topics, tpl } = await setup(t);
  const duel = topics.find(x => x.gameplay === 'versus' && x.options.length === 2);
  const one = await call('/series', { name: 'Duel', topicIds: [duel.id], templateId: tpl('versus_duel'), goal: 'growth', stock: 50 }, 201);
  await finishRenders();
  await call(`/series/${one.id}/approve`, {});
  for (let i = 0; i < 3; i += 1) { await tickStudioPlans(env); await finishRenders(); }
  let row = (await call('/series')).series[0];
  assert.equal(row.status, 'paused');
  assert.match(row.note, /组合已用完/);

  const two = await call('/series', { name: 'Love', topicIds: [love.id], templateId: tpl('grid_elimination'), goal: 'growth', stock: 10 }, 201);
  await finishRenders();
  await call(`/series/${two.id}/approve`, {});
  await tickStudioPlans(env);
  sqlite.prepare("UPDATE psychology_studio_renders SET status='failed',updated_at=? WHERE status='queued'").run(Date.now());
  await tickStudioPlans(env);
  row = (await call('/series')).series.find(x => x.id === two.id);
  assert.equal(row.status, 'paused');
  assert.match(row.note, /失败 3 次/);
});

test('samples can be swapped, and results only compare posts older than 72 hours', async t => {
  const { sqlite, call, finishRenders, love, tpl } = await setup(t);
  const { id } = await call('/series', { name: 'Love', topicIds: [love.id], templateId: tpl('grid_elimination'), goal: 'growth', stock: 5 }, 201);
  await finishRenders();
  const before = (await call('/series')).series[0].samples.map(s => s.id);
  assert.equal((await call(`/series/${id}/resample`, {}, 201)).created, 3);
  const after = (await call('/series')).series[0].samples.map(s => s.id);
  assert.equal(before.filter(x => after.includes(x)).length, 0);
  await finishRenders();
  await call(`/series/${id}/approve`, {});
  const series = (await call('/series')).series[0];
  assert.equal(series.ready, 3, 'rejected samples never reach the stock');
  const hits = sqlite.prepare('SELECT id FROM psychology_video_hits WHERE import_source=?').all(series.importSource);
  hits.forEach((hit, i) => {
    sqlite.prepare("INSERT INTO psychology_publish_batches(id,created_by,config_json,created_at) VALUES(?,'admin','{}',1)").run('b' + i);
    sqlite.prepare("INSERT INTO psychology_publish_items(id,batch_id,source_id,job_id,connection_id,schedule_at) VALUES(?,?,?,?,'a',1)").run('i' + i, 'b' + i, hit.id + ':v1', 'j' + i);
    sqlite.prepare("INSERT INTO ops_task_facts(id,batch_id,account_key,media,schedule_at,published_at,views) VALUES(?,?,'a','video',1,?,?)").run('i' + i, 'b' + i, Date.now() - (i ? 80 : 1) * 3600000, [9000, 100, 300][i]);
  });
  const { results } = (await call('/series')).series[0];
  assert.deepEqual([results.published, results.mature, results.avgViews, results.bestViews], [3, 2, 200, 9000]);
});

test('automatic checks stop copy that would break the picture', () => {
  const ok = { layout: 'grid_elimination', hookEn: 'Keep one.', ctaEn: 'Your turn.', caption: 'Keep one.', options: ['A', 'B'].map(label => ({ label, reveal: 'Fine.', imageUrl: 'https://x.test/a.webp' })) };
  const sb = { totalSec: 20 };
  assert.equal(variantProblem(ok, sb), '');
  const bad = change => { const d = structuredClone(ok); change(d); return variantProblem(d, sb); };
  assert.match(bad(d => { d.hookEn = 'x'.repeat(91); }), /开场/);
  assert.match(bad(d => { d.options[1].label = 'a'; }), /重复/);
  assert.match(bad(d => { d.options[0].reveal = '中文'; }), /中文/);
  assert.match(bad(d => { d.options[0].label = 'undefined'; }), /占位/);
  assert.match(bad(d => { d.options[0].imageUrl = ''; }), /配图/);
  assert.match(variantProblem(ok, { totalSec: 70 }), /时长/);
});

test('autopilot labels series videos as AI-made and leaves other sources unchanged', async () => {
  const { autopilotBatchBody } = await import('./psychology-autopilot.js');
  const body = source => autopilotBatchBody({ pilot: { content_source: 'video-hits', content_import_source: source, slots_json: '[]', created_at: 0 }, slot: 0, connectionIds: ['a'], requestId: 'r', name: 'n', scheduleAt: 0, musicIds: [] });
  assert.equal(body('series-0123abcd').isAiGenerated, true);
  assert.equal(body('warm-chibi-1').isAiGenerated, false);
});
