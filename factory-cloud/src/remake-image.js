import { json, readJson, sha256Hex } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { hasPsychologyModule } from './psychology-permissions.js';

const POLICY = 'remake-image-policy';
const model = 'gemini-nano-banana-3';
const prefix = () => 'remake-image:' + new Date(Date.now()+8*3600000).toISOString().slice(0,10) + ':';
const keyFor = env => String(env.GEMINI_IMAGE_API_KEY || env.GEMINI_API_KEY || '').trim();
function check(ok, message, statusCode = 400) {
  if (!ok) throw Object.assign(new Error(message), { statusCode });
}

export async function imagePolicy(request, env) {
  const db = env.DB;
  const configured = Boolean(keyFor(env));
  if (request.method === 'PATCH') {
    check(request.headers.get('origin') === new URL(request.url).origin, '请求来源无效', 403);
    const { enabled, limit } = await readJson(request);
    check(typeof enabled === 'boolean' && Number.isInteger(limit) && limit >= 1 && limit <= 100, '每日上限应为 1–100 次');
    check(!enabled || configured, '请先配置 Gemini 密钥');
    await kvSet(db, POLICY, { enabled, limit });
  } else check(request.method === 'GET', '请求方法无效', 405);
  const policy = await kvGet(db, POLICY, { enabled:false, limit:5 });
  const row = await db.prepare('SELECT count(*) AS used FROM factory_kv WHERE key GLOB ?').bind(prefix()+'*').first();
  return json({ enabled:policy.enabled, limit:policy.limit, used:row.used, configured,
    dedicated:Boolean(env.GEMINI_IMAGE_API_KEY), model });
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
  const fingerprint = await sha256Hex(JSON.stringify([model,task,file,prompt,ratio,transparent,reference]));
  const objectKey = 'remake-images/' + fingerprint;
  const existing = await env.ARCHIVE.get(objectKey);
  if (existing) return imageResponse(existing.body, existing.httpMetadata?.contentType);
  const policy = await kvGet(db,POLICY,null);
  check(policy?.enabled === true && keyFor(env), 'Gemini 付费补图未开启或未配置',403);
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
  if (!reserved.meta.changes) {
    const record = await kvGet(db,id,null);
    check(!record,'今日已请求此图，请检查执行结果，勿重复扣费',409);
    check(false,'已达到今日 Gemini 补图上限',429);
  }
  const parts = [{text:prompt}];
  if (reference) parts.push({inlineData:{mimeType:'image/png',data:reference}});
  const imageConfig = { aspectRatio:ratio, imageSize:'1K' };
  if (transparent) imageConfig.background = 'TRANSPARENT';
  try {
    const response = await (env.fetch || fetch)('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST', headers:{'content-type':'application/json','x-goog-api-key':keyFor(env)},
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
