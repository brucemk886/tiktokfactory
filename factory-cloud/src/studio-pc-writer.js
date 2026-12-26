// The factory program on the owner's PC takes waiting storyboards and remixes by itself and has them written by the
// AI programs that are signed in there. It uses the same tasks as any other AI, so nobody has to start it.
import { json, readJson } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { videoHitUser } from './psychology-video-hits.js';
import { claimBoard, finishBoard } from './studio-boards.js';
import { claimRemix, finishRemix } from './studio-remix.js';
import { claimProof, finishProof, releaseProof } from './studio-proof.js';
import { check, line, q } from './studio-library.js';

const ROUTE = '/api/worker/studio-writer/', STATUS = 'studio-pc-writers', PC = '本机 AI';
const ONLINE = 3 * 60 * 1000, REFRESH = 60 * 1000;
const TABLES = { board: 'psychology_studio_board_tasks', remix: 'psychology_studio_remixes' };

/** Which AI programs the PC can use now, for the pages. */
export async function pcWriters(db) {
  const saved = await kvGet(db, STATUS, null);
  return { online: Boolean(saved && Date.now() - saved.at < ONLINE), writers: saved?.writers || [] };
}

async function report(db, input) {
  const writers = (Array.isArray(input) ? input : []).slice(0, 6).map((row) => ({ name: line(row?.name, 30), ready: row?.ready === true, note: line(row?.note, 160) }));
  const saved = await kvGet(db, STATUS, null);
  if (!saved || Date.now() - saved.at > REFRESH || JSON.stringify(saved.writers) !== JSON.stringify(writers)) await kvSet(db, STATUS, { at: Date.now(), writers });
  return writers;
}

/** Puts back what the PC holds: everything after a restart, or one task that it cannot write now. */
const putBack = (db, kind, note, id = '') => q(db, `UPDATE ${TABLES[kind]} SET status='waiting',claimed_at=0,message=?,updated_at=? WHERE status='writing' AND writer=? AND (?='' OR id=?)`, note, Date.now(), PC, id, id).run();

async function claim(env, body) {
  const db = env.DB;
  if (body.fresh === true) { for (const kind of Object.keys(TABLES)) await putBack(db, kind, ''); await releaseProof(db); }
  const writers = await report(db, body.writers);
  if (!writers.some((row) => row.ready)) return json({ work: null });
  // A recognised text is proofread before anything is made from it; the others follow when there is time.
  const wanted = await claimProof(env, true);
  if (wanted) return json({ work: wanted });
  for (const [kind, take] of [['board', claimBoard], ['remix', claimRemix]]) {
    const row = await take(db, '', PC);
    if (row) return json({ work: { kind, id: row.id, title: row.title, prompt: row.prompt } });
  }
  return json({ work: await claimProof(env, false) });
}

async function finish(env, body) {
  const db = env.DB, kind = String(body.kind), id = String(body.id || '');
  if (kind === 'proof') {
    if (!body.later) return finishProof(db, id, body);
    await releaseProof(db, id);
    return json({ ok: true });
  }
  check(Object.hasOwn(TABLES, kind), 'kind 只能是 board、remix 或 proof');
  const task = await q(db, `SELECT owner_id,status,writer FROM ${TABLES[kind]} WHERE id=?`, id).first();
  // After a lost claim another AI may be at work on it.
  check(task?.status === 'writing' && task.writer === PC, '这条任务已经不归本机写了', 409);
  if (body.later) { await putBack(db, kind, line(body.later, 200), id); return json({ ok: true }); }
  const user = await videoHitUser(db, { id: task.owner_id });
  return kind === 'board' ? finishBoard(env, user, id, body) : finishRemix(env, user, id, body);
}

/** The caller has checked the worker's token. Returns null for other paths. */
export async function handlePcWriter(request, env, url) {
  if (request.method !== 'POST' || !url.pathname.startsWith(ROUTE)) return null;
  const body = await readJson(request), action = url.pathname.slice(ROUTE.length);
  check(body && typeof body === 'object', '请提交 JSON 对象');
  if (action === 'claim') return claim(env, body);
  return action === 'finish' ? finish(env, body) : null;
}
