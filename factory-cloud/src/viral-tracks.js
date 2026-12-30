import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';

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
    const name = field(track?.name, 80, '赛道名', true);
    if (!Array.isArray(track.accounts) || !track.accounts.length) fail(name + ' 缺少账号');
    for (const a of track.accounts) {
      const handle = field(a?.handle, 50, '账号', true).replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_.]{1,48}$/.test(handle)) fail('请填写 TikTok 用户名');
      const key = prefix + name.toLowerCase() + ':' + handle;
      if (rows.has(key)) fail(name + ' 重复账号 @' + handle);
      for (const k of ['followers','views']) {
        if (a[k] != null && (!Number.isSafeInteger(a[k]) || a[k] < 0)) fail(handle + ' 的 ' + k + ' 须为非负整数');
      }
      const status = a.status ?? 'unknown';
      if (!['recent','boundary','history','extra','unknown'].includes(status)) fail('未知分类 ' + handle);
      if (status === 'recent' && !(a.views >= 1000000)) fail(handle + ' 缺少近七天百万播放证据');
      const videoId = field(a.videoId, 24, '视频 ID');
      if (videoId && !/^\d{6,24}$/.test(videoId)) fail('视频 ID 须为数字字符串');
      rows.set(key, {asOf, track:name, handle, status, followers:a.followers ?? null, views:a.views ?? null,
        videoId, display:field(a.display,100,'昵称'), style:field(a.style,180,'画风'),
        frequency:field(a.frequency,120,'更新频率'), evidence:field(a.evidence,500,'播放说明')});
      if (rows.size > 200) fail('每次最多导入 200 个账号');
    }
  }
  return rows;
}

// One shared research directory, entirely separate from the automation and posting tables.
export async function viralTracks(request, db, user) {
  if (request.method === 'GET') {
    const {results} = await db.prepare("SELECT value_json FROM factory_kv WHERE key GLOB 'benchmark-viral:*' ORDER BY updated_at DESC,key").all();
    return json({accounts:results.map(r => JSON.parse(r.value_json)), canImport:user.role === 'admin'});
  }
  if (request.method !== 'POST') fail('不支持此方法',405);
  if (user.role !== 'admin') fail('仅管理员可导入调研数据',403);
  const rows = normalizeResearch(await readJson(request));
  const now = Date.now();
  const results = await db.batch([...rows].map(([key,row]) => db.prepare(
    "INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE json_extract(factory_kv.value_json,'$.asOf') <= json_extract(excluded.value_json,'$.asOf') RETURNING key"
  ).bind(key,JSON.stringify(row),now)));
  const saved = results.filter(r => r.results.length).length;
  return json({saved, skippedOlder:rows.size-saved});
}
