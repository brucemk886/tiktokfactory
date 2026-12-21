import {readWebsiteFunnel} from './psychology-website-funnel.js';
import {createWebsiteLinks,readWebsiteLinks,readWebsiteLinkAccounts} from './psychology-website-links.js';
import { json, errorJson, readJson } from './http.js';
import { handleConversionCampaign } from './psychology-conversion.js';
import { PRODUCTION_SESSION, websiteWindow, websitePage, readWebsiteAnalytics } from './psychology-website-data.js';


// Access is guarded by the website campaign owner check and studio grant.
// Match all four attribution fields. Return only counts for this creator's versions.
async function studioOutcomes(env,user,url,now){
 const member=await env.DB.prepare("SELECT sidebar_modules_json AS modules FROM factory_users WHERE id=? AND username=? AND active=1 AND role='admin'").bind(user.id,user.username).first();
 if(!member||!JSON.parse(member.modules).includes('psychology-studio')) return errorJson('需要心理学创作权限。',403);
 const ids=[...new Set(url.searchParams.get('studioVersions').split(','))];
 if(!ids.length||ids.length>24||ids.some(id=>!/^v-[a-f0-9-]{36}$/.test(id)))return errorJson('版本参数无效。',400);
 const {results:versions}=await env.DB.prepare(`SELECT id,topic_id,platform FROM psychology_studio_versions
  WHERE owner_id=? AND deleted_at=0 AND id IN (SELECT value FROM json_each(?)) AND json_extract(draft_json,'$.goal')='site_traffic'`).bind(user.id,JSON.stringify(ids)).all();
 if(versions.length!==ids.length)return errorJson('请刷新当前版本列表。',403);
 if(!env.DEEP_PERSONA_DB)return errorJson('独立站数据尚未连接。',503);
 const {start,end}=websiteWindow(new URLSearchParams({period:'30d'}),now);
 const q=env.DEEP_PERSONA_DB.prepare(`WITH requested AS (
  SELECT json_extract(value,'$.id') id,json_extract(value,'$.topic_id') topic,json_extract(value,'$.platform') platform FROM json_each(?)
 )
 SELECT v.id,COUNT(*) started,
  SUM(s.completed_at IS NOT NULL OR EXISTS(SELECT 1 FROM quiz_events e WHERE e.session_id=s.id AND e.event_name='email_gate_viewed')) finished,
  SUM(EXISTS(SELECT 1 FROM quiz_reports r JOIN payment_orders o ON o.report_id=r.id WHERE r.session_id=s.id AND o.livemode=1
    AND o.amount_cents>0 AND o.paid_at IS NOT NULL AND o.status IN ('paid','refunded'))) paid
 FROM requested v JOIN quiz_attribution a ON a.content=v.id AND a.campaign=v.topic AND a.medium=v.platform
 AND a.source=CASE WHEN v.platform='tiktok' THEN 'tiktok' ELSE 'youtube' END
 JOIN quiz_sessions s ON s.id=a.session_id WHERE ${PRODUCTION_SESSION} AND datetime(s.started_at)>=datetime(?) AND datetime(s.started_at)<datetime(?)
 GROUP BY v.id`).bind(JSON.stringify(versions),start,end);
 const [result]=await env.DEEP_PERSONA_DB.batch([q]);
 return json({counts:result.results},200,{'Cache-Control':'private, no-store'});
}

export const WEBSITE_ANALYTICS_PATH='/api/psychology-website';
export async function handlePsychologyWebsite(request,env,url,session,{now=Date.now()}={}){
 if(url.pathname===WEBSITE_ANALYTICS_PATH+'/receiving')return (await import('./psychology-imported-photos.js')).handleImportedPhotos(request,env,url,session,{now,website:true});
 const linkRequest=url.pathname===WEBSITE_ANALYTICS_PATH+'/links',creating=linkRequest&&request.method==='POST';
 if(url.pathname!==WEBSITE_ANALYTICS_PATH&&!linkRequest)return null;
 if(!session?.user)return errorJson('请先登录。',401);
 if(linkRequest?!['GET','POST'].includes(request.method):request.method!=='GET')return errorJson('不支持此操作。',405);
 if(creating&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return errorJson('请求来源无效。',403);
 try{
  // Reuse fresh module/project/owner checks, including revoked account grants.
  const contextUrl=new URL('/api/psychology-autopilot/conversion',url);
  const response=await handleConversionCampaign(new Request(contextUrl),env,contextUrl,session.user,{now,module:'psychology-website'});
  if(!response.ok)return response;
  const context=await response.json();
  const campaign=await env.DB.prepare('SELECT owner FROM psychology_conversion_campaigns WHERE project_key=?').bind(context.projectId).first();
  if(!campaign||campaign.owner!==session.user.username)return errorJson(linkRequest?'仅心理学转化项目负责人可管理主页链接。':'仅心理学转化项目负责人可查看全站订单与流量。',403);
  if(!linkRequest&&url.searchParams.has('studioVersions'))return await studioOutcomes(env,session.user,url,now);
  if(linkRequest){
   let result={};if(creating){const body=await readJson(request);if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>key!=='connectionIds'))return errorJson('仅支持选择生成短链接的账号。',400);result=await createWebsiteLinks(env.DB,context,now,body.connectionIds);}
   return json({...result,accounts:await readWebsiteLinkAccounts(env.DB,context)},200,{'Cache-Control':'private, no-store'});
  }
  const receiving=await env.DB.prepare('SELECT config_json,enabled FROM psychology_imported_photo_settings WHERE owner=?').bind(session.user.username).first();
  if(receiving){const cfg=JSON.parse(receiving.config_json),receivers=cfg.receivers||[];if(cfg.receiversConfigured||receivers.length){context.config={...context.config,receivers,enabled:Boolean(receiving.enabled)};context.summary={...context.summary,selectedReceivers:receivers.length};}}
  const window=websiteWindow(url.searchParams,now);
  const paging={sourcePage:websitePage(url.searchParams,'sourcePage'),orderPage:websitePage(url.searchParams,'orderPage')};
  if(!env.DEEP_PERSONA_DB)return errorJson('独立站数据尚未连接。',503);
  const source=env.DEEP_PERSONA_DB.withSession?env.DEEP_PERSONA_DB.withSession('first-primary'):env.DEEP_PERSONA_DB;
  const [data,links]=await Promise.all([readWebsiteAnalytics(source,window,context,paging,now),readWebsiteLinks(env.DB,context,window)]);
  data.funnel=await readWebsiteFunnel(env.DB,source,context,links,window,now);
  const byId=new Map(links.map(link=>[link.connectionId,link]));
  data.receivers=data.receivers.map(account=>({...account,trackingUrl:byId.get(account.connectionId)?.trackingUrl||null}));
  const accounts=new Map(data.accounts.map(account=>[account.connectionId,account]));
  for(const link of links){
   const account=context.accounts.find(a=>a.connectionId===link.connectionId);
   const value=accounts.get(link.connectionId)||{connectionId:link.connectionId,username:account.username,name:account.name,started:0,finished:0,paidSessions:0,orders:0};
   accounts.set(link.connectionId,{...value,linkVisits:link.visits});
  }
  data.accounts=[...accounts.values()].map(account=>({...account,linkVisits:byId.has(account.connectionId)?account.linkVisits:null}));
  data.links={rows:links,visits:links.reduce((sum,row)=>sum+row.visits,0),filtered:links.reduce((sum,row)=>sum+row.filtered,0)};
  data.definitions.linkVisits='短链接访问从创建后开始统计，过滤已识别机器人与预加载，重复访问仍计数；不是 TikTok 官方点击量、独立访客或成功进站量。未经过短链接的历史访问无法补算。';
  return json(data,200,{'Cache-Control':'private, no-store'});
 }catch(error){
  if([400,403].includes(error.statusCode))return errorJson(error.message,error.statusCode);
  console.error(JSON.stringify({event:'psychology-website-read-failed',message:String(error.message).slice(0,240)}));
  return errorJson(linkRequest?'主页短链接暂时不可用，请刷新后重试；已生成的链接会保留。':'独立站数据暂时读取失败，请稍后刷新；未将缺失数据记为零。',503);
 }
}
