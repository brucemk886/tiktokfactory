import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { generateMissingImage, imagePolicy } from './remake-image.js';
import { kvSet } from './kv.js';
import { handlePsychologyBenchmarks } from './psychology-benchmarks.js';

test('remake fallback is opt-in, same origin, scoped, capped and replay-safe',async t=>{
  const {env,sqlite}=await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run('["psychology-benchmarks"]');
  const user={id:'admin',role:'admin',sidebarModules:['psychology-benchmarks']};
  const url=new URL('https://factory.test/api/psychology-benchmarks/image-policy');
  const config=(body,origin=url.origin)=>handlePsychologyBenchmarks(new Request(url,body?{
    method:'PATCH',headers:{origin},body:JSON.stringify(body)}:{}),env,url,{user});
  const objects=new Map();
  env.ARCHIVE={get:async key=>objects.get(key),put:async(key,body,meta)=>objects.set(key,{body,...meta})};
  let calls=0;
  env.GEMINI_API_KEY='test-only';
  env.fetch=async(address,init)=>{
    calls++;
    assert.match(address,/gemini-nano-banana-3:generateContent$/);
    assert.equal(JSON.parse(init.body).generationConfig.imageConfig.imageSize,'1K');
    return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'iVBORw0KGgo='}}]}}]});
  };
  const request=(extra={},actor=user)=>generateMissingImage(new Request(url,{method:'POST',body:JSON.stringify({
    task:'local-abc',file:'a.png',prompt:'sky',ratio:'16:9',reason:'verification',...extra
  })}),env,actor);
  assert.equal((await (await config()).json()).enabled,false);
  await assert.rejects(request(),{statusCode:403});
  await assert.rejects(config({enabled:true,limit:1},'https://elsewhere.test'),{statusCode:403});
  await assert.rejects(config({enabled:true,limit:0}),{statusCode:400});
  await config({enabled:true,limit:1});
  await assert.rejects(request(),{statusCode:403});
  await kvSet(env.DB,'psychology-benchmarks-automation',{autoRemakeEnabled:true});
  await assert.rejects(request({reason:'success'}),{statusCode:400});
  await assert.rejects(request({}, {...user,role:'operator'}),{statusCode:403});
  assert.equal(calls,0);
  const first=await request();
  assert.equal(first.headers.get('content-type'),'image/png');
  assert.deepEqual(await first.arrayBuffer(),await (await request()).arrayBuffer());
  await assert.rejects(request({file:'b.png'}),{statusCode:429});
  assert.equal(calls,1);
  assert.equal((await (await config()).json()).used,1);
  await config({enabled:true,limit:3});
  env.fetch=async()=>new Response('private error',{status:503});
  await assert.rejects(request({file:'b.png'}),/HTTP 503/);
  await assert.rejects(request({file:'b.png'}),{statusCode:409});
  await config({enabled:false,limit:3});
  await assert.rejects(request({file:'c.png'}),{statusCode:403});
  assert.equal((await (await imagePolicy(new Request(url),env)).json()).used,2);
});
