import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

test('desktop image fallback loads off and requires confirmed save', async t => {
  const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setViewport({width:1440,height:900});
  const errors=[];
  let settings={configured:true,enabled:false,limit:5,used:0}, writes=0;
  page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request',async req=>{
    const {pathname,origin}=new URL(req.url());
    if (origin!=='https://factory.test') return req.abort();
    if (pathname.startsWith('/api/')) {
      const policy=pathname.endsWith('/image-policy');
      if (policy && req.method()==='PATCH') {
        writes++;
        settings={...settings,...JSON.parse(req.postData())};
      }
      return req.respond({contentType:'application/json',body:JSON.stringify(policy?settings:{canManageImages:true})});
    }
    const file=pathname==='/'?'psychology-benchmarks.html':pathname.slice(1);
    if (!/^[\w.-]+\.css$|^psychology-benchmarks\.(js|html)$/.test(file)) return req.respond({body:'',contentType:'text/javascript'});
    const body=await readFile(new URL('../public/'+file,import.meta.url));
    return req.respond({body,contentType:file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'text/css'});
  });
  await page.goto('https://factory.test/');
  await page.waitForSelector('#bmImageLimit:enabled',{visible:true,timeout:5000});
  assert.equal(await page.$eval('#bmImageEnabled',el=>el.checked),false);
  assert.equal(await page.$eval('#bmImages',el=>el.scrollWidth<=el.clientWidth),true);
  await page.click('#bmImageEnabled');
  page.once('dialog',d=>d.dismiss());
  await page.click('#bmImageForm button');
  assert.equal(writes,0);
  assert.equal(await page.$eval('#bmImageEnabled',el=>el.checked),false);
  await page.click('#bmImageEnabled');
  page.once('dialog',d=>d.accept());
  await page.click('#bmImageForm button');
  await page.waitForSelector('#bmImageForm[data-active="true"]',{timeout:4000});
  assert.equal(writes,1);
  assert.equal(settings.limit,5);
  assert.deepEqual(errors,[]);
});
