import { json, readJson, sha256Hex } from './http.js';
import { crypt } from './image-settings.js';
import { videoHitUser } from './psychology-video-hits.js';
import { plan } from './youtube.js';

const origin = 'https://factory.tiktokaitool.com';
const callback = origin + '/api/shorts/callback';
const graph = 'https://graph.instagram.com';
const day = 86400000;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const check = (ok, message, statusCode = 400) => {
  if (!ok) throw Object.assign(new Error(message), { statusCode });
};
const configured = e => !!(e.INSTAGRAM_APP_ID && e.INSTAGRAM_APP_SECRET && e.IMAGE_KEY_MASTER);
const key = (owner, account) => 'instagram:' + owner + ':' + account;
function access(u) {
  check(u?.role === 'admin' && ['psychology-studio','psychology-video-hits','psychology-publish'].every(m => u.sidebarModules?.includes(m)), '需要管理员、心理学中心、素材和发布权限', 403);
}
async function meta(url, options = {}) {
  const res = await fetch(url, { ...options, redirect:'error', signal:AbortSignal.timeout(20000) });
  const body = await res.json();
  check(res.ok && !body.error, 'Instagram 请求失败，请检查授权和媒体规格', 502);
  return body;
}
const api = (env, token, path, body) => meta(graph + '/' + (env.INSTAGRAM_GRAPH_VERSION || 'v23.0') + '/' + path, {
  headers: { Authorization:'Bearer ' + token },
  ...(body ? {method:'POST', body:new URLSearchParams(body)} : {})
});
async function grant(env, owner, account, token) {
  check(token.access_token && token.expires_in > 0, '授权无效');
  const { cipher, iv } = await crypt(env, { id:key(owner, account) }, token.access_token);
  return { cipher, iv, expires:Date.now() + Number(token.expires_in)*1000 };
}
async function connect(env, owner, params) {
  const state = await q(env.DB,'DELETE FROM ig_states WHERE state=? AND owner=? AND expires>? RETURNING owner',
    params.get('state') || '', owner, Date.now()).first();
  check(state && params.get('code'), '授权取消或过期，请返回出片记录重新连接');
  const form = new FormData();
  for (const [k,v] of Object.entries({client_id:env.INSTAGRAM_APP_ID, client_secret:env.INSTAGRAM_APP_SECRET,
    redirect_uri:callback, grant_type:'authorization_code', code:params.get('code')})) form.append(k,v);
  const short = await meta('https://api.instagram.com/oauth/access_token',{method:'POST',body:form});
  check(short.access_token, '授权未完成');
  const token = await meta(graph + '/access_token?' + new URLSearchParams({ grant_type:'ig_exchange_token',
    client_secret:env.INSTAGRAM_APP_SECRET, access_token:short.access_token }));
  const me = await api(env,token.access_token,'me?fields=user_id,username');
  const account = String(me.user_id || me.id);
  check(/^\d+$/.test(account) && me.username, '未获取 Instagram 专业账号');
  const g = await grant(env,owner,account,token);
  await q(env.DB,'INSERT OR REPLACE INTO ig_accounts(owner,account,username,cipher,iv,expires) VALUES(?,?,?,?,?,?)',
    owner,account,me.username,g.cipher,g.iv,g.expires).run();
  return Response.redirect(origin + '/psychology-studio-films?instagram=connected',303);
}

export async function shorts(request,env,user) {
  access(user);
  const owner = user.id, db = env.DB, url = new URL(request.url), now = Date.now();
  if (url.pathname === '/api/shorts/callback' && request.method === 'GET') {
    check(configured(env), 'Instagram 尚未配置');
    try { return await connect(env,owner,url.searchParams); }
    catch { return Response.redirect(origin + '/psychology-studio-films?instagram=failed',303); }
  }
  check(url.pathname === '/api/shorts','路径不存在',404);
  if (request.method === 'GET') {
    const yt = user.sidebarModules.includes('youtube') && !!(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET && env.IMAGE_KEY_MASTER);
    const [accounts,channels,jobs] = await Promise.all([
      q(db,'SELECT account,username,expires FROM ig_accounts WHERE owner=? ORDER BY username',owner).all(),
      yt ? q(db,'SELECT channel,title FROM yt_channels WHERE owner=? ORDER BY title',owner).all() : {results:[]},
      q(db,`SELECT j.state,j.note,j.publish_at,j.media,r.title,a.username FROM ig_reels j
        LEFT JOIN ig_accounts a ON a.owner=j.owner AND a.account=j.account
        LEFT JOIN psychology_studio_renders r ON r.id=j.film AND r.owner_id=j.owner
        WHERE j.owner=? ORDER BY j.updated DESC LIMIT 40`,owner).all()
    ]);
    return json({configured:configured(env),accounts:accounts.results,channels:channels.results,jobs:jobs.results});
  }
  check(request.method==='POST' && request.headers.get('origin')===url.origin &&
    request.headers.get('content-type')?.startsWith('application/json'), '请求来源无效',403);
  const b = await readJson(request);
  if (b.action==='disconnect' && typeof b.account==='string') {
    await eraseInstagram(env,owner,b.account);
    return json({ok:true});
  }
  check(b.action==='connect' && configured(env),'请先配置 Instagram 应用');
  const state = crypto.randomUUID();
  await db.batch([q(db,'DELETE FROM ig_states WHERE expires<?',now),
    q(db,'INSERT INTO ig_states VALUES(?,?,?)',state,owner,now+600000)]);
  return json({url:'https://www.instagram.com/oauth/authorize?' + new URLSearchParams({
    client_id:env.INSTAGRAM_APP_ID, redirect_uri:callback, response_type:'code', state,
    scope:'instagram_business_basic,instagram_business_content_publish', enable_fb_login:'0',force_authentication:'1'
  })});
}
export async function eraseInstagram(env,owner,account) {
  const clause = account ? ' AND account=?' : '', args = account ? [owner,account] : [owner];
  check(account === undefined || !!account,'账号无效');
  await env.DB.batch([q(env.DB,'DELETE FROM ig_states WHERE owner=?',owner),
    q(env.DB,'DELETE FROM ig_accounts WHERE owner=?'+clause,...args),
    q(env.DB,'DELETE FROM ig_reels WHERE owner=?'+clause,...args)]);
}

// These statements are committed in the same D1 batch as the TikTok reservation.
export async function crossPosts(env,user,config,batchId,entries) {
  access(user);
  const b = config.shorts, db = env.DB, owner = user.id, now = Date.now();
  const hit = entries[0]?.hit, asset = hit?.asset?.id, at = entries[0]?.scheduleAt * 1000;
  check(entries.length===1 && asset && b.approved===true && (b.instagram || b.youtube) && at>now+60000,'请确认一条成片并至少提前一分钟排期');
  const film = await q(db,`SELECT id,duration_sec FROM psychology_studio_renders WHERE owner_id=? AND video_asset_id=?
    AND video_source_id=? AND ratio='9:16' AND review='approved' AND status='done'`,owner,asset,hit.source.id).first();
  check(film && film.duration_sec>0 && film.duration_sec<=180,'仅支持已审核通过的 9:16 短视频，最长 180 秒');
  const statements = [];
  if (b.instagram) {
    check(configured(env) && typeof b.instagram==='string' && await q(db,'SELECT 1 FROM ig_accounts WHERE owner=? AND account=? AND expires>?',owner,b.instagram,now).first(),'请先连接 Instagram');
    check(film.duration_sec>=3 && typeof b.caption==='string' && b.caption.length<=2200,'Reels 至少 3 秒，文案最多 2200 字');
    statements.push(q(db,'INSERT INTO ig_reels(id,owner,account,asset,film,caption,publish_at,updated) VALUES(?,?,?,?,?,?,?,?)',
      batchId,owner,b.instagram,asset,film.id,b.caption,at,now));
  }
  if (b.youtube) {
    check(user.sidebarModules.includes('youtube') && env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET && env.IMAGE_KEY_MASTER &&
      typeof b.youtube==='string' && await q(db,'SELECT 1 FROM yt_channels WHERE owner=? AND channel=?',owner,b.youtube).first(),'请先连接 YouTube 频道');
    const [item] = plan({items:[{asset,title:b.title,description:b.description}],kids:b.kids,synthetic:b.synthetic,privacy:'scheduled',start:at,interval:1},now);
    statements.push(q(db,`INSERT INTO yt_uploads(id,owner,channel,asset,title,description,privacy,publish_at,kids,synthetic,created,updated)
      VALUES(?,?,?,?,?,?,'scheduled',?,?,?,?,?)`,crypto.randomUUID(),owner,b.youtube,asset,item.title,item.description,at,+b.kids,+b.synthetic,now,now));
  }
  return statements;
}

// Only Meta's temporary, unguessable download URL can read this single MP4.
export async function reelFile(request,env) {
  const ticket = new URL(request.url).pathname.split('/').pop();
  const unavailable = () => new Response(null,{status:404});
  if (!['GET','HEAD'].includes(request.method) || !/^[a-f0-9-]{36}$/.test(ticket)) return unavailable();
  const file = await q(env.DB,`SELECT a.r2_key FROM ig_reels j JOIN psychology_video_assets a ON a.id=j.asset
    JOIN psychology_studio_renders r ON r.id=j.film AND r.owner_id=j.owner AND r.video_asset_id=a.id
    WHERE j.ticket=? AND j.expires>? AND j.state IN ('sending','processing') AND a.cleanup_state='active'
    AND a.status='ready' AND r.review='approved'`,await sha256Hex(ticket),Date.now()).first();
  if (!file) return unavailable();
  const o = request.method==='HEAD' ? await env.ARCHIVE.head(file.r2_key) : await env.ARCHIVE.get(file.r2_key,{range:request.headers});
  if (!o) return unavailable();
  const headers = new Headers({'Content-Type':'video/mp4','Cache-Control':'private, no-store','Accept-Ranges':'bytes','Content-Length':String(o.size)});
  if (o.range?.length) {
    headers.set('Content-Range',`bytes ${o.range.offset}-${o.range.offset+o.range.length-1}/${o.size}`);
    headers.set('Content-Length',String(o.range.length));
  }
  return new Response(o.body || null,{headers,status:headers.has('Content-Range')?206:200});
}

async function refresh(env,row) {
  const id = key(row.owner,row.account);
  const old = await crypt(env,{...row,id});
  const token = await meta(graph+'/refresh_access_token?'+new URLSearchParams({grant_type:'ig_refresh_token',access_token:old}));
  const g = await grant(env,row.owner,row.account,token);
  await q(env.DB,'UPDATE ig_accounts SET cipher=?,iv=?,expires=? WHERE owner=? AND account=? AND iv=?',
    g.cipher,g.iv,g.expires,row.owner,row.account,row.iv).run();
}
async function send(env,j) {
  const db = env.DB;
  let publishing = false;
  try {
    access(await videoHitUser(db,{id:j.owner}));
    const row = await q(db,`SELECT a.* FROM ig_accounts a JOIN psychology_studio_renders r ON r.owner_id=a.owner
      WHERE a.owner=? AND a.account=? AND a.expires>? AND r.id=? AND r.review='approved' AND r.video_asset_id=? AND r.status='done'`,
      j.owner,j.account,Date.now(),j.film,j.asset).first();
    check(row,'请核对授权和审核状态');
    const token = await crypt(env,{...row,id:key(j.owner,j.account)});
    if (!j.container) {
      const ticket = crypto.randomUUID();
      await q(db,'UPDATE ig_reels SET ticket=?,expires=? WHERE id=? AND state=\'sending\'',await sha256Hex(ticket),Date.now()+3600000,j.id).run();
      const created = await api(env,token,j.account+'/media',{media_type:'REELS',caption:j.caption,video_url:origin+'/api/shorts/file/'+ticket});
      check(created.id,'未取得容器');
      await q(db,"UPDATE ig_reels SET state='processing',container=?,updated=? WHERE id=? AND state='sending'",String(created.id),Date.now(),j.id).run();
      return;
    }
    const status = await api(env,token,j.container+'?fields=status_code');
    if (status.status_code==='IN_PROGRESS' && j.expires>Date.now()) {
      await q(db,"UPDATE ig_reels SET state='processing',updated=? WHERE id=? AND state='sending'",Date.now(),j.id).run();
      return;
    }
    check(status.status_code==='FINISHED','容器未就绪');
    if (j.publish_at>Date.now()) {
      await q(db,"UPDATE ig_reels SET state='ready',ticket=NULL,updated=? WHERE id=? AND state='sending'",Date.now(),j.id).run();
      return;
    }
    const claimed = await q(db,"UPDATE ig_reels SET state='publishing',ticket=NULL,updated=? WHERE id=? AND state='sending' RETURNING id",Date.now(),j.id).first();
    if (!claimed) return;
    publishing = true;
    const result = await api(env,token,j.account+'/media_publish',{creation_id:j.container});
    check(result.id,'结果未确认');
    await q(db,"UPDATE ig_reels SET state='published',media=?,updated=? WHERE id=?",String(result.id),Date.now(),j.id).run();
  } catch {
    await q(db,'UPDATE ig_reels SET state=?,ticket=NULL,note=?,updated=? WHERE id=?',
      publishing?'unknown':'failed',publishing?'请在 Instagram 确认结果，避免重复发布':'请检查账号授权、成片审核和视频规格',Date.now(),j.id).run();
  }
}
export async function tickReels(env) {
  if (!configured(env)) return;
  const db = env.DB, now = Date.now();
  await q(db,`UPDATE ig_reels SET state=CASE state WHEN 'publishing' THEN 'unknown' ELSE 'failed' END,
    note='任务中断，请在 Instagram 核实',ticket=NULL WHERE state IN ('sending','publishing') AND updated<?`,now-300000).run();
  const due = await q(db,`SELECT * FROM ig_accounts WHERE expires>? AND expires<? ORDER BY expires LIMIT 2`,now,now+7*day).all();
  for (const row of due.results) { try { await refresh(env,row); } catch { /* Keep the valid grant until expiry. */ } }
  for (let i=0;i<3;i++) {
    const j = await q(db,`UPDATE ig_reels SET state='sending',updated=? WHERE id=(
      SELECT id FROM ig_reels WHERE (state='queued' AND publish_at<=?) OR (state='processing' AND updated<?)
        OR (state='ready' AND publish_at<=?) ORDER BY publish_at LIMIT 1) RETURNING *`,now,now+300000,now-45000,now).first();
    if (!j) break;
    await send(env,j);
  }
}
