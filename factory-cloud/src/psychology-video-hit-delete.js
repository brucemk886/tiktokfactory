import {videoHitUser,mutation} from './psychology-video-hits.js';
import {hitAdmin} from './psychology-video-hit-access.js';
import {readManagementBody} from './psychology-management-api.js';
import {only,fail} from '../../scripts/psychology-video-hit-contract.js';
// Rechecked in the mutation transaction: no active render, frozen publication or historical use.
const held=`(v.publish_item_id<>'' OR v.publish_state<>'' OR v.published_at>0 OR
 EXISTS(SELECT 1 FROM psychology_peer_account_usage used WHERE used.source_id=v.source_id||':v'||v.version) OR
 EXISTS(SELECT 1 FROM psychology_publish_items item WHERE item.source_id=v.source_id||':v'||v.version) OR
 EXISTS(SELECT 1 FROM factory_jobs j WHERE j.status IN ('queued','running') AND
 (j.id=v.render_job_id OR
 (json_extract(j.payload_json,'$.videoRemix.sourceId')=v.source_id AND json_extract(j.payload_json,'$.videoRemix.version')=v.version) OR
 (json_extract(j.payload_json,'$.videoHitOrigin.sourceId')=v.source_id AND json_extract(j.payload_json,'$.videoHitOrigin.version')=v.version) OR
 (json_extract(j.payload_json,'$.generation.videoRemix.sourceId')=v.source_id AND json_extract(j.payload_json,'$.generation.videoRemix.version')=v.version))))`;
export async function handleVideoHitDelete(request,env,url,session){
 if(url.pathname!=='/api/psychology-video-hits/versions/delete')return null;
 const db=env.DB,user=await videoHitUser(db,session?.user);
 if(request.method!=='POST')fail('请求方法无效。',405);
 if((request.headers.get('origin')&&request.headers.get('origin')!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')fail('不允许跨站修改。',403);
 const body=await readManagementBody(request);only(body,['requestId','items']);
 if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100)fail('每次请选择 1–100 条素材。');
 const keys=new Set();
 for(const r of body.items){
  if(!r||typeof r!=='object'||Array.isArray(r))fail('素材标识无效。');only(r,['sourceId','version','revision']);
  if(!/^vh-[a-f0-9]{32}$/.test(r.sourceId||'')||!Number.isSafeInteger(r.version)||r.version<1||r.version>2147483647||!Number.isSafeInteger(r.revision)||r.revision<1)fail('素材标识或 revision 无效。');
  const key=r.sourceId+':v'+r.version;if(keys.has(key))fail('请勿重复选择同一素材。');keys.add(key);
 }
 return mutation(db,user,body,'versions.delete',async()=>{
  const rows=(await db.prepare(`SELECT v.*,${held} held FROM psychology_video_hit_versions v
   JOIN psychology_video_hits h ON h.id=v.source_id
   JOIN json_each(?) selected ON json_extract(selected.value,'$.sourceId')=v.source_id AND json_extract(selected.value,'$.version')=v.version
   WHERE (h.owner_id=? OR ?=1)`).bind(JSON.stringify(body.items),user.id,hitAdmin(user)).all()).results;
  if(rows.length!==body.items.length)fail('选中的素材不存在或无权删除，本次未删除任何素材。',404);
  const byKey=new Map(rows.map(v=>[v.source_id+':v'+v.version,v]));
  for(const r of body.items){const v=byKey.get(r.sourceId+':v'+r.version),label='素材 '+r.sourceId+':v'+r.version;
   if(v.deleted_at)fail(label+' 已删除，请刷新列表。',409);
   if(v.revision!==r.revision)fail(label+' 已修改，请刷新后重新选择；本次未删除任何素材。',409);
   if(v.held||v.cleaned_at)fail(label+' 已进入生成或发布流程，暂不能删除；本次未删除任何素材。',409);
  }
  const now=Date.now(),statements=[];
  // Fresh saved grant, role and ownership also guard a revocation between reading and commit.
  const access=`EXISTS(SELECT 1 FROM psychology_video_hits h JOIN factory_users u ON u.id=? AND u.active=1
   WHERE h.id=v.source_id AND u.role IN ('admin','operator') AND (u.role='admin' OR h.owner_id=u.id)
   AND EXISTS(SELECT 1 FROM json_each(u.sidebar_modules_json) grant_module WHERE grant_module.value='psychology-video-hits'))`;
  const selection=JSON.stringify(body.items);
  statements.push(db.prepare(`UPDATE psychology_video_hit_versions AS v SET deleted_at=?,cleaned_at=?,enabled=0,caption='',script='',video_asset_id='',
   cleaned_frame_count=(SELECT COUNT(*) FROM psychology_video_hit_frames f WHERE f.source_id=v.source_id AND f.version=v.version),revision=revision+1,updated_at=?
   WHERE EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.sourceId')=v.source_id AND json_extract(selected.value,'$.version')=v.version AND json_extract(selected.value,'$.revision')=v.revision)
   AND deleted_at=0 AND cleaned_at=0 AND NOT ${held} AND ${access}`).bind(now,now,now,selection,user.id),
   db.prepare('UPDATE psychology_video_hit_guards SET ok=CASE WHEN changes()=? THEN 1 ELSE 0 END WHERE id=1').bind(body.items.length),
   db.prepare(`DELETE FROM psychology_video_hit_frames AS f WHERE EXISTS(SELECT 1 FROM json_each(?) selected WHERE json_extract(selected.value,'$.sourceId')=f.source_id AND json_extract(selected.value,'$.version')=f.version)`).bind(selection));
  return {statements,result:{ok:true,deleted:body.items.length,items:body.items.map(r=>({sourceId:r.sourceId,version:r.version,materialId:r.sourceId+':v'+r.version})),deletedAt:now}};
 });
}
