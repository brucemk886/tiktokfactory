// Adapted from xmyctk canvas-direct, canvas-sync and canvas.
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'

// Only handles document sync on an already authorized connection. Ignore awareness
// and other control messages. Never use a local edit as proof of remote persistence.
export function canvasDocument(room){
 if(typeof room!=='string'||!room||room.length>256)throw Error('无效画布文档')
 const doc=new Y.Doc()
 function frame(write,payload){
   const e=enc.createEncoder()
   enc.writeVarString(e,room)
   enc.writeVarUint(e,0)
   write(e,payload)
   return enc.toUint8Array(e)
 }
 function receive(bytes){
   if(!(bytes instanceof Uint8Array)||bytes.length>8*1024*1024)throw Error('画布消息无效')
   const d=dec.createDecoder(bytes)
   if(dec.readVarString(d)!==room)throw Error('画布文档不匹配')
   if(dec.readVarUint(d)!==0)return {ignored:true}
   const kind=dec.readVarUint(d)
   const data=dec.readVarUint8Array(d)
   if(dec.hasContent(d))throw Error('画布消息长度异常')
   if(kind===sync.messageYjsSyncStep1)return {reply:frame((e,sv)=>sync.writeSyncStep2(e,doc,sv),data)}
   if(kind!==sync.messageYjsSyncStep2&&kind!==sync.messageYjsUpdate)throw Error('未知画布同步消息')
   Y.applyUpdate(doc,data,'remote')
   return {snapshot:kind===sync.messageYjsSyncStep2}
 }
 return {doc,receive,request:()=>frame(sync.writeSyncStep1,doc),update:bytes=>frame(sync.writeUpdate,bytes)}
}

export function readImageSettings(node){
 const config=JSON.parse(node.get('configJSON'))
 const {aspectRatio:ratio,generationCount:count,model}=config
 if(model!=='gemini'||!['9:16','16:9','1:1'].includes(ratio)||count!==1)throw Error('画布单图设置不符')
 return {model,ratio,count}
}

export function createSingleNode(doc,projectID,nodeID,prompt,ratio){
 if(!/^\d{16,21}$/.test(projectID)||!/^\d{16,19}$/.test(nodeID)||typeof prompt!=='string'||!prompt.trim()||prompt.length>3000)throw Error('新画布参数无效')
 const canvas=doc.getMap('canvas')
 if((canvas.has('projectID')&&canvas.get('projectID')!==projectID)||['nodes','edges'].some(k=>canvas.has(k)&&(!(canvas.get(k) instanceof Y.Map)||canvas.get(k).size)))throw Error('只允许向空白新画布添加节点')
 const node=new Y.Map(),nodes=canvas.get('nodes')??new Y.Map(),input=new Y.Map()
 doc.transact(()=>{
   if(!canvas.has('nodes'))canvas.set('nodes',nodes)
   if(!canvas.has('edges'))canvas.set('edges',new Y.Map())
   nodes.set(nodeID,node)
   node.set('nodeID',nodeID)
   node.set('nodeType',2)
   node.set('nodeRole',1)
   node.set('position',{x:0,y:0})
   node.set('prompt',input)
   input.set('prompt',new Y.Text(prompt))
   node.set('configJSON',JSON.stringify({aspectRatio:ratio,capabilityType:1,generationMode:1,generationCount:1,model:'gemini'}))
   node.set('title','Image 1')
   canvas.set('projectID',projectID)
 })
 return Y.encodeStateAsUpdate(doc)
}
export function readSingleNode(doc,id,nodeID){
 const canvas=doc.getMap('canvas'),nodes=canvas.get('nodes'),edges=canvas.get('edges')
 if(canvas.get('projectID')!==id||!nodes||!edges||nodes.size!==edges.size+1||edges.size>4)throw Error('画布内容已更改')
 const node=nodes.get(nodeID)
 if(node?.get('nodeID')!==nodeID||node.get('nodeType')!==2||node.get('nodeRole')!==1)throw Error('画布节点异常')
 const text=node.get('prompt')?.get('prompt')
 if(!(text instanceof Y.Text))throw Error('未找到节点提示词')
 if(edges.size)throw Error('画布节点关联异常')
 return {projectID:id,nodeID,prompt:text.toString(),...readImageSettings(node)}
}
export async function syncProject(api,id,inspect){
 if(!/^\d{16,21}$/.test(id))throw Error('画布编号无效')
 const response=await api.post('/CreativeOne/SymphonyCanvas/CreateCollaborationTicket',{projectID:id})
 const data=response.data??response
 const grant=data.ticket??data.collaborationTicket??data.accessTicket??data.token
 if(typeof grant!=='string'||!grant)throw Error('画布协作授权未确认')
 const room='project:'+id
 const upgrade=await api.send('https://ads.tiktok.com/creative_canvas/collaboration?project_id='+id,{headers:{Upgrade:'websocket',Origin:'https://ads.tiktok.com'},redirect:'manual',signal:AbortSignal.timeout(12000)})
 const ws=upgrade.webSocket
 if(!ws)throw Error('画布连接失败 '+upgrade.status)
 const peer=canvasDocument(room)
 let timer
 try{
   ws.binaryType='arraybuffer'
   ws.accept()
   return await new Promise((resolve,reject)=>{
     let ready=false,inspected=false
     const fail=message=>reject(Error(message))
     timer=setTimeout(()=>fail(ready?'画布同步超时':'画布授权超时'),12000)
     ws.addEventListener('close',e=>fail('画布连接关闭 '+e.code))
     ws.addEventListener('error',()=>fail('画布连接错误'))
     ws.addEventListener('message',e=>{
       try{
         const bytes=new Uint8Array(e.data),d=dec.createDecoder(bytes)
         if(dec.readVarString(d)!==room)return
         const type=dec.readVarUint(d)
         if(type===2){
           if(dec.readVarUint(d)!==2)return fail('画布授权未通过')
           ready=true
           ws.send(peer.request())
         }else if(type===0&&ready){
           const result=peer.receive(bytes)
           if(result.reply)ws.send(result.reply)
           if(result.snapshot&&!inspected){
             inspected=true
             resolve(inspect(peer.doc,update=>ws.send(peer.update(update))))
           }
         }
       }catch{fail('无法解读画布同步数据')}
     })
     const out=enc.createEncoder()
     enc.writeVarString(out,room)
     enc.writeVarUint(out,2)
     enc.writeVarUint(out,0)
     enc.writeVarString(out,grant)
     ws.send(enc.toUint8Array(out))
   })
 }finally{clearTimeout(timer);peer.doc.destroy();try{ws.close()}catch{}}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export async function prepareSingle(api,task){
 const name='Factory '+task.id
 const result=await api.post('/CreativeOne/SymphonyCanvas/CreateProject',{name})
 const data=result.data??result
 const id=data.projectID??data.project?.projectID
 if(!/^\d{16,21}$/.test(id)||typeof id!=='string')throw Error('未获得新画布编号')
 return fillSingle(api,task,id)
}
async function fillSingle(api,task,id){
 const key=String(100000000000000000n+crypto.getRandomValues(new BigUint64Array(1))[0]%900000000000000000n)
 await syncProject(api,id,async(doc,send)=>{
   send(createSingleNode(doc,id,key,task.prompt,task.ratio))
   await wait(1200)
 })
 const node=await syncProject(api,id,doc=>readSingleNode(doc,id,key))
 if(node.prompt!==task.prompt||node.ratio!==task.ratio)throw Error('新画布提示词不匹配')
 return node
}
export async function singleOutput(api,{projectID,nodeID}){
 const {assets,pagination}=await listProjectAssets(api,projectID)
 if(pagination.hasMore||assets.length>1)throw Error('独立项目出现额外素材')
 const rows=assets.filter(a=>a.nodeID===nodeID&&a.assetType===1&&a.nodeRunID)
 if(!rows.length)return {status:'processing',urls:[]}
 return queryCanvasImage(api,{assetID:rows[0].assetID,sourceNodeRunID:rows[0].nodeRunID})
}
const root='/CreativeOne/SymphonyCanvas/'
const validID=id=>typeof id==='string'&&id.length>0&&id.length<=256&&!/\s/.test(id)
function requireState(ok,message){if(!ok)throw Error(message)}

// Match complete JSON strings first so digits inside prompts and URLs stay untouched.
export function parseCanvas(text){
 return JSON.parse(text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g,
   token=>/^-?\d{16,}$/.test(token)?JSON.stringify(token):token))
}
export async function listProjectAssets(api,projectID,page=1){
 requireState(validID(projectID)&&Number.isSafeInteger(page)&&page>0,'画布或页码无效')
 const result=await api.get(root+'MGetProjectAssets',{params:{projectID,limit:10,page,sortField:1,sortOrder:2,assetTypes:'1,2,3'}})
 const data=result.data??result
 requireState(Array.isArray(data.assets)&&typeof data.pagination?.hasMore==="boolean","画布素材列表异常")
 return data
}

// Use only output IDs linked to this execution by the project synchronizer.
// executionRunID and sourceNodeRunID are different identifiers.
export async function queryCanvasImage(api,{assetID,sourceNodeRunID}){
 requireState(validID(assetID)&&validID(sourceNodeRunID),'缺少画布输出关联')
 const response=await api.post(root+'MGetCanvasAssets',{assetIDs:[assetID]})
 const asset=(response?.data??response)?.assets?.find(row=>row.asset?.assetID===assetID&&row.asset.sourceNodeRunID===sourceNodeRunID)?.asset
 const urls=[]
 for(const media of asset?.media||[]){
   const src=media.previewImageSrcSet
   for(const value of [src?.origin,src?.webp]){
     if(typeof value!=='string'||!URL.canParse(value))continue
     const u=new URL(value)
     if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/[.](tiktokcdn(-us|-eu)?|tiktok|byteimg|ibyteimg|byteoversea)[.]com$/.test(u.hostname)){
       urls.push(value)
       break
     }
   }
 }
 requireState((asset?.media?.length??0)<=1 && urls.length<=1,'画布返回多份素材，请核对实际出图数量')
 return {status:urls.length?'completed':'processing',urls}
}

// The caller persists this identity before the only billable operation.
export async function submitSingle(api,task,remember){
 const node=await prepareSingle(api,task)
 if(node.model!=='gemini'||node.count!==1||node.ratio!==task.ratio||node.prompt!==task.prompt)
   throw Error('远端画布单图参数不符')
 const remote={projectID:node.projectID,nodeID:node.nodeID,requestID:task.id}
 await remember(remote)
 const result=await api.post(root+'SubmitExecution',{
   projectID:remote.projectID,selectedNodeIDs:[remote.nodeID],clientRequestID:task.id
 })
 if(result.accepted!==true||!validID(result.executionRunID))throw Error('未确认画布执行')
 return remote
}
