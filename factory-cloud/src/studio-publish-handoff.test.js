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

import { shorts, tickReels, reelFile } from './shorts.js';
import { input } from './psychology-cloud-test-fixture.js';
import { handlePsychologyAutoPublish } from './psychology-auto-publish.js';

test('approved vertical film creates all three tasks once and Reels uses an expiring single-file URL', async t => {
  const {env,sqlite,render,requests} = await sample(t);
  Object.assign(env,{INSTAGRAM_APP_ID:'mock',INSTAGRAM_APP_SECRET:'test',IMAGE_KEY_MASTER:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
    YOUTUBE_CLIENT_ID:'mock',YOUTUBE_CLIENT_SECRET:'test'});
  const headers = {origin,'content-type':'application/json'};
  const call = (b,u=user)=>shorts(new Request(origin+'/api/shorts',b?{method:'POST',headers,body:JSON.stringify(b)}:{}),env,u);
  await assert.rejects(call(null,{...user,role:'user'}),{statusCode:403});
  const auth = await (await call({action:'connect'})).json();
  const state = new URL(auth.url).searchParams.get('state');
  const previous = globalThis.fetch;
  let download, published=0;
  t.mock.method(globalThis,'fetch',async (address,opts)=>{
    const u = new URL(address);
    if(!u.hostname.endsWith('.instagram.com')) return previous(address,opts);
    if(u.pathname.endsWith('access_token'))return Response.json({access_token:'private-test',expires_in:5000000});
    if(u.pathname.endsWith('/me'))return Response.json({username:'tester',user_id:'123'});
    assert.equal(opts.headers.Authorization,'Bearer private-test');
    if(u.pathname.endsWith('/media')){download=opts.body.get('video_url');return Response.json({id:'456'});}
    if(u.pathname.endsWith('/456'))return Response.json({status_code:'FINISHED'});
    if(u.pathname.endsWith('/media_publish')){published++;if(published>1)throw Error('lost response');return Response.json({id:'789'});}
    throw Error('unexpected request');
  });
  const callback = () => shorts(new Request(origin+'/api/shorts/callback?code=mock&state='+state),env,user);
  assert.match((await callback()).headers.get('location'),/connected/);
  assert.match((await callback()).headers.get('location'),/failed/);
  assert.doesNotMatch(await (await call()).text(),/private-test|cipher/);
  sqlite.prepare("INSERT INTO yt_channels(owner,channel,title,cipher,iv) VALUES('admin','channel','Title','x','y')").run();
  sqlite.exec("UPDATE psychology_studio_renders SET duration_sec=25,ratio='9:16'");
  const body = input({sourceType:'video-hits',template:'selected-video',count:1,connectionIds:['a'],isAiGenerated:true,
    videoVersions:[{sourceId:render.videoSourceId,version:1,revision:1}],
    shorts:{approved:true,instagram:'123',caption:'Test',youtube:'channel',title:'Short',description:'Description',kids:false,synthetic:true}});
  const url = new URL(origin+'/api/psychology-auto-publish');
  const submit = ()=>handlePsychologyAutoPublish(new Request(url,{method:'POST',headers,body:JSON.stringify(body)}),env,url,{user});
  await assert.rejects(submit(),/审核/);
  sqlite.exec("UPDATE psychology_studio_renders SET review='approved'");
  body.shorts.youtube='other';
  await assert.rejects(submit(),/频道/);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM psychology_publish_items').get().n,0);
  body.shorts.youtube='channel';
  assert.equal((await submit()).status,202);
  assert.equal((await (await submit()).json()).duplicate,true);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM psychology_publish_items').get().n,1);
  assert.equal(sqlite.prepare('SELECT publish_at FROM yt_uploads').get().publish_at,body.scheduleAt*1000);
  assert.equal(sqlite.prepare('SELECT publish_at FROM ig_reels').get().publish_at,body.scheduleAt*1000);
  await tickReels(env);assert.equal(download,undefined);
  sqlite.exec('UPDATE ig_reels SET publish_at=1');
  await tickReels(env);
  assert.ok(download);
  const head=()=>reelFile(new Request(download,{method:'HEAD'}),env);
  assert.equal((await head()).status,200);
  sqlite.exec('UPDATE ig_reels SET updated=1');
  await tickReels(env);await tickReels(env);
  assert.equal(published,1);
  assert.equal((await head()).status,404);
  assert.equal((await (await call()).json()).jobs[0].state,'published');
  // Simulate a lost response after a publish request. The scheduler must not resubmit.
  sqlite.exec("UPDATE ig_reels SET state='ready',media=NULL,updated=1");
  await tickReels(env);await tickReels(env);
  assert.equal(published,2);
  assert.equal((await (await call()).json()).jobs[0].state,'unknown');
  await call({action:'disconnect',account:'123'});
  assert.equal((await (await call()).json()).accounts.length,0);
  assert.deepEqual(requests,[]);
});

test('delete only a finished owned studio film, protect active uploads and resume storage cleanup', async t => {
  const {env,sqlite,render} = await sample(t);
  const {removeFilm} = await import('./studio-films.js');
  const {listFilms} = await import('./studio-films.js');
  sqlite.exec("UPDATE psychology_studio_renders SET script_id='sc-test'");
  const remove = () => removeFilm(env,user.id,render.id);
  await assert.rejects(removeFilm(env,'other',render.id),{statusCode:404});
  sqlite.exec("INSERT INTO yt_channels(owner,channel,title,cipher,iv) VALUES('admin','yt','Title','x','y')");
  sqlite.prepare("INSERT INTO yt_uploads(id,owner,channel,asset,title,description,privacy,publish_at,kids,synthetic,created,updated) VALUES('job','admin','yt',?,'a','','private',0,0,0,0,0)").run(render.videoAssetId);
  await assert.rejects(remove(),{statusCode:409});
  sqlite.exec("UPDATE yt_uploads SET state='uploaded'");
  sqlite.prepare("INSERT INTO studio_comparisons(id,asset,source,lease,updated,state) VALUES(?,?,'m','test',1,'ready')").run(render.id,render.videoAssetId);
  env.ARCHIVE.delete=async()=>{throw Error('offline');};
  await assert.rejects(remove(),{statusCode:503});
  let keys;
  env.ARCHIVE.delete=async items=>{keys=items;};
  assert.equal((await remove()).status,200);
  assert.ok(keys[0].includes(render.videoAssetId));
  assert.ok(keys.includes('studio-comparisons/test.mp4'));
  assert.equal((await listFilms(env.DB,user.id,new URLSearchParams(),()=>({}))).total,0);
  assert.equal(sqlite.prepare('SELECT state FROM yt_uploads').get().state,'uploaded');
  assert.equal(sqlite.prepare('SELECT cleanup_state FROM psychology_video_assets').get().cleanup_state,'deleted');
  assert.equal((await remove()).status,200);
});
