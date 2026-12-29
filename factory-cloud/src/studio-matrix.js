// The account matrix. The owner gives every account its look (a style and a set of characters) and picks the original
// videos it shows, day by day. The factory never picks for them: it keeps the look, and refuses the same recording in the
// same style on a second account.
import { castFields, cleanLook } from '../../studio-engine/styles/cast.js';
import { STUDIO_STYLES } from '../../studio-engine/styles/registry.js';
import { STUDIO_TEMPLATES } from '../../studio-engine/registry.js';
import { LONGEST } from '../../scripts/studio-style.js';
import { json } from './http.js';
import { coverUrl, hasCover } from './studio-covers.js';
import { drawerStatus } from './studio-drawer.js';
import { looksOf } from './studio-looks.js';
import { check, filmable, line, newId, q, startRenders, styleFor, templateFor, usable } from './studio-library.js';

export const SLOTS = 3, GAP = 3, MIN = 60;
const MOST_ACCOUNTS = 200, WEEK = 7, DAY = 24 * 60 * 60 * 1000, SAMPLES = 200 * 1024;
/** What one signed-in account of the drawing AI manages in a day: a film takes about 5 % of its week. An estimate, never measured. */
const DRAWN_A_DAY = 3;
const TAIL = 0.8; // A film goes on this long after the last word, see scripts/studio-drawn-film.js.
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const apart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
const rows = async (statement) => (await statement.all()).results;

// ---- Styles and their sets of characters ----

/** Everything an account can look like. A drawn style is open unless it was switched off, a fixed layout only once it was opened. */
async function stylesOf(db, owner) {
  const [casts, off, opened, looks] = await Promise.all([
    rows(q(db, 'SELECT * FROM studio_casts WHERE owner_id=? ORDER BY created_at,id', owner)),
    rows(q(db, 'SELECT template FROM psychology_studio_disabled_templates WHERE owner_id=? UNION SELECT template FROM psychology_studio_hidden_templates WHERE owner_id=?', owner, owner)),
    rows(q(db, 'SELECT template FROM studio_layouts WHERE owner_id=?', owner)),
    looksOf(db, owner),
  ]);
  const closed = new Set(off.map((row) => row.template)), open = new Set(opened.map((row) => row.template));
  const drawn = STUDIO_STYLES.map((style) => ({
    id: style.id, name: style.name, kind: 'drawn', fit: style.fit, built: usable(style), open: usable(style) && !closed.has(style.id), fields: castFields(style.id),
    casts: [{ id: '', name: '原有角色', theme: '', used: true, own: false, look: Object.fromEntries(castFields(style.id).map((field) => [field.key, field.default])) },
      ...casts.filter((row) => row.style === style.id).map((row) => ({ id: row.id, name: row.name, theme: row.theme, used: Boolean(row.used), own: true, look: JSON.parse(row.look_json), preview: row.preview, previewState: row.preview_state, previewNote: row.preview_note }))],
  }));
  const fixed = STUDIO_TEMPLATES.filter((template) => usable(template) && template.ratios.includes('9:16')).map((template) => ({
    id: template.id, name: template.name, kind: 'layout', fit: line(template.description, 60), built: true, open: open.has(template.id) && !closed.has(template.id), fields: [],
    casts: looks(template).length ? looks(template).map((look) => ({ id: look.id, name: look.name, theme: '', used: look.on, own: false })) : [{ id: '', name: '原有角色', theme: '', used: true, own: false }],
  }));
  return [...drawn, ...fixed];
}

const castOf = (styles, account) => styles.find((style) => style.id === account.style)?.casts.find((cast) => cast.id === account.cast_id);

/** Checks what the owner set. The reason of a refusal is shown as it is. */
function lookFrom(style, look) { try { return cleanLook(style, look); } catch (error) { return check(false, error.message); } }

/** Why an account cannot get films now, or ''. */
function unfit(styles, account) {
  if (!account.style) return '还没选画风';
  const style = styles.find((row) => row.id === account.style), cast = castOf(styles, account);
  return !style?.open ? '这款画风已停用，请换一款' : !cast?.used ? '这组角色已停用，请换一组' : '';
}

async function saveCast(db, owner, id, body) {
  const old = id && await q(db, 'SELECT * FROM studio_casts WHERE id=? AND owner_id=?', id, owner).first(), stamp = Date.now();
  check(!id || old, '没有这组角色', 404);
  const style = old ? old.style : String(body.style || '');
  check(styleFor(style), '没有这款画风', 404);
  check(castFields(style).length, `“${styleFor(style).name}”现在还不能换角色`, 409);
  const name = line(body.name ?? old?.name, 20), theme = line(body.theme ?? old?.theme, 20), used = body.used ?? Boolean(old?.used ?? 1);
  check(name, '请给这组角色起个名字');
  check(typeof used === 'boolean', 'used 只能是 true 或 false');
  if (old && !used) {
    const names = (await rows(q(db, 'SELECT name FROM studio_accounts WHERE owner_id=? AND cast_id=? AND deleted_at=0', owner, id))).map((row) => row.name);
    check(!names.length, `${names.join('、')} 正在用这组角色，请先给它换一组`, 409);
  }
  const look = JSON.stringify(lookFrom(style, body.look ?? JSON.parse(old?.look_json || '{}'))), redraw = !old || look !== old.look_json || body.again === true;
  if (!old) {
    const fresh = newId('ca');
    await q(db, 'INSERT INTO studio_casts(id,owner_id,style,name,theme,look_json,used,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', fresh, owner, style, name, theme, look, used ? 1 : 0, stamp, stamp).run();
    return json({ ok: true, id: fresh }, 201);
  }
  await q(db, `UPDATE studio_casts SET name=?,theme=?,look_json=?,used=?,revision=revision+1,updated_at=?${redraw ? ",preview_state='waiting',preview_note=''" : ''} WHERE id=?`, name, theme, look, used ? 1 : 0, stamp, id).run();
  return json({ ok: true, id });
}

async function openStyle(db, owner, id, open) {
  const layout = templateFor(id);
  check(usable(filmable(id)), '没有这款画风，或者还在制作', 404);
  check(typeof open === 'boolean', 'open 只能是 true 或 false');
  if (!open) {
    const names = (await rows(q(db, 'SELECT name FROM studio_accounts WHERE owner_id=? AND style=? AND deleted_at=0', owner, id))).map((row) => row.name);
    check(!names.length, `${names.join('、')} 正在用这款画风，请先给它换一款`, 409);
  }
  await db.batch(open ? [
    q(db, 'DELETE FROM psychology_studio_disabled_templates WHERE owner_id=? AND template=?', owner, id),
    q(db, 'DELETE FROM psychology_studio_hidden_templates WHERE owner_id=? AND template=?', owner, id),
    ...(layout ? [q(db, 'INSERT OR IGNORE INTO studio_layouts(owner_id,template,opened_at) VALUES(?,?,?)', owner, id, Date.now())] : []),
  ] : [layout ? q(db, 'DELETE FROM studio_layouts WHERE owner_id=? AND template=?', owner, id) : q(db, 'INSERT OR IGNORE INTO psychology_studio_disabled_templates(owner_id,template) VALUES(?,?)', owner, id)]);
  return json({ ok: true });
}

async function saveRequest(db, owner, id, body) {
  const old = id && await q(db, 'SELECT * FROM studio_style_requests WHERE id=? AND owner_id=?', id, owner).first(), stamp = Date.now();
  check(!id || old, '没有这条登记', 404);
  if (body.remove === true) { await q(db, 'DELETE FROM studio_style_requests WHERE id=?', id).run(); return json({ ok: true }); }
  const next = { name: line(body.name ?? old?.name, 30), kind: String(body.kind ?? old?.kind ?? ''), url: String(body.sourceUrl ?? old?.source_url ?? '').trim(), note: line(body.note ?? old?.note, 600), state: String(body.state ?? old?.state ?? 'new') };
  check(next.name, '请给新画风起个名字');
  check(['drawn', 'layout'].includes(next.kind), '请选画风的种类');
  check(!next.url || (/^https:\/\/\S+$/.test(next.url) && next.url.length <= 500), '对标视频链接要以 https:// 开头');
  check(next.url || next.note, '请给一条对标视频链接，或者写清楚想要什么样子');
  check(['new', 'making', 'sample', 'done'].includes(next.state), '状态无效');
  await q(db, `INSERT INTO studio_style_requests(id,owner_id,name,kind,source_url,note,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,source_url=excluded.source_url,note=excluded.note,state=excluded.state,updated_at=excluded.updated_at`,
    id || newId('sr'), owner, next.name, next.kind, next.url, next.note, next.state, stamp, stamp).run();
  return json({ ok: true }, id ? 200 : 201);
}

// ---- Accounts ----

const accountsOf = (db, owner) => rows(q(db, 'SELECT * FROM studio_accounts WHERE owner_id=? AND deleted_at=0 ORDER BY position,created_at,id', owner));

async function addAccounts(db, owner, body) {
  const wanted = Array.isArray(body.accounts) ? body.accounts : [], have = await accountsOf(db, owner), stamp = Date.now();
  check(wanted.length >= 1, '请至少选一个账号');
  check(have.length + wanted.length <= MOST_ACCOUNTS, `最多 ${MOST_ACCOUNTS} 个账号`);
  const known = new Set(have.map((row) => row.connection_id).filter(Boolean)), last = have.at(-1)?.position || 0;
  const fresh = wanted.map((row) => ({ name: line(row?.name, 40), connection: line(row?.connectionId, 120) })).filter((row) => !row.connection || !known.has(row.connection));
  check(fresh.every((row) => row.name), '账号要有名字');
  if (fresh.length) await db.batch(fresh.map((row, i) => q(db, 'INSERT INTO studio_accounts(id,owner_id,name,connection_id,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', newId('ac'), owner, row.name, row.connection, last + i + 1, stamp, stamp)));
  return json({ ok: true, added: fresh.length }, 201);
}

async function saveAccount(db, owner, id, body) {
  const old = await q(db, 'SELECT * FROM studio_accounts WHERE id=? AND owner_id=? AND deleted_at=0', id, owner).first(), stamp = Date.now();
  check(old, '没有这个账号', 404);
  if (body.remove === true) {
    await db.batch([q(db, 'UPDATE studio_accounts SET deleted_at=?,updated_at=? WHERE id=?', stamp, stamp, id), q(db, 'DELETE FROM studio_plan WHERE account_id=? AND ordered_at=0', id)]);
    return json({ ok: true });
  }
  const next = { name: line(body.name ?? old.name, 40), style: String(body.style ?? old.style), cast_id: String(body.cast ?? old.cast_id), theme: line(body.theme ?? old.theme, 20), mid: (body.mid ?? Boolean(old.mid)) ? 1 : 0 };
  check(next.name, '账号要有名字');
  if (!next.style) next.cast_id = '';
  const problem = next.style && (next.style !== old.style || next.cast_id !== old.cast_id) ? unfit(await stylesOf(db, owner), next) : '';
  check(!problem, problem, 409);
  await q(db, 'UPDATE studio_accounts SET name=?,style=?,cast_id=?,theme=?,mid=?,updated_at=? WHERE id=?', next.name, next.style, next.cast_id, next.theme, next.mid, stamp, id).run();
  return json({ ok: true });
}

// ---- What an account shows ----

const LATEST = (table, style, more = '') => `(SELECT x.id FROM ${table} x WHERE x.account_id=p.account_id AND x.script_id=p.script_id AND x.${style}=p.style AND x.created_at>=p.ordered_at${more} ORDER BY x.created_at DESC LIMIT 1)`;
const PLAN = `SELECT p.*,s.title,s.media_id,${hasCover('s.media_id')} cover,json_extract(s.words_json,'$[#-1].end') spoken,b.status board,b.message board_note,r.id film_id,r.status film,r.percent,r.error,r.review,r.removed_at,r.video_asset_id,
    EXISTS(SELECT 1 FROM ops_task_facts f WHERE r.video_source_id<>'' AND f.source=r.video_source_id||':v1' AND f.state='published') published
  FROM studio_plan p JOIN psychology_studio_scripts s ON s.id=p.script_id
  LEFT JOIN psychology_studio_board_tasks b ON p.ordered_at>0 AND b.id=${LATEST('psychology_studio_board_tasks', 'template')}
  LEFT JOIN psychology_studio_renders r ON p.ordered_at>0 AND r.id=${LATEST('psychology_studio_renders', 'template_id')}
  WHERE p.owner_id=?`;

/** Where a planned film stands. */
function stateOf(row) {
  if (!row.ordered_at) return { state: 'planned', note: '' };
  if (row.published) return { state: 'published', note: '' };
  if (row.board && ['waiting', 'writing'].includes(row.board)) return { state: row.board === 'waiting' ? 'waiting' : 'drawing', note: row.board_note };
  if (row.film) {
    if (row.removed_at) return { state: 'gone', note: '成片已删除' };
    if (row.film === 'done') return { state: row.review === 'approved' ? 'approved' : 'done', note: '' };
    return ['queued', 'running'].includes(row.film) ? { state: 'rendering', note: `${row.percent || 0}%` } : { state: 'failed', note: row.error || '出片失败' };
  }
  return { state: 'failed', note: row.board_note || '没有出成' };
}

/** Who shows a text already: planned or ordered for an account, or made in a style without an account (`name` is ''). */
async function usesOf(db, owner, scripts) {
  const list = JSON.stringify(scripts);
  const [plan, loose] = await Promise.all([
    rows(q(db, `${PLAN} AND p.script_id IN (SELECT value FROM json_each(?))`, owner, list)),
    rows(q(db, `SELECT script_id,template_id style FROM psychology_studio_renders WHERE owner_id=?1 AND account_id='' AND removed_at=0 AND status IN ('queued','running','done') AND script_id IN (SELECT value FROM json_each(?2))
      UNION SELECT script_id,template FROM psychology_studio_board_tasks WHERE owner_id=?1 AND account_id='' AND status IN ('waiting','writing') AND script_id IN (SELECT value FROM json_each(?2))`, owner, list)),
  ]);
  const accounts = new Map((await rows(q(db, 'SELECT id,name,style FROM studio_accounts WHERE owner_id=?', owner))).map((row) => [row.id, row]));
  return [
    ...plan.filter((row) => stateOf(row).state !== 'failed').map((row) => ({ plan: row.id, script: row.script_id, account: row.account_id, day: row.day, name: accounts.get(row.account_id)?.name || '', style: row.ordered_at ? row.style : accounts.get(row.account_id)?.style || '' })),
    ...loose.map((row) => ({ plan: '', script: row.script_id, account: '', day: '', name: '', style: row.style })),
  ];
}

/** Whether a recording may go to an account on a day: `stop` forbids it, `note` is only worth knowing. */
export function judge({ script, spoken, account, day, uses, except = '' }) {
  if (!spoken) return { stop: '没有原声，或者还没识别完' };
  if (account.mid && spoken + TAIL <= MIN) return { stop: '不到 1 分钟，中视频账号不能用' };
  const others = uses.filter((use) => use.script === script && (!use.plan || use.plan !== except));
  if (others.some((use) => use.account === account.id)) return { stop: '这个账号已经排过这条' };
  const same = others.find((use) => use.account && use.style === account.style);
  if (same) return { stop: `“${same.name}”用同一款画风，已经排了这条原声` };
  const near = others.filter((use) => use.account && apart(use.day, day) < GAP).sort((a, b) => apart(a.day, day) - apart(b.day, day))[0];
  if (near) return { note: `“${near.name}”${near.day === day ? '同一天' : ` ${near.day.slice(5)} `}也发这条，建议至少隔 ${GAP} 天` };
  if (others.some((use) => !use.account && use.style === account.style)) return { note: '这条用这款画风出过片，发过的话就别再发' };
  return spoken > LONGEST ? { note: '超过 2 分钟，画得更久，用的额度也更多' } : {};
}

async function plan(db, owner, from) {
  const until = new Date(Date.parse(from) + WEEK * DAY).toISOString().slice(0, 10), accounts = new Map((await accountsOf(db, owner)).map((row) => [row.id, row]));
  const own = (await rows(q(db, `${PLAN} AND p.day>=? AND p.day<? ORDER BY p.day,p.slot`, owner, from, until))).filter((row) => accounts.has(row.account_id));
  const uses = own.length ? await usesOf(db, owner, [...new Set(own.map((row) => row.script_id))]) : [];
  return own.map((row) => {
    const { state, note } = stateOf(row), { stop = '', note: warn = '' } = ['planned', 'failed'].includes(state) ? judge({ script: row.script_id, spoken: row.spoken, account: accounts.get(row.account_id), day: row.day, uses, except: row.id }) : {};
    return { id: row.id, account: row.account_id, day: row.day, slot: row.slot, scriptId: row.script_id, title: row.title, seconds: row.spoken || 0, cover: coverUrl(row.media_id, row.cover), style: row.style, state, note, stop, warn };
  });
}

async function overview(db, owner, params) {
  const from = String(params.get('from') || '');
  check(isDay(from), '日期无效');
  const [styles, accounts, days, requests, drawer] = await Promise.all([stylesOf(db, owner), accountsOf(db, owner), plan(db, owner, from), rows(q(db, 'SELECT * FROM studio_style_requests WHERE owner_id=? ORDER BY created_at DESC', owner)), drawerStatus(db)]);
  return json({ slots: SLOTS, drawnADay: DRAWN_A_DAY, drawer, styles, plan: days,
    accounts: accounts.map((row) => ({ id: row.id, name: row.name, connectionId: row.connection_id, style: row.style, cast: row.cast_id, theme: row.theme, mid: Boolean(row.mid), problem: unfit(styles, row) })),
    requests: requests.map((row) => ({ id: row.id, name: row.name, kind: row.kind, sourceUrl: row.source_url, note: row.note, state: row.state, createdAt: row.created_at })) });
}

const SPOKEN = "json_extract(s.words_json,'$[#-1].end')", PLAYS = "coalesce(json_extract(f.stats_json,'$.playCount'),0)";

/** The recordings to choose from, for one account on one day. All are shown, with the reason when one cannot be taken. */
async function sounds(db, owner, params) {
  const account = await q(db, 'SELECT * FROM studio_accounts WHERE id=? AND owner_id=? AND deleted_at=0', String(params.get('account') || ''), owner).first(), day = String(params.get('day') || '');
  check(account, '没有这个账号', 404);
  check(isDay(day), '日期无效');
  const text = line(params.get('q'), 80).toLowerCase(), page = Math.max(1, Math.round(Number(params.get('page')) || 1)), size = 20;
  const found = await rows(q(db, `SELECT s.id,s.title,s.narration,s.media_id,${hasCover('s.media_id')} cover,${SPOKEN} spoken,${PLAYS} plays,f.video_url link,COUNT(*) OVER() total
    FROM psychology_studio_scripts s LEFT JOIN psychology_studio_finds f ON f.owner_id=s.owner_id AND f.external_id=substr(s.source_ref,6)
    WHERE s.owner_id=? AND s.deleted_at=0 AND s.status='ready' AND s.audio_mode='original' AND s.narration<>'' AND s.words_json<>'[]' AND (?='' OR instr(lower(s.title||' '||s.narration),?)>0)
    ORDER BY ${SPOKEN}>? DESC,${PLAYS} DESC,s.updated_at DESC,s.id LIMIT ? OFFSET ?`, owner, text, text, account.mid ? MIN - TAIL : 0, size, (page - 1) * size));
  const uses = found.length ? await usesOf(db, owner, found.map((row) => row.id)) : [];
  return json({ page, pages: Math.max(1, Math.ceil((found[0]?.total || 0) / size)), total: found[0]?.total || 0,
    sounds: found.map((row) => ({ id: row.id, title: row.title, text: row.narration.slice(0, 160), seconds: row.spoken, plays: row.plays, link: row.link || '', cover: coverUrl(row.media_id, row.cover), ...judge({ script: row.id, spoken: row.spoken, account, day, uses }) })) });
}

/** Gives an account a recording: into the slot asked for, whose old one gives way, or into the first free one of the day. */
async function put(db, owner, body) {
  const account = await q(db, 'SELECT * FROM studio_accounts WHERE id=? AND owner_id=? AND deleted_at=0', String(body.account || ''), owner).first(), day = String(body.day || '');
  check(account, '没有这个账号', 404);
  check(account.style, `先给“${account.name}”选画风`, 409);
  check(isDay(day), '日期无效');
  const script = await q(db, `SELECT s.id,s.title,s.status,s.audio_mode,${SPOKEN} spoken FROM psychology_studio_scripts s WHERE s.id=? AND s.owner_id=? AND s.deleted_at=0`, String(body.scriptId || ''), owner).first();
  check(script?.status === 'ready' && script.audio_mode === 'original', '这条现在不能用原声出片', 409);
  const taken = await rows(q(db, `${PLAN} AND p.account_id=? AND p.day=?`, owner, account.id, day));
  const slot = body.slot === undefined ? Array.from({ length: SLOTS }, (_, i) => i + 1).find((n) => !taken.some((row) => row.slot === n)) : Number(body.slot);
  check(slot, `“${account.name}”这天的 ${SLOTS} 个位置都排满了`, 409);
  check(Number.isInteger(slot) && slot >= 1 && slot <= SLOTS, '位置无效');
  const old = taken.find((row) => row.slot === slot);
  check(!old || ['planned', 'failed'].includes(stateOf(old).state), '这条已经在出片，不能换', 409);
  const { stop, note = '' } = judge({ script: script.id, spoken: script.spoken, account, day, uses: await usesOf(db, owner, [script.id]), except: old?.id });
  check(!stop, stop, 409);
  await db.batch([...(old ? [q(db, 'DELETE FROM studio_plan WHERE id=?', old.id)] : []),
    q(db, 'INSERT INTO studio_plan(id,owner_id,account_id,day,slot,script_id,created_at) VALUES(?,?,?,?,?,?,?)', newId('pl'), owner, account.id, day, slot, script.id, Date.now())]);
  return json({ ok: true, slot, note }, 201);
}

/** The same question from the other side: which accounts can take one recording on a day. */
async function takers(db, owner, params) {
  const day = String(params.get('day') || ''), id = String(params.get('script') || '');
  check(isDay(day), '日期无效');
  const [script, styles, accounts, uses, full] = await Promise.all([
    q(db, `SELECT s.audio_mode,${SPOKEN} spoken FROM psychology_studio_scripts s WHERE s.id=? AND s.owner_id=? AND s.deleted_at=0`, id, owner).first(), stylesOf(db, owner), accountsOf(db, owner), usesOf(db, owner, [id]),
    rows(q(db, 'SELECT account_id,COUNT(*) n FROM studio_plan WHERE owner_id=? AND day=? GROUP BY account_id', owner, day)),
  ]);
  check(script, '文案不存在', 404);
  return json({ accounts: accounts.map((account) => {
    const problem = unfit(styles, account), used = full.find((row) => row.account_id === account.id)?.n || 0;
    return { id: account.id, name: account.name, style: account.style, cast: account.cast_id, theme: account.theme, used, ...(problem ? { stop: problem } : used >= SLOTS ? { stop: `这天的 ${SLOTS} 个位置都排满了` } : judge({ script: id, spoken: script.audio_mode === 'original' ? script.spoken : 0, account, day, uses })) };
  }) });
}

async function take(db, owner, id) {
  const row = await q(db, `${PLAN} AND p.id=?`, owner, id).first();
  check(row, '这个位置已经空了', 404);
  check(['planned', 'failed'].includes(stateOf(row).state), '这条已经在出片，不能拿走', 409);
  await q(db, 'DELETE FROM studio_plan WHERE id=?', id).run();
  return json({ ok: true });
}

/** Orders the films of planned places, each with the look of its account. One that cannot be made stays planned and says why. */
async function order(env, user, body) {
  const db = env.DB, owner = user.id, ids = [...new Set(Array.isArray(body.ids) ? body.ids.map(String) : [])];
  check(ids.length >= 1 && ids.length <= 60, '每次出 1–60 条');
  const [styles, list] = await Promise.all([stylesOf(db, owner), accountsOf(db, owner)]), accounts = new Map(list.map((row) => [row.id, row]));
  const wanted = (await rows(q(db, `${PLAN} AND p.id IN (SELECT value FROM json_each(?)) ORDER BY p.day,p.slot`, owner, JSON.stringify(ids)))).filter((row) => ['planned', 'failed'].includes(stateOf(row).state) && accounts.has(row.account_id));
  check(wanted.length, '这些已经在出片了', 409);
  const uses = await usesOf(db, owner, wanted.map((row) => row.script_id)), refused = [];
  let ordered = 0;
  for (const row of wanted) {
    const account = accounts.get(row.account_id), cast = castOf(styles, account), drawn = Boolean(styleFor(account.style));
    const stop = unfit(styles, account) || judge({ script: row.script_id, spoken: row.spoken, account, day: row.day, uses, except: row.id }).stop;
    const refuse = (why) => refused.push(`${account.name}《${row.title}》：${why}`);
    if (stop) { refuse(stop); continue; }
    const stamp = Date.now();
    try {
      // The pictures are always new, also when this text was once drawn in the same style.
      await startRenders(env, user, { boards: 'wait', items: [{ scriptId: row.script_id, template: account.style, ratios: ['9:16'], redraw: true, account: account.id,
        ...(drawn ? { cast: cast.id ? { id: cast.id, name: cast.name, look: cast.look } : null } : { look: cast.id }) }] });
    } catch (error) { if (!error.statusCode) throw error; refuse(error.message); continue; }
    await q(db, 'UPDATE studio_plan SET style=?,cast_id=?,ordered_at=? WHERE id=?', account.style, cast.id, stamp, row.id).run();
    ordered += 1;
  }
  return json({ ok: true, ordered, refused }, ordered ? 201 : 200);
}

// ---- Pictures of the sets, drawn on the PC ----

/** Hands out a set whose picture is missing. A PC that knows nothing of them never asks. */
export async function claimPreview(db) {
  const row = await q(db, "SELECT id,style,name,look_json,revision FROM studio_casts WHERE preview_state='waiting' ORDER BY updated_at LIMIT 1").first();
  return row && { id: row.id, style: row.style, revision: row.revision, cast: { id: row.id, name: row.name, look: JSON.parse(row.look_json) } };
}

/** Keeps the picture, unless the set was changed meanwhile. */
export async function finishPreview(db, body) {
  const image = String(body.image || ''), head = image.slice(0, 40);
  if (!body.error) check(/^data:image\/webp;base64,UklGR/.test(head) && image.length <= SAMPLES && /^[A-Za-z0-9+/=]+$/.test(image.slice(23)), '预览图应为不超过 150KB 的 webp');
  await q(db, 'UPDATE studio_casts SET preview=CASE WHEN ?1=\'\' THEN preview ELSE ?1 END,preview_state=?2,preview_note=?3 WHERE id=?4 AND revision=?5', body.error ? '' : image, body.error ? 'failed' : 'done', line(body.error, 200), String(body.id || ''), Number(body.revision)).run();
  return json({ ok: true });
}

/** Routes below /matrix. Returns null for other paths. */
export async function studioMatrix(env, user, method, sub, params, body) {
  const db = env.DB, owner = user.id;
  if (method === 'GET') return sub === '/matrix' ? overview(db, owner, params) : sub === '/matrix/sounds' ? sounds(db, owner, params) : sub === '/matrix/takers' ? takers(db, owner, params) : null;
  if (method !== 'POST' || !sub.startsWith('/matrix/')) return null;
  const [, , part, id = ''] = sub.split('/');
  if (part === 'accounts') return id ? saveAccount(db, owner, id, body) : addAccounts(db, owner, body);
  if (part === 'casts') return saveCast(db, owner, id, body);
  if (part === 'styles') return openStyle(db, owner, id, body.open);
  if (part === 'requests') return saveRequest(db, owner, id, body);
  if (part === 'plan') return id ? take(db, owner, id) : put(db, owner, body);
  return part === 'order' ? order(env, user, body) : null;
}
