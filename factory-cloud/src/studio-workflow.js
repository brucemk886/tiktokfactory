import {json, readJson} from './http.js';
import {planVariant, rewriteVariants, isCompatible} from './studio-variants.js';
import {isStudioImageUrl,prepareStudioImages} from './studio-variant-images.js';
import {buildStudioStoryboard, getGoalMeta} from '../../scripts/psychology-studio-storyboard.js';
import {videoHitUser} from './psychology-video-hits.js';
import {prepareQueuedJob} from './jobs.js';
import {studioSeries} from './studio-series.js';
import {studioEpisodes} from './studio-episodes.js';

const query = (db, sql, ...values) => db.prepare(sql).bind(...values);
const check = (ok,message,statusCode=400) => {if(!ok) throw Object.assign(Error(message),{statusCode});};
const clean = (s,n) => String(s||'').trim().slice(0,n);
const id = () => crypto.randomUUID();
const groups = {love:'relationship',attachment:'relationship',emotion:'relationship',personality:'self',subconscious:'self',life:'life',human_nature:'life'};
const channels = ['tiktok','youtube_shorts','youtube_long'];
const siteRoot = 'https://deeppersonaai.com';
const targets = {'love-elimination':'10-Card Love Cut','life-elimination':'10-Card Life Cut','attachment-style':'Attachment Style Quiz'};
const daily = 86400000;
const defaultTarget = t => ({attachment:'attachment-style',emotion:'attachment-style',love:'love-elimination',life:'life-elimination',human_nature:'life-elimination'})[t.category] || 'home';

async function destinations(env) {
  let sites=Object.entries(targets).map(([id,title])=>({id,title}));
  if(env.DEEP_PERSONA_DB) {
    const active=await env.DEEP_PERSONA_DB.prepare(`SELECT id,title FROM quiz_tests t WHERE active=1 AND
      (t.id IN ('love-elimination','life-elimination','attachment-trigger','avoidant-scenes')
       OR EXISTS (SELECT 1 FROM quiz_questions q WHERE q.test_id=t.id AND q.active=1)) ORDER BY position LIMIT 100`).all();
    sites=active.results.filter(t=>/^[a-z0-9_-]+$/i.test(t.id) && t.id!=='astro-reading');
  }
  return [{id:'home',title:'DeepPersonaAI 测试大厅'},...sites];
}
function normalizeSettings(input) {
  const list=input.channels;
  check(Array.isArray(list)&&list.length>=1&&list.length<=3,'请选择渠道');
  const seen=new Set();
  const choices=list.map(c=>{
    check(c&&channels.includes(c.platform)&&!seen.has(c.platform),'渠道无效或重复');
    seen.add(c.platform);
    check(['growth','site_traffic','ad_revenue'].includes(c.goal),'目标无效');
    return {platform:c.platform,goal:c.goal,templateId:clean(c.templateId,100),style:clean(c.style,24),angle:clean(c.angle,180)};
  });
  return {channels:choices, target:clean(input.target,80)||'auto'};
}
function templateFor(topic, templates, c, n) {
  const options=templates.filter(t=>isCompatible(topic,t,c.platform));
  if(c.templateId) return options.find(t=>t.id===c.templateId);
  const horizontal=c.platform==='youtube_long';
  const layouts={
    elimination:['grid_elimination','yt_card_cut'],versus:['versus_duel','yt_this_or_that'],
    score_quiz:['vertical_midform_quiz','yt_score_quiz'],ranked_list:['pick_card_reveal','yt_ranked_reveal'],
    this_or_that:['versus_duel','yt_this_or_that'],budget_auction:['budget_auction_card','yt_linen_quiz'],
    scene_quiz:['pick_card_reveal','yt_linen_quiz'],pick_one:['pick_card_reveal','yt_linen_quiz']
  };
  const primary=layouts[topic.gameplay]?.[horizontal?1:0];
  const secondary=horizontal?'yt_this_or_that':(c.platform==='youtube_shorts'?'versus_duel':'pick_card_reveal');
  // Shorts open on a quick decision. Retain the original mechanic for the longer watch-time goal.
  const shortsFirst=c.platform==='youtube_shorts' && c.goal!=='ad_revenue'
    ? (topic.gameplay==='score_quiz'?'pick_card_reveal':'versus_duel') : primary;
  const layoutsInOrder=[...new Set([shortsFirst,primary,secondary,horizontal?'yt_linen_quiz':'versus_duel'])];
  const matches=layoutsInOrder.map(layout=>options.find(t=>t.layout===layout)).filter(Boolean);
  return matches[(n-1)%matches.length] || options[0];
}
function settingsForPlan(b) {
  const config=normalizeSettings(b);
  const name=clean(b.name,60),time=clean(b.time,5);
  check(name && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),'请输入计划名和有效的北京时间');
  check(['relationship','self','life','mix'].includes(b.line),'请选择内容主线');
  check(Number.isInteger(b.count)&&b.count>=1&&b.count<=3,'每天选择 1–3 道题');
  return {...config,name,time,count:b.count,line:b.line};
}
function nextTime(time,stamp){
  const [h,m]=time.split(':').map(Number);
  const offset=((h-8)*60+m)*60000;
  return Math.floor((stamp-offset)/daily)*daily+offset+daily;
}
const publicPlan = p => ({...JSON.parse(p.config_json),id:p.id,enabled:!!p.enabled,nextAt:p.next_at,lastAt:p.last_at,lastNote:p.last_note});
async function history(db,owner){
  return (await query(db,`SELECT topic_id,platform,MAX(ordinal) n,MAX(created_at) last FROM psychology_studio_versions
    WHERE owner_id=? GROUP BY topic_id,platform`,owner).all()).results;
}
function pickTopics(bank,config,hist) {
  const latest=new Map(), counts={relationship:0,self:0,life:0};
  const topics=new Map(bank.topics.map(t=>[t.id,t]));
  for(const h of hist){
    if(!config.channels.some(c=>c.platform===h.platform)) continue;
    latest.set(h.topic_id,Math.max(h.last,latest.get(h.topic_id)||0));
    const line=groups[topics.get(h.topic_id)?.category];
    if(line) counts[line]+=h.n;
  }
  const pool=bank.topics.filter(t=>t.status==='ready' && (config.line==='mix'||groups[t.category]===config.line)
    && config.channels.every(c=>templateFor(t,bank.templates,c,1)))
    .sort((a,b)=>(latest.get(a.id)||0)-(latest.get(b.id)||0)||a.usedCount-b.usedCount||a.id.localeCompare(b.id));
  const chosen=[];
  const weights={relationship:60,self:25,life:15};
  while(pool.length&&chosen.length<config.count) {
    const deficit=k=>weights[k]*(Object.values(counts).reduce((s,v)=>s+v,0)+config.channels.length)/100-counts[k];
    const best=pool.reduce((a,t)=>deficit(groups[t.category])>deficit(groups[a.category])?t:a);
    chosen.push(best);
    counts[groups[best.category]]+=config.channels.length;
    pool.splice(pool.indexOf(best),1);
  }
  return chosen;
}

function compose(bank,topics,config,hist,sites,repeat=1) {
  check(topics.length>0,'没有符合主线和模板要求的可生产选题，请调整计划。');
  check(topics.length*config.channels.length*repeat<=9,'每次最多创建 9 个版本');
  const drafts=[];
  for(const topic of topics) {
    check(topic?.status==='ready','请先将所选原题设为可生产');
    const target=config.target==='auto'?defaultTarget(topic):config.target;
    const test=sites.find(s=>s.id===target);
    if(config.target!=='auto'&&config.channels.some(c=>c.goal==='site_traffic')) check(test,'目标测试已下线，请重新选择');
    for(const c of config.channels){
      const last=hist.find(h=>h.topic_id===topic.id&&h.platform===c.platform)?.n||0;
      for(let i=1;i<=repeat;i++){
        const version=last+i;
        const template=templateFor(topic,bank.templates,c,version);
        check(template,'选题「'+topic.title+'」的选项数量或比例不适用，请切换为智能匹配');
        const site=c.goal==='site_traffic'?siteRoot+(test&&target!=='home'?'/quiz/'+target:''):'';
        const v=planVariant({...c,topic,template,site,version});
        drafts.push({...v,id:'v-'+id(),title:topic.title,category:topic.category,topicId:topic.id,template:{...template,platform:c.platform}});
      }
    }
  }
  return drafts;
}
function tracking(v) {
  if(!v.site) return '';
  const u=new URL(v.site);
  u.search=new URLSearchParams({utm_source:v.platform==='tiktok'?'tiktok':'youtube',utm_medium:v.platform,utm_campaign:v.topicId,utm_content:v.id});
  return u.href;
}
function planStatements(db,owner,drafts,stamp,planId='') {
  return drafts.map(v=>query(db,`INSERT INTO psychology_studio_versions
    (id,owner_id,topic_id,platform,ordinal,template_id,draft_json,plan_id,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`,v.id,owner,v.topicId,v.platform,v.version,v.template.id,JSON.stringify(v),planId,stamp,stamp));
}
function viewVersion(row,render) {
  const v=JSON.parse(row.draft_json);
  return {...v,revision:row.revision,createdAt:row.created_at,planId:row.plan_id,tracking:tracking(v),render:row.render_id?render(row):null};
}
function compile(v){
  const tpl={...v.template,config:{...v.template.config,monetizationGoal:v.goal,ctaOverride:v.ctaEn}};
  const topic={id:v.topicId,title:v.title,category:v.category,hookEn:v.hookEn,ctaEn:v.ctaEn,options:v.options};
  const sb=buildStudioStoryboard(tpl,[topic],{variant:true,monetizationGoal:v.goal,roundsOverride:v.rounds});
  return {tpl,topics:[topic],sb};
}
function updateDraft(v,b) {
  for(const [field,n] of Object.entries({hookEn:100,caption:1600,ctaEn:120,angle:180})) {
    v[field]=clean(b[field],n);
    check(v[field]||field==='angle','开场、引导语和发布文案不能为空');
  }
  check(Array.isArray(b.options)&&b.options.length===v.options.length,'卡片数量不匹配');
  v.options=v.options.map((opt,i)=>{
    const input=b.options[i];
    const label=clean(input.label,48);
    check(label&&isStudioImageUrl(input.imageUrl),'请为每张卡片填写标题并选择有效配图');
    return {...opt,label,sub:clean(input.sub,64),reveal:clean(input.reveal,260),twist:clean(input.twist,220),imageUrl:input.imageUrl,imagePrompt:clean(input.imagePrompt,3000)};
  });
  return v;
}

async function renderVersion(env,user,row,seriesSource='') {
  const db=env.DB, owner=user.id, v=JSON.parse(row.draft_json);
  if(row.render_id) return json({renderId:row.render_id});
  const valid=await query(db,`SELECT t.id FROM psychology_studio_topics t JOIN psychology_studio_templates m ON m.owner_id=t.owner_id
    WHERE t.owner_id=? AND t.id=? AND t.deleted_at=0 AND t.status='ready' AND m.id=? AND m.enabled=1 AND m.deleted_at=0`,owner,v.topicId,v.template.id).first();
  check(valid,'原题或模板已停用，无法提交新任务',409);
  await videoHitUser(db,user);
  if(v.site&&v.site!==siteRoot){
    const active=await destinations(env);
    check(active.some(s=>v.site===siteRoot+'/quiz/'+s.id),'目标测试已下线，请重新创建引流版本',409);
  }
  await prepareStudioImages(env,owner,v.options);
  const {tpl,topics,sb}=compile(v);
  const [width,height]=tpl.ratio==='16:9'?[1920,1080]:[1080,1920];
  const renderId='psr-'+v.id.slice(2);
  const goal={...getGoalMeta(v.goal),...(seriesSource?{importSource:seriesSource}:{})};
  const spec={schema:'psychology-studio-render-v2',renderId,versionId:v.id,
    monetizationGoal:v.goal,interactionOrigin:tpl.config.interactionOrigin||'native',importSource:goal.importSource,
    platform:v.platform,ratio:tpl.ratio,resolution:{width,height,fps:30},template:tpl,topic:topics[0],storyboard:sb};
  const job=prepareQueuedJob(db,{type:'psychology-studio-render',title:'心理学出片 · '+v.title.slice(0,24)+' · '+v.platform+' V'+v.version,
    payload:{renderId,topicId:v.topicId,templateId:tpl.id,monetizationGoal:v.goal,importSource:goal.importSource,spec},
    createdBy:user.username});
  const stamp=Date.now();
  const caption=(v.platform==='youtube_long'&&v.site?tracking(v)+'\n\n':'')+v.caption;
  // Recheck the exact reviewed revision in the transaction: a stale edit yields NULL in the NOT NULL template_id.
  try {
    await db.batch([
      query(db,`INSERT INTO psychology_studio_renders
        (id,owner_id,topic_id,template_id,job_id,monetization_goal,interaction_origin,platform,ratio,width,height,duration_sec,title,caption,spec_json,status,percent,message,import_source,created_at,updated_at)
        VALUES(?,?,?,(SELECT template_id FROM psychology_studio_versions WHERE owner_id=? AND id=? AND revision=? AND render_id='' AND deleted_at=0),
        ?,?,?,?,?,?,?,?,?,?,?,'queued',2,'已审核，等待渲染',?,?,?)`,renderId,owner,v.topicId,owner,v.id,row.revision,
        job.id,v.goal,spec.interactionOrigin,v.platform,tpl.ratio,width,height,sb.totalSec,v.hookEn,caption,JSON.stringify(spec),goal.importSource,stamp,stamp),
      job.statement,
      query(db,'UPDATE psychology_studio_topics SET used_count=used_count+1 WHERE owner_id=? AND id=?',owner,v.topicId),
      query(db,'UPDATE psychology_studio_versions SET render_id=?,updated_at=? WHERE id=? AND owner_id=?',renderId,stamp,v.id,owner)
    ]);
  } catch(e){
    if(!/constraint/i.test(e.message)) throw e;
    const current=await query(db,'SELECT render_id FROM psychology_studio_versions WHERE owner_id=? AND id=?',owner,v.id).first();
    check(current?.render_id,'版本已更新，请刷新后审核',409);
    return json({renderId:current.render_id});
  }
  return json({renderId},201);
}

async function sitesFor(env,config) {
  if(!config.channels.some(c=>c.goal==='site_traffic')) return [];
  try{return await destinations(env)}
  catch{check(false,'独立站暂时不可用，无法确认引流落地页。请稍后再试。',503)}
}
async function buildPlan(env,owner,config,loadBank) {
  const [bank,hist,sites]=await Promise.all([loadBank(env.DB,owner),history(env.DB,owner),sitesFor(env,config)]);
  const topics=pickTopics(bank,config,hist);
  return compose(bank,topics,config,hist,sites);
}
const seriesKit=loadBank=>studioSeries({loadBank,compose,history,sitesFor,planStatements,compile,renderVersion});
export const runSeries=(env,loadBank)=>seriesKit(loadBank).tick(env);

export async function runDuePlans(env,loadBank,stamp=Date.now()){
  const db=env.DB;
  const due=await query(db,`SELECT p.* FROM psychology_studio_plans p JOIN factory_users u ON u.id=p.owner_id
   WHERE p.enabled=1 AND p.next_at<=? AND u.active=1 AND u.role='admin'
   AND EXISTS(SELECT 1 FROM json_each(u.sidebar_modules_json) WHERE value='psychology-studio')
   ORDER BY next_at LIMIT 5`,stamp).all();
  for(const p of due.results){
    try{
      const config=JSON.parse(p.config_json);
      const drafts=await buildPlan(env,p.owner_id,config,loadBank);
      // This slot can be consumed only once, even if two cron runs overlap or the user pauses it.
      const writes=planStatements(db,p.owner_id,drafts,stamp,p.id);
      writes.push(query(db,`UPDATE psychology_studio_plans SET last_note=CASE WHEN enabled=1 AND next_at=? AND updated_at=? THEN ? ELSE NULL END,
        next_at=?,last_at=? WHERE id=?`,p.next_at,p.updated_at,'已生成 '+drafts.length+' 份待审草稿',nextTime(config.time,stamp),stamp,p.id));
      await db.batch(writes);
    } catch(err) {
      const note=err.statusCode===400?err.message:'本次未生成，请检查可用选题和计划设置';
      await query(db,`UPDATE psychology_studio_plans SET last_note=?,next_at=?,last_at=? WHERE id=? AND next_at=? AND updated_at=? AND enabled=1`,
        note,p.next_at+daily*(1+Math.floor((stamp-p.next_at)/daily)),stamp,p.id,p.next_at,p.updated_at).run();
    }
  }
}

export async function studioWorkflow(request,env,url,user,sub,loadBank,formatRender){
  const db=env.DB,owner=user.id,stamp=Date.now();
  if(/^\/episodes(\/|$)/.test(sub)) return studioEpisodes(request,env,user,sub,loadBank,formatRender);
  if(/^\/series(\/|$)/.test(sub)) return seriesKit(loadBank).handle(request,env,user,sub,formatRender);
  if(request.method==='GET' && sub==='/workflow'){
    const stats=(await query(db,`SELECT topic_id,COUNT(*) n,SUM(render_id='') drafts FROM psychology_studio_versions
      WHERE owner_id=? AND deleted_at=0 GROUP BY topic_id`,owner).all()).results;
    const plans=(await query(db,'SELECT * FROM psychology_studio_plans WHERE owner_id=? ORDER BY updated_at DESC',owner).all()).results.map(publicPlan);
    // A temporary site outage must not take down the topic bank or template editor.
    const sites=await destinations(env).catch(()=>null);
    return json({stats,plans,sites:sites||[],siteUnavailable:!sites,groups});
  }
  if(request.method==='GET' && sub==='/versions'){
    const selected=url.searchParams.get('topic')||'',platform=url.searchParams.get('platform')||'',stage=url.searchParams.get('stage')||'';
    const offset=Math.max(0,parseInt(url.searchParams.get('offset'),10)||0);
    const rows=await query(db,`SELECT v.draft_json,v.render_id,v.revision,v.plan_id,r.*,v.created_at AS version_created
      FROM psychology_studio_versions v LEFT JOIN psychology_studio_renders r ON r.owner_id=v.owner_id AND r.id=v.render_id
      WHERE v.owner_id=? AND v.deleted_at=0 AND v.series_id='' AND (?='' OR v.topic_id=?) AND (?='' OR v.platform=?)
      AND (?='' OR (?='draft' AND v.render_id='') OR (?='render' AND v.render_id!='') OR r.status=?)
      ORDER BY v.created_at DESC,v.id DESC LIMIT 25 OFFSET ?`,owner,selected,selected,platform,platform,stage,stage,stage,stage,offset).all();
    return json({more:rows.results.length>24,items:rows.results.slice(0,24).map(r=>({...viewVersion(r,formatRender),createdAt:r.version_created}))});
  }
  if(request.method!=='POST')return null;
  const b=await readJson(request);
  if(sub==='/versions'){
    const config=normalizeSettings(b);
    const [bank,hist,sites]=await Promise.all([loadBank(db,owner),history(db,owner),sitesFor(env,config)]);
    check(Array.isArray(b.topicIds)&&b.topicIds.length>=1&&b.topicIds.length<=9,'请选择 1–9 道选题');
    const topics=[...new Set(b.topicIds)].map(t=>bank.topics.find(s=>s.id===t));
    const repeat=Number(b.repeat||1);
    check(Number.isInteger(repeat)&&repeat>=1&&repeat<=3,'每个渠道可生成 1–3 个版本');
    let drafts=compose(bank,topics,config,hist,sites,repeat);
    if(b.ai===true) drafts=await rewriteVariants(env,drafts);
    try {await db.batch(planStatements(db,owner,drafts,stamp));}
    catch(err){ if(/unique/i.test(err.message))check(false,'该选题刚刚生成了版本，请先查看版本库',409);throw err; }
    return json({created:drafts.length},201);
  }
  if(sub==='/plans'){
    if(b.id)check(await query(db,'SELECT id FROM psychology_studio_plans WHERE id=? AND owner_id=?',b.id,owner).first(),'计划不存在',404);
    const config=settingsForPlan(b);
    const drafts=await buildPlan(env,owner,config,loadBank);
    if(b.action==='preview')return json({drafts:drafts.map(d=>({title:d.title,platform:d.platform,template:d.template.name,hook:d.hookEn}))});
    check(b.action==='save'||b.action==='run','操作无效');
    if(b.action==='run') {
      await db.batch(planStatements(db,owner,drafts,stamp,b.id||''));
      return json({created:drafts.length},201);
    }
    if(b.id){
      const r=await query(db,'UPDATE psychology_studio_plans SET config_json=?,enabled=?,next_at=?,updated_at=? WHERE id=? AND owner_id=?',
        JSON.stringify(config),b.enabled===true?1:0,nextTime(config.time,stamp),stamp,b.id,owner).run();
      check(r.meta.changes,'计划不存在',404);
    }else{
      await query(db,'INSERT INTO psychology_studio_plans(id,owner_id,config_json,enabled,next_at,updated_at) VALUES(?,?,?,?,?,?)',
        id(),owner,JSON.stringify(config),b.enabled===true?1:0,nextTime(config.time,stamp),stamp).run();
    }
    return json({ok:true});
  }
  if(sub==='/plans/toggle'){
    const p=await query(db,'SELECT * FROM psychology_studio_plans WHERE id=? AND owner_id=?',b.id,owner).first();
    check(p,'找不到计划',404);
    await query(db,'UPDATE psychology_studio_plans SET enabled=?,next_at=?,updated_at=? WHERE id=? AND owner_id=?',
      b.enabled===true?1:0,nextTime(JSON.parse(p.config_json).time,stamp),stamp,p.id,owner).run();
    return json({ok:true});
  }
  const m=sub.match(/^\/versions\/([a-z0-9-]+)\/(save|render|preview|remove|clone)$/);
  check(m,'请求无效',404);
  const row=await query(db,'SELECT * FROM psychology_studio_versions WHERE owner_id=? AND id=? AND deleted_at=0',owner,m[1]).first();
  check(row,'没有该版本',404);
  const v=JSON.parse(row.draft_json);
  check(row.revision===b.revision,'其他页面已更新，请刷新后重试',409);
  if(m[2]==='preview')return json(compile(b.draft&&!row.render_id?updateDraft(v,b.draft):v));
  if(m[2]==='render')return renderVersion(env,user,row);
  if(m[2]==='clone'){
    const hist=await history(db,owner);
    v.version=hist.find(h=>h.topic_id===v.topicId&&h.platform===v.platform).n+1;
    v.id='v-'+id();
    await db.batch(planStatements(db,owner,[v],stamp));
    return json({ok:true},201);
  }
  check(!row.render_id,'已提交的版本不能修改，请复制为新版本',409);
  if(m[2]==='save'){
    updateDraft(v,b.draft);
    await prepareStudioImages(env,owner,v.options);
  }
  const r=await query(db,`UPDATE psychology_studio_versions SET draft_json=?,updated_at=?,deleted_at=?,revision=revision+1
    WHERE owner_id=? AND id=? AND revision=? AND render_id='' AND deleted_at=0`,JSON.stringify(v),stamp,m[2]==='remove'?stamp:0,owner,v.id,row.revision).run();
  check(r.meta.changes,'版本已更新，请刷新后重试',409);
  return json({ok:true,revision:row.revision+1});
}
