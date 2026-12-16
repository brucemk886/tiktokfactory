import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

test('desktop console navigation, permitted shortcuts and keyboard switching', async t => {
  const browser = await puppeteer.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewport({width:1440,height:900});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const sidebarModules = [
    ['hub','业务总览'], ['psychology-benchmarks','赛道与对标','psychology','内容工厂'],
    ['psychology-video-hits','爆款素材库','psychology','内容工厂'],
    ['tiktok-one','TikTok One','tiktok-one','TikTok One'],
    ['tiktok-connections','TikTok 账号','official-channel','官方渠道'],
    ['psychology-autopilot','自动运营','psychology','内容工厂'],['tasks','Reddit 自动发布'],['operator','小说 AI 自运营'],['factory-api','统一 API'],['accounts','账户管理'],['image-settings','生图设置']
  ].map(([id,label,key,title]) => ({id,label,href:id === 'operator' ? '/operator/third-party' : '/'+id,roles:['admin'],group:key && {id:key,label:title}}));
  const user = {username:'Factory', role:'admin', sidebarModules:sidebarModules.map(m => m.id)};
  await page.setRequestInterception(true);
  page.on('request', async req => {
    const {origin,pathname} = new URL(req.url());
    if (origin !== 'https://factory.test') return req.abort();
    if (pathname === '/api/auth/me') return req.respond({contentType:'application/json',body:JSON.stringify({user,sidebarModules,home:'/hub'})});
    const file = pathname.slice(1) + (req.isNavigationRequest() ? '.html' : '');
    if (file.endsWith('.js') && !['access.js','admin-ui.js','hub.js'].includes(file)) return req.respond({contentType:'text/javascript',body:''});
    const contentType = {html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript; charset=utf-8',svg:'image/svg+xml'}[file.split('.').at(-1)];
    if (!contentType) return req.abort();
    const body = await readFile(new URL('../public/'+file,import.meta.url)).catch(() => null);
    return body ? req.respond({contentType,body}) : req.abort();
  });
  async function checkGutters(id) {
    assert.deepEqual(await page.evaluate(() => {
      const main = document.querySelector('main');
      const rect = main.getBoundingClientRect();
      const css = getComputedStyle(main);
      const sidebar = document.querySelector('.side-tabs,.tasks-sidebar').getBoundingClientRect();
      return [rect.left + parseFloat(css.paddingLeft) - sidebar.right,
        document.documentElement.clientWidth - rect.right + parseFloat(css.paddingRight)];
    }), ({1280:[32,32],1440:[32,32],1920:[48,128],2100:[48,144]})[page.viewport().width], id);
  }
  async function visit(id) {
    await page.goto('https://factory.test/'+id);
    await page.waitForSelector('.lf-console-bar',{timeout:4000});
    await checkGutters(id);
    if (process.env.LF_DESKTOP_PREVIEW) await page.screenshot({path:process.env.LF_DESKTOP_PREVIEW+'/'+id+'.png'});
    assert.equal(await page.$eval('.lf-mobile-backdrop', el => el.getClientRects().length),0,id);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,id);
    assert.equal(await page.$eval(':is(.side-tabs,.tasks-nav) .is-active', a => getComputedStyle(a).color),'rgb(92, 82, 237)');
  }
  await page.goto('https://factory.test/login');
  if (process.env.LF_DESKTOP_PREVIEW) await page.screenshot({path:process.env.LF_DESKTOP_PREVIEW+'/login.png'});
  assert.equal(await page.$eval('.auth-card button', el => getComputedStyle(el).backgroundColor),'rgb(92, 82, 237)');
  await visit('image-settings');
  await page.setViewport({width:1920,height:1080});
  await checkGutters('image-settings at 1920');
  await page.setViewport({width:2100,height:1024});
  for (const id of ['tasks','operator','accounts','factory-api','psychology-benchmarks','image-settings','psychology-autopilot','psychology-video-hits','tiktok-connections','hub']) await visit(id);
  await page.click('.lf-nav-toggle');
  await checkGutters('hub collapsed');
  await page.click('.lf-nav-toggle');
  assert.equal(await page.$$eval('.hub-actions a', a => a.length),3);
  user.sidebarModules = user.sidebarModules.slice(0,3);
  await page.evaluate(() => window.dispatchEvent(new Event('lf:refresh-sidebar')));
  await page.waitForFunction(() => document.querySelectorAll('.hub-actions a').length === 1);
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  assert.equal(await page.$$eval('.lf-switcher nav a', a => a.length),3);
  await page.keyboard.type('赛道');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.pathname),'/psychology-benchmarks');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.className),'lf-search');
  await page.setViewport({width:1280,height:800});
  await visit('psychology-benchmarks');
  assert.deepEqual(await page.evaluate(() => {
    const nav = document.querySelector('.side-tabs');
    const size = selector => getComputedStyle(nav.querySelector(selector)).fontSize;
    return [nav.offsetWidth, size('.sidebar-group-toggle'), size('.sidebar-group-items a'), nav.scrollWidth <= nav.clientWidth];
  }), [256,'17px','16px',true]);
  await page.click('.lf-nav-toggle');
  assert.equal(await page.$eval('.side-tabs', el => el.inert),true);
  await page.click('.lf-nav-toggle');
  assert.equal(await page.$eval('.side-tabs', el => el.inert),false);
  assert.deepEqual(errors,[]);
});
