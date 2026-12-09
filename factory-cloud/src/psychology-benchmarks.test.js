import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { toPublicUser } from './auth.js';
import { handlePsychologyBenchmarks, extractVideoIdentity } from './psychology-benchmarks.js';
import { handleFactoryApi } from './factory-api.js';
import { sha256Hex } from './http.js';

async function setup(t) {
  const f = await fixture(t);
  f.sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(
    JSON.stringify(['psychology-benchmarks', 'psychology-video-hits', 'psychology-publish', 'factory-api'])
  );
  f.user = toPublicUser(f.sqlite.prepare("SELECT * FROM factory_users WHERE id='admin'").get());
  f.call = async (path = '', method = 'GET', body, user = f.user) => {
    const req = new Request('https://factory.test/api/psychology-benchmarks' + path, {
      method,
      ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
    return handlePsychologyBenchmarks(req, f.env, new URL(req.url), { user });
  };
  return f;
}

test('extractVideoIdentity normalizes TikTok and YouTube URLs deterministically', () => {
  const tt = extractVideoIdentity('https://www.tiktok.com/@brainfacts/video/7712089687774465310?is_from_webapp=1');
  assert.equal(tt.platform, 'tiktok');
  assert.equal(tt.externalId, 'tt-7712089687774465310');

  const yt = extractVideoIdentity('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s');
  assert.equal(yt.platform, 'youtube');
  assert.equal(yt.externalId, 'yt-dQw4w9WgXcQ');

  const short = extractVideoIdentity('https://www.youtube.com/shorts/abcDEF12345');
  assert.equal(short.platform, 'youtube');
  assert.equal(short.externalId, 'yt-abcDEF12345');
});

test('benchmark accounts CRUD, deduplicated enqueue, atomic claim/complete, and stale claim recovery', async (t) => {
  const f = await setup(t);

  // Create benchmark account
  const createdRes = await f.call('/accounts', 'POST', {
    platform: 'tiktok',
    handle: 'BrainFacts',
    displayName: '脑洞科普头部对标',
    importSource: 'warm-chibi-1',
    stylePreset: 'warm-chibi-1',
    aspectRatio: '9:16',
    minViews: 80000,
    minDurationSec: 60,
    maxDailyItems: 4
  });
  assert.equal(createdRes.status, 201);
  const { account } = await createdRes.json();
  assert.equal(account.handle, '@brainfacts');
  assert.equal(account.profileUrl, 'https://www.tiktok.com/@brainfacts');
  assert.equal(account.importSource, 'warm-chibi-1');
  assert.equal(account.enabled, true);

  // Duplicate under same niche rejects with 409
  await assert.rejects(
    f.call('/accounts', 'POST', { platform: 'tiktok', handle: '@brainfacts', importSource: 'warm-chibi-1' }),
    (err) => err.statusCode === 409
  );

  // Enqueue 2 videos + 1 duplicate
  const enqRes = await f.call('/tasks', 'POST', {
    benchmarkAccountId: account.id,
    markSynced: true,
    items: [
      { videoUrl: 'https://www.tiktok.com/@brainfacts/video/1111111111', title: 'Low views', playCount: 60000, durationSec: 65 },
      { videoUrl: 'https://www.tiktok.com/@brainfacts/video/2222222222', title: 'Top hit', playCount: 500000, durationSec: 72 },
      { videoUrl: 'https://www.tiktok.com/@brainfacts/video/2222222222', title: 'Duplicate', playCount: 500000 }
    ]
  });
  assert.equal(enqRes.status, 201);
  const enq = await enqRes.json();
  assert.equal(enq.createdCount, 2);
  assert.equal(enq.duplicateCount, 1);

  // Claim picks highest playCount first
  const claim1 = await (await f.call('/tasks/claim', 'POST', { workerId: 'gpu-1', importSource: 'warm-chibi-1' })).json();
  assert.equal(claim1.task.externalId, 'tt-2222222222');
  assert.equal(claim1.task.status, 'claimed');
  assert.equal(claim1.task.claimedBy, 'gpu-1');

  // Complete first task with linked Video Hit ID
  const done1 = await (await f.call(`/tasks/${claim1.task.id}/complete`, 'POST', {
    status: 'done',
    videoHitSourceId: 'vh-0123456789abcdef0123456789abcdef',
    videoHitVersion: 1
  })).json();
  assert.equal(done1.task.status, 'done');
  assert.equal(done1.task.videoHitSourceId, 'vh-0123456789abcdef0123456789abcdef');

  // Claim second task, simulate stale claim >30m, verify re-claim recovers it
  const claim2 = await (await f.call('/tasks/claim', 'POST', { workerId: 'gpu-1' })).json();
  assert.equal(claim2.task.externalId, 'tt-1111111111');
  f.sqlite.prepare('UPDATE psychology_remake_tasks SET claimed_at=? WHERE id=?').run(Date.now() - 31 * 60 * 1000, claim2.task.id);
  const reclaimed = await (await f.call('/tasks/claim', 'POST', { workerId: 'gpu-2' })).json();
  assert.equal(reclaimed.task.id, claim2.task.id);
  assert.equal(reclaimed.task.claimedBy, 'gpu-2');

  // Mark failed then retry via PATCH
  await f.call(`/tasks/${claim2.task.id}/complete`, 'POST', { status: 'failed', error: 'Flow timeout' });
  const retried = await (await f.call(`/tasks/${claim2.task.id}`, 'PATCH', { status: 'pending' })).json();
  assert.equal(retried.task.status, 'pending');
  assert.equal(retried.task.error, '');

  // Overview returns accurate counts
  const overview = await (await f.call('')).json();
  assert.equal(overview.summary.enabledAccounts, 1);
  assert.equal(overview.summary.pending, 1);
  assert.equal(overview.summary.done, 1);
  assert.equal(overview.accounts[0].doneCount, 1);
  assert.equal(overview.accounts[0].pendingCount, 1);

  // Deleting account preserves task history with cleared benchmark_account_id
  const delAcc = await (await f.call(`/accounts/${account.id}`, 'DELETE')).json();
  assert.equal(delAcc.deleted, true);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM psychology_remake_tasks').get().n, 2);
});

test('Unified Factory API exposes benchmarks.list, benchmarks.enqueue, benchmarks.claim, benchmarks.complete', async (t) => {
  const f = await setup(t);
  const key = 'fac_api_benchmark_test_key_000001';
  f.sqlite.prepare('INSERT INTO factory_ai_keys(id,owner_id,token_hash,token_prefix,created_at) VALUES(?,?,?,?,?)')
    .run('project', 'admin', await sha256Hex(key), key.slice(0, 18), Date.now());

  const apiCall = async (method, body) => {
    const url = new URL('https://factory.test/api/v1/factory');
    const req = new Request(url, {
      method,
      headers: { authorization: 'Bearer ' + key, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    return handleFactoryApi(req, f.env, url, null);
  };

  const catalog = await (await apiCall('GET')).json();
  const psyActions = catalog.modules.find((m) => m.module === 'psychology').actions.map((a) => a.action);
  for (const name of ['benchmarks.list', 'benchmarks.enqueue', 'benchmarks.claim', 'benchmarks.complete']) {
    assert.ok(psyActions.includes(name), `missing unified API action ${name}`);
  }

  const enqRes = await apiCall('POST', {
    module: 'psychology',
    action: 'benchmarks.enqueue',
    requestId: crypto.randomUUID(),
    params: {
      body: {
        importSource: 'warm-chibi-2',
        items: [{ videoUrl: 'https://www.tiktok.com/@uscreator/video/9876543210', title: 'US Viral', playCount: 300000 }]
      }
    }
  });
  assert.equal(enqRes.status, 201);

  const claimRes = await apiCall('POST', {
    module: 'psychology',
    action: 'benchmarks.claim',
    requestId: crypto.randomUUID(),
    params: { body: { workerId: 'codex-local', importSource: 'warm-chibi-2' } }
  });
  assert.equal(claimRes.status, 200);
  const claimed = await claimRes.json();
  assert.equal(claimed.task.externalId, 'tt-9876543210');
});
