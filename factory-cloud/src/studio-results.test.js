import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from './psychology-studio.js';
import { executeFactoryInput } from './factory-api.js';
import { FILMS, publishFilms, strong, weak } from './studio-results.fixture.js';
import { openingKind, openingOf } from './studio-results.js';

const ADMIN = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
test('published films are ranked by template, opening and characters', async (t) => {
  const setup = await fixture(t), { env, sqlite } = setup;
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(ADMIN.sidebarModules));
  await publishFilms(setup, FILMS);
  const read = async (query = '') => { const url = new URL('https://factory.test/api/psychology-studio/library/results' + query); return (await handlePsychologyStudio(new Request(url), env, url, { user: ADMIN })).json(); };
  const data = await read();
  assert.deepEqual(data.counts, { made: 13, published: 12, synced: 11, comparable: 10 });
  const [first, second] = data.rankings.template;
  assert.deepEqual([first.id, first.published, first.comparable, first.medianViews, first.advice], ['dating-you', 6, 5, 5000, 'grow']);
  assert.ok(Math.abs(first.retention3 - 0.7) < 1e-9 && Math.abs(first.completion - 0.4) < 1e-9 && first.shareRate === 0.02);
  assert.deepEqual([second.id, second.advice, second.comparable], ['stickman-story', 'stop', 5]);
  assert.deepEqual(data.rankings.openingKind.map((row) => row.id), ['scene', 'story']);
  assert.deepEqual(data.rankings.combo.map((row) => row.id), ['dating-you/scene', 'stickman-story/story']);
  assert.equal(data.rankings.look[0].id, 'dating-you/x1');
  assert.match(data.rankings.look[1].name, /未记录角色/);
  assert.equal(data.films.find((film) => film.id === 'psf-11').views, null, 'missing numbers stay missing');
  assert.equal(data.films.find((film) => film.id === 'psf-12').state, 'pending');
  assert.equal(data.films.some((film) => film.id === 'psf-13'), false, 'films of others stay out');
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM official_accounts_latest WHERE account_key='tiktok:stranger'").get().n, 0, 'accounts that published no film are still not synced');
  assert.equal(first.best.url, 'https://www.tiktok.com/@solo/video/7000');
  assert.equal((await read('?days=7')).counts.comparable, 10);
  await assert.rejects(read('?days=5'), /days/);
  const viaApi = await (await executeFactoryInput(env, ADMIN, { module: 'psychology', action: 'studio.results.list', params: { query: { days: 'all' } } }, 'https://factory.test')).json();
  assert.equal(viaApi.rankings.template.length, 2);
});

test('current styles use the opening saved at render time', async (t) => {
  const setup = await fixture(t);
  await publishFilms(setup, [{ ...strong, template: 'chubby-crew', spec: { opening: 'If you feel tired.' }, text: 'Edited later.' }]);
  const url = new URL('https://factory.test/api/psychology-studio/library/results');
  const data = await (await handlePsychologyStudio(new Request(url), setup.env, url, { user: ADMIN })).json();
  assert.match(data.rankings.template[0].name, /彩色胖小人/);
  assert.equal(data.films[0].opening, 'If you feel tired.');
  assert.equal(data.rankings.combo[0].id, 'chubby-crew/scene');
});

test('few films give no advice', async (t) => {
  const setup = await fixture(t);
  setup.sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(ADMIN.sidebarModules));
  await publishFilms(setup, [strong, weak]);
  const url = new URL('https://factory.test/api/psychology-studio/library/results');
  const data = await (await handlePsychologyStudio(new Request(url), setup.env, url, { user: ADMIN })).json();
  assert.deepEqual(data.rankings.template.map((row) => row.advice), ['more', 'more']);
});

test('openings are cut and sorted by plain rules', () => {
  assert.equal(openingOf('Mr. Right is gone? Yes.').length > 0, true);
  assert.equal(openingOf('He waits 2.5 days. Then no.'), 'He waits 2.5 days.');
  for (const [text, kind] of [['Why does he leave?', 'question'], ['When a man goes quiet, watch him.', 'scene'], ['3 signs he misses you.', 'list'], ['Here are five quiet habits of strong people.', 'list'], ['Stop texting him first.', 'stop'],
    ['Psychology says silence is an answer.', 'fact'], ['You were never too much.', 'person'], ['He pulls away.', 'story'], ['Two people meet.', 'story']]) assert.equal(openingKind(text), kind, text);
  assert.equal(openingKind('¿Por qué?', 'es'), 'other');
});
