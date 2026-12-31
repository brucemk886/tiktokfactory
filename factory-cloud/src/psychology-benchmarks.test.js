import test from 'node:test';
import {readFileSync} from 'node:fs';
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

test('viral research requires module access and reserves writes for admins', async (t) => {
  const f = await setup(t);
  const member = {id:'member'};
  f.sqlite.prepare("INSERT INTO factory_users(id,username,role,password_hash,password_salt,sidebar_modules_json,created_at,updated_at) VALUES('member','member','operator','','','[]',0,0)").run();
  await assert.rejects(f.call('/viral','GET',undefined,member),/没有对标/);
  f.sqlite.prepare("UPDATE factory_users SET sidebar_modules_json=? WHERE id='member'").run(JSON.stringify(['psychology-benchmarks']));
  assert.equal((await (await f.call('/viral','GET',undefined,member)).json()).canImport,false);
  await assert.rejects(f.call('/viral','POST',{},member),/仅管理员/);
  await assert.rejects(f.call('/viral/videos','POST',{},member),/仅管理员/);
  await assert.rejects(f.call('/viral/daily/tasks.claim','POST',{},member),/仅管理员/);
  await assert.rejects(f.call('/viral/manage/trash','GET',undefined,member),/仅管理员/);
  await assert.rejects(f.call('/viral/manage/delete','POST',{},member),/仅管理员/);
  await assert.rejects(f.call('/viral/watch','POST',{},member),/仅管理员/);
});

test('Learning excludes mixed and 3D entries while retaining classified metric updates and other tracks',async t=>{
  const f=await setup(t);
  const asOf='2026-12-29';
  const post=async (path,body)=>(await f.call('/viral'+path,'POST',{asOf,...body})).json();
  const result=await post('',{tracks:[
    {name:'Learning',accounts:[{handle:'mixed',style:'2D/３Ｄ'},{handle:'model',style:'三维动画'},{handle:'ok',style:'2D'},{handle:'unknown'}]},
    {name:'Sports',accounts:[{handle:'other',style:'3D'}]}
  ]});
  assert.equal(result.saved,2);
  assert.equal(result.skipped3D,2);
  assert.equal(result.skippedUnclassified,1);
  const video={track:'learning',handle:'ok',views:123,videoId:'112233'};
  const standalone={...video,handle:'solo',videoId:'112237'};
  const batch=await post('/videos',{videos:[video,{...video,videoId:'112234',title:'#3Danimation'},
    {...video,handle:'mixed',videoId:'112235'},{...video,videoId:'112236',style:'2D + 3d'}, {...standalone,style:'2D'}]});
  assert.equal(batch.saved,2);
  assert.equal(batch.skipped3D,2);
  assert.equal(batch.skippedUnclassified,1);
  assert.equal((await post('/videos',{videos:[standalone]})).saved,1);
  assert.match((await (await f.call('/viral/daily/tasks.list')).json()).learningRule,/混合/);
});

test('history rename preserves observations, separates science and accepts legacy imports',async t=>{
  const f=await setup(t);
  const old='深度科普 / 历史 / 故事纪实', name='历史与故事纪实';
  const insert=f.sqlite.prepare('INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,1)');
  const a={track:old,handle:'example',asOf:'2026-12-29',history:[{asOf:'2026-12-28',followers:11}]};
  const v={track:old,handle:'example',videoId:'12345678',samples:{'2026-12-29':{views:30}}};
  insert.run('benchmark-viral:'+old+':example',JSON.stringify(a));
  insert.run('benchmark-video:12345678',JSON.stringify(v));
  const migration=readFileSync(new URL('../migrations/0128_viral_history_science.sql',import.meta.url),'utf8');
  f.sqlite.exec(migration);
  f.sqlite.exec(migration);
  const read=async(path='/viral')=>(await f.call(path)).json();
  const first=await read();
  assert.deepEqual(first.trackNames,[name,'科普']);
  assert.equal(first.accounts[0].history[0].followers,11);
  assert.equal((await read('/viral/videos')).videos[0].track,name);
  await f.call('/viral','POST',{asOf:'2026-12-30',tracks:[{name:old,accounts:[{handle:'example'}]},{name:'深度科普',accounts:[{handle:'other'}]}]});
  const next=await read();
  assert.equal(next.accounts.length,2);
  assert.equal(next.accounts.find(r=>r.track===name).history.length,2);
  assert.equal(next.accounts.find(r=>r.track==='科普').handle,'other');
  await f.call('/viral/videos','POST',{asOf:'2026-12-30',videos:[{...v,views:42}]});
  const result=(await read('/viral/videos')).videos[0];
  assert.equal(result.growth,12);
  assert.equal(result.track,name);
  assert.ok((await read('/viral/daily/tasks.list')).trackNames.includes('科普'));
});

test('daily monitor accepts one Beijing claim, verifies coverage, scores and reports failures', async t=>{
  const f=await setup(t);
  let now=Date.parse('2026-12-31T00:59:00Z');
  t.mock.method(Date,'now',()=>now);
  const day='2026-12-31';
  const status=async()=> (await (await f.call('/viral/daily/tasks.list')).json()).task;
  const post=async(action,data={})=>(await f.call('/viral/daily/'+action,'POST',{day,...data})).json();
  assert.equal((await status()).state,'scheduled');
  await assert.rejects(post('tasks.claim'),/尚未到期/);
  now+=60000;
  const {token}=await post('tasks.claim');
  assert.ok(token);
  await assert.rejects(post('tasks.claim'),/已领取/);
  await assert.rejects(post('tasks.complete',{token:'wrong'}),/未领取/);
  await assert.rejects(post('tasks.complete',{token}),/未发现/);
  now+=7300000;
  assert.ok((await status()).warnings.length);
  await post('heartbeat',{token,note:'working'});
  assert.equal((await status()).warnings.length,0);
  const a={handle:'learn',followers:10000};
  await f.call('/viral','POST',{asOf:day,tracks:[{name:'Test',accounts:[a]}]});
  const v={track:'Test',handle:'learn',videoId:'1234567890123456789',publishedOn:'2026-12-30'};
  await f.call('/viral/videos','POST',{asOf:'2026-12-30',videos:[{...v,views:10000}]});
  await f.call('/viral/videos','POST',{asOf:day,videos:[{...v,views:1000000,likes:150000},{...v,videoId:'123456789',likes:200}]});
  const reviews=[{videoId:v.videoId,fit:15,reason:'Original animation'}];
  assert.equal((await post('tasks.complete',{token,reviews})).state,'done');
  const pool=await (await f.call('/viral/daily/opportunities.list')).json();
  assert.equal(pool.items[0].score,100);
  assert.equal(pool.items[0].delta,990000);
  assert.equal(pool.items[1].grade,'待核实');
  assert.ok((await status()).warnings.length);
  await assert.rejects(post('tasks.claim'),/已领取/);
  now+=86400000;
  const next={day:'2027-01-01'};
  assert.ok((await status()).warnings.length);
  const run=await post('tasks.claim',next);
  assert.equal(run.videos.length,2);
  await post('tasks.fail',{...next,token:run.token,note:'no login'});
  assert.equal((await status()).state,'failed');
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

  const body = {asOf:'2026-12-29', tracks:[{name:'Sports',accounts:[{handle:'@Example',status:'recent',views:2000000}]}]};
  const input = {module:'psychology',action:'benchmarks.viral.import', requestId:crypto.randomUUID(),params:{body}};
  const write = await apiCall('POST',input);
  assert.equal((await write.json()).saved, 1);
  assert.equal((await apiCall('POST',input)).status, 200);
  const read = await apiCall('POST',{module:'psychology',action:'benchmarks.viral.list'});
  assert.equal((await read.json()).accounts[0].handle,'example');
  const old = await f.call('/viral','POST',{...body,asOf:'2026-12-28'});
  assert.equal((await old.json()).skippedOlder,1);
  await assert.rejects(f.call('/viral','POST',{...body, tracks:[...body.tracks,...body.tracks]}),/重复账号/);
  await assert.rejects(f.call('/viral','POST',{...body, tracks:[{name:'Other',accounts:[{handle:'evil/abc'}]}]}),/用户名/);
  assert.equal((await (await f.call('/viral')).json()).accounts.length,1);

  const next = {asOf:'2026-12-30',tracks:[{name:'Sports',accounts:[{handle:'example',followers:3000}]}]};
  await f.call('/viral','POST',next);
  await f.call('/viral','POST',next);
  const updated = (await (await f.call('/viral')).json()).accounts[0];
  assert.equal(updated.history.length,1);
  assert.equal(updated.history[0].views,2000000);
  assert.equal(updated.history[0].asOf,body.asOf);
  const videos = (action,params) => apiCall('POST',{module:'psychology',action:'benchmarks.viral.videos.'+action,
    ...(action==='import'?{requestId:crypto.randomUUID()}:{}),params});
  const first = {track:'Sports',handle:'@example',videoId:'7723586853928045837',views:1000,likes:10};
  const second = {...first,videoId:'7723586853928045838'};
  const writeVideos = (asOf,items) => videos('import',{body:{asOf,videos:items}});
  assert.equal((await (await writeVideos('2026-12-29',[first,second])).json()).saved,2);
  await writeVideos('2026-12-29',[{...first,views:1200,title:'new',likes:undefined}]);
  await writeVideos('2026-12-28',[{...first,views:400,title:'old'}]);
  const list = await (await videos('list',{})).json();
  assert.equal(list.videos.length,2);
  assert.equal(list.videos[0].growth,800);
  assert.equal(list.videos[0].title,'new');
  assert.equal(list.videos[0].latest.likes,10);
  assert.equal(list.videos[1].growth,null);
  const detail = await (await videos('list',{query:{videoId:first.videoId}})).json();
  assert.deepEqual(detail.video.history.map(s=>s.views),[1200,400]);
  assert.equal(detail.video.url,'https://www.tiktok.com/@example/video/'+first.videoId);
  assert.equal((await writeVideos('2026-12-30',[first,first])).status,400);
  assert.equal((await writeVideos('2026-12-30',[first,{...second,views:-1}])).status,400);
  assert.equal((await writeVideos('2026-12-30',[{...first,videoId:123456789}])).status,400);
  assert.equal((await (await videos('list',{})).json()).videos[0].latest.asOf,'2026-12-29');
  assert.equal(f.sqlite.prepare('SELECT count(*) n FROM psychology_remake_tasks').get().n,0);
  assert.equal((await writeVideos('2026-12-30',[{...first,views:undefined,likes:50}])).status,200);
  const partial = (await (await videos('list',{})).json()).videos[0];
  assert.equal(partial.latest.likes,50);
  assert.equal(partial.growth,null);
  assert.equal((await writeVideos('2026-12-30',[{...first,views:undefined,likes:null}])).status,400);
  assert.equal((await writeVideos('2026-12-30',[{...first,coverUrl:'https://example.org/unsafe'}])).status,400);
  await writeVideos('2026-12-30',[{...first,views:1700,likes:undefined,publishedAt:'2026-12-28T23:00:00Z',coverUrl:'https://a.tiktokcdn.com/test.jpg'}]);
  const full = (await (await videos('list',{})).json()).videos[0];
  assert.equal(full.latest.likes,50);
  assert.equal(full.growth,500);
  assert.equal(full.publishedOn,'2026-12-29');
  const daily = await apiCall('POST',{module:'psychology',action:'monitor.tasks.list'});
  assert.ok((await daily.json()).task.day);
  const ideas = await apiCall('POST',{module:'psychology',action:'opportunities.list',params:{query:{top:1}}});
  assert.equal(ideas.status,200);
  const manage=(action,body)=>apiCall('POST',{module:'psychology',action:'benchmarks.viral.'+action,
    ...(body?{requestId:crypto.randomUUID(),params:{body}}:{})});
  const track={type:'track',track:'Sports'}, account={...track,type:'account',handle:'@Example'};
  const empty={type:'track',track:'Fitness'};
  assert.equal((await manage('create',empty)).status,200);
  assert.equal((await manage('create',empty)).status,409);
  assert.ok((await (await f.call('/viral')).json()).trackNames.includes('Fitness'));
  assert.equal((await manage('delete',account)).status,200);
  assert.equal((await (await f.call('/viral','POST',next)).json()).skippedDeleted,1);
  assert.equal((await (await writeVideos('2026-12-30',[first])).json()).skippedDeleted,1);
  assert.equal((await (await videos('list',{})).json()).videos.length,0);
  assert.equal((await manage('delete',track)).status,200);
  assert.equal((await manage('restore',account)).status,409);
  const trash=await (await manage('trash')).json();
  assert.ok(trash.items.find(r=>r.type==='account').blocked);
  assert.ok(!(await (await f.call('/viral/daily/tasks.list')).json()).trackNames.includes('Sports'));
  assert.equal((await manage('restore',track)).status,200);
  assert.equal((await (await f.call('/viral')).json()).accounts.length,0);
  assert.equal((await manage('restore',account)).status,200);
  assert.equal((await (await f.call('/viral')).json()).accounts[0].history.length,1);
  assert.equal((await (await videos('list',{})).json()).videos.length,2);
  const onlyVideos={type:'track',track:'Film'};
  await writeVideos('2026-12-30',[{...first,track:'Film',videoId:'123456789012'}]);
  assert.ok((await (await f.call('/viral')).json()).trackNames.includes('Film'));
  assert.equal((await (await manage('delete',onlyVideos)).json()).videos,1);
  assert.equal((await (await videos('list',{})).json()).videos.length,2);
  assert.equal((await (await writeVideos('2026-12-30',[{...first,videoId:'123456789012'}])).json()).skippedDeleted,1);
  assert.equal((await manage('restore',onlyVideos)).status,200);
  assert.equal((await (await videos('list',{})).json()).videos.length,3);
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

test('TikHub benchmark sync caches sec_uid, filters by views/duration, caps daily items, and deduplicates', async (t) => {
  const f = await setup(t);
  let secUidCalls = 0;
  let postsCalls = 0;
  f.env.TIKHUB_API_KEY = 'tikhub-mock-key';
  f.env.fetch = async (url) => {
    const u = String(url);
    if (u.includes('get_user_id_and_sec_user_id_by_username')) {
      secUidCalls += 1;
      return new Response(JSON.stringify({ code: 200, data: { sec_uid: 'MS4wLjAB_mock_sec_123' } }), { status: 200 });
    }
    if (u.includes('fetch_user_post_videos')) {
      postsCalls += 1;
      return new Response(JSON.stringify({
        code: 200,
        data: {
          aweme_list: [
            { aweme_id: '7001', desc: 'Viral Mystery 1', statistics: { play_count: 500000 }, video: { duration: 95000 }, author: { unique_id: 'mysteryhub' } },
            { aweme_id: '7002', desc: 'Too Short', statistics: { play_count: 800000 }, video: { duration: 25000 }, author: { unique_id: 'mysteryhub' } },
            { aweme_id: '7003', desc: 'Low Views', statistics: { play_count: 12000 }, video: { duration: 120000 }, author: { unique_id: 'mysteryhub' } },
            { aweme_id: '7004', create_time: Math.floor(Date.now()/1000)-3600, desc: 'Viral Mystery 2', statistics: { play_count: 220000 }, video: { duration: 130000 }, author: { unique_id: 'mysteryhub' } },
            { aweme_id: '7005', desc: 'Viral Mystery 3 (over cap)', statistics: { play_count: 150000 }, video: { duration: 110000 }, author: { unique_id: 'mysteryhub' } },
          ]
        }
      }), { status: 200 });
    }
    throw new Error('Unexpected fetch: ' + u);
  };

  const session = { user: { id: 'admin', username: 'admin', role: 'admin' } };
  const req = (path, method = 'GET', body) => handlePsychologyBenchmarks(
    new Request('https://factory.test/api/psychology-benchmarks' + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
    f.env,
    new URL('https://factory.test/api/psychology-benchmarks' + path),
    session
  );

  // Add benchmark account: minViews=100k, minDurationSec=60, maxDailyItems=2
  const createdAcc = await (await req('/accounts', 'POST', {
    platform: 'tiktok', handle: '@mysteryhub', importSource: 'track-2d', aspectRatio: '16:9',
    minViews: 100000, minDurationSec: 60, maxDailyItems: 2,
  })).json();
  assert.equal(createdAcc.ok, true);

  // First sync: resolves sec_uid once, fetches posts, enqueues top 2 (7001, 7004), skips 2 below threshold (7002, 7003)
  const sync1 = await (await req('/sync', 'POST', { importSource: 'track-2d' })).json();
  assert.equal(sync1.ok, true);
  assert.equal(sync1.scannedAccounts, 1);
  assert.equal(sync1.createdCount, 2);
  assert.equal(sync1.skippedThreshold, 2);
  assert.equal(secUidCalls, 1);
  assert.equal(postsCalls, 1);

  // Second sync: reuses cached sec_uid (secUidCalls stays 1!), deduplicates 7001 & 7004, picks up 7005!
  const sync2 = await (await req('/sync', 'POST', { importSource: 'track-2d' })).json();
  assert.equal(sync2.ok, true);
  assert.equal(sync2.createdCount, 1);
  assert.equal(sync2.duplicateCount, 2);
  assert.equal(secUidCalls, 1);
  assert.equal(postsCalls, 2);

  // Global automation switches default OFF; pausing a track skips it in bulk sync & claim
  const auto0 = await (await req('/automation')).json();
  assert.equal(auto0.automation.autoScanEnabled, false);
  assert.equal(auto0.automation.autoRemakeEnabled, false);
  const tr = await (await req('/tracks', 'POST', { name: '2D悬疑', id: 'track-2d' })).json();
  assert.equal(tr.track.enabled, true);
  await req('/tracks/track-2d', 'PATCH', { enabled: false });
  const syncPaused = await (await req('/sync', 'POST', {})).json();
  assert.equal(syncPaused.scannedAccounts, 0);
  const claimPaused = await (await req('/tasks/claim', 'POST', { workerId: 'local' })).json();
  assert.equal(claimPaused.task, null);
  await req('/viral','POST',{asOf:'2026-12-29',tracks:[{name:'Learning',accounts:[{handle:'learnabc',style:'2D'}]}]});
  for (let i=0;i<2;i++) await req('/viral/watch','POST',{handle:'learnabc',track:'Learning'});
  const check = await (await req('/sync','POST',{importSource:'viral-watch'})).json();
  assert.equal(check.scannedAccounts,1);
  assert.equal(check.createdCount,0);
  const watched = (await (await req('/viral')).json()).accounts[0].monitor;
  assert.equal(watched.watchOnly,true);
  assert.equal(watched.samples[0].views,220000);
});

test('1-to-1 target account binding, quick rebind with retire, fixed stylePreset catalog, and live sourceRouting', async (t) => {
  const f = await setup(t);
  const session = { user: { id: 'admin', username: 'admin', role: 'admin' } };
  const req = (path, method = 'GET', body) => handlePsychologyBenchmarks(
    new Request('https://factory.test/api/psychology-benchmarks' + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
    f.env,
    new URL('https://factory.test/api/psychology-benchmarks' + path),
    session
  );

  // Create 1-to-1 benchmark account bound to tk-old-1 with fixed character IP warm-chibi-1
  const created = await (await req('/accounts', 'POST', {
    platform: 'tiktok',
    handle: '@chibi_hit',
    importSource: 'track-2d-love',
    stylePreset: 'warm-chibi-1',
    targetAccountId: 'tk-old-1',
    aspectRatio: '9:16',
  })).json();
  assert.equal(created.ok, true);
  assert.equal(created.account.targetAccountId, 'tk-old-1');
  assert.equal(created.account.stylePreset, 'warm-chibi-1');
  assert.equal(created.account.minViews, 100000);

  // Enqueue + complete a task linked to vh-source-001
  const enq = await (await req('/tasks', 'POST', {
    benchmarkAccountId: created.account.id,
    videoUrl: 'https://www.tiktok.com/@chibi_hit/video/7999000000000000001',
  })).json();
  assert.equal(enq.createdCount, 1);
  const taskId = enq.tasks[0].id;
  await req(`/tasks/${taskId}/complete`, 'POST', { status: 'done', videoHitSourceId: 'vh-source-001', videoHitVersion: 1 });

  // Quick rebind to tk-new-2 and retire tk-old-1
  const rebound = await (await req(`/accounts/${created.account.id}`, 'PATCH', {
    targetAccountId: 'tk-new-2',
    retirePreviousAccount: true,
  })).json();
  assert.equal(rebound.account.targetAccountId, 'tk-new-2');

  // Verify overview & /tracks both expose live sourceRouting pointing to tk-new-2 + retired list + stylePresets
  const overview = await (await req('')).json();
  assert.ok(overview.stylePresets.some((p) => p.id === 'warm-chibi-1' && p.fixedCharacter === true));
  assert.deepEqual(overview.retiredAccountIds, ['tk-old-1']);
  assert.equal(overview.sourceRouting['vh-source-001'].targetAccountId, 'tk-new-2');
  assert.equal(overview.sourceRouting['vh-source-001'].stylePreset, 'warm-chibi-1');

  const tracksRes = await (await req('/tracks')).json();
  assert.equal(tracksRes.sourceRouting['vh-source-001'].targetAccountId, 'tk-new-2');
  assert.deepEqual(tracksRes.retiredAccountIds, ['tk-old-1']);

  // Verify once fetchMode + maxPages persists on account
  const onceAcc = await (await req('/accounts', 'POST', {
    platform: 'tiktok',
    handle: '@archive_viral',
    importSource: 'track-2d-love',
    stylePreset: 'warm-chibi-2',
    fetchMode: 'once',
    maxPages: 8,
    minViews: 200000,
    maxDailyItems: 25,
  })).json();
  assert.equal(onceAcc.account.fetchMode, 'once');
  assert.equal(onceAcc.account.maxPages, 8);
});
