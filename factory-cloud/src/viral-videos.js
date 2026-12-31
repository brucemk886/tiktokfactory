import { category, trackNames, directory, filterLearning } from './viral-categories.js';
import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';

const prefix = 'benchmark-video:';
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value)
    fail('日期请使用 YYYY-MM-DD');
  return value;
}
function text(value, limit, label) {
  if (typeof value !== 'string' || value.length > limit || !value.trim()) fail(label+' 无效，最多 '+limit+' 字');
  return value.trim();
}
function normalize(body) {
  const asOf = date(body?.asOf);
  if (!Array.isArray(body.videos) || !body.videos.length || body.videos.length > 200) fail('每批须包含 1–200 条视频');
  const seen = new Set();
  return body.videos.map(v => {
    const track = category(text(v?.track,80,'赛道'));
    const handle = text(v.handle,50,'账号').replace(/^@/,'').toLowerCase();
    const videoId = text(v.videoId,24,'视频 ID');
    if (!/^[a-z0-9_.]{1,48}$/.test(handle) || !/^\d{6,24}$/.test(videoId)) fail('请检查账号和视频 ID');
    if (seen.has(videoId)) fail('本批重复视频 '+videoId);
    seen.add(videoId);
    const sample = {};
    for (const k of ['views','likes','comments','shares','saves']) {
      if (v[k] == null) continue;
      if (!Number.isSafeInteger(v[k]) || v[k]<0) fail(k+' 必须为非负整数');
      sample[k] = v[k];
    }
    if (!Object.keys(sample).length) fail('至少填写一项播放或互动指标');
    const meta = {videoId,track,handle,asOf};
    if (v.publishedAt != null) {
      const stamp = text(v.publishedAt,40,'发布时间');
      if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$/.test(stamp) || !Number.isFinite(Date.parse(stamp))) fail('发布时间须包含时区');
      date(stamp.slice(0,10));
      meta.publishedAt = new Date(stamp).toISOString();
      meta.publishedOn = new Date(Date.parse(stamp)+28800000).toISOString().slice(0,10);
      if (meta.publishedOn > asOf || (v.publishedOn && v.publishedOn!==meta.publishedOn)) fail('请核对北京时间发布日期');
    }
    if (v.coverUrl != null) {
      const cover = text(v.coverUrl,2048,'封面链接');
      let u;
      try { u = new URL(cover); } catch { fail('封面链接无效'); }
      if (u.protocol!=='https:' || u.username || u.password || !/(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktok\.com|tiktokv\.com|tiktokaitool\.com)$/.test(u.hostname)) fail('请提供 TikTok 或工厂 HTTPS 封面');
      meta.coverUrl = u.href;
    }
    if (track.toLowerCase()==='learning' && v.style) meta.style=text(v.style,180,'画风');
    if (v.title != null) meta.title = text(v.title,500,'标题');
    if (v.publishedOn != null) {
      meta.publishedOn = date(v.publishedOn);
      if (meta.publishedOn > asOf) fail('发布日期不能晚于采集日期');
    }
    return {meta,sample};
  });
}

function present(row, detail) {
  const {samples={},...v} = JSON.parse(row.value_json);
  const days = Object.keys(samples).sort().reverse();
  const current = samples[days[0]];
  const previousDate = days.slice(1).find(day=>samples[day].views!=null);
  const prior = samples[previousDate];
  return {...v,url:'https://www.tiktok.com/@'+v.handle+'/video/'+v.videoId,
    latest:current ? {asOf:days[0],...current} : null,
    previousDate:previousDate || null, growth:prior && current.views!=null ? current.views-prior.views : null,
    ...(detail ? {history:days.map(asOf=>({asOf,...samples[asOf]}))} : {})};
}

export async function viralVideos(request, db, user, url) {
  if (request.method === 'GET') {
    const dir=await directory(db);
    const id = url.searchParams.get('videoId');
    if (id !== null) {
      if (!/^\d{6,24}$/.test(id)) fail('视频 ID 无效');
      const row = await db.prepare('SELECT value_json FROM factory_kv WHERE key=?').bind(prefix+id).first();
      if (!row || !dir.visible(JSON.parse(row.value_json))) fail('视频不存在',404);
      return json({video:present(row,true)});
    }
    const cursor = url.searchParams.get('cursor') || '';
    if (cursor && !/^\d{6,24}$/.test(cursor)) fail('cursor 无效');
    const videos=[];
    let after=prefix+cursor;
    while (videos.length<201) {
      const {results}=await db.prepare("SELECT key,value_json FROM factory_kv WHERE key GLOB 'benchmark-video:*' AND key>? ORDER BY key LIMIT 201").bind(after).all();
      videos.push(...results.map(r=>present(r,false)).filter(dir.visible));
      if (results.length<201) break;
      after=results.at(-1).key;
    }
    return json({videos:videos.slice(0,200),trackNames:trackNames(videos,dir),nextCursor:videos.length>200 ? videos[199].videoId : null});
  }
  if (request.method !== 'POST') fail('不支持此方法',405);
  if (user.role !== 'admin') fail('仅管理员可导入视频监控数据',403);
  const input=normalize(await readJson(request));
  const dir=await directory(db);
  const blocked=new Set();
  const learning=new Map(input.map(r=>r.meta).filter(v=>v.track.toLowerCase()==='learning').map(v=>[v.videoId,v]));
  if (dir.removed.length || learning.size) {
    const {results}=await db.prepare("SELECT value_json FROM factory_kv WHERE key IN (SELECT 'benchmark-video:'||value FROM json_each(?))").bind(JSON.stringify(input.map(r=>r.meta.videoId))).all();
    for (const row of results) {
      const v=JSON.parse(row.value_json);
      if (!dir.visible(v)) blocked.add(v.videoId);
      const incoming=learning.get(v.videoId);
      if (incoming && !incoming.style && v.handle===incoming.handle && v.track.toLowerCase()==='learning') incoming.style=v.style;
    }
  }
  const visible=input.filter(({meta})=>dir.visible(meta) && !blocked.has(meta.videoId));
  const {rejected,...counts}=await filterLearning(db,visible.map(v=>v.meta));
  const rows=visible.filter(v=>!rejected.has(v.meta));
  const skippedDeleted=input.length-visible.length;
  if (!rows.length) return json({saved:0,skippedDeleted,...counts});
  const now = Date.now();
  // Keep one sample per calendar day. Backfills cannot replace newer metadata.
  const sql = `INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET value_json=json_patch(factory_kv.value_json,
      CASE WHEN json_extract(factory_kv.value_json,'$.asOf') > json_extract(excluded.value_json,'$.asOf')
        THEN json_object('samples',json_extract(excluded.value_json,'$.samples'))
        ELSE excluded.value_json END), updated_at=excluded.updated_at`;
  await db.batch(rows.map(({meta,sample})=>db.prepare(sql).bind(prefix+meta.videoId,
    JSON.stringify({...meta,samples:{[meta.asOf]:sample}}),now)));
  return json({saved:rows.length,skippedDeleted,...counts});
}
