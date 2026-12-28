import { json } from './http.js';
import { check, q, sendMedia } from './studio-library.js';

const route = '/api/worker/studio-comparisons/';
const pair = `FROM psychology_studio_renders r
  JOIN psychology_studio_scripts s ON s.id=r.script_id AND s.owner_id=r.owner_id
  LEFT JOIN psychology_studio_scripts o ON o.id=s.remix_of AND o.owner_id=r.owner_id
  JOIN psychology_studio_media m ON m.id=COALESCE(NULLIF(s.media_id,''),o.media_id) AND m.owner_id=r.owner_id AND m.content_type LIKE 'video/%'
  JOIN psychology_video_assets a ON a.id=r.video_asset_id AND a.status='ready' AND a.cleanup_state='active'`;
const active = "r.status='done' AND r.removed_at=0";
const key = id => 'studio-comparisons/' + id + '.mp4';

export async function readComparison(request,env,user,id) {
  const row = await q(env.DB,`SELECT c.lease ${pair} JOIN studio_comparisons c ON c.id=r.id AND c.source=m.id AND c.asset=a.id
    WHERE r.owner_id=? AND r.id=? AND ${active} AND c.state='ready'`,user.id,id).first();
  return sendMedia(request,env,row && {r2_key:key(row.lease),content_type:'video/mp4'});
}

export async function comparisons(request,env,url) {
  if (!url.pathname.startsWith(route)) return null;
  const sub = url.pathname.slice(route.length), db = env.DB, now = Date.now();
  if (sub==='claim' && request.method==='POST') {
    const job = await q(db,`INSERT INTO studio_comparisons(id,asset,source,lease,updated)
      SELECT r.id,a.id,m.id,?,? ${pair} LEFT JOIN studio_comparisons c ON c.id=r.id
      WHERE ${active} AND (c.id IS NULL OR (c.state='working' AND c.updated<? AND c.tries<3))
      ORDER BY r.created_at DESC LIMIT 1
      ON CONFLICT(id) DO UPDATE SET lease=excluded.lease,updated=excluded.updated,tries=tries+1,
        source=excluded.source,asset=excluded.asset
      RETURNING id,asset,source,lease`,crypto.randomUUID(),now,now-1800000).first();
    return json({job:job||null});
  }
  const lease = sub.match(/^([a-f0-9-]{36})$/)?.[1];
  check(lease && request.method==='PUT','请求无效');
  const hash=url.searchParams.get('hash');
  check(/^[0-9a-f]{64}$/.test(hash||''),'缺少文件校验值');
  const done=await q(db,"SELECT 1 FROM studio_comparisons WHERE lease=? AND state='ready'",lease).first();
  if(done)return json({ok:true});
  const valid = await q(db,`SELECT c.id ${pair} JOIN studio_comparisons c ON c.id=r.id AND c.source=m.id AND c.asset=a.id
    WHERE ${active} AND c.lease=? AND c.state='working'`,lease).first();
  check(valid,'任务已失效',409);
  const size = Number(request.headers.get('content-length'));
  check(size>100 && size<=95*1024*1024 && request.headers.get('content-type')==='video/mp4','对比视频须为 95 MB 以内的 MP4');
  await env.ARCHIVE.put(key(lease),request.body,{sha256:hash,httpMetadata:{contentType:'video/mp4'}});
  const result = await q(db,`UPDATE studio_comparisons SET state='ready',updated=? WHERE lease=? AND state='working'
    AND EXISTS(SELECT 1 FROM psychology_studio_renders r WHERE r.id=studio_comparisons.id AND ${active})`,Date.now(),lease).run();
  if (!result.meta.changes) { await env.ARCHIVE.delete(key(lease)); check(false,'成片已移除',409); }
  return json({ok:true});
}
