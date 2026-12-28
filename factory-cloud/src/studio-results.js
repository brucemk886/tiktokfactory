// How published films perform, ranked by template, opening and characters. Read only: the numbers come from the
// TikTok facts that the operations report already keeps (ops_task_facts), joined to the film that was published.
import { json } from './http.js';
import { check, filmable, q } from './studio-library.js';
import { looksOf } from './studio-looks.js';

const DAY = 86400000;
export const RULES = { matureHours: 48, minFilms: 5, minViewsForShares: 100, topShare: 0.2, stopBelow: 40, weights: { views: 0.4, retention3: 0.2, completion: 0.2, shareRate: 0.2 } };
const PERIODS = { 7: 7, 30: 30, 90: 90, all: 0 };
/** Films without evidence count as average, so one lucky film does not lead a ranking. */
const PRIOR = 3;

const OPENINGS = { question: '提问', scene: '假设场景（If / When）', list: '数字清单', fact: '心理学说法', stop: '制止或反常识（Stop / Never）', person: '直接说你', story: '讲故事或陈述', other: '其他语言' };

export const openingOf = (narration) => (String(narration || '').trim().match(/^[\s\S]*?[.!?…。！？]+(?=\s|["”’]|$)/)?.[0] || String(narration || '').trim()).replace(/\s+/g, ' ').slice(0, 160);

/** The kind of a first sentence, by simple rules that anyone can check. */
export function openingKind(text, language = 'en') {
  if (!/^en/i.test(language)) return 'other';
  const line = text.toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9]+/, '');
  if (line.includes('?')) return 'question';
  if (/^(if|when|imagine|picture|suppose|whenever)\b/.test(line)) return 'scene';
  if (/^(here are |these |the |top )?(\d+|two|three|four|five|six|seven|eight|nine|ten)\b[\w\s'-]{0,30}\b(signs?|things?|ways?|reasons?|habits?|rules?|facts?|types?|traits?|stages?|lessons?|truths?|tricks?|steps?)\b/.test(line)) return 'list';
  if (/^(stop|never|don't|do not|nobody|no one|forget)\b/.test(line)) return 'stop';
  if (/\b(psychology|psychologists?|psychological|stud(y|ies)|research(ers)?|scientists?|science)\b/.test(line)) return 'fact';
  if (/^(you|your|you're|you've)\b/.test(line)) return 'person';
  return 'story';
}

const known = (values) => values.filter((value) => value !== null && value !== undefined);
const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const median = (values) => { const sorted = [...values].sort((a, b) => a - b), half = sorted.length >> 1; return sorted.length ? (sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2) : null; };
const ratio = (value) => (value === null || value === undefined ? null : value > 1 ? value / 100 : value);

/** 0-100: where a film stands among all comparable films, averaged over the numbers that TikTok returned for it. */
function scoreFilms(films) {
  const pool = films.filter((film) => film.comparable);
  const columns = Object.fromEntries(Object.keys(RULES.weights).map((key) => [key, known(pool.map((film) => film[key]))]));
  for (const film of pool) {
    let sum = 0, weight = 0;
    for (const [key, share] of Object.entries(RULES.weights)) {
      if (film[key] === null || columns[key].length < 2) continue;
      const below = columns[key].filter((value) => value < film[key]).length, same = columns[key].filter((value) => value === film[key]).length - 1;
      sum += share * 100 * (below + same / 2) / (columns[key].length - 1);
      weight += share;
    }
    film.score = weight ? sum / weight : null;
  }
}

function rank(films, keyOf) {
  const groups = new Map();
  for (const film of films) {
    const key = keyOf(film);
    if (!key) continue;
    if (!groups.has(key.id)) groups.set(key.id, { ...key, films: [] });
    groups.get(key.id).films.push(film);
  }
  const rows = [...groups.values()].map(({ films: all, ...key }) => {
    const ready = all.filter((film) => film.comparable), scores = known(ready.map((film) => film.score));
    const best = [...ready].sort((a, b) => b.views - a.views)[0];
    const counted = ready.filter((film) => film.shareRate !== null), views = counted.reduce((sum, film) => sum + film.views, 0);
    return { ...key, published: all.length, comparable: ready.length, medianViews: median(ready.map((film) => film.views)),
      retention3: mean(known(ready.map((film) => film.retention3))), completion: mean(known(ready.map((film) => film.completion))),
      shareRate: views ? counted.reduce((sum, film) => sum + film.shares, 0) / views : null,
      score: scores.length ? Math.round((scores.reduce((sum, value) => sum + value, 0) + 50 * PRIOR) / (scores.length + PRIOR)) : null,
      best: best ? { url: best.url, views: best.views, title: best.title } : null };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.comparable - a.comparable || b.published - a.published || a.name.localeCompare(b.name));
  const judged = rows.filter((row) => row.comparable >= RULES.minFilms && row.score !== null), top = new Set(judged.length > 1 ? judged.slice(0, Math.ceil(judged.length * RULES.topShare)) : []);
  for (const row of rows) row.advice = !judged.includes(row) ? 'more' : top.has(row) && row.score > 50 ? 'grow' : judged.length > 1 && row.score < RULES.stopBelow ? 'stop' : 'keep';
  return rows;
}

/** The archive may leave the link out; account name and video id are enough to build it. */
function postLink(row) {
  if (/^https:\/\/(www\.)?tiktok\.com\//.test(row.share || '')) return row.share;
  return /^@[\w.]+$/.test(row.label || '') && /^\d+$/.test(row.video_id) ? `https://www.tiktok.com/${row.label}/video/${row.video_id}` : '';
}

/** Published films of one owner. A film is published once, so its material id leads to exactly one post. */
async function readFilms(db, owner, since) {
  const { results } = await q(db, `SELECT r.id,r.template_id,r.title,r.ratio,r.spec_json,s.narration,s.language,s.audio_mode,s.remix_of,
      f.state,f.schedule_at,f.published_at,f.video_id,f.views,f.likes,f.comments,f.shares,f.saves,f.completion,f.average_watch,f.retention3,f.synced_at,f.error,v.share,a.label
    FROM psychology_studio_renders r JOIN ops_task_facts f ON f.source=r.video_source_id||':v1'
    LEFT JOIN psychology_studio_scripts s ON s.id=r.script_id
    LEFT JOIN ops_video_facts v ON v.account_key=f.account_key AND v.video_id=f.video_id
    LEFT JOIN official_accounts_latest a ON a.account_key=f.account_key
    WHERE r.owner_id=? AND r.script_id<>'' AND r.video_source_id<>'' AND f.state<>'stopped' AND max(f.published_at,f.schedule_at)>=? ORDER BY max(f.published_at,f.schedule_at) DESC LIMIT 2000`, owner, since).all();
  const now = Date.now(), looks = await looksOf(db, owner);
  return results.map((row) => {
    const spec = JSON.parse(row.spec_json || '{}'), template = filmable(row.template_id), opening = spec.opening || openingOf(row.narration);
    const look = spec.look || '', published = row.state === 'published', synced = published && row.views !== null;
    return { id: row.id, title: row.title, template: row.template_id, templateName: template ? `${template.number ? template.number + ' · ' : ''}${template.name}` : row.template_id,
      look, lookName: look ? looks(template).find((cast) => cast.id === look)?.name || look : '', opening, openingKind: openingKind(opening, row.language || 'en'),
      ratio: row.ratio, audio: row.audio_mode || '', remix: Boolean(row.remix_of), account: row.label || '', state: row.state, error: row.state === 'failed' ? row.error : '',
      publishedAt: row.published_at || 0, scheduleAt: row.schedule_at, syncedAt: row.synced_at || 0, synced,
      comparable: synced && row.published_at > 0 && now - row.published_at >= RULES.matureHours * 3600000,
      views: row.views, likes: row.likes, comments: row.comments, shares: row.shares, saves: row.saves, averageWatch: row.average_watch,
      completion: ratio(row.completion), retention3: ratio(row.retention3), shareRate: row.shares !== null && row.views >= RULES.minViewsForShares ? row.shares / row.views : null,
      url: postLink(row), score: null };
  });
}

export async function studioResults(db, owner, params) {
  const period = params.get('days') || '90';
  check(Object.hasOwn(PERIODS, period), 'days 只能是 7、30、90 或 all');
  const since = PERIODS[period] ? Date.now() - PERIODS[period] * DAY : 0;
  const [films, made] = await Promise.all([readFilms(db, owner, since),
    q(db, "SELECT COUNT(*) n FROM psychology_studio_renders WHERE owner_id=? AND script_id<>'' AND status='done' AND updated_at>=?", owner, since).first()]);
  scoreFilms(films);
  const live = films.filter((film) => film.state === 'published');
  const kind = (film) => ({ id: film.openingKind, name: OPENINGS[film.openingKind] });
  return json({
    days: period, rules: RULES,
    counts: { made: made.n, published: live.length, synced: live.filter((film) => film.synced).length, comparable: live.filter((film) => film.comparable).length },
    rankings: {
      template: rank(live, (film) => ({ id: film.template, name: film.templateName })),
      openingKind: rank(live, kind),
      opening: rank(live, (film) => film.opening && { id: film.opening.toLowerCase(), name: film.opening }),
      look: rank(live, (film) => ({ id: `${film.template}/${film.look}`, name: `${film.templateName} · ${film.lookName || '未记录角色'}` })),
      combo: rank(live, (film) => ({ id: `${film.template}/${film.openingKind}`, name: `${film.templateName} + ${OPENINGS[film.openingKind]}` })),
    },
    films: films.slice(0, 200),
  });
}
