(()=>{
'use strict';const $=id=>document.getElementById(id);let catalog=null,busy=false;
const status=(text,error=false)=>{$('status').textContent=text;$('status').dataset.error=String(error);};
async function api(path,method='GET',body={}){const r=await fetch('/api/factory-api/'+path,{method,credentials:'same-origin',headers:{'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw new Error(data.error||'请求失败');return data;}
function controls(){
 $('createKey').disabled=busy||!$('secretBox').hidden;
 for(const button of $('keyMeta').querySelectorAll('button'))button.disabled=busy;
}
async function metadata(){
 const {keys}=await api('keys');
 $('keyMeta').replaceChildren();
 if(!keys.length)$('keyMeta').textContent='尚未创建项目密钥。';
 for(const key of keys){
  const row=document.createElement('div');
  row.className='project-key-row';
  const name=document.createElement('strong'),prefix=document.createElement('code'),time=document.createElement('span'),button=document.createElement('button');
  name.textContent=key.name;
  prefix.textContent=key.prefix+'…';
  time.textContent='创建于 '+new Date(key.createdAt).toLocaleString('zh-CN');
  button.textContent='撤销';
  button.onclick=()=>mutate(key);
  row.append(name,prefix,time,button);
  $('keyMeta').append(row);
 }
 controls();
}
function clearSecret(){$('secret').value='';$('secretBox').hidden=true;controls();}
async function confirmAction(key){
 $('confirmText').textContent='撤销「'+key.name+'」('+key.prefix+'…) 后，使用它的应用将立即失去访问权限。其他密钥不受影响。';
 const dialog=$('keyConfirm');
 dialog.returnValue='';
 dialog.showModal();
 return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true}));
}
async function mutate(key){
 if(busy)return;
 const name=$('keyName').value.trim();
 if(key&&!await confirmAction(key))return;
 if(!key&&!name){status('请填写密钥名称。',true);$('keyName').focus();return;}
 busy=true;controls();
 try{
  if(key){
   await api('keys?'+new URLSearchParams({id:key.id,prefix:key.prefix}),'DELETE');
   if($('secret').value.startsWith(key.prefix))clearSecret();
   status('已撤销「'+key.name+'」，其他密钥仍可使用。');
  }else{
   const data=await api('keys','POST',{name});
   $('secret').value=data.apiKey;
   $('secretBox').hidden=false;
   $('keyName').value='';
   status('新密钥仅显示这一次，请复制保存。已有密钥仍可使用。');
  }
  try{await metadata();}catch{status('操作已完成，列表刷新失败。请先保存新密钥，再刷新页面。',true);}
 }catch(e){status(e.message,true);}
 finally{busy=false;controls();}
}
async function copy(text,label){try{await navigator.clipboard.writeText(text);status(label+'已复制。');}catch{status('复制失败，请手动选择内容复制。',true);}}
function guide(){return ['Local Factory 项目统一 API','入口：'+catalog.endpoint,'鉴权：'+catalog.authentication,...catalog.instructions,'读取完整目录：GET '+catalog.endpoint,'写入状态查询：POST '+catalog.endpoint+' '+JSON.stringify(catalog.requestStatus),'模块：',...catalog.modules.map(m=>m.module+'（'+m.name+'）：'+m.actions.map(a=>a.action).join(', ')),'示例：',JSON.stringify({module:'photo-factory',action:'directions.list',params:{}},null,2)].join('\n\n');}
function render(){const module=catalog.modules.find(m=>m.module===$('module').value);$('actions').replaceChildren();$('actionCount').textContent=module?module.actions.length+' 个操作 · 共用项目密钥':'';for(const action of module?.actions||[]){const detail=document.createElement('details'),summary=document.createElement('summary'),name=document.createElement('strong'),kind=document.createElement('small'),description=document.createElement('span');name.textContent=action.action;kind.textContent=action.mutates?'写入 / 执行':'查询';description.textContent=action.description;summary.append(name,kind,description);const pre=document.createElement('pre');pre.textContent=JSON.stringify(action.example,null,2);detail.append(summary,pre);if(action.notes){const note=document.createElement('p');note.textContent=action.notes;detail.append(note);}const fields=document.createElement('p');fields.className='api-help';fields.textContent='query 可用字段：'+(action.params.query.join('、')||'无');detail.append(fields);$('actions').append(detail);}}
$('keyForm').onsubmit=e=>{e.preventDefault();mutate();};$('copyKey').onclick=()=>copy($('secret').value,'密钥');$('hideKey').onclick=clearSecret;$('copyGuide').onclick=()=>copy(guide(),'AI 调用说明');$('module').onchange=render;
$('downloadCatalog').onclick=()=>{const blob=new Blob([JSON.stringify(catalog,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='factory-api-catalog.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
addEventListener('pagehide',clearSecret);
Promise.all([metadata(),api('catalog')]).then(([,data])=>{catalog=data;$('endpoint').value=data.endpoint;$('sample').textContent=JSON.stringify({module:'psychology',action:'topics.list',params:{query:{template:'all',page:1}}},null,2);for(const m of data.modules){const o=document.createElement('option');o.value=m.module;o.textContent=m.name;$('module').append(o);}render();$('copyGuide').disabled=false;$('downloadCatalog').disabled=false;status('配置已加载。');}).catch(e=>status(e.message,true));
})();
