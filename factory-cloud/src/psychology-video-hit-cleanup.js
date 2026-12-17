import {hitAssetScope,hitAdmin} from './psychology-video-hit-access.js';
import {json} from './http.js';
import {videoHitUser,sourceRow,versionRow,mutation,guard,VIDEO_HITS_BASE} from './psychology-video-hits.js';
import {readManagementBody} from './psychology-management-api.js';
import {only,fail,versionNumber} from '../../scripts/psychology-video-hit-contract.js';
import {insertAutoJob} from './psychology-auto-publish.js';
export const VIDEO_HIT_GRACE_MS=86400000;
const RETRY_MS=7*86400000;
const LOCAL_STALE_MS=15*60000;
const jobHold=(kind,ref)=>`EXISTS(SELECT 1 FROM psychology_video_hit_job_assets r JOIN factory_jobs j ON j.id=r.job_id WHERE r.kind='${kind}' AND r.asset_id=${ref} AND (j.status IN ('queued','running') OR (j.status='failed' AND j.updated_at>?)))`;
const localJobHold="EXISTS(SELECT 1 FROM factory_jobs j WHERE (j.status IN ('queued','running') OR (j.status='failed' AND j.updated_at>?)) AND (json_extract(j.payload_json,'$.sourceJobId')=l.job_id OR json_extract(j.payload_json,'$.renderJobId')=l.job_id OR json_extract(j.payload_json,'$.generation.renderJobId')=l.job_id))";
const versionJobHold=`EXISTS(SELECT 1 FROM factory_jobs j WHERE j.status IN ('queued','running') AND ((json_extract(j.payload_json,'$.videoRemix.sourceId')=v.source_id AND json_extract(j.payload_json,'$.videoRemix.version')=v.version) OR (json_extract(j.payload_json,'$.videoHitOrigin.sourceId')=v.source_id AND json_extract(j.payload_json,'$.videoHitOrigin.version')=v.version) OR (json_extract(j.payload_json,'$.generation.videoRemix.sourceId')=v.source_id AND json_extract(j.payload_json,'$.generation.videoRemix.version')=v.version) OR (v.publish_item_id<>'' AND json_extract(j.payload_json,'$.psychologyAutomation.id')=v.publish_item_id)))`;
export function assetPin(db,user,id,kind,now=Date.now()){
 const table=kind==='image'?'psychology_video_hit_assets':'psychology_video_hit_videos';
 const access=hitAssetScope(user,kind,table);
 return [db.prepare('UPDATE '+table+" SET last_touched_at=? WHERE id=? AND "+access.sql+" AND cleanup_state='active'").bind(now,id,...access.args),guard(db)];
}
async function purgeVersion(db,v,now){
 await db.batch([
  db.prepare(`UPDATE psychology_video_hit_versions AS v SET cleaned_at=?,enabled=0,script='',caption='',cleaned_frame_count=(SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version) WHERE source_id=? AND version=? AND publish_state='published' AND published_at>0 AND published_at<=? AND cleaned_at=0 AND NOT ${versionJobHold}`).bind(now,v.source_id,v.version,now-VIDEO_HIT_GRACE_MS),guard(db),
  db.prepare('DELETE FROM psychology_video_hit_frames WHERE source_id=? AND version=?').bind(v.source_id,v.version),
  db.prepare(`UPDATE factory_jobs SET payload_json=json_remove(payload_json,'$.videoRemix.script','$.videoRemix.caption','$.videoRemix.frames','$.generation.videoRemix.script','$.generation.videoRemix.caption','$.generation.videoRemix.frames','$.publish.videoDesc','$.plan.caption','$.plan.title','$.pages','$.generation.publish.videoDesc','$.videos[0].narration','$.generatedVideos[0].narration'),result_json=json_remove(result_json,'$.results[0].narration') WHERE status IN ('done','cancelled') AND ((json_extract(payload_json,'$.videoRemix.sourceId')=? AND json_extract(payload_json,'$.videoRemix.version')=?) OR (json_extract(payload_json,'$.videoHitOrigin.sourceId')=? AND json_extract(payload_json,'$.videoHitOrigin.version')=?) OR (json_extract(payload_json,'$.generation.videoRemix.sourceId')=? AND json_extract(payload_json,'$.generation.videoRemix.version')=?))`).bind(v.source_id,v.version,v.source_id,v.version,v.source_id,v.version)
 ]);
}
async function deleteFile(env,{table,id,key,prefix,mirror=false,generation},now){
 try{if(!key.startsWith(prefix)||key===prefix)throw Error('清理对象不在该模块的存储目录内。');await env.ARCHIVE.delete(key);
  const result=await env.DB.batch([
   env.DB.prepare('UPDATE '+table+" SET cleanup_state='deleted',cleaned_at=?,cleanup_error='' WHERE id=? AND cleanup_state='deleting' AND r2_key=? AND cleanup_generation=?").bind(now,id,key,generation),
   ...(mirror?[env.DB.prepare("UPDATE psychology_video_assets SET cleanup_state='deleted',cleaned_at=?,cleanup_error='' WHERE id=? AND cleanup_state='deleting' AND r2_key=? AND EXISTS(SELECT 1 FROM psychology_video_hit_videos v WHERE v.id=? AND v.cleanup_generation=? AND v.cleanup_state='deleted')").bind(now,id,key,id,generation)]:[])
  ]);return Boolean(result[0]?.meta?.changes);
 }catch(error){await env.DB.prepare('UPDATE '+table+" SET cleanup_error=?,"+(table==='psychology_video_assets'?'updated_at':'last_touched_at')+"=? WHERE id=? AND cleanup_state='deleting' AND cleanup_generation=?").bind(String(error.message).slice(0,300),now,id,generation).run();return false;}
}
// A late upload may finish after GC deleted the previous object. Reopen a durable
// deletion receipt before compensation; a newer generation fences older collectors.
export async function discardExpiredVideoHitUpload(env,{kind,id,key,ownerId},now=Date.now()){
 const video=kind==='video',table=video?'psychology_video_hit_videos':'psychology_video_hit_assets';
 const claim=await env.DB.prepare('UPDATE '+table+" SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,last_touched_at=? WHERE id=? AND owner_id=? AND r2_key=? AND cleanup_state IN ('deleting','deleted')").bind(now,id,ownerId,key).run();
 if(!claim.meta?.changes)return;
 const row=await env.DB.prepare('SELECT cleanup_generation FROM '+table+' WHERE id=?').bind(id).first();
 if(video)await env.DB.prepare("UPDATE psychology_video_assets SET cleanup_state='deleting',cleaned_at=0 WHERE id=? AND r2_key=?").bind(id,key).run();
 await deleteFile(env,{table,id,key,prefix:(video?'psychology-video-hit-videos/':'psychology-video-hits/')+ownerId+'/',mirror:video,generation:row.cleanup_generation},now);
}
export async function collectVideoHitAssets(env,{now=Date.now(),limit=50}={}){
 if(!env.ARCHIVE)return {skipped:'storage-unavailable'};
 limit=Math.max(1,Math.min(100,limit));const db=env.DB,cutoff=now-VIDEO_HIT_GRACE_MS,retryCutoff=now-RETRY_MS;
 const stats={versions:0,sources:0,files:0,retryPending:0,localQueued:0};
 const versions=(await db.prepare(`SELECT v.* FROM psychology_video_hit_versions v WHERE publish_state='published' AND published_at>0 AND published_at<=? AND cleaned_at=0 AND NOT ${versionJobHold} ORDER BY published_at LIMIT 10`).bind(cutoff).all()).results;
 for(const v of versions){try{await purgeVersion(db,v,now);stats.versions++;}catch(error){if(!/CHECK constraint/i.test(error.message))throw error;}}
 // Automatic cleanup retains original copy and version-0 images, including archived sources.
// Explicit deletion is separate and refuses anything already publishing or published.
 // Recover only this idempotent cleanup type, never rendering or publishing jobs.
 await db.prepare("UPDATE factory_jobs SET status='done',percent=100,error='',message='已确认本机成片清理',completed_at=?,updated_at=? WHERE id IN (SELECT j.id FROM factory_jobs j JOIN psychology_video_hit_local_files l ON l.cleanup_job_id=j.id WHERE j.type='psychology-video-cleanup' AND j.status IN ('queued','running','failed') AND j.updated_at<=? AND l.cleaned_at>0 LIMIT 10)").bind(now,now,now-LOCAL_STALE_MS).run();
 const local=(await db.prepare(`SELECT l.*,u.username,j.status cleanup_status FROM psychology_video_hit_local_files l JOIN psychology_video_hit_versions v ON v.source_id=l.source_id AND v.version=l.version JOIN factory_users u ON u.id=l.owner_id LEFT JOIN factory_jobs j ON j.id=l.cleanup_job_id WHERE v.cleaned_at>0 AND v.publish_state='published' AND l.cleaned_at=0 AND (l.cleanup_job_id='' OR j.id IS NULL OR (j.status='failed' AND j.updated_at<=?) OR (j.type='psychology-video-cleanup' AND j.status='running' AND j.updated_at<=?)) AND NOT ${localJobHold} ORDER BY COALESCE(j.updated_at,l.created_at),l.job_id LIMIT 10`).bind(now-300000,now-LOCAL_STALE_MS,retryCutoff).all()).results;
 for(const file of local){const id='vh-cleanup-'+file.job_id;try{await db.batch([
  db.prepare(`UPDATE psychology_video_hit_local_files AS l SET cleanup_job_id=? WHERE job_id=? AND cleaned_at=0 AND NOT ${localJobHold}`).bind(id,file.job_id,retryCutoff),guard(db),
  ['failed','running'].includes(file.cleanup_status)?db.prepare("UPDATE factory_jobs SET status='queued',available_at=?,worker_id='',claimed_at=0,error='',message='重试已发布素材清理',updated_at=? WHERE id=? AND type='psychology-video-cleanup' AND ((status='failed' AND updated_at<=?) OR (status='running' AND updated_at<=?))").bind(now,now,id,now-300000,now-LOCAL_STALE_MS):insertAutoJob(db,{id,type:'psychology-video-cleanup',title:'清理已发布二创成片',createdBy:file.username,payload:{module:'psychology',targetWorkerId:file.worker_id,publishOnly:true,videoHitCleanup:{renderJobId:file.job_id,fileName:file.file_name}}},now),guard(db)
 ]);stats.localQueued++;}catch(error){if(!/CHECK constraint|UNIQUE constraint/i.test(error.message))throw error;}}
 const imageWhere=`NOT EXISTS(SELECT 1 FROM ai_studio_images i WHERE i.id=a.id AND i.state IN ('completed','submitting')) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.asset_id=a.id) AND NOT ${jobHold('image','a.id')}`;
 const images=(await db.prepare(`SELECT a.* FROM psychology_video_hit_assets a WHERE cleanup_state='deleting' OR (cleanup_state IN ('active','uploading') AND last_touched_at<=? AND ${imageWhere}) ORDER BY last_touched_at,a.id LIMIT ?`).bind(cutoff,retryCutoff,limit).all()).results;
 for(const a of images){if(a.cleanup_state!=='deleting'){const claim=await db.prepare(`UPDATE psychology_video_hit_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1 WHERE id=? AND cleanup_state IN ('active','uploading') AND last_touched_at<=? AND ${imageWhere}`).bind(a.id,cutoff,retryCutoff).run();if(!claim.meta?.changes)continue;a.cleanup_generation++;}
  if(await deleteFile(env,{table:'psychology_video_hit_assets',id:a.id,key:a.r2_key,generation:a.cleanup_generation,prefix:'psychology-video-hits/'+a.owner_id+'/'},now))stats.files++;else stats.retryPending++;}
 const videoWhere=`NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.video_asset_id=a.id AND v.cleaned_at=0) AND NOT ${jobHold('video','a.id')}`;
 const videos=(await db.prepare(`SELECT a.* FROM psychology_video_hit_videos a WHERE cleanup_state='deleting' OR (cleanup_state IN ('active','uploading') AND last_touched_at<=? AND ${videoWhere}) ORDER BY last_touched_at,a.id LIMIT ?`).bind(cutoff,retryCutoff,limit).all()).results;
 for(const a of videos){if(a.cleanup_state!=='deleting'){const claim=await db.prepare(`UPDATE psychology_video_hit_videos AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1 WHERE id=? AND cleanup_state IN ('active','uploading') AND last_touched_at<=? AND ${videoWhere}`).bind(a.id,cutoff,retryCutoff).run();if(!claim.meta?.changes)continue;a.cleanup_generation++;}await db.prepare("UPDATE psychology_video_assets SET cleanup_state='deleting' WHERE id=? AND r2_key=? AND cleanup_state<>'deleted'").bind(a.id,a.r2_key).run();
  if(await deleteFile(env,{table:'psychology_video_hit_videos',id:a.id,key:a.r2_key,generation:a.cleanup_generation,prefix:'psychology-video-hit-videos/'+a.owner_id+'/',mirror:true},now))stats.files++;else stats.retryPending++;}
 const renderWhere=`EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r JOIN psychology_video_hit_versions v ON v.source_id=r.source_id AND v.version=r.version WHERE r.asset_id=a.id AND r.owner_id=(SELECT id FROM factory_users WHERE username=a.owner) AND v.cleaned_at>0) AND NOT ${jobHold('video','a.id')}`;
 const previews=(await db.prepare(`SELECT a.*,u.id owner_id FROM psychology_video_assets a JOIN factory_users u ON u.username=a.owner WHERE a.cleanup_state='deleting' AND EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND r.owner_id=u.id) OR (a.cleanup_state='active' AND ${renderWhere}) ORDER BY a.updated_at,a.id LIMIT ?`).bind(retryCutoff,limit).all()).results;
 for(const a of previews){if(a.cleanup_state!=='deleting'){const claim=await db.prepare(`UPDATE psychology_video_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1 WHERE id=? AND cleanup_state='active' AND ${renderWhere}`).bind(a.id,retryCutoff).run();if(!claim.meta?.changes)continue;a.cleanup_generation++;}
  if(await deleteFile(env,{table:'psychology_video_assets',id:a.id,key:a.r2_key,generation:a.cleanup_generation,prefix:'psychology-videos/'+a.owner_id+'/'},now))stats.files++;else stats.retryPending++;}
 return stats;
}
export const versionBlocked=`(v.publish_item_id<>'' OR v.publish_state IN ('published','reserved') OR v.published_at>0 OR v.render_state IN ('queued','running') OR EXISTS(SELECT 1 FROM psychology_imported_photo_slots slot WHERE slot.source_id=v.source_id AND slot.version=v.version) OR EXISTS(SELECT 1 FROM psychology_peer_account_usage used WHERE used.source_id=v.source_id||':v'||v.version) OR EXISTS(SELECT 1 FROM psychology_video_hit_videos asset JOIN psychology_video_hit_video_usage usage ON usage.owner_id=asset.owner_id AND usage.digest=asset.digest WHERE asset.id=v.video_asset_id) OR ${versionJobHold})`;
const staleReservedVersion=`(v.publish_state='reserved' AND v.published_at=0 AND v.render_state NOT IN ('queued','running') AND NOT ${versionJobHold} AND NOT EXISTS(SELECT 1 FROM psychology_imported_photo_slots slot WHERE slot.source_id=v.source_id AND slot.version=v.version AND slot.slot_at>(CAST(strftime('%s','now') AS INTEGER)-604800)*1000) AND (v.publish_item_id='' OR NOT EXISTS(SELECT 1 FROM psychology_publish_items pi WHERE pi.id=v.publish_item_id) OR EXISTS(SELECT 1 FROM psychology_publish_items pi WHERE pi.id=v.publish_item_id AND (pi.deleted_at>0 OR (pi.execution_status IN ('done','failed','cancelled') AND pi.schedule_at<=CAST(strftime('%s','now') AS INTEGER)-604800)))))`;
export const sourceVersionBlocked=`((v.cleaned_at=0 AND NOT ${staleReservedVersion} AND ${versionBlocked}) OR v.render_state IN ('queued','running') OR ${versionJobHold})`;
function releaseMedia(db,sourceId,version,now=Date.now()){
 const scoped=version!==undefined,retry=now-RETRY_MS,frameArgs=scoped?[sourceId,version]:[sourceId],versionArgs=frameArgs;
 const frameFilter=scoped?'source_id=? AND version=? AND asset_id<>\'\'':'source_id=? AND asset_id<>\'\'';
 const otherFrames=scoped?'NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.asset_id=a.id AND NOT (f.source_id=? AND f.version=?))':'NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.asset_id=a.id AND f.source_id<>?)';
 const versionFilter=scoped?'source_id=? AND version=? AND video_asset_id<>\'\'':'source_id=? AND video_asset_id<>\'\'';
 const otherVideos=scoped?'NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions other WHERE other.video_asset_id=a.id AND NOT (other.source_id=? AND other.version=?))':'NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions other WHERE other.video_asset_id=a.id AND other.source_id<>?)';
 const renderFilter=scoped?'r.source_id=? AND r.version=?':'r.source_id=?';
 const rowFilter=scoped?'source_id=? AND version=?':'source_id=?';
 return [
  db.prepare(`UPDATE psychology_video_hit_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT asset_id FROM psychology_video_hit_frames WHERE ${frameFilter}) AND ${otherFrames} AND NOT ${jobHold('image','a.id')}`).bind(...frameArgs,...frameArgs,retry),
  db.prepare(`UPDATE psychology_video_hit_videos AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT video_asset_id FROM psychology_video_hit_versions WHERE ${versionFilter}) AND ${otherVideos} AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_video_usage u WHERE u.owner_id=a.owner_id AND u.digest=a.digest) AND NOT ${jobHold('video','a.id')}`).bind(...versionArgs,...versionArgs,retry),
  db.prepare(`UPDATE psychology_video_assets AS mirror SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE mirror.cleanup_state<>'deleted' AND mirror.id IN (SELECT a.id FROM psychology_video_hit_videos a WHERE a.cleanup_state='deleting' AND a.id IN (SELECT video_asset_id FROM psychology_video_hit_versions WHERE ${versionFilter}) AND ${otherVideos}) AND mirror.r2_key=(SELECT r2_key FROM psychology_video_hit_videos WHERE id=mirror.id)`).bind(...versionArgs,...versionArgs),
  db.prepare(`UPDATE psychology_video_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE a.cleanup_state='active' AND EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND ${renderFilter}) AND NOT ${jobHold('video','a.id')}`).bind(...frameArgs,retry),
  db.prepare('DELETE FROM psychology_video_hit_frames WHERE '+rowFilter).bind(...frameArgs),
  db.prepare('DELETE FROM psychology_video_hit_local_files WHERE '+rowFilter).bind(...frameArgs),
  db.prepare('DELETE FROM psychology_imported_photo_skips WHERE '+rowFilter).bind(...frameArgs)
 ];
}
function releaseSelectedMedia(db,refs,now){
 const selected=alias=>`EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.sourceId')=${alias}.source_id AND json_extract(selected.value,'$.version')=${alias}.version)`,selection=JSON.stringify(refs),retry=now-RETRY_MS;
 return [
  db.prepare(`UPDATE psychology_video_hit_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT f.asset_id FROM psychology_video_hit_frames f WHERE f.asset_id<>'' AND ${selected('f')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.asset_id=a.id AND NOT ${selected('f')}) AND NOT ${jobHold('image','a.id')}`).bind(selection,selection,retry),
  db.prepare(`UPDATE psychology_video_hit_videos AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT v.video_asset_id FROM psychology_video_hit_versions v WHERE v.video_asset_id<>'' AND ${selected('v')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions other WHERE other.video_asset_id=a.id AND NOT ${selected('other')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_video_usage used WHERE used.owner_id=a.owner_id AND used.digest=a.digest) AND NOT ${jobHold('video','a.id')}`).bind(selection,selection,retry),
  db.prepare(`UPDATE psychology_video_assets AS mirror SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE mirror.cleanup_state<>'deleted' AND mirror.id IN (SELECT a.id FROM psychology_video_hit_videos a WHERE a.cleanup_state='deleting' AND a.id IN (SELECT v.video_asset_id FROM psychology_video_hit_versions v WHERE ${selected('v')})) AND mirror.r2_key=(SELECT r2_key FROM psychology_video_hit_videos WHERE id=mirror.id)`).bind(selection),
  db.prepare(`UPDATE psychology_video_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state='active' AND EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND ${selected('r')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND NOT ${selected('r')}) AND NOT ${jobHold('video','a.id')}`).bind(selection,selection,retry),
  ...['psychology_video_hit_frames','psychology_video_hit_local_files','psychology_imported_photo_skips'].map(table=>db.prepare(`DELETE FROM ${table} AS row WHERE ${selected('row')}`).bind(selection))
 ];
}
async function deleteSelectedVersions(request,env,url,session){
 if(request.method!=='POST')fail('请求方法无效。',405);
 if((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')fail('不允许跨站修改。',403);
 const db=env.DB,user=await videoHitUser(db,session?.user),body=await readManagementBody(request);only(body,['requestId','items']);
 if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100)fail('每次请选择 1–100 条素材。');const keys=new Set();
 for(const r of body.items){if(!r||typeof r!=='object'||Array.isArray(r))fail('素材标识无效。');only(r,['sourceId','version','revision']);if(!/^vh-[a-f0-9]{32}$/.test(r.sourceId||'')||!Number.isSafeInteger(r.version)||r.version<1||r.version>2147483647||!Number.isSafeInteger(r.revision)||r.revision<1)fail('素材标识或 revision 无效。');const key=r.sourceId+':v'+r.version;if(keys.has(key))fail('请勿重复选择同一素材。');keys.add(key);}
 return mutation(db,user,body,'versions.delete',async()=>{
  const selection=JSON.stringify(body.items),rows=(await db.prepare(`SELECT v.*,${versionBlocked} blocked FROM psychology_video_hit_versions v JOIN psychology_video_hits h ON h.id=v.source_id JOIN json_each(?) selected ON json_extract(selected.value,'$.sourceId')=v.source_id AND json_extract(selected.value,'$.version')=v.version WHERE (h.owner_id=? OR ?=1)`).bind(selection,user.id,hitAdmin(user)).all()).results;
  if(rows.length!==body.items.length)fail('选中的素材不存在或无权删除，本次未删除任何素材。',404);
  const byKey=new Map(rows.map(v=>[v.source_id+':v'+v.version,v]));for(const r of body.items){const v=byKey.get(r.sourceId+':v'+r.version);if(v.revision!==r.revision)fail('素材 '+r.sourceId+':v'+r.version+' 已修改，请刷新；本次未删除任何素材。',409);if(v.blocked)fail('素材 '+r.sourceId+':v'+r.version+' 已进入生成或发布流程；本次未删除任何素材。',409);}
  const selected=`EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.sourceId')=v.source_id AND json_extract(selected.value,'$.version')=v.version AND json_extract(selected.value,'$.revision')=v.revision)`,access=`EXISTS(SELECT 1 FROM psychology_video_hits h JOIN factory_users u ON u.id=? AND u.active=1 WHERE h.id=v.source_id AND u.role IN ('admin','operator') AND (u.role='admin' OR h.owner_id=u.id) AND EXISTS(SELECT 1 FROM json_each(u.sidebar_modules_json) grant_module WHERE grant_module.value='psychology-video-hits'))`,now=Date.now();
  return {statements:[db.prepare(`UPDATE psychology_video_hit_versions AS v SET updated_at=CASE WHEN updated_at=? THEN updated_at+1 ELSE ? END WHERE ${selected} AND NOT ${versionBlocked} AND ${access}`).bind(now,now,selection,user.id),db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=? THEN 1 ELSE 0 END WHERE id=1').bind(body.items.length),...releaseSelectedMedia(db,body.items,now),db.prepare(`DELETE FROM psychology_video_hit_versions AS v WHERE ${selected} AND NOT ${versionBlocked}`).bind(selection),db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=? THEN 1 ELSE 0 END WHERE id=1').bind(body.items.length)],result:{ok:true,deleted:body.items.length,items:body.items.map(r=>({sourceId:r.sourceId,version:r.version,materialId:r.sourceId+':v'+r.version}))}};
 });
}
function releaseSelectedSourcesMedia(db,items,now){
 const selected=alias=>`EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.id')=${alias}.source_id)`,selection=JSON.stringify(items),retry=now-RETRY_MS;
 return [
  db.prepare(`UPDATE psychology_video_hit_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT f.asset_id FROM psychology_video_hit_frames f WHERE f.asset_id<>'' AND ${selected('f')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_frames f WHERE f.asset_id=a.id AND NOT ${selected('f')}) AND NOT ${jobHold('image','a.id')}`).bind(selection,selection,retry),
  db.prepare(`UPDATE psychology_video_hit_videos AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE cleanup_state IN ('active','uploading') AND a.id IN (SELECT v.video_asset_id FROM psychology_video_hit_versions v WHERE v.video_asset_id<>'' AND ${selected('v')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions other WHERE other.video_asset_id=a.id AND NOT ${selected('other')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_video_usage used WHERE used.owner_id=a.owner_id AND used.digest=a.digest) AND NOT ${jobHold('video','a.id')}`).bind(selection,selection,retry),
  db.prepare(`UPDATE psychology_video_assets AS mirror SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE mirror.cleanup_state<>'deleted' AND mirror.id IN (SELECT a.id FROM psychology_video_hit_videos a WHERE a.cleanup_state='deleting' AND a.id IN (SELECT v.video_asset_id FROM psychology_video_hit_versions v WHERE ${selected('v')})) AND mirror.r2_key=(SELECT r2_key FROM psychology_video_hit_videos WHERE id=mirror.id)`).bind(selection),
  db.prepare(`UPDATE psychology_video_assets AS a SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1,cleaned_at=0,cleanup_error='' WHERE a.cleanup_state='active' AND EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND ${selected('r')}) AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id AND NOT ${selected('r')}) AND NOT ${jobHold('video','a.id')}`).bind(selection,selection,retry),
  ...['psychology_video_hit_frames','psychology_video_hit_local_files','psychology_imported_photo_skips'].map(table=>db.prepare(`DELETE FROM ${table} AS row WHERE ${selected('row')}`).bind(selection))
 ];
}
async function deleteSelectedSources(request,env,url,session){
 if(request.method!=='POST')fail('请求方法无效。',405);
 if((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')fail('不允许跨站修改。',403);
 const db=env.DB,user=await videoHitUser(db,session?.user),body=await readManagementBody(request);only(body,['requestId','items']);
 if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100)fail('每次请选择 1–100 条来源。');const keys=new Set();
 for(const r of body.items){if(!r||typeof r!=='object'||Array.isArray(r))fail('来源标识无效。');only(r,['id','revision']);if(!/^vh-[a-f0-9]{32}$/.test(r.id||'')||!Number.isSafeInteger(r.revision)||r.revision<1)fail('来源标识或 revision 无效。');if(keys.has(r.id))fail('请勿重复选择同一来源。');keys.add(r.id);}
 return mutation(db,user,body,'sources.delete',async()=>{
  const selection=JSON.stringify(body.items),rows=(await db.prepare(`SELECT h.id,h.title,h.revision,EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND ${sourceVersionBlocked}) blocked FROM psychology_video_hits h JOIN json_each(?) selected ON json_extract(selected.value,'$.id')=h.id WHERE (h.owner_id=? OR ?=1)`).bind(selection,user.id,hitAdmin(user)).all()).results;
  if(rows.length!==body.items.length)fail('选中的来源不存在或无权删除，本次未删除任何来源。',404);
  const byId=new Map(rows.map(s=>[s.id,s]));for(const r of body.items){const s=byId.get(r.id);if(s.revision!==r.revision)fail('来源 '+s.id+' 已修改，请刷新；本次未删除任何来源。',409);if(s.blocked)fail('来源「'+s.title+'」（'+s.id+'）已有版本正在合成、待发布或尚未满清理保留期，不能整条删除；本次未删除任何来源。',409);}
  const selected=`EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.id')=h.id AND json_extract(selected.value,'$.revision')=h.revision)`,selectedBySource=`EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.id')=psychology_video_hit_versions.source_id)`,notBlocked=`NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.source_id=h.id AND ${sourceVersionBlocked})`,access=`EXISTS(SELECT 1 FROM factory_users u WHERE u.id=? AND u.active=1 AND u.role IN ('admin','operator') AND (u.role='admin' OR h.owner_id=u.id) AND EXISTS(SELECT 1 FROM json_each(u.sidebar_modules_json) grant_module WHERE grant_module.value='psychology-video-hits'))`,now=Date.now();
  return {statements:[db.prepare(`UPDATE psychology_video_hits AS h SET updated_at=CASE WHEN updated_at=? THEN updated_at+1 ELSE ? END WHERE ${selected} AND ${notBlocked} AND ${access}`).bind(now,now,selection,user.id),db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=? THEN 1 ELSE 0 END WHERE id=1').bind(body.items.length),...releaseSelectedSourcesMedia(db,body.items,now),db.prepare(`DELETE FROM psychology_video_hit_versions WHERE ${selectedBySource}`).bind(selection),db.prepare(`DELETE FROM psychology_video_hits AS h WHERE ${selected} AND ${notBlocked}`).bind(selection),db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=? THEN 1 ELSE 0 END WHERE id=1').bind(body.items.length)],result:{ok:true,deleted:body.items.length,ids:body.items.map(r=>r.id)}};
 });
}
export async function handleVideoHitCleanup(request,env,url,session){
 if(url.pathname===VIDEO_HITS_BASE+'/versions/delete')return deleteSelectedVersions(request,env,url,session);
 if(url.pathname===VIDEO_HITS_BASE+'/sources/delete')return deleteSelectedSources(request,env,url,session);
 const remove=url.pathname.match(/^\/api\/psychology-video-hits\/(vh-[a-f0-9]{32})(?:\/versions\/(\d+))?\/delete$/);
 const archive=url.pathname.match(/^\/api\/psychology-video-hits\/(vh-[a-f0-9]{32})\/(archive|restore)$/),status=url.pathname===VIDEO_HITS_BASE+'/cleanup';
 if(remove){
  if(request.method!=='POST')fail('请求方法无效。',405);
  if((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')fail('不允许跨站修改。',403);
  const user=await videoHitUser(env.DB,session?.user),db=env.DB,body=await readManagementBody(request);only(body,['requestId','revision']);
  const version=remove[2]?versionNumber(Number(remove[2])):undefined;
  return mutation(db,user,body,'delete:'+remove[1]+(version?':'+version:''),async()=>{
   const source=await sourceRow(db,remove[1],user);if(body.revision!==(version? (await versionRow(db,source.id,version,user)).revision : source.revision))fail('revision已变化，请重新读取。',409);
   const blocked=await db.prepare('SELECT COUNT(*) n FROM psychology_video_hit_versions v WHERE v.source_id=? AND '+(version?'v.version=? AND '+versionBlocked:sourceVersionBlocked)).bind(...(version?[source.id,version]:[source.id])).first();
   if(blocked.n)fail(version?'这个二创版本已提交发布、已发布或正在合成，不能删除。':'这条导入已有版本已提交发布、已发布未清理或正在合成，不能整条删除。',409);
   const now=Date.now();
   const touch='CASE WHEN updated_at=? THEN updated_at+1 ELSE ? END';
   if(version)return {statements:[db.prepare(`UPDATE psychology_video_hit_versions AS v SET updated_at=${touch} WHERE source_id=? AND version=? AND revision=? AND NOT ${versionBlocked}`).bind(now,now,source.id,version,body.revision),guard(db),...releaseMedia(db,source.id,version,now),db.prepare(`DELETE FROM psychology_video_hit_versions AS v WHERE source_id=? AND version=? AND revision=? AND NOT ${versionBlocked}`).bind(source.id,version,body.revision),guard(db)],result:{ok:true,id:source.id,version,deleted:true}};
   return {statements:[db.prepare(`UPDATE psychology_video_hits SET updated_at=${touch} WHERE id=? AND owner_id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.source_id=psychology_video_hits.id AND ${sourceVersionBlocked})`).bind(now,now,source.id,source.owner_id,source.revision),guard(db),...releaseMedia(db,source.id,undefined,now),db.prepare('DELETE FROM psychology_video_hit_versions WHERE source_id=?').bind(source.id),db.prepare('DELETE FROM psychology_video_hits WHERE id=? AND owner_id=? AND revision=?').bind(source.id,source.owner_id,source.revision),guard(db)],result:{ok:true,id:source.id,deleted:true}};
  });
 }
 if(!archive&&!status)return null;const user=await videoHitUser(env.DB,session?.user),db=env.DB;
 if(status&&request.method==='GET'){
  const images=await db.prepare("SELECT cleanup_state state,COUNT(*) count,COALESCE(SUM(size),0) bytes FROM psychology_video_hit_assets WHERE (owner_id=? OR ?=1) GROUP BY cleanup_state").bind(user.id,hitAdmin(user)).all(),videos=await db.prepare("SELECT cleanup_state state,COUNT(*) count,COALESCE(SUM(size),0) bytes FROM psychology_video_hit_videos WHERE (owner_id=? OR ?=1) GROUP BY cleanup_state").bind(user.id,hitAdmin(user)).all();
  const versions=await db.prepare("SELECT COALESCE(SUM(publish_state='published'),0) published,COALESCE(SUM(cleaned_at>0),0) cleaned,COALESCE(SUM(publish_state='published' AND cleaned_at=0),0) awaitingCleanup FROM psychology_video_hit_versions v JOIN psychology_video_hits h ON h.id=v.source_id WHERE (h.owner_id=? OR ?=1)").bind(user.id,hitAdmin(user)).first();
  const previews=await db.prepare("SELECT a.cleanup_state state,COUNT(*) count,COALESCE(SUM(a.file_size),0) bytes FROM psychology_video_assets a JOIN psychology_video_hit_render_assets r ON r.asset_id=a.id WHERE (r.owner_id=? OR ?=1) GROUP BY a.cleanup_state").bind(user.id,hitAdmin(user)).all();
  const local=await db.prepare("SELECT COUNT(*) total,COALESCE(SUM(l.cleaned_at>0),0) cleaned,COALESCE(SUM(l.cleaned_at=0 AND l.cleanup_job_id<>''),0) queued FROM psychology_video_hit_local_files l WHERE (l.owner_id=? OR ?=1)").bind(user.id,hitAdmin(user)).first();
  const errors=await db.prepare("SELECT 'image' kind,id,cleanup_error error FROM psychology_video_hit_assets WHERE (owner_id=? OR ?=1) AND cleanup_state='deleting' AND cleanup_error<>'' UNION ALL SELECT 'video',id,cleanup_error FROM psychology_video_hit_videos WHERE (owner_id=? OR ?=1) AND cleanup_state='deleting' AND cleanup_error<>'' UNION ALL SELECT 'preview',a.id,a.cleanup_error FROM psychology_video_assets a JOIN psychology_video_hit_render_assets r ON r.asset_id=a.id WHERE (r.owner_id=? OR ?=1) AND a.cleanup_state='deleting' AND a.cleanup_error<>'' UNION ALL SELECT 'local',l.job_id,j.error FROM psychology_video_hit_local_files l JOIN factory_jobs j ON j.id=l.cleanup_job_id WHERE (l.owner_id=? OR ?=1) AND l.cleaned_at=0 AND j.status='failed' AND j.error<>'' LIMIT 10").bind(user.id,hitAdmin(user),user.id,hitAdmin(user),user.id,hitAdmin(user),user.id,hitAdmin(user)).all();
  return json({previews:previews.results,local,errors:errors.results,policy:{retainOriginals:true,maxActiveVersions:20,graceHours:24,orphanHours:24,failedRetryDays:7,intervalMinutes:60,localStaleMinutes:15},images:images.results,videos:videos.results,versions});
 }
 if(!archive||request.method!=='POST')fail('请求方法无效。',405);
 if((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')fail('不允许跨站修改。',403);
 const body=await readManagementBody(request);only(body,['requestId','revision']);
 return mutation(db,user,body,archive[2]+':'+archive[1],async()=>{
  if(archive[2]==='restore'){const h=await sourceRow(db,archive[1],user);if(body.revision!==h.revision)fail('revision已变化。',409);if(!h.archived_at)fail('来源已在进行中。',409);return {statements:[db.prepare('UPDATE psychology_video_hits SET archived_at=0,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND archived_at>0').bind(h.id,h.owner_id,h.revision),guard(db)],result:{ok:true,id:h.id,archivedAt:0,revision:h.revision+1}};}
  const h=await sourceRow(db,archive[1],user);if(h.archived_at)fail('来源已归档，原选题与原图仍然保留。',409);if(body.revision!==h.revision)fail('revision已变化。',409);
  const counts=await db.prepare("SELECT COUNT(*) n,SUM(publish_state<>'published') pending FROM psychology_video_hit_versions WHERE source_id=?").bind(h.id).first();
  if(!counts.n||counts.pending)fail('需等全部已创建版本确认发布成功，才能归档来源。',409);
  const now=Date.now();return {statements:[db.prepare("UPDATE psychology_video_hits SET archived_at=?,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND archived_at=0 AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions v WHERE v.source_id=psychology_video_hits.id AND v.publish_state<>'published')").bind(now,h.id,h.owner_id,h.revision),guard(db)],result:{ok:true,id:h.id,archivedAt:now,revision:h.revision+1}};
 });
}

// Called only after the common worker bearer-token check in jobs.js.
export async function handleVideoHitWorkerCleanup(request,env,url){
 const match=url.pathname.match(/^\/api\/worker\/psychology-video-hits\/cleanup\/([a-zA-Z0-9_-]+)(\/done)?$/);if(!match)return null;
 if(request.method!=='POST')fail('请求方法无效。',405);
 const job=await env.DB.prepare('SELECT * FROM factory_jobs WHERE id=?').bind(match[1]).first(),worker=request.headers.get('x-factory-worker');
 if(!job||job.type!=='psychology-video-cleanup'||job.status!=='running'||!worker||job.worker_id!==worker)fail('此清理任务不属于当前接单工人。',403);
 const p=JSON.parse(job.payload_json||'{}'),file=await env.DB.prepare(`SELECT l.*,v.cleaned_at version_cleaned_at,v.publish_state,u.username FROM psychology_video_hit_local_files l JOIN psychology_video_hit_versions v ON v.source_id=l.source_id AND v.version=l.version JOIN factory_users u ON u.id=l.owner_id WHERE l.cleanup_job_id=? AND NOT ${localJobHold}`).bind(job.id,Date.now()-RETRY_MS).first();
 if(!file||file.worker_id!==worker||file.username!==job.created_by||file.publish_state!=='published'||!file.version_cleaned_at||p.targetWorkerId!==worker||p.videoHitCleanup?.renderJobId!==file.job_id||p.videoHitCleanup?.fileName!==file.file_name||file.file_name!==file.job_id+'.mp4')fail('成片清理条件未满足。',409);
 if(!match[2]){
  const body=await readManagementBody(request);only(body,['outputPath']);
  if(body.outputPath!==undefined){
   const location=body.outputPath,parts=typeof location==='string'?location.split(/[\\/]/):[];
   if(typeof location!=='string'||location.length>4096||/[\x00-\x1f]/.test(location)||!(/^(?:[A-Za-z]:[\\/]|[\\/]{2}|\/)/.test(location))||parts.at(-1)!==file.file_name||parts.some(part=>part==='..'||part==='.'))fail('记录的成片路径或文件名无效。');
   if(file.output_path&&file.output_path!==location)fail('原成片路径已记录，不能改写。',409);
   await env.DB.batch([env.DB.prepare("UPDATE psychology_video_hit_local_files SET output_path=? WHERE job_id=? AND cleanup_job_id=? AND cleaned_at=0 AND (output_path='' OR output_path=?) AND EXISTS(SELECT 1 FROM factory_jobs j WHERE j.id=? AND j.status='running' AND j.worker_id=?)").bind(location,file.job_id,job.id,location,job.id,worker),guard(env.DB)]);
   file.output_path=location;
  }
 }
 if(match[2])await env.DB.prepare('UPDATE psychology_video_hit_local_files SET cleaned_at=? WHERE job_id=? AND cleanup_job_id=? AND cleaned_at=0').bind(Date.now(),file.job_id,job.id).run();
 return json({ok:true,renderJobId:file.job_id,fileName:file.file_name,outputPath:file.output_path||'',cleanedAt:file.cleaned_at||0});
}
