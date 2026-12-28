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
const chrome = [process.env.CHROME_PATH, 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.html': 'text/html' };

test('desktop ranking, review, saved plans and cancelling duplicate production', { skip: !chrome }, async (t) => {
  const setup = await fixture(t), { env, sqlite } = setup, errors = [];
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const server = http.createServer(async (req, res) => {
    const url = new URL('http://127.0.0.1:' + server.address().port + req.url), file = path.join(root, pageFileFor(url.pathname) || url.pathname.slice(1));
    const response = url.pathname === '/api/auth/me' ? Response.json({ user, home: '/', sidebarModules: publicSidebarModules() })
      : url.pathname.startsWith('/api/psychology-video-hits/ready/media/') ? new Response('video-data',{headers:{'content-type':'video/mp4'}})
      : url.pathname.startsWith('/api/psychology-studio') ? await handlePsychologyStudio(new Request(url, { method: req.method, ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}) }), env, url, { user })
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
  await page.evaluateOnNewDocument(() => localStorage.setItem('studio-old', '1')); // Saved plans belong to the old templates.
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(error.message));
  const has = (text) => page.waitForFunction((value) => document.body.innerText.includes(value), { timeout: 8000 }, text);
  const open = () => page.goto(`http://127.0.0.1:${server.address().port}/psychology-studio-results`);
  await open();
  await has('当前时间范围内没有发布记录');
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
  const studio = (pageName) => page.goto(`http://127.0.0.1:${server.address().port}/psychology-studio-${pageName}`);
  sqlite.exec("UPDATE psychology_studio_renders SET video_asset_id='clip-'||id");
  await studio('films?state=pending');
  await has('审核通过');
  assert.equal(await page.$('[data-qc],[data-redo],[data-revise],[data-review=rejected],[data-tab=rejected],.lb-steps'), null);
  await page.evaluate(()=>{
    window.saved = [];
    window.showDirectoryPicker = async()=>({
      async getFileHandle(name,options) {
        if(!options?.create) throw new DOMException('missing','NotFoundError');
        return {createWritable: async()=>new WritableStream({write(data){window.saved.push([name,new TextDecoder().decode(data)]);}})};
      }
    });
  });
  await page.click('#allFilms');
  assert.ok(await page.$$eval('[data-film-pick]',els=>els.length>2 && els.every(el=>el.checked)));
  await page.click('[data-film-batch=clear]');
  await page.evaluate(()=>[...document.querySelectorAll('[data-film-pick]')].slice(0,2).forEach(el=>el.click()));
  await has('已选 2 条');
  await page.click('[data-film-batch=previewUrl]');
  await has('已保存 2 个视频');
  const saved=await page.evaluate(()=>window.saved);
  assert.equal(new Set(saved.map(row=>row[0])).size,2);
  assert.ok(saved.every(([name,data])=>name.endsWith('_成片.mp4') && data==='video-data'));
  await page.click('[data-film-batch=delete]');
  await has('将永久删除 2 条成片');
  await page.click('dialog[open] [data-close]');
  await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  await page.click('[data-film-batch=clear]');
  await page.click('[data-review=approved]');
  await has('审核已更新');
  await page.click('[data-tab=approved]');
  await has('撤销审核');
  await page.click('[data-delete-film]');
  await has('成片文件将永久删除');
  await page.click('dialog [data-close]');
  await page.waitForSelector('dialog',{hidden:true});
  sqlite.exec("UPDATE psychology_studio_renders SET status='failed' WHERE id IN ('psf-0','psf-1')");
  await studio('films?state=failed');
  await has('删除记录');
  await page.click('#allFilms');
  await page.click('[data-film-batch=delete]');
  await has('确定删除选中的 2 条记录');
  await page.click('dialog[open] [data-submit]');
  await has('已删除 2 条记录');
  await has('这里没有记录');
  assert.equal(sqlite.prepare('SELECT count(*) n FROM studio_removed_failures').get().n,2);
  await studio('scripts');
  await page.click('[data-tab=priority]');
  await has('按日均播放和互动加权排序');
  assert.ok(await page.$('[data-tab=priority][aria-pressed=true]'));
  assert.equal(await page.$('#lbActions a'), null);
  await page.waitForSelector('[data-reset]:not([hidden])');
  await page.click('[data-reset]');
  await page.waitForSelector('[data-pick]', {timeout: 2000}).catch(async () => assert.fail(JSON.stringify([errors, await page.evaluate(() => document.body.innerText.slice(-500))])));
  await page.click('[data-pick]');
  await page.click('[data-batch=film]');
  await page.waitForSelector('[data-plan]', { timeout: 5000 });
  await page.click('[name=sound][value=remix]');
  page.once('dialog', (d) => d.accept('Test plan'));
  await page.click('[data-save-plan]');
  await has('已保存到当前账号');
  await page.click('dialog [data-close]');
  await page.click('[data-tab=plans]');
  await has('Test plan');
  assert.ok(await page.$('[data-tab=plans][aria-pressed=true]'));
  await page.click('[data-use]');
  await has('已选方案');
  await page.waitForSelector('[data-pick]', {timeout: 3000});
  await page.click('[data-pick]');
  await page.click('[data-batch=film]');
  await has('已套用方案');
  let warning = '';
  page.once('dialog', (d) => { warning = d.message(); return d.dismiss(); });
  await page.click('[data-submit]');
  await has('已取消，可以调整设置');
  assert.match(warning, /原文已有制作记录/);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM psychology_studio_remixes').get().n, 0);
  assert.deepEqual(errors, []);
});
