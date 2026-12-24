import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import { FILMS, publishFilms } from '../factory-cloud/src/studio-results.fixture.js';
import { handlePsychologyStudio } from '../factory-cloud/src/psychology-studio.js';
import { publicSidebarModules } from '../factory-cloud/src/sidebar.js';
import { pageFileFor } from '../factory-cloud/src/pages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const chrome = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.html': 'text/html' };

test('the ranking page explains itself without data and ranks published films', { skip: !chrome }, async (t) => {
  const setup = await fixture(t), { env, sqlite } = setup, errors = [];
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const server = http.createServer(async (req, res) => {
    const url = new URL('http://127.0.0.1:' + server.address().port + req.url), file = path.join(root, pageFileFor(url.pathname) || url.pathname.slice(1));
    const response = url.pathname === '/api/auth/me' ? Response.json({ user, home: '/', sidebarModules: publicSidebarModules() })
      : url.pathname.startsWith('/api/psychology-studio') ? await handlePsychologyStudio(new Request(url), env, url, { user })
        : url.pathname.startsWith('/api/') ? Response.json({})
          : fs.existsSync(file) && fs.statSync(file).isFile() ? new Response(fs.readFileSync(file), { headers: { 'content-type': TYPES[path.extname(file)] || 'text/plain' } }) : new Response('', { status: 404 });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const puppeteer = (await import('puppeteer-core')).default;
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(error.message));
  const has = (text) => page.waitForFunction((value) => document.body.innerText.includes(value), { timeout: 8000 }, text);
  const open = () => page.goto(`http://127.0.0.1:${server.address().port}/psychology-studio-results`);
  await open();
  await has('还没有发布过模板成片');
  await publishFilms(setup, FILMS);
  await open();
  await has('未满 48 小时');
  const names = () => page.$$eval('.lb-table:first-of-type tbody tr', (rows) => rows.map((row) => row.innerText.replace(/\s+/g, ' ')));
  assert.match((await names())[0], /^1 13 · .*加量/);
  assert.match((await names())[1], /停掉/);
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'results.png') });
  await page.click('[data-tab=openingKind]');
  await has('假设场景（If / When）');
  assert.match(page.url(), /by=openingKind/);
  await page.select('#lbActions select', '7');
  await page.waitForFunction(() => location.search.includes('days=7'));
  assert.ok(await page.$('.side-tabs a[href="/psychology-studio-results"]'), 'the page is in the menu');
  assert.deepEqual(errors, []);
});
