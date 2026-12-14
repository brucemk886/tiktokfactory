import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import {fixture} from '../factory-cloud/src/psychology-cloud-test-fixture.js';
import {imageSettings} from '../factory-cloud/src/image-settings.js';

test('desktop settings: key enrollment, cancel, explicit opt-in, deletion', async t=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const {env}=await fixture(t);
  env.IMAGE_KEY_MASTER=btoa('x'.repeat(32));
  env.GEMINI_API_KEY='test';
  await page.setViewport({width:1440,height:900});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request',async req=>{
    const {pathname,origin}=new URL(req.url());
    if(origin!=='https://factory.test')return req.abort();
    if(pathname==='/api/image-settings'){
      const request=new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()});
      const result=await imageSettings(request,env,{role:'admin'});
      return req.respond({contentType:'application/json',body:await result.text()});
    }
    const file=pathname==='/image-settings'?'image-settings.html':pathname.slice(1);
    if(!/^[\w.-]+\.css$|^image-settings\.(js|html)$/.test(file))return req.respond({body:'',contentType:'text/javascript'});
    const body=await readFile(new URL('../public/'+file,import.meta.url));
    return req.respond({body,contentType:file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'text/css'});
  });
  page.setDefaultTimeout(5000);
  await page.goto('https://factory.test/image-settings');
  await page.waitForSelector('#add:enabled',{visible:true});
  assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  await page.click('#add');
  await page.type('#label','Pro 01');
  const key='mock-'+crypto.randomUUID();
  await page.type('#secret',key);
  await page.click('#credentials .primary-action');
  await page.waitForSelector('#rows .danger');
  assert.ok(!(await page.content()).includes(key));
  assert.equal(await page.$eval('#secret',el=>el.value),'');
  assert.equal(await page.$eval('main',el=>el.scrollWidth<=el.clientWidth),true);
  const id=await page.$eval('#source option:nth-child(2)',el=>el.value);
  for(const accept of [false,true]){
    await page.select('#source',id);
    await page.click('#enabled');
    page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss());
    await page.click('#policy button');
    if(!accept)assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  }
  await page.waitForFunction(()=>document.querySelector('#rows').innerText.includes('使用中'));
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#rows .danger');
  await page.waitForFunction(()=>!document.querySelector('#rows .danger'));
  assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  env.fetch=async()=>Response.json({data:{userId:'mock'}});
  await page.type('#device','123456');
  await page.type('#cookie','sessionid=mock-login');
  await page.click('#studio button');
  await page.waitForSelector('#source option[value=symphony]');
  assert.equal(await page.$eval('#cookie',el=>el.value),'');
  await page.select('#source','symphony');
  await page.click('#enabled');
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#policy button');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText==='使用中');
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#removeStudio');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText==='未配置');
  assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  assert.deepEqual(errors,[]);
});
