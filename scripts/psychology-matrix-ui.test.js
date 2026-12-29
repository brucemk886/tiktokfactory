import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixture } from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import { handlePsychologyStudio } from '../factory-cloud/src/psychology-studio.js';
import { publicSidebarModules } from '../factory-cloud/src/sidebar.js';
import { pageFileFor } from '../factory-cloud/src/pages.js';

const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.join(home, 'public');
const chrome = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-studio', 'psychology-video-hits'] };
const HITS = [['Why people who swear are smarter', 72, 4200000], ['The seven types of intelligence', 98, 3100000], ['When they suddenly go cold', 65, 2600000], ['The coworker you should watch', 141, 1900000], ['Why you overthink at night', 83, 1500000], ['Eyes never lie', 76, 1200000], ['Your favourite colour says this', 48, 5400000]];

test('the owner runs the account matrix', { skip: !chrome }, async (t) => {
  const { env, sqlite } = await fixture(t), errors = [], shots = process.env.UI_SHOTS;
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const handle = (request, url) => handlePsychologyStudio(request, env, url, { user });
  const server = http.createServer(async (req, res) => {
    const url = new URL('http://127.0.0.1:' + server.address().port + req.url);
    let response;
    try {
      if (url.pathname === '/api/auth/me') response = Response.json({ user, home: '/', sidebarModules: publicSidebarModules() });
      else if (url.pathname === '/api/official-tiktok/publish-accounts') response = Response.json({ accounts: Array.from({ length: 12 }, (_, i) => ({ connectionId: `c${i + 1}`, username: `demo_account_${String(i + 1).padStart(2, '0')}` })) });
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
  sqlite.prepare("INSERT INTO psychology_studio_media(id,owner_id,file_name,content_type,size,digest,r2_key,created_at) VALUES('m1',?,'a.mp4','video/mp4',1,'','k',1)").run(user.id);
  for (const [i, [title, seconds, plays]] of HITS.entries()) {
    const narration = `${title}, and hardly anybody knows the reason. It begins with one small habit.`, words = narration.split(' '), { id } = await api('/scripts', { title, narration });
    sqlite.prepare("UPDATE psychology_studio_scripts SET media_id='m1',audio_mode='original',source_ref=?,words_json=? WHERE id=?").run(`find:h${i}`, JSON.stringify(words.map((text, n) => ({ text, start: seconds * n / words.length, end: seconds * (n + 1) / words.length }))), id);
    sqlite.prepare("INSERT INTO psychology_studio_finds(owner_id,external_id,script_id,video_url,stats_json,created_at,updated_at) VALUES(?,?,?,?,?,1,1)").run(user.id, `h${i}`, id, `https://www.tiktok.com/@a/video/${i}`, JSON.stringify({ playCount: plays }));
  }

  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: shots ? 2 : 1 });
  const shot = async (name, full = false) => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await page.evaluate(() => Promise.all([...document.images].map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); }))); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: full }); };
  const says = (selector, text) => page.waitForFunction((q, want) => document.querySelector(q)?.innerText.includes(want), {}, selector, text);
  const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'));
  const click = (selector) => page.$eval(selector, (el) => el.click());

  // Accounts are added from the connected ones or by name, and are empty until the owner gives them a look.
  await page.goto(origin + '/psychology-studio-accounts');
  await says('#lbList', '还没有账号');
  await click('[data-add]');
  await says('dialog .mx-check', 'demo_account_12');
  await page.evaluate(() => [...document.querySelectorAll('dialog [name=tt]')].slice(0, 9).forEach((el) => el.click()));
  await page.type('dialog [name=names]', '手动加的号');
  await shot('1_添加账号');
  await click('dialog [data-submit]');
  await says('#lbStatus', '已添加 10 个账号');
  assert.equal((await page.$$('[data-account]')).length, 10);
  assert.ok(await page.$('.side-tabs a[href="/psychology-studio-accounts"][aria-current=page]'), 'the page is in the menu');

  // The owner makes a set of characters.
  await page.goto(origin + '/psychology-studio-styles');
  await says('#lbList', '黑底火柴人');
  await click('[data-style=stick-stage] [data-cast=""]');
  await page.type('dialog [data-name]', '示例角色组');
  await page.select('dialog [name="he.wear"]', 'suit');
  await page.select('dialog [name="she.hair"]', 'bob');
  await page.$eval('dialog [name="he.wearFill"]', (el) => { el.value = '#3b6fd8'; });
  await page.$eval('dialog [name="world.wall"]', (el) => { el.value = '#ffffff'; });
  await click('dialog [data-submit]');
  await says('dialog .wf-note', '背景颜色太亮');
  await page.$eval('dialog [name="world.wall"]', (el) => { el.value = '#101830'; });
  await click('dialog [data-submit]');
  await closed();
  await says('[data-style=stick-stage]', '示例角色组');
  const cast = sqlite.prepare('SELECT * FROM studio_casts').get(), look = JSON.parse(cast.look_json);
  assert.deepEqual([look['he.wear'], look['he.wearFill'], look['she.hair'], cast.preview_state], ['suit', '#3B6FD8', 'bob', 'waiting']);
  if (shots) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cast-'));
    fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify({ look }));
    const run = spawnSync('python3', [path.join(home, 'studio-engine/drawn/play.py'), 'preview', dir, '--style', path.join(home, 'studio-engine/styles/stick-stage')], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    sqlite.prepare("UPDATE studio_casts SET preview=?,preview_state='done'").run('data:image/webp;base64,' + fs.readFileSync(path.join(dir, 'preview.webp')).toString('base64'));
  }
  await click('[data-style=color-personality] [data-open]');
  await says('[data-style=color-personality]', '可用');
  await click('[data-wish=""]');
  await page.type('dialog [name=name]', '示例：黏土小人');
  await page.type('dialog [name=url]', 'https://www.tiktok.com/@example/video/1');
  await page.type('dialog [name=note]', '喜欢手工质感，动作要慢一点');
  await click('dialog [data-submit]');
  await says('.mx-wish', '黏土小人');
  await page.reload();
  await says('[data-style=stick-stage]', '示例角色组');
  await shot('4_视频画风', true);
  await click(`[data-cast="${cast.id}"]`);
  await shot('5_修改角色组');

  // Every account gets its look by hand.
  await page.goto(origin + '/psychology-studio-accounts');
  await says('#lbList', 'demo_account_09');
  const dress = async (n, style, theme, pick) => {
    await page.evaluate((i) => document.querySelectorAll('[data-account]')[i].click(), n);
    await click(`dialog [name=style][value="${style}"]`);
    if (pick) await click(`dialog [name=cast][value="${pick}"]`);
    await page.type('dialog [name=theme]', theme);
    if (n === 1) await shot('2_给账号选样子');
    await click('dialog [data-submit]');
    await closed();
    await page.waitForFunction((i, want) => document.querySelectorAll('[data-account]')[i].innerText.includes(want), {}, n, theme);
  };
  await dress(0, 'stick-stage', '恋爱');
  await dress(1, 'stick-stage', '职场人性', cast.id);
  await dress(2, 'chubby-crew', '智商性格');
  await dress(3, 'color-personality', '性格', 'fruit');
  assert.deepEqual(sqlite.prepare("SELECT style,cast_id FROM studio_accounts WHERE style<>'' ORDER BY position").all().map((row) => [row.style, row.cast_id]), [['stick-stage', ''], ['stick-stage', cast.id], ['chubby-crew', ''], ['color-personality', 'fruit']]);
  await shot('1_我的账号');

  // The owner picks what each account shows.
  await click('[data-tab=plan]');
  assert.equal(await page.$eval('[data-order]', (el) => el.disabled), true);
  const pick = async (account, slot, title) => {
    await page.evaluate((i, n) => document.querySelectorAll('.mx-row')[i].querySelectorAll('.mx-slot')[n].click(), account, slot);
    await says('dialog .mx-list', title);
    await page.evaluate((want) => [...document.querySelectorAll('dialog [data-sound]')].find((el) => el.innerText.includes(want)).click(), title);
    await closed();
    await page.waitForFunction((i, n, want) => document.querySelectorAll('.mx-row')[i].querySelectorAll('.mx-slot')[n].innerText.includes(want), {}, account, slot, title);
  };
  await pick(0, 0, 'When they suddenly go cold');
  await pick(0, 1, 'Eyes never lie');
  await pick(2, 0, 'Why people who swear');
  await pick(3, 0, 'Why people who swear');
  await says('.mx-board', '也发这条，建议至少隔 3 天');
  await page.evaluate(() => document.querySelectorAll('.mx-row')[1].querySelectorAll('.mx-slot')[0].click());
  await says('dialog .mx-list', '用同一款画风，已经排了这条原声');
  await says('dialog .mx-list', '不到 1 分钟');
  assert.equal(await page.$$eval('dialog [data-sound]:disabled', (els) => els.length), 3);
  await shot('3_挑原声');
  await page.evaluate(() => [...document.querySelectorAll('dialog [data-sound]')].find((el) => el.innerText.includes('coworker')).click());
  await closed();
  await says('.mx-board', 'The coworker you should watch');
  await shot('3_排内容');
  await click('[data-order]');
  await says('dialog.wf-dialog', '给 4 个账号出 5 条');
  await click('dialog [data-submit]');
  await says('#lbStatus', '已提交 5 条');
  await says('.mx-board', '排队等画');

  // The same from the list of hits.
  await page.goto(origin + '/psychology-studio-scripts');
  await says('#lbList', 'Why you overthink at night');
  await page.evaluate(() => [...document.querySelectorAll('[data-id]')].find((el) => el.innerText.includes('Why you overthink')).querySelector('[data-do=plan]').click());
  await says('dialog .lb-takers', '还没选画风');
  await page.evaluate(() => document.querySelectorAll('dialog [name=taker]')[2].click());
  await shot('6_从爆款给账号');
  await click('dialog [data-submit]');
  await says('#lbStatus', '已给 1 个账号排上');
  await page.goto(origin + '/psychology-studio-templates?roles=color-personality');
  await says('#lbList', '水果小人');
  assert.deepEqual(errors, []);
});
