import { json, readJson } from './http.js';
import { prepareQueuedJob } from './jobs.js';
import { videoHitUser } from './psychology-video-hits.js';
import { isStudioImageUrl, prepareStudioImages } from './studio-variant-images.js';
import { EPISODE_LIMITS, buildEpisodeStoryboard, normalizeEpisode } from '../../scripts/psychology-episode.js';

// YouTube long-form line. Each episode is one written script that a person edits and approves; nothing is mass-produced.
export const EPISODE_SOURCE = 'youtube-episode';
const SITE = 'https://deeppersonaai.com';
const VOICES = ['af_heart', 'af_bella', 'af_nicole', 'am_adam', 'am_michael', 'bf_emma', 'bm_george'];
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const check = (ok, message, statusCode = 400) => { if (!ok) throw Object.assign(new Error(message), { statusCode }); };
const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const rules = `You write one narrated YouTube episode for DeepPersonaAI, a relationship and self-reflection channel. Audience: English-speaking adults.
Return JSON only: {"title","description","open":{"line","say"},"rounds":[{"id","prompt","say","cards":[{"id","label","say"}]}],"ending":{"line","say"},"cta":{"line","say"}}.
Input rounds and cards are numbered. Keep every id, keep the round order you think builds best, and use 2 to 4 cards per round. Never invent ids.
One idea must run through the whole episode, and the ending must pay it off using what the viewer picked. Tell the viewer in the opening what to keep track of.
Write for the ear: short sentences, concrete situations, the odd dry joke. Vary how rounds open; no two may use the same sentence pattern. Round narration 25-45 words, card narration 25-45 words, opening 50-70, ending 110-150, call to action under 35. Total 750-1000 words.
Card narration explains what keeping or dropping it may say about someone. Use may, might, often. No diagnosis, no disorder names, no promises, no statistics, no invented studies, no manipulation tactics.
On-screen limits: title 95 characters, line 60, prompt 70, label 28. Plain text, no emoji, no markdown, no links.`;

function parse(input) {
  const script = normalizeEpisode(input);
  for (const round of script.rounds) for (const card of round.cards) check(isStudioImageUrl(card.imageUrl), `「${card.label}」请使用站内卡片或已生成的图片`);
  const target = clean(input.target, 80) || 'home', voice = VOICES.includes(input.voice) ? input.voice : VOICES[0];
  check(/^[a-z0-9_-]+$/i.test(target), '落地页无效');
  return { ...script, target, voice };
}

/** Starting point from the topic bank, without AI: the existing prompt and card readings, ready to be edited. */
function outline(topics, input) {
  return {
    title: clean(input.angle, 95) || 'What would you give up last?', description: '', target: input.target, voice: input.voice,
    open: { line: 'What would you give up last?', say: 'Every round, something has to go. Make your choice before the timer ends, and keep track of what you protect. We will put it together at the end.' },
    rounds: topics.map(t => ({ prompt: t.hookEn, say: t.hookEn, cards: t.options.slice(0, 4).map(o => ({ label: o.label, imageUrl: o.imageUrl, say: o.reveal || o.sub || o.label })) })),
    ending: { line: 'What your picks have in common', say: 'Look back at what you kept. The round that annoyed you most is usually the one worth talking about.' },
    cta: { line: 'Make your own cuts', say: 'The free version is linked below. Tell me which round made you stop.' },
  };
}

async function write(env, base, angle) {
  const key = String(env.KIE_API_KEY || '').trim();
  check(key, '未配置 AI 文案服务，请先用选题直接建稿', 503);
  const source = base.rounds.map((round, id) => ({ id, prompt: round.prompt, cards: round.cards.map((card, k) => ({ id: k, label: card.label, note: card.say })) }));
  let response;
  try {
    // One explicit request. An uncertain outcome is never resent.
    response = await (env.fetch || fetch)('https://api.kie.ai/gemini-3-8-flash-openai/v1/chat/completions', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(180000),
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ stream: false, include_thoughts: false, messages: [{ role: 'system', content: rules }, { role: 'user', content: JSON.stringify({ angle, rounds: source }) }] }),
    });
  } catch { check(false, 'AI 服务未返回结果，未自动重试。请先核对调用状态。', 502); }
  check(response.ok, `AI 写稿未成功（${response.status}），未自动重试。`, 502);
  try {
    const raw = String((await response.json()).choices[0].message.content);
    const out = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    // Pictures always come from the topic bank, never from the model.
    out.rounds = out.rounds.map(round => ({ ...round, cards: round.cards.map(card => ({ ...card, imageUrl: base.rounds[round.id].cards[card.id].imageUrl })) }));
    return { ...out, target: base.target, voice: base.voice };
  } catch { check(false, 'AI 稿件无法解析，未自动重试。', 502); }
}

const prompts = script => script.rounds.map(r => r.prompt.toLowerCase());
const estimate = script => Math.round(buildEpisodeStoryboard(script).totalSec);

/** Problems that would make an episode look like a repeat, or fall outside the format. */
export function episodeProblem(script, earlier = []) {
  const sec = estimate(script);
  if (sec < EPISODE_LIMITS.minSec || sec > EPISODE_LIMITS.maxSec) return `预计 ${Math.floor(sec / 60)} 分 ${sec % 60} 秒，应在 4–9 分钟之间，请增减旁白`;
  const says = [script.open, ...script.rounds.flatMap(r => [r, ...r.cards]), script.ending, script.cta].map(x => x.say.toLowerCase());
  if (new Set(says).size !== says.length) return '有两段旁白完全相同，请改写其中一段';
  const mine = prompts(script);
  const twin = earlier.find(other => prompts(other).filter(p => mine.includes(p)).length * 2 >= mine.length);
  if (twin) return `一半以上题目和《${twin.title}》重复，YouTube 会判为重复内容，请换题`;
  return '';
}

export async function studioEpisodes(request, env, user, sub, loadBank, formatRender) {
  const db = env.DB, stamp = Date.now();
  if (request.method === 'GET' && sub === '/episodes') {
    const { results } = await q(db, 'SELECT id episode_id,script_json,revision,render_id FROM psychology_studio_episodes WHERE owner_id=? AND deleted_at=0 ORDER BY updated_at DESC LIMIT 50', user.id).all();
    const renders = new Map((await q(db, `SELECT * FROM psychology_studio_renders WHERE owner_id=? AND import_source=? ORDER BY created_at DESC LIMIT 200`, user.id, EPISODE_SOURCE).all()).results.map(r => [r.id, r]));
    return json({ voices: VOICES, limits: EPISODE_LIMITS, episodes: results.map(row => {
      const script = JSON.parse(row.script_json), render = renders.get(row.render_id);
      return { id: row.episode_id, revision: row.revision, script, estimateSec: estimate(script), render: render ? { ...formatRender(render), revision: JSON.parse(render.spec_json).revision } : null };
    }) });
  }
  if (request.method !== 'POST') return null;
  const body = await readJson(request);
  if (sub === '/episodes') {
    const ids = [...new Set(Array.isArray(body.topicIds) ? body.topicIds : [])];
    check(ids.length >= EPISODE_LIMITS.minRounds && ids.length <= EPISODE_LIMITS.maxRounds, `请选择 ${EPISODE_LIMITS.minRounds}–${EPISODE_LIMITS.maxRounds} 道题组成一期`);
    const bank = await loadBank(db, user.id);
    const topics = ids.map(id => bank.topics.find(t => t.id === id && t.status === 'ready'));
    check(topics.every(Boolean), '所选题目已停用，请刷新');
    const base = outline(topics, body);
    const script = parse(body.ai === true ? await write(env, base, clean(body.angle, 300)) : base);
    const id = 'ep-' + crypto.randomUUID();
    await q(db, 'INSERT INTO psychology_studio_episodes(id,owner_id,title,script_json,created_at,updated_at) VALUES(?,?,?,?,?,?)', id, user.id, script.title, JSON.stringify(script), stamp, stamp).run();
    return json({ id }, 201);
  }
  const match = sub.match(/^\/episodes\/(ep-[a-f0-9-]{36})\/(save|render|remove)$/);
  check(match, '请求无效', 404);
  const row = await q(db, 'SELECT * FROM psychology_studio_episodes WHERE id=? AND owner_id=? AND deleted_at=0', match[1], user.id).first();
  check(row, '没有这一期', 404);
  check(row.revision === body.revision, '其他页面已更新，请刷新后重试', 409);
  if (match[2] === 'remove') {
    await q(db, 'UPDATE psychology_studio_episodes SET deleted_at=? WHERE id=?', stamp, row.id).run();
    return json({ ok: true });
  }
  if (match[2] === 'save') {
    const script = parse(body.script || {});
    await prepareStudioImages(env, user.id, script);
    const saved = await q(db, 'UPDATE psychology_studio_episodes SET title=?,script_json=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?', script.title, JSON.stringify(script), stamp, row.id, row.revision).run();
    check(saved.meta.changes, '其他页面已更新，请刷新后重试', 409);
    return json({ ok: true, revision: row.revision + 1, estimateSec: estimate(script) });
  }
  const script = parse(JSON.parse(row.script_json));
  const last = row.render_id ? await q(db, 'SELECT status,spec_json FROM psychology_studio_renders WHERE id=?', row.render_id).first() : null;
  check(!last || last.status === 'failed' || JSON.parse(last.spec_json).revision !== row.revision, '这一版已经提交过出片', 409);
  check(!last || !['queued', 'running'].includes(last.status), '上一版还在出片，请等它完成', 409);
  const earlier = (await q(db, "SELECT script_json FROM psychology_studio_episodes WHERE owner_id=? AND id<>? AND render_id<>'' ORDER BY updated_at DESC LIMIT 100", user.id, row.id).all()).results.map(r => JSON.parse(r.script_json));
  const problem = episodeProblem(script, earlier);
  check(!problem, problem);
  await videoHitUser(db, user);
  await prepareStudioImages(env, user.id, script);
  const link = new URL(SITE + (script.target === 'home' ? '/' : '/quiz/' + script.target));
  link.search = new URLSearchParams({ utm_source: 'youtube', utm_medium: 'youtube_long', utm_campaign: 'episode', utm_content: row.id });
  const caption = [link.href, script.description].filter(Boolean).join('\n\n');
  const renderId = 'pse-' + crypto.randomUUID();
  const spec = { schema: 'psychology-episode-v1', kind: 'episode', renderId, revision: row.revision, voice: script.voice, episode: script };
  const job = prepareQueuedJob(db, { type: 'psychology-studio-render', title: 'YouTube 长视频 · ' + script.title.slice(0, 40), payload: { renderId, importSource: EPISODE_SOURCE, spec }, createdBy: user.username });
  try {
    await db.batch([
      // A second click or an edit in another window yields NULL in a NOT NULL column and rolls everything back.
      q(db, `INSERT INTO psychology_studio_renders(id,owner_id,topic_id,template_id,job_id,monetization_goal,platform,ratio,width,height,duration_sec,title,caption,spec_json,percent,message,import_source,created_at,updated_at)
        VALUES(?,?,'episode',(SELECT 'episode' FROM psychology_studio_episodes WHERE id=? AND revision=? AND render_id=? AND deleted_at=0),?,'site_traffic','youtube_long','16:9',1920,1080,?,?,?,?,2,'已审核，等待配音和渲染',?,?,?)`,
        renderId, user.id, row.id, row.revision, row.render_id, job.id, estimate(script), script.title, caption, JSON.stringify(spec), EPISODE_SOURCE, stamp, stamp),
      job.statement,
      q(db, 'UPDATE psychology_studio_episodes SET render_id=?,updated_at=? WHERE id=?', renderId, stamp, row.id),
    ]);
  } catch (error) {
    if (/constraint/i.test(error.message)) check(false, '这一版已经提交，请刷新', 409);
    throw error;
  }
  return json({ renderId }, 201);
}
