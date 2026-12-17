import {fixture} from './psychology-cloud-test-fixture.js';
import {kvSet} from './kv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {studio,tickImages} from './ai-studio.js';
import {manage} from './ai-video.js';
import {handleVideoHitReady} from './psychology-video-hit-ready.js';
import {canAccessPath,publicSidebarModules} from './sidebar.js';
import {pageFileFor} from './pages.js';
const modules=['ai-accounts','ai-center','ai-queue','ai-image','ai-video','ai-results'];
const user={role:'admin',id:'admin',sidebarModules:[...modules,'psychology-video-hits','psychology-publish']};
test('AI routes are independent, admin only',()=>{
 assert.deepEqual(publicSidebarModules().filter(m=>m.group?.id==='ai-studio').map(m=>m.id),modules);
 for(const id of modules){
  assert.equal(pageFileFor('/'+id),'ai-video.html');
  assert.ok(canAccessPath(user,'/'+id));
  assert.ok(!canAccessPath({...user,role:'operator'},'/'+id));
 }
});
test('image queue, scoped selection and publishing prefill without external publication',async t=>{
 const {env,sqlite,requests}=await fixture(t),pending=[];
 sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
 await kvSet(env.DB,'remake-image-policy',{enabled:true,active:'system',batch:false,limit:5});
 env.GEMINI_IMAGE_API_KEY='example';
 const files=new Map();
 env.ARCHIVE={get:async k=>files.get(k)||null,put:async(k,body,opts)=>files.set(k,{body,...opts})};
 let calls=0;
 env.fetch=async(url)=>{
  if(String(url).includes('chat/completions'))return Response.json({choices:[{message:{content:JSON.stringify({title:'Title',caption:'Caption',prompts:['a','b']})}}]});
  calls++;
  const data=Buffer.from([255,216,255,...Array(24).fill(1),255,217]).toString('base64');
  return Response.json({candidates:[{content:{parts:[{inlineData:{data,mimeType:'image/jpeg'}}]}}]});
 };
 const url='https://factory.test/api/ai-studio';
 const post=async(b,u=user)=>(await studio(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}),env,u,{waitUntil:p=>pending.push(p)})).json();
 const plan=await post({action:'plan',topic:'test',count:2,kind:'图集',template:'遵循原选题',language:'英语'});
 const payload={action:'create',batch:crypto.randomUUID(),ratio:'9:16',...plan};
 await assert.rejects(post(payload,{...user,role:'operator'}));
 await post(payload);await Promise.all(pending);await post(payload);await tickImages(env);
 assert.equal(calls,2);
 const jobs=(await (await studio(new Request(url),env,user)).json()).jobs;
 assert.equal(jobs[0].state,'completed',jobs[0].note);
 const ids=jobs.map(j=>j.id).reverse();
 await assert.rejects(post({action:'album',ids:[crypto.randomUUID()]}));
 const album=await post({action:'album',ids});
 assert.deepEqual(await post({action:'album',ids}),album);
 const u=new URL('https://factory.test/api/psychology-video-hits/ready?sourceId='+album.source+'&version=1&revision=1&mediaType=photo');
 const out=await (await handleVideoHitReady(new Request(u),env,u,{user})).json();
 assert.equal(out.items.length,1);
 assert.equal(out.items[0].frames.length,2);
 assert.equal((await (await manage(new Request(url),env,user)).json()).jobs.length,0);
 assert.equal(requests.length,0);
});
