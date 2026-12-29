// Films whose pictures are drawn for one text. The drawing program on the owner's PC takes them one by one, has the
// signed-in AI design and draw the pictures, looks at the result and hands in the drawing, which queues the film.
import { json, readJson } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { videoHitUser } from './psychology-video-hits.js';
import { finishBoard, takeBoard } from './studio-boards.js';
import { LONGEST } from '../../scripts/studio-style.js';
import { reviewPictures, shownBefore, writeAgain } from './studio-channels.js';
import { check, line, q, scriptRow } from './studio-library.js';
import { claimPreview, finishPreview } from './studio-matrix.js';

const ROUTE = '/api/worker/studio-drawer/', STATUS = 'studio-drawer', DRAWER = '本机 AI';
const ONLINE = 3 * 60 * 1000, REFRESH = 60 * 1000;

/** Whether the PC can draw now, for the pages. */
export async function drawerStatus(db) {
  const saved = await kvGet(db, STATUS, null);
  return { online: Boolean(saved && Date.now() - saved.at < ONLINE), ready: saved?.ready === true, note: saved?.note || '' };
}

async function report(db, ready, note) {
  const saved = await kvGet(db, STATUS, null), next = { ready: ready === true, note: line(note, 160) };
  if (!saved || Date.now() - saved.at > REFRESH || saved.ready !== next.ready || saved.note !== next.note) await kvSet(db, STATUS, { at: Date.now(), ...next });
}

/** Puts back what the PC holds: everything after a restart, or one film that it cannot draw now. */
const putBack = (db, note, id = '') => q(db, "UPDATE psychology_studio_board_tasks SET status='waiting',claimed_at=0,message=?,updated_at=? WHERE status='writing' AND writer=? AND (?='' OR id=?)", note, Date.now(), DRAWER, id, id).run();

async function claim(db, body) {
  if (body.fresh === true) await putBack(db, '');
  await report(db, body.ready, body.note);
  const preview = body.previews === true ? await claimPreview(db) : null; // Takes seconds and no AI, so it goes first.
  if (preview) return json({ work: null, preview });
  const task = body.ready === true ? await takeBoard(db, '', DRAWER, true) : null;
  if (!task) return json({ work: null });
  const script = await scriptRow(db, task.script_id, task.owner_id), sound = JSON.parse(task.sound_json);
  const cast = task.cast_json ? JSON.parse(task.cast_json) : null;
  const original = script.audio_mode === 'original' && sound.audio !== 'tts';
  return json({ work: {
    id: task.id, style: task.template, title: script.title, language: script.language, narration: script.narration,
    audio: original ? { mode: 'original' } : { mode: 'tts', voice: sound.voice || script.voice, speed: script.speed },
    ...(original ? { words: JSON.parse(script.words_json) } : {}),
    cast, before: await shownBefore(db, task.owner_id, task.template, script, cast?.id),
  } });
}

/** The PC reports while it draws, with what it is doing. `ok: false` tells it to stop: the text was removed or the claim is lost. */
async function beat(db, body) {
  const { ready, note } = await drawerStatus(db);
  await report(db, ready, note);
  const kept = await q(db, "UPDATE psychology_studio_board_tasks SET message=?,updated_at=? WHERE id=? AND status='writing' AND writer=?", line(body.message, 200), Date.now(), String(body.id || ''), DRAWER).run();
  return json({ ok: kept.meta.changes > 0 });
}

async function finish(env, body) {
  const db = env.DB, id = String(body.id || ''), task = await q(db, 'SELECT * FROM psychology_studio_board_tasks WHERE id=?', id).first();
  check(task?.status === 'writing' && task.writer === DRAWER, '这条任务已经不归本机画了', 409);
  if (body.later) { await putBack(db, line(body.later, 200), id); return json({ ok: true }); }
  const user = await videoHitUser(db, { id: task.owner_id });
  if (body.seconds !== undefined) { // The recording is too long, so nothing was drawn.
    const seconds = Number(body.seconds);
    check(Number.isFinite(seconds) && seconds > 0, 'seconds 应为秒数');
    if (await writeAgain(db, task, await scriptRow(db, task.script_id, task.owner_id), seconds)) return json({ ok: true, rewrite: true });
    body = { error: `配音 ${Math.round(seconds)} 秒，超过 ${LONGEST / 60} 分钟，自动压缩没有解决。请重新点“多画风出片”，勾选“已经出过的也再出一版”` };
  }
  return finishBoard(env, user, id, { ...body, writer: line(body.writer, 40) || DRAWER }, (script, board) => reviewPictures(db, task.owner_id, task.template, script, board, task.cast_json ? JSON.parse(task.cast_json).id : ''));
}

/** The caller has checked the worker's token. Returns null for other paths. */
export async function handleDrawer(request, env, url) {
  if (request.method !== 'POST' || !url.pathname.startsWith(ROUTE)) return null;
  const body = await readJson(request), action = url.pathname.slice(ROUTE.length);
  check(body && typeof body === 'object', '请提交 JSON 对象');
  if (action === 'claim') return claim(env.DB, body);
  if (action === 'preview') return finishPreview(env.DB, body);
  if (action === 'beat') return beat(env.DB, body);
  return action === 'finish' ? finish(env, body) : null;
}
