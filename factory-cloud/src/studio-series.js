import { json, readJson } from './http.js';
import { isCompatible } from './studio-variants.js';

// Short-video production line. People approve three samples per series; the cron then keeps a stock of checked variants
// under the series' own import source, which an autopilot plan publishes from.
const SAMPLES = 3;
const PER_TICK = 10;
const HOUR = 3600000;
const MATURE = 72 * HOUR;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const check = (ok, message, statusCode = 400) => { if (!ok) throw Object.assign(new Error(message), { statusCode }); };
const clean = (value, max) => String(value ?? '').trim().slice(0, max);
const short = ['grid_elimination', 'versus_duel', 'pick_card_reveal', 'budget_auction_card'];

/** Automatic checks on every video before it is rendered. Returns the first problem, or ''. */
export function variantProblem(draft, storyboard) {
  const text = [draft.hookEn, draft.ctaEn, draft.caption, ...draft.options.flatMap(o => [o.label, o.sub, o.reveal])].map(v => String(v || ''));
  if (text.some(v => /undefined|null|\[object|Option \d/.test(v))) return '文案里有占位内容';
  if (text.some(v => /[\u4e00-\u9fff]/.test(v))) return '英文文案里混入中文';
  if (!draft.hookEn || draft.hookEn.length > 90) return '开场为空或超过 90 字符，画面放不下';
  if (draft.caption.length > 2000) return '发布文案过长';
  if (draft.options.some(o => !o.label || o.label.length > 26)) return '卡片标题为空或超过 26 字符';
  if (draft.options.some(o => String(o.reveal || '').length > 170)) return '解读超过 170 字符，画面放不下';
  if (new Set(draft.options.map(o => o.label.toLowerCase())).size !== draft.options.length) return '同一条视频里有重复卡片';
  if (draft.options.some(o => !/^(https:\/\/|\/api\/)/.test(o.imageUrl || ''))) return '有卡片缺少配图';
  if (!(storyboard.totalSec >= 8 && storyboard.totalSec <= 60)) return '时长不在 8–60 秒';
  return '';
}
const signature = draft => [draft.layout, draft.hookEn, ...draft.options.map(o => o.label)].join('|').toLowerCase();

function parseConfig(input) {
  const topicIds = [...new Set(Array.isArray(input.topicIds) ? input.topicIds.map(id => clean(id, 100)).filter(Boolean) : [])];
  check(topicIds.length >= 1 && topicIds.length <= 10, '每个系列选择 1–10 道同类选题');
  const stock = Number(input.stock ?? 40);
  check(Number.isInteger(stock) && stock >= 3 && stock <= 200, '库存目标为 3–200 条');
  check(['growth', 'site_traffic'].includes(input.goal), '请选择起号或网站引流');
  return { topicIds, templateId: clean(input.templateId, 100), goal: input.goal, target: clean(input.target, 80) || 'auto', stock };
}

/** @param {object} kit Shared pieces of studio-workflow: loadBank, compose, history, sitesFor, planStatements, compile, renderVersion. */
export function studioSeries(kit) {
  async function make(env, user, series, count, sample) {
    const { DB: db } = env;
    const config = JSON.parse(series.config_json);
    const channel = { platform: 'tiktok', goal: config.goal, templateId: config.templateId, style: '', angle: '' };
    const full = { channels: [channel], target: config.target };
    const [bank, sites] = await Promise.all([kit.loadBank(db, user.id), kit.sitesFor(env, full)]);
    const template = bank.templates.find(t => t.id === config.templateId);
    const topics = config.topicIds.map(id => bank.topics.find(t => t.id === id && t.status === 'ready')).filter(t => t && template && isCompatible(t, template, 'tiktok'));
    check(topics.length, '系列里的选题或模板已停用，请检查选题库');
    const used = new Set((await q(db, 'SELECT draft_json FROM psychology_studio_versions WHERE series_id=?', series.id).all()).results.map(row => signature(JSON.parse(row.draft_json))));
    const hist = await kit.history(db, user.id);
    const last = new Map(topics.map(t => [t.id, hist.find(h => h.topic_id === t.id && h.platform === 'tiktok')?.n || 0]));
    const made = [];
    let problem = '';
    // Rotate through topics. Each version number gives a new mix of opening, cards and cut order; repeats are skipped.
    for (let step = 0; made.length < count && step < count * 4 + topics.length * 60; step += 1) {
      const topic = topics[step % topics.length];
      const n = last.get(topic.id);
      const [draft] = kit.compose(bank, [topic], full, [{ topic_id: topic.id, platform: 'tiktok', n }], sites);
      last.set(topic.id, n + 1);
      const mark = signature(draft);
      if (used.has(mark)) continue;
      used.add(mark);
      const issue = variantProblem(draft, kit.compile(draft).sb);
      if (issue) { problem = `「${topic.title}」${issue}`; continue; }
      made.push(draft);
    }
    if (!made.length) return { created: 0, note: problem || '这组选题的组合已用完，请给系列补充选题或卡片' };
    const stamp = Date.now();
    await db.batch([
      ...kit.planStatements(db, user.id, made, stamp),
      ...made.map(v => q(db, 'UPDATE psychology_studio_versions SET series_id=?,is_sample=? WHERE id=?', series.id, sample ? 1 : 0, v.id)),
    ]);
    for (const v of made) {
      const row = await q(db, 'SELECT * FROM psychology_studio_versions WHERE id=?', v.id).first();
      await kit.renderVersion(env, user, row, sample ? series.import_source + '-sample' : series.import_source);
    }
    return { created: made.length, note: problem ? `已跳过不合格版本：${problem}` : '' };
  }

  const stockOf = (db, series) => q(db, `SELECT
      (SELECT COUNT(*) FROM psychology_video_hits h JOIN psychology_video_hit_versions v ON v.source_id=h.id
        WHERE h.import_source=?1 AND h.archived_at=0 AND v.enabled=1 AND v.cleaned_at=0 AND v.publish_item_id='' AND v.publish_state<>'published' AND v.published_at=0) ready,
      (SELECT COUNT(*) FROM psychology_studio_renders WHERE import_source=?1 AND status IN ('queued','running')) rendering,
      (SELECT COUNT(*) FROM psychology_studio_renders WHERE import_source=?1 AND status='failed' AND updated_at>?2) failed`,
    series.import_source, Date.now() - 24 * HOUR).first();

  // Only posts older than 72 hours are compared, so new uploads do not drag a series down.
  const resultsOf = (db, series) => q(db, `SELECT COUNT(*) published, SUM(f.published_at<=?2 AND f.views IS NOT NULL) mature,
      AVG(CASE WHEN f.published_at<=?2 THEN f.views END) avg_views, MAX(f.views) best_views,
      AVG(CASE WHEN f.published_at<=?2 AND f.retention3>0 THEN f.retention3 END) retention3, AVG(CASE WHEN f.published_at<=?2 AND f.completion>0 THEN f.completion END) completion
    FROM psychology_publish_items i JOIN ops_task_facts f ON f.id=i.id JOIN psychology_video_hits h ON h.id=substr(i.source_id,1,instr(i.source_id,':')-1)
    WHERE h.import_source=?1 AND f.published_at>0`, series.import_source, Date.now() - MATURE).first();

  async function view(db, series, formatRender) {
    const [stock, results, samples] = await Promise.all([
      stockOf(db, series), resultsOf(db, series),
      q(db, `SELECT v.draft_json,r.* FROM psychology_studio_versions v JOIN psychology_studio_renders r ON r.id=v.render_id
        WHERE v.series_id=? AND v.is_sample=1 AND v.deleted_at=0 ORDER BY v.created_at DESC,v.id LIMIT ?`, series.id, SAMPLES).all(),
    ]);
    return { id: series.id, name: series.name, status: series.status, importSource: series.import_source, note: series.last_note, createdAt: series.created_at,
      ...JSON.parse(series.config_json), ready: stock.ready, rendering: stock.rendering, failed: stock.failed,
      results: { published: results.published, mature: results.mature || 0, avgViews: results.avg_views, bestViews: results.best_views, retention3: results.retention3, completion: results.completion },
      samples: samples.results.map(r => ({ hook: JSON.parse(r.draft_json).hookEn, ...formatRender(r) })) };
  }

  async function handle(request, env, user, sub, formatRender) {
    const db = env.DB;
    if (request.method === 'GET' && sub === '/series') {
      const rows = await q(db, 'SELECT * FROM psychology_studio_series WHERE owner_id=? ORDER BY updated_at DESC LIMIT 50', user.id).all();
      return json({ series: await Promise.all(rows.results.map(row => view(db, row, formatRender))) });
    }
    if (request.method !== 'POST') return null;
    const body = await readJson(request);
    if (sub === '/series') {
      const config = parseConfig(body), name = clean(body.name, 60);
      check(name, '请填写系列名称');
      const template = (await kit.loadBank(db, user.id)).templates.find(t => t.id === config.templateId && t.enabled);
      check(template && short.includes(template.layout), '短视频系列请选择竖版短模板（V01、V02、V03、V05）');
      const id = 'ser-' + crypto.randomUUID(), stamp = Date.now();
      const row = { id, owner_id: user.id, name, import_source: 'series-' + id.slice(4, 12), config_json: JSON.stringify(config) };
      await q(db, 'INSERT INTO psychology_studio_series(id,owner_id,name,import_source,config_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', id, user.id, name, row.import_source, row.config_json, stamp, stamp).run();
      try {
        const result = await make(env, user, row, SAMPLES, true);
        check(result.created, result.note);
        return json({ id, ...result }, 201);
      } catch (error) {
        await q(db, "DELETE FROM psychology_studio_series WHERE id=? AND NOT EXISTS(SELECT 1 FROM psychology_studio_versions WHERE series_id=?)", id, id).run();
        throw error;
      }
    }
    const match = sub.match(/^\/series\/(ser-[a-f0-9-]{36})\/(approve|resample|pause|resume|stock)$/);
    check(match, '请求无效', 404);
    const series = await q(db, 'SELECT * FROM psychology_studio_series WHERE id=? AND owner_id=?', match[1], user.id).first();
    check(series, '系列不存在', 404);
    const stamp = Date.now(), action = match[2];
    if (action === 'resample') {
      check(series.status === 'sampling', '系列已通过审核，不能再换样片', 409);
      await q(db, 'UPDATE psychology_studio_versions SET deleted_at=? WHERE series_id=? AND is_sample=1', stamp, series.id).run();
      return json(await make(env, user, series, SAMPLES, true), 201);
    }
    if (action === 'approve') {
      check(series.status === 'sampling', '系列已通过审核', 409);
      const state = await q(db, `SELECT COUNT(*) total,SUM(r.status='done' AND r.video_source_id<>'') done FROM psychology_studio_versions v JOIN psychology_studio_renders r ON r.id=v.render_id
        WHERE v.series_id=? AND v.is_sample=1 AND v.deleted_at=0`, series.id).first();
      check(state.total && state.done === state.total, '请等全部样片出完并看过后再通过', 409);
      // Approved samples join the stock. Rejected ones stay disabled under the sample source.
      const sources = `SELECT r.video_source_id FROM psychology_studio_versions v JOIN psychology_studio_renders r ON r.id=v.render_id WHERE v.series_id=? AND v.is_sample=1 AND v.deleted_at=0`;
      await db.batch([
        q(db, `UPDATE psychology_video_hit_versions SET enabled=1,updated_at=? WHERE source_id IN (${sources})`, stamp, series.id),
        q(db, `UPDATE psychology_video_hits SET import_source=?,updated_at=? WHERE id IN (${sources})`, series.import_source, stamp, series.id),
        q(db, "UPDATE psychology_studio_series SET status='running',approved_at=?,last_note='',updated_at=? WHERE id=? AND status='sampling'", stamp, stamp, series.id),
      ]);
      return json({ ok: true });
    }
    if (action === 'stock') {
      const config = parseConfig({ ...JSON.parse(series.config_json), stock: body.stock });
      await q(db, 'UPDATE psychology_studio_series SET config_json=?,updated_at=? WHERE id=?', JSON.stringify(config), stamp, series.id).run();
      return json({ ok: true });
    }
    check(series.status !== 'sampling', '样片还没有通过审核', 409);
    await q(db, 'UPDATE psychology_studio_series SET status=?,last_note=?,updated_at=? WHERE id=?', action === 'pause' ? 'paused' : 'running', '', stamp, series.id).run();
    return json({ ok: true });
  }

  /** Cron: refill running series. A broken renderer or template pauses the series instead of queueing endlessly. */
  async function tick(env) {
    const db = env.DB;
    const rows = await q(db, `SELECT s.*,u.username FROM psychology_studio_series s JOIN factory_users u ON u.id=s.owner_id
      WHERE s.status='running' AND u.active=1 AND u.role='admin' ORDER BY s.updated_at LIMIT 5`).all();
    for (const series of rows.results) {
      let status = 'running', note = '';
      try {
        const stock = await stockOf(db, series);
        const need = JSON.parse(series.config_json).stock - stock.ready - stock.rendering;
        if (stock.failed >= 3) { status = 'paused'; note = '24 小时内出片失败 3 次，已自动暂停，请检查渲染队列'; }
        else if (need > 0) {
          const result = await make(env, { id: series.owner_id, username: series.username }, series, Math.min(PER_TICK, need), false);
          note = result.created ? result.note : result.note;
          if (!result.created) status = 'paused';
        }
      } catch (error) {
        note = error.statusCode ? error.message : '本次补货失败，稍后自动重试';
      }
      await q(db, "UPDATE psychology_studio_series SET status=?,last_note=?,updated_at=? WHERE id=? AND status='running'", status, note, Date.now(), series.id).run();
    }
  }
  return { handle, tick };
}
