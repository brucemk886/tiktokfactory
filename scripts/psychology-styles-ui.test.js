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
import { STUDIO_STYLES } from '../studio-engine/styles/registry.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const chrome = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const TEXTS = ['There are seven types of intelligence, and most people only know one of them.', 'He pulls away when you get close. She waits by the phone every single night.'];

test('one text is ordered in several styles on the page', { skip: !chrome }, async (t) => {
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
        response = fs.existsSync(file) && fs.statSync(file).isFile() ? new Response(fs.readFileSync(file), { headers: { 'content-type': { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(file)] || 'text/html' } }) : new Response('', { status: 404 });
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

  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage(), shots = process.env.UI_SHOTS;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: shots ? 2 : 1 });
  const shot = async (name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png') }); } };
  const open = async (address, text) => { await page.goto(origin + address); await page.waitForFunction((want) => document.querySelector('#lbList').innerText.includes(want), {}, text); };
  const says = (selector, text) => page.waitForFunction((q, want) => document.querySelector(q)?.innerText.includes(want), {}, selector, text);

  await open('/psychology-studio-scripts', 'Pulling away');
  assert.equal(await page.$('[data-do=styles]'), null, 'nothing is offered while the styles are being made');
  for (const style of STUDIO_STYLES) { const was = style.ready; style.ready = true; t.after(() => { style.ready = was; }); }

  await open('/psychology-studio-templates?ratio=styles', '彩色胖小人');
  await page.click('[data-channel=chubby-crew] [data-channel-edit]');
  await page.type('dialog [name=account]', '@mindfacts');
  await page.click('dialog [data-submit]');
  await says('[data-channel=chubby-crew]', '@mindfacts');
  await shot('账号画风');

  await open('/psychology-studio-scripts', 'Pulling away');
  await page.click(`[data-id="${ids[0]}"] [data-do=styles]`);
  await says('dialog [data-sum]', '将出 3 条视频');
  assert.equal(await page.$eval('dialog [data-style=duo-drama] option[value=original]', (el) => el.disabled), true, 'this text has no soundtrack');
  await page.click('dialog [data-style=sketch-notes] [name=style]');
  await says('dialog [data-sum]', '将出 2 条视频');
  await shot('多画风出片');
  await page.click('dialog [data-submit]');
  await says('#lbStatus', '已提交 2 条视频');

  for (const box of await page.$$('[data-pick]')) await box.click();
  await page.click('[data-batch=styles]');
  await says('dialog [data-sum]', '2 条文案 × 3 套画风，将出 4 条视频（2 条已出过，会跳过）');
  await page.click('dialog [name=again]');
  await says('dialog [data-sum]', '将出 6 条视频。');
  await page.click('dialog [data-close]');

  await open('/psychology-studio-films', '彩色胖小人');
  await says('#lbList', '双人剧情');
  await shot('出片记录');
  assert.deepEqual(errors, []);
});
