import {parseCanvas,submitSingle,singleOutput} from './symphony-canvas.js';
// Image-only Creative Studio adapter, following xmyctk/studio-service and symphony-core.
const origin = 'https://ads.tiktok.com';
const cue = '/creative_bff_i18n/api/cue/';
function requireResult(ok, message, allowFallback=true) {
  if (!ok) throw Object.assign(new Error(message), {statusCode:502,allowFallback});
}

export function symphonyClient(env, {cookie, deviceId}) {
  const send = env.fetch || fetch;
  const fields = Object.fromEntries(cookie.split(';').map(s=>s.trim().split(/=(.*)/)));
  async function call(path, body, params={}) {
    const canvas=path.startsWith('/CreativeOne/SymphonyCanvas/');
    const url = new URL(path, origin);
    url.search = new URLSearchParams({aid:'585599',app_name:'creative_aio_client',
      device_platform:'web',device_id:deviceId,did:deviceId,...params,_t:Date.now()});
    const response = await send(url, {
      method:body?'POST':'GET', redirect:'manual', signal:AbortSignal.timeout(15000),
      headers:{Origin:origin,Referer:origin+'/creative/creativestudio/create',
        'Content-Type':'application/json',Cookie:cookie,'X-CSRFToken':fields.csrftoken||'',
        'X-TT-Token':fields.msToken||'',...(canvas?{'Agw-Js-Conv':'str'}:body?{'Agw-Js-Conv':'str','x-creative-source':'cue/i2v'}:{})},
      body:body?JSON.stringify(body):undefined
    }).catch(error=>{
      requireResult(false,['TimeoutError','AbortError'].includes(error.name)
        ? 'Symphony 连接超时，请稍后重试' : '工厂未能连接 Symphony，请稍后重试');
    });
    // Workers supports manual and follow only. Never forward session headers to a redirect.
    if (!response.ok) {
      const status=response.status;
      await response.body?.cancel();
      const detail=status>=300 && status<400 ? '重定向已停止，请核对登录状态'
        : status===401 ? '登录未通过，请更新登录信息'
        : status===403 ? '访问被拒绝，请确认账号有 Creative Studio 权限'
        : status===429 ? '请求过于频繁，请稍后重试' : '上游请求失败';
      requireResult(false,'Symphony HTTP '+status+'，'+detail,[401,408,429].includes(status) || status>=500);
    }
    const data = await (canvas?response.text().then(parseCanvas):response.json()).catch(()=>null);
    requireResult(data && typeof data==='object','Symphony 未返回有效 JSON，请核对服务状态');
    const code = Number(data?.code ?? data?.status_code ?? data?.Code ?? data?.BaseResp?.StatusCode ?? data?.data?.BaseResp?.StatusCode ?? 0);
    requireResult(data && [0,200].includes(code), code===10001114?'Symphony 今日额度已用完':code===38002001?'Symphony 未确认登录（38002001），请更新登录信息':'Symphony 请求失败，错误码 '+(Number.isSafeInteger(code)?code:'未知'),[10001114,38002001].includes(code));
    if ((canvas || path.startsWith(cue)) && !path.endsWith('history/tasks')) {
      const item=data.data ?? data;
      const reason=[item.error_message,item.fail_reason,item.failReason,item.status,item.message,data.message].join(' ');
      requireResult(!/policy|safety|moderat|violation|reject|违规|审核/i.test(reason),'Symphony 内容审核未通过',false);
    }
    return data.data ?? data;
  }
  return {
    async credits() {
      const data=await call('/CreativeOne/SymphonyPlatform/QueryUserCreditAccount');
      const value=(data.user_credit_account ?? data).credits;
      requireResult((typeof value==='number' || (typeof value==='string' && value.trim())) &&
        Number.isFinite(Number(value)),'Symphony 未返回可用积分',false);
      return Number(value);
    },
    async verify() {
      const r = await call('/CreativeOne/Client/ClientGetUserInfo');
      requireResult(r.userInfo||r.UserInfo||r.user_info||r.userId||r.user_id,'无法确认 Symphony 登录身份');
    },
    async generate(prompt, remote, remember, ratio) {
      // Old cue task IDs are read-only. Never submit new images through the four-output endpoint.
      if (typeof remote!=='string') {
        const api={send:(...args)=>send(...args),post:(path,body)=>call(path,body),get:(path,opts)=>call(path,null,opts.params)};
        let claimed=!!remote;
        try {
          if(!remote) {
            requireResult(await this.credits()>=1,'Symphony 积分不足');
            remote=await submitSingle(api,{id:crypto.randomUUID(),prompt,ratio},async identity=>{
              await remember(identity);
              claimed=true;
            });
          }
          const until=Date.now()+80000;
          do {
            const result=await singleOutput(api,remote);
            if(result.urls.length===1) return await download(send,result.urls[0]);
            await new Promise(resolve=>setTimeout(resolve,4000));
          } while(Date.now()<until);
          requireResult(false,'画布尚未返回结果，请稍后继续查询',false);
        } catch(error) {
          if(claimed) requireResult(false,'画布已提交或待确认，稍后只查询原任务',false);
          if(error.statusCode) throw error;
          requireResult(false,'画布创建或远端单图校验失败');
        }
      }
      const deadline = Date.now()+80000;
      for (let i=0; Date.now()<deadline; i++) {
        const result = await call(cue+'generate-task/check',null,{task_id:remote});
        const status = result.status ?? result.Status ?? result.task_status ?? result.taskStatus ?? result.draftTaskStatus;
        requireResult(!['failed','error','-1','3'].includes(String(status)),'Symphony 生成失败，请检查平台任务',!/(policy|safety|moderat|violation|reject|违规|审核)/i.test(JSON.stringify(result)));
        const ready = ['completed','success','finished','done','2'].includes(String(status));
        const draft = (result.draft_infos || result.draftInfos || []).find(d=>
          Number(d.draftTaskStatus ?? d.draft_task_status)===0 && (!taskId(d) || taskId(d)===remote));
        const url = imageUrl(draft) || (ready && imageUrl(result));
        if (url) return download(send,url);
        if (i%3===2) {
          const history = await call(cue+'history/tasks',{pageOffset:0,pageLimit:100,edited:false,sorted:2});
          const match = history.draft_infos?.find(d=>taskId(d)===remote && Number(d.draftType)===2 &&
            (Number(d.draftTaskStatus)===0 || d.status==='created'));
          if (imageUrl(match)) return download(send,imageUrl(match));
        }
        await new Promise(resolve=>setTimeout(resolve,4000));
      }
      requireResult(false,'Symphony 仍在生成，稍后重试同一任务以查询结果');
    }
  };
}
function imageUrl(row) {
  const set = row?.imageSrcSet || row?.image_src_set;
  return row?.imageUrl || row?.image_url || set?.origin || set?.webp || row?.previewLink ||
    row?.preview_url || row?.coverImage || (row?.draft_infos || row?.draftInfos)?.map(imageUrl).find(Boolean) ||
    row?.images?.map(v=>typeof v==='string'?v:imageUrl(v)).find(Boolean);
}
async function download(send, value) {
  let url;
  try { url=new URL(value); } catch { requireResult(false,'Symphony 未返回有效图片地址'); }
  requireResult(url?.protocol==='https:' && !url.port && !url.username && !url.password &&
    /\.(tiktokcdn|tiktokcdn-us|tiktokcdn-eu|tiktok|byteoversea|ibytedtos|ibyteimg|byteimg|bytedance|muscdn)\.com$/.test(url.hostname),
    'Symphony 未返回可信图片地址');
  const response = await send(url,{redirect:'manual',signal:AbortSignal.timeout(15000)}).catch(()=>null);
  requireResult(response,'Symphony 图片下载失败');
  const type = response.headers.get('content-type')?.split(';')[0];
  const limit = 16*1024*1024;
  requireResult(response.ok && ['image/png','image/jpeg','image/webp'].includes(type) &&
    Number(response.headers.get('content-length')||0)<=limit,'Symphony 图片不可用');
  const chunks = [];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    requireResult(size<=limit,'Symphony 图片过大');
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  const header = String.fromCharCode(...bytes.slice(0,12));
  requireResult(type==='image/png'?header.startsWith('\x89PNG'):type==='image/jpeg'?header.startsWith('\xff\xd8\xff'):
    header.startsWith('RIFF') && header.endsWith('WEBP'),'Symphony 图片格式无效');
  return {bytes,type};
}
