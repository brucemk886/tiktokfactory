import {hitAdmin,hitAssetScope} from './psychology-video-hit-access.js';
import {hasPsychologyModule} from './psychology-permissions.js';
import {assetPin,sourceVersionBlocked} from './psychology-video-hit-cleanup.js';
import {readyVideo} from './psychology-video-hit-videos.js';
import {json,sha256Hex} from './http.js';
import {toPublicUser} from './auth.js';
import {readManagementBody} from './psychology-management-api.js';
import {UUID,fail,importSource,sourceInput,versionInput,framesInput,completeVersion,versionNumber} from '../../scripts/psychology-video-hit-contract.js';
export const VIDEO_HITS_BASE='/api/psychology-video-hits';
const parse=value=>JSON.parse(value||'{}');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export async function videoHitUser(db,actor){
 const row=actor?.id&&await db.prepare('SELECT * FROM factory_users WHERE id=? AND active=1').bind(actor.id).first();
 const user=row&&toPublicUser(row);
 if(!hasPsychologyModule(user,'psychology-video-hits'))fail('没有心理学视频爆款权限。',403);
 return user;
}
export async function sourceRow(db,id,user){
 const row=await db.prepare('SELECT h.*,(SELECT username FROM factory_users WHERE id=h.owner_id) owner_username FROM psychology_video_hits h WHERE h.id=? AND (h.owner_id=? OR ?=1)').bind(id,user.id,hitAdmin(user)).first();
 if(!row)fail('视频爆款不存在或无权访问。',404);return row;
}
export async function versionRow(db,id,version,user){
 await sourceRow(db,id,user);
 const row=await db.prepare('SELECT * FROM psychology_video_hit_versions WHERE source_id=? AND version=?').bind(id,version).first();
 if(!row)fail('二创版本不存在。',404);return row;
}
export function publicSource(row){return {id:row.id,ownerId:row.owner_id,ownerUsername:row.owner_username||'',externalId:row.external_id,importSource:row.import_source,videoUrl:row.video_url,title:row.title,caption:row.caption,script:row.script,videoData:parse(row.video_data_json),revision:row.revision,archivedAt:row.archived_at||0,originalsCleanedAt:row.originals_cleaned_at||0,createdAt:row.created_at,updatedAt:row.updated_at};}
export function publicVersion(row){return {version:row.version,name:row.name,title:row.title,caption:row.caption,script:row.script,enabled:Boolean(row.enabled),inputMode:row.input_mode||'frames',videoAssetId:row.video_asset_id||'',videoPreviewUrl:row.video_asset_id&&!row.cleaned_at?VIDEO_HITS_BASE+'/videos/'+row.video_asset_id+'/file':'',renderState:row.render_state||'',publishState:row.publish_state||'',publishedAt:row.published_at||0,cleanedAt:row.cleaned_at||0,cleanedFrameCount:row.cleaned_frame_count||0,publishedUrl:row.published_url||'',renderJobId:row.render_job_id||'',renderRevision:row.render_revision||0,renderSourceRevision:row.render_source_revision||0,publishItemId:row.publish_item_id||'',revision:row.revision,createdAt:row.created_at,updatedAt:row.updated_at};}
export function publicFrame(row){return {index:row.frame_index,assetId:row.asset_id,imageUrl:row.image_url,text:row.text,durationSeconds:row.duration_seconds,previewUrl:row.asset_id?VIDEO_HITS_BASE+'/assets/'+row.asset_id+'/file':row.image_url};}
export async function allFrames(db,id,version){return (await db.prepare('SELECT * FROM psychology_video_hit_frames WHERE source_id=? AND version=? ORDER BY frame_index').bind(id,version).all()).results.map(publicFrame);}
export async function assertAssets(db,user,frames){
 const ids=[...new Set(frames.map(f=>f.assetId).filter(Boolean))];if(!ids.length)return;
 const access=hitAssetScope(user,'image');
 const rows=await db.prepare('SELECT a.id,a.cleanup_state FROM psychology_video_hit_assets a WHERE '+access.sql+' AND a.id IN (SELECT value FROM json_each(?))').bind(...access.args,JSON.stringify(ids)).all();
 if(rows.results.length!==ids.length)fail('图片素材不存在或不属于当前账号。',403);if(rows.results.some(r=>r.cleanup_state!=='active'))fail('图片已清理或正在清理，请传入新素材。',410);
}
export function guard(db){return db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=1 THEN 1 ELSE 0 END WHERE id=1');}
export async function mutation(db,user,body,action,build){
 if(!UUID.test(body.requestId||''))fail('写入必须提供 UUID requestId。');
 const digest=await sha256Hex(JSON.stringify(canonical({action,body})));
 const replay=async()=>{const r=await db.prepare('SELECT * FROM psychology_video_hit_requests WHERE owner_id=? AND request_id=?').bind(user.id,body.requestId).first();if(r&&r.digest!==digest)fail('requestId 已用于其他输入。',409);return r&&json(parse(r.response_json),200,{'X-Idempotent-Replay':'true'});};
 const saved=await replay();if(saved)return saved;
 const {statements,result}=await build();
 statements.push(db.prepare('INSERT INTO psychology_video_hit_requests(owner_id,request_id,digest,response_json,created_at) VALUES(?,?,?,?,?)').bind(user.id,body.requestId,digest,JSON.stringify(result),Date.now()));
 try{await db.batch(statements);}catch(error){const saved=await replay();if(saved)return saved;if(/video_hit_active_limit/.test(error.message))fail('该来源已有20个未清理版本，请等待已发布二创清理后再新增。',409);if(/UNIQUE constraint/i.test(error.message)&&/psychology_video_hits.import_source/.test(error.message))fail('该创建用户在这个导入来源下已存在相同来源编号，请使用已有记录追加二创；不同智能体请填写不同 importSource。',409);if(/CHECK constraint|UNIQUE constraint/i.test(error.message))fail('数据已变化，请重新读取 revision 后使用新 requestId。',409);throw error;}
 return json(result);
}
const revision=(input,row)=>{if(!Number.isInteger(input.revision)||input.revision!==row.revision)fail('revision 已变化，请重新读取。',409);};
export async function handleVideoHits(request,env,url,session){
 if(!url.pathname.startsWith(VIDEO_HITS_BASE))return null;
 const user=await videoHitUser(env.DB,session?.user);
 if(!['GET','HEAD'].includes(request.method)&&((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site'))fail('不允许跨站修改。',403);
 const db=env.DB,path=url.pathname.slice(VIDEO_HITS_BASE.length);
 if(path==='/api'&&request.method==='GET')return json({documentation:url.origin+'/docs/psychology-video-hits-api.md',mcpEndpoint:url.origin+'/mcp',mcpWriteScope:'factory.video_hits.write',endpoint:url.origin+'/api/v1/factory',assetUpload:url.origin+'/api/integrations/psychology/video-hits/assets/UPLOAD_UUID',videoUpload:url.origin+'/api/integrations/psychology/video-hits/videos/UPLOAD_UUID',maxVideoBytes:95*1024*1024,maxVersions:20,maxActiveVersions:20,maxVersionNumber:2147483647,maxFrames:300,maxFrameBatch:100,authentication:'Authorization: Bearer <PROJECT_API_KEY>',instructions:['创建来源时声明importSource，例如grokbot、gpt-dot或自定义智能体标识；旧调用省略时兼容为grokbot。列表和详情返回此字段，列表可按importSource筛选。','同一创建用户下，按importSource + externalId区分来源。不同智能体可导入同一视频编号并独立保存；同一来源重复编号返回409，不覆盖已有内容。','原图为version=0；二创编号递增且不复用。读取videoHits.get的nextVersion创建新版本，每个来源最多20个未清理版本，已清理历史不占名额。','每帧须含assetId或持久公开imageUrl，可分批写入；帧序从1连续编号。','每次写入须带新的UUID requestId；重试沿用原编号；更新先读取revision。','成片版传inputMode:video与videoAssetId，可直接启用发布，无需分镜与script；图片版inputMode:frames。成片PUT最多95MB，须带文件名、大小、SHA256摘要。','页面按inputMode显示二创类型：video为视频，frames为图文（图片和文案，后续可合成视频）。videoHits.list支持query.inputMode:all/video/frames筛选，返回videoVersionCount与frameVersionCount。','每个二创版本仅允许一个发布账号和一个发布任务，失败重试原任务。','确认真实发布成功24小时后自动清理二创内容与未被引用的R2素材，保留发布链接和防重身份。videoHits.cleanup查询政策；原选题、原文和原图长期保留；videoHits.archive仅归档隐藏来源，videoHits.restore可恢复二创。尚未发布且没有进行中任务的导入可用 videoHits.delete 整条删除，或用 videoHits.versions.delete 删除单个二创；已提交、已发布和合成中的内容不能删除。','启用图片版本须补齐所有对应二创图和完整script。写入图片会停用版本；补完后再次启用。','图片建议先PUT二进制到assetUpload，PNG/JPEG/WebP每张最多8MB；同一UUID只允许相同内容。','videoHits.render只合成，videoHits.publish才创建真实合成/发布任务；不会恢复旧自动规划。']});
 if(path===''&&request.method==='GET'){
  const page=Number(url.searchParams.get('page')||1),pageSize=Number(url.searchParams.get('pageSize')||20),q=(url.searchParams.get('q')||'').slice(0,100),sort=url.searchParams.get('sort')||'recent',scope=url.searchParams.get('scope')||'active',inputMode=url.searchParams.get('inputMode')||'all';
  if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100||!['recent','plays'].includes(sort)||!['active','archived','all'].includes(scope)||!['all','video','frames'].includes(inputMode))fail('页码、每页数量、排序或二创类型无效。');
  const importer=url.searchParams.get('importSource')?importSource(url.searchParams.get('importSource')):'';
  const baseWhere=(scope==='active'?'WHERE h.archived_at=0 AND ':scope==='archived'?'WHERE h.archived_at>0 AND ':'WHERE ')+'(h.owner_id=? OR ?=1) AND (?=\'\' OR h.title LIKE ? OR h.external_id LIKE ? OR h.video_url LIKE ?) AND (?=\'all\' OR EXISTS(SELECT 1 FROM psychology_video_hit_versions kind WHERE kind.source_id=h.id AND kind.input_mode=?))',baseArgs=[user.id,hitAdmin(user),q,'%'+q+'%','%'+q+'%','%'+q+'%',inputMode,inputMode];
  const where=baseWhere+' AND (?=\'\' OR h.import_source=?)',args=[...baseArgs,importer,importer];
  const [count,sourceGroups,rows]=await Promise.all([
   db.prepare('SELECT COUNT(*) n FROM psychology_video_hits h '+where).bind(...args).first(),
   db.prepare('SELECT h.import_source value,COUNT(*) total FROM psychology_video_hits h '+baseWhere+' GROUP BY h.import_source ORDER BY total DESC,h.import_source ASC').bind(...baseArgs).all(),
   db.prepare('SELECT h.*, (SELECT username FROM factory_users WHERE id=h.owner_id) owner_username, (SELECT COUNT(*) FROM psychology_video_hit_versions v WHERE v.source_id=h.id) version_count, (SELECT COUNT(*) FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND v.cleaned_at=0) active_version_count, (SELECT COUNT(*) FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND v.input_mode=\'video\') video_version_count, (SELECT COUNT(*) FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND v.input_mode=\'frames\') frame_version_count, (SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=h.id AND f.version=0) frame_count, EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND '+sourceVersionBlocked+') has_blocked FROM psychology_video_hits h '+where+' ORDER BY '+(sort==='plays'?"CAST(COALESCE(json_extract(h.video_data_json,'$.playCount'),0) AS REAL) DESC, ":'')+'h.updated_at DESC,h.id LIMIT ? OFFSET ?').bind(...args,pageSize,(page-1)*pageSize).all()
  ]);
  return json({page,pageSize,total:count.n,hasMore:page*pageSize<count.n,importSources:sourceGroups.results.map(r=>({value:r.value,total:Number(r.total||0)})),items:rows.results.map(r=>({...publicSource(r),script:undefined,videoData:{...parse(r.video_data_json)},versionCount:r.version_count,activeVersionCount:r.active_version_count,cleanedVersionCount:r.version_count-r.active_version_count,videoVersionCount:r.video_version_count,frameVersionCount:r.frame_version_count,frameCount:r.frame_count,canDelete:!r.has_blocked}))});
 }
 if(path===''&&request.method==='POST'){
  const body=await readManagementBody(request);
  return mutation(db,user,body,'create',async()=>{
   const input=sourceInput(body);if(!input.externalId||!input.videoUrl||!input.title)fail('请输入externalId、videoUrl和title。');
   // IDs stay opaque and stable even when an administrator corrects importSource.
   // The database owns uniqueness for owner + importSource + externalId.
   const id='vh-'+crypto.randomUUID().replaceAll('-',''),stamp=Date.now();
   return {statements:[db.prepare('INSERT INTO psychology_video_hits(id,owner_id,external_id,video_url,title,caption,script,video_data_json,created_at,updated_at,import_source) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,user.id,input.externalId,input.videoUrl,input.title,input.caption||'',input.script||'',JSON.stringify(input.videoData||{}),stamp,stamp,input.importSource||'grokbot')],result:{ok:true,id,revision:1}};
  });
 }
 const detail=path.match(/^\/(vh-[a-f0-9]{32})$/);
 if(detail&&request.method==='GET'){
  const row=await sourceRow(db,detail[1],user),versions=(await db.prepare('SELECT v.*,(SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version) frame_count FROM psychology_video_hit_versions v WHERE source_id=? ORDER BY version').bind(row.id).all()).results;
  const {validateFrames}=await import('./psychology-video-hit-photos.js');
  for(const v of versions){v.photoReady=false;v.photoReason='';if(v.input_mode==='frames'&&!v.cleaned_at){try{const frames=await allFrames(db,row.id,v.version);validateFrames(frames);await assertAssets(db,user,frames);v.photoReady=true;}catch(e){v.photoReason=e.message;}}}
  return json({source:publicSource(row),activeVersionCount:versions.filter(v=>!v.cleaned_at).length,maxActiveVersions:20,nextVersion:(versions.at(-1)?.version||0)+1,frameCount:(await db.prepare('SELECT COUNT(*) n FROM psychology_video_hit_frames WHERE source_id=? AND version=0').bind(row.id).first()).n,versions:versions.map(r=>({...publicVersion(r),frameCount:r.frame_count,photoReady:r.photoReady,photoReason:r.photoReason}))});
 }
 if(detail&&request.method==='PATCH'){
  const body=await readManagementBody(request);
  return mutation(db,user,body,'source.update:'+detail[1],async()=>{
   const row=await sourceRow(db,detail[1],user);revision(body,row);if(row.archived_at)fail('来源已结束，不能修改。',409);const x={...publicSource(row),...sourceInput(body)};
   if(x.externalId!==row.external_id)fail('externalId不可修改。');
   return {statements:[db.prepare('UPDATE psychology_video_hits SET video_url=?,title=?,caption=?,script=?,video_data_json=?,import_source=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND archived_at=0').bind(x.videoUrl,x.title,x.caption,x.script,JSON.stringify(x.videoData),x.importSource,Date.now(),row.id,row.owner_id,row.revision),guard(db)],result:{ok:true,id:row.id,revision:row.revision+1}};
  });
 }
 const vm=path.match(/^\/(vh-[a-f0-9]{32})\/versions\/(\d+)$/);
 if(vm){
  const n=versionNumber(Number(vm[2]));
  if(request.method==='GET')return json({version:publicVersion(await versionRow(db,vm[1],n,user))});
  if(['PUT','PATCH'].includes(request.method)){
   const body=await readManagementBody(request);
   return mutation(db,user,body,'version.write:'+vm[1]+':'+n,async()=>{
    const parent=await sourceRow(db,vm[1],user);if(parent.archived_at)fail('来源已结束，不能新增二创版本。',409);
    const old=await db.prepare('SELECT * FROM psychology_video_hit_versions WHERE source_id=? AND version=?').bind(vm[1],n).first();
    if(old)revision(body,old);else if(body.revision!==0)fail('新版本revision须为0。',409);
    if(!old&&(await db.prepare('SELECT COUNT(*) n FROM psychology_video_hit_versions WHERE source_id=? AND cleaned_at=0').bind(vm[1]).first()).n>=20)fail('该来源已有20个未清理版本，请等待已发布二创清理后再新增。',409);
    if(old?.publish_item_id)fail('该版本已进入发布流程，不能修改或再次发布。',409);
    const x={name:'版本 '+n,title:'',caption:'',script:'',enabled:false,inputMode:'frames',videoAssetId:'',...(old?publicVersion(old):{}),...versionInput(body)};
    if(!x.title)fail('请填写二创标题。');if(x.inputMode==='video'){if(x.videoAssetId)await readyVideo(db,user,x.videoAssetId);if(x.enabled&&!x.videoAssetId)fail('请先传入成片。',409);}else{if(x.videoAssetId)fail('图片方式不能绑定成片，请选择直接传入成片。');if(x.enabled){const frames=await allFrames(db,vm[1],n);if(frames.length<=15){const {validateFrames}=await import('./psychology-video-hit-photos.js');validateFrames(frames);await assertAssets(db,user,frames);}else completeVersion(await allFrames(db,vm[1],0),frames,x);}}
    const stamp=Date.now(),statements=old?[db.prepare("UPDATE psychology_video_hit_versions SET name=?,title=?,caption=?,script=?,enabled=?,input_mode=?,video_asset_id=?,revision=revision+1,updated_at=? WHERE source_id=? AND version=? AND revision=? AND publish_item_id=''").bind(x.name,x.title,x.caption,x.script,Number(x.enabled),x.inputMode,x.videoAssetId,stamp,vm[1],n,old.revision),guard(db)]:[db.prepare('INSERT INTO psychology_video_hit_versions(source_id,version,name,title,caption,script,enabled,input_mode,video_asset_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(vm[1],n,x.name,x.title,x.caption,x.script,Number(x.enabled),x.inputMode,x.videoAssetId,stamp,stamp)];
    statements.unshift(db.prepare('UPDATE psychology_video_hits SET revision=revision WHERE id=? AND archived_at=0').bind(vm[1]),guard(db));if(x.videoAssetId)statements.push(...assetPin(db,user,x.videoAssetId,'video'));
    return {statements,result:{ok:true,id:vm[1],version:n,revision:(old?.revision||0)+1,enabled:x.enabled}};
   });
  }
 }
 const fm=path.match(/^\/(vh-[a-f0-9]{32})\/frames\/(\d+)$/);
 if(fm){
  const n=versionNumber(Number(fm[2]),true);await sourceRow(db,fm[1],user);if(n)await versionRow(db,fm[1],n,user);
  if(request.method==='GET'){
   const page=Number(url.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>15)fail('帧页码须为1–15。');
   const frames=await allFrames(db,fm[1],n);return json({version:n,page,total:frames.length,hasMore:frames.some(f=>f.index>page*20),frames:frames.filter(f=>f.index>(page-1)*20&&f.index<=page*20)});
  }
  if(request.method==='PUT'){
   const body=await readManagementBody(request);
   return mutation(db,user,body,'frames.write:'+fm[1]+':'+n,async()=>{
    const parent=await sourceRow(db,fm[1],user);if(parent.archived_at)fail('来源已结束，不能修改图片。',409);const row=n?await versionRow(db,fm[1],n,user):parent;revision(body,row);
    if(n&&(row.input_mode==='video'||row.publish_item_id))fail('成片方式或已提交发布的版本不能修改分镜。',409);
    const frames=framesInput(body);await assertAssets(db,user,frames);
    const statement=n?db.prepare("UPDATE psychology_video_hit_versions SET enabled=0,revision=revision+1,updated_at=? WHERE source_id=? AND version=? AND revision=? AND publish_item_id=''").bind(Date.now(),fm[1],n,row.revision):db.prepare('UPDATE psychology_video_hits SET revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND revision=? AND archived_at=0').bind(Date.now(),fm[1],parent.owner_id,row.revision);
    const statements=[statement,guard(db),...([...new Set(frames.map(f=>f.assetId).filter(Boolean))].flatMap(id=>assetPin(db,user,id,'image')))];
    if(!n)statements.push(db.prepare("UPDATE psychology_video_hit_versions SET enabled=0,revision=revision+1 WHERE source_id=? AND input_mode='frames' AND publish_item_id=''").bind(fm[1]));
    for(const f of frames)statements.push(db.prepare('INSERT INTO psychology_video_hit_frames(source_id,version,frame_index,asset_id,image_url,text,duration_seconds) VALUES(?,?,?,?,?,?,?) ON CONFLICT(source_id,version,frame_index) DO UPDATE SET asset_id=excluded.asset_id,image_url=excluded.image_url,text=excluded.text,duration_seconds=excluded.duration_seconds').bind(fm[1],n,f.index,f.assetId,f.imageUrl,f.text,f.durationSeconds));
    return {statements,result:{ok:true,id:fm[1],version:n,written:frames.length,revision:row.revision+1,...(n?{enabled:false}:{})}};
   });
  }
 }
 fail('接口或请求方法不存在。',404);
}
