// Studio variants persist only ordinary preview paths. A render gets its own copy
// with signed, read-only URLs because the local Remotion process has no cookies.
import { errorJson, json } from './http.js';
import { handleVideoHitAssets } from './psychology-video-hit-assets.js';
import { UUID } from '../../scripts/psychology-video-hit-contract.js';

const local = '/api/psychology-video-hits/assets/';
const upload = '/api/psychology-studio/card-images/';
const read = '/api/worker/studio-card-image/';
const lifetime = 24 * 60 * 60 * 1000;
const text = new TextEncoder();

function assetId(value) {
  if (typeof value !== 'string' || !value.startsWith(local) || !value.endsWith('/file')) return '';
  const id = value.slice(local.length, -5);
  return UUID.test(id) ? id : '';
}

export function isStudioImageUrl(url) {
  return typeof url === 'string' && (!!assetId(url) ||
    /^https:\/\/deeppersonaai\.com\/cards\/[a-z0-9_-]{1,100}\.webp$/.test(url));
}

function unavailable(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

async function signingKey(env) {
  const secret = String(env.WORKER_TOKEN || '').trim();
  if (!secret) unavailable('尚未连接渲染工人，无法读取私有卡片', 503);
  return crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// Handle repeated uses in storyboard beats and topic without duplicate queries.
export async function prepareStudioPayload(env, ownerId, payload) {
  const copy = structuredClone(payload);
  const refs = new Map();
  function collect(node) {
    if (!node || typeof node !== 'object') return;
    for (const [field, value] of Object.entries(node)) {
      if ((field === 'imageUrl' || field === 'url') && typeof value === 'string' && value) {
        if (!isStudioImageUrl(value)) unavailable('请选择站内卡片、已生成图片或上传本地图片');
        const id = assetId(value);
        if (id) {
          if (!refs.has(id)) refs.set(id, []);
          refs.get(id).push({ node, field });
        }
      } else collect(value);
    }
  }
  collect(copy);
  if (!refs.size) return copy;
  if (refs.size > 99) unavailable('单次渲染最多使用 99 张私有图片');
  const ids = [...refs.keys()];
  const {results} = await env.DB.prepare(`
    SELECT id FROM psychology_video_hit_assets
    WHERE owner_id=? AND cleanup_state='active' AND id IN (${ids.map(() => '?').join(',')})
  `).bind(ownerId, ...ids).all();
  if (results.length !== ids.length) unavailable('卡片已清理或无权访问，请重选图片', 409);
  const key = await signingKey(env);
  const expires = Date.now() + lifetime;
  const base = new URL(env.FACTORY_PUBLIC_BASE_URL || 'https://factory.tiktokaitool.com').origin;
  await Promise.all(ids.map(async id => {
    const path = read + id + '?expires=' + expires;
    const signature = await crypto.subtle.sign('HMAC', key, text.encode(path));
    const url = base + path + '&sig=' + Buffer.from(signature).toString('hex');
    for (const {node, field} of refs.get(id)) node[field] = url;
  }));
  return copy;
}

export const prepareStudioImages = prepareStudioPayload;

async function serveImage(request, env, url) {
  if (request.method !== 'GET') return errorJson('仅支持读取卡片', 405);
  const id = url.pathname.slice(read.length);
  const expires = Number(url.searchParams.get('expires'));
  const sig = url.searchParams.get('sig') || '';
  const now = Date.now();
  if (!UUID.test(id) || !Number.isSafeInteger(expires) || expires < now || expires > now + lifetime ||
      !/^[0-9a-f]{64}$/.test(sig) || !await crypto.subtle.verify('HMAC', await signingKey(env),
        Buffer.from(sig, 'hex'), text.encode(read + id + '?expires=' + expires))) {
    return errorJson('无效或过期的卡片地址', 401);
  }
  const row = await env.DB.prepare(`
    SELECT a.content_type,a.r2_key FROM psychology_video_hit_assets a
    JOIN factory_users u ON u.id=a.owner_id AND u.active=1
    WHERE a.id=? AND a.cleanup_state='active'
  `).bind(id).first();
  const image = row && await env.ARCHIVE.get(row.r2_key);
  if (!image) return errorJson('卡片已不可用', 404);
  return new Response(image.body, {headers:{
    'Content-Type':row.content_type,
    'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff',
  }});
}

export async function handleStudioVariantImages(request, env, url, session) {
  if (url.pathname.startsWith(read)) return serveImage(request, env, url);
  if (!url.pathname.startsWith(upload)) return null;
  const user = session?.user;
  if (!user) return errorJson('请先登录', 401);
  if (user.role !== 'admin' || !['psychology-studio','psychology-video-hits'].every(k => user.sidebarModules?.includes(k)))
    return errorJson('需要心理学中心和素材库权限', 403);
  if (url.pathname === upload + 'library' && request.method === 'GET') {
    const batch = url.searchParams.get('batch') || '';
    const {results} = await env.DB.prepare(`
      SELECT i.id, i.batch, i.pos, i.title, i.prompt, i.state, i.note
      FROM ai_studio_images i LEFT JOIN psychology_video_hit_assets a ON a.id=i.id AND a.owner_id=i.owner
      WHERE i.owner=? AND i.state!='removed' AND (i.batch=? OR (i.state='completed' AND a.cleanup_state='active'))
      ORDER BY (i.batch=?) DESC, i.created DESC, i.pos LIMIT 36
    `).bind(user.id,batch,batch).all();
    return json({jobs:results, canGenerate:user.sidebarModules.includes('ai-image')});
  }
  const id = url.pathname.slice(upload.length);
  if (request.method !== 'PUT' || !UUID.test(id)) return errorJson('卡片上传参数有误');
  const response = await handleVideoHitAssets(request, env, new URL(local + id, url), session);
  if (!response.ok) return response;

  // A completed image in the existing gallery is kept until the owner removes
  // it. No generation is enqueued, and orphaned uploads retain normal cleanup.
  const now = Date.now();
  await env.DB.prepare(`
    INSERT INTO ai_studio_images(id,owner,batch,pos,title,caption,prompt,ratio,reference,state,created,updated)
    VALUES (?,?,?,0,'心理学卡片 · 本地上传','','','1:1','','completed',?,?)
    ON CONFLICT(id) DO NOTHING
  `).bind(id,user.id,'upload-'+id,now,now).run();
  return json({assetId:id,previewUrl:local + id + '/file'});
}
