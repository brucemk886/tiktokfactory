import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio, handleStudioWorkerUpload } from './psychology-studio.js';
import { handleVideoHitReady } from './psychology-video-hit-ready.js';
import { resolveHitVideo } from './psychology-video-hit-publishing.js';
import { youtube } from './youtube.js';

const origin = 'https://factory.test';
const user = {
  id: 'admin', username: 'admin', role: 'admin',
  sidebarModules: ['psychology-studio', 'psychology-video-hits', 'psychology-publish', 'youtube'],
};

async function sample(t) {
  const { sqlite, env, requests } = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json = ? WHERE id = ?')
    .run(JSON.stringify(user.sidebarModules), user.id);
  // The worker and upload are local fixtures. No publishing credentials or API calls.
  env.ARCHIVE = {
    async put(key, body) { await new Response(body).arrayBuffer(); },
    async head() { return { size: 24 }; },
  };
  const title = 'Which would you keep?';
  const caption = 'https://deeppersonaai.com/quiz/love-elimination?utm_source=youtube&utm_content=abc123\n\nYour choice.';
  sqlite.prepare(`INSERT INTO psychology_studio_renders
    (id,owner_id,topic_id,template_id,job_id,title,caption,created_at,updated_at)
    VALUES ('psr-abc123','admin','love','T01','job',?,?,123,123)`).run(title, caption);
  const bytes = Buffer.from('000000186674797069736f6d303030303030303030303030','hex');
  const uploadUrl = new URL('/api/worker/psychology-studio-renders/psr-abc123/upload', origin);
  const upload = await handleStudioWorkerUpload(new Request(uploadUrl, {
    method: 'PUT', body: bytes,
    headers: {
      'X-File-Size': String(bytes.length),
      'X-Content-SHA256': createHash('sha256').update(bytes).digest('hex'),
    },
  }), env, uploadUrl);
  assert.equal(upload.status, 201);
  const rendersUrl = new URL('/api/psychology-studio/renders', origin);
  const response = await handlePsychologyStudio(new Request(rendersUrl), env, rendersUrl, { user });
  const { renders: [render] } = await response.json();
  return { sqlite, env, requests, render, title, caption };
}

test('Studio render links resolve the exact TikTok material and prefill only its owner’s editable YouTube draft', async t => {
  const { env, sqlite, requests, render, title, caption } = await sample(t);
  const asset = new URL(render.publishLinks.youtube, origin).searchParams.get('asset');
  assert.equal(asset, render.videoAssetId);
  async function read(actor, id) {
    const url = new URL('/api/youtube?picker=1', origin);
    if (id) url.searchParams.set('asset', id);
    const res = await youtube(new Request(url), env, actor);
    return (await res.json()).videos.find(v => v.id === render.videoAssetId);
  }
  const picked = await read(user, asset);
  assert.equal(picked.title, title);
  assert.equal(picked.description, caption);
  for (const other of [
    await read(user),
    await read(user, 'unknown'),
    await read({ ...user, id: 'another-owner' }, asset),
    await read({ ...user, sidebarModules: ['psychology-video-hits','youtube'] }, asset),
  ]) {
    assert.equal(other.title, other.file_name);
    assert.equal(other.description, '');
  }

  const p = new URL(render.publishLinks.tiktokNormal, origin).searchParams;
  assert.equal(p.get('create'), 'normal');
  const readyUrl = new URL('/api/psychology-video-hits/ready', origin);
  for (const [key, field] of Object.entries({
    sourceId: 'readySource', version: 'readyVersion', revision: 'readyRevision', mediaType: 'readyType',
  })) readyUrl.searchParams.set(key, p.get(field));
  const ready = () => handleVideoHitReady(new Request(readyUrl), env, readyUrl, { user });
  const { canPublish, items } = await (await ready()).json();
  assert.ok(canPublish);
  assert.equal(items.length, 1);
  assert.equal(items[0].assetId, asset);
  assert.equal(items[0].title, title);
  assert.equal(items[0].caption, caption);
  const resolved = await resolveHitVideo(env, user, items[0].ref, asset);
  assert.equal(resolved.caption, caption);
  sqlite.exec('UPDATE psychology_video_hit_versions SET revision = revision + 1');
  await assert.rejects(ready(), { statusCode: 409 });
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM yt_uploads').get().n, 0);
  assert.deepEqual(requests, []);
});
