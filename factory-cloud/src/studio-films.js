// The film records: every ordered film with the steps behind it, from the new text to the finished video.
import { guard } from './psychology-video-hits.js';
import { json } from './http.js';
import { MEDIA_READ, check, line, q, startRenders } from './studio-library.js';
import { coverUrl, hasCover } from './studio-covers.js';
import { orderRemix } from './studio-remix.js';

const SIZE = 20;
const STATES = { busy: "('waiting','writing','queued','running')", done: "('done')", failed: "('failed','cancelled')" };

/** One row per film. An order that has no film yet is one row for all its ratios: first as a remix, then as a storyboard. */
const RECORDS = `
  SELECT 'film' kind,r.id,r.script_id,r.template_id template,json_array(r.ratio) ratios,r.status,r.percent,r.message,r.error,r.title,r.updated_at,r.created_at queued_at,
    COALESCE(x.created_at,b.created_at,r.created_at) at,b.id task,x.id remix,r.video_asset_id,r.video_source_id,r.import_source,r.job_id,r.duration_sec,r.spec_json,'{}' sound_json
  FROM psychology_studio_renders r LEFT JOIN psychology_studio_board_tasks b ON b.id=r.task_id LEFT JOIN psychology_studio_remixes x ON x.id=b.remix_id WHERE r.owner_id=?1 AND r.removed_at<=0 AND r.script_id<>''
  UNION ALL
  SELECT 'board',b.id,b.script_id,b.template,b.ratios_json,b.status,0,b.message,'',s.title,b.updated_at,0,COALESCE(x.created_at,b.created_at),b.id,x.id,'','','','',0,'{}',b.sound_json
  FROM psychology_studio_board_tasks b JOIN psychology_studio_scripts s ON s.id=b.script_id LEFT JOIN psychology_studio_remixes x ON x.id=b.remix_id WHERE b.owner_id=?1 AND b.status<>'done'
  UNION ALL
  SELECT 'remix',x.id,x.script_id,json_extract(x.film_json,'$.template'),json_extract(x.film_json,'$.ratios'),CASE x.status WHEN 'done' THEN 'failed' ELSE x.status END,0,x.message,'',s.title,x.updated_at,0,x.created_at,NULL,x.id,'','','','',0,'{}',x.film_json
  FROM psychology_studio_remixes x JOIN psychology_studio_scripts s ON s.id=x.script_id WHERE x.owner_id=?1 AND x.film_json<>'' AND (x.status<>'done' OR x.message<>'')`;

// Keep the underlying job for its retry chain. A later successful result must remain visible.
const ROWS = `SELECT records.* FROM (${RECORDS}) records
  WHERE records.status NOT IN ${STATES.failed} OR NOT EXISTS (
    SELECT 1 FROM studio_removed_failures d WHERE d.owner_id=?1 AND d.record_id=records.id
  )`;

export async function dismissFailure(db, owner, id) {
  const result = await q(db, `INSERT INTO studio_removed_failures(owner_id,record_id,removed_at)
    SELECT ?1,id,?3 FROM (${RECORDS}) WHERE id=?2 AND status IN ${STATES.failed}
    ON CONFLICT(owner_id,record_id) DO UPDATE SET removed_at=excluded.removed_at
    RETURNING record_id`, owner, id, Date.now()).first();
  check(result, '只能删除自己的失败或已取消记录，请刷新后重试', 409);
  return json({ok:true});
}

/** A step with its times. `to` is 0 while it goes on. */
const step = (name, from, to, by = '') => ({ name, from, to, by });

/** Waiting for a writer, then writing. */
function writing(name, task) {
  const closed = ['done', 'failed'].includes(task.status), end = closed ? task.updated_at : 0;
  if (!task.claimed_at) return [step(`等 AI ${name}`, task.created_at, end)];
  return [step(`等 AI ${name}`, task.created_at, task.claimed_at), step(name, task.claimed_at, end, task.writer)];
}

function format(row, { tasks, remixes, jobs, scripts, newer }, formatRender) {
  const task = tasks.get(row.task), remix = remixes.get(row.remix), job = jobs.get(row.job_id), script = scripts.get(row.script_id), film = row.kind === 'film';
  const over = ['done', 'failed', 'cancelled'].includes(row.status), spec = JSON.parse(row.spec_json), sound = JSON.parse(row.sound_json);
  const audio = spec.audio || (film && job?.mode ? { mode: job.mode, voice: job.voice } : { mode: row.kind === 'remix' || sound.audio === 'tts' ? 'tts' : script?.audio_mode || '', voice: sound.voice || script?.voice || '' });
  const steps = [...(remix ? writing('写新文案', remix) : []), ...(task ? writing('写画面', task) : [])];
  if (film) {
    const started = job?.claimed_at || 0;
    if (started) steps.push(step('排队', row.queued_at, started), step('出片', started, over ? row.updated_at : 0));
    else steps.push(step(over ? '出片' : '排队', row.queued_at, over ? row.updated_at : 0));
  }
  const failed = ['failed', 'cancelled'].includes(row.status), retried = failed && newer(row);
  const { previewUrl = '', publishLinks = null } = film ? formatRender({ ...row, ratio: JSON.parse(row.ratios)[0], status: row.status }) : {};
  return {
    comparisonUrl: row.comparison==='ready' && row.comparison_source===script?.media ? '/api/psychology-studio/library/comparisons/'+row.id : '',
    comparisonPending: row.status==='done' && !row.removed_at && script?.media_type?.startsWith('video/') && !row.comparison || (row.comparison==='working' && (row.tries<3 || Date.now()-row.comparison_updated<1800000)),
    removing: row.removed_at === -1, review: row.review, publication: row.publication, id: row.id, kind: row.kind, scriptId: row.script_id, scriptDeleted: !script || script.deleted_at > 0, title: row.title, template: row.template, ratios: JSON.parse(row.ratios), audio: { mode: audio.mode, voice: audio.mode === 'tts' ? audio.voice || '' : '' },
    status: row.status, percent: row.percent, message: row.message, error: row.error, seconds: row.duration_sec, createdAt: row.at, endedAt: over ? row.updated_at : 0, steps, previewUrl, publishLinks, sourceUrl: script?.media ? MEDIA_READ + script.media : '', sourceCover: coverUrl(script?.media, script?.cover), sourceLink: script?.source_link || '', coverUrl: coverUrl(row.video_asset_id, row.cover),
    retried, canRetry: failed && !retried && Boolean(script) && !script.deleted_at && !(row.kind === 'remix' && remix?.status === 'done'),
  };
}

const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
async function some(db, sql, ids) {
  const list = [...new Set(ids.filter(Boolean))];
  return list.length ? (await q(db, sql.replace('??', list.map(() => '?').join(',')), ...list).all()).results : [];
}

/** What the rows need from other tables. */
async function around(db, rows) {
  const ids = rows.map((row) => row.script_id);
  const [tasks, remixes, jobs, scripts, films, boards] = await Promise.all([
    some(db, 'SELECT id,status,writer,claimed_at,created_at,updated_at FROM psychology_studio_board_tasks WHERE id IN (??)', rows.map((row) => row.task)),
    some(db, 'SELECT id,status,writer,claimed_at,created_at,updated_at FROM psychology_studio_remixes WHERE id IN (??)', rows.map((row) => row.remix)),
    some(db, "SELECT id,claimed_at,json_extract(payload_json,'$.spec.script.audio.mode') mode,json_extract(payload_json,'$.spec.script.audio.voice') voice FROM factory_jobs WHERE id IN (??)", rows.map((row) => row.job_id)),
    some(db, `SELECT s.id,s.audio_mode,s.voice,s.deleted_at,COALESCE(m.id,o.id) media,COALESCE(m.content_type,o.content_type) media_type,${hasCover('COALESCE(m.id,o.id)')} cover,COALESCE(NULLIF(s.source_url,''),f.source_url,'') source_link FROM psychology_studio_scripts s LEFT JOIN psychology_studio_scripts f ON f.id=s.remix_of LEFT JOIN psychology_studio_media m ON m.id=s.media_id LEFT JOIN psychology_studio_media o ON o.id=f.media_id WHERE s.id IN (??)`, ids),
    some(db, 'SELECT id,script_id,template_id template,ratio,created_at FROM psychology_studio_renders WHERE script_id IN (??)', ids),
    some(db, 'SELECT id,script_id,template,ratios_json,created_at FROM psychology_studio_board_tasks WHERE script_id IN (??)', ids),
  ]);
  const later = [...films.map((film) => ({ ...film, ratios: [film.ratio] })), ...boards.map((board) => ({ ...board, ratios: JSON.parse(board.ratios_json) }))];
  /** Was the same film ordered again after this one ended? */
  const newer = (row) => later.some((other) => other.id !== row.id && other.script_id === row.script_id && other.template === row.template && other.created_at >= row.updated_at && other.ratios.some((ratio) => JSON.parse(row.ratios).includes(ratio)));
  return { tasks: byId(tasks), remixes: byId(remixes), jobs: byId(jobs), scripts: byId(scripts), newer };
}

export async function listFilms(db, owner, params, formatRender) {
  const state = line(params.get('state'), 10), page = Math.max(1, Math.round(Number(params.get('page')) || 1));
  const review = ['pending', 'approved'].includes(state);
  check(!state || review || Object.hasOwn(STATES, state), '未知出片状态');
  const where = review ? "WHERE x.status='done' AND r.review=?4" : state ? `WHERE x.status IN ${STATES[state]}` : '';
  const more = review ? [state] : [];
  const [{ results: rows }, counts, reviews] = await Promise.all([
    db.prepare(`SELECT x.*,r.review,r.removed_at,c.state comparison,c.source comparison_source,c.tries,c.updated comparison_updated,${hasCover('x.video_asset_id')} cover,
      (SELECT f.state FROM ops_task_facts f WHERE r.video_source_id<>'' AND f.source=r.video_source_id||':v1' AND f.state<>'stopped'
       ORDER BY (f.state='published') DESC, max(f.published_at,f.schedule_at) DESC LIMIT 1) publication
      FROM (${ROWS}) x LEFT JOIN psychology_studio_renders r ON x.kind='film' AND r.id=x.id AND r.owner_id=?1
      LEFT JOIN studio_comparisons c ON c.id=r.id AND c.asset=r.video_asset_id
      ${where} ORDER BY x.at DESC,x.id LIMIT ?2 OFFSET ?3`).bind(owner, SIZE, (page - 1) * SIZE, ...more).all(),
    db.prepare(`SELECT COUNT(*) total,${Object.entries(STATES).map(([name, list]) => `COALESCE(SUM(status IN ${list}),0) ${name}`).join(',')} FROM (${ROWS})`).bind(owner).first(),
    q(db, `SELECT COUNT(*) FILTER(WHERE review='pending') pending, COUNT(*) FILTER(WHERE review='approved') approved FROM psychology_studio_renders
      WHERE owner_id=? AND removed_at<=0 AND script_id<>'' AND status='done'`, owner).first(),
  ]);
  const context = await around(db, rows);
  return { page, pageSize: SIZE, total: review ? reviews[state] : state ? counts[state] : counts.total, counts, reviews, films: rows.map((row) => format(row, context, formatRender)) };
}

/** Orders a failed film again, exactly as it was ordered. */
export async function retryFilm(env, user, id) {
  const db = env.DB, row = await db.prepare(`SELECT * FROM (${ROWS}) WHERE id=?2`).bind(user.id, id).first();
  check(row, '出片记录不存在', 404);
  const film = format(row, await around(db, [row]), () => ({}));
  check(film.canRetry, film.retried ? '这条已经重新提交过了' : film.scriptDeleted ? '文案已删除，不能重试' : '这条不能重试', 409);
  if (row.kind === 'remix') return orderRemix(db, user.id, await q(db, 'SELECT * FROM psychology_studio_remixes WHERE id=?', id).first());
  const script = await q(db, 'SELECT audio_mode FROM psychology_studio_scripts WHERE id=?', row.script_id).first(), { mode, voice } = film.audio;
  check(mode !== 'original' || script.audio_mode === 'original', '这条文案已改成 AI 配音，不能再用原音频重试，请在“视频文案”里重新出片', 409);
  const task = row.task && await q(db, 'SELECT look,account_id,cast_json FROM psychology_studio_board_tasks WHERE id=?', row.task).first(), look = JSON.parse(row.spec_json).look || task?.look || '';
  return startRenders(env, user, { boards: 'wait', items: [{ scriptId: row.script_id, template: row.template, ratios: film.ratios, ...(look ? { look } : {}), ...(task?.account_id ? { account: task.account_id, cast: task.cast_json ? JSON.parse(task.cast_json) : null } : {}), ...(mode === 'tts' ? { audio: 'tts', ...(voice ? { voice } : {}) } : {}) }] });
}

// Reserve the video before deleting storage. An interrupted deletion can be retried.
export async function removeFilm(env, owner, id) {
  const db = env.DB, now = Date.now();
  const row = await q(db, `SELECT r.video_asset_id asset,r.video_source_id source,r.removed_at,v.r2_key,v.digest
    FROM psychology_studio_renders r JOIN psychology_video_hit_videos v ON v.id=r.video_asset_id AND v.owner_id=r.owner_id
    WHERE r.id=? AND r.owner_id=? AND r.status='done' AND r.script_id<>''`, id,owner).first();
  check(row, '没有可删除的成片',404);
  if (row.removed_at>0) return json({ok:true});
  const {asset,source,r2_key:key} = row;
  check(key === `psychology-video-hit-videos/${owner}/${asset}/${row.digest}` && source === 'vh-'+asset.replaceAll('-',''), '成片来源不匹配',409);
  if (!row.removed_at) {
    try {
      await db.batch([
        q(db,`UPDATE psychology_studio_renders SET removed_at=-1
          WHERE id=?1 AND owner_id=?2 AND removed_at=0 AND status='done' AND video_asset_id=?3
          AND NOT EXISTS(SELECT 1 FROM psychology_studio_renders WHERE id<>?1 AND video_asset_id=?3 AND removed_at=0)
          AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_versions WHERE video_asset_id=?3 AND (source_id<>?4 OR version<>1) AND cleaned_at=0)
          AND NOT EXISTS(SELECT 1 FROM yt_uploads WHERE asset=?3 AND state IN ('queued','sending'))
          AND NOT EXISTS(SELECT 1 FROM ig_reels WHERE asset=?3 AND state IN ('queued','sending','processing','ready','publishing'))
          AND NOT EXISTS(SELECT 1 FROM psychology_publish_items WHERE source_id=?4||':v1' AND deleted_at=0 AND (execution_status NOT IN ('done','failed','cancelled') OR schedule_at>?5))
          AND NOT EXISTS(SELECT 1 FROM psychology_video_hit_job_assets h JOIN factory_jobs j ON j.id=h.job_id WHERE h.asset_id=?3 AND j.status IN ('queued','running'))`,
          id,owner,asset,source,Math.floor(now/1000)),guard(db),
        q(db,"UPDATE psychology_video_hit_videos SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1 WHERE id=? AND owner_id=? AND r2_key=?",asset,owner,key),guard(db),
        q(db,"UPDATE psychology_video_assets SET cleanup_state='deleting',cleanup_generation=cleanup_generation+1 WHERE id=? AND r2_key=?",asset,key),guard(db),
        q(db,"UPDATE psychology_video_hit_versions SET enabled=0,cleaned_at=? WHERE source_id=? AND video_asset_id=?",now,source,asset),
        q(db,"UPDATE psychology_video_hits SET archived_at=? WHERE id=? AND owner_id=?",now,source,owner)
      ]);
    } catch (error) {
      if (/CHECK constraint/i.test(error.message)) check(false,'成片仍被使用或正在发布，暂时无法删除',409);
      throw error;
    }
  }
  const pair=await q(db,'SELECT lease FROM studio_comparisons WHERE id=?',id).first();
  try { await env.ARCHIVE.delete([key,'studio-covers/'+asset+'.jpg',...(pair?['studio-comparisons/'+pair.lease+'.mp4']:[])]); }
  catch { check(false,'文件暂时未能删除，请重试',503); }
  await db.batch([
    q(db,"UPDATE psychology_video_hit_videos SET cleanup_state='deleted',cleaned_at=? WHERE id=? AND owner_id=?",now,asset,owner),
    q(db,"UPDATE psychology_video_assets SET cleanup_state='deleted',cleaned_at=? WHERE id=? AND r2_key=?",now,asset,key),
    q(db,'DELETE FROM studio_comparisons WHERE id=?',id),
    q(db,'DELETE FROM psychology_studio_covers WHERE id=?',asset),
    q(db,'UPDATE psychology_studio_renders SET removed_at=? WHERE id=? AND owner_id=? AND removed_at=-1',now,id,owner)
  ]);
  return json({ok:true});
}

/** Routes below /films. Returns null for other paths. */
export async function studioFilms(env, user, method, sub, params, formatRender, status) {
  if (sub === '/films' && method === 'GET') {
    const [list, more] = await Promise.all([listFilms(env.DB, user.id, params, formatRender), status()]);
    return json({ ...list, ...more });
  }
  const dismiss = method === 'POST' && sub.match(/^\/films\/([a-zA-Z0-9_-]{1,80})\/dismiss$/);
  if (dismiss) return dismissFailure(env.DB,user.id,dismiss[1]);
  const remove = method === 'POST' && sub.match(/^\/films\/([a-zA-Z0-9_-]{1,80})\/remove$/);
  if (remove) return removeFilm(env,user.id,remove[1]);
  const one = method === 'POST' && sub.match(/^\/films\/((?:psf|bt|rx)-[0-9a-f-]{36})\/retry$/);
  return one ? retryFilm(env, user, one[1]) : null;
}
