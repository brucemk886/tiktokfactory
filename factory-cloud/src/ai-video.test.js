import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './psychology-cloud-test-fixture.js';
import {manage,connector,tick} from './ai-video.js';
import {canAccessPath} from './sidebar.js';

const base='https://factory.test',admin={id:'admin',role:'admin',sidebarModules:['ai-video','ai-accounts','psychology-video-hits']};
async function init(t){
 const f=await fixture(t),{env,sqlite}=f,files=new Map(),pending=[];
 sqlite.prepare("UPDATE factory_users SET sidebar_modules_json=?").run(JSON.stringify(admin.sidebarModules));
 env.IMAGE_KEY_MASTER=Buffer.alloc(32,5).toString('base64');
 env.ARCHIVE={
  async put(key,data,opts){const bytes=await new Response(data).arrayBuffer();files.set(key,{bytes,...opts});return {size:bytes.byteLength};},
  async get(key){const v=files.get(key);return {...v,body:new Response(v.bytes).body,size:v.bytes.byteLength};},
  async delete(key){for(const k of [key].flat())files.delete(k);}
 };
 const post=async(b,user=admin)=>(await manage(new Request(base+'/api/ai-video',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}),env,user,{waitUntil:p=>pending.push(p)})).json();
 const call=async(token,path,method='POST',body)=>{const u=new URL(base+'/ai-muse/'+path);return (await connector(new Request(u,{method,headers:{authorization:'Bearer '+token,...(body?{'content-length':String(body.length)}:{})},body}),env,u)).json();};
 const job={action:'create',model:'muse',batch:crypto.randomUUID(),count:2,title:'Test',prompt:'Example',caption:'Caption',duration:30,ratio:'9:16',images:[]};
 return {...f,post,call,job,pending};
}
test('admin only, Muse claim, quota transfer, idempotent archive',async t=>{
 const {post,call,job,sqlite,env}=await init(t);
 assert.equal(canAccessPath({role:'user'},'/ai-video'),false);
 await assert.rejects(post(job,{role:'user'}),/管理员/);
 const a=await post({action:'add',model:'muse',name:'a'}),b=await post({action:'add',model:'muse',name:'b'});
 await assert.rejects(call('invalid','claim'),/未授权/);
 await assert.rejects(post({...job,duration:31}),/时长/);
 await post(job);await post(job);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM ai_video_jobs').get().n,2);
 const id=(await call(a.token,'claim')).task.task_id;
 assert.equal((await call(a.token,'claim')).task,null);
 await assert.rejects(call(b.token,'task?id='+id,'GET'),/不存在/);
 await call(a.token,'fail?reason=quota&id='+id);
 assert.equal((await call(a.token,'claim')).task,null);
 assert.equal((await call(b.token,'claim')).task.task_id,id);
 await call(b.token,'upload?id='+id,'PUT',Buffer.from('0000ftypisom00000000'));
 await assert.rejects(call(b.token,'fail?id='+id));
 for(let i=0;i<2;i++)assert.equal((await call(b.token,'complete?id='+id)).status,'completed');
 assert.equal(sqlite.prepare('SELECT video_asset_id FROM psychology_video_hit_versions').get().video_asset_id,id);
 await tick(env);
});
test('Seedance never resends uncertain submissions',async t=>{
 const {post,job,env,pending,sqlite}=await init(t);
 let creates=0;
 globalThis.fetch=async(url,opt)=>{if(opt.method==='POST'){creates++;throw Error('timeout');}return Response.json({code:0,data:{}});};
 await post({action:'add',name:'s',model:'seedance',ttoId:'123',accessToken:'example'});
 await post({...job,model:'seedance',duration:15,count:1});
 await Promise.all(pending);await tick(env);
 assert.equal(creates,1);
 assert.equal(sqlite.prepare('SELECT state FROM ai_video_jobs').get().state,'review');
});

test('Seedance reference URL limited to live job, import into video library',async t=>{
 const {post,job,env,pending,sqlite,requests}=await init(t);
 let image,creates=0;
 globalThis.fetch=async(url,opt)=>{
  if(url.hostname==='video.tiktokcdn.com')return new Response('0000ftypisom00000000',{headers:{'content-length':'20'}});
  if(opt.method==='POST'){
   creates++;image=JSON.parse(opt.body).content[1].image.url;
   return Response.json({code:0,data:{task_id:'remote'}});
  }
  return Response.json({code:0,data:{list:[{task_id:'remote',task_status:'SUCCEEDED',video:{video:'https://video.tiktokcdn.com/test'}}]}});
 };
 await post({action:'add',name:'s',model:'seedance',ttoId:'123',accessToken:'example'});
 await post({...job,model:'seedance',duration:15,count:1,images:['data:image/png;base64,iVBORw0KGgo=']});
 await Promise.all(pending);
 const read=()=>connector(new Request(image),env,new URL(image));
 assert.equal((await read()).headers.get('content-type'),'image/png');
 sqlite.exec('UPDATE ai_video_jobs SET updated=0');
 await tick(env);
 assert.equal(sqlite.prepare('SELECT state FROM ai_video_jobs').get().state,'completed');
 assert.equal(sqlite.prepare('SELECT import_source FROM psychology_video_hits').get().import_source,'ai-seedance');
 await assert.rejects(read(),/失效/);
 assert.equal(creates,1);assert.equal(requests.length,0);
});

test('Muse helper and installation guide match served setup',async()=>{
 const {setup}=await import('./ai-muse-setup.js');
 const {readFileSync}=await import('node:fs');
 for(const ext of ['md','py'])assert.ok(setup.includes(readFileSync(new URL('./ai-muse.'+ext,import.meta.url),'utf8').replaceAll('\r','')));
 assert.ok(!setup.includes('videogrow'));
});
