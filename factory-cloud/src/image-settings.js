import { symphonyClient } from './symphony-image.js';
import { json, readJson } from './http.js';
import { kvGet } from './kv.js';

const POLICY = 'remake-image-policy';
export const model = 'gemini-nano-banana-3';
export const prefix = () => 'remake-image:' + new Date(Date.now()+8*3600000).toISOString().slice(0,10) + ':';
const systemKey = env => String(env.GEMINI_IMAGE_API_KEY || env.GEMINI_API_KEY || '').trim();
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode = text => Uint8Array.from(atob(text), c=>c.charCodeAt(0));
const utf8 = new TextEncoder();

function check(ok, message, statusCode=400) {
  if (!ok) throw Object.assign(new Error(message), {statusCode});
}
export async function crypt(env, slot, plaintext) {
  check(env.IMAGE_KEY_MASTER, '密钥加密服务尚未配置', 503);
  try {
    const key = await crypto.subtle.importKey('raw',decode(env.IMAGE_KEY_MASTER),'AES-GCM',false,['encrypt','decrypt']);
    const iv = plaintext ? crypto.getRandomValues(new Uint8Array(12)) : decode(slot.iv);
    const params = { name:'AES-GCM',iv,additionalData:utf8.encode('image-settings/v1/'+slot.id) };
    if (plaintext) return {iv:encode(iv),cipher:encode(await crypto.subtle.encrypt(params,key,utf8.encode(plaintext)))};
    return new TextDecoder().decode(await crypto.subtle.decrypt(params,key,decode(slot.cipher)));
  } catch {
    check(false,'密钥加解密失败，请核对加密服务配置',503);
  }
}

async function load(env) {
  const raw = await kvGet(env.DB,POLICY,null);
  const p={enabled:false,limit:5,active:'system',keys:[],revision:'',studios:[],geminiWebFirst:true,...raw};
  // Preserve the original slot ID because it is part of the AES-GCM authenticated data.
  if (p.symphony) {
    p.studios.push({...p.symphony,name:'Symphony 01',enabled:true});
    delete p.symphony;
  }
  return p;
}
async function resolve(env,policy,id) {
  if (id==='system') return systemKey(env);
  const slot = policy.keys.find(item=>item.id===id);
  return slot ? crypt(env,slot) : '';
}
export async function generationSettings(env) {
  const p = await load(env);
  const accounts=p.studios.filter(slot=>slot.enabled);
  if (p.enabled && p.active==='symphony' && accounts.length) {
    return {limit:p.limit,symphony:true,studioCount:accounts.length,batch:p.batch!==false,geminiWebFirst:p.geminiWebFirst!==false,
      async selectStudio(index,version) {
        const slot=version ? accounts.find(item=>item.iv===version) : accounts[index % accounts.length];
        check(slot,'原 Symphony 账号已停用或登录已更新，请检查已有任务',409);
        return {profile:JSON.parse(await crypt(env,slot)),version:slot.iv};
      },
      key:p.fallback ? await resolve(env,p,p.fallback) : ''};
  }
  return {limit:p.limit,geminiWebFirst:p.geminiWebFirst!==false,key:p.enabled===true ? await resolve(env,p,p.active) : ''};
}

export async function imageSettings(request,env,user) {
  check(user?.role==='admin','仅管理员可管理生图设置',403);
  check(['GET','POST'].includes(request.method),'请求方法无效',405);
  const db = env.DB;
  const p = await load(env);
  if (request.method==='POST') {
    check(request.headers.get('origin')===new URL(request.url).origin && request.headers.get('sec-fetch-site')!=='cross-site','请求来源无效',403);
    const body = await readJson(request);
    check(body?.revision===p.revision,'设置已变更，请刷新后再试',409);
    const {action,id}=body;
    if (action==='test') {
      const key = await resolve(env,p,id);
      check(key,'未找到密钥');
      const response = await (env.fetch || fetch)('https://generativelanguage.googleapis.com/v1beta/models/'+model,{
        headers:{'x-goog-api-key':key},redirect:'manual',signal:AbortSignal.timeout(15000)
      }).catch(()=>null);
      check(response?.ok,'模型连接失败，请检查密钥、项目权限及网络'+(response?'（HTTP '+response.status+'）':''),502);
      return json({ok:true});
    }
    if (action==='saveSymphony') {
      const {deviceId,cookie}=body;
      check(typeof deviceId==='string' && /^\d{5,30}$/.test(deviceId) &&
        typeof cookie==='string' && /^[ -~]{10,24000}$/.test(cookie) && cookie.includes('='),'请填写有效的 Symphony 登录信息');
      const profile={deviceId,cookie:cookie.replace(/^Cookie:\s*/i,'').trim()};
      const existing=p.studios.find(item=>item.id===id);
      check(id===undefined || existing,'找不到 Symphony 账号');
      const name=typeof body.name==='string'?body.name.trim():existing?.name || 'Symphony 01';
      check(name && name.length<=32 && !name.includes('=') && !name.includes(profile.cookie),'请填写 1–32 字的账号备注，勿输入登录信息');
      check(!p.studios.some(item=>item!==existing && item.name===name),'Symphony 备注重复');
      for (const item of p.studios) {
        if (item!==existing) {
          const prev=JSON.parse(await crypt(env,item));
          check(prev.cookie!==profile.cookie,'该登录信息已存在');
          check(prev.deviceId!==profile.deviceId,'该设备 ID 已保存，请勿重复添加');
        }
      }
      await symphonyClient(env,profile).verify();
      const slot=existing || {id:crypto.randomUUID(),enabled:true};
      Object.assign(slot,{name,deviceId:profile.deviceId},await crypt(env,slot,JSON.stringify(profile)));
      if (!existing) p.studios.push(slot);
      if (p.active!=='symphony') {
        p.fallback=p.enabled && await resolve(env,p,p.active) ? p.active : '';
        p.active='symphony';
        p.enabled=false;
      }
    } else if (['removeSymphony','testSymphony','toggleSymphony','studioCredits'].includes(action)) {
      const slot=p.studios.find(item=>item.id===id);
      check(slot,'请选择已保存的 Symphony 账号');
      if (action==='studioCredits') {
        const client=symphonyClient(env,JSON.parse(await crypt(env,slot)));
        return json({id,balance:await client.credits(),checkedAt:Date.now()});
      }
      if (action==='testSymphony') {
        await symphonyClient(env,JSON.parse(await crypt(env,slot))).verify();
        return json({ok:true});
      }
      if (action==='removeSymphony') p.studios=p.studios.filter(item=>item!==slot);
      else {
        check(typeof body.enabled==='boolean','无效的账号状态');
        slot.enabled=body.enabled;
      }
      if (p.active==='symphony' && !p.studios.some(item=>item.enabled)) p.enabled=false;
    } else if (action==='saveKey') {
      const slot = id ? p.keys.find(item=>item.id===id) : {id:crypto.randomUUID()};
      check(slot && (id || p.keys.length<3),'最多保存三把生图密钥，请编辑已有配置');
      check(typeof body.name==='string' && body.name.trim() && body.name.trim().length<=32,'请输入 1–32 字的备注');
      check(!p.keys.some(k=>k.id!==slot.id && k.name===body.name.trim()),'备注重复，请换一个名称');
      slot.name=body.name.trim();
      if (!id || body.key) {
        check(typeof body.key==='string' && /^[!-~]{20,512}$/.test(body.key),'请填写有效的 Gemini API Key');
        check(!slot.name.includes(body.key),'请勿将密钥填入备注');
        Object.assign(slot,await crypt(env,slot,body.key),{suffix:body.key.slice(-4)});
        if (p.active===slot.id) p.enabled=false;
        if (p.fallback===slot.id) p.fallback='';
      }
      if (!id) p.keys.push(slot);
    } else if (action==='remove') {
      check(p.keys.some(item=>item.id===id),'密钥不存在');
      p.keys=p.keys.filter(item=>item.id!==id);
      if (p.fallback===id) p.fallback='';
      if (p.active===id) {p.active='';p.enabled=false;}
    } else if (action==='policy') {
      check(typeof body.enabled==='boolean' && Number.isInteger(body.limit) && body.limit>=1 && body.limit<=1000,'每日上限应为 1–1000 次');
      check(typeof id==='string' && (id==='' || (id==='symphony' && (!body.enabled || p.studios.some(item=>item.enabled))) || id==='system' || p.keys.some(k=>k.id===id)),'请选择有效的密钥');
      check(!body.enabled || id==='symphony' || await resolve(env,p,id),'请先选择可用的密钥');
      const fallback=body.fallback ?? '';
      check(typeof fallback==='string' && (!fallback || (id==='symphony' && await resolve(env,p,fallback))),
        '请选择可用的 Gemini 回退密钥');
      check(body.batch===undefined || typeof body.batch==='boolean','请选择补图模式');
      check(body.geminiWebFirst===undefined || typeof body.geminiWebFirst==='boolean','请选择免费优先顺序');
      Object.assign(p,{active:id,enabled:body.enabled,limit:body.limit,fallback,batch:body.batch??p.batch??true,geminiWebFirst:body.geminiWebFirst??p.geminiWebFirst??true});
    } else check(false,'操作无效');
    const previous=p.revision;
    p.revision=crypto.randomUUID();
    const write=await db.prepare(`INSERT INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at
      WHERE coalesce(json_extract(factory_kv.value_json,'$.revision'),'')=?`)
      .bind(POLICY,JSON.stringify(p),Date.now(),previous).run();
    check(write.meta.changes,'设置已变更，请刷新后再试',409);
  }
  const row=await db.prepare('SELECT count(*) AS used FROM factory_kv WHERE key GLOB ?').bind(prefix()+'*').first();
  const studio=await db.prepare('SELECT count(*) AS used FROM factory_kv WHERE key GLOB ?').bind('studio-'+prefix()+'*').first();
  const batches=(await db.prepare('SELECT state,count(*) AS n FROM remake_image_batches GROUP BY state').all()).results;
  const recent=(await db.prepare('SELECT task,file,state,updated FROM remake_image_batches ORDER BY updated DESC LIMIT 25').all()).results;
  const studios=await Promise.all(p.studios.map(async ({id,name,enabled,deviceId,iv,cipher})=>{
    let dev=deviceId||'';
    if(!dev && env.IMAGE_KEY_MASTER && iv && cipher) {
      try { dev=String(JSON.parse(await crypt(env,{id,iv,cipher})).deviceId||''); } catch {}
    }
    return {id,name,enabled,deviceId:dev};
  }));
  return json({recent,batch:p.batch!==false,geminiWebFirst:p.geminiWebFirst!==false,batches,studioUsed:studio.used,fallback:p.fallback||'',symphony:p.studios.some(item=>item.enabled),
    studios,enabled:p.enabled,limit:p.limit,used:row.used,revision:p.revision,active:p.active,
    canSave:Boolean(env.IMAGE_KEY_MASTER),system:systemKey(env)?(env.GEMINI_IMAGE_API_KEY?'系统生图密钥':'共用视频分析密钥'):'',
    keys:p.keys.map(({id,name,suffix})=>({id,name,suffix}))});
}
