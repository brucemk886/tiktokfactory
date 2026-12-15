import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { generateMissingImage } from './remake-image.js';
import { kvSet } from './kv.js';
import { imageSettings } from './image-settings.js';

test('remake fallback is opt-in, same origin, scoped, capped and replay-safe',async t=>{
  const {env,sqlite}=await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run('["psychology-benchmarks"]');
  const user={id:'admin',role:'admin',sidebarModules:['psychology-benchmarks']};
  const url=new URL('https://factory.test/api/image-settings');
  let revision='';
  const config=async(body,origin=url.origin)=>{
    const response=await imageSettings(new Request(url,body?{
      method:'POST',headers:{origin},body:JSON.stringify({action:'policy',id:'system',revision,...body})}:{}),env,user);
    revision=(await response.clone().json()).revision;
    return response;
  };
  const objects=new Map();
  env.ARCHIVE={get:async key=>objects.get(key),put:async(key,body,meta)=>objects.set(key,{body,...meta})};
  let calls=0;
  env.GEMINI_API_KEY='test-only';
  env.fetch=async(address,init)=>{
    calls++;
    assert.equal(init.redirect,'manual');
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
  await assert.rejects(request({reason:'auto'}),{statusCode:403});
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
  assert.equal((await (await imageSettings(new Request(url),env,user)).json()).used,2);
});

test('admin keys are encrypted, masked and selected explicitly; deletion fails closed',async t=>{
  const {env,sqlite}=await fixture(t);
  env.IMAGE_KEY_MASTER=btoa('x'.repeat(32));
  env.GEMINI_API_KEY='system-key';
  const secret='mock-key-'+crypto.randomUUID();
  const url='https://factory.test/api/image-settings';
  let revision='';
  async function call(body,role='admin'){
    const req=new Request(url,body?{method:'POST',headers:{origin:'https://factory.test'},body:JSON.stringify({revision,...body})}:{});
    const value=await (await imageSettings(req,env,{role})).json();
    assert.ok(!JSON.stringify(value).includes(secret));
    if(value.revision) revision=value.revision;
    return value;
  }
  const {generationSettings}=await import('./image-settings.js');
  const {canAccessPath}=await import('./sidebar.js');
  const {pageFileFor}=await import('./pages.js');
  assert.equal(pageFileFor('/image-settings'),'image-settings.html');
  assert.equal(canAccessPath({role:'operator'},'/image-settings'),false);
  await assert.rejects(call(null,'operator'),{statusCode:403});
  const saved=await call({action:'saveKey',name:'Pro 01',key:secret});
  assert.equal(saved.enabled,false);
  assert.equal(saved.keys[0].suffix,secret.slice(-4));
  const id=saved.keys[0].id;
  assert.ok(!sqlite.prepare("SELECT value_json FROM factory_kv WHERE key='remake-image-policy'").get().value_json.includes(secret));
  await assert.rejects(call({action:'remove',id,revision:''}),{statusCode:409});
  env.fetch=async(url,init)=>{
    assert.equal(init.headers['x-goog-api-key'],secret);
    assert.equal(init.body,undefined);
    assert.ok(url.endsWith('/models/gemini-nano-banana-3'));
    return Response.json({});
  };
  await call({action:'test',id});
  await call({action:'policy',enabled:true,id,limit:4});
  assert.equal((await generationSettings(env)).key,secret);
  await call({action:'saveKey',id,name:'renamed',key:''});
  assert.equal((await generationSettings(env)).key,secret);
  const replaced=await call({action:'saveKey',id,name:'renamed',key:secret+'b'});
  assert.equal(replaced.enabled,false);
  await call({action:'policy',enabled:true,id,limit:4});
  assert.equal((await generationSettings(env)).key,secret+'b');
  const removed=await call({action:'remove',id});
  assert.equal(removed.active,'');
  assert.equal(removed.enabled,false);
  assert.equal((await generationSettings(env)).key,'');
  assert.equal(env.GEMINI_API_KEY,'system-key');
});

test('upgrade saved admin menus once and show AI image settings before Unified API',async t=>{
  const {sqlite}=await fixture(t);
  const {readFileSync}=await import('node:fs');
  const {toPublicUser}=await import('./auth.js');
  const {visibleSidebarModules}=await import('./sidebar.js');
  const migration=readFileSync(new URL('../migrations/0096_admin_image_settings.sql',import.meta.url),'utf8');
  for(const version of ['@sidebar:v1','@sidebar:v2']){
    for(const role of ['admin','operator']){
      const original=[version,'hub','factory-api','accounts'];
      sqlite.prepare("UPDATE factory_users SET role=?,sidebar_modules_json=? WHERE id='admin'").run(role,JSON.stringify(original));
      sqlite.exec(migration);
      sqlite.exec(migration);
      const row=sqlite.prepare("SELECT * FROM factory_users WHERE id='admin'").get();
      assert.deepEqual(JSON.parse(row.sidebar_modules_json),role==='admin'?[...original,'image-settings']:original);
      const ids=visibleSidebarModules(toPublicUser(row)).map(item=>item.id);
      if(role==='admin'){
        assert.ok(ids.includes('image-settings'));
        assert.equal(ids.indexOf('image-settings')+1,ids.indexOf('factory-api'));
      }else assert.ok(!ids.includes('image-settings'));
    }
  }
});

test('Symphony verifies and encrypts login, resumes and caches WebP, falls back only when authorized', async t=>{
  const {env,sqlite}=await fixture(t);
  env.IMAGE_KEY_MASTER=btoa('x'.repeat(32));
  const user={role:'admin',sidebarModules:['psychology-benchmarks']};
  const url='https://factory.test/api/image-settings';
  const cookie='sessionid=test-only-symphony';
  let revision='', creates=0, polls=0;
  async function save(action,body={}) {
    const result=await imageSettings(new Request(url,{method:'POST',headers:{origin:'https://factory.test'},
      body:JSON.stringify({action,revision,...body})}),env,user);
    const data=await result.json();
    assert.ok(!JSON.stringify(data).includes(cookie));
    revision=data.revision??revision;
    return data;
  }
  const {canvasDocument}=await import('./symphony-canvas.js');
  const enc=await import('lib0/encoding');
  const dec=await import('lib0/decoding');
  const projectID='7123456789123456789',room='project:'+projectID;
  let server,nodeID,attempt='sky';
  env.fetch=async (url,options)=>{
    if(typeof url==='string' && url.includes('collaboration?')){
      assert.equal(options.headers.Cookie,undefined);
      const ws=new EventTarget();
      ws.accept=ws.close=()=>{};
      ws.send=bytes=>{
        const reader=dec.createDecoder(bytes);
        assert.equal(dec.readVarString(reader),room);
        const type=dec.readVarUint(reader);
        let data;
        if(type===2){
          const reply=enc.createEncoder();
          enc.writeVarString(reply,room);
          enc.writeVarUint(reply,2);
          enc.writeVarUint(reply,2);
          data=enc.toUint8Array(reply);
        }else data=server.receive(bytes).reply;
        if(data) queueMicrotask(()=>ws.dispatchEvent(new MessageEvent('message',{data})));
      };
      return {webSocket:ws};
    }
    if(url.hostname==='test.tiktokcdn.com'){
      assert.equal(options.headers,undefined);
      return new Response('RIFF0000WEBP',{headers:{'content-type':'image/webp'}});
    }
    assert.equal(url.hostname,'ads.tiktok.com');
    assert.equal(options.headers.Cookie,cookie);
    if(url.pathname.endsWith('ClientGetUserInfo')) return Response.json({data:{userId:'1'}});
    if(url.pathname.endsWith('QueryUserCreditAccount'))return Response.json({credits:5});
    assert.equal(options.headers['Agw-Js-Conv'],'str');
    if(url.pathname.endsWith('CreateProject')){
      server=canvasDocument(room);
      return new Response('{"data":{"projectID":'+projectID+'}}');
    }
    if(url.pathname.endsWith('CreateCollaborationTicket'))return Response.json({ticket:'mock'});
    if(url.pathname.endsWith('SubmitExecution')){
      creates++;
      const body=JSON.parse(options.body);
      assert.equal(body.projectID,projectID);
      assert.equal(body.selectedNodeIDs.length,1);
      nodeID=body.selectedNodeIDs[0];
      const node=server.doc.getMap('canvas').get('nodes').get(nodeID);
      assert.equal(node.get('prompt').get('prompt').toString(),attempt);
      assert.deepEqual(JSON.parse(node.get('configJSON')),{aspectRatio:'16:9',capabilityType:1,generationMode:1,generationCount:1,model:'gemini'});
      assert.ok(sqlite.prepare("SELECT 1 FROM factory_kv WHERE key GLOB 'canvas-run:*'").get());
      return Response.json({accepted:true,executionRunID:'exec'});
    }
    if(url.pathname.endsWith('MGetProjectAssets')){
      assert.equal(url.searchParams.get('projectID'),projectID);
      if(++polls===1)return new Response(null,{status:503});
      return Response.json({assets:[{nodeID,assetType:1,nodeRunID:'run',assetID:'asset'}],pagination:{hasMore:false}});
    }
    assert.ok(url.pathname.endsWith('MGetCanvasAssets'));
    return Response.json({assets:[{asset:{assetID:'asset',sourceNodeRunID:'run',media:[
      {previewImageSrcSet:{webp:'https://test.tiktokcdn.com/a'}}
    ]}}]});
  };
  const objects=new Map();
  env.ARCHIVE={get:async key=>objects.get(key),put:async(key,body,meta)=>objects.set(key,{body,...meta})};
  await kvSet(env.DB,'psychology-benchmarks-automation',{autoRemakeEnabled:true});
  const request=(extra={})=>generateMissingImage(new Request(url,{method:'POST',body:JSON.stringify({
    task:'local-symphony',file:'x.png',prompt:'sky',ratio:'16:9',reason:'failed',...extra
  })}),env,user);
  const policy=await save('saveSymphony',{deviceId:'123456',cookie});
  assert.equal(policy.enabled,false);
  assert.ok(!sqlite.prepare("SELECT value_json FROM factory_kv WHERE key='remake-image-policy'").get().value_json.includes(cookie));
  await save('testSymphony',{id:policy.studios[0].id});
  await save('policy',{enabled:true,id:'symphony',limit:1});
  await assert.rejects(request({transparent:true}),{statusCode:422});
  await assert.rejects(request(),{statusCode:502});
  assert.equal((await request()).headers.get('content-type'),'image/webp');
  await request();
  await assert.rejects(request({file:'b.png'}),{statusCode:429});
  assert.equal(creates,1);
  assert.equal(polls,2);
  env.GEMINI_IMAGE_API_KEY='fake-only';
  await save('policy',{enabled:true,id:'symphony',fallback:'system',batch:false,limit:4});
  const calls=[];
  const studio=env.fetch;
  env.fetch=async(url,opts)=>{
    if(typeof url==='string' && !url.includes('collaboration?')){
      calls.push('gemini');
      assert.equal(opts.headers['x-goog-api-key'],'fake-only');
      return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'iVBORw0KGgo='}}]}}]});
    }
    if(url.pathname?.endsWith('CreateProject')){
      calls.push('studio');
      if(attempt.startsWith('blocked')) return Response.json({data:{status:'rejected'}});
      if(attempt.startsWith('offline')) return new Response(null,{status:503});
    }
    return studio(url,opts);
  };
  const auto=prompt=>{attempt=prompt;return request({reason:'auto',prompt});};
  await auto('new');
  assert.deepEqual(calls,['studio']);
  await request({reason:'invalid_image',prompt:'new'});
  await auto('new');
  assert.deepEqual(calls,['studio','gemini']);
  await auto('offline');
  await auto('offline');
  assert.deepEqual(calls,['studio','gemini','studio','gemini']);
  await assert.rejects(auto('blocked'),{statusCode:502});
  assert.equal(calls.at(-1),'studio');
  await auto('studio quota reached');
  assert.equal(calls.at(-1),'gemini');
  assert.equal((await save('removeSymphony',{id:policy.studios[0].id})).enabled,false);
  await assert.rejects(request({file:'c.png'}),{statusCode:403});
});

test('legacy Symphony migration, independent credentials, task assignment and resume safety',async t=>{
  const {env}=await fixture(t);
  env.IMAGE_KEY_MASTER=btoa('x'.repeat(32));
  env.fetch=async()=>Response.json({data:{userId:'mock'}});
  const {generationSettings}=await import('./image-settings.js');
  const user={role:'admin'};
  const first={deviceId:'123456',cookie:'sessionid=mock-one'};
  const second={deviceId:'234567',cookie:'sessionid=mock-two'};
  const legacy={id:'symphony'};
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('x'.repeat(32)),'AES-GCM',false,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('image-settings/v1/symphony')},key,new TextEncoder().encode(JSON.stringify(first)));
  legacy.iv=Buffer.from(iv).toString('base64');
  legacy.cipher=Buffer.from(cipher).toString('base64');
  await kvSet(env.DB,'remake-image-policy',{active:'symphony',enabled:true,symphony:legacy});
  let revision='';
  async function save(action,body={}) {
    const data=await (await imageSettings(new Request('https://factory.test/api/image-settings',{
      method:'POST',headers:{origin:'https://factory.test'},body:JSON.stringify({action,revision,...body})
    }),env,user)).json();
    revision=data.revision;
    assert.doesNotMatch(JSON.stringify(data),/sessionid|cipher|deviceId/);
    return data;
  }
  const state=await save('saveSymphony',{...second,name:'Studio 02'});
  assert.equal(state.enabled,true);
  assert.equal(state.studios.length,2);
  const id=state.studios[1].id;
  await assert.rejects(save('saveSymphony',{...second,name:'copy'}),/已存在/);
  await assert.rejects(save('removeSymphony'),/请选择/);
  const originalFetch=env.fetch;
  const creditRequest=slot=>imageSettings(new Request('https://factory.test/api/image-settings',{
    method:'POST',headers:{origin:'https://factory.test'},body:JSON.stringify({action:'studioCredits',id:slot,revision})
  }),env,user);
  env.fetch=async(url,opts)=>{
    assert.equal(opts.method,'GET');
    assert.equal(opts.redirect,'manual');
    assert.equal(url.pathname,'/CreativeOne/SymphonyPlatform/QueryUserCreditAccount');
    return Response.json(opts.headers.Cookie===first.cookie?{credits:0}:{data:{user_credit_account:{credits:'123.5'}}});
  };
  assert.equal((await (await creditRequest('symphony')).json()).balance,0);
  assert.equal((await (await creditRequest(id)).json()).balance,123.5);
  await assert.rejects(creditRequest('unknown'),{statusCode:400});
  env.fetch=async()=>Response.json({data:{credits:null}});
  await assert.rejects(creditRequest(id),/未返回可用积分/);
  env.fetch=originalFetch;
  const pool=await generationSettings(env);
  assert.deepEqual((await pool.selectStudio(0)).profile,first);
  const chosen=await pool.selectStudio(3);
  assert.deepEqual(chosen.profile,second);
  assert.deepEqual((await pool.selectStudio(0,chosen.version)).profile,second);
  await save('toggleSymphony',{id,enabled:false});
  const reduced=await generationSettings(env);
  assert.deepEqual((await reduced.selectStudio(3)).profile,first);
  await assert.rejects(reduced.selectStudio(3,chosen.version),{statusCode:409});
  await save('saveSymphony',{id,...second,name:'Updated',cookie:'sessionid=mock-three'});
  await save('toggleSymphony',{id,enabled:true});
  assert.equal((await (await generationSettings(env)).selectStudio(1)).profile.cookie,'sessionid=mock-three');
  assert.equal((await save('removeSymphony',{id})).enabled,true);
  assert.equal((await save('toggleSymphony',{id:'symphony',enabled:false})).enabled,false);
});

test('workerd accepts Symphony verification, generation and image download and blocks redirects',async()=>{
  const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
  const {build}=await import('esbuild');
  const {fileURLToPath}=await import('node:url');
  const source=(await build({entryPoints:[fileURLToPath(new URL('./symphony-image.js',import.meta.url))],
    bundle:true,format:'esm',write:false})).outputFiles[0].text;
  const script=source+`
    export default { async fetch() {
      const requests=[];
      const env={fetch:async(url,options)=>{
        const req=new Request(url,options);
        requests.push([req.redirect,req.headers.has('cookie')]);
        switch(requests.length) {
          case 1: return Response.json({data:{userId:'test'}});
          case 2: return Response.json({assets:[{assetType:1,nodeID:'n',nodeRunID:'r',assetID:'a'}],pagination:{hasMore:false}});
          case 3: return Response.json({assets:[{asset:{assetID:'a',sourceNodeRunID:'r',media:[{previewImageSrcSet:{webp:'https://test.tiktokcdn.com/a.webp'}}]}}]});
          case 4: return new Response('RIFF0000WEBP',{headers:{'content-type':'image/webp'}});
          default: return new Response(null,{status:302,headers:{location:'https://untrusted.example/'}});
        }
      }};
      const client=symphonyClient(env,{cookie:'sessionid=mock',deviceId:'123456'});
      await client.verify();
      const image=await client.generate('sky',{projectID:'p',nodeID:'n'});
      let failure='';
      try {await client.verify()} catch(error){failure=error.message}
      return Response.json({requests,failure,type:image.type});
    }}`;
  const options={modules:true,compatibilityDate:'2026-08-03',script};
  const mf=new Miniflare(convertV4MiniflareOptions?convertV4MiniflareOptions(options):options);
  try {
    const result=await (await mf.dispatchFetch('http://localhost')).json();
    assert.equal(result.type,'image/webp');
    assert.deepEqual(result.requests,[true,true,true,false,true].map(auth=>['manual',auth]));
    assert.match(result.failure,/302.*重定向/);
  } finally { await mf.dispose(); }
});

test('Symphony to Gemini Batch: time gate, one submission, mixed results, resume without real-time billing',async t=>{
  const {env,sqlite}=await fixture(t);
  const {tickImageBatches}=await import('./remake-batch.js');
  env.IMAGE_KEY_MASTER=btoa('x'.repeat(32));
  env.GEMINI_IMAGE_API_KEY='batch-test';
  const objects=new Map();
  env.ARCHIVE={get:async key=>objects.get(key),put:async(key,body,meta)=>objects.set(key,{body,...meta,json:async()=>JSON.parse(body)}),delete:async key=>objects.delete(key)};
  const user={role:'admin',sidebarModules:['psychology-benchmarks']};
  const url='https://factory.test/api/image-settings';
  let calls=0,entries,polls=0;
  env.fetch=async(address,init)=>{
    if(address.hostname==='ads.tiktok.com'){
      if(address.pathname.endsWith('ClientGetUserInfo')) return Response.json({data:{userId:'mock'}});
      return new Response(null,{status:503});
    }
    assert.equal(init.headers['x-goog-api-key'],'batch-test');
    if(init.method==='POST'){
      calls++;
      assert.match(address,/gemini-nano-banana-3:batchGenerateContent$/);
      entries=JSON.parse(init.body).batch.input_config.requests.requests;
      return Response.json({name:'batches/job-1'});
    }
    assert.match(address,/batches\/job-1$/);
    if(!polls++)return Response.json({metadata:{state:'BATCH_STATE_RUNNING'}});
    return Response.json({done:true,response:{output:{inlinedResponses:{inlinedResponses:entries.map(({metadata,request})=>
      request.contents[0].parts[0].text==='bad'?{metadata,error:{code:400}}:{metadata,response:{candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'iVBORw0KGgo='}}]}}]}}
    ).reverse()}}}});
  };
  const save=async body=>(await imageSettings(new Request(url,{method:'POST',headers:{origin:'https://factory.test'},body:JSON.stringify(body)}),env,user)).json();
  const profile=await save({action:'saveSymphony',cookie:'sessionid=mock',deviceId:'123456',revision:''});
  await save({action:'policy',enabled:true,batch:true,id:'symphony',fallback:'system',limit:100,revision:profile.revision});
  await kvSet(env.DB,'psychology-benchmarks-automation',{autoRemakeEnabled:true});
  const ask=prompt=>generateMissingImage(new Request(url,{method:'POST',body:JSON.stringify({
    reason:'auto',task:'local-week',file:prompt+'.png',prompt,ratio:'16:9'
  })}),env,user);
  for(const name of ['sky','bad','sky'])assert.equal((await ask(name)).status,202);
  await tickImageBatches(env);
  assert.equal(calls,0);
  sqlite.prepare("UPDATE remake_image_batches SET created=?").run(Date.now()-31*60000);
  await Promise.all([tickImageBatches(env),tickImageBatches(env)]);
  assert.equal(calls,1);
  assert.equal(entries.length,2);
  assert.equal(entries[0].request.generationConfig.imageConfig.imageSize,'1K');
  await tickImageBatches(env);
  await tickImageBatches(env);
  assert.equal((await ask('sky')).headers.get('content-type'),'image/png');
  assert.equal((await ask('bad')).status,409);
  assert.equal(calls,1);
});

test('canvas snapshot enforces one Nano Banana output in each factory ratio and rejects unrelated assets',async()=>{
  const {createSingleNode,readSingleNode,canvasDocument,singleOutput}=await import('./symphony-canvas.js');
  const projectID='7123456789123456789',nodeID='123456789012345678';
  for(const ratio of ['1:1','16:9','9:16']){
    const writer=canvasDocument(projectID),reader=canvasDocument(projectID);
    createSingleNode(writer.doc,projectID,nodeID,'sky',ratio);
    reader.receive(writer.receive(reader.request()).reply);
    const node=readSingleNode(reader.doc,projectID,nodeID);
    assert.equal(node.count,1);
    assert.equal(node.model,'gemini');
    assert.equal(node.ratio,ratio);
    const map=reader.doc.getMap('canvas').get('nodes').get(nodeID);
    map.set('configJSON',JSON.stringify({model:'gemini',aspectRatio:ratio,generationCount:4}));
    assert.throws(()=>readSingleNode(reader.doc,projectID,nodeID),/单图/);
    reader.doc.destroy();
    writer.doc.destroy();
  }
  const asset={nodeID,assetType:1,nodeRunID:'run',assetID:'a'};
  const api={get:async()=>({pagination:{hasMore:false},assets:[asset,asset]})};
  await assert.rejects(singleOutput(api,{projectID,nodeID}),/额外素材/);
  api.get=async()=>({pagination:{hasMore:false},assets:[asset]});
  api.post=async()=>({assets:[{asset:{assetID:'a',sourceNodeRunID:'other',media:[{}]}}]});
  assert.deepEqual((await singleOutput(api,{projectID,nodeID})).urls,[]);
  api.post=async()=>({assets:[{asset:{assetID:'a',sourceNodeRunID:'run',media:[{},{}]}}]});
  await assert.rejects(singleOutput(api,{projectID,nodeID}),/多份素材/);
});
