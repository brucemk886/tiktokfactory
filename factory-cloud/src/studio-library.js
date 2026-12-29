// The psychology factory: a library of video templates (studio-engine) and a library of copy.
// One text can be filmed in any template and either ratio, with its original soundtrack or an AI voice.
import { json, mediaCache, readJson } from './http.js';
import { cancelJob, prepareQueuedJob } from './jobs.js';
import { videoHitUser } from './psychology-video-hits.js';
import { KOKORO_VOICES } from '../../scripts/kokoro-voices.js';
import { boardProblem, spokenWords } from '../../scripts/studio-script.js';
import { STUDIO_TEMPLATES } from '../../studio-engine/registry.js';
import { STUDIO_STYLES } from '../../studio-engine/styles/registry.js';
import { filmWaiting, studioBoardTasks, waitForBoard, writeBoard } from './studio-boards.js';
import { openingOf, studioResults } from './studio-results.js';
import { studioRemixes } from './studio-remix.js';
import { pcWriters } from './studio-pc-writer.js';
import { studioFilms } from './studio-films.js';
import { studioMatrix } from './studio-matrix.js';
import { coverUrl, hasCover, readCover } from './studio-covers.js';
import { changeLook, lookSheets, looksOf } from './studio-looks.js';
import { studioChannels } from './studio-channels.js';

export const STUDIO_MEDIA_UPLOAD = '/api/integrations/psychology/studio/media/';
export const MEDIA_READ = '/api/psychology-studio/library/media/';
const WORKER_READ = '/api/worker/studio-media/';
const MEDIA_MAX = 95 * 1024 * 1024;
const MEDIA_TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' };
const LINK_LIFE = 24 * 60 * 60 * 1000;
const RATIOS = { '9:16': { platform: 'tiktok', width: 1080, height: 1920 }, '16:9': { platform: 'youtube_long', width: 1920, height: 1080 } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const VOICES = KOKORO_VOICES.filter((voice) => voice.language.startsWith('en')).map(({ id, name, gender, language }) => ({ id, name, gender, language }));
const PAGE = 30, DAY = 24 * 60 * 60 * 1000;

export function check(ok, message = '参数无效', statusCode = 400) {
  if (!ok) throw Object.assign(new Error(message), { statusCode });
}
export const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
export const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const count = (value) => Math.max(0, Math.round(Number(value) || 0));
export const usable = (template) => Boolean(template?.sample || (template?.telling && template.ready));
export const templateFor = (id) => STUDIO_TEMPLATES.find((item) => item.id === id);
export const styleFor = (id) => STUDIO_STYLES.find((item) => item.id === id);
/** Whatever a film can be made in: a template with ready-made scenes, or a style whose pictures are drawn for each text. */
export const filmable = (id) => templateFor(id) || styleFor(id);
export const newId = (prefix) => `${prefix}-${crypto.randomUUID()}`;

function webUrl(value) {
  const text = String(value || '').trim();
  check(!text || (text.length <= 500 && /^https:\/\/[^\s"'<>]+$/.test(text)), '链接无效');
  return text;
}

function cleanWords(value) {
  check(Array.isArray(value), 'words 应为 [{text,start,end}]');
  check(value.length <= 3000, '单条文案最多 3000 个词');
  let last = 0;
  return value.map((word) => {
    const text = line(word?.text, 60), start = Number(word?.start), end = Number(word?.end);
    check(text && Number.isFinite(start) && Number.isFinite(end) && start >= last - 0.05 && end >= start, 'words 的时间须按顺序，单位为秒');
    last = Math.max(last, start);
    return { text, start: Math.max(0, start), end };
  });
}

/** Spoken length: from the soundtrack when there is one, otherwise at a normal reading speed. */
function seconds(row, words) {
  if (row.audio_mode === 'original' && words.length) return Math.round(words.at(-1).end);
  return Math.round(spokenWords(row.narration).length / (150 / 60) / (row.speed || 1));
}

/** What still has to happen before this text can be filmed at all, or ''. */
function scriptProblem(row, words) {
  if (row.audio_mode === 'original') {
    if (!row.media_id) return '还没有上传原视频或原音频';
    if (!words.length) return row.listen_state === 'running' ? '正在识别原声文案' : row.listen_state || '还没有识别原声';
  } else if (row.language !== 'en') return 'AI 配音目前只支持英文，请改用原声';
  return row.narration ? '' : '还没有文案';
}

/** The hit a text came from, with the numbers of the monitor's latest visit. */
function sourceOf(row) {
  if (!row.find_stats) return null;
  const stats = JSON.parse(row.find_stats), days = Math.max(1, (row.find_checked - stats.publishedAt) / DAY);
  return { videoUrl: row.find_url, accountName: row.find_account, reason: row.find_reason, ...stats, dailyPlays: stats.publishedAt ? Math.round(stats.playCount / days) : null, foundAt: row.find_created, checkedAt: row.find_checked };
}

/** The newest film that waited for its storyboard. */
function boardTaskOf(last) {
  const [status = '', updatedAt = 0, ...message] = last?.split('|') || [];
  return { status, updatedAt: Number(updatedAt), message: message.join('|') };
}

function formatScript(row, boards = [], full = false) {
  const words = JSON.parse(row.words_json);
  return {
    id: row.id, title: row.title, language: row.language, narration: row.narration, caption: row.caption,
    audio: { mode: row.audio_mode, voice: row.voice, speed: row.speed }, form: row.form, status: row.status, revision: row.revision,
    mediaId: row.media_id, mediaUrl: row.media_id ? MEDIA_READ + row.media_id : '', coverUrl: coverUrl(row.media_id, row.cover), hasWords: words.length > 0, listenState: row.listen_state,
    templateHint: templateFor(row.template_hint)?.id || '', sourceUrl: row.source_url, source: sourceOf(row), remixOf: row.remix_of ? { id: row.remix_of, title: row.remix_title } : null,
    remixes: { count: row.remix_count, status: row.remix_last?.split('|')[0] || '', message: row.remix_last?.slice(row.remix_last.indexOf('|') + 1) || '' }, seconds: seconds(row, words), problem: scriptProblem(row, words),
    boardTask: boardTaskOf(row.board_last), proof: { state: row.proof_state, note: row.proof_note },
    boards: boards.map((board) => {
      const data = JSON.parse(board.board_json);
      return { template: board.template, revision: board.revision, shots: data.shots.length, problem: boardProblem(data, row.narration, filmable(board.template)), ...(full ? { board: data } : {}) };
    }),
    ...(full ? { words } : {}), createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

const SCRIPTS = `SELECT s.*,${hasCover('s.media_id')} cover,f.stats_json find_stats,f.video_url find_url,f.account_name find_account,f.reason find_reason,f.created_at find_created,f.updated_at find_checked,
  (SELECT title FROM psychology_studio_scripts o WHERE o.id=s.remix_of) remix_title,
  (SELECT COUNT(*) FROM psychology_studio_scripts n WHERE n.remix_of=s.id AND n.deleted_at=0) remix_count,
  (SELECT status||'|'||message FROM psychology_studio_remixes x WHERE x.script_id=s.id ORDER BY x.created_at DESC LIMIT 1) remix_last,
  (SELECT status||'|'||updated_at||'|'||message FROM psychology_studio_board_tasks b WHERE b.script_id=s.id ORDER BY b.created_at DESC,b.updated_at DESC LIMIT 1) board_last FROM psychology_studio_scripts s
  LEFT JOIN psychology_studio_finds f ON f.owner_id=s.owner_id AND f.external_id=substr(s.source_ref,6)`;

export async function scriptRow(db, id, owner) {
  const row = await q(db, `${SCRIPTS} WHERE s.id=? AND s.owner_id=? AND s.deleted_at=0`, id, owner).first();
  check(row, '文案不存在', 404);
  return row;
}

const byScript = (rows) => rows.reduce((map, row) => map.set(row.script_id, [...(map.get(row.script_id) || []), row]), new Map());

async function boardsOf(db, ids) {
  if (!ids.length) return new Map();
  const { results } = await q(db, `SELECT * FROM psychology_studio_boards WHERE script_id IN (${ids.map(() => '?').join(',')}) ORDER BY updated_at`, ...ids).all();
  return byScript(results);
}

async function ownMedia(db, id, owner) {
  if (!id) return '';
  const row = UUID.test(id) && await q(db, 'SELECT id FROM psychology_studio_media WHERE id=? AND owner_id=?', id, owner).first();
  check(row, '原视频不存在，请先上传');
  return id;
}

/** Applies the editable fields of `body` to a script. Fields that are left out keep their value. */
export async function readScript(db, owner, body, before) {
  const given = (key, fallback) => (body[key] === undefined ? fallback : body[key]);
  const audio = body.audio || {};
  const row = {
    title: line(given('title', before.title), 120),
    language: line(given('language', before.language), 12).toLowerCase() || 'en',
    narration: line(given('narration', before.narration), 12000),
    caption: String(given('caption', before.caption) ?? '').trim().slice(0, 2000),
    audio_mode: audio.mode ?? before.audio_mode,
    voice: audio.voice ?? before.voice,
    speed: Number(audio.speed ?? before.speed),
    media_id: await ownMedia(db, given('mediaId', before.media_id), owner),
    words_json: body.words === undefined ? before.words_json : JSON.stringify(cleanWords(body.words)),
    template_hint: templateFor(given('templateHint', before.template_hint))?.id || '',
    source_url: webUrl(given('sourceUrl', before.source_url)),
    status: given('status', before.status),
    form: given('form', before.form),
  };
  // Another recording: the old word times do not belong to it.
  if (row.media_id !== before.media_id && body.words === undefined) row.words_json = '[]';
  check(['original', 'tts'].includes(row.audio_mode), '配音方式只能是 original 或 tts');
  check(VOICES.some((voice) => voice.id === row.voice), '没有这个配音音色');
  check(row.speed >= 0.7 && row.speed <= 1.4, '语速应在 0.7–1.4 之间');
  check(['draft', 'ready'].includes(row.status), '状态只能是 draft 或 ready');
  check(['short', 'long'].includes(row.form), 'form 只能是 short 或 long');
  if (!row.narration) row.narration = JSON.parse(row.words_json).map((word) => word.text).join(' ');
  if (!row.title) row.title = line(row.narration, 60);
  check(row.title, '请填写标题或文案');
  return row;
}

export const SCRIPT_START = { title: '', language: 'en', narration: '', caption: '', audio_mode: 'tts', voice: 'am_michael', speed: 1, media_id: '', words_json: '[]', template_hint: '', source_url: '', status: 'ready', form: 'short' };
const SCRIPT_COLUMNS = Object.keys(SCRIPT_START);

export function insertScript(db, owner, row, { id, sourceRef = null, remixOf = '', style = '', stamp }) {
  return q(db, `INSERT INTO psychology_studio_scripts(id,owner_id,source_ref,remix_of,style,created_at,updated_at,${SCRIPT_COLUMNS.join(',')}) VALUES(?,?,?,?,?,?,?,${SCRIPT_COLUMNS.map(() => '?').join(',')})`,
    id, owner, sourceRef, remixOf, style, stamp, stamp, ...SCRIPT_COLUMNS.map((key) => row[key]));
}

export function readBoard(template, input) {
  check(usable(template), '这个模板还在制作中，暂时不能写分镜');
  check(input && typeof input === 'object' && Array.isArray(input.shots), '分镜应包含 shots');
  check(input.shots.length >= 1 && input.shots.length <= 120, '分镜应为 1–120 个镜头');
  // The engine script is assembled at render time; only what belongs to the template is stored.
  const { schema, template: _, title, language, audio, look, dress, cast, ...board } = input;
  check(JSON.stringify(board).length <= 200000, '分镜内容过大');
  return board;
}

export const putBoard = (db, scriptId, template, board, stamp) => q(db, `INSERT INTO psychology_studio_boards(script_id,template,board_json,updated_at) VALUES(?,?,?,?)
  ON CONFLICT(script_id,template) DO UPDATE SET board_json=excluded.board_json,revision=revision+1,updated_at=excluded.updated_at`, scriptId, template, JSON.stringify(board), stamp);

// ---- Media ----

async function linkKey(env) {
  const secret = String(env.WORKER_TOKEN || '').trim();
  check(secret, '尚未连接渲染工人', 503);
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** The render process has no login, so a claimed job carries a signed link to its soundtrack. */
export async function prepareFilmPayload(env, ownerId, payload) {
  const id = payload.spec?.mediaId;
  if (!id) return payload;
  const media = await q(env.DB, 'SELECT file_name FROM psychology_studio_media WHERE id=? AND owner_id=?', id, ownerId).first();
  check(media, '原视频已删除，请重新上传', 409);
  const path = `${WORKER_READ}${id}?expires=${Date.now() + LINK_LIFE}`;
  const signature = Buffer.from(await crypto.subtle.sign('HMAC', await linkKey(env), new TextEncoder().encode(path))).toString('hex');
  const base = new URL(env.FACTORY_PUBLIC_BASE_URL || 'https://factory.tiktokaitool.com').origin;
  return { ...payload, spec: { ...payload.spec, mediaUrl: `${base}${path}&sig=${signature}`, mediaName: media.file_name } };
}

export async function sendMedia(request, env, row) {
  const object = row && await env.ARCHIVE.get(row.r2_key, { range: request.headers });
  check(object, '文件不存在', 404);
  const headers = new Headers({ 'Content-Type': row.content_type, ...mediaCache(object), 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' });
  const range = object.range, part = range?.length && range.length < object.size;
  if (part) headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
  headers.set('Content-Length', String(part ? range.length : object.size));
  return new Response(request.method === 'HEAD' ? null : object.body, { status: part ? 206 : 200, headers });
}

export async function serveWorkerMedia(request, env, url) {
  if (!url.pathname.startsWith(WORKER_READ)) return null;
  const id = url.pathname.slice(WORKER_READ.length), expires = Number(url.searchParams.get('expires')), sig = url.searchParams.get('sig') || '';
  const left = expires - Date.now();
  check(request.method === 'GET' && UUID.test(id) && left > 0 && left <= LINK_LIFE && /^[0-9a-f]{64}$/.test(sig)
    && await crypto.subtle.verify('HMAC', await linkKey(env), Buffer.from(sig, 'hex'), new TextEncoder().encode(`${WORKER_READ}${id}?expires=${expires}`)), '无效或过期的素材地址', 401);
  return sendMedia(request, env, await q(env.DB, 'SELECT * FROM psychology_studio_media WHERE id=?', id).first());
}

async function putMedia(request, env, owner, id) {
  check(env.ARCHIVE, '素材存储尚未配置', 503);
  check(UUID.test(id), '上传编号须为小写 UUID');
  let name = '';
  try { name = line(decodeURIComponent(request.headers.get('X-File-Name') || ''), 180); } catch { /* reported below */ }
  const type = MEDIA_TYPES[name.split('.').pop().toLowerCase()], size = Number(request.headers.get('X-File-Size')), digest = request.headers.get('X-Content-SHA256') || '';
  check(type && !/[\\/]/.test(name), '支持 MP4、MOV、WebM、MP3、M4A、WAV');
  check(Number.isSafeInteger(size) && size > 0 && size <= MEDIA_MAX && request.body, '文件须在 95MB 以内', 413);
  check(/^[a-f0-9]{64}$/.test(digest), '请提供小写 SHA256 摘要 X-Content-SHA256');
  const saved = { mediaId: id, fileName: name, url: MEDIA_READ + id };
  const prior = await q(env.DB, 'SELECT * FROM psychology_studio_media WHERE id=?', id).first();
  if (prior) {
    check(prior.owner_id === owner && prior.digest === digest, '该上传编号已用于其他文件', 409);
    return json({ ...saved, duplicate: true });
  }
  const key = `studio-media/${owner}/${id}`;
  // R2 checks the bytes against the digest while they stream through.
  const fixed = typeof FixedLengthStream === 'function' ? new FixedLengthStream(size) : new TransformStream();
  try {
    await Promise.all([env.ARCHIVE.put(key, fixed.readable, { sha256: digest, httpMetadata: { contentType: type } }), request.body.pipeTo(fixed.writable)]);
  } catch (error) {
    check(!/checksum|sha256|length|bytes/i.test(error.message), '文件内容与声明的大小或摘要不符');
    throw error;
  }
  await q(env.DB, 'INSERT INTO psychology_studio_media(id,owner_id,file_name,content_type,size,digest,r2_key,created_at) VALUES(?,?,?,?,?,?,?,?)', id, owner, name, type, size, digest, key, Date.now()).run();
  return json(saved, 201);
}

/** Upload with the project API key instead of a login. */
export async function handleStudioMediaUpload(request, env, url) {
  const user = await (await import('./factory-api.js')).authenticate(request, env.DB);
  check(user.sidebarModules?.includes('psychology-studio'), '密钥所属管理员没有心理学中心权限', 403);
  check(request.method === 'PUT', '请使用 PUT 上传', 405);
  return putMedia(request, env, user.id, url.pathname.slice(STUDIO_MEDIA_UPLOAD.length));
}

// ---- Transcription ----

async function startListening(env, user, row) {
  const db = env.DB;
  check(row.media_id, '请先上传原视频或原音频');
  check(row.listen_state !== 'running', '正在识别，请稍候', 409);
  const job = prepareQueuedJob(db, { type: 'psychology-studio-render', title: `识别原声 · ${row.title.slice(0, 40)}`, payload: { renderId: `listen-${row.id}`, spec: { kind: 'listen', mediaId: row.media_id } }, createdBy: user.username });
  await db.batch([job.statement, q(db, "UPDATE psychology_studio_scripts SET listen_job_id=?,listen_state='running' WHERE id=?", job.id, row.id)]);
}

/** Follows a transcription job. `heard` arrives once, with the completed job. */
export async function syncListening(db, job, heard) {
  if (['queued', 'running'].includes(job.status)) return;
  const row = await q(db, "SELECT * FROM psychology_studio_scripts WHERE listen_job_id=? AND listen_state='running'", job.id).first();
  if (!row) return;
  let words = [], state = line(job.error || job.message, 200) || '识别没有完成';
  if (job.status === 'done') {
    try { words = cleanWords(heard?.words); state = words.length ? '' : '没有听到人声'; } catch (error) { state = error.message; }
  }
  await q(db, "UPDATE psychology_studio_scripts SET listen_state=?,proof_state='',proof_note='',words_json=?,narration=?,language=?,revision=revision+1,updated_at=? WHERE id=?",
    state, words.length ? JSON.stringify(words) : row.words_json, row.narration || line(words.map((word) => word.text).join(' '), 12000),
    words.length && !row.narration ? line(heard.language, 12) || row.language : row.language, Date.now(), row.id).run();
}

// ---- Renders ----

function publishCaption(row) {
  return (row.caption || `${row.title}\n\n#psychology #psychologyfacts #relationships #selfgrowth`).slice(0, 2000);
}

const disabledTemplates = async (db, owner) => new Set((await q(db, 'SELECT template FROM psychology_studio_disabled_templates WHERE owner_id=?', owner).all()).results.map((row) => row.template));

async function setAvailability(db, owner, id, enabled) {
  check(usable(templateFor(id)), '仅已完成的模板可设置可用状态');
  check(typeof enabled === 'boolean', 'enabled 必须是布尔值');
  await q(db, enabled
    ? 'DELETE FROM psychology_studio_disabled_templates WHERE owner_id=? AND template=?'
    : 'INSERT OR IGNORE INTO psychology_studio_disabled_templates(owner_id,template) VALUES(?,?)', owner, id).run();
  return json({ ok: true, enabled });
}

const hiddenTemplates = async (db, owner) => new Set((await q(db, 'SELECT template FROM psychology_studio_hidden_templates WHERE owner_id=?', owner).all()).results.map((row) => row.template));

/** Takes a template off the list, or puts it back. Films already ordered or made are not touched. */
async function hideTemplate(db, owner, id, hidden) {
  check(templateFor(id), '没有这个模板', 404);
  check(typeof hidden === 'boolean', 'hidden 只能是 true 或 false');
  const stamp = Date.now();
  await db.batch(hidden ? [
    q(db, 'INSERT OR IGNORE INTO psychology_studio_hidden_templates(owner_id,template,hidden_at) VALUES(?,?,?)', owner, id, stamp),
    q(db, "UPDATE psychology_studio_board_tasks SET status='failed',message='模板已移除',updated_at=? WHERE owner_id=? AND template=? AND status IN ('waiting','writing')", stamp, owner, id),
  ] : [q(db, 'DELETE FROM psychology_studio_hidden_templates WHERE owner_id=? AND template=?', owner, id)]);
  return json({ ok: true });
}

/** Removes texts and withdraws what still waits for them. Films stay, and so do the numbers of what was published. */
async function removeScripts(db, owner, ids) {
  const stamp = Date.now(), marks = ids.map(() => '?').join(',');
  const { results } = await q(db, `SELECT job_id FROM psychology_studio_renders WHERE owner_id=? AND script_id IN (${marks}) AND status='queued'`, owner, ...ids).all();
  for (const render of results) await cancelJob(db, render.job_id);
  const done = await db.batch([
    q(db, `UPDATE psychology_studio_scripts SET deleted_at=?,revision=revision+1 WHERE owner_id=? AND id IN (${marks}) AND deleted_at=0`, stamp, owner, ...ids),
    q(db, `UPDATE psychology_studio_renders SET status='cancelled',message='文案已删除',updated_at=? WHERE owner_id=? AND script_id IN (${marks}) AND status='queued'`, stamp, owner, ...ids),
    ...['remixes', 'board_tasks'].map((name) => q(db, `UPDATE psychology_studio_${name} SET status='failed',message='文案已删除',updated_at=? WHERE owner_id=? AND script_id IN (${marks}) AND status IN ('waiting','writing')`, stamp, owner, ...ids)),
  ]);
  return done[0].meta.changes;
}

/** Up to 50 ids of a removal. */
function chosenIds(value) {
  const ids = [...new Set(Array.isArray(value) ? value.map(String) : [])];
  check(ids.length >= 1 && ids.length <= 50, '每次选择 1–50 条');
  return ids;
}

/** Removes hits from the monitor, with their texts in the copy library when asked. */
async function removeFinds(db, owner, body) {
  const ids = chosenIds(body.externalIds), marks = ids.map(() => '?').join(',');
  const { results } = await q(db, `SELECT script_id FROM psychology_studio_finds WHERE owner_id=? AND external_id IN (${marks}) AND script_id<>''`, owner, ...ids).all();
  const done = await q(db, `UPDATE psychology_studio_finds SET deleted_at=? WHERE owner_id=? AND external_id IN (${marks}) AND deleted_at=0`, Date.now(), owner, ...ids).run();
  const scripts = body.scripts === true && results.length ? await removeScripts(db, owner, results.map((row) => row.script_id)) : 0;
  return json({ ok: true, removed: done.meta.changes, scripts });
}

/** Chooses the characters of a film: the ones asked for, else those that this template has not shown for the longest time. */
function lookPicker(db, owner, looks) {
  const used = new Map();
  return async (template, asked) => {
    const using = looks(template).filter((look) => look.on);
    if (!using.length) return null;
    const wanted = using.find((look) => look.id === asked); // Characters that were switched off meanwhile give way to the next ones.
    if (wanted) return wanted;
    if (!used.has(template.id)) {
      const { results } = await q(db, "SELECT json_extract(spec_json,'$.look') look,MAX(created_at) at FROM psychology_studio_renders WHERE owner_id=? AND template_id=? AND script_id<>'' GROUP BY look", owner, template.id).all();
      used.set(template.id, new Map(results.map((row) => [row.look, row.at])));
    }
    const last = used.get(template.id), age = (look) => last.get(look.id) || 0;
    const next = using.reduce((best, look) => (age(look) < age(best) ? look : best));
    last.set(next.id, Math.max(Date.now(), ...last.values()) + 1); // The next film of the same order gets other characters.
    return next;
  };
}

/** What a film order says besides its text. `audio: 'tts'` speaks the text anew instead of using its original soundtrack. */
export async function filmOrder(db, owner, item, hidden, disabled) {
  const template = filmable(item?.template), ratios = [...new Set(Array.isArray(item?.ratios) ? item.ratios : [])], audio = String(item?.audio || ''), voice = String(item?.voice || '');
  const look = String(item?.look || '');
  check(usable(template), '这个模板还在制作中，暂时不能出片');
  check(!(hidden || await hiddenTemplates(db, owner)).has(template.id), '这个模板已移除，请先在“视频模板”里恢复', 409);
  check(!(disabled || await disabledTemplates(db, owner)).has(template.id), '模板不可用，请先在视频模板页设为可用', 409);
  check(ratios.length && ratios.every((ratio) => template.ratios.includes(ratio)), '请选择竖版 9:16 或横版 16:9');
  check(!look || [...(template.casts || []), ...(template.parked || [])].some((cast) => cast.id === look), '这个模板没有这套角色');
  check(['', 'tts'].includes(audio), 'audio 只能是 tts，不填则按文案的设置');
  check(!voice || VOICES.some((row) => row.id === voice), '没有这个配音音色');
  return { template, ratios, look, sound: { ...(audio ? { audio } : {}), ...(voice ? { voice } : {}) } };
}
const spokenAs = (row, { audio, voice }) => ({ ...row, ...(audio ? { audio_mode: audio } : {}), ...(voice ? { voice } : {}) });

/** With `boards: 'wait'` a film without a storyboard waits until an AI has written one; otherwise it is refused. An item with
 * `redraw` gets a new storyboard in any case. `account` and `cast` say whom a film is for and with which characters. */
export async function startRenders(env, user, body) {
  const db = env.DB, items = Array.isArray(body.items) ? body.items : [];
  check(items.length >= 1 && items.length <= (body.most || 20), '每次选择 1–20 条文案');
  await videoHitUser(db, user); // Finished videos go into the publishing library.
  const plans = [], waits = [], pickLook = lookPicker(db, user.id, await looksOf(db, user.id)), hidden = await hiddenTemplates(db, user.id);
  // Existing storyboard and remix orders keep their original authorization.
  const disabled = body.taskId || body.remixId ? new Set() : await disabledTemplates(db, user.id);
  for (const item of items) {
    const { template, ratios, look: asked, sound } = await filmOrder(db, user.id, item, hidden, disabled);
    const row = spokenAs(await scriptRow(db, String(item?.scriptId || ''), user.id), sound);
    check(row.status === 'ready', `《${row.title}》还没有审核通过`, 409);
    const words = JSON.parse(row.words_json), problem = scriptProblem(row, words);
    check(!problem, `《${row.title}》${problem}`, 409);
    const board = await q(db, 'SELECT * FROM psychology_studio_boards WHERE script_id=? AND template=?', row.id, template.id).first();
    const data = board && JSON.parse(board.board_json), flaw = boardProblem(data, row.narration, template);
    if ((flaw || item.redraw) && body.boards === 'wait') { waits.push({ scriptId: row.id, template: template.id, ratios, look: asked, sound, account: item.account, cast: item.cast }); continue; }
    check(!flaw, `《${row.title}》${flaw}`, 409);
    for (const ratio of ratios) plans.push({ row, template, ratio, asked, words, data, account: item.account || '', version: `${row.revision}.${board.revision}${sound.audio ? `.${row.voice}` : ''}` });
  }
  const { results: active } = await q(db, "SELECT script_id,template_id,ratio FROM psychology_studio_renders WHERE owner_id=? AND removed_at=0 AND script_id<>'' AND status IN ('queued','running')", user.id).all();
  const busy = new Set(active.map((row) => `${row.script_id} ${row.template_id} ${row.ratio}`));
  const stamp = Date.now(), statements = [], created = [], skipped = [], looks = new Map();
  for (const { row, template, ratio, asked, words, data, account, version } of plans) {
    const slot = `${row.id} ${template.id} ${ratio}`;
    if (busy.has(slot)) { skipped.push({ scriptId: row.id, template: template.id, ratio }); continue; }
    busy.add(slot);
    const order = `${row.id} ${template.id}`; // Both ratios of a text show the same characters.
    if (!looks.has(order)) looks.set(order, await pickLook(template, asked));
    const look = looks.get(order)?.id || '', dress = looks.get(order)?.dress || {};
    const id = newId('psf'), { platform, width, height } = RATIOS[ratio], original = row.audio_mode === 'original';
    const source = `psych-studio-${template.code.toLowerCase()}`;
    const spec = {
      schema: 'studio-film-v1', kind: 'film', renderId: id, version, ratio, template: { id: template.id, name: template.name },
      script: { schema: 'studio-script/1', template: template.id, title: row.title, language: row.language, audio: original ? { mode: 'original' } : { mode: 'tts', voice: row.voice, speed: row.speed }, ...data, ...(look ? { look } : {}), ...(Object.keys(dress).length ? { dress } : {}) },
      ...(original ? { mediaId: row.media_id, words } : {}),
    };
    const job = prepareQueuedJob(db, { type: 'psychology-studio-render', title: `${template.name} · ${row.title.slice(0, 40)} (${ratio})`, payload: { renderId: id, importSource: source, spec }, createdBy: user.username });
    statements.push(job.statement, q(db, `INSERT INTO psychology_studio_renders(id,owner_id,topic_id,template_id,script_id,job_id,platform,ratio,width,height,duration_sec,title,caption,spec_json,task_id,account_id,percent,message,import_source,created_at,updated_at)
      VALUES(?,?,'',?,?,?,?,?,?,?,?,?,?,?,?,?,2,'已排队，等待电脑出片',?,?,?)`,
      id, user.id, template.id, row.id, job.id, platform, ratio, width, height, seconds(row, words), row.title, publishCaption(row), JSON.stringify({ version, opening: openingOf(row.narration), audio: spec.script.audio, ...(look ? { look } : {}) }), body.taskId || '', account, source, stamp, stamp));
    created.push(id);
  }
  if (statements.length) await db.batch(statements);
  const waiting = [];
  for (const wait of waits) waiting.push(await waitForBoard(db, user.id, { ...wait, remixId: body.remixId }));
  return json({ ok: true, created, skipped, waiting }, created.length || waiting.length ? 201 : 200);
}

// ---- Daily finds ----

const STATS = ['playCount', 'likeCount', 'commentCount', 'shareCount', 'durationSec', 'publishedAt'];

async function importFinds(env, user, body) {
  const db = env.DB, items = Array.isArray(body.items) ? body.items : [];
  check(items.length >= 1 && items.length <= 20, '每次写入 1–20 条');
  const results = [];
  for (const item of items) {
    const externalId = String(item?.externalId || '');
    try {
      check(/^[\w-]{1,80}$/.test(externalId), 'externalId 无效');
      const videoUrl = webUrl(item.videoUrl), template = String(item.template || ''), style = item.style || null;
      check(videoUrl, '缺少 videoUrl');
      check(!template || templateFor(template), `没有模板 ${template}`);
      check(!style || (!template && /^[a-z0-9][a-z0-9-]{1,59}$/.test(style.key) && line(style.name, 60)), 'style 需要英文短名 key 和中文名 name，且不能同时填 template');
      const stamp = Date.now(), mediaId = await ownMedia(db, String(item.mediaId || ''), user.id), statements = [];
      const old = await q(db, 'SELECT * FROM psychology_studio_finds WHERE owner_id=? AND external_id=?', user.id, externalId).first();
      const numbers = JSON.stringify(Object.fromEntries(STATS.map((key) => [key, count(item[key])])));
      if (old?.deleted_at) { // Removed by the owner: only the numbers of a kept text go on.
        await q(db, 'UPDATE psychology_studio_finds SET stats_json=?,updated_at=? WHERE owner_id=? AND external_id=?', numbers, stamp, user.id, externalId).run();
        results.push({ externalId, ok: true, created: false, removed: true, scriptId: '' });
        continue;
      }
      const narration = line(item.transcript, 12000), sourceRef = `find:${externalId}`;
      let scriptId = old?.script_id || '';
      if (narration) {
        const known = await q(db, 'SELECT * FROM psychology_studio_scripts WHERE owner_id=? AND source_ref=?', user.id, sourceRef).first();
        const words = item.words === undefined ? undefined : cleanWords(item.words);
        if (!known) {
          scriptId = newId('sc');
          const row = await readScript(db, user.id, { title: line(item.title, 120) || line(narration, 60), language: item.language, narration, mediaId, words, templateHint: template, sourceUrl: videoUrl, audio: { mode: mediaId || line(item.language, 12).toLowerCase() !== 'en' ? 'original' : 'tts' } }, SCRIPT_START);
          statements.push(insertScript(db, user.id, row, { id: scriptId, sourceRef, stamp }));
        } else {
          // Only fill gaps: the text may have been edited or removed since.
          scriptId = known.id;
          if (!known.media_id && mediaId) statements.push(q(db, "UPDATE psychology_studio_scripts SET media_id=?,audio_mode=CASE WHEN revision=1 THEN 'original' ELSE audio_mode END,revision=revision+1 WHERE id=?", mediaId, known.id));
          if (known.words_json === '[]' && words?.length) statements.push(q(db, 'UPDATE psychology_studio_scripts SET words_json=?,revision=revision+1 WHERE id=?', JSON.stringify(words), known.id));
        }
      }
      if (style) statements.push(q(db, 'INSERT INTO psychology_studio_styles(owner_id,style_key,name,reason,created_at) VALUES(?,?,?,?,?) ON CONFLICT(owner_id,style_key) DO UPDATE SET name=excluded.name,reason=excluded.reason', user.id, style.key, line(style.name, 60), line(style.reason, 400), stamp));
      statements.push(q(db, `INSERT INTO psychology_studio_finds(owner_id,external_id,video_url,title,account_name,stats_json,reason,template,style_key,media_id,script_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(owner_id,external_id) DO UPDATE SET video_url=excluded.video_url,title=excluded.title,account_name=excluded.account_name,stats_json=excluded.stats_json,reason=excluded.reason,template=excluded.template,style_key=excluded.style_key,
        media_id=CASE WHEN excluded.media_id<>'' THEN excluded.media_id ELSE media_id END,script_id=excluded.script_id,updated_at=excluded.updated_at`,
        user.id, externalId, videoUrl, line(item.title, 300), line(item.accountName, 120), numbers, line(item.reason, 400), template, style?.key || '', mediaId, scriptId, stamp, stamp));
      await db.batch(statements);
      results.push({ externalId, ok: true, created: !old, scriptId });
    } catch (error) {
      if (!error.statusCode) throw error;
      results.push({ externalId, ok: false, error: error.message });
    }
  }
  return json({ ok: results.every((result) => result.ok), results });
}

const PENDING = "f.style_key IN (SELECT style_key FROM psychology_studio_styles WHERE owner_id=f.owner_id AND decision='pending')";
/** `only` narrows the finds to the ones without a text, or to the examples of styles that wait for a decision. */
const FINDS = { '': `((f.created_at>=? AND f.created_at<?) OR ${PENDING})`, silent: "f.created_at>=? AND f.created_at<? AND f.script_id=''", styles: `f.created_at>=? AND f.created_at<? AND ${PENDING}` };

async function listFinds(db, owner, url) {
  const only = url.searchParams.get('only') || '';
  check(Object.hasOwn(FINDS, only), 'only 只能是 silent 或 styles');
  const from = count(url.searchParams.get('from')), to = count(url.searchParams.get('to')) || 8.64e15;
  const [finds, styles, last] = await Promise.all([
    q(db, `SELECT f.*,${hasCover('f.media_id')} cover,s.status script_status,s.deleted_at script_deleted FROM psychology_studio_finds f LEFT JOIN psychology_studio_scripts s ON s.id=f.script_id
      WHERE f.owner_id=? AND f.deleted_at=0 AND ${FINDS[only]} ORDER BY json_extract(f.stats_json,'$.playCount') DESC LIMIT 300`, owner, from, to).all(),
    q(db, 'SELECT * FROM psychology_studio_styles WHERE owner_id=? ORDER BY created_at DESC LIMIT 200', owner).all(),
    q(db, 'SELECT MAX(updated_at) at FROM psychology_studio_finds WHERE owner_id=?', owner).first(),
  ]);
  return json({
    lastImportAt: last.at || 0,
    waiting: { styles: styles.results.filter((style) => style.decision === 'pending' && !templateFor(style.style_key)).length },
    styles: styles.results.map((style) => ({ key: style.style_key, name: style.name, reason: style.reason, decision: style.decision, decidedAt: style.decided_at, createdAt: style.created_at, ready: usable(templateFor(style.style_key)) })),
    finds: finds.results.map((row) => ({ externalId: row.external_id, videoUrl: row.video_url, title: row.title, accountName: row.account_name, ...JSON.parse(row.stats_json), reason: row.reason,
      template: row.template, style: row.style_key, mediaUrl: row.media_id ? MEDIA_READ + row.media_id : '', coverUrl: coverUrl(row.media_id, row.cover), scriptId: row.script_deleted ? '' : row.script_id, scriptStatus: row.script_deleted ? '' : row.script_status || '', createdAt: row.created_at })),
  });
}

// ---- Browsing the copy library ----

const HIT = (key) => `json_extract(f.stats_json,'$.${key}')`;
const WORDS = "(length(s.narration)-length(replace(s.narration,' ',''))+1)";
/** Same length as `seconds`, for filtering in the database. */
const SPOKEN = `CASE WHEN s.audio_mode='original' AND s.words_json<>'[]' THEN json_extract(s.words_json,'$[#-1].end') ELSE ${WORDS}*0.4/s.speed END`;
const ORIGINS = { hit: 'f.external_id IS NOT NULL', remix: "s.remix_of<>''", own: "f.external_id IS NULL AND s.remix_of=''" };
const LENGTHS = { short: [0, 60], medium: [60, 120], long: [120, 1e9] };
/** Plays per day between the publication and the monitor's latest look; a video younger than a day counts as one day. */
const DAILY = `CASE WHEN ${HIT('publishedAt')}>0 THEN ${HIT('playCount')}/max(1.0,(f.updated_at-${HIT('publishedAt')})/${DAY}.0) END`;
// Cap engagement so a handful of views cannot dominate the daily audience.
const PRIORITY = `coalesce(${DAILY},0) * (1 + min(1.0, (coalesce(${HIT('likeCount')},0) + 3*coalesce(${HIT('commentCount')},0) + 5*coalesce(${HIT('shareCount')},0))*1.0/max(1,${HIT('playCount')})))`;
const SORTS = { priority: `${PRIORITY} DESC`, daily: `${DAILY} DESC`, found: 'f.created_at DESC', plays: `${HIT('playCount')} DESC`, likes: `${HIT('likeCount')} DESC`, comments: `${HIT('commentCount')} DESC`, shares: `${HIT('shareCount')} DESC`, published: `${HIT('publishedAt')} DESC` };
const FILMED = (states) => `EXISTS(SELECT 1 FROM psychology_studio_renders r WHERE r.script_id=s.id AND r.removed_at=0 AND r.status IN (${states}))`;
const WAITS = "EXISTS(SELECT 1 FROM psychology_studio_board_tasks b WHERE b.script_id=s.id AND b.status IN ('waiting','writing'))";
const FILM_STATES = { none: `NOT ${FILMED("'queued','running','done'")} AND NOT ${WAITS}`, busy: `(${FILMED("'queued','running'")} OR ${WAITS})`, done: FILMED("'done'") };

async function listScripts(db, owner, params) {
  const get = (key) => line(params.get(key), 80), where = ['s.owner_id=?', 's.deleted_at=0'], args = [owner];
  const only = (sql, ...values) => { where.push(sql); args.push(...values); };
  const pick = (table, key) => { const value = get(key); check(!value || Object.hasOwn(table, value), `${key} 无效`); return table[value]; };
  if (get('status')) only('s.status=?', get('status'));
  if (get('q')) only("instr(lower(s.title||' '||s.narration||' '||coalesce(f.account_name,'')),?)>0", get('q').toLowerCase());
  if (get('language')) only('s.language=?', get('language'));
  if (get('template')) only('s.template_hint=?', get('template') === 'none' ? '' : get('template'));
  if (get('audio')) only('s.audio_mode=?', get('audio'));
  const origin = pick(ORIGINS, 'origin');
  if (origin) only(origin);
  if (get('remixOf')) only('s.remix_of=?', get('remixOf'));
  if (count(get('plays'))) only(`${HIT('playCount')}>=?`, count(get('plays')));
  if (count(get('days'))) only(`${HIT('publishedAt')}>=?`, Date.now() - count(get('days')) * DAY);
  if (count(get('foundDays'))) only('f.created_at>=?', Date.now() - count(get('foundDays')) * DAY);
  const length = pick(LENGTHS, 'length'), film = pick(FILM_STATES, 'film'), sort = pick(SORTS, 'sort');
  if (get('sort') === 'priority') only("s.status='ready' AND s.narration<>'' AND f.external_id IS NOT NULL");
  if (length) only(`${SPOKEN}>? AND ${SPOKEN}<=?`, ...length);
  if (film) only(film);
  const form = get('form'), matching = [...where], matchingArgs = [...args];
  if (form) only('s.form=?', form);
  const size = Math.min(50, count(get('pageSize')) || PAGE), page = Math.max(1, count(get('page')));
  const joined = 'FROM psychology_studio_scripts s LEFT JOIN psychology_studio_finds f ON f.owner_id=s.owner_id AND f.external_id=substr(s.source_ref,6)';
  const order = `WHERE ${where.join(' AND ')} ORDER BY ${sort ? sort + ',' : ''}s.updated_at DESC,s.id LIMIT ? OFFSET ?`, pageArgs = [...args, size, (page - 1) * size];
  // The boards are read for the same page of rows at the same time: waiting for the rows first costs another trip to the database.
  const [{ results }, boardRows, forms, languages, monitor, styles] = await Promise.all([
    q(db, `${SCRIPTS} ${order}`, ...pageArgs).all(),
    q(db, `SELECT * FROM psychology_studio_boards WHERE script_id IN (SELECT s.id ${joined} ${order}) ORDER BY updated_at`, ...pageArgs).all(),
    q(db, `SELECT s.form,COUNT(*) n ${joined} WHERE ${matching.join(' AND ')} GROUP BY s.form`, ...matchingArgs).all(),
    q(db, 'SELECT DISTINCT language FROM psychology_studio_scripts WHERE owner_id=? AND deleted_at=0 ORDER BY language', owner).all(),
    q(db, "SELECT MAX(updated_at) at,SUM(deleted_at=0 AND script_id='') silent FROM psychology_studio_finds WHERE owner_id=?", owner).first(),
    q(db, "SELECT style_key FROM psychology_studio_styles WHERE owner_id=? AND decision='pending'", owner).all(),
  ]);
  const totals = { short: 0, long: 0, ...Object.fromEntries(forms.results.map((row) => [row.form, row.n])) };
  const boards = byScript(boardRows.results);
  return json({ page, pageSize: size, total: form ? totals[form] || 0 : totals.short + totals.long, totals, languages: languages.results.map((row) => row.language),
    hits: { lastImportAt: monitor.at || 0, silent: monitor.silent || 0, waitingStyles: styles.results.filter((row) => !templateFor(row.style_key)).length }, scripts: results.map((row) => formatScript(row, boards.get(row.id))) });
}

// ---- Routes ----

/** `sub` is the path after /api/psychology-studio/library. The caller has checked the user and the origin. */
export async function studioLibrary(request, env, url, user, sub, formatRender, workerStatus) {
  const db = env.DB, method = request.method, get = method === 'GET' || method === 'HEAD';
  const media = sub.match(/^\/media\/([^/]+)$/);
  if (media && method === 'PUT') return putMedia(request, env, user.id, media[1]);
  if (media && get) return sendMedia(request, env, await q(db, 'SELECT * FROM psychology_studio_media WHERE id=? AND owner_id=?', media[1], user.id).first());

  const comparison = get && sub.match(/^\/comparisons\/([a-zA-Z0-9_-]{1,80})$/);
  if (comparison) return (await import('./studio-comparisons.js')).readComparison(request,env,user,comparison[1]);
  const cover = get && await readCover(request, env, user, sub);
  if (cover) return cover;

  if (get && sub === '/presets') {
    const { results } = await q(db, 'SELECT name,settings FROM psychology_studio_presets WHERE owner_id=? ORDER BY name', user.id).all();
    return json({ presets: results.map(({ name, settings }) => ({ name, settings: JSON.parse(settings) })) });
  }
  if (get && sub === '/templates') {
    const [styles, made, hidden, disabled, looks] = await Promise.all([
      q(db, "SELECT * FROM psychology_studio_styles WHERE owner_id=? AND decision='import' ORDER BY decided_at", user.id).all(),
      q(db, `SELECT template_id,ratio,video_asset_id,${hasCover('video_asset_id')} cover,MAX(updated_at) FROM psychology_studio_renders WHERE owner_id=? AND removed_at=0 AND script_id<>'' AND status='done' GROUP BY template_id,ratio`, user.id).all(),
      hiddenTemplates(db, user.id),
      disabledTemplates(db, user.id),
      looksOf(db, user.id),
    ]);
    return json({
      voices: VOICES, aiConfigured: Boolean(String(env.KIE_API_KEY || '').trim()),
      templates: STUDIO_TEMPLATES.map(({ sample, ...template }) => ({ ...template, parked: undefined, disabled: disabled.has(template.id), ready: Boolean(sample) && !hidden.has(template.id) && !disabled.has(template.id), hidden: hidden.has(template.id),
        casts: looks(template).filter((look) => look.on).map(({ id, name }) => ({ id, name })), looks: looks(template),
        covers: Object.fromEntries(made.results.filter((row) => row.template_id === template.id && row.cover).map((row) => [row.ratio, coverUrl(row.video_asset_id, true)])),
        previews: Object.fromEntries(made.results.filter((row) => row.template_id === template.id).map((row) => [row.ratio, `/api/psychology-video-hits/ready/media/${row.video_asset_id}/file`])) })),
      styles: STUDIO_STYLES.map(({ id, name, form, ready }) => ({ id, name, form, ready })),
      wanted: styles.results.filter((style) => !templateFor(style.style_key)).map((style) => ({ id: style.style_key, name: style.name, reason: style.reason })),
    });
  }
  const sheets = get && sub.match(/^\/templates\/([a-z0-9-]{2,60})\/looks$/);
  if (sheets) return json({ sheets: lookSheets(sheets[1]) });
  if (get && sub === '/scripts') return listScripts(db, user.id, url.searchParams);
  if (get && sub === '/renders') {
    const [{ results }, status, pc] = await Promise.all([q(db, "SELECT * FROM psychology_studio_renders WHERE owner_id=? AND removed_at=0 AND script_id<>'' AND (?='' OR script_id=?) ORDER BY created_at DESC LIMIT 100", user.id, url.searchParams.get('scriptId') || '', url.searchParams.get('scriptId') || '').all(), workerStatus(), pcWriters(db)]);
    return json({ workerStatus: status, pcWriters: pc, renders: results.map((row) => ({ ...formatRender(row), review: row.review, scriptId: row.script_id, fileUrl: row.status === 'done' && row.video_asset_id ? `/api/integrations/psychology/video-hits/videos/${row.video_asset_id}/file` : '' })) });
  }
  if (get && sub === '/films') return studioFilms(env, user, 'GET', sub, url.searchParams, formatRender, async () => { const [status, pc] = await Promise.all([workerStatus(), pcWriters(db)]); return { workerStatus: status, pcWriters: pc }; });
  if (get && sub === '/finds') return listFinds(db, user.id, url);

  if (get && sub === '/results') return studioResults(db, user.id, url.searchParams);

  if (get && sub === '/channels') return studioChannels(env, user, 'GET', sub, url.searchParams);

  if (get && (sub === '/matrix' || sub.startsWith('/matrix/'))) return await studioMatrix(env, user, 'GET', sub, url.searchParams) || check(false, '接口不存在', 404);

  if (get && sub === '/remixes') return studioRemixes(env, user, 'GET', sub, url.searchParams);

  if (get && sub === '/board-tasks') return studioBoardTasks(env, user, 'GET', sub, url.searchParams);

  const one = sub.match(/^\/scripts\/(sc-[0-9a-f-]{36})(?:\/(listen|remove|boards)(?:\/([a-z0-9-]+)(?:\/(generate))?)?)?$/);
  if (get) {
    check(one && !one[2], '接口不存在', 404);
    const row = await scriptRow(db, one[1], user.id);
    return json({ script: formatScript(row, (await boardsOf(db, [row.id])).get(row.id), true) });
  }

  const body = await readJson(request), stamp = Date.now();
  check(body && typeof body === 'object' && !Array.isArray(body), '请提交 JSON 对象');
  if (method === 'POST' && sub === '/presets') {
    const name = line(body.name, 40), config = body.settings;
    check(name && name === body.name, '请输入方案名，最多 40 个字符');
    if (body.remove === true) await q(db, 'DELETE FROM psychology_studio_presets WHERE owner_id=? AND name=?', user.id, name).run();
    else {
      check(config && JSON.stringify(config).length <= 4096 && templateFor(config.template) && Array.isArray(config.ratios)
        && config.ratios.length && config.ratios.every((r) => ['9:16','16:9'].includes(r)) && ['original','tts','remix'].includes(config.sound), '方案设置无效');
      await q(db, 'INSERT OR REPLACE INTO psychology_studio_presets(owner_id,name,settings) VALUES(?,?,?)', user.id, name, JSON.stringify(config)).run();
    }
    return json({ ok: true });
  }
  if (method === 'POST' && sub === '/preflight') {
    check(Array.isArray(body.ids) && body.ids.length <= 50 && body.ids.every((id) => typeof id === 'string' && id.length <= 60));
    const { results } = await q(db, `SELECT DISTINCT s.id,r.template_id template,r.ratio,r.status,
      CASE WHEN s.id=old.id OR lower(trim(s.narration))=lower(trim(old.narration)) THEN 'same'
        WHEN old.remix_of=s.id THEN 'remix' ELSE 'opening' END reason,
      EXISTS(SELECT 1 FROM ops_task_facts f WHERE r.video_source_id<>'' AND f.source=r.video_source_id||':v1' AND f.state='published') published
      FROM psychology_studio_scripts s JOIN psychology_studio_renders r ON r.owner_id=s.owner_id AND r.removed_at=0
      JOIN psychology_studio_scripts old ON old.id=r.script_id AND old.owner_id=s.owner_id
      WHERE s.owner_id=? AND s.id IN (SELECT value FROM json_each(?)) AND r.status IN ('done','queued','running')
      AND (s.id=old.id OR old.remix_of=s.id OR (s.narration<>'' AND lower(trim(s.narration))=lower(trim(old.narration)))
        OR (length(trim(s.narration))>=80 AND lower(substr(trim(s.narration),1,80))=lower(substr(trim(old.narration),1,80))))
      UNION ALL SELECT b.script_id,b.template,j.value,b.status,'same',0
      FROM psychology_studio_board_tasks b,json_each(b.ratios_json) j WHERE b.owner_id=?1 AND b.status IN ('waiting','writing')
        AND b.script_id IN (SELECT value FROM json_each(?2))
      UNION ALL SELECT x.script_id,json_extract(x.film_json,'$.template'),'',x.status,'remix',0
      FROM psychology_studio_remixes x WHERE x.owner_id=?1 AND x.film_json<>'' AND x.status IN ('waiting','writing')
        AND x.script_id IN (SELECT value FROM json_each(?2))`, user.id, JSON.stringify(body.ids)).all();
    return json({ matches: results });
  }
  if (method === 'POST' && sub === '/review') {
    const allowed = ['pending','approved'];
    check(allowed.includes(body.review) && allowed.includes(body.previous) && typeof body.id === 'string');
    const row = await q(db, `UPDATE psychology_studio_renders SET review=? WHERE id=? AND owner_id=? AND removed_at=0 AND status='done'
      AND script_id<>'' AND review=? RETURNING id`, body.review, body.id, user.id, body.previous).first();
    check(row, '记录已变化，请刷新后重试', 409);
    return json({ ok: true });
  }
  const channels = await studioChannels(env, user, method, sub, url.searchParams, body);
  if (channels) return channels;
  const matrix = await studioMatrix(env, user, method, sub, url.searchParams, body);
  if (matrix) return matrix;
  const remixed = await studioRemixes(env, user, method, sub, url.searchParams, body);
  if (remixed) return remixed;
  const boarded = await studioBoardTasks(env, user, method, sub, url.searchParams, body);
  if (boarded) return boarded;
  if (method === 'POST' && sub === '/scripts') {
    const row = await readScript(db, user.id, body, SCRIPT_START), id = newId('sc');
    const boards = Object.entries(body.boards || {}).map(([template, board]) => putBoard(db, id, template, readBoard(templateFor(template), board), stamp));
    await db.batch([insertScript(db, user.id, row, { id, stamp }), ...boards]);
    const saved = await scriptRow(db, id, user.id);
    if (saved.audio_mode === 'original' && saved.media_id && saved.words_json === '[]') await startListening(env, user, saved);
    return json({ id }, 201);
  }
  if (method === 'POST' && sub === '/renders') return startRenders(env, user, { boards: body.boards, items: Array.isArray(body.items) ? body.items.map((item) => ({ ...item, account: undefined, cast: undefined })) : [] }); // Those two belong to the account matrix.
  const again = await studioFilms(env, user, method, sub, url.searchParams);
  if (again) return again;
  if (method === 'POST' && sub === '/finds/remove') return removeFinds(db, user.id, body);
  if (method === 'POST' && sub === '/scripts/remove') return json({ ok: true, removed: await removeScripts(db, user.id, chosenIds(body.ids)) });
  const dressing = method === 'POST' && sub.match(/^\/templates\/([a-z0-9-]{2,60})\/looks\/([a-z0-9-]{1,60})$/);
  if (dressing) return changeLook(db, user.id, dressing[1], dressing[2], body);
  const shelf = sub.match(/^\/templates\/([a-z0-9-]{2,60})$/);
  if (shelf && method === 'POST' && Object.hasOwn(body, 'enabled')) return setAvailability(db, user.id, shelf[1], body.enabled);
  if (shelf && method === 'POST') return hideTemplate(db, user.id, shelf[1], body.hidden);
  if (method === 'POST' && sub === '/finds') return importFinds(env, user, body);
  const style = sub.match(/^\/styles\/([a-z0-9-]{2,60})$/);
  if (style && method === 'POST') {
    check(['pending', 'import', 'ignore'].includes(body.decision), 'decision 只能是 import、ignore 或 pending');
    const done = await q(db, 'UPDATE psychology_studio_styles SET decision=?,decided_at=? WHERE owner_id=? AND style_key=?', body.decision, body.decision === 'pending' ? 0 : stamp, user.id, style[1]).run();
    check(done.meta.changes, '没有这个画风候选', 404);
    return json({ ok: true });
  }

  check(one, '接口不存在', 404);
  const row = await scriptRow(db, one[1], user.id);
  if (one[2] === 'listen' && method === 'POST') { await startListening(env, user, row); return json({ ok: true }); }
  if (one[2] === 'boards' && one[3]) {
    const template = templateFor(one[3]);
    check(usable(template), '这个模板还在制作中，暂时不能写分镜');
    check(method === (one[4] ? 'POST' : 'PUT'), '不支持此方法', 405);
    const problem = scriptProblem(body.audio === 'tts' ? spokenAs(row, body) : row, JSON.parse(row.words_json));
    if (one[4]) check(!problem, problem, 409);
    const board = one[4] ? await writeBoard(env, row, template) : readBoard(template, body.board);
    if (one[4]) check((await scriptRow(db, row.id, user.id)).revision === row.revision, '写分镜期间文案被修改了，请再试一次', 409);
    await putBoard(db, row.id, template.id, board, stamp).run();
    const flaw = boardProblem(board, row.narration, template);
    if (!flaw) await filmWaiting(env, user, row.id, template.id);
    return json({ ok: true, shots: board.shots.length, problem: flaw });
  }
  check(body.revision === row.revision, '其他页面已更新，请刷新后重试', 409);
  if (one[2] === 'remove' && method === 'POST') {
    await removeScripts(db, user.id, [row.id]);
    return json({ ok: true });
  }
  check(!one[2] && method === 'PATCH', '不支持此操作', 405);
  const next = await readScript(db, user.id, body, row);
  const saved = await q(db, `UPDATE psychology_studio_scripts SET ${SCRIPT_COLUMNS.map((key) => `${key}=?`).join(',')},revision=revision+1,updated_at=? WHERE id=? AND revision=?`,
    ...SCRIPT_COLUMNS.map((key) => next[key]), stamp, row.id, row.revision).run();
  check(saved.meta.changes, '其他页面已更新，请刷新后重试', 409);
  const after = await scriptRow(db, row.id, user.id);
  if (after.audio_mode === 'original' && after.media_id && after.words_json === '[]' && after.listen_state !== 'running') await startListening(env, user, after);
  return json({ ok: true, script: formatScript(await scriptRow(db, row.id, user.id), (await boardsOf(db, [row.id])).get(row.id), true) });
}
