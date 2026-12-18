import {batchStatus,enqueueBatch} from './remake-batch.js';
import { symphonyClient } from './symphony-image.js';
import { json, readJson, sha256Hex } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { hasPsychologyModule } from './psychology-permissions.js';

import { generationSettings, model, prefix } from './image-settings.js';
function check(ok, message, statusCode = 400) {
  if (!ok) throw Object.assign(new Error(message), { statusCode });
}

function imageResponse(data, type = 'image/png') {
  return new Response(data, { headers:{'content-type':type,'cache-control':'private, no-store'} });
}

// The project key is verified at the router. Never accept a client-selected
// provider URL, model, price, API credential or arbitrary storage path.
export async function generateMissingImage(request, env, user, studio = false) {
  check(user?.role === 'admin' && hasPsychologyModule(user,'psychology-benchmarks','psychology-video-hits'), '无复刻权限',403);
  check(request.method === 'POST', '请求方法无效',405);
  const db = env.DB;
  check(Number(request.headers.get('content-length') || 0) <= 4300000, '请求过大',413);
  const { task, file, reason, prompt, ratio, reference = '', transparent = false } = await readJson(request);
  check(typeof task === 'string' && /^(?:rt-[a-f0-9]{24}|local-[A-Za-z0-9_.-]{1,90})$/.test(task) &&
    typeof file === 'string' && /^[\w.-]{1,96}\.png$/.test(file), '任务或文件名无效');
  check(['auto','invalid_image','verification','failed','timeout','not_free','unavailable'].includes(reason),'无效的生图请求');
  check(typeof prompt === 'string' && prompt.trim() && prompt.length <= 6000 &&
    ['16:9','9:16','1:1'].includes(ratio) && typeof transparent === 'boolean','提示词或画幅无效');
  check(typeof reference === 'string' && reference.length <= 4200000 &&
    (!reference || /^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(reference)), '参考图仅支持 3 MB 以内 PNG');
  const policy = await generationSettings(env);
  const automated = ['auto','invalid_image'].includes(reason);
  check(!automated || policy.symphony,'请先配置并启用 Symphony',403);
  const description = prompt.trim();
  const supported = !reference && !transparent && description.length<=3000;
  const fingerprintFor = provider=>sha256Hex(JSON.stringify([provider,task,file,prompt,ratio,transparent,reference]));
  const fingerprint = await fingerprintFor(model);
  const objectKey = 'remake-images/' + fingerprint;
  const existing = await env.ARCHIVE.get(objectKey);
  if (existing) return imageResponse(existing.body, existing.httpMetadata?.contentType);
  const queued=await batchStatus(env,fingerprint);
  if(queued) return queued;
  check(policy.key || policy.symphony, '补图未开启或未配置',403);
  check(supported || policy.key,'当前图片需要 Gemini 回退',422);
  const automation = await kvGet(db,'psychology-benchmarks-automation',null);
  check(studio || automation?.autoRemakeEnabled === true,'本地自动复刻已关闭',403);
  if (task.startsWith('rt-')) {
    const job = await db.prepare('SELECT status,import_source FROM psychology_remake_tasks WHERE id=?').bind(task).first();
    check(['pending','claimed'].includes(job?.status),'任务已结束或不存在',409);
    const tracks = await kvGet(db,'psychology-content-tracks',[]);
    check(!(Array.isArray(tracks) ? tracks : tracks.tracks || []).some(t=>t.id===job.import_source && t.enabled===false),'赛道已停用',403);
  }
  // Reserve each provider separately. A failed first attempt must not consume Gemini's budget.
  const day = prefix();
  async function reserve(scope,hash) {
    const id=scope+hash;
    const reserved=await db.prepare(`INSERT OR IGNORE INTO factory_kv(key,value_json,updated_at)
      SELECT ?,?,? WHERE (SELECT count(*) FROM factory_kv WHERE key GLOB ?) < ?`)
      .bind(id,JSON.stringify({reason,state:'started'}),Date.now(),scope+'*',policy.limit).run();
    if (reserved.meta.changes) return {id};
    const record=await kvGet(db,id,null);
    if (!record && scope!==day && policy.key) return {id,capped:true};
    check(record,'已达到今日生图上限',429);
    return {id,record};
  }

  if (policy.symphony && supported) {
    const hash=await fingerprintFor('symphony');
    const path='remake-images/'+hash;
    const cached=await env.ARCHIVE.get(path);
    if (reason==='invalid_image') {
      check(cached && policy.key,'Symphony 图片无法通过校验，未启用 Gemini 回退',422);
      await cached.body?.cancel?.();
    } else {
      if (cached) return imageResponse(cached.body,cached.httpMetadata?.contentType);
      // Keep an account-bound, cross-day claim for unknown execution outcomes.
      const claimKey='canvas-run:'+hash;
      const previous=await kvGet(db,claimKey,null);
      const {id,record,capped}=previous ? {id:previous.id,record:previous} : await reserve('studio-'+day,hash);
      check(!record || (record.remote && record.version),'请检查已有 Symphony 请求',409);
      const baseIndex=parseInt((await sha256Hex(task)).slice(0,8),16);
      const maxAttempts=capped ? 0 : (record?.version ? 1 : Math.max(1, Number(policy.studioCount) || 1));
      let image;
      let lastError;
      for (let attempt=0; attempt<maxAttempts; attempt++) {
        const account=await policy.selectStudio(baseIndex + attempt, record?.version);
        let submitted=Boolean(record?.remote);
        try {
          image=await symphonyClient(env,account.profile).generate(description,record?.remote,
            async remote=>{
              const claim={id,reason,state:'pending',remote,version:account.version};
              const write=await db.prepare('INSERT OR IGNORE INTO factory_kv(key,value_json,updated_at) VALUES(?,?,?)')
                .bind(claimKey,JSON.stringify(claim),Date.now()).run();
              check(write.meta.changes,'画布任务已提交',409);
              submitted=true;
            },ratio);
          if (image) break;
        } catch (error) {
          lastError=error;
          if (!submitted && error?.allowFallback && attempt + 1 < maxAttempts) continue;
          if (!policy.key || !error.allowFallback)
            check(false,error.statusCode===502 ? error.message : 'Symphony 结果未确认，请检查平台记录',502);
          break;
        }
      }
      if (!image && lastError && (!policy.key || !lastError.allowFallback)) {
        check(false,lastError.statusCode===502 ? lastError.message : 'Symphony 结果未确认，请检查平台记录',502);
      }
      if (image) {
        await env.ARCHIVE.put(path,image.bytes,{httpMetadata:{contentType:image.type}});
        await kvSet(db,id,{reason,state:'done'});
        return imageResponse(image.bytes,image.type);
      }
    }
  }
  check(policy.key,'未开启 Gemini 回退',403);
  const {id,record}=await reserve(day,fingerprint);
  check(!record,'今日已请求此图，请检查执行结果，勿重复扣费',409);
  const parts = [{text:prompt}];
  if (reference) parts.push({inlineData:{mimeType:'image/png',data:reference}});
  const imageConfig = { aspectRatio:ratio, imageSize:'1K' };
  if (transparent) imageConfig.background = 'TRANSPARENT';
  const generation={contents:[{parts}],generationConfig:{responseModalities:['IMAGE'],imageConfig}};
  if(policy.batch) return enqueueBatch(env,{hash:fingerprint,task,file,key:policy.key,request:generation});
  try {
    const response = await (env.fetch || fetch)('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST', headers:{'content-type':'application/json','x-goog-api-key':policy.key},
      body:JSON.stringify(generation),
      signal:AbortSignal.timeout(115000), redirect:'manual'
    });
    check(response.ok,'Gemini 生图服务返回 HTTP '+response.status,502);
    const result = await response.json();
    const image = result.candidates?.[0]?.content?.parts?.find(p=>!p.thought && ['image/png','image/jpeg'].includes(p.inlineData?.mimeType))?.inlineData;
    check(image?.data?.startsWith(image.mimeType==='image/png' ? 'iVBORw0KGgo' : '/9j/'),'Gemini 未返回有效图片',502);
    const bytes = Uint8Array.from(atob(image.data), c=>c.charCodeAt(0));
    await env.ARCHIVE.put(objectKey,bytes,{httpMetadata:{contentType:image.mimeType}});
    await kvSet(db,id,{reason,state:'done'});
    return imageResponse(bytes, image.mimeType);
  } catch (error) {
    await kvSet(db,id,{reason,state:'unconfirmed'});
    check(false,error.statusCode===502 ? error.message : 'Gemini 补图结果未确认，请检查服务状态',502);
  }
}
