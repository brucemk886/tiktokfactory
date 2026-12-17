import {createHash} from 'node:crypto';
import {json,readJson,sha256Hex} from './http.js';
import {crypt} from './image-settings.js';
import {official} from './ai-video-seedance.js';
import {setup} from './ai-muse-setup.js';
import {handleVideoHitVideos,VIDEO_HIT_VIDEO_MAX} from './psychology-video-hit-videos.js';
import {guard,videoHitUser} from './psychology-video-hits.js';
import {assetPin} from './psychology-video-hit-cleanup.js';

const host='https://factory.tiktokaitool.com';
const uuid=()=>crypto.randomUUID();
const sql=(db,q,...args)=>db.prepare(q).bind(...args);
const one=(db,...args)=>sql(db,...args).first();
const many=async(db,...args)=>(await sql(db,...args).all()).results;
const check=(ok,message='请求无效',statusCode=400)=>{if(!ok)throw Object.assign(Error(message),{statusCode});};
const busy="('submitting','processing','saving','review')";
const scope="owner IN (SELECT id FROM factory_users WHERE active=1 AND role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='psychology-video-hits'))";
const free="enabled=1 AND blocked<=? AND NOT EXISTS(SELECT 1 FROM ai_video_jobs j WHERE j.account=ai_video_accounts.id AND j.state IN "+busy+")";
const client=async(env,a)=>official(JSON.parse(await crypt(env,{...a,id:'ai-video:'+a.id})),fetch);

export async function manage(req,env,user,ctx){
 check(user?.role==='admin'&&user.sidebarModules?.includes('ai-video')&&user.sidebarModules.includes('psychology-video-hits'),'仅有素材库和 AI 视频创作权限的管理员可用',403);
 const db=env.DB,owner=user.id;
 if(req.method==='GET'){
  const accounts=await many(db,'SELECT id,name,model,enabled,blocked,seen FROM ai_video_accounts WHERE owner=? ORDER BY name',owner);
  const jobs=await many(db,"SELECT j.id,j.title,j.caption,j.prompt,j.batch,j.pos,j.model,j.state,j.duration,j.updated,j.created,CASE WHEN v.cleaned_at=0 AND v.enabled=1 THEN v.revision END revision,CASE WHEN j.stage IS NOT NULL AND j.state='processing' THEN '已上传，可重试入库' ELSE j.note END AS note,a.name FROM ai_video_jobs j LEFT JOIN ai_video_accounts a ON j.account=a.id LEFT JOIN psychology_video_hit_versions v ON v.video_asset_id=j.id AND v.version=1 AND v.source_id='vh-'||replace(j.id,'-','') WHERE j.owner=? ORDER BY j.created DESC,j.pos LIMIT 200",owner);
  return json({accounts,jobs});
 }
 check(req.method==='POST'&&req.headers.get('content-type')?.startsWith('application/json')&&(!req.headers.get('origin')||req.headers.get('origin')===new URL(req.url).origin)&&req.headers.get('sec-fetch-site')!=='cross-site','请求来源无效',403);
 const b=await readJson(req),{action,id,model}=b,now=Date.now();
 if(['toggle','add'].includes(action))check(user.sidebarModules.includes('ai-accounts'),'没有生成账号管理权限',403);
 if(action==='toggle'){
  const a=await one(db,'UPDATE ai_video_accounts SET enabled=?,blocked=0 WHERE id=? AND owner=? RETURNING id',b.enabled===true?1:0,id,owner);
  check(a);
  if(b.enabled===true)await sql(db,"UPDATE ai_video_jobs SET tried=replace(tried,?,'') WHERE owner=? AND state='queued' AND model='muse'",id+',',owner).run();
  return json({ok:true});
 }
 if(action==='cancel'||action==='close'){
  const state=action==='cancel'?'queued':'review';
  check(await one(db,"UPDATE ai_video_jobs SET state='cancelled',updated=?,note='已关闭' WHERE id=? AND owner=? AND state=? RETURNING id",now,id,owner,state),'任务状态已变化',409);
  return json({ok:true});
 }
 if(action==='archive'){
  const job=await one(db,"SELECT * FROM ai_video_jobs WHERE owner=? AND id=? AND state='processing' AND stage IS NOT NULL",owner,id);
  check(job);return finish(env,job);
 }
 check(['muse','seedance'].includes(model));
 if(action==='add'){
  const key=uuid(),name=String(b.name||'').trim();
  check(name&&name.length<=40,'请填写账号名称');
  let token='',data={},identity;
  if(model==='muse'){
   token=uuid()+uuid();identity=await sha256Hex(token);
  }else{
   const auth={ttoId:String(b.ttoId||'').trim(),accessToken:String(b.accessToken||'').trim()};
   await official(auth,fetch).verify();
   data=await crypt(env,{id:'ai-video:'+key},JSON.stringify(auth));
   identity=await sha256Hex('seedance:'+auth.ttoId);
  }
  check(await one(db,'INSERT OR IGNORE INTO ai_video_accounts(id,owner,model,name,identity,iv,cipher) VALUES(?,?,?,?,?,?,?) RETURNING id',key,owner,model,name,identity,data.iv||null,data.cipher||null),'账号或名称已存在',409);
  return json({id:key,token});
 }
 check(action==='create'&&/^[0-9a-f-]{36}$/.test(b.batch));
 const {count,duration,ratio,batch}=b;
 check(!b.prompts||(Array.isArray(b.prompts)&&b.prompts.length===count&&b.prompts.every(v=>typeof v==='string'&&v.trim()&&v.length<=3000)),'分镜与数量不一致');
 check(Number.isInteger(count)&&count>=1&&count<=10&&Number.isInteger(duration)&&duration>=4&&duration<=(model==='muse'?30:15),'数量或时长无效');
 check(['9:16','16:9','1:1'].includes(ratio));
 for(const [k,n] of [['title',120],['caption',2200],['prompt',3000]])check(typeof b[k]==='string'&&b[k].length<=n&&(k==='caption'||b[k].trim()),'标题或提示词缺失，或内容超长');
 if(await one(db,'SELECT id FROM ai_video_jobs WHERE owner=? AND batch=?',owner,batch))return json({ok:true});
 check(await one(db,'SELECT id FROM ai_video_accounts WHERE owner=? AND model=? AND enabled=1 AND blocked<=?',owner,model,now),'请先添加并启用可用账号');
 check(Array.isArray(b.images)&&b.images.length<=4,'最多 4 张参考图');
 const refs=[];
 for(const image of b.images){
  const match=/^data:(image\/(?:jpeg|png|webp));base64,/.exec(image);
  check(match&&image.length<5700000,'图片格式或大小无效');
  const bytes=Buffer.from(image.slice(match[0].length),'base64');
  const type=bytes[0]===255&&bytes[1]===216?'image/jpeg':bytes.toString('hex',0,8)==='89504e470d0a1a0a'?'image/png':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':'';
  check(type===match[1]&&bytes.length<=4194304,'请使用 4 MB 以内的 JPG、PNG 或 WebP');
  const key=uuid();
  await env.ARCHIVE.put('ai-video/ref/'+key,bytes,{httpMetadata:{contentType:type}});
  refs.push(key);
 }
 await db.batch(Array.from({length:count},(_,pos)=>sql(db,'INSERT INTO ai_video_jobs(id,owner,batch,pos,model,title,prompt,caption,duration,ratio,refs,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,batch,pos) DO NOTHING',uuid(),owner,batch,pos,model,b.title.trim(),(b.prompts?.[pos]||b.prompt).trim(),b.caption,duration,ratio,JSON.stringify(refs),now,now)));
 if(model==='seedance')ctx.waitUntil(tick(env));
 return json({ok:true});
}

export function claim(db,a){
 const now=Date.now();
 return one(db,`UPDATE ai_video_jobs SET state=?,account=?,updated=?,note='',tried=tried||?||','
 WHERE id=(SELECT id FROM ai_video_jobs WHERE owner=? AND model=? AND state='queued' AND (instr(tried,?)=0 OR (SELECT blocked FROM ai_video_accounts WHERE id=?) BETWEEN 1 AND ?) ORDER BY created,pos LIMIT 1)
 AND EXISTS(SELECT 1 FROM ai_video_accounts WHERE id=? AND ${scope} AND ${free}) RETURNING *`,a.model==='muse'?'processing':'submitting',a.id,now,a.id,a.owner,a.model,a.id,a.id,now,a.id,now);
}

async function picture(env,key){
 check(key,'参考图不存在',404);
 const obj=await env.ARCHIVE.get('ai-video/ref/'+key);
 check(obj,'参考图不存在',404);
 return new Response(obj.body,{headers:{'content-type':obj.httpMetadata.contentType,'cache-control':'no-store','x-content-type-options':'nosniff'}});
}

export async function connector(req,env,url){
 const db=env.DB,p=url.searchParams,id=p.get('id'),op=url.pathname.slice('/ai-muse/'.length);
 if(url.pathname.startsWith('/ai-video-ref/')){
  const [, ,job,key]=url.pathname.split('/');
  const j=await one(db,"SELECT refs FROM ai_video_jobs WHERE id=? AND model='seedance' AND state IN ('submitting','processing') AND "+scope,job);
  check(j&&JSON.parse(j.refs).includes(key),'链接已失效',404);
  return picture(env,key);
 }
 if(op==='setup')return new Response(setup,{headers:{'content-type':'text/plain;charset=utf-8'}});
 if(op==='status'){
  const a=await one(db,"SELECT * FROM ai_video_accounts WHERE id=? AND model='muse' AND "+scope+" AND "+free,p.get('device')||'',Date.now());
  return json({has_task:!!a&&!!await one(db,"SELECT id FROM ai_video_jobs WHERE owner=? AND model='muse' AND state='queued' AND (instr(tried,?)=0 OR ?>0)",a.owner,a.id,a.blocked)});
 }
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
 const a=token&&await one(db,"SELECT * FROM ai_video_accounts WHERE model='muse' AND identity=? AND "+scope,await sha256Hex(token));
 check(a,'设备未授权',401);
 if(op==='verify'){
  await sql(db,'UPDATE ai_video_accounts SET seen=? WHERE id=?',Date.now(),a.id).run();
  return json({device:a.id});
 }
 if(op==='claim'&&req.method==='POST'){
  const j=await claim(db,a);
  return json({task:j?{task_id:j.id,prompt:j.prompt,duration:j.duration,aspect_ratio:j.ratio,count:JSON.parse(j.refs).length}:null});
 }
 const j=id&&await one(db,'SELECT * FROM ai_video_jobs WHERE id=? AND account=?',id,a.id);
 check(j,'任务不存在',404);
 if(op==='task'||(op==='complete'&&j.state==='completed'))return json({status:j.state,uploaded:!!j.stage||j.state==='completed'});
 check(j.state==='processing','任务状态已改变',409);
 if(op==='reference')return picture(env,JSON.parse(j.refs)[Number(p.get('index'))]);
 if(op==='upload'&&req.method==='PUT'){
  await stage(env,j,req);return json({uploaded:true});
 }
 check(req.method==='POST');
 if(op==='complete')return finish(env,j);
 check(op==='fail'&&!j.stage);
 const reason=p.get('reason'),reset=Number(p.get('reset'))*1000,now=Date.now();
 const move=['quota','not_generated'].includes(reason);
 const until=Number.isSafeInteger(reset)&&reset>now?reset:now+600000;
 const wait=reason==='quota'&&!(reset>now)?Number.MAX_SAFE_INTEGER:until;
 await db.batch([
  sql(db,`UPDATE ai_video_jobs SET state=?,note=?,updated=?,account=CASE WHEN ? THEN NULL ELSE account END WHERE id=? AND account=? AND state='processing' AND stage IS NULL`,move?'queued':'failed',move?'等待其他设备接单':'设备报告生成失败',now,Number(move),id,a.id),guard(db),
  ...(move?[sql(db,'UPDATE ai_video_accounts SET blocked=? WHERE id=?',wait,a.id)]:[])
 ]);
 return json({ok:true});
}

async function stage(env,j,res){
 const n=Number(res.headers.get('content-length'));
 check(!j.stage&&res.body&&n>=12&&n<=VIDEO_HIT_VIDEO_MAX,'成片须有确定大小且不超过 95 MB');
 const key='ai-video/stage/'+uuid();
 const magic=await env.ARCHIVE.put(key,res.body);
 if(magic.size!==n||!await one(env.DB,"UPDATE ai_video_jobs SET stage=?,updated=? WHERE id=? AND state='processing' AND account=? AND stage IS NULL RETURNING id",key,Date.now(),j.id,j.account)){
  await env.ARCHIVE.delete(key);check(false,'上传冲突',409);
 }
 j.stage=key;
}

async function finish(env,j){
 const db=env.DB,id=j.id,stamp=Date.now();
 check(j.stage&&await one(db,"UPDATE ai_video_jobs SET state='saving',updated=? WHERE id=? AND state='processing' AND stage=? RETURNING id",stamp,id,j.stage),'尚未上传或正在保存',409);
 try{
  const user=await videoHitUser(db,{id:j.owner});
  check(user.role==='admin');
  const file=await env.ARCHIVE.get(j.stage),hash=createHash('sha256');
  for await(const chunk of file.body)hash.update(chunk);
  const url=new URL(host+'/api/psychology-video-hits/videos/'+id);
  const put=new Request(url,{method:'PUT',body:(await env.ARCHIVE.get(j.stage)).body,duplex:'half',headers:{
   'Content-Type':'video/mp4','X-File-Size':String(file.size),'X-File-Name':'ai-'+id+'.mp4','X-Content-SHA256':hash.digest('hex')
  }});
  check((await handleVideoHitVideos(put,env,url,{user})).ok);
  const source='vh-'+id.replaceAll('-','');
  await db.batch([
   sql(db,"UPDATE ai_video_jobs SET state='completed',note='',updated=?,stage=NULL WHERE id=? AND state='saving' AND updated=?",Date.now(),id,stamp),guard(db),
   sql(db,'INSERT INTO psychology_video_hits(id,owner_id,external_id,video_url,title,caption,script,video_data_json,created_at,updated_at,import_source) VALUES(?,?,?,?,?,?,?,?,?,?,?)',source,user.id,id,url.href+'/file',j.title,j.caption,'','{}',stamp,stamp,'ai-'+j.model),
   sql(db,"INSERT INTO psychology_video_hit_versions(source_id,version,name,title,caption,script,enabled,input_mode,video_asset_id,created_at,updated_at) VALUES(?,1,'成片版本 1',?,?,'',1,'video',?,?,?)",source,j.title,j.caption,id,stamp,stamp),
   ...assetPin(db,user,id,'video')
  ]);
 }catch{
  await sql(db,"UPDATE ai_video_jobs SET state='processing',note='入库失败，请重试入库',updated=? WHERE id=? AND state='saving' AND updated=?",Date.now(),id,stamp).run();
  check(false,'入库失败，请重试入库',503);
 }
 await env.ARCHIVE.delete(j.stage).catch(()=>{});
 return json({status:'completed'});
}

async function dispatch(env,a){
 const db=env.DB,api=await client(env,a);
 const j=await claim(db,a);
 if(!j)return;
 try{
  const images=JSON.parse(j.refs).map(k=>host+'/ai-video-ref/'+j.id+'/'+k);
  const remote=await api.create({type:images.length?'R2V':'T2V',images,videos:[],prompt:j.ratio+' '+j.prompt,duration:j.duration});
  await sql(db,"UPDATE ai_video_jobs SET remote=?,state='processing',updated=? WHERE id=? AND state='submitting'",remote,Date.now(),j.id).run();
 }catch{
  await sql(db,"UPDATE ai_video_jobs SET state='review',note='请核对平台受理记录与额度，未重发' WHERE id=? AND state='submitting'",j.id).run();
 }
}

async function sync(env,j){
 const db=env.DB;
 if(!await one(db,"UPDATE ai_video_jobs SET updated=? WHERE id=? AND state='processing' AND updated=? RETURNING id",Date.now(),j.id,j.updated))return;
 try{
  if(j.stage)return await finish(env,j);
  const a=await one(db,'SELECT * FROM ai_video_accounts WHERE id=?',j.account);
  const result=await (await client(env,a)).query(j.remote);
  if(result.status==='failed')return await sql(db,"UPDATE ai_video_jobs SET state='failed',note='平台生成失败' WHERE id=? AND state='processing'",j.id).run();
  if(result.status!=='completed')return;
  const url=new URL(result.url);
  check(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&/[.](tiktokcdn(-us|-eu)?|tiktok|tiktokv|byteoversea|byteimg|ibyteimg|ibytedtos|bytepluscdn|bytedance|ttwstatic)[.]com$/.test(url.hostname));
  const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(90000)});
  check(res.ok);
  await stage(env,j,res);
  await finish(env,j);
 }catch{
  await sql(db,"UPDATE ai_video_jobs SET note='同步异常，将重查原任务' WHERE id=? AND state='processing' AND stage IS NULL",j.id).run();
 }
}

export async function tick(env){
 const db=env.DB,now=Date.now();
 await sql(db,"UPDATE ai_video_jobs SET state='review',note='提交状态未知，请核对平台记录' WHERE state='submitting' AND updated<?",now-300000).run();
 await sql(db,"UPDATE ai_video_jobs SET state='processing',note='入库中断，请重试入库' WHERE state='saving' AND updated<?",now-600000).run();
 const jobs=await many(db,"SELECT * FROM ai_video_jobs WHERE state='processing' AND model='seedance' AND updated<? AND "+scope+" ORDER BY updated LIMIT 3",now-45000);
 const accounts=await many(db,"SELECT * FROM ai_video_accounts WHERE model='seedance' AND "+scope+" AND "+free+" AND EXISTS(SELECT 1 FROM ai_video_jobs j WHERE j.owner=ai_video_accounts.owner AND j.model='seedance' AND j.state='queued') LIMIT 3",now);
 await Promise.allSettled([...jobs.map(j=>sync(env,j)),...accounts.map(a=>dispatch(env,a))]);
 const done=await many(db,"SELECT id,refs FROM ai_video_jobs j WHERE refs!='[]' AND state IN ('cancelled','completed','failed') AND NOT EXISTS(SELECT 1 FROM ai_video_jobs k WHERE k.owner=j.owner AND k.batch=j.batch AND k.state NOT IN ('cancelled','completed','failed')) LIMIT 10");
 for(const j of done){
  await env.ARCHIVE.delete(JSON.parse(j.refs).map(k=>'ai-video/ref/'+k));
  await sql(db,"UPDATE ai_video_jobs SET refs='[]' WHERE id=?",j.id).run();
 }
}
