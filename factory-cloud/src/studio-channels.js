// One text in several styles: every account keeps one style, and an order makes one film per chosen style. A film speaks
// with the sound of the original video. A pick can also ask for a version: a new text, spoken by the voice of the account.
import { json } from './http.js';
import { copiedShare } from '../../scripts/studio-remix.js';
import { LONGEST, lengthProblem, openingProblem, versionLength, versionRules, visualProblem } from '../../scripts/studio-style.js';
import { STUDIO_STYLES } from '../../studio-engine/styles/registry.js';
import { openingOf } from './studio-results.js';
import { drawerStatus } from './studio-drawer.js';
import { VOICES, check, line, newId, q, scriptRow, startRenders, styleFor, usable } from './studio-library.js';

const RECENT = 20, REWRITES = 3;
const IDS = STUDIO_STYLES.map((style) => `'${style.id}'`).join(',');
const VISUALS = "(SELECT json_group_array(json_extract(j.value,'$.visual')) FROM json_each(b.board_json,'$.shots') j)";
/** Films and open orders of a text in a style: of the text itself, or of a version that was written for the style. */
const MADE = `SELECT DISTINCT CASE WHEN n.remix_of<>'' AND n.style<>'' THEN n.remix_of ELSE n.id END source,f.template FROM (
    SELECT script_id,template_id template FROM psychology_studio_renders WHERE removed_at=0 AND status IN ('queued','running','done')
    UNION ALL SELECT script_id,template FROM psychology_studio_board_tasks WHERE status IN ('waiting','writing')
  ) f JOIN psychology_studio_scripts n ON n.id=f.script_id WHERE n.owner_id=?1 AND f.template IN (${IDS})
  AND CASE WHEN n.remix_of<>'' AND n.style<>'' THEN n.remix_of ELSE n.id END IN (SELECT value FROM json_each(?2))
  UNION SELECT script_id,style FROM psychology_studio_remixes WHERE owner_id=?1 AND style<>'' AND status IN ('waiting','writing') AND script_id IN (SELECT value FROM json_each(?2))`;

/** The same, but only films with the sound of the original video. */
const HEARD = `SELECT script_id source,template_id template FROM psychology_studio_renders WHERE removed_at=0 AND owner_id=?1 AND template_id IN (${IDS}) AND status IN ('queued','running','done')
    AND json_extract(spec_json,'$.audio.mode')='original' AND script_id IN (SELECT value FROM json_each(?2))
  UNION SELECT b.script_id,b.template FROM psychology_studio_board_tasks b JOIN psychology_studio_scripts s ON s.id=b.script_id WHERE b.owner_id=?1 AND b.template IN (${IDS}) AND b.status IN ('waiting','writing')
    AND s.audio_mode='original' AND coalesce(json_extract(b.sound_json,'$.audio'),'')<>'tts' AND b.script_id IN (SELECT value FROM json_each(?2))`;

async function settingsOf(db, owner) {
  const { results } = await q(db, 'SELECT * FROM psychology_studio_channels WHERE owner_id=?', owner).all();
  const saved = new Map(results.map((row) => [row.style, row]));
  return (style) => ({ account: saved.get(style.id)?.account || '', voice: saved.get(style.id)?.voice || style.voice, speed: saved.get(style.id)?.speed || 1 });
}
export const voiceOf = async (db, owner, style) => (await settingsOf(db, owner))(styleFor(style));

/** The first sentences that a style used last, newest first. Removed texts count too: their films may have been posted. */
async function openings(db, owner, style) {
  const { results } = await q(db, `SELECT s.narration FROM psychology_studio_scripts s WHERE s.owner_id=?1 AND s.narration<>''
    AND (s.style=?2 OR EXISTS(SELECT 1 FROM psychology_studio_boards b WHERE b.script_id=s.id AND b.template=?2)) ORDER BY s.created_at DESC,s.id LIMIT ${RECENT}`, owner, style).all();
  return results.map((row) => openingOf(row.narration));
}

/** The versions of a text that were already written for any style. */
const versions = async (db, owner, source) => (await q(db, "SELECT narration FROM psychology_studio_scripts WHERE owner_id=? AND remix_of=? AND style<>'' ORDER BY created_at DESC LIMIT 6", owner, source).all()).results.map((row) => row.narration);

const triesOf = (row) => JSON.parse(row.spoken_json || '[]');
/** `narration` is the text that the version is written from. */
export const sizeOf = async (db, row, narration) => versionLength(narration, (await voiceOf(db, row.owner_id, row.style)).speed, triesOf(row));

/** What the writer of a version has to know besides its source. `row` is the claimed request, `condense` says that the source is too long. */
export async function writingRules(db, row, condense) {
  const [recent, siblings] = await Promise.all([openings(db, row.owner_id, row.style), versions(db, row.owner_id, row.script_id)]);
  return versionRules({ telling: styleFor(row.style).telling, recent, siblings, tries: triesOf(row), condense });
}

/** Why a new version is too long or too close to what exists, or ''. `task` is its request. */
export async function reviewVersion(db, task, source, item) {
  const { owner_id: owner, style } = task, length = lengthProblem(item.narration, await sizeOf(db, task, source.narration));
  if (length) return length;
  const [recent, siblings] = await Promise.all([openings(db, owner, style), versions(db, owner, source.id)]);
  if (siblings.some((text) => copiedShare(text, item.narration) > 0.3)) return '和这篇文案的另一个版本太像，超过三成是同样的句子';
  return openingProblem(openingOf(item.narration), { recent, siblings: siblings.map(openingOf) });
}

/** The pictures that a new film must not repeat: the latest with the same characters, and those of the same text on other accounts. */
export async function shownBefore(db, owner, style, script, cast = '') {
  const films = async (where, ...args) => (await q(db, `SELECT s.title,${VISUALS} visuals FROM psychology_studio_boards b JOIN psychology_studio_scripts s ON s.id=b.script_id
    WHERE s.owner_id=? AND s.id<>? AND ${where} ORDER BY b.updated_at DESC LIMIT ${RECENT}`, owner, script.id, ...args).all()).results
    .map((row) => ({ title: row.title, visuals: JSON.parse(row.visuals).filter(Boolean) }));
  const root = script.remix_of || script.id;
  const [recent, siblings] = await Promise.all([films("b.template=? AND coalesce(json_extract(b.board_json,'$.cast.id'),'')=?", style, cast), films(`b.template IN (${IDS}) AND b.template<>? AND (s.id=? OR s.remix_of=?)`, style, root, root)]);
  return { recent, siblings };
}
export const reviewPictures = async (db, owner, style, script, board, cast) => visualProblem(board, await shownBefore(db, owner, style, script, cast));

async function list(db, owner, params) {
  const scripts = String(params.get('scripts') || '').split(',').filter(Boolean).slice(0, 20), settings = await settingsOf(db, owner);
  const [made, heard, counts, films, drawer] = await Promise.all([
    q(db, MADE, owner, JSON.stringify(scripts)).all(),
    q(db, HEARD, owner, JSON.stringify(scripts)).all(),
    q(db, `SELECT template_id style,COUNT(*) n FROM psychology_studio_renders WHERE removed_at=0 AND owner_id=? AND status='done' AND template_id IN (${IDS}) GROUP BY template_id`, owner).all(),
    q(db, `SELECT * FROM (SELECT b.template style,s.title,s.narration,${VISUALS} visuals,b.updated_at at,ROW_NUMBER() OVER(PARTITION BY b.template ORDER BY b.updated_at DESC) nth
      FROM psychology_studio_boards b JOIN psychology_studio_scripts s ON s.id=b.script_id WHERE s.owner_id=? AND b.template IN (${IDS})) WHERE nth<=${RECENT} ORDER BY nth`, owner).all(),
    drawerStatus(db),
  ]);
  return json({ drawer, longest: LONGEST, channels: STUDIO_STYLES.map((style) => ({
    id: style.id, name: style.name, family: style.family || '', form: style.form, fit: style.fit, description: style.description, ratios: style.ratios, ready: usable(style), ...settings(style),
    films: counts.results.find((row) => row.style === style.id)?.n || 0,
    made: made.results.filter((row) => row.template === style.id).map((row) => row.source),
    heard: heard.results.filter((row) => row.template === style.id).map((row) => row.source),
    used: films.results.filter((row) => row.style === style.id).map((row) => ({ title: row.title, opening: openingOf(row.narration), visuals: JSON.parse(row.visuals).filter(Boolean), at: row.at })),
  })) });
}

async function save(db, owner, style, body) {
  check(style, '没有这套画风', 404);
  const settings = await settingsOf(db, owner), now = settings(style);
  const account = line(body.account ?? now.account, 40), voice = String(body.voice ?? now.voice), speed = Number(body.speed ?? now.speed);
  check(VOICES.some((row) => row.id === voice), '没有这个配音音色');
  check(speed >= 0.7 && speed <= 1.4, '语速应在 0.7–1.4 之间');
  const same = STUDIO_STYLES.find((other) => other.id !== style.id && settings(other).voice === voice);
  check(!same, `“${same?.name}”已经在用这个音色，每个账号要用不同的声音`, 409);
  await q(db, `INSERT INTO psychology_studio_channels(owner_id,style,account,voice,speed,updated_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(owner_id,style) DO UPDATE SET account=excluded.account,voice=excluded.voice,speed=excluded.speed,updated_at=excluded.updated_at`, owner, style.id, account, voice, speed, Date.now()).run();
  return json({ ok: true });
}

/** Asks for a version of a text. Its film is ordered as soon as the version is written. */
function versionRequest(db, owner, { scriptId, style, voice, ratios, note, stamp }) {
  const id = newId('rx'), film = JSON.stringify({ template: style, ratios, look: '', audio: 'tts', voice });
  return { id, statement: q(db, "INSERT OR IGNORE INTO psychology_studio_remixes(id,owner_id,script_id,style,depth,amount,note,film_json,created_at,updated_at) VALUES(?,?,?,?,'angle',1,?,?,?,?)", id, owner, scriptId, style, note, film, stamp, stamp) };
}

/** The recording of a version lasts too long: the same request asks for the text again, with what was measured.
 * `task` is the storyboard task of the version. Returns whether that is possible. */
export async function writeAgain(db, task, script, seconds) {
  const remix = await q(db, "SELECT * FROM psychology_studio_remixes WHERE id=? AND style<>'' AND status='done'", task.remix_id).first(), tries = remix ? triesOf(remix) : [];
  if (!remix || tries.length >= REWRITES || script.revision !== 1) return false; // A text that the owner has edited is not thrown away.
  const again = "EXISTS(SELECT 1 FROM psychology_studio_remixes WHERE id=? AND status='waiting')", stamp = Date.now();
  // The old text was never shown. It has to go, or its opening would be forbidden for the new one.
  const [reopened] = await db.batch([
    q(db, "UPDATE OR IGNORE psychology_studio_remixes SET status='waiting',claimed_at=0,message=?,spoken_json=?,updated_at=? WHERE id=? AND status='done'", `配音 ${Math.round(seconds)} 秒，超过 ${LONGEST / 60} 分钟，正在压缩文案`, JSON.stringify([...tries, { narration: script.narration, seconds }]), stamp, remix.id),
    q(db, `DELETE FROM psychology_studio_scripts WHERE id=? AND ${again}`, script.id, remix.id),
    q(db, `DELETE FROM psychology_studio_board_tasks WHERE id=? AND ${again}`, task.id, remix.id),
  ]);
  return reopened.meta.changes > 0;
}

/** Repeats a request that failed. */
export async function orderVersion(db, owner, row) {
  const { voice } = await voiceOf(db, owner, row.style), { ratios } = JSON.parse(row.film_json);
  const { id, statement } = versionRequest(db, owner, { scriptId: row.script_id, style: row.style, voice, ratios, note: row.note, stamp: Date.now() });
  check((await statement.run()).meta.changes, '这个版本已经在写了', 409);
  return json({ ok: true, created: [id], skipped: [] }, 201);
}

/** One film per text and chosen style: `picks` is [{ style, sound: 'original' | 'remix' }], the original sound unless `remix` is
 * asked for. A recording that is longer than two minutes is only taken with `long: true`; it is never cut or rewritten. */
async function order(env, user, body) {
  const db = env.DB, owner = user.id, ids = [...new Set(Array.isArray(body.scriptIds) ? body.scriptIds.map(String) : [])], picks = Array.isArray(body.picks) ? body.picks : [];
  check(ids.length >= 1 && ids.length <= 20, '每次选择 1–20 条文案');
  check(picks.length >= 1 && picks.length <= STUDIO_STYLES.length && new Set(picks.map((pick) => pick?.style)).size === picks.length, '请至少选一套画风，每套选一次');
  for (const { style, sound = 'original' } of picks) {
    check(styleFor(style), '没有这套画风');
    check(usable(styleFor(style)), `“${styleFor(style).name}”还在制作中，暂时不能出片`, 409);
    check(['remix', 'original'].includes(sound), 'sound 只能是 remix 或 original');
  }
  const settings = await settingsOf(db, owner), { results } = await q(db, MADE, owner, JSON.stringify(ids)).all(), made = new Set(results.map((row) => `${row.source} ${row.template}`));
  const originals = [], requests = [], skipped = [], long = [], stamp = Date.now(), note = line(body.note, 600);
  for (const scriptId of ids) {
    const row = await scriptRow(db, scriptId, owner);
    check(row.status === 'ready', `《${row.title}》还没有审核通过`, 409);
    check(row.narration, `《${row.title}》还没有文案`, 409);
    for (const { style, sound = 'original' } of picks) {
      const { ratios } = styleFor(style);
      if (made.has(`${scriptId} ${style}`) && body.again !== true) { skipped.push({ scriptId, style }); continue; }
      if (sound === 'remix') { requests.push(versionRequest(db, owner, { scriptId, style, voice: settings(styleFor(style)).voice, ratios, note, stamp: stamp + requests.length })); continue; }
      check(row.audio_mode === 'original', `《${row.title}》没有设成用原声，不能用原音频出片`, 409);
      if ((JSON.parse(row.words_json).at(-1)?.end || 0) > LONGEST && body.long !== true) { long.push({ scriptId, style }); continue; }
      originals.push({ scriptId, template: style, ratios, redraw: made.has(`${scriptId} ${style}`) });
    }
  }
  // Films with the original sound can still be refused; nothing else is ordered then.
  const started = originals.length ? await (await startRenders(env, user, { items: originals, boards: 'wait', most: originals.length })).json() : { created: [], waiting: [], skipped: [] };
  const written = requests.length ? await db.batch(requests.map((request) => request.statement)) : [];
  const versionsAsked = written.filter((done) => done.meta.changes).length;
  return json({ ok: true, versions: versionsAsked, originals: started.created.length + started.waiting.length, long: long.length, skipped: skipped.length + started.skipped.length + requests.length - versionsAsked }, 201);
}

/** Routes below /channels. Returns null for other paths. */
export async function studioChannels(env, user, method, sub, params, body) {
  if (sub === '/channels' && method === 'GET') return list(env.DB, user.id, params);
  if (method !== 'POST') return null;
  if (sub === '/channels/order') return order(env, user, body);
  const one = sub.match(/^\/channels\/([a-z0-9-]{2,60})$/);
  return one ? save(env.DB, user.id, styleFor(one[1]), body) : null;
}
