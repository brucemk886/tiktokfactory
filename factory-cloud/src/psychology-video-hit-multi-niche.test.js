import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, input } from './psychology-cloud-test-fixture.js';
import { toPublicUser } from './auth.js';
import { handleVideoHits } from './psychology-video-hits.js';
import { handleVideoHitReady } from './psychology-video-hit-ready.js';
import { handleVideoLibrary } from './psychology-video-library.js';
import { hitPhotoInventory } from './psychology-video-hit-photos.js';
import { handlePsychologyAutopilot, autopilotBatchBody, prepareAutopilotBatch } from './psychology-autopilot.js';
import { handleFactoryApi } from './factory-api.js';
import { sha256Hex } from './http.js';
import { normalizeAutoPublish } from '../../scripts/psychology-auto-publish.js';

async function setup(t) {
  const f = await fixture(t);
  f.sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(
    JSON.stringify(['psychology-video-hits', 'psychology-publish', 'psychology-autopilot', 'factory-api', 'accounts'])
  );
  f.env.ARCHIVE = { async head() { return {}; } };
  const actor = () => toPublicUser(f.sqlite.prepare("SELECT * FROM factory_users WHERE id='admin'").get());
  const add = ({ mode = 'video', importSource = 'warm-chibi-1', title = 'Item', owner = 'admin' } = {}) => {
    const id = 'vh-' + crypto.randomUUID().replaceAll('-', ''), stamp = Date.now();
    f.sqlite.prepare("INSERT INTO psychology_video_hits(id,owner_id,external_id,video_url,title,import_source,created_at,updated_at) VALUES(?,?,?,'https://www.tiktok.com/@sample/video/123',?,?,?,?)")
      .run(id, owner, id, 'Source ' + title, importSource, stamp, stamp);
    f.sqlite.prepare("INSERT INTO psychology_video_hit_versions(source_id,version,name,title,caption,enabled,input_mode,created_at,updated_at) VALUES(?,1,'Version 1',?,'Saved caption',1,?,?,?)")
      .run(id, title, mode, stamp, stamp);
    if (mode === 'frames') {
      for (const n of [1, 2]) {
        f.sqlite.prepare("INSERT INTO psychology_video_hit_frames(source_id,version,frame_index,image_url,text,duration_seconds) VALUES(?,1,?,'https://images.pexels.com/test.jpg',?,3)")
          .run(id, n, 'Copy ' + n);
      }
    } else {
      const asset = crypto.randomUUID();
      f.sqlite.prepare("INSERT INTO psychology_video_hit_videos(id,owner_id,digest,file_name,content_type,size,r2_key,created_at) VALUES(?,?,?,'clip.mp4','video/mp4',24,?,?)")
        .run(asset, owner, asset, asset, stamp);
      f.sqlite.prepare("INSERT INTO psychology_video_assets(id,owner,file_name,r2_key,status,created_at,updated_at) VALUES(?,?,'clip.mp4',?,'ready',?,?)")
        .run(asset, owner, asset, stamp, stamp);
      f.sqlite.prepare('UPDATE psychology_video_hit_versions SET video_asset_id=? WHERE source_id=?').run(asset, id);
    }
    return { sourceId: id, version: 1, revision: 1 };
  };
  return { ...f, actor, add };
}

test('ready gallery, source list, video picker and photo picker expose dynamic importSources and isolate niches', async t => {
  const f = await setup(t);
  const c1v = f.add({ mode: 'video', importSource: 'warm-chibi-1', title: 'Chibi1 Video' });
  const c1p = f.add({ mode: 'frames', importSource: 'warm-chibi-1', title: 'Chibi1 Photo' });
  const c2v = f.add({ mode: 'video', importSource: 'warm-chibi-2', title: 'Chibi2 Video' });
  const gp = f.add({ mode: 'frames', importSource: 'gpt-dot', title: 'GptDot Photo' });
  const user = f.actor();

  const readyAllUrl = new URL('https://factory.test/api/psychology-video-hits/ready');
  const readyAll = await (await handleVideoHitReady(new Request(readyAllUrl), f.env, readyAllUrl, { user })).json();
  assert.deepEqual(readyAll.counts, { total: 4, photos: 2, videos: 2 });
  assert.deepEqual(readyAll.importSources, [
    { value: 'warm-chibi-1', total: 2, photos: 1, videos: 1 },
    { value: 'gpt-dot', total: 1, photos: 1, videos: 0 },
    { value: 'warm-chibi-2', total: 1, photos: 0, videos: 1 },
  ]);

  const readyC1Url = new URL('https://factory.test/api/psychology-video-hits/ready?importSource=warm-chibi-1');
  const readyC1 = await (await handleVideoHitReady(new Request(readyC1Url), f.env, readyC1Url, { user })).json();
  assert.deepEqual(readyC1.counts, { total: 2, photos: 1, videos: 1 });
  assert.equal(readyC1.importSources.length, 3);
  assert.deepEqual(readyC1.items.map(i => i.ref.sourceId).sort(), [c1v.sourceId, c1p.sourceId].sort());

  const srcUrl = new URL('https://factory.test/api/psychology-video-hits?importSource=warm-chibi-2');
  const srcList = await (await handleVideoHits(new Request(srcUrl), f.env, srcUrl, { user })).json();
  assert.equal(srcList.total, 1);
  assert.equal(srcList.items[0].id, c2v.sourceId);
  assert.deepEqual(srcList.importSources, [
    { value: 'warm-chibi-1', total: 2 },
    { value: 'gpt-dot', total: 1 },
    { value: 'warm-chibi-2', total: 1 },
  ]);

  const libUrl = new URL('https://factory.test/api/psychology-video-library?source=video-hits&importSource=warm-chibi-1');
  const libData = await (await handleVideoLibrary(new Request(libUrl), f.env, libUrl, { user })).json();
  assert.equal(libData.videos.length, 1);
  assert.equal(libData.videos[0].videoHit.sourceId, c1v.sourceId);
  assert.equal(libData.videos[0].importSource, 'warm-chibi-1');
  assert.deepEqual(libData.importSources, [
    { value: 'warm-chibi-1', total: 1 },
    { value: 'warm-chibi-2', total: 1 },
  ]);

  const photoUrl = new URL('https://factory.test/api/psychology-video-hits/photo-library?importSource=gpt-dot');
  const photoData = await (await hitPhotoInventory(f.env, user, photoUrl)).json();
  assert.equal(photoData.total, 1);
  assert.equal(photoData.items[0].ref.sourceId, gp.sourceId);
  assert.equal(photoData.items[0].importSource, 'gpt-dot');
  assert.deepEqual(photoData.importSources, [
    { value: 'gpt-dot', total: 1 },
    { value: 'warm-chibi-1', total: 1 },
  ]);
});

test('manual video-hit batch draw respects importSource strictly and rejects cross-niche leakage', async t => {
  const f = await setup(t);
  const c1 = f.add({ mode: 'video', importSource: 'warm-chibi-1', title: 'Chibi1 Clip' });
  const c2a = f.add({ mode: 'video', importSource: 'warm-chibi-2', title: 'Chibi2 Clip A' });
  const c2b = f.add({ mode: 'video', importSource: 'warm-chibi-2', title: 'Chibi2 Clip B' });

  assert.throws(() => normalizeAutoPublish(input({ sourceType: 'topic-bank', selection: 'random', importSource: 'warm-chibi-1' })), /视频爆款/);

  const tooMany = input({ sourceType: 'video-hits', template: 'selected-video', count: 2, connectionIds: ['a'], isAiGenerated: false, importSource: 'warm-chibi-1' });
  await assert.rejects(() => f.call('POST', tooMany, '/api/psychology-auto-publish', f.actor()), /来源 warm-chibi-1 下.*只有 1 条/);

  const okConfig = input({ sourceType: 'video-hits', template: 'selected-video', count: 1, connectionIds: ['a'], isAiGenerated: false, importSource: 'warm-chibi-1' });
  const res = await f.call('POST', okConfig, '/api/psychology-auto-publish', f.actor());
  assert.equal(res.status, 202);
  const { batchId } = await res.json();
  const items = f.sqlite.prepare('SELECT source_id FROM psychology_publish_items WHERE batch_id=?').all(batchId);
  assert.deepEqual(items.map(i => i.source_id), [c1.sourceId + ':v1']);
  assert.equal(f.sqlite.prepare('SELECT publish_item_id FROM psychology_video_hit_versions WHERE source_id=?').get(c2a.sourceId).publish_item_id, '');
  assert.equal(f.sqlite.prepare('SELECT publish_item_id FROM psychology_video_hit_versions WHERE source_id=?').get(c2b.sourceId).publish_item_id, '');
});

test('autopilot contentImportSource isolates both video-hits-video and video-hits-photo plans per niche', async t => {
  const f = await setup(t);
  const c1p = f.add({ mode: 'frames', importSource: 'warm-chibi-1', title: 'Chibi1 Photo' });
  f.add({ mode: 'frames', importSource: 'warm-chibi-2', title: 'Chibi2 Photo' });
  const user = f.actor();
  const slot = Date.now() + 3 * 3600_000;

  const badReq = new Request('https://factory.test/api/psychology-autopilot', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ groupId: 'g', strategy: 'original', days: 3, contentSource: 'library', contentImportSource: 'warm-chibi-1', deferStart: true, requestId: crypto.randomUUID() })
  });
  await assert.rejects(() => handlePsychologyAutopilot(badReq, f.env, new URL(badReq.url), { user }), /待发布素材计划/);

  const createReq = new Request('https://factory.test/api/psychology-autopilot', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      groupId: 'g', strategy: 'original', days: 3, contentSource: 'video-hits', contentImportSource: 'warm-chibi-1',
      campaignSlots: [slot], contentSchedule: ['video-hits-photo'], deferStart: true, requestId: crypto.randomUUID()
    })
  });
  const created = await (await handlePsychologyAutopilot(createReq, f.env, new URL(createReq.url), { user })).json();
  assert.equal(created.status, 'paused');

  const listUrl = new URL('https://factory.test/api/psychology-autopilot');
  const listed = await (await handlePsychologyAutopilot(new Request(listUrl), f.env, listUrl, { user })).json();
  const pilotRow = f.sqlite.prepare('SELECT * FROM psychology_autopilots WHERE id=?').get(created.id);
  assert.equal(pilotRow.content_import_source, 'warm-chibi-1');
  assert.equal(listed.pilots.find(p => p.id === created.id).contentImportSource, 'warm-chibi-1');

  const videoBody = autopilotBatchBody({ pilot: { ...pilotRow, content_schedule_json: JSON.stringify(['video-hits-video']) }, slot, connectionIds: ['a'], requestId: crypto.randomUUID(), name: 'Test', scheduleAt: Math.floor(slot / 1000), musicIds: [] });
  assert.equal(videoBody.importSource, 'warm-chibi-1');

  const photoBody = await prepareAutopilotBatch(f.env, user, { pilot: pilotRow, slot, connectionIds: ['a'], requestId: crypto.randomUUID(), name: 'Test', scheduleAt: Math.floor(slot / 1000), musicIds: [] });
  assert.equal(photoBody.importSource, 'warm-chibi-1');
  assert.deepEqual(photoBody.photoVersions, [c1p]);

  await assert.rejects(
    () => prepareAutopilotBatch(f.env, user, { pilot: pilotRow, slot, connectionIds: ['a', 'b'], requestId: crypto.randomUUID(), name: 'Test', scheduleAt: Math.floor(slot / 1000), musicIds: [] }),
    /来源 warm-chibi-1 下待发布二创图文不足/
  );
});

test('unified factory API exposes videoHits.ready with importSource filtering', async t => {
  const f = await setup(t);
  const c1 = f.add({ mode: 'video', importSource: 'warm-chibi-1', title: 'API Chibi1' });
  f.add({ mode: 'video', importSource: 'warm-chibi-2', title: 'API Chibi2' });
  const key = 'fac_api_test_multi_niche_key';
  f.sqlite.prepare("INSERT INTO factory_ai_keys(id,owner_id,token_hash,token_prefix,created_at) VALUES('project','admin',?,'fac_api_test',0)")
    .run(await sha256Hex(key));

  const req = new Request('https://factory.test/api/v1/factory', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ module: 'psychology', action: 'videoHits.ready', params: { query: { mediaType: 'video', importSource: 'warm-chibi-1' } } })
  });
  const res = await handleFactoryApi(req, f.env, new URL(req.url), null);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.total, 1);
  assert.equal(data.items[0].ref.sourceId, c1.sourceId);
  assert.equal(data.importSources.length, 2);
});
