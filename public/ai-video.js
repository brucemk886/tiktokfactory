import {start} from './ai-studio.js';
const el=id=>document.getElementById(id);
const labels={seedance:'Seedance',muse:'Muse',queued:'排队中',processing:'生成中',saving:'入库中',review:'待核对',submitting:'提交中',cancelled:'已关闭',completed:'已入库',failed:'生成失败'};
let accounts=[],batch=crypto.randomUUID(),images=[],loading=false;
function node(tag,text,style=''){
 const n=document.createElement(tag);n.textContent=text;n.className=style;return n;
}
function button(name,action){
 const n=node('button',name);n.type='button';
 n.onclick=async()=>{n.disabled=true;try{await action();await refresh();}catch(e){alert(e.message);}finally{n.disabled=false;}};
 return n;
}
async function api(data){
 const res=await fetch('/api/ai-video',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
 const out=await res.json();
 if(!res.ok)throw Error(out.error||'操作失败，请刷新核对');
 return out;
}
const setup=id=>'请按 https://factory.tiktokaitool.com/ai-muse/setup 安装独立工厂连接器。设备编号 '+id+'。仅验证连接，暂不启用接单。';
function update(){
 const model=el('model').value,max=model==='muse'?30:15;
 el('duration').max=max;
 if(+el('duration').value>max)el('duration').value=max;
 const ready=accounts.filter(a=>a.model===model&&a.enabled&&a.blocked<=Date.now()&&(model!=='muse'||a.seen));
 el('info').textContent=ready.length?ready.length+' 个可用账号 · 4–'+max+' 秒 · '+(model==='muse'?'请确保设备已启用接单':'画幅将写入提示词，以平台实际结果为准'):'请在「生成账号」中添加、验证并启用 '+labels[model];
 el('submit').disabled=loading||!!window.referenceLoading||!ready.length;
}
function accountRow(a){
 const row=node('div','','av-item'),info=node('div',a.name);
 const paused=!a.enabled||a.blocked>Date.now();
 info.append(node('small',labels[a.model]+' · '+(!a.enabled?'已停用':paused?'额度不足或暂不可用':a.model==='muse'?(a.seen?'已验证':'等待验证'):'已启用')));
 row.append(info);
 if(a.model==='muse')row.append(button('复制安装说明',()=>navigator.clipboard.writeText(setup(a.id))));
 row.append(button(paused?'恢复':'停用',()=>api({action:'toggle',id:a.id,enabled:paused})));
 return row;
}
function jobRow(j){
 const row=node('div','','av-item'),info=node('div',j.title);
 info.append(node('small',[labels[j.model],j.name,j.duration+' 秒',new Date(j.created).toLocaleString()].filter(Boolean).join(' · ')));
 if(j.note)info.append(node('small',j.note));
 row.append(info,node('strong',labels[j.state],j.state));
 if(j.state==='completed'){
  const a=node('a','预览 ↗');a.href='/api/psychology-video-hits/videos/'+j.id+'/file';a.target='_blank';a.rel='noopener';row.append(a);
 }
 if(j.state==='queued'&&j.model!=='image')row.append(button('取消',()=>api({action:'cancel',id:j.id})));
 if(j.state==='review')row.append(button('关闭',()=>confirm('请先核对平台记录。关闭仅释放账号，不会取消平台任务或自动重发。')&&api({action:'close',id:j.id})));
 if(j.note.includes('重试入库'))row.append(button('重试入库',()=>api({action:'archive',id:j.id})));
 return row;
}
let seq=0;
async function refresh(){
 if(!el("jobs")){await window.aiReload?.();return;}
 const ticket=++seq;
 try{
  const data=await api();if(ticket!==seq)return;
  accounts=data.accounts;
  el('accounts').replaceChildren(...accounts.map(accountRow));
  el('jobs').replaceChildren(...data.jobs.map(jobRow));update();
 }catch(e){el('feedback').textContent=e.message;}
}
el('settings').onclick=()=>el('modal').showModal();
el('close').onclick=()=>el('modal').close();
el('modal').onclose=()=>{el('secret').hidden=true;el('key').value=el('token').value=el('message').textContent='';};
el('provider').onchange=()=>{
 el('auth').hidden=el('provider').value==='muse';
 el('save').textContent=el('auth').hidden?'创建设备':'验证并保存';
};
el('add').onsubmit=async e=>{
 e.preventDefault();el('message').textContent='';el('save').disabled=true;
 try{
  const model=el('provider').value;
  const r=await api({action:'add',model,name:el('name').value,...(model==='seedance'?{ttoId:el('tto').value,accessToken:el('token').value}:{})});
  el('name').value=el('token').value=el('tto').value='';
  el('secret').hidden=!r.token;
  if(r.token){el('key').value=r.token;el('instruction').value=setup(r.id);el('key').select();}
  await refresh();
 }catch(err){el('message').textContent=err.message;}finally{el('save').disabled=false;}
};
el('model').onchange=update;
el('create').oninput=()=>{batch=crypto.randomUUID();el('feedback').textContent='';};
window.useVideoImage=async id=>{
 const r=await fetch('/api/psychology-video-hits/assets/'+id+'/file');if(!r.ok)throw Error('图片读取失败，请重新选择');
 const f=await r.blob();if(f.size>4194304)throw Error('图片超过 4 MB，请压缩后重新选择');
 const dt=new DataTransfer();dt.items.add(new File([f],'reference.'+f.type.split('/')[1],{type:f.type}));el('images').files=dt.files;await el('images').onchange({target:el('images')});
};
el('images').onchange=async e=>{
 const files=[...e.target.files];images=[];el('thumbs').replaceChildren();
 if(files.length>4||files.some(f=>f.size>4194304)){e.target.value='';el('feedback').textContent='最多 4 张，每张不超过 4 MB';return;}
 loading=true;update();
 try{
  images=await Promise.all(files.map(f=>new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(f);})));
  for(const src of images){const img=node('img','');img.src=src;el('thumbs').append(img);}
 }catch{el('feedback').textContent='图片读取失败';}finally{loading=false;update();}
};
el('create').onsubmit=async e=>{
 e.preventDefault();if(loading||window.referenceLoading)return;
 const count=+el('count').value;
 if(!confirm('确认生成 '+count+' 条视频并消耗相应额度？成片会进入素材库，可供已有自动运营计划选用。'))return;
 loading=true;update();
 try{
  await api({action:'create',model:el('model').value,title:el('title').value,caption:el('caption').value,prompt:el('prompt').value,duration:+el('duration').value,ratio:el('ratio').value,images,count,batch,prompts:window.aiPrompts?.()});
  batch=crypto.randomUUID();location.assign('/ai-queue');
 }catch(err){el('feedback').textContent=err.message;}finally{loading=false;update();}
};
start({el,node,button,api,jobRow,labels,refresh,update});
if(['/ai-video','/ai-video.html','/ai-accounts'].includes(location.pathname)){update();refresh();setInterval(refresh,15000);}
