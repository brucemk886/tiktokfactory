import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';
import { category } from './viral-categories.js';

// Reversible research curation. Source observations stay in place and later imports cannot undo a decision.
const HIDDEN_ACCOUNT = 'viral-hidden:account:';
const HIDDEN_VIDEO = 'viral-hidden:video:';
const MOVED = 'viral-moved:';
const ACCOUNTS = 'benchmark-viral:';
const VIDEOS = 'benchmark-video:';

async function read(db, prefix) {
  const {results} = await db.prepare('SELECT key,value_json FROM factory_kv WHERE key GLOB ?').bind(prefix+'*').all();
  return results.map(r=>({key:r.key,...JSON.parse(r.value_json)}));
}

export async function loadCuration(db) {
  const [hidden,moved] = await Promise.all([read(db,'viral-hidden:'),read(db,MOVED)]);
  const handles = new Set(hidden.filter(r=>r.key.startsWith(HIDDEN_ACCOUNT)).map(r=>r.handle));
  const videoIds = new Set(hidden.filter(r=>r.key.startsWith(HIDDEN_VIDEO)).map(r=>r.videoId));
  const tracks = new Map(moved.map(r=>[r.handle,r.track]));
  return {
    hidden,
    account: a => !handles.has(a.handle),
    video: v => !handles.has(v.handle) && !videoIds.has(v.videoId),
    track: item => tracks.get(item.handle) || item.track
  };
}

function strings(value, pattern, label) {
  const list = value ?? [];
  if (!Array.isArray(list) || list.length > 200 || list.some(x=>typeof x !== 'string')) fail(label+' 须为最多 200 条的字符串数组');
  const clean = [...new Set(list.map(x=>x.trim().replace(/^@/,'').toLowerCase()))];
  if (clean.some(x=>!pattern.test(x))) fail('请检查 '+label);
  return clean;
}

export async function curateViral(request, db, user, action) {
  if (request.method === 'GET') {
    if (action !== 'removed') fail('未知操作',404);
    const [{hidden},accounts,videos] = await Promise.all([loadCuration(db),read(db,ACCOUNTS),read(db,VIDEOS)]);
    const list = (prefix,key,source) => hidden.filter(r=>r.key.startsWith(prefix)).map(({key:_,...r})=>{
      const item = source.find(x=>x[key]===r[key]);
      return {...r,track:item?.track || '',display:item?.display || item?.title || '',...(key==='videoId'?{handle:item?.handle || ''}:{})};
    }).sort((a,b)=>b.at-a.at);
    return json({accounts:list(HIDDEN_ACCOUNT,'handle',accounts),videos:list(HIDDEN_VIDEO,'videoId',videos)});
  }
  if (request.method !== 'POST' || !['remove','restore','move'].includes(action)) fail('不支持此操作',405);
  if (user.role !== 'admin') fail('仅管理员可以整理爆款赛道',403);
  const body = (await readJson(request)) || {};
  const handles = strings(body.handles,/^[a-z0-9_.]{1,48}$/,'handles');
  const videoIds = strings(body.videoIds,/^\d{6,24}$/,'videoIds');
  if (!handles.length && !videoIds.length) fail('请选择账号或视频');
  const now = Date.now();
  const statements = [];
  const remove = key => statements.push(db.prepare('DELETE FROM factory_kv WHERE key=?').bind(key));
  const put = (key,value) => statements.push(db.prepare(`INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`).bind(key,JSON.stringify(value),now));
  if (action === 'restore') {
    for (const handle of handles) remove(HIDDEN_ACCOUNT+handle);
    for (const videoId of videoIds) remove(HIDDEN_VIDEO+videoId);
    await db.batch(statements);
    return json({restored:statements.length});
  }

  const accounts = await read(db,ACCOUNTS);
  const missing = handles.filter(h=>!accounts.some(a=>a.handle===h));
  if (missing.length) fail('账号不存在：'+missing.map(h=>'@'+h).join('、'),404);
  if (action === 'remove') {
    if (videoIds.length) {
      const known = new Set((await read(db,VIDEOS)).map(v=>v.videoId));
      const absent = videoIds.filter(id=>!known.has(id));
      if (absent.length) fail('视频不存在：'+absent.join('、'),404);
    }
    const reason = body.reason ?? '';
    if (typeof reason !== 'string' || reason.length > 200) fail('移除原因最多 200 字');
    const note = {reason:reason.trim(),at:now,by:user.username || user.id};
    for (const handle of handles) put(HIDDEN_ACCOUNT+handle,{handle,...note});
    for (const videoId of videoIds) put(HIDDEN_VIDEO+videoId,{videoId,...note});
    await db.batch(statements);
    return json({removed:statements.length});
  }

  if (videoIds.length) fail('视频跟随账号换赛道，请填写 handles');
  if (typeof body.track !== 'string' || !body.track.trim() || body.track.trim().length > 80) fail('请填写赛道名，最多 80 字');
  const wanted = category(body.track.trim());
  const track = accounts.find(a=>a.track.toLowerCase()===wanted.toLowerCase())?.track || wanted;
  for (const handle of handles) {
    const rows = accounts.filter(a=>a.handle===handle);
    if (rows.length > 1) fail('@'+handle+' 同时在多个赛道，不能直接换赛道',409);
    statements.push(db.prepare("UPDATE factory_kv SET key=?,value_json=json_set(value_json,'$.track',?) WHERE key=?")
      .bind(ACCOUNTS+track.toLowerCase()+':'+handle,track,rows[0].key));
    statements.push(db.prepare(`UPDATE factory_kv SET value_json=json_set(value_json,'$.track',?)
      WHERE key GLOB 'benchmark-video:*' AND json_extract(value_json,'$.handle')=?`).bind(track,handle));
    put(MOVED+handle,{handle,track,from:rows[0].track,at:now,by:user.username || user.id});
  }
  await db.batch(statements);
  return json({moved:handles.length,track});
}
