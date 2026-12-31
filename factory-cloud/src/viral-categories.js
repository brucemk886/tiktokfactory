import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';

export const learningRule='Learning 跳过所有 3D 和 2D/3D 混合账号与视频。采集前先看画风，无法确认时跳过。新账号和独立视频填写 style，指标更新可沿用已知账号画风。';

// Existing daily metrics may omit the style. New Learning entries need a classification.
export async function filterLearning(db,rows) {
  const learning=rows.filter(r=>r.track.toLowerCase()==='learning');
  const rejected=new Set();
  let skipped3D=0, skippedUnclassified=0;
  if (learning.length) {
    const {results}=await db.prepare("SELECT value_json->>'handle' handle,value_json->>'style' style FROM factory_kv WHERE key GLOB 'benchmark-viral:learning:*'").all();
    const known=new Map(results.map(r=>[r.handle,r.style]));
    for (const row of learning) {
      const style=row.style?.trim() || known.get(row.handle);
      const description=[style,row.title,row.display].join(' ').normalize('NFKC');
      if (/(?:^|[^0-9])3[\s-]*d(?!ays?\b)|三维|立体动画|three[- ]dimensional|\bCGI\b|\bBlender\b/i.test(description)) {
        skipped3D++;
      } else if (!style || /^(未知|待核实|不详|unknown|n\/a)$/i.test(style)) {
        skippedUnclassified++;
      } else {
        row.style=style;
        continue;
      }
      rejected.add(row);
    }
  }
  return {rejected,skipped3D,skippedUnclassified};
}

const trackPrefix='viral-category:';
const hiddenPrefix='viral-hidden:';
const identity=(track,handle='')=>JSON.stringify([track.toLowerCase(),handle]);

export async function directory(db) {
  const {results}=await db.prepare("SELECT key,value_json FROM factory_kv WHERE key GLOB 'viral-category:*' OR key GLOB 'viral-hidden:*'").all();
  const manual=[], removed=[], hidden=new Set();
  for (const r of results) {
    const item=JSON.parse(r.value_json);
    if (r.key.startsWith(trackPrefix)) manual.push(item.track);
    else {
      hidden.add(identity(item.track,item.handle));
      removed.push(item);
    }
  }
  const visible=({track,handle})=>!hidden.has(identity(track)) && !hidden.has(identity(track,handle));
  return {manual,removed,visible};
}

export async function manageResearch(request,db,user,action) {
  if (user.role!=='admin') fail('仅管理员可管理赛道和回收站',403);
  const dir=await directory(db);
  if (action==='trash' && request.method==='GET') {
    return json({items:dir.removed.map(r=>({...r,blocked:Boolean(r.handle && !dir.visible({track:r.track}))}))
      .sort((a,b)=>b.deletedAt-a.deletedAt)});
  }
  if (request.method!=='POST' || !['create','delete','restore'].includes(action)) fail('管理操作无效',405);
  const body=await readJson(request);
  const raw=body?.track;
  if (typeof raw!=='string'||!raw.trim()||raw.length>80||/[\x00-\x1f]/.test(raw)) fail('请填写 1–80 字的赛道名称');
  const track=category(raw.trim());
  const account=body.type==='account';
  if (!account && (body.type!=='track'||body.handle!==undefined)) fail('请明确指定 type 为 track 或 account');
  const handle=account && typeof body.handle==='string'?body.handle.trim().replace(/^@/,'').toLowerCase():'';
  if (account && (!/^[a-z0-9_.]{1,48}$/.test(handle)||action==='create')) fail('请指定有效的赛道账号');
  const key=hiddenPrefix+identity(track,handle);
  const current=dir.removed.find(x=>identity(x.track,x.handle)===identity(track,handle));
  if (action==='restore') {
    if (!current) fail('回收站中没有该记录',404);
    if (account && !dir.visible({track})) fail('请先恢复所属赛道',409);
    await db.prepare('DELETE FROM factory_kv WHERE key=?').bind(key).run();
    return json({ok:true,track,handle});
  }
  if (current || !dir.visible({track})) fail('已在回收站，请先恢复',409);
  const {results}=await db.prepare("SELECT json_extract(value_json,'$.track') track,json_extract(value_json,'$.handle') handle,key FROM factory_kv WHERE key GLOB 'benchmark-viral:*' OR key GLOB 'benchmark-video:*'").all();
  const names=trackNames(results,dir);
  const existing=names.find(s=>s.toLowerCase()===track.toLowerCase());
  const now=Date.now();
  const register=db.prepare("INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING RETURNING key")
    .bind(trackPrefix+track.toLowerCase(),JSON.stringify({track:existing||track}),now);
  if (action==='create') {
    if (existing || !(await register.all()).results.length) fail('该赛道已存在',409);
    return json({ok:true,track});
  }
  const matches=results.filter(r=>r.track.toLowerCase()===track.toLowerCase() && (!account||r.handle===handle) && dir.visible(r));
  const accounts=matches.filter(r=>r.key.startsWith('benchmark-viral:')).length;
  if (!existing || (account && !accounts)) fail('赛道或账号不存在',404);
  const record={type:body.type,track:existing,...(account?{handle}:{}),deletedAt:now,accounts,videos:matches.length-accounts};
  const [,saved]=await db.batch([register,db.prepare("INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING RETURNING key")
    .bind(key,JSON.stringify(record),now)]);
  if (!saved.results.length) fail('记录已删除',409);
  return json({ok:true,...record});
}

// Keep categories discoverable even before Gemini finds the first account.
export const categories = ['历史与故事纪实','科普'];
export function category(name) {
  if (/^深度科普\s*[/／]\s*历史\s*[/／]\s*故事纪实$/.test(name)) return categories[0];
  return name==='深度科普' ? categories[1] : name;
}
export function trackNames(items,dir) {
  const names = new Map();
  for (const name of [...items.map(item=>item.track),...categories,...(dir?.manual||[])]) names.set(name.toLowerCase(),name);
  return [...names.values()].filter(track=>!dir || dir.visible({track}));
}
