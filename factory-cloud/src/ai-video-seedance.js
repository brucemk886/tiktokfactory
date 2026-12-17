// https://business-api.tiktok.com/portal/docs/api-reference-symphony/v2.0


export function official({ttoId,accessToken},request){
 if(!/^\d{1,32}$/.test(ttoId)||!/^\S{1,4096}$/.test(accessToken)||!accessToken)throw Error('请填写有效的 TTO ID 和 Access Token')
 const send=request
 async function call(path,body,params){
   const url=new URL('https://business-api.tiktok.com/open_api/v2.0/symphony/'+path)
   if(params)url.search=new URLSearchParams({tto_id:ttoId,...params})
   const res=await send(url,{method:body?'POST':'GET',headers:{'Access-Token':accessToken,'Content-Type':'application/json'},
     body:body?JSON.stringify({tto_id:ttoId,...body}):undefined,redirect:'manual',signal:AbortSignal.timeout(30000)})
     .catch(()=>{throw Error('Symphony API 连接失败，请检查网络及代理')})
   if(!res.ok)throw Error('Symphony API 返回 HTTP '+res.status)
   const r=await res.json().catch(()=>null)
   if(!r?.data||r.code!==0)throw Error('Symphony API 请求失败，错误码 '+(Number(r?.code)||'未知')+'，请核对授权、额度和参数')
   return r.data
 }
 return {
   credits:()=>call('credit/get/',null,{}),
   verify:()=>call('task/get/',null,{page_size:1}),
   async create({type,prompt,images,videos,duration,variant='standard'}){
     const content=prompt?[{type:'TEXT',text:prompt}]:[]
     images.forEach((url,i)=>content.push({type:'IMAGE',image:{url},role:type==='R2V'?'REFERENCE_IMAGE':i?'LAST_FRAME':'FIRST_FRAME'}))
     for(const url of videos)content.push({type:'VIDEO',video:{url},role:'REFERENCE_VIDEO'})
     const data=await call('video/task/create/',{payment_method:'BONUS_CREDITS',model:{standard:'SEEDANCE_2_0',fast:'SEEDANCE_2_0_FAST',mini:'SEEDANCE_2_0_MINI'}[variant],duration,content})
     const taskId=data.tasks?.[0]?.task_id??data.task_id
     if(typeof taskId!=='string'||!taskId)throw Error('官方 API 未返回任务 ID，请先核对平台记录')
     return taskId
   },
   async query(id){
     const data=await call('task/get/',null,{filtering:JSON.stringify({task_ids:[id]})})
     const task=data.list?.find(t=>t.task_id===id)
     if(!task)throw Error('官方 API 暂未查到此任务，请稍后刷新')
     const status={SUCCEEDED:'completed',FAILED:'failed',CANCELLED:'failed',EXPIRED:'failed',QUEUED:'processing',RUNNING:'processing'}[task.task_status]
     if(!status)throw Error('官方 API 返回未知任务状态')
     return {status,url:task.video?.video}
   }
 }
}
