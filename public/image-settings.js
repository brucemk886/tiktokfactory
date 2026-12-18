const $ = id => document.getElementById(id);
let state, editing, busy=false;
function notice(text,error=false) {
  $('notice').textContent=text;
  $('notice').classList.toggle('error',error);
}
async function api(body) {
  const response=await fetch('/api/image-settings',{
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,revision:state.revision})}:{})
  });
  const data=await response.json().catch(()=>null);
  if(!data) throw new Error('工厂返回异常（HTTP '+response.status+'），请刷新核对账号列表。');
  if(!response.ok) throw new Error(data.error || '保存失败，请刷新后重试');
  return data;
}
const credits=new Map();
let refreshing=false;
function paintCredits(id) {
  const cell=$( 'credits-'+id );
  if(!cell) return;
  const entry=credits.get(id);
  cell.replaceChildren();
  const value=document.createElement('strong');
  const note=document.createElement('small');
  value.textContent=entry?.pending?'查询中…':entry?.error?'查询失败':
    entry?entry.balance.toLocaleString('zh-CN',{maximumFractionDigits:10})+' 积分':'未查询';
  note.textContent=entry?.error || (entry?.checkedAt?'更新于 '+new Date(entry.checkedAt).toLocaleTimeString('zh-CN'):'');
  note.classList.toggle('danger',!!entry?.error);
  cell.append(value,note);
  $('refresh-'+id).disabled=busy || !!entry?.pending;
}
async function refreshCredit(id) {
  if(credits.get(id)?.pending || !state.studios.some(item=>item.id===id)) return;
  const entry={pending:true};
  credits.set(id,entry);
  paintCredits(id);
  try {
    const data=await api({action:'studioCredits',id});
    if(data.id!==id || !Number.isFinite(data.balance)) throw new Error('未获取到该账号积分');
    Object.assign(entry,data);
  } catch(error) {
    entry.error=error.name==='TimeoutError'?'查询超时，请重试':error.message;
  } finally {
    entry.pending=false;
    paintCredits(id);
  }
}
async function refreshAllCredits() {
  if(refreshing) return;
  refreshing=true;
  $('refreshCredits').disabled=true;
  const queue=state.studios.map(item=>item.id);
  async function worker() {
    while(queue.length) await refreshCredit(queue.shift());
  }
  try { await Promise.all([worker(),worker()]); }
  finally {
    refreshing=false;
    $('refreshCredits').disabled=busy || !state.studios.length;
  }
}
$('refreshCredits').onclick=refreshAllCredits;
function lock(value) {
  busy=value;
  $('studio').querySelectorAll('input').forEach(input=>input.disabled=value);
  document.querySelectorAll('.image-settings button').forEach(b=>b.disabled=value);
  $('policy').querySelector('fieldset').disabled=value;
  $('paidPolicy').disabled=value;
  if (!value) {
    $('refreshCredits').disabled=refreshing || !state.studios.length;
    for(const item of state.studios) paintCredits(item.id);
  }
  if (!value) $('addStudio').disabled=!state.canSave;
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
  const accounts=state.studios;
  const rows=$('studioRows');
  rows.replaceChildren();
  $('studioStatus').textContent=accounts.length?'已启用 '+accounts.filter(item=>item.enabled).length+' / '+accounts.length+' 个账号':'未配置';
  for (const item of accounts) {
    const row=rows.insertRow();
    row.insertCell().textContent=item.name;
    row.insertCell().textContent=item.deviceId||'—';
    row.insertCell().textContent=item.enabled?'已启用':'已停用';
    const balance=row.insertCell();
    balance.className='studio-balance';
    balance.id='credits-'+item.id;
    balance.setAttribute('aria-live','polite');
    const actions=row.insertCell();
    const button=(label,onclick)=>{
      const btn=document.createElement('button');
      btn.textContent=label;
      btn.onclick=onclick;
      actions.append(btn);
      return btn;
    };
    const id=item.id;
    button('测试登录',()=>save({action:'testSymphony',id},item.name+' 登录有效。'));
    button('更新登录',()=>openStudio(item));
    button(item.enabled?'停用':'启用',()=>save({action:'toggleSymphony',id,enabled:!item.enabled},'账号状态已更新。'));
    button('刷新余额',()=>refreshCredit(id)).id='refresh-'+id;
    paintCredits(id);
    button('删除',()=>{
      if(confirm('删除「'+item.name+'」的登录信息？该账号未完成的任务将无法继续查询。'))
        save({action:'removeSymphony',id},'账号已删除。');
    }).className='danger';
  }
  $('source').value=state.fallback;
  if (!$('source').value) $('source').value='';
  $('priority').value=state.geminiWebFirst===false?'symphony':'gemini_web';
  $('enabled').checked=state.active==='symphony' && state.enabled;
  $('paidStatus').textContent=$('enabled').checked && $('source').value
    ? '当前已开启付费回退。免费渠道均失败后使用「'+$('source').selectedOptions[0].text+'」，可能产生费用。'
    : '当前未开启付费回退。';
  $('limit').value=state.limit;
  $('mode').value=state.batch?'batch':'standard';
  const labels={queued:'待提交',sending:'提交中',running:'处理中',failed:'失败',done:'已完成',unknown:'待核对'};
  $('recentBatch').replaceChildren();
  for(const item of state.recent){
    const row=$('recentBatch').insertRow();
    for(const value of [item.task,item.file,labels[item.state],new Date(item.updated).toLocaleString('zh-CN')])
      row.insertCell().textContent=value;
  }
  const counts=Object.fromEntries(state.batches.map(row=>[row.state,row.n]));
  const waiting=counts.queued||0, running=(counts.running||0)+(counts.sending||0);
  $('batchStats').textContent='待提交 '+waiting+' · 处理中 '+running+' · 已完成 '+(counts.done||0)+
    ' · 失败 '+(counts.failed||0)+' · 待核对 '+(counts.unknown||0)+' · 待处理图片预计输出费 $'+((waiting+running)*0.0168).toFixed(2);
  $('usage').textContent='今日 Symphony '+state.studioUsed+' 次 · Gemini '+state.used+' 次';
}
async function save(body,success) {
  if(busy) return;
  lock(true);
  try {
    let data=await api(body);
    if(body.action==='saveSymphony'){
      const slot=data.studios?.find(item=>item.name===body.name && (!body.id || body.id===item.id));
      $('studioError').textContent='正在核对保存结果…';
      const stored=await api().catch(()=>null);
      if(!slot || !stored?.studios?.some(item=>item.id===slot.id && item.name===body.name) || data.revision!==stored.revision)
        throw new Error('保存结果尚未确认，请刷新账号列表后再操作。');
      data=stored;
      credits.delete(slot.id);
      data.savedStudioId=slot.id;
    }
    if(!body.action.startsWith('test')){
      state=data;
      if(body.action==='removeSymphony') credits.delete(body.id);
      render();
      if(data.savedStudioId) refreshCredit(data.savedStudioId);
    }
    if($('editor').open) $('editor').close();
    if($('studioEditor').open) $('studioEditor').close();
    notice(success);
  } catch(error) {
    if($('editor').open) $('validation').textContent=error.message;
    else if($('studioEditor').open) {
      $('studioError').textContent=error.name==='TimeoutError' || error.name==='TypeError'
        ? '连接超时或中断，无法确认保存结果。请刷新账号列表后再操作。' : error.message;
    }
    else notice(error.message,true);
  } finally {
    $('studio').removeAttribute('aria-busy');
    lock(false);
  }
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
  const batch=$('mode').value==='batch';
  const geminiWebFirst=$('priority').value!=='symphony';
  const enabled=$('enabled').checked;
  const limit=Number($('limit').value);
  if(!state.symphony) return notice('请先新增或启用至少一个 Symphony 账号。',true);
  const orderText=geminiWebFirst?'优先本地 Gemini 网页端（免费），其次 TikTok Symphony（免费）':'优先 TikTok Symphony（免费），其次本地 Gemini 网页端（免费）';
  const next=fallback?'前两级失败后使用「'+$('source').selectedOptions[0].text+'」付费回退，可能产生费用。':'前两级失败后暂停，不调用付费 Gemini API。';
  if(enabled && (!state.enabled || state.active!=='symphony' || batch!==state.batch || geminiWebFirst!==(state.geminiWebFirst!==false) || fallback!==state.fallback || limit>state.limit) &&
    !confirm(orderText+'，云端每个渠道每日最多 '+limit+' 次。'+next+'确认保存？')){
    render();
    return;
  }
  save({action:'policy',id:'symphony',fallback,enabled,limit,batch,geminiWebFirst},enabled?'生图策略已开启：'+orderText+'。'+next:'云端自动兜底已关闭。');
};
let studioId;
function openStudio(item) {
  studioId=item?.id;
  $('studio').reset();
  $('studioName').value=item?.name || '';
  $('device').value=item?.deviceId || '';
  $('studioTitle').textContent=item?'更新 Symphony 登录':'新增 Symphony 账号';
  $('studioError').textContent='';
  $('studioEditor').showModal();
}
$('addStudio').onclick=()=>openStudio();
$('cancelStudio').onclick=()=>$('studioEditor').close();
$('studioEditor').oncancel=e=>{if(busy)e.preventDefault();};
$('studioEditor').onclose=()=>$('studio').reset();
$('studio').onsubmit=e=>{
  e.preventDefault();
  const cookie=$('cookie').value.trim();
  const deviceId=$('device').value.trim();
  const name=$('studioName').value.trim();
  const warn=(id,message)=>{
    $('studioError').textContent=message;
    $(id).focus();
  };
  if(!name || name.includes('=')) return warn('studioName','请填写账号备注，不能包含等号。');
  if(!/^\d{5,30}$/.test(deviceId)) return warn('device','设备 ID 必须是 5–30 位数字，请核对后再保存。');
  if(!/^[ -~]{10,24000}$/.test(cookie) || !cookie.includes('='))
    return warn('cookie','请检查 Symphony Cookie 格式，不能留空或超过 24000 个字符。');
  $('studio').setAttribute('aria-busy','true');
  $('studioError').textContent='正在向 TikTok 验证登录，通过后将加密保存…';
  save({action:'saveSymphony',id:studioId,name,cookie,deviceId},'账号已验证并保存。请确认上方生图策略。');
};
api().then(data=>{
  state=data;
  render();
  lock(false);
  refreshAllCredits();
  notice(state.canSave?'':'密钥加密服务未配置。',!state.canSave);
}).catch(error=>notice('无法读取设置。'+error.message,true));
