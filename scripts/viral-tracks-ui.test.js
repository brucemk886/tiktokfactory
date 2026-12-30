import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import { handlePsychologyBenchmarks } from '../factory-cloud/src/psychology-benchmarks.js';
import { publicSidebarModules } from '../factory-cloud/src/sidebar.js';
import { pageFileFor } from '../factory-cloud/src/pages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const chrome = [process.env.CHROME_PATH, 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((file) => file && fs.existsSync(file));
const user = { id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-benchmarks', 'psychology-video-hits'] };
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.html': 'text/html' };

test('desktop viral track imports, filtering and safe links', { skip: !chrome }, async (t) => {
  const setup = await fixture(t), { env, sqlite } = setup, errors = [];
  sqlite.prepare('UPDATE factory_users SET sidebar_modules_json=?').run(JSON.stringify(user.sidebarModules));
  const server = http.createServer(async (req, res) => {
    const url = new URL('http://127.0.0.1:' + server.address().port + req.url), file = path.join(root, pageFileFor(url.pathname) || url.pathname.slice(1));
    const response = url.pathname === '/api/auth/me' ? Response.json({ user, home: '/', sidebarModules: publicSidebarModules() })
      : url.pathname.startsWith('/api/psychology-video-hits/ready/media/') ? new Response('video-data',{headers:{'content-type':'video/mp4'}})
      : url.pathname.startsWith('/api/psychology-benchmarks') ? await handlePsychologyBenchmarks(new Request(url, { method: req.method, ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}) }), env, url, { user })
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
  await page.setViewport({width:1440,height:900});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/psychology-benchmarks/viral');
  await page.waitForSelector('#upload:not([hidden])',{timeout:5000});
  await page.click('#upload');
  const sample = {asOf:'2026-12-29',tracks:['Learning','Sports'].map(name=>({name,accounts:[
    {handle:name,followers:name==='Learning'?50000:50001,style:'<img src=x>',videoId:'1234567891234567890',views:1200000,status:'recent'}]}))};
  await page.$eval('#payload',(el,data)=>{el.value=JSON.stringify(data);},sample);
  await page.click('#save');
  await page.waitForSelector('tbody tr:nth-child(2)',{timeout:5000});
  await page.click('#importer form button');
  await page.click('#low');
  assert.equal((await page.$$('tbody tr')).length,1);
  await page.click('#low');
  await page.click('tbody button');
  await page.waitForFunction(()=>document.querySelector('tbody').innerText.includes('已加入监控'),{timeout:5000});
  await page.click('#upload');
  sample.asOf = '2026-12-30';
  sample.tracks[0].accounts[0].followers += 100;
  await page.$eval('#payload',(el,data)=>{el.value=JSON.stringify(data);},sample);
  await page.click('#save');
  await page.waitForFunction(()=>document.querySelector('#trend').innerText.includes('+100'),{timeout:5000});
  await page.click('#importer form button');
  await page.click('#cards button:nth-child(2)');
  assert.equal((await page.$$('tbody tr')).length,1);
  assert.equal(await page.$('tbody img'),null);
  assert.match(await page.$eval('tbody a',a=>a.href),/^https:\/\/www.tiktok.com\/@learning/);
  await page.select('#filter','history');
  assert.equal((await page.$$('tbody tr')).length,0);
  assert.ok(await page.$('.side-tabs a[href="/psychology-benchmarks/viral"]'));
  await page.click('#videoTab');
  await page.waitForSelector('#videoCards button');
  await page.click('#upload');
  const input = {asOf:'2026-12-29',videos:[{track:'Learning',handle:'learn',title:'<img src=x>',videoId:'7123456789012345678',views:1200000}]};
  await page.$eval('#payload',(el,data)=>{el.value=JSON.stringify(data);},input);
  await page.click('#save');
  await page.waitForSelector('#videoRows button',{timeout:5000});
  await page.click('#importer form button');
  assert.equal(await page.$('#videoRows img'),null);
  assert.match(await page.$eval('#videoRows a',a=>a.href),/learn\/video\/7123456789012345678$/);
  await page.click('#videoRows button');
  await page.waitForSelector('#historyRows td',{timeout:5000});
  assert.match(await page.$eval('#historyRows',el=>el.innerText),/1,200,000/);
  await page.click('#videoHistory button');
  await page.click('#accountTab');
  assert.equal(await page.$eval('#videoView',el=>el.hidden),true);
  assert.deepEqual(errors,[]);
});
