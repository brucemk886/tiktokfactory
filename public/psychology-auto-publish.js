import {mountPhotoMusic} from './psychology-photo-music.js';
import {mountPhotoReceivers} from './psychology-photo-receivers.js';
import {publishTimeZone,formatPublishTime,localPublishInput,publishScheduleError,parsePublishInput} from './psychology-publish-time.js';
import {mountHitPhotoPicker} from './psychology-hit-photo-picker.js';
import { mountPsychologyVideoPicker } from './psychology-video-picker.js';
import { mountPsychologyOne } from './psychology-tiktok-one.js';
import { VISUAL_STYLES } from './psychology-visual-styles.js';
const $ = s => document.querySelector(s);
const initialTrackId = new URLSearchParams(location.search).get('trackId') || '';
const state = { mediaType:'video', templates:{}, counts:{}, accounts:[], groups:[], tracks:[], selectedAccounts:new Set(), accountGroup: initialTrackId ? 'track:' + initialTrackId : "", accountQuery:"", minFollowers:0, accountsLoadId:0, accountsLoading:false, accountsMedia:"", accountsLoaded:false, batches:[], batchesLoaded:false, batchesError:false, requestId:crypto.randomUUID(), busy:false, submittedInput:null,submittedScheduleKey:null };
const esc = v => String(v ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const templateLabel=id=>id==='selected-photo'?'已选二创图文':id==='selected-video'?'已选成片':id==='psychology-video-remix'?'二创合成视频':id;
const time = seconds => new Date(seconds*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
async function api(path, body, method, options = {}) {
  const response = await fetch(path,{signal:options.signal,...(method?{method}:{}),...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
  const data = await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error || '请求失败'),{status:response.status});
  return data;
}
const one=mountPsychologyOne({api,accounts:()=>state.accounts.filter(a=>state.selectedAccounts.has(accountId(a))),media:()=>state.mediaType,isOneMode:()=>picker.active,isBusy:()=>state.busy,setBusy:value=>{state.busy=value;$('#closeCreateBatch').disabled=value;renderAccountControls();},changed:()=>{resetAccountInput();summary();}});
const picker=mountPsychologyVideoPicker({api,isBusy:()=>state.busy,accounts:()=>state.accounts.filter(a=>state.selectedAccounts.has(accountId(a))&&meetsFollowers(a)),changed:()=>{resetAccountInput();summary();}});
const photoPicker=mountHitPhotoPicker({api,isBusy:()=>state.busy,changed:()=>{$('#count').value=photoPicker.refs().length;resetAccountInput();summary();}});
const photoReceivers=mountPhotoReceivers({api,isBusy:()=>state.busy,changed:()=>{resetAccountInput();summary();}});
const photoMusic=mountPhotoMusic($('#musicPoolField'),{isBusy:()=>state.busy,changed:()=>{resetAccountInput();summary();}});
const fixedHitVideo=()=>Boolean(state.readyVideo)&&state.mediaType==='video'&&sourceType()==='video-hits';
const hitPhotos=()=>state.mediaType==='photo'&&sourceType()==='video-hits';
const batchCount=()=>hitPhotos()?photoPicker.refs().length:Number($('#count').value)||0;
const accountId=a=>String(a.connectionId||a.id);
function selected() { return state.accounts.map(accountId).filter(id=>state.selectedAccounts.has(id)); }
function musicPool() { return photoMusic.ids(); }
function message(text,error=false,showToast=true) { $('#message').textContent=text; $('#message').classList.toggle('error',error);$('#queueMessage').textContent=text;$('#queueMessage').classList.toggle('error',error);if(error&&showToast)globalThis.LFUI?.toast(text,true); }
function renderTemplates() {
  $('#template').innerHTML=(state.templates[state.mediaType]||[]).map(t=>`<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('');
  $('#sourceHint').textContent=`选题来源：同行${state.mediaType==='photo'?'图文':'视频'}爆款库，共 ${state.counts[state.mediaType]||0} 条。每条爆款生成一条新内容。`;
  renderSources();
  const extras=$('#photoOptions');
  if(extras)extras.open=false;
}

function sourceType(){return state.mediaType==='photo'?($('#photoSource').value||'library'):$('#sourceType').value==='video-hits'?'video-hits':'topic-bank';}
function renderSources(){
  $('#musicPoolField').hidden=state.mediaType!=='photo'||picker.active;
  one.sync();photoReceivers.sync(!picker.active);
  if(picker.active){$('#oneEnabled').checked=true;$('#oneEnabled').disabled=true;}
  $('#sourceTypeField').hidden=true;
  $('#photoSourceField').hidden=state.mediaType!=='photo';
  if(!['topic-bank','video-hits'].includes($('#sourceType').value))$('#sourceType').value='video-hits';
  if(state.optionsLoaded&&!state.canUseVideoHits&&state.canUseTopics)$('#sourceType').value='topic-bank';
  const hits=sourceType()==='video-hits';
  $('#sourceType option[value="video-hits"]').disabled=!state.canUseVideoHits;
  $('#hitSourceNote').hidden=!hits||hitPhotos();
  $('#hitSourceNote').classList.toggle('is-compact-fixed', fixedHitVideo());
  const hitImpWrap=$('#hitVideoImportSource')?.closest('label');if(hitImpWrap)hitImpWrap.hidden=fixedHitVideo();
  $('#photoSource option[value="video-hits"]').disabled=!state.canUseVideoHits;
  photoPicker.sync(hitPhotos());
  $('#countField').hidden=hitPhotos();$('#count').disabled=hitPhotos();
  $('#photoOptions').hidden=state.mediaType!=='photo'||hitPhotos();
  if(hitPhotos()){$('#count').readOnly=true;$('#count').value=photoPicker.refs().length;}else if(fixedHitVideo()){$('#count').readOnly=true;$('#count').value=1;}else if($('#count').readOnly){$('#count').readOnly=false;$('#count').value=3;}
  $('#selection').closest('label').hidden=hitPhotos()||fixedHitVideo();$('#query').closest('label').hidden=hitPhotos()||fixedHitVideo();
  if ($('#crossPost')) $('#crossPost').hidden=!fixedHitVideo();
  $('#readyFixedVideo').hidden=!fixedHitVideo();$('#readyFixedVideo').innerHTML=fixedHitVideo()?'<div class="ready-fixed-card"><video class="ready-fixed-video" controls playsinline preload="metadata" src="'+esc(state.readyVideo.previewUrl)+'"></video><div class="ready-fixed-meta"><span class="ready-fixed-kicker">已选择待发布视频</span><strong>'+esc(state.readyVideo.title)+'</strong><p>'+esc(state.readyVideo.caption)+'</p><a href="/psychology-video-hits">返回选择其他素材 →</a></div></div>':'';
  $('#photoOptions summary small').textContent='20套样式';$('#styleMode').closest('label').hidden=hitPhotos();$('#styleId').closest('label').hidden=hitPhotos();
  $('#template').disabled=hits||picker.active;
  $('#countLabel').textContent=hits?'发布总条数':'生成总条数';
  $('#submitBatch').textContent=picker.active?'发布所选视频':hitPhotos()?'确认发布所选图文':fixedHitVideo()?'确认发布此视频':hits?'确认抽取并发布':'创建并自动发布';
  $('#sourceType option[value="topic-bank"]').disabled=!state.canUseTopics;
  const bank=sourceType()==='topic-bank',evolving=sourceType()==='library',fromLibrary=['copy-bank','copy-library','library'].includes(sourceType()),previous=$('#selection').value;
  $('#libraryMediaField').hidden=sourceType()!=='copy-library';
  if(fromLibrary)$('#rewriteCopy').checked=false;
  $('#rewriteCopy').disabled=fromLibrary||hitPhotos();if(hitPhotos())$('#rewriteCopy').checked=false;
  $('#rewriteCopyField').hidden=fromLibrary||hitPhotos();
  const originalPhoto=$('#template option[value="photo-original"]');
  if(originalPhoto)originalPhoto.disabled=fromLibrary;
  if(state.mediaType==='photo'&&fromLibrary)$('#template').value='photo-text';
  const choices=bank?[['random','随机抽取'],['priority','优先级优先'],['recent','最近入库优先'],['least-used','最少使用优先']]:evolving?[['evolve','按表现进化 · 原版优先']]:fromLibrary?[['random','随机抽取'],['recent','最近导入优先']]:[['random','随机抽取'],['popular','播放量优先'],['recent','最近入库优先']];
  $('#selection').innerHTML=choices.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
  if(choices.some(([v])=>v===previous))$('#selection').value=previous;
  $('#topicBankField').hidden=!bank;
  $('#templateField').hidden=bank||hits;
  const banks=state.templates.video||[];
  $('#topicBank').innerHTML=banks.map((t,index)=>{
    const c=state.topicCounts?.[t.id]||{};
    return `<option value="${esc(t.id)}">${String(index+1).padStart(2,'0')} · ${esc(t.label)}题库${state.optionsLoaded?`（已启用 ${c.enabled||0} / 共 ${c.total||0} 题）`:'（正在读取…）'}</option>`;
  }).join('');
  $('#topicBank').value=bank?$('#template').value:'';
  $('#topicBankLink').href='/psychology-topic-bank?template='+encodeURIComponent($('#topicBank').value);
  $('#unusedField').hidden=!bank||$('#template').value==='psychology-target-2';
  $('#peerReuseField').hidden=bank||hits;
  $('#query').placeholder=bank?'筛选题目、内容或分类，不填则从所选题库抽取':'筛选爆款标题或同行账号';
  if(sourceType()==='copy-bank')$('#query').placeholder='筛选文案标题或来源编号';
  if(sourceType()==='copy-library'||evolving)$('#query').placeholder='搜索文案标题、正文或原帖链接，不填则从整个文案库抽取';
  const c=state.topicCounts?.[$('#template').value]||{};
  const label=banks.find(t=>t.id===$('#topicBank').value)?.label||'';
  $('#sourceHint').textContent=evolving?'从文案库图文爆款抽取：已提取原文 '+(state.libraryCounts?.photo||0)+' 篇，启用的改写版本 '+(state.libraryRewrites||0)+' 个。每篇先用原版，原版攒够 3 条满 24 小时的数据后开始试改写版本；表现最好的版本拿约 70%，其余继续试新版本；平均播放低于原版一半的改写不再抽。同一账号不会重复发同一篇爆款（原版或任一改写）。数据每天 0 点、8 点更新。':sourceType()==='copy-library'?'复用已提取文字（图文 '+(state.libraryCounts?.photo||0)+' 篇 / 视频 '+(state.libraryCounts?.video||0)+' 篇），不重复获取原素材。图文优先按原分页或视频口播生成，最多6页；视频以正文编排模板，最多5000字符。题目揭晓评论仍需选择模板题库。':sourceType()==='copy-bank'?'从已启用的改写版本抽取。图文直接使用已保存分页；视频以版本正文为依据生成。':bank?label+'题库：已启用 '+(c.enabled||0)+' 条，未使用 '+(c.unused||0)+' 条。只从所选题库抽取；不足时不会创建任务。':'选题来源：同行'+(state.mediaType==='photo'?'图文':'视频')+'爆款库，共 '+(state.counts[state.mediaType]||0)+' 条。';
  if(bank&&$('#template').value==='psychology-target-2')$('#sourceHint').textContent=label+'：可用图片 '+(c.availableImages||0)+' 张。同一题目可抽取多张不同图片；每张只抽一次，用完后需补图。';
  if(hits){$('#sourceHint').textContent='从视频爆款抽取已启用、未发布的二创成片，保留二创文案。每个版本只提交一次，成功后沿用24小时清理。';$('#query').placeholder='筛选二创标题、原视频标题或发布文案';}
  if(hitPhotos())$('#sourceHint').textContent='选择已启用、未提交发布的图文版本，直接使用全部二创图片和发布文案，按所选账号轮流分配。';
  if(bank&&!state.optionsLoaded)$('#sourceHint').textContent='正在读取模板题库…';
  else if(bank&&!state.canUseTopics)$('#sourceHint').textContent='当前账号没有模板题库权限，请联系管理员开通后创建视频任务。';
}
$('#sourceType').addEventListener('change',renderSources);
$('#styleId').innerHTML=VISUAL_STYLES.map(s=>`<option value="${s.id}">${s.label}</option>`).join('');
$('#styleId').disabled=true;$('#styleMode').onchange=()=>{$('#styleId').disabled=$('#styleMode').value!=='fixed';};
$('#photoSource').onchange=()=>{state.photoSourceTouched=true;renderSources();};
$('#libraryMediaType').onchange=renderSources;
$('#template').addEventListener('change',renderSources);
$('#topicBank').addEventListener('change',()=>{
  if(state.busy||sourceType()!=='topic-bank')return;
  $('#template').value=$('#topicBank').value;
  resetAccountInput();renderSources();summary();
});

const meetsFollowers=a=>!state.minFollowers||(Number.isSafeInteger(a.followers)&&a.followers>=state.minFollowers);
function pruneFollowerSelection(){
 const eligible=new Set(state.accounts.filter(meetsFollowers).map(accountId));
 state.selectedAccounts=new Set([...state.selectedAccounts].filter(id=>eligible.has(id)));
}
function followerLabel(a){
 const n=Number.isSafeInteger(a.followers)&&a.followers>=0?a.followers:null;
 return n===null?'粉丝待同步':n.toLocaleString('zh-CN')+' 粉丝'+(a.followersSyncedAt?' · 同步 '+new Date(a.followersSyncedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):' · 同步时间未知');
}
function visibleAccounts() {
  const query=state.accountQuery.trim().replace(/^@/,'').toLowerCase();
  const trackFilter=state.accountGroup.startsWith('track:')?state.tracks.find(t=>t.id===state.accountGroup.slice(6)):null;
  const trackIds=trackFilter?new Set(trackFilter.accountIds||[]):null;
  return state.accounts.filter(a=>meetsFollowers(a)&&(trackIds?trackIds.has(accountId(a)):(!state.accountGroup||(state.accountGroup==='__ungrouped__'?!a.groupId:a.groupId===state.accountGroup)))&&(!query||[a.username,a.displayName,a.label].some(v=>String(v||'').toLowerCase().includes(query))));
}
function resetAccountInput() { state.requestId=crypto.randomUUID();state.submittedInput=null;state.submittedScheduleKey=null; }
function renderAccountGroups() {
  const groups=new Map(state.groups.map(g=>[g.id,g.name]));
  for(const a of state.accounts)if(a.groupId&&!groups.has(a.groupId))groups.set(a.groupId,a.groupName||'未命名分组');
  const validIds=new Set(state.accounts.map(accountId));
  const trackChoices=state.tracks.filter(t=>Array.isArray(t.accountIds)&&t.accountIds.length).map(t=>['track:'+t.id,`赛道：${t.name}（${t.accountIds.filter(id=>validIds.has(id)).length}）`]);
  const choices=[['',`全部分组（${state.accounts.length}）`],...trackChoices,...[...groups].map(([id,name])=>[id,`${name}（${state.accounts.filter(a=>a.groupId===id).length}）`])];
  if(state.accounts.some(a=>!a.groupId))choices.push(['__ungrouped__','未分组']);
  if(!choices.some(([id])=>id===state.accountGroup))state.accountGroup='';
  $('#accountGroup').innerHTML=choices.map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('');
  $('#accountGroup').value=state.accountGroup;
}
function renderAccountControls() {
  const rows=visibleAccounts(),ids=selected(),visibleSelected=rows.filter(a=>state.selectedAccounts.has(accountId(a))).length;
  const locked=state.busy||state.accountsLoading||state.accountsMedia!==state.mediaType;
  $('#accountGroup').disabled=locked;$('#accountSearch').disabled=locked;$('#accountFollowers').disabled=locked||picker.active;
  $('#selectVisibleAccounts').disabled=locked||rows.length===visibleSelected;
  $('#clearVisibleAccounts').disabled=locked||!visibleSelected;
  $('#clearAllAccounts').disabled=locked||!ids.length;
  $('#accountSelectionStatus').textContent=`当前显示 ${rows.length} / ${state.accounts.length} 个账号 · 已选 ${ids.length} 个`+(ids.length>visibleSelected?`（其中 ${ids.length-visibleSelected} 个在其他分组或不符合当前搜索）`:'');
}
function renderAccounts() {
  const rows=visibleAccounts();
  $('#accounts').innerHTML=state.accountsLoading&&!state.accountsLoaded?'<div class="empty-state">正在读取心理学发布账号…</div>':rows.length ? rows.map(a=>{
    const id=accountId(a),username=String(a.username||'').replace(/^@+/,'');
    return `<label class="account-choice"><input type="checkbox" value="${esc(id)}" ${state.selectedAccounts.has(id)?'checked':''} ${state.busy||state.accountsLoading||state.accountsMedia!==state.mediaType?'disabled':''}><span><strong>${esc(a.displayName||a.label||username||id)}</strong><small>${esc(username?'@'+username:'')} · ${esc(a.groupName||'未分组')}</small><small>${esc(followerLabel(a))}</small></span></label>`;
  }).join('') : '<div class="empty-state">'+(state.accounts.length?'当前分组、粉丝或搜索条件下没有可发布账号。':'心理学项目还没有可发布账号，请先在 TikTok 账号页分配分组。')+'</div>';
  renderAccountControls();summary();
}
async function loadAccounts() {
  const loadId=++state.accountsLoadId,media=state.mediaType;
  state.accountsLoading=true;renderAccounts();
  try {
    const [data, trackData]=await Promise.all([
      api('/api/official-tiktok/publish-accounts?module=psychology&media='+media),
      api('/api/psychology-benchmarks/tracks').catch(()=>({tracks:[]}))
    ]);
    if(loadId!==state.accountsLoadId)return;
    const before=selected().join('|');
    state.accounts=data.accounts||[];state.groups=data.groups||[];state.tracks=Array.isArray(trackData?.tracks)?trackData.tracks:[];
    const valid=new Set(state.accounts.map(accountId));
    state.selectedAccounts=new Set([...state.selectedAccounts].filter(id=>valid.has(id)));
    pruneFollowerSelection();
    if(before!==selected().join('|'))resetAccountInput();
    state.accountsLoaded=true;state.accountsMedia=media;one.selectionChanged();
    renderAccountGroups();renderBatches();
  } finally {
    if(loadId===state.accountsLoadId){state.accountsLoading=false;renderAccounts();}
  }
}
$('#accountFollowers').addEventListener('change',()=>{if(state.busy||state.accountsLoading)return;state.minFollowers=Number($('#accountFollowers').value)||0;pruneFollowerSelection();resetAccountInput();renderAccounts();one.selectionChanged();});
$('#accountGroup').addEventListener('change',()=>{state.accountGroup=$('#accountGroup').value;renderAccounts();});
$('#accountSearch').addEventListener('input',()=>{state.accountQuery=$('#accountSearch').value;renderAccounts();});
$('#accounts').addEventListener('input',event=>{
  const input=event.target;
  if(state.busy||state.accountsLoading||input.type!=='checkbox'||!state.accounts.some(a=>accountId(a)===input.value&&meetsFollowers(a)))return;
  if(input.checked)state.selectedAccounts.add(input.value);else state.selectedAccounts.delete(input.value);
  resetAccountInput();renderAccountControls();summary();one.selectionChanged();
});
for(const [selector,action] of [['#selectVisibleAccounts','select'],['#clearVisibleAccounts','clear'],['#clearAllAccounts','all']]){
  $(selector).addEventListener('click',()=>{
    if(state.busy||state.accountsLoading||state.accountsMedia!==state.mediaType)return;
    if(action==='all')state.selectedAccounts.clear();
    else for(const a of visibleAccounts()){if(action==='select')state.selectedAccounts.add(accountId(a));else state.selectedAccounts.delete(accountId(a));}
    resetAccountInput();renderAccounts();one.selectionChanged();
  });
}
function accountName(id) {
  const a=state.accounts.find(a=>String(a.connectionId||a.id)===String(id))||(state.batchHandles?.[id]?{username:state.batchHandles[id]}:null);
  const username=String(a?.username||'').trim().replace(/^@+/, '');
  return username?'@'+username:a?.displayName||a?.label||(state.accountsLoading?'账号加载中…':'账号信息不可用');
}
function summary() {
  updateScheduleHint();
  if(picker.active){
    picker.update();const count=picker.count,accountCount=selected().length,low=Math.floor(count/accountCount),high=Math.ceil(count/accountCount);
    $('#summary').textContent=!count?'请先勾选要发布的视频。':!accountCount?'已选 '+count+' 条视频，请勾选发布账号。':accountCount>count?'已选 '+count+' 条视频、'+accountCount+' 个账号，请减少账号或增加视频。':'已选 '+count+' 条视频、'+accountCount+' 个账号，随机均分，每个账号 '+(low===high?low:low+'–'+high)+' 条。同账号按 '+($('#intervalMinutes').value||'—')+' 分钟间隔发布，自动使用已保存文案。';return;
  }
  const ids=selected(), count=batchCount();
  $('#summary').textContent=ids.length ? `本批${hitPhotos()||fixedHitVideo()?'发布已选':sourceType()==='video-hits'?'抽取成片':'生成'} ${count} 条${state.mediaType==='photo'?'图文':'视频'}，分配到 ${ids.length} 个账号，合并为 ${Math.ceil(count/20)} 个中台批次（每批最多20条）。 `+
    ids.map((id,i)=>accountName(id)+'：'+Math.max(0,Math.floor((count+ids.length-1-i)/ids.length))+' 条').join('；') : '选择账号后显示本批内容分配。';
  if(state.mediaType==='photo')$('#summary').textContent+=musicPool().length?' 配乐：从所选 '+musicPool().length+' 首音乐随机抽取。':' 配乐：TikTok 推荐。';
  if(photoReceivers.enabled())$('#summary').textContent+=' 每条'+(state.mediaType==='photo'?'图文':'视频')+'随机 @ 一个其他承接账号，追加已保存的引导文案。';
}
function itemState(item){
 if(item.displayStatus)return item.displayStatus;
 if(item.publishOutcome==='published')return 'published';
 if(item.publishOutcome==='failed')return 'publish_failed';
 return ({queued:'queued',running:'producing',handoff:'producing',done:'producing',ready:'publishing',submitted:'scheduled',failed:'production_failed',cancelled:'cancelled'})[item.status]||'missing';
}
function batchStatus(items,groups=[]){
 if(!items.length)return 'cancelled';
 const states=items.map(itemState);
 if(states.every(s=>s==='cancelled'))return 'cancelled';
 if(states.every(s=>s==='published'||s==='cancelled'))return 'done';
 if(states.includes('published'))return 'partial';
 if(groups.some(g=>g.retrying)||states.some(s=>['producing','publishing'].includes(s)))return 'running';
 if(states.some(s=>['production_failed','publish_failed'].includes(s)))return 'failed';
 if(states.includes('queued'))return 'queued';
 if(states.includes('scheduled'))return 'scheduled';
 return 'unknown';
}
function itemLabel(status){return {published:'发布成功',production_failed:'制作失败',publish_failed:'发布失败',queued:'排队中',producing:'制作中',scheduled:'待发布',publishing:'发布中',missing:'记录缺失',cancelled:'已取消'}[status]||'记录缺失';}
function publicationCounts(items){
 const counts={published:0,production_failed:0,publish_failed:0,queued:0,producing:0,scheduled:0,publishing:0,missing:0,cancelled:0};
 for(const item of items)counts[itemState(item)]++;
 return counts;
}
function publicationSummary(items){
 return Object.entries(publicationCounts(items)).filter(([,count])=>count).map(([key,count])=>itemLabel(key)+' '+count+' 条').join(' · ')||'暂无内容';
}
function statusLabel(status){return {partial:'部分成功',unknown:'记录缺失',queued:'排队中',running:'处理中',scheduled:'待发布',done:'全部成功',failed:'处理失败',cancelled:'已取消'}[status]||status;}
let batchPage=1,batchLoadVersion=0,batchHasMore=false,batchDates={range:'all'};
$('#batchPrev').addEventListener('click',()=>{if(!$('#batchPrev').disabled)loadBatches(Math.max(1,batchPage-1)).catch(e=>message(e.message,true));});
$('#batchNext').addEventListener('click',()=>{if(!$('#batchNext').disabled)loadBatches(batchPage+1).catch(e=>message(e.message,true));});
$('#batchFilter').addEventListener('change',()=>{loadBatches(1).catch(e=>message(e.message,true));});
$('#batchDateRange').addEventListener('change',()=>{
 const range=$('#batchDateRange').value;$('#batchCustomDates').hidden=range!=='custom';
 if(range==='custom')return;
 message('');batchDates={range};loadBatches(1).catch(e=>message(e.message,true));
});
$('#applyBatchDates').addEventListener('click',()=>{
 const startDate=$('#batchStartDate').value,endDate=$('#batchEndDate').value;
 if(!startDate||!endDate)return message('请选择开始和结束日期。',true);
 if(startDate>endDate)return message('开始日期不能晚于结束日期。',true);
 message('');batchDates={range:'custom',startDate,endDate};loadBatches(1).catch(e=>message(e.message,true));
});
async function loadBatches(page=batchPage) {
  const version=++batchLoadVersion;
  $('#batchPrev').disabled=true;$('#batchNext').disabled=true;
  if(!state.batchesLoaded){state.batchesError=false;renderBatches();}
  let data;
  const dateQuery='&range='+batchDates.range+(batchDates.range==='custom'?'&startDate='+encodeURIComponent(batchDates.startDate)+'&endDate='+encodeURIComponent(batchDates.endDate):'');
  try{data=await api('/api/psychology-auto-publish?page='+page+'&attention='+($('#batchFilter').value==='attention'?'1':'0')+dateQuery);}
  catch(error){if(version===batchLoadVersion){if(!state.batchesLoaded){state.batchesError=true;renderBatches();}else{$('#batchPrev').disabled=batchPage<=1;$('#batchNext').disabled=!batchHasMore;}}throw error;}
  if(version!==batchLoadVersion)return;
  const total=data.pagination?.total??(data.batches||[]).length,pageSize=data.pagination?.pageSize||10,pages=Math.max(1,Math.ceil(total/pageSize));
  if(page>pages)return loadBatches(pages);
  batchPage=page;batchHasMore=Boolean(data.pagination?.hasMore);
  state.batchHandles=data.accountHandles||{};
  if(data.templates)state.templates=data.templates;
  const signature=JSON.stringify([data.batches||[],state.batchHandles]),changed=signature!==state.lastBatchJSON;state.lastBatchJSON=signature;
  state.batches=data.batches||[];state.batchesLoaded=true;state.batchesError=false;
  $('#batchPrev').disabled=batchPage<=1;$('#batchNext').disabled=!data.pagination?.hasMore;
  $('#batchPage').textContent='第 '+batchPage+' / '+pages+' 页 · 共 '+total+' 个批次 · 每页 '+pageSize+' 个';
  $('#batchPageHint').textContent=!total?'暂无匹配批次':!data.pagination?.hasMore?'已到最后一页':'';
  if(changed)renderBatches();
}
function renderBatches() {
  if(!state.batchesLoaded){
    for(const id of ['pageTotalCount','queuedCount','runningCount','attentionCount','doneCount'])$('#'+id).textContent='—';
    $('#safetySummary').textContent=state.batchesError?'任务加载失败，请点击刷新重试。':'正在加载发布任务…';
    $('#batches').setAttribute('aria-busy',String(!state.batchesError));
    $('#batches').innerHTML='<div class="empty-state" role="status"><strong>'+(state.batchesError?'任务加载失败':'正在加载发布任务…')+'</strong><span>'+(state.batchesError?'请点击上方刷新重试。':'正在读取任务和发布结果，请稍候。')+'</span></div>';
    $('#batchPrev').disabled=true;$('#batchNext').disabled=true;
    return;
  }
  $('#batches').setAttribute('aria-busy','false');
  const tones=state.batches.map(b=>batchStatus(b.items||[],b.groups||[]));
  $('#queuedCount').textContent=tones.filter(s=>s==='queued'||s==='scheduled').length;
  $('#runningCount').textContent=tones.filter(s=>s==='running').length;
  $('#attentionCount').textContent=tones.filter(s=>s==='failed'||s==='unknown'||s==='partial').length;
  $('#doneCount').textContent=tones.filter(s=>s==='done'||s==='cancelled').length;
  $('#safetySummary').textContent=state.batches.length?`本页 ${state.batches.length} 个任务，关闭页面不影响已入队任务。`:'生成完成后自动提交官方发布中台';
  $('#pageTotalCount').textContent=state.batches.length;
  const query=($('#batchSearch').value||'').trim().toLowerCase(),media=$('#batchMedia').value||'all';
  const rows=state.batches.filter(b=>(media==='all'||b.config.mediaType===media)&&(!query||[b.config.name,...(b.items||[]).map(i=>accountName(i.connectionId))].join(' ').toLowerCase().includes(query)));
  $('#batches').innerHTML=rows.length?'<div class="batch-table-wrap"><table class="batch-table"><thead><tr><th>批次名称</th><th>内容类型</th><th>账号 / 内容</th><th>发布状态</th><th>批次状态</th><th>创建时间</th><th>操作</th></tr></thead><tbody>'+rows.map(b=>{
    const items=b.items||[],tone=batchStatus(items,b.groups||[]),accounts=[...new Set(items.map(i=>i.connectionId).filter(Boolean))];
    return `<tr data-batch-row="${esc(b.id)}"><td><button type="button" class="batch-name" data-batch-open="${esc(b.id)}">${esc(b.config.name||'心理学自动发布')}</button><small>${esc((state.templates[b.config.mediaType]||[]).find(t=>t.id===b.config.template)?.label||templateLabel(b.config.template)||'')}</small></td><td><span class="batch-kind">${b.config.mediaType==='photo'?'图文':'视频'}</span></td><td><span title="${esc(accounts.map(accountName).join('、'))}">${accounts.length} 个账号</span><small>${items.length} 条内容</small></td><td class="batch-publication">${publicationSummary(items).split(' · ').map(text=>`<span>${esc(text)}</span>`).join('')}</td><td><span class="task-status-badge" data-tone="${tone}">${esc(statusLabel(tone))}</span></td><td class="batch-time">${esc(time(b.createdAt/1000))}</td><td><button type="button" data-batch-open="${esc(b.id)}" aria-label="查看批次：${esc(b.config.name||'心理学自动发布')}">查看</button></td></tr>`;
  }).join('')+'</tbody></table></div>':'<div class="empty-state"><strong>'+ (state.batches.length?'本页没有匹配任务':batchDates.range!=='all'?'所选日期内暂无发布任务':'暂无发布任务')+'</strong><span>'+(state.batches.length?'调整搜索或内容类型筛选后重试。':batchDates.range!=='all'?'切换创建日期范围查看其他批次。':'点击右上角“新建发布任务”开始。')+'</span></div>';
  if($('#batchDetail').open)renderSelectedBatch();

}
$('#batchForm').addEventListener('input',event=>{ if(['accountGroup','accountSearch','videoSource','videoFiles'].includes(event.target?.id))return; if(!state.busy){state.requestId=crypto.randomUUID();state.submittedInput=null;} summary(); });
document.querySelectorAll('[data-media]').forEach(button=>button.addEventListener('click',async()=>{
  if(state.busy||state.mediaType===button.dataset.media)return;
  state.mediaType=button.dataset.media;state.requestId=crypto.randomUUID();state.submittedInput=null;
  document.querySelectorAll('[data-media]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});
  renderTemplates();summary();
  try{await loadAccounts();}catch(e){message(e.message,true);}
}));
$('#refreshAccounts').addEventListener('click',()=>loadAccounts().catch(e=>message(e.message,true)));
$('#refreshBatches').addEventListener('click',()=>loadBatches().catch(e=>message(e.message,true)));
async function handleBatchAction(event){
  const deleteButton=event.target.closest('[data-delete]');
  if(deleteButton){
    if(!confirm('删除这条失败内容？删除后将不再重试，其他内容保留。'))return;
    deleteButton.disabled=true;
    try{await api('/api/psychology-auto-publish/'+encodeURIComponent(deleteButton.dataset.delete),undefined,'DELETE');await loadBatches();}
    catch(e){message(e.message,true);deleteButton.disabled=false;}
    return;
  }
  const groupButton=event.target.closest('[data-group-retry]');
  if(groupButton){groupButton.disabled=true;try{await api('/api/psychology-auto-publish/groups/'+encodeURIComponent(groupButton.dataset.groupRetry)+'/retry',{});await loadBatches();}catch(e){message(e.message,true);groupButton.disabled=false;}return;}
  const button=event.target.closest('[data-retry]');if(!button)return;button.disabled=true;
  try{await api('/api/psychology-auto-publish/'+encodeURIComponent(button.dataset.retry)+'/retry',{});await loadBatches();}
  catch(e){message(e.message,true);button.disabled=false;}
}
$('#batchDetailBody').addEventListener('click',handleBatchAction);
$('#batchDetailItems').addEventListener('click',handleBatchAction);
$('#batchForm').addEventListener('submit',async event=>{
  event.preventDefault();if(state.busy)return;
  if(state.readyLoading||state.readyError)return message(state.readyError||'正在核对待发布素材，请稍候。',true);
  if(picker.active)return submitSelectedVideos();
  if(!state.optionsLoaded)return message('请等待题库选项加载完成，或重新打开新建任务重试。',true);
  if(state.accountsLoading||state.accountsMedia!==state.mediaType)return message('请等待当前内容类型的发布账号加载完成，或点击刷新账号重试。',true);
  if(sourceType()==='topic-bank'&&!state.canUseTopics)return message('当前账号没有模板题库权限，请联系管理员开通后创建视频任务。',true);
  if(sourceType()==='video-hits'&&!state.canUseVideoHits)return message('当前账号没有视频爆款权限。',true);
  if(hitPhotos()&&(photoPicker.busy||!photoPicker.refs().length))return message('请等待列表读取完成并勾选二创图文。',true);
  const ids=selected(),count=batchCount();
  if(!ids.length)return message('请先选择发布账号。',true);
  const receiverError=photoReceivers.validate(ids);if(receiverError)return message(receiverError,true);
  if(count<ids.length)return message(hitPhotos()?'已选图文数量少于发布账号数，请减少账号或增加图文。':'生成总数不能少于所选账号数。',true);
  if(sourceType()==='topic-bank'&&(!$('#topicBank').value||$('#topicBank').value!==$('#template').value))return message('请选择与生成模板对应的具体题库。',true);
  let tiktokOne;try{tiktokOne=one.context();}catch(e){return message(e.message,true);}
  const hitVideoImportSource=sourceType()==='video-hits'&&!hitPhotos()&&!fixedHitVideo()?String($('#hitVideoImportSource')?.value||'').trim().toLowerCase():'';
  const body=state.submittedInput||{...(photoReceivers.enabled()?{mentionReceiver:true}:{}),...(hitVideoImportSource?{importSource:hitVideoImportSource}:{}),...(state.minFollowers?{minFollowers:state.minFollowers}:{}),...(tiktokOne?{tiktokOne}:{}),styleMode:$('#styleMode').value,styleId:$('#styleId').value,...(sourceType()==='video-hits'?{isAiGenerated:hitPhotos()?$('#hitPhotoAi').checked:$('#hitVideoAi').checked,...(hitPhotos()?{photoVersions:photoPicker.refs()}:fixedHitVideo()?{videoVersions:[state.readyVideo.ref]}:{} )}:{}),allowPeerReuse:sourceType()!=='video-hits'&&$('#allowPeerReuse').value==='yes',requestId:state.requestId,name:$('#batchName').value,mediaType:state.mediaType,template:sourceType()==='video-hits'?(hitPhotos()?'selected-photo':'selected-video'):$('#template').value,sourceType:sourceType(),...(sourceType()==='copy-library'?{libraryMediaType:$('#libraryMediaType').value}:{}),onlyUnused:sourceType()==='topic-bank'&&$('#onlyUnused').checked,count,connectionIds:ids,selection:$('#selection').value,query:$('#query').value,scheduleAt:Math.floor(parsePublishInput($('#scheduleAt').value)/1000),intervalMinutes:Number($('#intervalMinutes').value),rewriteCopy:state.mediaType==='photo'&&$('#rewriteCopy')?.checked===true,musicIds:state.mediaType==='photo'?musicPool():[]};
  if(hitPhotos()&&!confirm('确认发布所选 '+body.count+' 条二创图文？将按图片顺序直接发布，使用已保存文案，并按已选账号轮流分配。'+(body.mentionReceiver?'每条随机 @ 一个其他承接账号并追加引导文案。':'')+'每个二创版本只提交一次。'))return;
  if(!syncShorts(body))return;
  if(!body.shorts&&body.sourceType==='video-hits'&&body.mediaType==='video'&&!confirm((body.videoVersions?'确认发布已选的 '+body.count+' 条二创成片？':'确认从视频爆款抽取 '+body.count+' 条二创成片并发布？')+'\n将使用已保存的二创文案，按已选账号分配。'+(body.mentionReceiver?'每条随机 @ 一个其他承接账号并追加引导文案。':'')+'每个二创只提交一次。'))return;
  state.submittedInput=body;state.busy=true;$('#closeCreateBatch').disabled=true;
  const controls=[...$('#batchForm').querySelectorAll('input,select,textarea,button')];controls.forEach(n=>n.disabled=true);
  message(body.tiktokOne?'正在检查账号并申请加入项目，随后创建任务…':hitPhotos()?'正在核对二创图片并创建图文发布任务…':'正在抽取选题并创建自动发布任务…');
  try {
    const data=await api('/api/psychology-auto-publish',body);
    one.markJoined(body.tiktokOne,body.connectionIds);
    if(body.template==='selected-photo')photoPicker.clear();finishCreation();globalThis.LFUI?.toast('发布任务已创建，可以在列表中查看进度。');
    state.requestId=crypto.randomUUID();state.submittedInput=null;
    message(data.duplicate?'该批次已创建，已恢复任务状态。':'任务已加入队列，每20条素材就绪后整批提交。');
    try {
      const options=await api('/api/psychology-auto-publish/options');state.topicCounts=options.topicCounts;state.libraryCounts=options.libraryCounts;renderSources();
      await loadBatches();
    } catch(error) { message('批次已创建，刷新状态失败：'+error.message+'。请使用刷新进度查看。',true); }
  } catch(e){message(e.message+'；若是网络错误，直接再次提交会恢复同一批次。',true);}
  finally{state.busy=false;$('#closeCreateBatch').disabled=false;controls.forEach(n=>n.disabled=false);renderSources();$('#styleId').disabled=$('#styleMode').value!=='fixed';renderAccountControls();}
});

function renderBatchDetail(b){
 const labels={queued:'等待执行',running:'执行中',done:'生成完成',submitted:'已提交中台',failed:'失败',cancelled:'已取消',missing:'记录缺失',handoff:'等待卡片渲染'};

    const items=b.items||[];
    const status=batchStatus(items,b.groups||[]);
    const submitted=items.filter(i=>i.status==='submitted').length;
    const running=items.filter(i=>['running','handoff','done'].includes(i.status)).length;
    const ready=items.filter(i=>i.status==='ready').length;
    const failed=items.filter(i=>['production_failed','publish_failed'].includes(itemState(i)));
    const missing=items.filter(i=>itemState(i)==='missing').length;
    const retryItems=items.filter(i=>['failed','handoff'].includes(i.status));
    const template=(state.templates[b.config.mediaType]||[]).find(t=>t.id===b.config.template)?.label||templateLabel(b.config.template);
    const accounts=[...new Set(items.map(i=>i.connectionId).filter(Boolean))].map(accountName);
    const schedule=Object.entries(items.reduce((map,i)=>{const key=time(i.scheduleAt);map[key]=(map[key]||0)+1;return map;},{})).map(([when,count])=>`<span><b>${esc(when)}</b><em>${count} 条</em></span>`).join('');
    const message=missing?publicationSummary(items):(b.groups||[]).find(g=>g.error)?.error||failed[0]?.failureReason||failed[0]?.error||items.find(i=>i.message)?.message||(!items.length?'该批次内容已全部删除。':submitted===items.length?'已全部提交官方发布中台。':`${labels[items[0]?.status]||'等待执行'} · ${submitted} / ${items.length} 已提交`);
    return `<article class="auto-task-item" data-status="${esc(status)}">
      <div class="task-item-head"><div><strong>${esc(b.config.name||'心理学自动发布')}</strong><small>${esc(time(b.createdAt/1000))} · ${b.config.mediaType==='photo'?'图文':'视频'} · ${esc(template)}</small></div><div class="task-head-actions"><span class="task-status-badge" data-tone="${esc(status)}">${esc(statusLabel(status))}</span></div></div>
      ${accounts.length?`<details class="task-accounts"><summary>${accounts.length} 个发布账号</summary><div class="task-groups">${accounts.map(name=>`<b>${esc(name)}</b>`).join('')}</div></details>`:''}
      <div class="detail-summary"><div><strong>${accounts.length}</strong><span>发布账号</span></div><div><strong>${items.length}</strong><span>本批内容</span></div><div><strong>${submitted}</strong><span>已提交中台</span></div></div>
      <div class="batch-detail-columns"><section class="batch-stage-summary"><h3 class="detail-publication-heading">发布状态</h3>
      <p>${esc(publicationSummary(items))}</p>${message!==publicationSummary(items)?`<p>${esc(message)}</p>`:''}
      <div class="task-counts">${b.config.tiktokOne?`<span>挂锚点 · 项目 ${esc(b.config.tiktokOne.campaignId)}</span>`:''}${b.config.minFollowers?`<span>创建时要求 ≥${b.config.minFollowers} 粉丝</span>`:''}<span>预计 ${b.config.count} 条${b.deletedCount?' · 已删除 '+b.deletedCount+' 条':''}</span><span>执行中 ${running}</span><span>待合批 ${ready}</span><span>已提交中台 ${submitted}</span><span>失败 ${failed.length}</span>${missing?`<span>记录缺失 ${missing}</span>`:''}${items.some(i=>i.retryAt)?`<span>自动重试 ${Math.max(...items.map(i=>i.retryCount||0))}/2 · 等待排队</span>`:''}${b.config.mediaType==='photo'?`<span>${b.config.rewriteCopy?'改写文案':'保留原文'}</span><span>${b.config.musicIds?.length?'音乐池 '+b.config.musicIds.length+' 首':'自动配乐'}</span>`:''}<span>${b.config.sourceType==='video-hits'?(b.config.mediaType==='photo'?'视频爆款 · 二创图文':'视频爆款 · 二创成片'):b.config.sourceType==='selected-videos'?'已确认成片':b.config.sourceType==='library'?'文案库 · 按表现进化':b.config.sourceType==='copy-library'?'文案库原文':b.config.sourceType==='copy-bank'?'文案库改写':b.config.sourceType==='topic-bank'?'模板题库':'同行爆款'}</span></div>
      </section>${(b.groups||[]).length?`<div class="publish-groups"><strong>中台发布分组 · 每组最多20条</strong>${b.groups.map(g=>{const members=items.filter(i=>i.groupId===g.id);const n=members.filter(i=>['ready','submitted'].includes(i.status)).length;return `<div class="publish-group"><span>第 ${g.number} 批 · ${g.count} 条 · ${publicationSummary(members)}${g.remoteBatchId?`<small>中台编号：${esc(g.remoteBatchId)}</small>`:''}${g.error?`<small class="error">${esc(g.error)}</small>`:''}</span>${g.canRetry?`<button type="button" data-group-retry="${esc(g.id)}">${g.status==='waiting'?'提交剩余内容':'重试整批提交'}</button>`:''}</div>`;}).join('')}</div>`:''}
      </div>${schedule?`<details class="task-schedule"><summary>具体排期</summary>${schedule}</details>`:''}
      ${retryItems.length?`<div class="manual-items"><strong>待人工处理</strong>${retryItems.map(i=>`<div class="manual-item"><span>${esc(i.title||i.sourceId)}<small>${esc(i.error||i.message||labels[i.status])}</small></span><div class="manual-actions"><button type="button" data-retry="${esc(i.id)}">重试</button>${i.status==='failed'?`<button type="button" data-delete="${esc(i.id)}">删除</button>`:''}</div></div>`).join('')}</div>`:''}
    </article>`;
}
let selectedBatchId='';
function renderSelectedBatch(){
 const b=state.batches.find(b=>b.id===selectedBatchId);if(!b){$('#batchDetailBody').innerHTML='<div class="empty-state">该任务已不在当前页，请关闭详情并刷新列表。</div>';$('#batchDetailItems').innerHTML='';return;}
 $('#batchDetailBody').innerHTML=renderBatchDetail(b);
 $('#batchDetailItems').innerHTML=(b.items||[]).map(i=>`<article class="detail-item"><strong>${esc(i.title||i.sourceId||'未命名内容')}</strong><p>${esc(accountName(i.connectionId))} · ${esc(time(i.scheduleAt))}</p><p>${esc(itemLabel(itemState(i)))}</p>${i.photoReceiver?'<p>承接账号：<strong>@'+esc(i.photoReceiver.username)+'</strong> · 创建任务时随机分配</p><details><summary>查看'+(i.finalCaption?'最终发布文案':'已固定的引导文案')+'</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(i.finalCaption||i.photoReceiver.cta)+'</p></details>':''}${i.failureReason||i.error?'<div class="detail-failure"><strong>原因</strong><p>'+esc(i.failureReason||i.error)+'</p></div>':''}</article>`).join('')||'<div class="empty-state">该任务内容已全部删除。</div>';
}
function detailTab(items){$('#batchDetailBody').hidden=items;$('#batchDetailItems').hidden=!items;$('#detailOverviewTab').setAttribute('aria-selected',String(!items));$('#detailItemsTab').setAttribute('aria-selected',String(items));$('#detailOverviewTab').tabIndex=items?-1:0;$('#detailItemsTab').tabIndex=items?0:-1;}
$('#detailOverviewTab').addEventListener('click',()=>detailTab(false));$('#detailItemsTab').addEventListener('click',()=>detailTab(true));
for(const id of ['detailOverviewTab','detailItemsTab'])$('#'+id).addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const items=e.key==='End'||(e.key!=='Home'&&id==='detailOverviewTab');detailTab(items);$('#'+(items?'detailItemsTab':'detailOverviewTab')).focus();}});
const isStandaloneOnePath=(globalThis.location?.pathname||'').replace(/\/$/,'')==='/tiktok-one';
function showCreation(oneMode){
 document.body.classList.add('is-publish-create');$('#createBatchDialog').hidden=false;
 $('#contentStepLink').href=oneMode?'#videoSelectionSection':'#automaticContent';
 $('#composerMode').textContent=oneMode?'TikTok One':'普通发布';
 const eyebrow=$('.composer-eyebrow');if(eyebrow)eyebrow.textContent=oneMode?'TikTok One / 选片发布':'内容工厂 / 自动发布';
 const backLink=$('#closeCreateBatch');if(backLink){if(isStandaloneOnePath&&oneMode){backLink.href='/tiktok-one-report';backLink.textContent='查看 One 数据报表 →';}else{backLink.href='/psychology-publish';backLink.textContent='← 返回发布任务';}}
 $('#projectStepLink').hidden=!oneMode;
 $('#scheduleStepLink').innerHTML='<b>'+(oneMode?'04':'03')+'</b> 设置时间并发布';
 $('#projectSectionTitle').textContent=oneMode?'03 · TikTok One 项目':'TikTok One 项目';
 $('#scheduleSectionTitle').textContent=(oneMode?'04':'03')+' · 发布计划';
 $('#accountDistributionHint').textContent=oneMode?'视频随机均分给已选账号，条数相差不超过 1；同账号按设置的间隔发布。':'内容按已选账号轮流分配。';
 $('#createBatchLead').textContent=oneMode?'勾选视频和账号，选择项目、设置时间后直接发布。文案自动带入，视频随机均分。':'从二创成片或模板题库选择内容，设置账号与排期。';
 document.title=oneMode?'TikTok One · 选片发布':'新建发布任务 · 内容工厂';
}
function finishCreation(){ globalThis.location.assign(isStandaloneOnePath?'/tiktok-one-report?oneSource=tasks':'/psychology-publish'); }
async function openOnePage(){
 showCreation(true);picker.open();state.mediaType='video';state.minFollowers=1000;$('#accountFollowers').value='1000';$('#oneEnabled').checked=true;
 pruneFollowerSelection();resetAccountInput();
 document.querySelectorAll('[data-media]').forEach(b=>{const on=b.dataset.media==='video';b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
 renderTemplates();renderAccounts();
 try{await loadAccounts();one.sync();}catch(e){message(e.message,true);}
}
async function openNormalPage(){
 if(new URLSearchParams(globalThis.location.search).get('readyType')==='photo')state.mediaType='photo';
 showCreation(false);picker.close();$('#oneEnabled').checked=false;$('#oneEnabled').disabled=false;$('#photoOptions').open=false;one.sync();
 if(!state.optionsLoaded)renderTemplates();try{await loadCreation();}catch(e){message(e.message,true);}
}
$('#closeCreateBatch').addEventListener('click',e=>{if(state.busy)e.preventDefault();});
$('#closeBatchDetail').addEventListener('click',()=>$('#batchDetail').close());
$('#batchDetail').addEventListener('close',()=>{document.querySelector('[data-batch-open="'+CSS.escape(selectedBatchId)+'"]')?.focus();});
$('#batches').addEventListener('click',event=>{const button=event.target.closest('[data-batch-open]');if(!button)return;selectedBatchId=button.dataset.batchOpen;renderSelectedBatch();detailTab(false);$('#batchDetail').showModal();});
$('#batchSearch').addEventListener('input',renderBatches);$('#batchMedia').addEventListener('change',renderBatches);
const scheduleKey=()=>JSON.stringify([$('#scheduleAt').value,$('#intervalMinutes').value]);
function updateScheduleHint(){
 const now=Math.floor(Date.now()/1000),zone=publishTimeZone(),chosen=Math.floor(parsePublishInput($('#scheduleAt').value)/1000);
 $('#scheduleTimeLabel').textContent='首次发布时间（北京时间）';
 $('#scheduleTimeHint').textContent='当前 '+formatPublishTime(now,zone)+'；最早可选 '+formatPublishTime(Math.ceil((now+300)/60)*60,zone)+'。'+(Number.isFinite(chosen)?'已选 '+formatPublishTime(chosen,zone)+'。':'')+'按提交时刻计算，使用 24 小时制；全部排期须在未来 14 天内。';
}
$('#scheduleAt').value=localPublishInput(Date.now()+2*3600000);
for(const id of ['scheduleAt','intervalMinutes'])$('#'+id).addEventListener('change',()=>{if(!state.busy){resetAccountInput();summary();}});
$('#scheduleInTenMinutes').addEventListener('click',()=>{if(state.busy)return;$('#scheduleAt').value=localPublishInput(Math.ceil((Date.now()+600000)/60000)*60000);resetAccountInput();summary();});
updateScheduleHint();
// Load creation-only data when the dialog opens, never on list navigation.
let creationPromise;
async function loadCreation(){
 if(creationPromise)return creationPromise;
 creationPromise=(async()=>{
  const results=await Promise.allSettled([
   state.accountsLoaded&&state.accountsMedia===state.mediaType?Promise.resolve():loadAccounts(),
   state.optionsLoaded?Promise.resolve():(async()=>{
    const data=await api('/api/psychology-auto-publish/options');Object.assign(state,{templates:data.templates,counts:data.counts,libraryCounts:data.libraryCounts,libraryRewrites:data.libraryRewrites,topicCounts:data.topicCounts,canUseVideoHits:data.canUseVideoHits,canUseTopics:data.canUseTopics});
    // New manual batches never apply a previous batch's saved music selection.
    state.optionsLoaded=true;
    if(state.canUseVideoHits&&!state.photoSourceTouched&&$('#photoSource'))$('#photoSource').value='video-hits';
    renderTemplates();renderBatches();
    if(state.canUseVideoHits&&$('#hitVideoImportSourceOptions')){
      api('/api/psychology-video-hits/ready?mediaType=video').then(ready=>{
        const dl=$('#hitVideoImportSourceOptions');if(!dl||!Array.isArray(ready.importSources))return;
        dl.innerHTML=ready.importSources.map(s=>`<option value="${esc(s.value)}">${esc(s.value)}（${s.videos} 条视频）</option>`).join('');
      }).catch(()=>{});
    }
   })(),
  ]);
  const error=results.find(r=>r.status==='rejected');if(error)throw error.reason;
 })();
 try{await creationPromise;}finally{creationPromise=null;}
}
async function applyReadySelection(){
 const p=new URLSearchParams(globalThis.location.search),id=p.get('readySource');if(!id)return;
 state.readyLoading=true;message('正在核对所选素材…');
 try{
  const mediaType=p.get('readyType');if(!['photo','video'].includes(mediaType)||creationMode==='one'&&mediaType!=='video')throw Error('素材类型无效，请返回待发布素材重新选择。');
  const data=await api('/api/psychology-video-hits/ready?'+new URLSearchParams({sourceId:id,version:p.get('readyVersion')||'',revision:p.get('readyRevision')||'',mediaType}));
  const row=data.items?.[0],allowed=picker.active?(data.canOnePublish??data.canPublish):data.canPublish;if(!row||!allowed)throw Error('素材不可用或没有发布权限，请返回待发布素材重新选择。');
  if(picker.active)picker.preselect(row);
  else{
   state.mediaType=mediaType;$('#sourceType').value='video-hits';$('#photoSource').value='video-hits';
   if(mediaType==='photo')photoPicker.preselect(row);else state.readyVideo=row;
   document.querySelectorAll('[data-media]').forEach(b=>{const on=b.dataset.media===mediaType;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
   renderTemplates();summary();
   if (mediaType==='video' && p.get('studioShort')==='1' && creationMode==='normal') await mountShorts(row);
  }
  message('已带入「'+row.title+'」。请选择账号与发布时间后提交任务。');
 }catch(e){state.readyError=e.message;message(e.message,true);}finally{state.readyLoading=false;}
}
async function mountShorts(row){
 const box=document.createElement('section');
 box.id='crossPost';box.className='wide hit-source-note';
 $('#readyFixedVideo').after(box);
 let data;
 try{data=await api('/api/shorts');}catch{box.textContent='无法读取同步账号，仍可单独发布到 TikTok。';return;}
 const targets=(list,key,title)=>'<option value="">不同步</option>'+list.map(a=>'<option value="'+esc(a[key])+'">'+esc(a[title])+'</option>').join('');
 box.innerHTML=`<div class="section-title"><h3>同步发布短视频</h3><a href="/psychology-studio-films?networks=1" target="_blank" rel="noopener">管理账号与记录 ↗</a></div>
 <p class="field-hint">默认只发布到 TikTok。选中的平台共用下方发布时间，按平台独立执行，实际公开时间可能不同。</p>
 <label>Instagram Reels<select id="crossIg">${targets(data.configured?data.accounts.filter(a=>a.expires>Date.now()):[],'account','username')}</select></label>
 <p class="field-hint">${!data.configured?'尚未配置 Meta 应用':!data.accounts.length?'请先连接 Instagram 专业账号':''}</p>
 <div id="igFields" hidden><label>Reels 文案<textarea id="crossCaption" maxlength="2200">${esc(row.caption||'')}</textarea></label></div>
 <label>YouTube Shorts<select id="crossYt">${targets(data.channels,'channel','title')}</select></label>
 ${!data.channels.length?'<p class="field-hint">请先授权 YouTube 频道，或检查 YouTube 权限。</p>':''}
 <div id="ytFields" hidden>
 <label>视频标题<input id="crossTitle" maxlength="100" value="${esc(row.title||'')}"></label>
 <label>描述<textarea id="crossDescription">${esc(row.caption||'')}</textarea></label>
 <label>儿童定向内容<select id="crossKids"><option value="">请选择</option><option value="yes">是</option><option value="no">否</option></select></label>
 <label>逼真的篡改或合成内容<select id="crossSynthetic"><option value="">请选择</option><option value="yes">是</option><option value="no">否</option></select></label></div>`;
 const sync=()=>{resetAccountInput();$('#igFields').hidden=!$('#crossIg').value;$('#ytFields').hidden=!$('#crossYt').value;};
 box.addEventListener('change',sync);box.addEventListener('input',resetAccountInput);
}
function syncShorts(body){
 if(!fixedHitVideo() || !$('#crossIg') || !body.videoVersions)return true;
 const instagram=$('#crossIg').value,youtube=$('#crossYt').value;
 if(!instagram&&!youtube)return true;
 if(youtube&&(!$('#crossKids').value||!$('#crossSynthetic').value||!$('#crossTitle').value.trim())){
   message('请填写 YouTube 标题并确认受众和合成内容声明。',true);return false;
 }
 const names=['TikTok',instagram&&'Instagram @'+$('#crossIg').selectedOptions[0].textContent,youtube&&'YouTube '+$('#crossYt').selectedOptions[0].textContent].filter(Boolean);
 if(!confirm('确认将此成片排期公开发布到 '+names.join('、')+'？各平台独立执行，取消其中一个不会取消其他平台。'))return false;
 body.shorts={approved:true,...(instagram?{instagram,caption:$('#crossCaption').value}:{}),
   ...(youtube?{youtube,title:$('#crossTitle').value,description:$('#crossDescription').value,kids:$('#crossKids').value==='yes',synthetic:$('#crossSynthetic').value==='yes'}:{})};
 return true;
}
const creationMode=new URLSearchParams(globalThis.location.search).get('create')||(isStandaloneOnePath?'one':null);
if(creationMode)setInterval(()=>{if(!document.hidden)updateScheduleHint();},30000);
if(creationMode==='one')await openOnePage();else if(creationMode==='normal'){if(new URLSearchParams(location.search).get('source')==='video-hit-photos'){state.mediaType='photo';document.querySelectorAll('[data-media]').forEach(b=>{const active=b.dataset.media==='photo';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}await openNormalPage();if(new URLSearchParams(location.search).get('source')==='video-hit-photos'){$('#photoSource').value='video-hits';$('#photoSource').dispatchEvent(new Event('change'));}}else try{await loadBatches();}catch(e){message(e.message,true);}
if(['normal','one'].includes(creationMode))await applyReadySelection();
setInterval(()=>{if(!creationMode&&!document.hidden)loadBatches().catch(e=>message(e.message,true));},15000);

async function submitSelectedVideos(){
 if(picker.busy)return message('请等待视频上传或列表读取完成。',true);
 if(state.accountsLoading||state.accountsMedia!=='video')return message('请等待账号加载完成。',true);
 let body;try{
  if(state.submittedInput&&state.submittedScheduleKey!==scheduleKey())resetAccountInput();
  const tiktokOne=one.context();if(!tiktokOne)throw new Error('请选择 TikTok One 项目。');
  if(state.submittedInput)body=state.submittedInput;
  else{const items=picker.items(),error=publishScheduleError(items.map(item=>item.scheduleAt));if(error)throw Object.assign(new Error(error),{schedule:true});body={requestId:state.requestId,name:'TikTok One · 选片发布',tiktokOne,items};}
 }catch(e){updateScheduleHint();return message(e.message,true,!e.schedule);}
 state.submittedInput=body;state.submittedScheduleKey=scheduleKey();state.busy=true;$('#closeCreateBatch').disabled=true;
 const controls=[...$('#batchForm').querySelectorAll('input,select,textarea,button')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);
 const started=Date.now(),accountCount=new Set(body.items.map(i=>i.connectionId)).size;
 const waiting=()=>message('正在校验 '+body.items.length+' 条视频和 '+accountCount+' 个账号的项目权限 · 已等待 '+Math.floor((Date.now()-started)/1000)+' 秒。通过后自动进入任务列表，随后上传视频；请勿重复提交。',false,false);
 waiting();const progressTimer=setInterval(waiting,1000);
 try{const result=await api('/api/psychology-video-publish',body);clearInterval(progressTimer);finishCreation();picker.clear();picker.close();resetAccountInput();message(result.duplicate?'已恢复同一发布批次。':'已确认入队，可在任务列表查看实际发布结果。');await loadBatches();}
 catch(e){clearInterval(progressTimer);updateScheduleHint();message(e.message+(e.status>=400&&e.status<500?'':'；请求结果未确认，配置不变可再次提交以恢复同一批次。'),true,!(e.status===400&&/发布时间/.test(e.message)));}
 finally{clearInterval(progressTimer);state.busy=false;$('#closeCreateBatch').disabled=false;controls.forEach(([n,disabled])=>n.disabled=disabled);renderAccountControls();if(picker.active)$('#oneEnabled').disabled=true;}
}
