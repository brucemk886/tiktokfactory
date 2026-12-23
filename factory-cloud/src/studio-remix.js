// Remixes: new copy written from a text in the library. The factory calls no paid model for this. A request is written by
// the AI that is signed in on the user's PC, or it waits until Claude, GPT or Gemini claims it through the API.
import { json } from './http.js';
import { prepareQueuedJob } from './jobs.js';
import { REMIX_DEPTHS, remixProblem, remixPrompt } from '../../scripts/studio-remix.js';
import { SCRIPT_START, check, insertScript, line, newId, q, readScript, scriptRow } from './studio-library.js';

/** A writer that claimed a request and disappeared loses it after this time. */
const CLAIM_LIFE = 30 * 60 * 1000;
const REMIXES = `SELECT r.*,s.title,s.narration FROM psychology_studio_remixes r JOIN psychology_studio_scripts s ON s.id=r.script_id AND s.deleted_at=0`;

const format = (row) => ({ id: row.id, scriptId: row.script_id, title: row.title, depth: row.depth, count: row.amount, note: row.note, status: row.status,
  runner: row.job_id ? 'pc' : 'api', writer: row.writer, message: row.message, createdAt: row.created_at, updatedAt: row.updated_at });

/** Statements that store the new texts next to their source. They are spoken by an AI voice: the old soundtrack says something else. */
async function newScripts(db, owner, source, items, amount) {
  const problem = remixProblem(source.narration, items, amount), stamp = Date.now();
  check(!problem, problem);
  const ids = [], statements = [];
  for (const item of items) {
    const row = await readScript(db, owner, { title: item.title, narration: item.narration, caption: item.caption, templateHint: source.template_hint, form: source.form, audio: { mode: 'tts', voice: source.voice, speed: source.speed } }, SCRIPT_START);
    const id = newId('sc');
    ids.push(id);
    statements.push(insertScript(db, owner, row, { id, stamp, remixOf: source.id }));
  }
  return { ids, statements };
}

async function request(env, user, body) {
  const db = env.DB, ids = [...new Set(Array.isArray(body.scriptIds) ? body.scriptIds.map(String) : [])], amount = Number(body.count ?? 1), runner = body.runner ?? 'pc';
  check(ids.length >= 1 && ids.length <= 20, '每次选择 1–20 条文案');
  check(Object.hasOwn(REMIX_DEPTHS, body.depth ?? 'angle'), 'depth 只能是 same、angle 或 topic');
  check(Number.isInteger(amount) && amount >= 1 && amount <= 5, '每条可以写 1–5 条');
  check(['pc', 'api'].includes(runner), 'runner 只能是 pc 或 api');
  const depth = body.depth ?? 'angle', note = line(body.note, 600), stamp = Date.now(), created = [], skipped = [], statements = [];
  for (const scriptId of ids) {
    const row = await scriptRow(db, scriptId, user.id);
    check(row.narration, `《${row.title}》还没有文案`, 409);
    if (await q(db, "SELECT id FROM psychology_studio_remixes WHERE script_id=? AND status IN ('waiting','writing')", scriptId).first()) { skipped.push(scriptId); continue; }
    const id = newId('rx');
    let jobId = '';
    if (runner === 'pc') {
      const job = prepareQueuedJob(db, { type: 'psychology-studio-render', title: `二创 · ${row.title.slice(0, 40)}`, createdBy: user.username,
        payload: { renderId: id, spec: { kind: 'remix', source: row.narration, amount, prompt: remixPrompt({ title: row.title, narration: row.narration, depth, amount, note }) } } });
      jobId = job.id;
      statements.push(job.statement);
    }
    statements.push(q(db, 'INSERT INTO psychology_studio_remixes(id,owner_id,script_id,depth,amount,note,job_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', id, user.id, scriptId, depth, amount, note, jobId, stamp, stamp));
    created.push(id);
  }
  if (statements.length) await db.batch(statements);
  return json({ ok: true, created, skipped }, created.length ? 201 : 200);
}

/** Hands the oldest waiting request to one writer. */
async function claim(db, owner, body) {
  const writer = line(body.writer, 40), stamp = Date.now(), stale = stamp - CLAIM_LIFE;
  check(writer, '请填写 writer，例如 claude、gpt、gemini');
  const open = "job_id='' AND (status='waiting' OR (status='writing' AND claimed_at<?))";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const row = await q(db, `${REMIXES} WHERE r.id IN (SELECT id FROM psychology_studio_remixes WHERE owner_id=? AND ${open}) ORDER BY r.created_at,r.id LIMIT 1`, owner, stale).first();
    if (!row) return json({ remix: null });
    const taken = await q(db, `UPDATE psychology_studio_remixes SET status='writing',writer=?,claimed_at=?,updated_at=? WHERE id=? AND ${open}`, writer, stamp, stamp, row.id, stale).run();
    if (taken.meta.changes) return json({ remix: { ...format({ ...row, status: 'writing', writer }), narration: row.narration, prompt: remixPrompt(row), expiresAt: stamp + CLAIM_LIFE } });
  }
  return json({ remix: null });
}

async function finish(db, owner, id, body) {
  const task = await q(db, 'SELECT * FROM psychology_studio_remixes WHERE id=? AND owner_id=?', id, owner).first(), stamp = Date.now();
  check(task, '二创任务不存在', 404);
  check(!task.job_id, '这条由电脑在写，不能从接口提交', 409);
  check(task.status === 'writing' && task.writer === line(body.writer, 40), '请先用同一个 writer 认领这条任务', 409);
  if (body.error) {
    await q(db, "UPDATE psychology_studio_remixes SET status='failed',message=?,updated_at=? WHERE id=?", line(body.error, 200), stamp, id).run();
    return json({ ok: true, scriptIds: [] });
  }
  const { ids, statements } = await newScripts(db, owner, await scriptRow(db, task.script_id, owner), body.items, task.amount);
  await db.batch([...statements, q(db, "UPDATE psychology_studio_remixes SET status='done',message='',updated_at=? WHERE id=?", stamp, id)]);
  return json({ ok: true, scriptIds: ids }, 201);
}

/** Follows the PC's job. `remix` arrives once, with the completed job. */
export async function syncRemix(db, job, remix) {
  const task = await q(db, "SELECT * FROM psychology_studio_remixes WHERE job_id=? AND status IN ('waiting','writing')", job.id).first();
  if (!task) return;
  const stamp = Date.now(), set = (status, message, writer = task.writer) => q(db, 'UPDATE psychology_studio_remixes SET status=?,message=?,writer=?,updated_at=? WHERE id=?', status, line(message, 200), writer, stamp, task.id);
  if (job.status === 'queued') return void await set('waiting', '').run();
  if (job.status === 'running') return void await set('writing', job.message).run();
  if (job.status !== 'done') return void await set('failed', job.error || job.message || '没有写完').run();
  try {
    const { statements } = await newScripts(db, task.owner_id, await scriptRow(db, task.script_id, task.owner_id), remix?.items, task.amount);
    await db.batch([...statements, set('done', '', line(remix.writer, 40))]);
  } catch (error) {
    if (!error.statusCode) throw error;
    await set('failed', error.message).run();
  }
}

/** Routes below /remixes, and /scripts/:id/remix for an AI that brings its texts along. Returns null for other paths. */
export async function studioRemixes(env, user, method, sub, params, body) {
  const db = env.DB;
  if (sub === '/remixes' && method === 'GET') {
    const status = line(params.get('status'), 12);
    const { results } = await q(db, `${REMIXES} WHERE r.owner_id=? AND (?='' OR r.status=?) ORDER BY r.created_at DESC LIMIT 100`, user.id, status, status).all();
    return json({ remixes: results.map(format) });
  }
  if (method !== 'POST') return null;
  if (sub === '/remixes') return request(env, user, body);
  if (sub === '/remixes/claim') return claim(db, user.id, body);
  const done = sub.match(/^\/remixes\/(rx-[0-9a-f-]{36})\/finish$/), direct = sub.match(/^\/scripts\/(sc-[0-9a-f-]{36})\/remix$/);
  if (done) return finish(db, user.id, done[1], body);
  if (!direct) return null;
  const { ids, statements } = await newScripts(db, user.id, await scriptRow(db, direct[1], user.id), body.items, 10);
  await db.batch(statements);
  return json({ ok: true, scriptIds: ids }, 201);
}
