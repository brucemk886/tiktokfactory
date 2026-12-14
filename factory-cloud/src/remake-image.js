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
export async function generateMissingImage(request, env, user) {
  check(user?.role === 'admin' && hasPsychologyModule(user,'psychology-benchmarks','psychology-video-hits'), '无复刻权限',403);
  check(request.method === 'POST', '请求方法无效',405);
  const db = env.DB;
  check(Number(request.headers.get('content-length') || 0) <= 4300000, '请求过大',413);
  const { task, file, reason, prompt, ratio, reference = '', transparent = false } = await readJson(request);
  check(typeof task === 'string' && /^(?:rt-[a-f0-9]{24}|local-[A-Za-z0-9_.-]{1,90})$/.test(task) &&
    typeof file === 'string' && /^[\w.-]{1,96}\.png$/.test(file), '任务或文件名无效');
  check(['verification','failed','timeout','not_free','unavailable'].includes(reason),'需要 Flow 未完成原因');
  check(typeof prompt === 'string' && prompt.trim() && prompt.length <= 6000 &&
    ['16:9','9:16','1:1'].includes(ratio) && typeof transparent === 'boolean','提示词或画幅无效');
  check(typeof reference === 'string' && reference.length <= 4200000 &&
    (!reference || /^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(reference)), '参考图仅支持 3 MB 以内 PNG');
  const policy = await generationSettings(env);
  const provider = policy.symphony ? 'symphony' : model;
  const fingerprint = await sha256Hex(JSON.stringify([provider,task,file,prompt,ratio,transparent,reference]));
  const objectKey = 'remake-images/' + fingerprint;
  const existing = await env.ARCHIVE.get(objectKey);
  if (existing) return imageResponse(existing.body, existing.httpMetadata?.contentType);
  check(policy.key || policy.symphony, '补图未开启或未配置',403);
  const description = prompt.trim()+'\nAspect ratio: '+ratio+'.';
  if (policy.symphony) check(!reference && !transparent && description.length<=3000,
    'Symphony 仅支持 3000 字以内的普通文生图（含画幅说明）',422);
  const automation = await kvGet(db,'psychology-benchmarks-automation',null);
  check(automation?.autoRemakeEnabled === true,'本地自动复刻已关闭',403);
  if (task.startsWith('rt-')) {
    const job = await db.prepare('SELECT status,import_source FROM psychology_remake_tasks WHERE id=?').bind(task).first();
    check(['pending','claimed'].includes(job?.status),'任务已结束或不存在',409);
    const tracks = await kvGet(db,'psychology-content-tracks',[]);
    check(!(Array.isArray(tracks) ? tracks : tracks.tracks || []).some(t=>t.id===job.import_source && t.enabled===false),'赛道已停用',403);
  }
  // Reserve before billing. Parallel clients and ambiguous timeouts must not double-submit.
  const day = prefix();
  const id = day + fingerprint;
  const reserved = await db.prepare(`INSERT OR IGNORE INTO factory_kv(key,value_json,updated_at)
    SELECT ?,?,? WHERE (SELECT count(*) FROM factory_kv WHERE key GLOB ?) < ?`)
    .bind(id, JSON.stringify({ reason, state:'started' }), Date.now(), day+'*', policy.limit).run();
  let remote;
  if (!reserved.meta.changes) {
    const record = await kvGet(db,id,null);
    check(record,'已达到今日补图上限',429);
    check(policy.symphony && record.remote && record.version===policy.version,'今日已请求此图，请检查执行结果，勿重复扣费',409);
    remote=record.remote;
  }
  if (policy.symphony) {
    try {
      const client=symphonyClient(env,policy.symphony);
      const {bytes,type}=await client.generate(description,remote,
        taskId=>kvSet(db,id,{reason,state:'pending',remote:taskId,version:policy.version}));
      await env.ARCHIVE.put(objectKey,bytes,{httpMetadata:{contentType:type}});
      await kvSet(db,id,{reason,state:'done'});
      return imageResponse(bytes,type);
    } catch (error) {
      check(false,error.statusCode===502 ? error.message : 'Symphony 结果未确认，请检查平台记录',502);
    }
  }
  const parts = [{text:prompt}];
  if (reference) parts.push({inlineData:{mimeType:'image/png',data:reference}});
  const imageConfig = { aspectRatio:ratio, imageSize:'1K' };
  if (transparent) imageConfig.background = 'TRANSPARENT';
  try {
    const response = await (env.fetch || fetch)('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST', headers:{'content-type':'application/json','x-goog-api-key':policy.key},
      body:JSON.stringify({contents:[{parts}],generationConfig:{responseModalities:['IMAGE'],imageConfig}}),
      signal:AbortSignal.timeout(115000), redirect:'error'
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
