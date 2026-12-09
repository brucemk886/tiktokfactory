import {json} from './http.js';
import {videoHitUser,sourceRow,allFrames} from './psychology-video-hits.js';
import {hitAdmin,hitAssetScope,hitLibraryScope} from './psychology-video-hit-access.js';
import {imageType,VIDEO_HIT_IMAGE_MAX} from './psychology-video-hit-assets.js';
import {hasPsychologyModule} from './psychology-permissions.js';
import {importSource,imageUrl,versionNumber,VIDEO_HIT_MAX_FRAMES,fail} from '../../scripts/psychology-video-hit-contract.js';
// Read-only readiness, evaluated before counts/pagination. Publication still revalidates and reserves.
export async function handleVideoHitReady(request,env,url,session){
 const mediaFile=url.pathname.match(/^\/api\/psychology-video-hits\/ready\/media\/([a-zA-Z0-9_-]+)\/file$/);
 const frameFile=url.pathname.match(/^\/api\/psychology-video-hits\/ready\/frame\/(vh-[a-f0-9]{32})\/(\d+)\/(\d+)\/file$/);
 if(url.pathname!=='/api/psychology-video-hits/ready'&&!mediaFile&&!frameFile)return null;
 if(mediaFile&&['GET','HEAD'].includes(request.method)){
  const user=await videoHitUser(env.DB,session?.user),scope=hitLibraryScope(user);
  const a=await env.DB.prepare("SELECT a.* FROM psychology_video_assets a WHERE a.id=? AND "+scope.sql+" AND a.status='ready' AND a.cleanup_state='active' AND (EXISTS(SELECT 1 FROM psychology_video_hit_videos d WHERE d.id=a.id AND d.cleanup_state='active') OR EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id))").bind(mediaFile[1],...scope.args).first();
  if(!a)fail('成片不可用或无权访问。',404);const object=await env.ARCHIVE.get(a.r2_key,{range:request.headers});if(!object)fail('成片文件已失效。',404);
  const headers=new Headers({'Content-Type':a.content_type,'Cache-Control':'private, no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'}),range=object.range;
  if(range?.length){headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+object.size);headers.set('Content-Length',String(range.length));}else headers.set('Content-Length',String(object.size));
  return new Response(request.method==='HEAD'?null:object.body,{status:range?.length?206:200,headers});
 }
 if(frameFile&&['GET','HEAD'].includes(request.method)){
  const user=await videoHitUser(env.DB,session?.user),sourceId=frameFile[1],version=versionNumber(Number(frameFile[2])),frameIndex=Number(frameFile[3]);
  if(!Number.isInteger(frameIndex)||frameIndex<1||frameIndex>VIDEO_HIT_MAX_FRAMES)fail('帧序号无效。');
  await sourceRow(env.DB,sourceId,user);
  const frame=await env.DB.prepare('SELECT asset_id,image_url FROM psychology_video_hit_frames WHERE source_id=? AND version=? AND frame_index=?').bind(sourceId,version,frameIndex).first();
  if(!frame||(!frame.asset_id&&!frame.image_url))fail('图片不存在或已清理。',404);
  if(frame.asset_id){
   if(!env.ARCHIVE)fail('图片存储尚未配置。',503);
   const access=hitAssetScope(user,'image'),row=await env.DB.prepare('SELECT a.* FROM psychology_video_hit_assets a WHERE a.id=? AND '+access.sql).bind(frame.asset_id,...access.args).first();
   if(!row)fail('图片不存在或无权访问。',404);if(row.cleanup_state!=='active')fail('图片已清理或正在清理。',410);
   const object=await env.ARCHIVE.get(row.r2_key);if(!object)fail('图片文件不存在。',404);
   return new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':row.content_type,'Content-Length':String(row.size),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  let address=imageUrl(frame.image_url),response;
  for(let hop=0;hop<4;hop++){
   response=await (env.fetch||fetch)(address,{redirect:'manual',signal:AbortSignal.timeout(30000)});
   if(![301,302,303,307,308].includes(response.status))break;
   const location=response.headers.get('location');await response.body?.cancel();
   if(!location)fail('图片重定向无效。',502);
   address=imageUrl(new URL(location,address).href);
  }
  if(!response?.ok||!response.body)fail('图片读取失败。',502);
  const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),reader=response.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>VIDEO_HIT_IMAGE_MAX)fail('每张图片最多8MB。',413);chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
  imageType(body,type);
  return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':type,'Content-Length':String(size),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(request.method!=='GET'||mediaFile||frameFile)fail('请求方法不存在。',405);
 const user=await videoHitUser(env.DB,session?.user),p=url.searchParams,page=Number(p.get('page')||1),size=Number(p.get('pageSize')||12),media=p.get('mediaType')||'all',q=(p.get('q')||'').slice(0,100),importer=p.get('importSource')?importSource(p.get('importSource')):'',id=p.get('sourceId')||'',version=Number(p.get('version')||0),revision=Number(p.get('revision')||0);
 if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(size)||size<1||size>100||!['all','photo','video'].includes(media))fail('筛选、每页数量或页码无效。');
 if((id||version||revision)&&(!/^vh-[a-f0-9]{32}$/.test(id)||!Number.isInteger(version)||version<1||version>2147483647||!Number.isSafeInteger(revision)||revision<1))fail('素材标识无效。');
 const cte=`WITH candidates AS (
 SELECT v.*,s.title source_title,s.external_id,s.import_source,s.owner_id,u.username owner_username,
 (v.input_mode='frames' AND
  (SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version) BETWEEN 1 AND 15 AND
  (SELECT MIN(frame_index) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version)=1 AND
  (SELECT MAX(frame_index) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version)=(SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version) AND
  NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version AND ((f.asset_id='' AND f.image_url='') OR (f.asset_id<>'' AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_assets a WHERE a.id=f.asset_id AND a.cleanup_state='active'))))) can_photo,
 (SELECT a.id FROM psychology_video_assets a WHERE a.status='ready' AND a.cleanup_state='active' AND (
  (v.input_mode='video' AND a.id=v.video_asset_id AND EXISTS(SELECT 1 FROM psychology_video_hit_videos d JOIN factory_users uploader ON uploader.id=d.owner_id WHERE d.id=a.id AND d.cleanup_state='active' AND a.owner=uploader.username AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_video_usage used WHERE used.owner_id=d.owner_id AND used.digest=d.digest))) OR
  (v.input_mode='frames' AND v.render_revision=v.revision AND v.render_source_revision=s.revision AND a.source_job_id=v.render_job_id AND a.result_index=0 AND EXISTS(SELECT 1 FROM factory_jobs j WHERE j.id=v.render_job_id AND j.status='done' AND j.worker_id<>'' AND json_extract(j.result_json,'$.results[0].fileName') IS NOT NULL) AND EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND r.source_id=v.source_id AND r.version=v.version))
 ) ORDER BY a.created_at DESC,a.id LIMIT 1) ready_asset_id
 FROM psychology_video_hit_versions v JOIN psychology_video_hits s ON s.id=v.source_id LEFT JOIN factory_users u ON u.id=s.owner_id
 WHERE (s.owner_id=? OR ?=1) AND s.archived_at=0 AND v.enabled=1 AND v.cleaned_at=0 AND v.publish_item_id='' AND v.publish_state<>'published' AND v.published_at=0
 AND NOT EXISTS(SELECT 1 FROM psychology_peer_account_usage used WHERE used.source_id=v.source_id||':v'||v.version)
 AND (v.title LIKE ? OR v.caption LIKE ? OR s.title LIKE ? OR s.external_id LIKE ? OR v.source_id||':v'||v.version LIKE ?)
 AND (?='' OR (v.source_id=? AND v.version=? AND v.revision=?))
 ), all_ready AS (SELECT * FROM candidates WHERE can_photo=1 OR ready_asset_id IS NOT NULL),
 ready AS (SELECT * FROM all_ready WHERE (?='' OR import_source=?)) `;
 const baseArgs=[user.id,hitAdmin(user),...Array(5).fill('%'+q+'%'),id,id,version,revision];
 const args=[...baseArgs,importer,importer];
 const filter=media==='photo'?'can_photo=1':media==='video'?'ready_asset_id IS NOT NULL':'1=1';
 const [counts,sources,rows]=await Promise.all([
  env.DB.prepare(cte+'SELECT COUNT(*) total,COALESCE(SUM(can_photo),0) photos,COUNT(ready_asset_id) videos FROM ready').bind(...args).first(),
  env.DB.prepare(cte+'SELECT import_source value,COUNT(*) total,COALESCE(SUM(can_photo),0) photos,COUNT(ready_asset_id) videos FROM all_ready GROUP BY import_source ORDER BY total DESC,import_source ASC').bind(...args).all(),
  env.DB.prepare(cte+'SELECT * FROM ready WHERE '+filter+' ORDER BY updated_at DESC,source_id,version LIMIT ? OFFSET ?').bind(...args,size,(page-1)*size).all()
 ]);
 const total=media==='photo'?counts.photos:media==='video'?counts.videos:counts.total;
 const importSources=sources.results.map(r=>({value:r.value,total:Number(r.total||0),photos:Number(r.photos||0),videos:Number(r.videos||0)}));
 const items=await Promise.all(rows.results.map(async v=>({materialId:v.source_id+':v'+v.version,ref:{sourceId:v.source_id,version:v.version,revision:v.revision},title:v.title,caption:v.caption||v.title,name:v.name,sourceTitle:v.source_title,externalId:v.external_id,importSource:v.import_source,ownerUsername:v.owner_username||'',canPhoto:Boolean(v.can_photo),canVideo:Boolean(v.ready_asset_id),assetId:v.ready_asset_id||'',previewUrl:v.ready_asset_id?'/api/psychology-video-hits/ready/media/'+v.ready_asset_id+'/file':'',frames:v.can_photo?(await allFrames(env.DB,v.source_id,v.version)).map(f=>({index:f.index,previewUrl:f.previewUrl,text:f.text})):[],createdAt:v.created_at,updatedAt:v.updated_at})));
 if(id&&!items.length)fail('这条素材已修改、已提交发布或尚未准备好，请返回待发布素材刷新后重新选择。',409);
 return json({page,pageSize:size,total,hasMore:page*size<total,counts,importSources,canPublish:hasPsychologyModule(user,'psychology-publish'),canOnePublish:hasPsychologyModule(user,'tiktok-one-publish','psychology-publish'),items});
}
