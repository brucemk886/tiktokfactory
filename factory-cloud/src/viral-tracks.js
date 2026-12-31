import { category, trackNames, directory, filterLearning } from './viral-categories.js';
import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';

import { kvGet, kvSet } from './kv.js';

export const WATCH = 'viral-watch';
export async function watchViral(request, db, user) {
  if (request.method !== 'POST') fail('不支持此方法',405);
  if (user.role !== 'admin') fail('仅管理员可加入监控',403);
  const {track:rawTrack,handle} = (await readJson(request)) || {};
  const track=category(String(rawTrack));
  const a = await kvGet(db,prefix + String(track).toLowerCase() + ':' + handle,null);
  if (!a || !(await directory(db)).visible(a) || a.handle !== handle || a.track !== track) fail('调研账号不存在',404);
  const now = Date.now();
  await db.prepare(`INSERT INTO psychology_benchmark_accounts
    (id,owner_id,platform,handle,display_name,profile_url,import_source,style_preset,notes,created_at,updated_at)
    SELECT ?,?,'tiktok',?,?,?,?,?,?,?,?
    WHERE NOT EXISTS (SELECT 1 FROM psychology_benchmark_accounts WHERE platform='tiktok' AND handle=? COLLATE NOCASE)`)
    .bind('bm-'+crypto.randomUUID().replaceAll('-','').slice(0,24), user.id, '@'+handle, a.display,
      'https://www.tiktok.com/@'+handle, WATCH, WATCH, a.track+' · 仅监控，不自动复刻', now, now,'@'+handle).run();
  return json({ok:true});
}

export async function recordWatch(db, id, posts, now) {
  const day = new Date(now+8*3600000).toISOString().slice(0,10);
  const key = 'viral-monitor:'+id;
  const prior = await kvGet(db,key,[]);
  const valid = posts.filter(p => {
    const at = p.createTime < 1e12 ? p.createTime*1000 : p.createTime;
    return at <= now && at >= now-7*86400000;
  }).sort((a,b)=>b.playCount-a.playCount);
  const sample = {day, count:valid.length, views:valid[0]?.playCount ?? null, videoId:valid[0]?.videoId || ''};
  await kvSet(db,key,[...prior.filter(r=>r.day!==day),sample].slice(-30));
}

const prefix = 'benchmark-viral:';
export function normalizeResearch(body) {
  const { asOf, tracks } = body || {};
  if (typeof asOf !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(asOf)
    || !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0,10) !== asOf)
    fail('asOf 请填写调研日期 YYYY-MM-DD');
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > 50) fail('每批提交 1–50 个赛道');
  const rows = new Map();
  function field(value, max, label, required = false) {
    const s = value ?? '';
    if (typeof s !== 'string' || s.length > max || (required && !s.trim())) fail(label + ' 格式错误，最多 ' + max + ' 字');
    return s.trim();
  }
  for (const track of tracks) {
    const name = category(field(track?.name, 80, '赛道名', true));
    if (!Array.isArray(track.accounts) || !track.accounts.length) fail(name + ' 缺少账号');
    for (const a of track.accounts) {
      const handle = field(a?.handle, 50, '账号', true).replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_.]{1,48}$/.test(handle)) fail('请填写 TikTok 用户名');
      const key = prefix + name.toLowerCase() + ':' + handle;
      if (rows.has(key)) fail(name + ' 重复账号 @' + handle);
      for (const k of ['followers','views','likes']) {
        if (a[k] != null && (!Number.isSafeInteger(a[k]) || a[k] < 0)) fail(handle + ' 的 ' + k + ' 须为非负整数');
      }
      const status = a.status ?? 'unknown';
      if (!['recent','boundary','history','extra','unknown'].includes(status)) fail('未知分类 ' + handle);
      if (status === 'recent' && !(a.views >= 1000000)) fail(handle + ' 缺少近七天百万播放证据');
      const videoId = field(a.videoId, 24, '视频 ID');
      if (videoId && !/^\d{6,24}$/.test(videoId)) fail('视频 ID 须为数字字符串');
      rows.set(key, {asOf, track:name, handle, status, followers:a.followers ?? null, views:a.views ?? null, likes:a.likes ?? null,
        videoId, display:field(a.display,100,'昵称'), style:field(a.style,180,'画风'),
        frequency:field(a.frequency,120,'更新频率'), evidence:field(a.evidence,500,'播放说明')});
      if (rows.size > 200) fail('每次最多导入 200 个账号');
    }
  }
  return rows;
}

// One shared research directory, entirely separate from the automation and posting tables.
export async function viralTracks(request, db, user, scanEnabled) {
  if (request.method === 'GET') {
    const {results} = await db.prepare("SELECT value_json FROM factory_kv WHERE key GLOB 'benchmark-viral:*' ORDER BY updated_at DESC,key").all();
    const monitors = await db.prepare(`SELECT a.handle,a.enabled,a.import_source,a.style_preset,a.last_synced_at,k.value_json
      FROM psychology_benchmark_accounts a LEFT JOIN factory_kv k ON k.key='viral-monitor:'||a.id
      WHERE a.platform='tiktok' AND (a.owner_id=? OR ?=1) ORDER BY a.enabled,a.last_synced_at`)
      .bind(user.id, Number(user.role==='admin')).all();
    const byHandle = new Map(monitors.results.map(m=>[m.handle.toLowerCase(),{
      enabled:Boolean(m.enabled), watchOnly:m.import_source===WATCH && m.style_preset===WATCH, synced:m.last_synced_at,
      samples:JSON.parse(m.value_json || '[]')
    }]));
    const dir=await directory(db);
    const accounts = results.map(r=>{
      const a = JSON.parse(r.value_json);
      return {...a, monitor:byHandle.get('@'+a.handle) || null};
    }).filter(dir.visible);
    const videoTracks=await db.prepare("SELECT DISTINCT json_extract(value_json,'$.track') AS track FROM factory_kv WHERE key GLOB 'benchmark-video:*'").all();
    return json({accounts,trackNames:trackNames([...videoTracks.results,...accounts],dir),scanEnabled,canImport:user.role==='admin'});
  }
  if (request.method !== 'POST') fail('不支持此方法',405);
  if (user.role !== 'admin') fail('仅管理员可导入调研数据',403);
  const rows = normalizeResearch(await readJson(request));
  const now = Date.now();
  const dir=await directory(db);
  const visible=[...rows].filter(([,r])=>dir.visible(r));
  const {rejected,...counts}=await filterLearning(db,visible.map(([,r])=>r));
  const active=visible.filter(([,r])=>!rejected.has(r));
  const skippedDeleted=rows.size-visible.length;
  if (!active.length) return json({saved:0,skippedOlder:0,skippedDeleted,...counts});
  const results = await db.batch(active.map(([key,row]) => db.prepare(
    `INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?)
     ON CONFLICT(key) DO UPDATE SET value_json=json_set(excluded.value_json,'$.history',
       json(CASE WHEN json_extract(value_json,'$.asOf')=json_extract(excluded.value_json,'$.asOf')
         THEN coalesce(json_extract(value_json,'$.history'),'[]')
         ELSE json_insert(coalesce(json_extract(value_json,'$.history'),'[]'),'$[#]',
           json_object('asOf',json_extract(value_json,'$.asOf'),'status',json_extract(value_json,'$.status'),
             'likes',json_extract(value_json,'$.likes'),'followers',json_extract(value_json,'$.followers'),'views',json_extract(value_json,'$.views'))) END)),
       updated_at=excluded.updated_at
     WHERE json_extract(value_json,'$.asOf') <= json_extract(excluded.value_json,'$.asOf') RETURNING key`
  ).bind(key,JSON.stringify(row),now)));
  const saved = results.filter(r => r.results.length).length;
  return json({saved, skippedOlder:active.length-saved,skippedDeleted,...counts});
}
