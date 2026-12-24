import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from '../factory-cloud/src/psychology-studio.js';
import { publicSidebarModules } from '../factory-cloud/src/sidebar.js';
import { STUDIO_TEMPLATES } from '../studio-engine/registry.js';
import { pageFileFor } from '../factory-cloud/src/pages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const chrome = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const NARRATION = 'He pulls away. She waits for him.';
const BOARD = { cast: { boy: {} }, shots: [{ say: 'He pulls away.', cast: [{ who: 'boy', do: [['@pulls', '> sad']] }] }, { say: 'She waits for him.' }] };

test('daily finds, copy and templates work together in the browser', { skip: !chrome }, async (t) => {
  const { env, sqlite } = await fixture(t), errors = [];
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  env.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify(BOARD) } }] });
  const server = http.createServer(async (req, res) => {
    const address = 'http://127.0.0.1:' + server.address().port, url = new URL(address + req.url);
    let response;
    try {
      if (url.pathname === '/api/auth/me') response = Response.json({ user, home: '/', sidebarModules: publicSidebarModules() });
      else if (url.pathname.startsWith('/api/psychology-studio')) {
        const parts = [];
        for await (const part of req) parts.push(part);
        response = await handlePsychologyStudio(new Request(url, { method: req.method, headers: req.headers, ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), env, url, { user });
      } else if (url.pathname.startsWith('/api/')) response = Response.json({});
      else {
        const file = path.join(root, pageFileFor(url.pathname) || url.pathname.slice(1));
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) response = new Response('', { status: 404 });
        else response = new Response(fs.readFileSync(file), { headers: { 'content-type': file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' } });
      }
    } catch (error) { response = Response.json({ error: error.message }, { status: error.statusCode || 500 }); }
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const find = (id, more) => ({ externalId: id, videoUrl: 'https://www.tiktok.com/@x/video/' + id, title: 'Hit ' + id, accountName: 'x', playCount: 1230000, likeCount: 45600, commentCount: 789, shareCount: 3210, publishedAt: new Date(2026, 11, 20, 9, 30).getTime(), durationSec: 40, language: 'en', transcript: NARRATION, reason: '一天破百万', ...more });
  const finds = new URL(origin + '/api/psychology-studio/library/finds');
  await handlePsychologyStudio(new Request(finds, { method: 'POST', body: JSON.stringify({ items: [find('1', { likeCount: 90000, template: 'stickman-story' }), find('2', { playCount: 2500000, style: { key: 'paper-cutout', name: '剪纸小人', reason: '模板库里没有剪纸画风' } })] }) }), env, finds, { user });

  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1000 });
  const shots = process.env.UI_SHOTS;
  const shot = async (name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png') }); } };
  const open = async (url, text) => { await page.goto(origin + url); await has(text); };
  const has = (text) => page.waitForFunction((value) => document.querySelector('main').innerText.includes(value), { timeout: 8000 }, text);
  // Found and clicked in one step, because the list may be drawn again in between.
  const press = (selector) => page.evaluate((q) => { const el = document.querySelector(q); if (!el) throw new Error('nothing to press: ' + q); el.click(); }, selector);

  await open('/psychology-studio-daily', '剪纸小人');
  assert.equal(await page.$eval('.lb-count', (el) => el.textContent), '1');
  await has('上次更新');
  await has('2026-12-20');
  await shot('daily');
  await press('[data-decide=import]');
  await has('已进入待制作');
  await has('没有等你确认的新画风');

  await open('/psychology-studio-templates', '1 · 火柴人剧情');
  await has('等待制作的新画风');
  assert.equal(await page.$$eval('.lb-card', (cards) => cards.filter((card) => card.innerText.includes('选文案出片')).length), 7);
  await shot('templates');
  await press('[data-tab="16:9"]');
  await has('横版待做');
  assert.equal(await page.$$eval('.lb-card', (cards) => cards.filter((card) => card.innerText.includes('可出片')).length), 1);
  await shot('templates-wide');

  await open('/psychology-studio-scripts', 'Hit 1');
  assert.deepEqual(await page.$$eval('.lb-words strong', (heads) => heads.map((el) => el.textContent)), ['Hit 2', 'Hit 1'], 'the most played hit comes first');
  await has('250 万');
  await has('日均播放');
  assert.equal(await page.$$eval('.lb-date b', (marks) => marks.length), 2, 'both were found today');
  await press('[data-sort=found]');
  await page.waitForSelector('[data-sort=found].is-on');
  await press('[data-sort=plays]');
  await page.waitForSelector('[data-sort=plays].is-on');
  await shot('copy');
  await press('[data-tab=long]');
  await has('还没有长视频文案');
  await press('[data-tab=short]');
  await has('Hit 1');
  const titles = (expected) => page.waitForFunction((want) => JSON.stringify([...document.querySelectorAll('.lb-words strong')].map((el) => el.textContent)) === want, { timeout: 8000 }, JSON.stringify(expected));
  await page.select('[data-filter=plays]', '2000000');
  await titles(['Hit 2']);
  assert.equal(new URL(page.url()).searchParams.get('plays'), '2000000');
  await page.reload();
  await titles(['Hit 2']);
  await page.select('[data-filter=template]', 'stickman-story');
  await has('没有符合条件的文案');
  await press('[data-reset]');
  await titles(['Hit 2', 'Hit 1']);
  await press('[data-sort=likes]');
  await titles(['Hit 1', 'Hit 2']);
  await press('.lb-item [data-do=view]');
  await page.waitForSelector('dialog.lb-detail');
  await shot('detail');
  await press('dialog [data-close]');
  assert.deepEqual(await page.$$eval('.side-tabs a[href^="/psychology-studio"]', (links) => links.map((a) => a.textContent.trim())), ['爆款监控', '视频文案', '视频模板', '效果排名', '选题库']);
  await press('[data-new]');
  await page.type('dialog [name=title]', 'A new one');
  await page.type('dialog [name=narration]', NARRATION);
  assert.equal(await page.$eval('dialog [name=file]', (el) => el.offsetParent === null), true, 'a file is only asked for with original audio');
  await shot('new');
  await press('dialog [data-submit]');
  await has('A new one');
  await press('.lb-item [data-do=film]');
  await page.waitForSelector('dialog [value="16:9"]');
  await shot('film');
  await press('dialog [value="16:9"]');
  await press('dialog [data-submit]');
  await has('已排队 2 条视频');
  await has('出片电脑没有在线');
  await has('排队中');
  await shot('scripts');
  assert.equal(await page.evaluate(() => document.body.innerText.includes('分镜')), false);

  // A remix is asked for on the page, written elsewhere, and then offered as a version when filming.
  const api = async (sub, body) => { const url = new URL(origin + '/api/psychology-studio/library' + sub); return (await handlePsychologyStudio(new Request(url, { method: 'POST', body: JSON.stringify(body) }), env, url, { user })).json(); };
  const on = (title, selector) => page.evaluate((name, inner) => [...document.querySelectorAll('.lb-item')].find((row) => row.querySelector('strong').textContent === name).querySelector(inner).click(), title, selector);
  await on('Hit 1', '[data-do=remix]');
  await shot('remix');
  await press('dialog [data-submit]');
  await has('二创等 AI 领取');
  const { remix } = await api('/remixes/claim', { writer: 'gpt' });
  await api(`/remixes/${remix.id}/finish`, { writer: 'gpt', items: [{ title: 'Fresh take', narration: 'One quiet evening her questions simply ended. No anger, no speeches, only peace. That silence cost you everything.' }] });
  await open('/psychology-studio-scripts', '有 1 条二创');
  await shot('remixed');
  await on('Hit 1', '[data-do=film]');
  await page.waitForSelector('dialog [data-version="16:9"]');
  const chosen = (ratio) => page.$eval(`dialog [data-version="${ratio}"]`, (el) => el.selectedOptions[0].textContent);
  assert.match(await chosen('9:16'), /^原版/);
  assert.equal(await chosen('16:9'), '二创：Fresh take');
  await shot('versions');
  await press('dialog [data-close]');
  await press('[data-remixes]');
  await titles(['Fresh take']);
  await has('二创，来自《Hit 1》');
  for (let i = 0; i < 9; i += 1) { const url = new URL(origin + '/api/psychology-studio/library/scripts'); await handlePsychologyStudio(new Request(url, { method: 'POST', body: JSON.stringify({ title: 'Extra ' + i, narration: NARRATION }) }), env, url, { user }); }
  await open('/psychology-studio-scripts', '共 13 条');
  assert.equal(await page.$$eval('.lb-item', (rows) => rows.length), 10);
  await shot('page');
  STUDIO_TEMPLATES[0].casts = [{ id: 'red', name: '红衣情侣' }, { id: 'office', name: '上班族' }];
  t.after(() => { delete STUDIO_TEMPLATES[0].casts; });
  await page.reload();
  await has('Extra 8');
  await on('Extra 8', '[data-do=film]');
  await page.waitForSelector('dialog [name=writer]');
  await page.waitForSelector('dialog [name=look] [value=office]');
  await page.select('dialog [name=look]', 'office');
  await page.select('dialog [name=writer]', 'wait');
  assert.equal(await page.$eval('dialog [data-guide]', (el) => el.offsetParent !== null), true);
  await shot('waiting-dialog');
  await press('dialog [data-submit]');
  await has('等 AI 写画面，写好后自动出片');
  const { task } = await api('/board-tasks/claim', {});
  await open('/psychology-studio-scripts', 'AI 在写画面');
  assert.equal((await api(`/board-tasks/${task.id}/finish`, { board: BOARD })).created.length, 1);
  assert.equal(JSON.parse(sqlite.prepare('SELECT spec_json FROM psychology_studio_renders ORDER BY rowid DESC LIMIT 1').get().spec_json).look, 'office');
  await open('/psychology-studio-scripts', '排队中');
  await press('.lb-pager [data-page="2"]');
  await page.waitForFunction(() => document.querySelectorAll('.lb-item').length === 3);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);

  // Every page can remove things, one by one and together.
  await page.evaluate(() => [...document.querySelectorAll('.lb-item')].slice(0, 2).forEach((row) => row.querySelector('[data-pick]').click()));
  await shot('remove-copy');
  await press('[data-batch=remove]');
  await shot('remove-copy-dialog');
  await press('dialog [data-submit]');
  await has('已删除 2 条文案');
  await open('/psychology-studio-daily', 'Hit 2');
  await press('[data-hits-all]');
  await has('已选 2 条');
  await shot('remove-hits');
  await press('[data-hits-all]');
  await press('[data-hit="2"] [data-remove-hit]');
  await press('dialog [name=scripts]');
  await shot('remove-hit-dialog');
  await press('dialog [data-submit]');
  await has('已删除 1 条爆款和 1 条文案');
  assert.equal(await page.$('[data-hit="2"]'), null);
  await open('/psychology-studio-templates', '等待制作的新画风');
  await press('[data-hide=stickman-story]');
  await shot('remove-template-dialog');
  await press('dialog [data-submit]');
  await has('已删除的模板');
  await shot('remove-template');
  await press('[data-restore=stickman-story]');
  await has('模板已恢复');
  await press('[data-drop-style]');
  await press('dialog [data-submit]');
  await has('画风已删除');

  // The topic bank still opens now that the old quiz templates are gone.
  await open('/psychology-studio', '选题');
  await page.waitForSelector('.ps-topic-card');
  page.on('dialog', (box) => box.accept());
  const cards = () => page.$$eval('.ps-topic-card', (list) => list.length), total = await cards();
  await page.evaluate(() => [...document.querySelectorAll('[data-drop]')].slice(0, 2).forEach((box) => box.click()));
  await has('批量删除 2 道');
  await shot('topics');
  await press('#psDrop');
  await page.waitForFunction((left) => document.querySelectorAll('.ps-topic-card').length === left, {}, total - 2);
  assert.deepEqual(errors, []);
});
