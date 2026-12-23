import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio, handleStudioWorkerUpload } from './psychology-studio.js';
import { episodeProblem } from './studio-episodes.js';
import { KOKORO_VOICES } from '../../scripts/kokoro-voices.js';
import { buildEpisodeStoryboard, episodeLines, normalizeEpisode } from '../../scripts/psychology-episode.js';

const admin = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits', 'psychology-publish'] };
const words = (n, seed) => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(' ') + '.';

async function setup(t) {
  const { env, sqlite } = await fixture(t);
  env.ARCHIVE = { sizes: new Map(), async put(k, v) { const n = (await new Response(v).arrayBuffer()).byteLength; this.sizes.set(k, n); return { key: k, size: n, etag: 'e' }; }, async head(k) { return this.sizes.has(k) ? { size: this.sizes.get(k) } : null; }, async delete() {}, async get() { return null; } };
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=? WHERE id=?').run(JSON.stringify(admin.sidebarModules), admin.id);
  const call = async (path, body, expected = 200) => {
    const url = new URL('https://factory.test/api/psychology-studio' + path);
    let res;
    try { res = await handlePsychologyStudio(new Request(url, { method: body ? 'POST' : 'GET', headers: { origin: url.origin }, body: body && JSON.stringify(body) }), env, url, { user: admin }); }
    catch (e) { if (!e.statusCode) throw e; res = Response.json({ error: e.message }, { status: e.statusCode }); }
    const data = await res.json();
    assert.equal(res.status, expected, path + ' ' + (data.error || ''));
    return data;
  };
  const ready = (await call('/bootstrap')).topics.filter(x => x.status === 'ready' && x.options.length >= 2);
  return { env, sqlite, call, topics: ready };
}
const longer = (script, seed) => ({ ...script, title: 'Episode ' + seed, open: { ...script.open, say: words(60, seed + 'o') }, ending: { ...script.ending, say: words(90, seed + 'e') },
  rounds: script.rounds.map((r, i) => ({ ...r, say: words(35, `${seed}r${i}x`), cards: r.cards.map((c, k) => ({ ...c, say: words(32, `${seed}c${i}y${k}z`) })) })) });

test('an episode is drafted, edited, rendered once per revision and lands in the YouTube upload page', async t => {
  const { env, sqlite, call, topics } = await setup(t);
  await call('/episodes', { topicIds: topics.slice(0, 3).map(x => x.id) }, 400);
  const { id } = await call('/episodes', { topicIds: topics.slice(0, 6).map(x => x.id), target: 'love-elimination' }, 201);
  let [ep] = (await call('/episodes')).episodes;
  assert.equal(ep.script.rounds.length, 6);
  assert.match((await call(`/episodes/${id}/render`, { revision: 1 }, 400)).error, /4–9 分钟/);
  await call(`/episodes/${id}/save`, { revision: 1, script: longer(ep.script, 'a') });
  await call(`/episodes/${id}/save`, { revision: 1, script: ep.script }, 409);
  const bad = longer(ep.script, 'a'); bad.rounds[0].cards[0].imageUrl = 'https://example.com/x.png';
  await call(`/episodes/${id}/save`, { revision: 2, script: bad }, 400);
  const { renderId } = await call(`/episodes/${id}/render`, { revision: 2 }, 201);
  await call(`/episodes/${id}/render`, { revision: 2 }, 409);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM psychology_studio_renders').get().n, 1);
  const row = sqlite.prepare('SELECT * FROM psychology_studio_renders').get();
  assert.match(row.caption, /^https:\/\/deeppersonaai\.com\/quiz\/love-elimination\?utm_source=youtube&utm_medium=youtube_long/);
  assert.equal(JSON.parse(sqlite.prepare('SELECT payload_json p FROM factory_jobs WHERE id=?').get(row.job_id).p).spec.kind, 'episode');

  const bytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom00000000mp41isom'), crypto.randomBytes(64)]);
  const url = new URL(`https://factory.test/api/worker/psychology-studio-renders/${renderId}/upload`);
  const up = await handleStudioWorkerUpload(new Request(url, { method: 'PUT', body: bytes, headers: { 'Content-Type': 'video/mp4', 'X-File-Name': 'e.mp4', 'X-File-Size': String(bytes.length), 'X-Content-SHA256': crypto.createHash('sha256').update(bytes).digest('hex'), 'X-Video-Duration': '330', 'X-Video-Width': '1920', 'X-Video-Height': '1080' } }), env, url);
  assert.equal(up.status, 201, await up.clone().text());
  [ep] = (await call('/episodes')).episodes;
  assert.match(ep.render.publishLinks.youtube, /^\/youtube\?asset=/);

  // A second episode built from the same questions is what YouTube treats as repeated content.
  const twin = await call('/episodes', { topicIds: topics.slice(0, 6).map(x => x.id) }, 201);
  const copy = (await call('/episodes')).episodes.find(e => e.id === twin.id);
  await call(`/episodes/${twin.id}/save`, { revision: 1, script: longer(copy.script, 'b') });
  assert.match((await call(`/episodes/${twin.id}/render`, { revision: 2 }, 400)).error, /重复/);
});

test('AI writes words only: pictures and landing page come from the bank, and a failed call is not repeated', async t => {
  const { env, call, topics } = await setup(t);
  env.KIE_API_KEY = 'test';
  let calls = 0;
  env.fetch = async (_url, init) => {
    calls += 1;
    const input = JSON.parse(JSON.parse(init.body).messages[1].content);
    return Response.json({ choices: [{ message: { content: '```json\n' + JSON.stringify({ title: 'T', description: 'D', open: { line: 'L', say: 'Hello there.' }, ending: { line: 'E', say: 'The end.' }, cta: { line: 'C', say: 'Try it.' },
      rounds: input.rounds.map(r => ({ id: r.id, prompt: 'Prompt ' + r.id, say: 'Say it.', cards: r.cards.slice(0, 2).map(c => ({ id: c.id, label: 'Card ' + c.id, say: 'Reading.', imageUrl: 'https://evil.test/x.png' })) })) }) + '\n```' } }] });
  };
  await call('/episodes', { topicIds: topics.slice(0, 5).map(x => x.id), ai: true, angle: 'what you protect', target: 'home' }, 201);
  const [ep] = (await call('/episodes')).episodes;
  assert.ok(ep.script.rounds.every((r, i) => r.cards[0].imageUrl === topics[i].options[0].imageUrl));
  assert.equal(calls, 1);
  env.fetch = async () => { calls += 1; throw new Error('timeout'); };
  await call('/episodes', { topicIds: topics.slice(0, 5).map(x => x.id), ai: true }, 502);
  assert.equal(calls, 2);
});

test('voice lengths drive the timeline and every offered voice exists locally', async t => {
  const { call, topics } = await setup(t);
  await call('/episodes', { topicIds: topics.slice(0, 5).map(x => x.id) }, 201);
  const { voices, episodes: [ep] } = await call('/episodes');
  const known = new Set(KOKORO_VOICES.map(v => v.id || v.value || v));
  assert.deepEqual(voices.filter(v => !known.has(v)), []);
  const script = normalizeEpisode(longer(ep.script, 'v'));
  const durations = Object.fromEntries(episodeLines(script).map((l, i) => [l.id, 3 + (i % 4)]));
  const sb = buildEpisodeStoryboard(script, durations);
  sb.voice.forEach((v, i) => { assert.equal(v.dur, durations[v.id]); if (i) assert.ok(v.start >= sb.voice[i - 1].start + sb.voice[i - 1].dur); });
  assert.equal(sb.beats.at(-1).end, sb.totalSec);
  assert.equal(episodeProblem(script), '');
  assert.match(episodeProblem({ ...script, cta: { ...script.cta, say: script.open.say } }), /完全相同/);
});
