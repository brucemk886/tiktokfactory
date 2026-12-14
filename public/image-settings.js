const $ = id => document.getElementById(id);
let state, editing, busy=false;
function notice(text,error=false) {
  $('notice').textContent=text;
  $('notice').classList.toggle('error',error);
}
async function api(body) {
  const response=await fetch('/api/image-settings',{
    cache:'no-store',redirect:'error',
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,revision:state.revision})}:{})
  });
  const data=await response.json();
  if(!response.ok) throw new Error(data.error || '保存失败，请刷新后重试');
  return data;
}
function lock(value) {
  busy=value;
  $('studio').querySelector('fieldset').disabled=value;
  document.querySelectorAll('.image-settings button').forEach(b=>b.disabled=value);
  $('policy').querySelector('fieldset').disabled=value;
  if (!value) $('add').disabled=!state.canSave || state.keys.length>=3;
}
function render() {
  $('source').replaceChildren(new Option('不回退（仅 Symphony）',''));
  $('rows').replaceChildren();
  const keys=state.system?[...state.keys,{id:'system',name:state.system}]:state.keys;
  for (const item of keys) {
    const system=item.id==='system';
    const current=item.id===state.fallback;
    $('source').add(new Option(item.name,item.id));
    const row=$('rows').insertRow();
    row.insertCell().textContent=item.name;
    row.insertCell().textContent=system?'系统托管':'•••• '+item.suffix;
    row.insertCell().textContent=current?(state.enabled?'使用中':'已选 · 补图关闭'):'未选用';
    const actions=row.insertCell();
    const button=(title,handler,danger=false)=>{
      const btn=document.createElement('button');
      btn.textContent=title;
      btn.onclick=handler;
      if(danger) btn.className='danger';
      actions.append(btn);
    };
    button('测试连接',()=>save({action:'test',id:item.id},item.name+' 连接成功，未发起生图。'));
    if(!system) {
      button('编辑',()=>openEditor(item));
      button('删除',()=>{
        if(confirm('删除「'+item.name+'」？'+(current?'当前付费补图将关闭。':'')))
          save({action:'remove',id:item.id},'已删除密钥。');
      },true);
    }
  }
  if(!keys.length) {
    const cell=$('rows').insertRow().insertCell();
    cell.colSpan=4;
    cell.textContent='暂无密钥，请先添加。';
  }
  $('studioStatus').textContent=state.symphony?(state.active==='symphony' && state.enabled?'使用中':'已配置'):'未配置';
  $('verifyStudio').hidden=$('removeStudio').hidden=!state.symphony;
  $('source').value=state.fallback;
  if (!$('source').value) $('source').value='';
  $('enabled').checked=state.active==='symphony' && state.enabled;
  $('limit').value=state.limit;
  $('usage').textContent='今日 Symphony '+state.studioUsed+' 次 · Gemini '+state.used+' 次';
}
async function save(body,success) {
  if(busy) return;
  lock(true);
  try {
    const data=await api(body);
    if(!body.action.startsWith('test')){
      state=data;
      render();
    }
    if($('editor').open) $('editor').close();
    notice(success);
  } catch(error) {
    if($('editor').open) $('validation').textContent=error.message;
    else notice(error.message,true);
  } finally { lock(false); }
}
function openEditor(item) {
  editing=item?.id || '';
  $('title').textContent=item?'编辑密钥':'添加密钥';
  $('label').value=item?.name || '';
  $('secret').value='';
  $('secret').required=!item;
  $('secret').placeholder=item?'留空保持原密钥':'粘贴 Google AI Studio 的密钥';
  $('validation').textContent='';
  $('editor').showModal();
}
$('add').onclick=()=>openEditor();
$('cancel').onclick=()=>$('editor').close();
$('editor').oncancel=e=>{if(busy)e.preventDefault();};
$('editor').onclose=()=>$('credentials').reset();
$('credentials').onsubmit=e=>{
  e.preventDefault();
  const key=$('secret').value.trim();
  if(key && editing===state.fallback && state.enabled && !confirm('替换当前密钥后，付费补图将关闭。确认替换？'))return;
  $('secret').value='';
  save({action:'saveKey',id:editing,name:$('label').value.trim(),key},'密钥已加密保存。请在下方选择补图密钥并保存设置。');
};
$('policy').onsubmit=e=>{
  e.preventDefault();
  const fallback=$('source').value;
  const enabled=$('enabled').checked;
  const limit=Number($('limit').value);
  if(!state.symphony) return notice('请先验证并保存 Symphony 登录信息。',true);
  const next=fallback?'失败后使用「'+$('source').selectedOptions[0].text+'」付费回退，可能产生费用。':'失败后暂停，不调用 Gemini。';
  if(enabled && (!state.enabled || state.active!=='symphony' || fallback!==state.fallback || limit>state.limit) &&
    !confirm('优先用 Symphony Nano Banana，每个渠道每日最多 '+limit+' 次。'+next+'确认保存？')){
    render();
    return;
  }
  save({action:'policy',id:'symphony',fallback,enabled,limit},enabled?'Symphony 优先生成已开启。'+next:'自动生成已关闭。');
};
$('studio').onsubmit=e=>{
  e.preventDefault();
  const cookie=$('cookie').value.trim();
  const deviceId=$('device').value.trim();
  $('studio').reset();
  save({action:'saveSymphony',cookie,deviceId},'登录已验证。请在下方设置 Gemini 回退并启用 Symphony。');
};
$('verifyStudio').onclick=()=>save({action:'testSymphony'},'Symphony 登录有效，未提交生图。');
$('removeStudio').onclick=()=>{
  if(confirm('删除 Symphony 登录信息？使用此账号的补图策略将关闭。'))
    save({action:'removeSymphony'},'Symphony 登录信息已删除。');
};
api().then(data=>{
  state=data;
  render();
  lock(false);
  notice(state.canSave?'':'密钥加密服务未配置。',!state.canSave);
}).catch(error=>notice('无法读取设置。'+error.message,true));
