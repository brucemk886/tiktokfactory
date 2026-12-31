import { trackNames } from './viral-categories.js';
import { loadCuration } from './viral-curation.js';
import { fail } from '../../scripts/psychology-video-hit-contract.js';
import { json, readJson } from './http.js';

const DAY = 86400000;
const date = ms => new Date(ms).toISOString().slice(0,10);
const taskKey = day => 'viral-daily:'+day;
const points = (value, full, weight) => Math.round(weight*Math.min(1,Math.max(0,value/full)));

export function evaluateVideo(v, a, day, review) {
  const latest = v.samples[day];
  if (!latest) return null;
  const previous = v.samples[date(Date.parse(day)-DAY)]?.views;
  const views = latest.views;
  const delta = previous!=null && views!=null ? views-previous : null;
  const fans = a?.asOf===day ? a.followers : a?.history?.find(s=>s.asOf===day)?.followers;
  const multiple = fans && views!=null ? views/fans : null;
  const age = v.publishedOn ? (Date.parse(day)-Date.parse(v.publishedOn))/DAY : null;
  const interaction = views && latest.likes!=null ? latest.likes/views : null;
  const factors = {
    growth:delta==null?null:points(delta,500000,30),
    reach:multiple==null?null:points(multiple,30,20),
    freshness:age==null?null:age<=1?20:age<=3?15:age<=7?8:0,
    engagement:interaction==null?null:points(interaction,0.12,15),
    ai:review?.fit ?? null
  };
  const score = Object.values(factors).reduce((n,x)=>n+(x||0),0);
  const grade = views==null || age==null ? '待核实' : score>=85?'S':score>=65?'A':score>=45?'B':'C';
  return {videoId:v.videoId,handle:v.handle,track:v.track,title:v.title||'',publishedOn:v.publishedOn,
    views:views??null,delta,multiple,score,grade,factors,review:review??null};
}

async function inspect(db, now) {
  const local = now+8*3600000, day=date(local);
  const due = Date.parse(day)+3600000;
  const [allAccounts,allVideos,runs] = await Promise.all(['benchmark-viral:*','benchmark-video:*','viral-daily:*'].map(pattern=>
    db.prepare("SELECT value_json FROM factory_kv WHERE key GLOB ? ORDER BY key DESC"+(pattern==='viral-daily:*'?' LIMIT 7':'')).bind(pattern).all()
      .then(r=>r.results.map(x=>JSON.parse(x.value_json)))));
  const curation=await loadCuration(db);
  const accounts=allAccounts.filter(curation.account), videos=allVideos.filter(curation.video);
  const current=runs.find(r=>r.day===day);
  const covered=accounts.filter(a=>a.asOf===day).length;
  const sampled=videos.filter(v=>v.samples?.[day]).length;
  const missing=videos.filter(v=>v.samples?.[day] && v.samples[day].views==null).length;
  const full=covered===accounts.length && sampled===videos.length && covered+sampled>0;
  const state=current?.state || (full?'imported':now<due?'scheduled':'pending');
  const warnings=[];
  if (!current && !full && runs[0]?.day===date(local-DAY) && ['running','failed','partial'].includes(runs[0].state)) warnings.push('昨日采集未完整结束');
  if (state==='pending' && now>=due+3600000) warnings.push('已过 10:00，今天的任务仍未领取');
  if (state==='running' && now-current.updated>2*3600000) warnings.push('已超过两小时没有进度回报');
  if (state==='failed') warnings.push('采集失败，请检查 Gemini 任务');
  if (state==='partial') warnings.push('部分数据未更新，请查看任务说明');
  if (missing) warnings.push(missing+' 条仅有互动数据，播放量待补');
  const task={day,due,state,warnings,updated:current?.updated,accountCount:accounts.length,videoCount:videos.length,covered,sampled,missing};
  return {task,accounts,videos,runs,current,full};
}

export async function dailyMonitor(request,db,user,action) {
  const now=Date.now();
  const admin=user.role==='admin';
  if (request.method!=='GET' && !admin) fail('仅管理员可以更新采集任务',403);
  const {task,accounts,videos,runs,current,full}=await inspect(db,now);
  const {day}=task;
  const names=trackNames([...accounts,...videos]);
  if (request.method==='GET') {
    if (action==='tasks.list') return json({task,trackNames:names,history:runs.map(({day,state,updated,note,covered,sampled})=>({day,state,updated,note,covered,sampled}))});
    if (action==='opportunities.list') {
      const byAccount=new Map(accounts.map(a=>[a.track.toLowerCase()+'/'+a.handle,a]));
      const asOf=videos.flatMap(v=>Object.keys(v.samples||{})).filter(d=>d<=day).sort().at(-1) || day;
      const reviews=runs.find(r=>r.day===asOf)?.reviews || [];
      const items=videos.map(v=>evaluateVideo(v,byAccount.get(v.track.toLowerCase()+'/'+v.handle),asOf,
        reviews.find(r=>r.videoId===v.videoId))).filter(Boolean)
        .sort((a,b)=>Number(a.grade==='待核实')-Number(b.grade==='待核实')||b.score-a.score||(b.views||0)-(a.views||0));
      const top=new URL(request.url).searchParams.get('top');
      if (top && !/^(?:[1-9]|[1-9][0-9]|100)$/.test(top)) fail('top 须为 1–100');
      return json({asOf,trackNames:names,total:items.length,items:top?items.slice(0,Number(top)):items});
    }
  }
  if (request.method!=='POST') fail('未知任务操作',404);
  const body=await readJson(request);
  if (body?.day!==day) fail('请按北京时间领取当天任务',409);
  const key=taskKey(day);
  if (action==='tasks.claim') {
    if (task.state!=='pending') fail('当日尚未到期、已采集或已领取，请勿重复执行',409);
    const run={day,state:'running',covered:task.covered,sampled:task.sampled,token:crypto.randomUUID(),updated:now};
    const result=await db.prepare('INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING')
      .bind(key,JSON.stringify(run),now).run();
    if (!result.meta.changes) fail('已被领取',409);
    return json({day,trackNames:names,token:run.token,accounts:accounts.filter(a=>a.asOf!==day).map(a=>({handle:a.handle,track:a.track})),
      videos:videos.filter(v=>!v.samples?.[day]).map(v=>({videoId:v.videoId,track:v.track,handle:v.handle}))});
  }
  if (!['tasks.complete','tasks.fail','heartbeat'].includes(action)) fail('未知任务操作',404);
  if (!current || current.state!=='running' || current.token!==body.token) fail('任务未领取或已结束',409);
  const note=body.note??'';
  if (typeof note!=='string'||note.length>300) fail('说明最多 300 字');
  const next={...current,updated:now,note,covered:task.covered,sampled:task.sampled};
  if (action==='tasks.fail') next.state='failed';
  if (action==='tasks.complete') {
    if (!task.covered && !task.sampled) fail('未发现当天采集数据，请先导入');
    const reviews=body.reviews??[];
    const valid=new Set(videos.filter(v=>v.samples?.[day]).map(v=>v.videoId));
    if (!Array.isArray(reviews) || reviews.length>10) fail('每轮最多评估 10 条视频');
    next.reviews=reviews.map(r=>{
      if (!valid.delete(r?.videoId) || !Number.isInteger(r.fit) || r.fit<0 || r.fit>15 ||
          typeof r.reason!=='string' || !r.reason.trim() || r.reason.length>120) fail('请检查视频、适配分和评语');
      return {videoId:r.videoId,fit:r.fit,reason:r.reason.trim()};
    });
    next.state=full?'done':'partial';
  }
  const change=await db.prepare('UPDATE factory_kv SET value_json=?,updated_at=? WHERE key=? AND value_json=?')
    .bind(JSON.stringify(next),now,key,JSON.stringify(current)).run();
  if (!change.meta.changes) fail('任务已更新，请重新读取状态',409);
  return json({day,state:next.state,covered:next.covered,sampled:next.sampled});
}
