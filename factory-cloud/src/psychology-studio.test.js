import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fixture } from './psychology-cloud-test-fixture.js';
import { canAccessPath } from './sidebar.js';
import { claimTypeFilter } from './jobs.js';
import {
  DEFAULT_TEMPLATES,
  DEFAULT_TOPICS,
  STUDIO_API_BASE,
  handlePsychologyStudio,
  handleStudioWorkerUpload,
} from './psychology-studio.js';
import { buildStudioStoryboard } from '../../scripts/psychology-studio-storyboard.js';

const ORIGIN = 'https://factory.test';
const ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio'] };

function makeCall(env, actor = ADMIN) {
  return async (path, { method = 'GET', body, origin = ORIGIN, secFetchSite = 'same-origin' } = {}) => {
    const url = new URL(`${ORIGIN}${STUDIO_API_BASE}${path}`);
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (origin) headers.origin = origin;
    if (secFetchSite) headers['sec-fetch-site'] = secFetchSite;
    const req = new Request(url, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    try {
      return await handlePsychologyStudio(req, env, url, actor ? { user: actor } : null);
    } catch (err) {
      if (err.statusCode) return Response.json({ error: err.message }, { status: err.statusCode });
      throw err;
    }
  };
}

test('psychology-studio enforces admin-only module access and page routes', async (t) => {
  const { env } = await fixture(t);
  for (const path of ['/psychology-studio', '/psychology-studio.html', '/psychology-studio-templates', '/psychology-studio-templates.html']) {
    assert.equal(canAccessPath(ADMIN, path), true, path);
    assert.equal(canAccessPath({ ...ADMIN, role: 'operator' }, path), false, path);
    assert.equal(canAccessPath({ ...ADMIN, sidebarModules: ['psychology-video-hits'] }, path), false, path);
  }

  const unauth = await makeCall(env, null)('/bootstrap');
  assert.equal(unauth.status, 401);
  const opRes = await makeCall(env, { ...ADMIN, role: 'operator' })('/bootstrap');
  assert.equal(opRes.status, 403);
  const noGrant = await makeCall(env, { ...ADMIN, sidebarModules: ['accounts'] })('/bootstrap');
  assert.equal(noGrant.status, 403);

  const crossSite = await makeCall(env, ADMIN)('/topics', {
    method: 'POST',
    body: { title: 'Test' },
    origin: 'https://evil.example',
    secFetchSite: 'cross-site',
  });
  assert.equal(crossSite.status, 403);
});

test('bootstrap seeds curated topics and templates once and respects deletions', async (t) => {
  const { env } = await fixture(t);
  const call = makeCall(env);

  const res1 = await call('/bootstrap');
  assert.equal(res1.status, 200);
  const data1 = await res1.json();
  assert.equal(data1.topics.length, DEFAULT_TOPICS.length);
  assert.equal(data1.templates.length, DEFAULT_TEMPLATES.length);
  assert.equal(data1.templates.filter((tpl) => tpl.ratio === '16:9').length, 5);
  assert.equal(data1.templates.filter((tpl) => tpl.ratio === '9:16').length, 5);
  for (const layout of [
    'yt_score_quiz',
    'yt_this_or_that',
    'yt_linen_quiz',
    'yt_ranked_reveal',
    'yt_card_cut',
    'grid_elimination',
    'versus_duel',
    'pick_card_reveal',
    'vertical_midform_quiz',
    'budget_auction_card',
  ]) {
    assert.ok(data1.templates.some((tpl) => tpl.layout === layout), `missing layout ${layout}`);
  }
  assert.equal(data1.monetizationGoals.length, 3);
  assert.equal(data1.interactionOrigins.length, 2);
  assert.ok(data1.cardLibrary.length >= 20);

  // Deleting a seeded topic must not re-seed on next bootstrap
  const firstId = data1.topics[0].id;
  const delRes = await call(`/topics/${firstId}`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);

  const res2 = await call('/bootstrap');
  const data2 = await res2.json();
  assert.equal(data2.topics.length, DEFAULT_TOPICS.length - 1);
  assert.equal(data2.topics.some((item) => item.id === firstId), false);
});

test('topic and template CRUD works end-to-end with validation and builtin protection', async (t) => {
  const { env } = await fixture(t);
  const call = makeCall(env);
  const boot = await (await call('/bootstrap')).json();

  // Create custom topic
  const createTopicRes = await call('/topics', {
    method: 'POST',
    body: {
      title: '熬夜内耗 vs 早起焦虑',
      hookEn: 'Which 2AM habit secretly controls your week?',
      category: 'emotion',
      gameplay: 'versus',
      platforms: ['tiktok', 'youtube_shorts'],
      conflictNote: '情绪共鸣二选一',
      ctaEn: 'A or B? Drop your pick 👇',
      options: [
        { label: 'Overthinking Past', sub: 'Replay every word', zh: '反复复盘过去', reveal: 'Your nervous system still searches for closure.' },
        { label: 'Fearing Tomorrow', sub: 'Pre-live stress', zh: '提前焦虑未来', reveal: 'You try to control outcomes before they happen.' },
      ],
    },
  });
  assert.equal(createTopicRes.status, 201);
  const { topic } = await createTopicRes.json();
  assert.equal(topic.options.length, 2);
  assert.ok(topic.options[0].imageUrl.startsWith('https://deeppersonaai.com/cards/'));

  // Update & duplicate topic
  const patchRes = await call(`/topics/${topic.id}`, {
    method: 'PATCH',
    body: { title: '熬夜内耗 vs 早起焦虑（已更新）', status: 'draft' },
  });
  assert.equal(patchRes.status, 200);
  assert.equal((await patchRes.json()).topic.status, 'draft');

  const dupRes = await call(`/topics/${topic.id}/duplicate`, { method: 'POST' });
  assert.equal(dupRes.status, 201);
  const dupTopic = (await dupRes.json()).topic;
  assert.notEqual(dupTopic.id, topic.id);

  // Builtin template cannot be deleted, but can be edited & duplicated
  const builtin = boot.templates.find((item) => item.isBuiltin);
  const delBuiltin = await call(`/templates/${builtin.id}`, { method: 'DELETE' });
  assert.equal(delBuiltin.status, 409);

  const editBuiltin = await call(`/templates/${builtin.id}`, {
    method: 'PATCH',
    body: { theme: 'cream_editorial', config: { countdownSec: 4.5, stampText: 'GONE' } },
  });
  assert.equal(editBuiltin.status, 200);
  const updatedTpl = (await editBuiltin.json()).template;
  assert.equal(updatedTpl.theme, 'cream_editorial');
  assert.equal(updatedTpl.config.countdownSec, 4.5);
  assert.equal(updatedTpl.config.stampText, 'GONE');

  // Create custom template and delete it
  const createTplRes = await call('/templates', {
    method: 'POST',
    body: {
      name: '自定义黑金 16:9 恋爱连测',
      layout: 'yt_linen_quiz',
      platform: 'youtube_long',
      ratio: '16:9',
      theme: 'dark_gold',
      config: { hookSec: 2.5, countdownSec: 5 },
    },
  });
  assert.equal(createTplRes.status, 201);
  const customTpl = (await createTplRes.json()).template;
  assert.equal(customTpl.isBuiltin, false);
  assert.equal((await call(`/templates/${customTpl.id}`, { method: 'DELETE' })).status, 200);
});

test('AI topic generation parses structured JSON and auto-attaches card images', async (t) => {
  const { env } = await fixture(t);
  env.fetch = async (url) => {
    assert.match(String(url), /api\.kie\.ai/);
    return Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            topics: [
              {
                title: '你会为了安全感放弃心动吗？',
                hookEn: 'Would you trade electric chemistry for calm loyalty?',
                conflictNote: '安全感 vs 心动张力',
                ctaEn: 'Calm or Spark? Comment below 👇',
                options: [
                  { label: 'Calm Loyalty', sub: 'Always steady', zh: '稳定忠诚', reveal: 'Peace outlasts adrenaline every single time.' },
                  { label: 'Electric Spark', sub: 'Unforgettable pull', zh: '极致心动', reveal: 'You refuse to settle for a quiet compromise.' },
                ],
              },
            ],
          }),
        },
      }],
    });
  };

  const call = makeCall(env);
  const res = await call('/topics/generate', {
    method: 'POST',
    body: { category: 'love', gameplay: 'versus', count: 1, platforms: ['tiktok'] },
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.topics.length, 1);
  assert.equal(data.topics[0].source, 'ai');
  assert.equal(data.topics[0].options.length, 2);
  assert.ok(data.topics[0].options[0].imageUrl.startsWith('https://'));
});

test('v1 accounts seamlessly upgrade to 5 vertical + 5 horizontal builtins while preserving custom templates', async (t) => {
  const { env, sqlite } = await fixture(t);
  const nowMs = Date.now();
  sqlite.prepare(`
    INSERT INTO psychology_studio_templates
      (id, owner_id, name, description, platform, ratio, layout, theme, config_json, is_builtin, builtin_key, enabled, created_at, updated_at, deleted_at)
    VALUES
      ('old-b1', 'admin', 'Old T01', '', 'tiktok', '9:16', 'grid_elimination', 'dark_gold', '{}', 1, 't01-grid-elimination', 1, ?, ?, 0),
      ('old-b3', 'admin', 'Old T03', '', 'youtube_long', '16:9', 'yt_linen_quiz', 'warm_linen', '{}', 1, 't03-yt-linen-quiz', 1, ?, ?, 0),
      ('user-c1', 'admin', 'My Custom', '', 'tiktok', '9:16', 'versus_duel', 'midnight_mood', '{}', 0, '', 1, ?, ?, 0)
  `).run(nowMs, nowMs, nowMs, nowMs, nowMs, nowMs);

  const call = makeCall(env);
  const res = await call('/bootstrap');
  assert.equal(res.status, 200);
  const data = await res.json();
  const builtins = data.templates.filter((tpl) => tpl.isBuiltin);
  const customs = data.templates.filter((tpl) => !tpl.isBuiltin);
  assert.equal(builtins.length, 10);
  assert.equal(builtins.filter((tpl) => tpl.ratio === '16:9').length, 5);
  assert.equal(builtins.filter((tpl) => tpl.ratio === '9:16').length, 5);
  assert.equal(customs.length, 1);
  assert.equal(customs[0].id, 'user-c1');
});

test('V04 TikTok midform storyboard crosses 61s Creator Rewards threshold and render queue ingests MP4 into Material Library', async (t) => {
  const { env, sqlite } = await fixture(t);
  const r2Store = new Map();
  env.ARCHIVE = {
    async put(key, body, opts = {}) {
      const reader = body.getReader();
      const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
      const buf = Buffer.concat(chunks);
      if (opts.sha256) {
        const got = crypto.createHash('sha256').update(buf).digest('hex');
        if (got !== opts.sha256) throw new Error('checksum mismatch');
      }
      r2Store.set(key, { bytes: buf, httpMetadata: opts.httpMetadata || {} });
      return { key, size: buf.length };
    },
    async get(key) {
      const item = r2Store.get(key);
      if (!item) return null;
      return { size: item.bytes.length, body: new Response(item.bytes).body, httpMetadata: item.httpMetadata };
    },
    async delete(key) { r2Store.delete(key); },
  };
  // Ensure admin user has psychology-video-hits grant for Material Library ingest
  sqlite.prepare("UPDATE factory_users SET sidebar_modules_json = ? WHERE id = 'admin'")
    .run(JSON.stringify(['psychology-studio', 'psychology-video-hits', 'youtube', 'psychology-publish']));

  const call = makeCall(env, { ...ADMIN, sidebarModules: ['psychology-studio', 'psychology-video-hits'] });
  const boot = await (await call('/bootstrap')).json();
  const v04 = boot.templates.find((tpl) => tpl.layout === 'vertical_midform_quiz');
  const topic = boot.topics[0];
  assert.ok(v04);

  // Real render storyboard for V04 must cross 61 seconds
  const sb = buildStudioStoryboard(v04, [topic], { monetizationGoal: 'ad_revenue', previewMode: false });
  assert.ok(sb.totalSec >= 61, `Expected V04 real render >= 61s, got ${sb.totalSec}s`);

  // Worker claim filter blocks older workers without psychologyStudioRender capability
  const oldFilter = claimTypeFilter({ workerId: 'old-w' });
  assert.match(oldFilter.sql, /psychology-studio-render/);
  const newFilter = claimTypeFilter({ workerId: 'new-w', psychologyStudioRender: true });
  assert.doesNotMatch(newFilter.sql, /psychology-studio-render/);

  // Enqueue MP4 render via API
  const enqueueRes = await call('/renders', {
    method: 'POST',
    body: { topicIds: [topic.id], templateId: v04.id, monetizationGoal: 'ad_revenue' },
  });
  assert.equal(enqueueRes.status, 201);
  const { renders } = await enqueueRes.json();
  assert.equal(renders.length, 1);
  const render = renders[0];
  assert.equal(render.status, 'queued');
  assert.equal(render.importSource, 'psych-studio-ad');
  assert.ok(render.durationSec >= 61);

  // Simulate local Remotion worker uploading valid MP4 bytes
  const fakeMp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom00000000mp41isom'), Buffer.alloc(64, 7)]);
  const sha256 = crypto.createHash('sha256').update(fakeMp4).digest('hex');
  const uploadUrl = new URL(`${ORIGIN}/api/worker/psychology-studio-renders/${encodeURIComponent(render.id)}/upload`);
  const uploadReq = new Request(uploadUrl, {
    method: 'PUT',
    body: fakeMp4,
    headers: {
      'Content-Type': 'video/mp4',
      'X-File-Name': `${render.id}.mp4`,
      'X-File-Size': String(fakeMp4.length),
      'X-Content-SHA256': sha256,
      'X-Video-Duration': String(sb.totalSec),
      'X-Video-Width': '1080',
      'X-Video-Height': '1920',
    },
  });
  const uploadRes = await handleStudioWorkerUpload(uploadReq, env, uploadUrl);
  assert.equal(uploadRes.status, 201);
  const uploaded = await uploadRes.json();
  assert.ok(uploaded.videoAssetId);
  assert.ok(uploaded.videoSourceId.startsWith('vh-'));

  // Render list now reflects done + playable preview + TikTok/YouTube publish links
  const listRes = await call('/renders');
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  const doneRow = listData.renders.find((r) => r.id === render.id);
  assert.equal(doneRow.status, 'done');
  assert.equal(doneRow.videoAssetId, uploaded.videoAssetId);
  assert.match(doneRow.publishLinks.youtube, /\/youtube\?asset=/);
  assert.match(doneRow.publishLinks.tiktokNormal, /\/psychology-publish\?create=normal&readySource=vh-/);
  assert.match(doneRow.publishLinks.tiktokOne, /\/tiktok-one\?readySource=vh-/);
});

test('psychology-studio frontend HTML includes required console stylesheets and scripts', () => {
  const html = fs.readFileSync(new URL('../../public/psychology-studio.html', import.meta.url), 'utf8');
  assert.match(html, /href="\/theme-ops\.css"/);
  assert.match(html, /href="\/admin-ui\.css"/);
  assert.match(html, /href="\/psychology-workspace\.css"/);
  assert.match(html, /href="\/psychology-studio\.css"/);
  assert.match(html, /src="\/access\.js"/);
  assert.match(html, /src="\/psychology-studio\.js"/);
});

test('topic previews select compatible enabled templates and prioritize the chosen platform', async (t) => {
  const { env } = await fixture(t);
  const { topics, templates, layouts } = await (await makeCall(env)('/bootstrap')).json();
  const { runInNewContext } = await import('node:vm');
  const window = {};
  runInNewContext(fs.readFileSync(new URL('../../public/studio-workflow.js', import.meta.url), 'utf8'), { window });
  const match = (topic, catalog = templates, platform = 'all') =>
    Array.from(window.studioWorkflow.previewTemplates(topic, catalog, layouts, platform), tpl => tpl.layout);
  const topic = topics.find(t => t.title.includes('已读不回'));
  assert.deepEqual(match(topic), ['pick_card_reveal', 'yt_linen_quiz', 'versus_duel']);
  assert.equal(match(topic, templates, 'youtube_long')[0], 'yt_linen_quiz');
  assert.deepEqual(match({ ...topic, platforms: ['tiktok'] }), ['pick_card_reveal', 'versus_duel']);
  assert.deepEqual(match({ ...topic, options: topic.options.slice(0, 2) }), ['versus_duel']);
  assert.deepEqual(match({ ...topic, gameplay: 'elimination' }), ['grid_elimination', 'versus_duel']);
  assert.deepEqual(match(topic, templates.map(t => ({ ...t, enabled: false }))), []);
  assert.deepEqual(match({ ...topic, gameplay: 'unknown' }), []);
  const duel = templates.find(t => t.layout === 'versus_duel');
  const sb = buildStudioStoryboard(duel, [topic]);
  assert.equal(sb.ctaText, 'A or B? Tell us why.');
  for (const item of topics) assert.ok(match(item).length, item.title);
});

test('a two-card YouTube duel renders one round without adding unrelated cards', async (t) => {
  const { env } = await fixture(t);
  const { topics, templates } = await (await makeCall(env)('/bootstrap')).json();
  const pair = topics.find(t => t.gameplay === 'versus' && t.options.length === 2);
  const tpl = templates.find(t => t.layout === 'yt_this_or_that');
  const sb = buildStudioStoryboard(tpl, [pair]);
  const rounds = sb.beats.filter(beat => beat.type === 'tot_countdown');
  assert.equal(rounds.length, 1);
  assert.deepEqual([rounds[0].left.label, rounds[0].right.label], pair.options.map(o => o.label));
});
