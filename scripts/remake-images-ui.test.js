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
      const result=await imageSettings(request,env,{role:'admin'}).catch(error=>
        Response.json({error:error.message},{status:error.statusCode||500}));
      return req.respond({status:result.status,contentType:'application/json',body:await result.text()});
    }
    const file=pathname==='/image-settings'?'image-settings.html':pathname.slice(1);
    if(!/^[\w.-]+\.css$|^image-settings\.(js|html)$/.test(file))return req.respond({body:'',contentType:'text/javascript'});
    const body=await readFile(new URL('../public/'+file,import.meta.url));
    return req.respond({body,contentType:file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'text/css'});
  });
  page.setDefaultTimeout(5000);
  await page.goto('https://factory.test/image-settings');
  await page.waitForSelector('#add:enabled',{visible:true});
  assert.deepEqual(await page.$$eval('main > section', sections => sections.map(s => s.querySelector('h2').textContent)),
    ['生图优先顺序','TikTok Symphony','Gemini API 密钥']);
  assert.ok(await page.$$eval('#paidPolicy select, #paidPolicy button', controls =>
    controls.length === 3 && controls.every(el => el.form.id === 'policy' && !el.matches(':disabled'))));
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
  assert.equal(await page.$eval('#mode',el=>el.value),'batch');
  assert.equal(await page.$eval('#priority',el=>el.value),'gemini_web');
  assert.match(await page.$eval('#mode',el=>el.innerText),/16.80/);
  const id=await page.$eval('#source option:nth-child(2)',el=>el.value);
  env.fetch=async()=>Response.json({data:{userId:'mock'}});
  await page.click('#addStudio');
  await page.type('#studioName','Studio 01');
  await page.click('#studio .primary-action');
  await page.waitForFunction(()=>document.querySelector('#studioError').innerText.includes('设备 ID'));
  await page.type('#device','123456');
  await page.type('#cookie','sessionid=mock-login');
  env.fetch=async()=>new Response(null,{status:401});
  await page.click('#studio .primary-action');
  await page.waitForFunction(()=>document.querySelector('#studioError').innerText.includes('401'));
  await page.waitForSelector('#studio button:enabled');
  assert.equal(await page.$eval('#cookie',el=>el.value),'sessionid=mock-login');
  assert.equal(await page.$eval('#studioRows',el=>el.rows.length),0);
  env.fetch=async()=>Response.json({data:{userId:'mock'}});
  await page.click('#studio .primary-action');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText.includes('1 / 1'));
  assert.equal(await page.$eval('#cookie',el=>el.value),'');
  for(const accept of [false,true]){
    await page.select('#source',id);
    await page.click('#enabled');
    page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss());
    await page.click(accept ? '#paidPolicy button' : '#policy button');
    if(!accept)assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  }
  await page.waitForFunction(()=>document.querySelector('#rows').innerText.includes('使用中'));
  assert.match(await page.$eval('#paidStatus',el=>el.textContent),/可能产生费用/);
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#rows .danger');
  await page.waitForFunction(()=>!document.querySelector('#rows .danger'));
  assert.equal(await page.$eval('#enabled',el=>el.checked),true);
  assert.equal(await page.$eval('#source',el=>el.value),'');
  assert.match(await page.$eval('#paidStatus',el=>el.textContent),/未开启付费回退/);
  await page.click('#addStudio');
  await page.type('#studioName','Studio 02');
  await page.type('#device','234567');
  await page.type('#cookie','sessionid=mock-two');
  await page.click('#studio .primary-action');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText.includes('2 / 2'));
  let points=45;
  env.fetch=async(url,opts)=>{
    assert.equal(url.pathname,'/CreativeOne/SymphonyPlatform/QueryUserCreditAccount');
    return Response.json({data:{user_credit_account:{credits:opts.headers.Cookie.endsWith('two')?'0':points}}});
  };
  await page.waitForFunction(()=>document.querySelectorAll('.studio-balance .danger').length===2);
  await page.click('#refreshCredits');
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.studio-balance strong'),el=>el.textContent).join(',')==='45 积分,0 积分');
  points=37;
  await page.click('#studioRows button[id^=refresh-]');
  await page.waitForFunction(()=>document.querySelector('.studio-balance strong').textContent==='37 积分');
  await page.reload();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.studio-balance strong'),el=>el.textContent).join(',')==='37 积分,0 积分');
  assert.equal(await page.$eval('main',el=>el.scrollWidth<=el.clientWidth),true);
  await page.click('#studioRows button:nth-child(3)');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText.includes('1 / 2'));
  assert.equal(await page.$eval('#enabled',el=>el.checked),true);
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#studioRows .danger');
  await page.waitForFunction(()=>document.querySelector('#studioRows').rows.length===1);
  assert.match(await page.$eval('#studioRows',el=>el.innerText),/Studio 02/);
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#studioRows .danger');
  await page.waitForFunction(()=>document.querySelector('#studioStatus').innerText==='未配置');
  assert.equal(await page.$eval('#enabled',el=>el.checked),false);
  assert.deepEqual(errors,[]);
});
