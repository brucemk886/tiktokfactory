import { studio } from './ai-studio.js';
import { kvSet } from './kv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import {
  handleStudioVariantImages, isStudioImageUrl, prepareStudioImages, prepareStudioPayload,
} from './studio-variant-images.js';

const user = {id:'admin',role:'admin',sidebarModules:['psychology-studio','psychology-video-hits','ai-image']};
const call = (env,url,init={},actor=user) => {
  const target = new URL(url, 'https://factory.test');
  return handleStudioVariantImages(new Request(target,init),env,target,actor ? {user:actor} : null);
};
const folder = '/api/psychology-studio/card-images/';
const builtin = 'https://deeppersonaai.com/cards/love-spark.webp';

test('studio renders only verified cards and approved static assets',async()=>{
  assert.ok(isStudioImageUrl(builtin));
  for (const url of ['//other/path','https://deeppersonaai.com/cards/../admin.webp',
    'https://deeppersonaai.com/cards/file.webp?q=1','http://localhost/p.png','/api/psychology-video-hits/assets/x/file']) {
    assert.ok(!isStudioImageUrl(url));
    await assert.rejects(prepareStudioImages({},user.id,[{imageUrl:url}]),/重选|上传/);
  }
  assert.deepEqual(await prepareStudioImages({},user.id,[{imageUrl:builtin}]), [{imageUrl:builtin}]);
});

test('upload, personal gallery, authenticated worker delivery and cleanup safety',async t=>{
  const {env,sqlite,requests}=await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const files = new Map();
  env.ARCHIVE = {put:async(k,b)=>files.set(k,{body:b}), get:async k=>files.get(k)};
  const id = crypto.randomUUID();
  const body = new Uint8Array([255,216,255,...Array(256).fill(1),255,217]);
  const put = {method:'PUT',body,headers:{'content-type':'image/jpeg'}};
  assert.equal((await call(env,folder+id,put,null)).status,401);
  assert.equal((await call(env,folder+id,put,{...user,role:'operator'})).status,403);
  await assert.rejects(call(env,folder+id,{...put,headers:{...put.headers,origin:'https://other.test'}}),/跨站/);
  const {previewUrl} = await (await call(env,folder+id,put)).json();
  assert.ok(isStudioImageUrl(previewUrl));
  const {jobs} = await (await call(env,folder+'library')).json();
  assert.equal(jobs[0].id,id);
  assert.equal(jobs[0].state,'completed');
  assert.equal((await (await call(env,folder+'library',{}, {...user,id:'other'})).json()).jobs.length,0);
  const card = {imageUrl:previewUrl};
  await assert.rejects(prepareStudioImages(env,'other',[card]),/无权/);
  const copy = await prepareStudioPayload(env,user.id,{topic:{options:[card]},beats:[{...card}]});
  const url = copy.topic.options[0].imageUrl;
  assert.equal(copy.beats[0].imageUrl,url);
  assert.equal(previewUrl,card.imageUrl);
  assert.ok(!url.includes(env.WORKER_TOKEN));
  const image = await call(env,url,{},null);
  assert.equal(image.headers.get('content-type'),'image/jpeg');
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()),body);
  assert.equal((await call(env,url+'bad',{},null)).status,401);
  assert.equal((await call(env,url.replace(id,crypto.randomUUID()),{},null)).status,401);
  assert.equal((await call(env,url.replace(/expires=\d+/,'expires=1'),{},null)).status,401);
  sqlite.prepare("UPDATE psychology_video_hit_assets SET cleanup_state='deleted' WHERE id=?").run(id);
  assert.equal((await call(env,url,{},null)).status,404);
  assert.equal(requests.length,0);
});

test('AI batch stays ordered through the existing queue and subsequent signed reads, without repeat charges', async t=>{
  const {env,sqlite,requests}=await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  await kvSet(env.DB,'remake-image-policy',{enabled:true,active:'system',batch:false,limit:10});
  env.GEMINI_IMAGE_API_KEY='test-only';
  const files=new Map(), pending=[];
  env.ARCHIVE={get:async k=>files.get(k),put:async(k,body)=>files.set(k,{body})};
  let calls=0;
  env.fetch=async()=>{
    calls++;
    const data=Buffer.from([255,216,255,...Array(300).fill(1),255,217]).toString('base64');
    return Response.json({candidates:[{content:{parts:[{inlineData:{data,mimeType:'image/jpeg'}}]}}]});
  };
  const batch=crypto.randomUUID(), prompts=['rainy evening','an open door'];
  const send=()=>studio(new Request('https://factory.test/api/ai-studio',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'create',batch,title:'Card',ratio:'1:1',prompts,caption:''})
  }),env,user,{waitUntil:promise=>pending.push(promise)});
  await send();
  await Promise.all(pending);
  await send();
  assert.equal(calls,2);
  const {jobs}=await (await call(env,folder+'library?batch='+batch)).json();
  assert.deepEqual(jobs.map(j=>j.prompt),prompts);
  assert.ok(jobs.every(j=>j.state==='completed'));
  const signed=await prepareStudioImages(env,user.id,jobs.map(j=>({imageUrl:'/api/psychology-video-hits/assets/'+j.id+'/file'})));
  for (const card of signed) assert.equal((await call(env,card.imageUrl,{},null)).status,200);
  assert.equal(requests.length,0);
});
