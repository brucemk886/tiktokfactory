import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './psychology-cloud-test-fixture.js';
import {toPublicUser,handleAccounts} from './auth.js';
import {SIDEBAR_MODULES,canAccessPath,sidebarModuleIdsForRole,visibleSidebarModules} from './sidebar.js';
import {handleVideoHits,videoHitUser,sourceRow} from './psychology-video-hits.js';
import {handlePsychologyAutoPublish,loadAutoUser} from './psychology-auto-publish.js';
import {handlePsychologyAutopilot} from './psychology-autopilot.js';
import {handlePsychologyCopyLibrary} from './psychology-copy-library.js';
import {handlePsychologyPeerHits} from './psychology-peer-hits.js';
import {handlePsychologyTopicBank} from './psychology-topic-bank.js';
import {handlePsychologyCreative} from './psychology-creative.js';
import {handlePsychologyComments} from './psychology-comments.js';
import {handlePsychologyAutoReplies} from './psychology-auto-replies.js';
import {handlePsychologyManagement} from './psychology-management-api.js';
import {assertOfficialPublishAccess} from './official.js';
import {sha256Hex} from './http.js';
import worker from './index.js';
const psychology=SIDEBAR_MODULES.filter(m=>['psychology','psychology-legacy'].includes(m.group?.id)||m.id==='psychology-website');
const member=(modules=[])=>({id:'member',username:'member',role:'operator',active:true,sidebarModules:modules,allowedAccountGroups:['g']});
async function setup(t){const f=await fixture(t);f.sqlite.prepare("INSERT INTO factory_users(id,username,role,password_hash,password_salt,sidebar_modules_json,allowed_account_groups_json,created_at,updated_at) VALUES('member','member','operator','','','[]','[\"g\"]',0,0)").run();f.grant=(...modules)=>{f.sqlite.prepare("UPDATE factory_users SET sidebar_modules_json=? WHERE id='member'").run(JSON.stringify(modules));return toPublicUser(f.sqlite.prepare("SELECT * FROM factory_users WHERE id='member'").get());};return f;}
async function call(f,handler,path,actor,method='GET',body){const url=new URL(path,'https://factory.test'),req=new Request(url,{method,...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});try{return await handler(req,f.env,url,{user:actor});}catch(e){if(e.statusCode)return Response.json({error:e.message},{status:e.statusCode});throw e;}}
test('all 18 psychology checkboxes are grantable; exact member grants survive normalization and html aliases',()=>{
 assert.equal(psychology.length,18);
 for(const m of psychology){assert.ok(sidebarModuleIdsForRole('operator').includes(m.id),m.id);const user=toPublicUser({...member(),sidebar_modules_json:JSON.stringify([m.id])});assert.deepEqual(user.sidebarModules,[m.id]);for(const path of [m.href,m.href+'.html']){assert.equal(canAccessPath(user,path),true,path);assert.equal(canAccessPath(member(),path),false,path);}}
 assert.deepEqual(toPublicUser({...member(),sidebar_modules_json:'["psychology"]'}).sidebarModules,['psychology']);
 assert.equal(canAccessPath(member(['psychology-autopilot']),'/psychology-website'),false);
 assert.equal(canAccessPath(member(['psychology-publish']),'/psychology-publish-designs'),false);
 for(const path of ['/accounts','/factory-api','/photo-factory'])assert.equal(canAccessPath(member(psychology.map(m=>m.id)),path),false,path);
});
test('only an admin can save or revoke member grants, and unrelated admin modules are filtered',async t=>{
 const f=await setup(t),admin={id:'admin',role:'admin'};
 let response=await call(f,handleAccounts,'/api/admin/accounts/member',admin,'PATCH',{sidebarModules:['psychology-video-hits','psychology-publish','accounts','factory-api']});assert.equal(response.status,200);assert.deepEqual((await response.json()).user.sidebarModules,['psychology-video-hits','psychology-publish']);
 const saved=toPublicUser(f.sqlite.prepare("SELECT * FROM factory_users WHERE id='member'").get());assert.equal(saved.role,'operator');
 assert.equal((await call(f,handleAccounts,'/api/admin/accounts/member',saved,'PATCH',{role:'admin'})).status,403);
 response=await call(f,handleAccounts,'/api/admin/accounts/member',admin,'PATCH',{sidebarModules:[]});assert.equal(response.status,200);assert.deepEqual((await response.json()).user.sidebarModules,[]);
});
const routes=[
 ['psychology-video-hits',handleVideoHits,'/api/psychology-video-hits'],
 ['psychology-copy-library',handlePsychologyCopyLibrary,'/api/psychology-copy-library'],
 ['psychology-peer-hits',handlePsychologyPeerHits,'/api/psychology-peer-hits'],
 ['psychology-topic-bank',handlePsychologyTopicBank,'/api/psychology-template-topics'],
 ['psychology-publish',handlePsychologyAutoPublish,'/api/psychology-auto-publish'],
 ['psychology-publish-sources',handlePsychologyAutoPublish,'/api/psychology-auto-publish/sources'],
 ['psychology-production',handlePsychologyPeerHits,'/api/psychology-peer-hits/production'],
 ['psychology-autopilot',handlePsychologyAutopilot,'/api/psychology-autopilot'],
 ['psychology-publish-designs',handlePsychologyCreative,'/api/psychology-creative/bindings'],
 ['psychology-publish-designs',handlePsychologyManagement,'/api/psychology-management/styles'],
 ['psychology-comments',handlePsychologyComments,'/api/psychology-comments'],
 ['psychology-comments',handlePsychologyAutoReplies,'/api/psychology-auto-replies'],
];
for(const [grant,handler,path] of routes)test(`member module grant authorizes ${path} and removal denies it`,async t=>{const f=await setup(t);const denied=await call(f,handler,path,f.grant());assert.equal(denied.status,403);const response=await call(f,handler,path,f.grant(grant));assert.equal(response.status,200,await response.clone().text());assert.equal((await call(f,handler,path,f.grant())).status,403);assert.equal(f.requests.length,0);});
test('publish and video-hit background checks reload grants; assigned account scope and ownership remain',async t=>{
 const f=await setup(t),user=f.grant('psychology-publish','psychology-video-hits');
 assert.equal((await loadAutoUser(f.db,'member')).role,'operator');assert.equal((await videoHitUser(f.db,user)).role,'operator');
 await assertOfficialPublishAccess(f.env,user,{module:'psychology',connectionIds:['a']});
 await assert.rejects(assertOfficialPublishAccess(f.env,user,{module:'psychology',connectionIds:['outside']}),e=>e.statusCode===403);
 await assert.rejects(sourceRow(f.db,crypto.randomUUID(),user),e=>e.statusCode===404);
 f.grant();await assert.rejects(loadAutoUser(f.db,'member'),e=>e.statusCode===403);await assert.rejects(videoHitUser(f.db,user),e=>e.statusCode===403);assert.equal(f.requests.length,0);
});
test('granting a psychology module does not allow members to manage credentials',async t=>{
 const f=await setup(t);for(const [grant,handler,path] of [
 ['psychology-peer-hits',handlePsychologyPeerHits,'/api/psychology-peer-hits/api-key'],
 ['psychology-topic-bank',handlePsychologyTopicBank,'/api/psychology-template-topics/api-key'],
 ['psychology-publish-designs',handlePsychologyManagement,'/api/psychology-management/api-key'],
 ]){const response=await call(f,handler,path,f.grant(grant),'POST',{});assert.equal(response.status,403,path);}
});

import {handleCompat} from './compat.js';
import {handleJobs} from './jobs.js';
import {kvGet,kvSet} from './kv.js';
test('member template preferences are personal and shared credentials remain admin-only',async t=>{
 const f=await setup(t),actor=f.grant('psychology-collage');await kvSet(f.db,'psychology-settings',{kieApiKey:'fixture-kie',elevenLabsApiKey:'fixture-voice',elevenLabsVoiceId:'voice',titleFontSize:68});
 const path='/api/psychology/settings';assert.equal((await call(f,handleCompat,path,actor,'POST',{titleFontSize:42,kieApiKey:'',elevenLabsApiKey:''})).status,200);
 const own=await (await call(f,handleCompat,path,actor)).json();assert.equal(own.titleFontSize,42);assert.equal(own.kieApiKey,undefined);assert.equal(own.configured,true);assert.equal((await kvGet(f.db,'psychology-settings')).titleFontSize,68);
 assert.equal((await call(f,handleCompat,path,actor,'POST',{kieApiKey:'forbidden'})).status,403);assert.equal((await call(f,handleCompat,path,f.grant())).status,403);
});
test('member template generation checks the selected template before enqueueing',async t=>{
 const f=await setup(t);for(const [grant,path] of [['psychology-collage','/api/psychology-collage/start'],['psychology-narrative','/api/psychology-narrative/start']]){
 assert.equal((await call(f,handleJobs,path,f.grant(),'POST',{topic:'Fixture test'})).status,403);
 assert.equal((await call(f,handleJobs,path,f.grant(grant),'POST',{topic:'Fixture test'})).status,200);
 }
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM factory_jobs').get().n,2);assert.equal(f.requests.length,0);
});

test('autopilot-only grant cannot create active publishing plans; publish-only cannot edit the copy library',async t=>{
 const f=await setup(t),actor=f.grant('psychology-autopilot');
 assert.equal((await call(f,handlePsychologyAutopilot,'/api/psychology-autopilot',actor,'POST',{groupId:'g',strategy:'original',days:7})).status,403);
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM psychology_autopilots').get().n,0);
 assert.equal((await call(f,handlePsychologyCreative,'/api/psychology-creative/copies',f.grant('psychology-publish'))).status,403);assert.equal(f.requests.length,0);
});

const accountsPath = '/api/admin/accounts';
const navigationPath = '/api/auth/me?view=navigation';
const adminSession = 'sidebar-test-session';
const fixturePassword = 'fixture-password';

async function sidebarFixture(t) {
  const f = await setup(t);
  f.sqlite.prepare('INSERT INTO factory_sessions (token_hash, user_id, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, 0, 0)')
    .run(await sha256Hex(adminSession), 'admin', Date.now() + 60_000);
  f.request = (path, { method = 'GET', body, cookie = 'lf_session=' + adminSession } = {}) =>
    worker.fetch(new Request('https://factory.test' + path, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    }), f.env, {});
  f.readModules = (id) => f.sqlite.prepare('SELECT sidebar_modules_json FROM factory_users WHERE id = ?').get(id).sidebar_modules_json;
  return f;
}

async function readResponse(response, status = 200) {
  assert.equal(response.status, status, await response.clone().text());
  return response.json();
}

test('admin can remove every optional sidebar module individually and reload the exact selection', async t => {
  const f = await sidebarFixture(t);
  const allowed = sidebarModuleIdsForRole('admin');
  const optional = allowed.filter(id => id !== 'accounts');
  for (const removed of optional) {
    const selection = optional.filter(id => id !== removed);
    const expected = allowed.filter(id => id !== removed);
    const body = { sidebarModules: [...selection, selection[0], 'unknown-module'] };
    const { user: saved } = await readResponse(await f.request(accountsPath + '/admin', { method: 'PATCH', body }));
    assert.deepEqual(saved.sidebarModules, expected, removed);
    const { user: reloaded } = await readResponse(await f.request(navigationPath));
    assert.deepEqual(reloaded.sidebarModules, expected, removed);
    assert.deepEqual(visibleSidebarModules(reloaded).map(item => item.id), expected, removed);
    if (removed === 'quiz' || removed === 'ai') {
      assert.equal(canAccessPath(reloaded, '/' + removed), false);
      assert.equal(canAccessPath(reloaded, '/schulte'), true);
      assert.equal(canAccessPath(reloaded, '/podcast'), true);
    }
  }

  const { user: saved } = await readResponse(await f.request(accountsPath + '/admin', {
    method: 'PATCH', body: { sidebarModules: [] }
  }));
  assert.deepEqual(saved.sidebarModules, ['accounts']);
  const { user, home } = await readResponse(await f.request(navigationPath));
  assert.deepEqual(user.sidebarModules, ['accounts']);
  assert.equal(home, '/accounts');
  assert.equal(canAccessPath(user, '/accounts'), true);
  const { users } = await readResponse(await f.request(accountsPath));
  assert.deepEqual(users.find(item => item.id === 'admin').sidebarModules, ['accounts']);
});

test('explicit account creation uses exact grants on login and keeps D1 membership queries compatible', async t => {
  const f = await sidebarFixture(t);
  const username = 'optional-admin';
  const selection = ['schulte', 'novel-library', 'psychology-video-hits', 'psychology-publish', 'analytics-settings'];
  const expected = [...selection, 'accounts'];
  const { user: created } = await readResponse(await f.request(accountsPath, {
    method: 'POST', body: { username, password: fixturePassword, role: 'admin', sidebarModules: selection }
  }), 201);
  assert.deepEqual(created.sidebarModules, expected);
  const login = await f.request('/api/auth/login', { method: 'POST', body: { username, password: fixturePassword } });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await readResponse(login)).user.sidebarModules, expected);
  assert.deepEqual((await readResponse(await f.request(navigationPath, { cookie }))).user.sidebarModules, expected);

  const stored = f.readModules(created.id);
  const hasGrant = f.sqlite.prepare('SELECT EXISTS(SELECT 1 FROM json_each(?) WHERE value = ?) AS granted');
  assert.equal(hasGrant.get(stored, 'psychology-video-hits').granted, 1);
  assert.equal(hasGrant.get(stored, 'psychology-copy-library').granted, 0);
  const { user: updated } = await readResponse(await f.request(accountsPath + '/' + created.id, {
    method: 'PATCH', body: { displayName: 'Updated account' }
  }));
  assert.deepEqual(updated.sidebarModules, expected);
  assert.equal(f.readModules(created.id), stored);
});

test('unmarked D1 rows retain their old effective selection until a module list is explicitly saved', async t => {
  const f = await sidebarFixture(t);
  const seed = ['schulte', 'novel-library', 'psychology-publish', 'analytics-settings', 'accounts'];
  const stored = JSON.stringify(seed);
  f.sqlite.prepare("UPDATE factory_users SET sidebar_modules_json = ? WHERE id = 'admin'").run(stored);
  const { user: legacy } = await readResponse(await f.request(navigationPath));
  for (const id of ['mid-video-ops-report', 'mid-video-publish', 'photo-factory-library', 'novel-exceptions',
    'psychology-copy-library', 'geelark-profiles', 'work-journal', 'factory-api']) {
    assert.ok(legacy.sidebarModules.includes(id), id);
  }
  assert.equal(f.readModules('admin'), stored);
  const { user: renamed } = await readResponse(await f.request(accountsPath + '/admin', {
    method: 'PATCH', body: { displayName: 'Renamed admin' }
  }));
  assert.deepEqual(renamed.sidebarModules, legacy.sidebarModules);
  assert.equal(f.readModules('admin'), stored);

  const { user: saved } = await readResponse(await f.request(accountsPath + '/admin', {
    method: 'PATCH', body: { sidebarModules: seed }
  }));
  assert.deepEqual(saved.sidebarModules, seed);
  assert.deepEqual((await readResponse(await f.request(navigationPath))).user.sidebarModules, seed);
  assert.notEqual(f.readModules('admin'), stored);
  assert.deepEqual(toPublicUser({ role: 'admin', sidebar_modules_json: '[]' }).sidebarModules, []);
  assert.deepEqual(toPublicUser({ role: 'operator', sidebar_modules_json: '["schulte","psychology","accounts"]' }).sidebarModules,
    ['schulte', 'mid-video-ops-report', 'mid-video-publish', 'psychology']);
});

test('operator saves filter admin grants, and role-only updates preserve exact sidebar intent', async t => {
  const f = await sidebarFixture(t);
  const username = 'limited-member';
  const body = {
    username, password: fixturePassword, role: 'operator',
    sidebarModules: ['schulte', 'novel-library', 'psychology', 'quiz', 'photo-factory', 'novel-exceptions', 'geelark-profiles', 'factory-api', 'accounts']
  };
  const expected = ['schulte', 'novel-library', 'psychology'];
  const { user: member } = await readResponse(await f.request(accountsPath, { method: 'POST', body }), 201);
  assert.deepEqual(member.sidebarModules, expected);
  const login = await f.request('/api/auth/login', { method: 'POST', body: { username, password: fixturePassword } });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await readResponse(await f.request(navigationPath, { cookie }))).user.sidebarModules, expected);
  const denied = await f.request(accountsPath + '/' + member.id, { method: 'PATCH', body: { role: 'admin' }, cookie });
  assert.equal(denied.status, 403);
  assert.equal(canAccessPath(member, '/accounts'), false);

  const patch = (body) => f.request(accountsPath + '/' + member.id, { method: 'PATCH', body });
  const { user: promoted } = await readResponse(await patch({ role: 'admin' }));
  assert.deepEqual(promoted.sidebarModules, [...expected, 'accounts']);
  await readResponse(await patch({ sidebarModules: [...expected, 'photo-factory'] }));
  const { user: demoted } = await readResponse(await patch({ role: 'operator' }));
  assert.deepEqual(demoted.sidebarModules, expected);
  assert.deepEqual((await readResponse(await patch({ sidebarModules: [] }))).user.sidebarModules, []);
  assert.deepEqual((await readResponse(await f.request(navigationPath, { cookie }))).user.sidebarModules, []);
});

test('v1 saved sidebar selections carry forward newly split TikTok One and benchmark modules while keeping removals', async t => {
  const f = await sidebarFixture(t);
  const v1 = ['@sidebar:v1', 'hub', 'psychology-video-hits', 'psychology-publish', 'psychology-effects', 'psychology-website', 'accounts'];
  f.sqlite.prepare("UPDATE factory_users SET sidebar_modules_json = ? WHERE id = 'admin'").run(JSON.stringify(v1));
  const { user } = await readResponse(await f.request(navigationPath));
  assert.ok(user.sidebarModules.includes('tiktok-one-publish'));
  assert.ok(user.sidebarModules.includes('tiktok-one-report'));
  assert.ok(user.sidebarModules.includes('psychology-benchmarks'));
  assert.ok(user.sidebarModules.includes('psychology-website'));
  assert.equal(user.sidebarModules.includes('quiz'), false);
  assert.equal(user.sidebarModules.includes('ai'), false);
});
