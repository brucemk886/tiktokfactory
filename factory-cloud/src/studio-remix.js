// Remixes: new copy written from a text in the library. The factory writes nothing itself and does not care who does: a
// request waits until any AI (Claude, GPT, Gemini, …) claims it through the API and hands in the texts.
import { json } from './http.js';
import { REMIX_DEPTHS, remixProblem, remixPrompt } from '../../scripts/studio-remix.js';
import { orderVersion, reviewVersion, sizeOf, voiceOf, writingRules } from './studio-channels.js';
import { SCRIPT_START, check, filmOrder, insertScript, line, newId, q, readScript, scriptRow, startRenders } from './studio-library.js';

/** A writer that claimed a request and disappeared loses it after this time. */
const CLAIM_LIFE = 30 * 60 * 1000;
const REMIXES = `SELECT r.*,s.title,s.narration FROM psychology_studio_remixes r JOIN psychology_studio_scripts s ON s.id=r.script_id AND s.deleted_at=0`;

const format = (row) => ({ id: row.id, scriptId: row.script_id, title: row.title, depth: row.depth, count: row.amount, note: row.note, status: row.status,
  writer: row.writer, message: row.message, createdAt: row.created_at, updatedAt: row.updated_at });

/** Statements that store the new texts next to their source. They are spoken by an AI voice: the old soundtrack says something else. */
async function newScripts(db, owner, source, items, amount, task = { style: '' }) {
  const { style } = task, problem = remixProblem(source.narration, items, amount) || (style ? await reviewVersion(db, task, source, items[0]) : ''), stamp = Date.now();
  check(!problem, problem);
  const ids = [], statements = [], { voice, speed } = style ? await voiceOf(db, owner, style) : source;
  for (const item of items) {
    const row = await readScript(db, owner, { title: item.title, narration: item.narration, caption: item.caption, templateHint: source.template_hint, form: source.form, audio: { mode: 'tts', voice, speed } }, SCRIPT_START);
    const id = newId('sc');
    ids.push(id);
    statements.push(insertScript(db, owner, row, { id, stamp, remixOf: source.id, style }));
  }
  return { ids, statements };
}

async function request(db, owner, body) {
  const ids = [...new Set(Array.isArray(body.scriptIds) ? body.scriptIds.map(String) : [])], amount = Number(body.count ?? 1);
  check(ids.length >= 1 && ids.length <= 20, '每次选择 1–20 条文案');
  check(Object.hasOwn(REMIX_DEPTHS, body.depth ?? 'angle'), 'depth 只能是 same、angle 或 topic');
  check(Number.isInteger(amount) && amount >= 1 && amount <= 5, '每条可以写 1–5 条');
  let film = '';
  if (body.film) { // Made as soon as the text is written.
    const { template, ratios, look, sound } = await filmOrder(db, owner, body.film);
    film = JSON.stringify({ template: template.id, ratios, look, ...sound });
  }
  const depth = body.depth ?? 'angle', note = line(body.note, 600), stamp = Date.now(), created = [], skipped = [], statements = [];
  for (const scriptId of ids) {
    const row = await scriptRow(db, scriptId, owner);
    check(row.narration, `《${row.title}》还没有文案`, 409);
    const open = await q(db, "SELECT id FROM psychology_studio_remixes WHERE script_id=? AND style='' AND status IN ('waiting','writing')", scriptId).first();
    if (open && film) { statements.push(q(db, 'UPDATE psychology_studio_remixes SET film_json=?,updated_at=? WHERE id=?', film, stamp, open.id)); created.push(open.id); continue; }
    if (open) { skipped.push(scriptId); continue; }
    const id = newId('rx');
    statements.push(q(db, 'INSERT INTO psychology_studio_remixes(id,owner_id,script_id,depth,amount,note,film_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', id, owner, scriptId, depth, amount, note, film, stamp, stamp));
    created.push(id);
  }
  if (statements.length) await db.batch(statements);
  return json({ ok: true, created, skipped }, created.length ? 201 : 200);
}

/** Asks again for the text and film of a request that failed. */
export const orderRemix = (db, owner, row) => row.style ? orderVersion(db, owner, row) : request(db, owner, { scriptIds: [row.script_id], depth: row.depth, count: row.amount, note: row.note, film: JSON.parse(row.film_json) });

/** Hands out the oldest waiting request, of any owner when `owner` is empty. Returns null when there is none. */
export async function claimRemix(db, owner, writer) {
  const stamp = Date.now(), stale = stamp - CLAIM_LIFE;
  const open = "(status='waiting' OR (status='writing' AND claimed_at<?))";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const row = await q(db, `${REMIXES} WHERE r.id IN (SELECT id FROM psychology_studio_remixes WHERE (?='' OR owner_id=?) AND ${open}) ORDER BY r.created_at,r.id LIMIT 1`, owner, owner, stale).first();
    if (!row) return null;
    const taken = await q(db, `UPDATE psychology_studio_remixes SET status='writing',message='',writer=?,claimed_at=?,updated_at=? WHERE id=? AND ${open}`, writer, stamp, stamp, row.id, stale).run();
    if (!taken.meta.changes) continue;
    const size = row.style ? await sizeOf(db, row, row.narration) : null;
    return { ...format({ ...row, status: 'writing', message: '', writer }), narration: row.narration, prompt: size ? remixPrompt(row, await writingRules(db, row, size.condense), size.aim) : remixPrompt(row), expiresAt: stamp + CLAIM_LIFE };
  }
  return null;
}

export async function finishRemix(env, user, id, body) {
  const db = env.DB, owner = user.id, task = await q(db, 'SELECT * FROM psychology_studio_remixes WHERE id=? AND owner_id=?', id, owner).first(), stamp = Date.now();
  check(task, '二创任务不存在', 404);
  check(['waiting', 'writing'].includes(task.status), '这条二创已经交过了', 409);
  const writer = line(body.writer, 40) || task.writer;
  if (body.error) {
    await q(db, "UPDATE psychology_studio_remixes SET status='failed',message=?,writer=?,updated_at=? WHERE id=?", line(body.error, 200), writer, stamp, id).run();
    return json({ ok: true, scriptIds: [] });
  }
  const { ids, statements } = await newScripts(db, owner, await scriptRow(db, task.script_id, owner), body.items, task.amount, task);
  await db.batch([...statements, q(db, "UPDATE psychology_studio_remixes SET status='done',message='',writer=?,updated_at=? WHERE id=?", writer, stamp, id)]);
  // The order may have come while the text was being written.
  const { film_json: film } = await q(db, 'SELECT film_json FROM psychology_studio_remixes WHERE id=?', id).first();
  if (film) {
    try { await startRenders(env, user, { boards: 'wait', remixId: id, items: ids.map((scriptId) => ({ scriptId, ...JSON.parse(film) })) }); } catch (error) {
      if (!error.statusCode) throw error;
      await q(db, 'UPDATE psychology_studio_remixes SET message=? WHERE id=?', line(`新文案写好了，但没有开始出片：${error.message}`, 200), id).run();
    }
  }
  return json({ ok: true, scriptIds: ids }, 201);
}

/** Routes below /remixes, and /scripts/:id/remix for an AI that brings its texts along. Returns null for other paths. */
export async function studioRemixes(env, user, method, sub, params, body) {
  const db = env.DB, owner = user.id;
  if (sub === '/remixes' && method === 'GET') {
    const status = line(params.get('status'), 12);
    const { results } = await q(db, `${REMIXES} WHERE r.owner_id=? AND (?='' OR r.status=?) ORDER BY r.created_at DESC LIMIT 100`, owner, status, status).all();
    return json({ remixes: results.map(format) });
  }
  if (method !== 'POST') return null;
  if (sub === '/remixes') return request(db, owner, body);
  if (sub === '/remixes/claim') return json({ remix: await claimRemix(db, owner, line(body.writer, 40)) });
  const done = sub.match(/^\/remixes\/(rx-[0-9a-f-]{36})\/finish$/), direct = sub.match(/^\/scripts\/(sc-[0-9a-f-]{36})\/remix$/);
  if (done) return finishRemix(env, user, done[1], body);
  if (!direct) return null;
  const { ids, statements } = await newScripts(db, owner, await scriptRow(db, direct[1], owner), body.items, 10);
  await db.batch(statements);
  return json({ ok: true, scriptIds: ids }, 201);
}
