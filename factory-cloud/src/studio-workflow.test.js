import test from 'node:test';
import { seedLegacyTemplates } from './studio-legacy-templates.fixture.js';
import assert from 'node:assert/strict';
import {fixture} from './psychology-cloud-test-fixture.js';
import {handlePsychologyStudio, tickStudioPlans} from './psychology-studio.js';

const admin = {id:'admin', username:'admin', role:'admin', sidebarModules:['psychology-studio','psychology-video-hits']};
const other = {...admin, id:'other', username:'other'};
const siteChannels = ['tiktok', 'youtube_shorts', 'youtube_long'].map(platform => ({platform, goal:'site_traffic'}));
const settings = {name:'Weekly picks', time:'06:42', count:2, line:'mix', channels:siteChannels};

async function setup(t) {
  const {env, sqlite, requests} = await fixture(t);
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(admin.sidebarModules), admin.id);
  const first = (sql,...args) => sqlite.prepare(sql).get(...args);
  async function call(path, body, expected=200, user=admin, origin='https://factory.test') {
    const url = new URL('https://factory.test/api/psychology-studio' + path);
    const req = new Request(url, {method:body?'POST':'GET',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
    let res;
    try {
      res = await handlePsychologyStudio(req,env,url,{user});
    } catch(e) {
      if (!e.statusCode) throw e;
      res = Response.json({error:e.message},{status:e.statusCode});
    }
    const result = await res.json();
    assert.equal(res.status,expected,path + ' ' + (result.error || ''));
    return result;
  }
  await seedLegacyTemplates(env.DB);
  const {topics} = await call('/bootstrap');
  const topic = topics.find(x=>x.status==='ready' && x.options.length>=4);
  assert.ok(topic);
  t.after(()=>assert.equal(requests.length,0));
  return {env,sqlite,call,topic,first};
}

test('studio versions keep edits, clones and deletions isolated from sister drafts and master',async t=>{
  const {call,topic} = await setup(t);
  assert.ok((await call('/workflow')).sites.some(s=>s.id==='life-elimination'));
  const batch = {topicIds:[topic.id],channels:siteChannels,repeat:2,target:'life-elimination'};
  assert.equal((await call('/versions',batch,201)).created,6);
  const drafts = (await call('/versions?stage=draft&topic='+topic.id)).items;
  assert.equal(drafts.length,6);
  assert.equal(new Set(drafts.map(d=>d.tracking)).size,6);
  assert.equal(new Set(drafts.map(d=>d.platform+':'+d.version)).size,6);
  const [v,...rest]=drafts;
  const draft = structuredClone(v);
  draft.hookEn='Would you change this one thing?';
  draft.options[0].label='Reworked card';
  const prefix='/versions/'+v.id+'/';
  const edit={revision:v.revision,draft};
  const preview=await call(prefix+'preview',edit);
  assert.equal(preview.sb.beats[0].topic.hookEn,draft.hookEn);
  assert.equal((await call('/versions')).items[0].hookEn,v.hookEn);
  await call(prefix+'save',edit);
  await call(prefix+'render',edit,409);
  await call(prefix+'save',edit,409);
  const stored=(await call('/versions')).items;
  assert.deepEqual(stored.slice(1),rest);
  assert.equal(stored[0].options[0].label,draft.options[0].label);
  assert.deepEqual((await call('/bootstrap')).topics.find(x=>x.id===topic.id),topic);
  const revision=stored[0].revision;
  await call(prefix+'clone',{revision},201);
  await call(prefix+'remove',{revision});
  await call(prefix+'preview',{revision},404);
  const clones=(await call('/versions?platform='+v.platform)).items;
  assert.equal(clones.length,2);
  assert.equal(clones.find(x=>x.version===3).hookEn,draft.hookEn);
});

test('studio render idempotency, per-version tracking and approval locks',async t=>{
  const {call,first,topic}=await setup(t);
  await call('/versions',{channels:siteChannels,topicIds:[topic.id],target:'love-elimination'},201);
  const versions=(await call('/versions')).items;
  for(const v of versions){
    const url=new URL(v.tracking);
    assert.equal(url.pathname,'/quiz/love-elimination');
    assert.equal(url.searchParams.get('utm_campaign'),topic.id);
    assert.equal(url.searchParams.get('utm_content'),v.id);
    assert.equal(url.searchParams.get('utm_medium'),v.platform);
    const path='/versions/'+v.id+'/';
    const body={revision:v.revision};
    const submitted=await call(path+'render',body,201);
    assert.deepEqual(await call(path+'render',body),submitted);
    await call(path+'save',{...body,draft:v},409);
    await call(path+'remove',body,409);
    const row=first('SELECT * FROM psychology_studio_renders WHERE id=?',submitted.renderId);
    assert.equal(row.caption.startsWith(v.tracking),v.platform==='youtube_long');
    const payload=JSON.parse(first('SELECT payload_json FROM factory_jobs WHERE id=?',row.job_id).payload_json);
    assert.equal(payload.spec.versionId,v.id);
    assert.equal(payload.spec.platform,v.platform);
    assert.equal(payload.spec.storyboard.ctaText,v.ctaEn);
  }
  assert.equal(first('SELECT COUNT(*) n FROM factory_jobs').n,3);
  assert.equal(first('SELECT used_count FROM psychology_studio_topics WHERE id=?',topic.id).used_count,3);
  assert.equal((await call('/versions?stage=draft')).items.length,0);
  const renders=(await call('/versions?stage=render')).items;
  assert.equal(renders.length,3);
  assert.ok(renders.every(v=>v.render.status==='queued'));
});

test('preview is read-only and a due plan creates only review drafts once per slot',async t=>{
  const {call,env,sqlite,first}=await setup(t);
  const preview=await call('/plans',{...settings,action:'preview'});
  assert.equal(preview.drafts.length,6);
  assert.equal(new Set(preview.drafts.map(v=>v.title)).size,2);
  assert.equal((await call('/workflow')).plans.length,0);
  assert.equal((await call('/versions')).items.length,0);
  await call('/plans',{...settings,action:'save',enabled:true});
  const [plan]=(await call('/workflow')).plans;
  assert.equal(new Date(plan.nextAt+8*3600000).toISOString().slice(11,16),'06:42');
  sqlite.exec('UPDATE psychology_studio_plans SET next_at=1');
  await tickStudioPlans(env);
  await tickStudioPlans(env);
  const versions=(await call('/versions')).items;
  assert.equal(versions.length,6);
  assert.ok(versions.every(v=>v.planId===plan.id && !v.render));
  await call('/plans/toggle',{id:plan.id,enabled:false});
  sqlite.exec('UPDATE psychology_studio_plans SET next_at=1');
  await tickStudioPlans(env);
  assert.equal((await call('/versions')).items.length,6);
  sqlite.exec('UPDATE psychology_studio_plans SET enabled=1; UPDATE factory_users SET active=0');
  await tickStudioPlans(env);
  assert.equal(first('SELECT COUNT(*) n FROM psychology_studio_versions').n,6);
  assert.equal(first('SELECT COUNT(*) n FROM factory_jobs').n,0);
});

test('studio rejects invalid channels, targets, large batches and cross-owner access',async t=>{
  const {call,topic}=await setup(t);
  const batch={channels:siteChannels,topicIds:[topic.id]};
  await call('/versions',{...batch,channels:[{platform:'x',goal:'growth'}]},400);
  await call('/versions',{...batch,target:'https://untrusted.test'},400);
  await call('/versions',{...batch,repeat:4},400);
  await call('/versions',batch,403,admin,'https://other.test');
  await call('/versions',batch,403,{...admin,role:'operator'});
  await call('/versions',batch,201);
  const [v]=(await call('/versions')).items;
  assert.equal((await call('/versions',undefined,200,other)).items.length,0);
  await call('/versions/'+v.id+'/render',{revision:v.revision},404,other);
  const draft=structuredClone(v);
  draft.options[0].imageUrl='https://untrusted.test/img.png';
  await call('/versions/'+v.id+'/save',{revision:v.revision,draft},400);
  await call('/plans',{...settings,action:'save',enabled:true});
  const [plan]=(await call('/workflow')).plans;
  await call('/plans',{...settings,id:plan.id,action:'run'},404,other);
  await call('/plans/toggle',{id:plan.id,enabled:false},404,other);
  assert.equal((await call('/workflow')).plans[0].enabled,true);
});

test('cleanup only retires untouched seed examples and preserves a sole read-receipt question',async t=>{
  const {sqlite,first}=await setup(t);
  const {readFileSync}=await import('node:fs');
  const migration=readFileSync(new URL('../migrations/0105_studio_workflow.sql',import.meta.url),'utf8');
  const unwanted='别人暗中嫉妒你的真正特质是什么？';
  const query="INSERT INTO psychology_studio_topics (id, owner_id, title,hook_en,category,gameplay,platforms_json,conflict_note,options_json,cta_en,source,status,used_count,created_at,updated_at,deleted_at) VALUES (?,?,?,'test','personality','pick_one','[]','','[]','',?,'ready',?,1,?,0)";
  for(const [id,owner,title,source,used,updated] of [
    ['old','admin',unwanted,'seed',0,1],['mine','admin',unwanted,'manual',0,1],
    ['edited','admin',unwanted,'seed',0,2],['used','admin',unwanted,'seed',1,1],
    ['duplicate','admin','发消息已读 2 小时不回，你的第一反应暴露依恋型','seed',0,1],
    ['sole','other','发消息已读 2 小时不回，你的第一反应暴露依恋型','seed',0,1]
  ])sqlite.prepare(query).run(id,owner,title,source,used,updated);
  sqlite.exec(migration.slice(migration.indexOf('UPDATE psychology_studio_topics')));
  assert.deepEqual(sqlite.prepare('SELECT id FROM psychology_studio_topics WHERE deleted_at>0 ORDER BY id').all().map(r=>r.id),['duplicate','old']);
  assert.equal(first("SELECT COUNT(*) n FROM psychology_studio_topics WHERE title=? AND deleted_at=0",unwanted).n,3);
});

test('twenty single-topic rotations respect the three editorial weights and refuse render without library access',async t=>{
  const {sqlite,call}=await setup(t);
  for(let i=0;i<20;i++)await call('/plans',{...settings,count:1,channels:siteChannels.slice(0,1),action:'run'},201);
  const {groups}=await call('/workflow');
  const {items}=await call('/versions');
  const counts={relationship:0,self:0,life:0};
  for(const v of items)counts[groups[v.category]]++;
  assert.deepEqual(counts,{relationship:12,self:5,life:3});
  sqlite.prepare("UPDATE factory_users SET sidebar_modules_json=?").run(JSON.stringify(['psychology-studio']));
  await call('/versions/'+items[0].id+'/render',{revision:1},403);
});
