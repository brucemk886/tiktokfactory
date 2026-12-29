import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from '../factory-cloud/src/psychology-studio.js';
import { publicSidebarModules } from '../factory-cloud/src/sidebar.js';
import { pageFileFor } from '../factory-cloud/src/pages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const chrome = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const TEXTS = ['There are seven types of intelligence, and most people only know one of them.', 'He pulls away when you get close. She waits by the phone every single night.'];

test('films are ordered with the original sound in a chosen style', { skip: !chrome }, async (t) => {
  const { env, sqlite } = await fixture(t), errors = [];
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const handle = (request, url) => handlePsychologyStudio(request, env, url, { user });
  const server = http.createServer(async (req, res) => {
    const url = new URL('http://127.0.0.1:' + server.address().port + req.url);
    let response;
    try {
      if (url.pathname === '/api/auth/me') response = Response.json({ user, home: '/', sidebarModules: publicSidebarModules() });
      else if (url.pathname.startsWith('/api/psychology-studio')) {
        const parts = [];
        for await (const part of req) parts.push(part);
        response = await handle(new Request(url, { method: req.method, headers: req.headers, ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), url);
      } else if (url.pathname.startsWith('/api/')) response = Response.json({});
      else {
        const file = path.join(root, pageFileFor(url.pathname) || url.pathname.slice(1));
        response = fs.existsSync(file) && fs.statSync(file).isFile() ? new Response(fs.readFileSync(file), { headers: { 'content-type': { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webp': 'image/webp' }[path.extname(file)] || 'text/html' } }) : new Response('', { status: 404 });
      }
    } catch (error) { response = Response.json({ error: error.message }, { status: error.statusCode || 500 }); }
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const api = async (sub, body) => { const url = new URL(origin + '/api/psychology-studio/library' + sub); return (await handle(new Request(url, body ? { method: 'POST', body: JSON.stringify(body) } : {}), url)).json(); };
  const ids = [];
  for (const [i, narration] of TEXTS.entries()) ids.push((await api('/scripts', { title: ['Seven types of intelligence', 'Pulling away'][i], narration })).id);

  // The first two have their original recording, the second of them lasts longer than two minutes. The third would need an AI voice.
  ids.push((await api('/scripts', { title: 'No recording', narration: TEXTS[1] })).id);
  sqlite.prepare("INSERT INTO psychology_studio_media(id,owner_id,file_name,content_type,size,digest,r2_key,created_at) VALUES('m1',?,'a.mp4','video/mp4',1,'','k',1)").run(user.id);
  for (const [i, pace] of [5, 10].entries()) sqlite.prepare("UPDATE psychology_studio_scripts SET media_id='m1',audio_mode='original',words_json=? WHERE id=?").run(JSON.stringify(TEXTS[i].split(' ').map((text, n) => ({ text, start: n * pace, end: n * pace + 1 }))), ids[i]);

  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage(), shots = process.env.UI_SHOTS;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: shots ? 2 : 1 });
  const shot = async (name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png') }); } };
  const open = async (address, text) => { await page.goto(origin + address); await page.waitForFunction((want) => document.querySelector('#lbList').innerText.includes(want), {}, text); };
  const says = (selector, text) => page.waitForFunction((q, want) => document.querySelector(q)?.innerText.includes(want), {}, selector, text);

  await open('/psychology-studio-templates', '彩色胖小人');
  await says('#lbList', '图解手绘');
  assert.equal(await page.$('[data-hide],[data-roles]'), null, 'the old templates are out of sight');
  await page.waitForFunction(() => { const all = [...document.querySelectorAll('.lb-sample video')]; return all.length === 6 && all.every((v) => !v.paused && v.muted && v.currentTime > 0); });
  assert.deepEqual(await page.$$eval('.lb-samples > *', (all) => all.map((el) => el.dataset.channel || el.textContent)), ['chubby-crew', 'duo-drama', 'sketch-notes', '火柴人3 款', 'stick-stage', 'stick-dolls', 'stick-wine']);
  await page.click('[data-channel=duo-drama] [data-play]');
  await page.waitForFunction(() => { const v = document.querySelector('.lb-player video'); return v && !v.muted && v.currentTime > 0; });
  await shot('示例播放');
  await page.click('.lb-player [data-close]');
  await page.$eval('[data-channel=stick-wine]', (el) => el.scrollIntoView({ block: 'end' }));
  await shot('火柴人');
  await page.click('[data-channel=chubby-crew] summary');
  await shot('视频画风_展开');
  await page.click('[data-channel=chubby-crew] [data-channel-edit]');
  await page.type('dialog [name=account]', '@mindfacts');
  await page.click('dialog [data-submit]');
  await page.waitForFunction(() => document.querySelector('[data-channel=chubby-crew]').textContent.includes('@mindfacts'));
  await shot('视频画风');

  await open('/psychology-studio-scripts', 'Pulling away');
  assert.equal(await page.$('[data-do=film],[data-do=remix],[data-tab=plans],[data-filter=template]'), null);
  await says(`[data-id="${ids[2]}"]`, '没用原声');
  assert.equal(await page.$eval('#lbTitle', el => el.textContent), '爆款视频');
  await shot('爆款视频');
  await page.click(`[data-id="${ids[0]}"] [data-do=styles]`);
  await says('dialog [data-sum]', '将出 1 条视频');
  assert.deepEqual(await page.$$eval('dialog [name=style]', (boxes) => boxes.map((box) => box.checked)), [true, false, false, false], 'only the styles that are open can be ordered');
  await says('dialog .lb-styles-pick', '火柴人');
  const shared = () => page.$eval('dialog [data-shared]', (el) => (el.hidden ? '' : el.textContent));
  assert.equal(await shared(), '');
  await page.click('dialog [data-style=duo-drama] [name=style]');
  assert.match(await shared(), /同一条原声/);
  await shot('出片提醒');
  await page.click('dialog [data-style=duo-drama] [name=style]');
  await shot('出片');
  await page.click('dialog [data-submit]');
  await says('#lbStatus', '已提交 1 条视频');

  // Text 1 is made in the first style, text 2 is long, text 3 has no recording.
  await page.evaluate(() => document.querySelectorAll('[data-pick]').forEach((box) => box.click())); // At once: the list may be drawn again in between.
  await page.click('[data-batch=styles]');
  await says('dialog [data-sum]', '将出 0 条视频，1 条已出过会跳过');
  await says('.wf-dialog', '有 1 条还不能出片');
  assert.equal(await page.$eval('dialog [data-submit]', (el) => el.disabled), true);
  assert.equal(await shared(), '');
  await page.click('dialog [name=long]');
  await says('dialog [data-sum]', '将出 1 条视频');
  await page.click('dialog [data-style=chubby-crew] [name=style]');
  await page.click('dialog [data-style=duo-drama] [name=style]');
  await says('dialog [data-sum]', '将出 2 条视频');
  assert.match(await shared(), /“彩色胖小人”已经用过其中一些原声/);
  await shot('批量出片');
  await page.click('dialog [data-submit]');
  await says('#lbStatus', '已提交 2 条视频');

  await open('/psychology-studio-films', '彩色胖小人');
  await says('#lbList', '双人剧情');
  await shot('出片记录');

  // The old ways come back with one address.
  await open('/psychology-studio-scripts?old=1', 'Pulling away');
  assert.ok(await page.$('[data-do=remix]'));
  await page.click(`[data-id="${ids[2]}"] [data-do=styles]`);
  await says('dialog [data-sum]', '将出 1 条视频');
  assert.equal(await page.$eval('dialog [data-style=chubby-crew] [name=sound]', (el) => el.value), 'remix', 'this text has no recording');
  await open('/psychology-studio-scripts?old=0', 'Pulling away');
  assert.equal(await page.$('[data-do=remix]'), null);
  assert.deepEqual(errors, []);
});
