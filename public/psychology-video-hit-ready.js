import {materialId,mountMaterialDelete} from './psychology-video-hit-delete.js';
import {downloadReadyMaterials,formatBytes} from './psychology-video-hit-download.js';
import {mountVideoPosters} from './psychology-video-posters.js';
export function mountReadyHits(hooks={}){
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const root=$('readyLibrary'),posters=mountVideoPosters(root);let page=1,pageSize=12,rows=[],sourceFacets=[],trackMap=new Map(),trackObjMap=new Map(),tkAccMap=new Map(),stylePresetMap=new Map(),sourceRouting={},trackPrimaryTarget={},canPublish=false,canOnePublish=false,more=false,requestId=0,controller,lastSignature='',query='',importer=new URLSearchParams(location.search).get('importSource')||'',kind='all',imageIndex=0,previewRow=null;
 const trackLabel=v=>trackMap.get(v)||v;
 const styleLabel=v=>stylePresetMap.get(v)||v||'';
 const tkLabel=id=>tkAccMap.get(id)?.label||(id?'@'+id.slice(0,12):'');
 const resolveRoute=r=>{const direct=sourceRouting[r?.ref?.sourceId];if(direct?.targetAccountId)return direct;const fallback=trackPrimaryTarget[r?.importSource];if(fallback?.targetAccountId)return fallback;const tr=trackObjMap.get(r?.importSource);return {targetAccountId:tr?.accountIds?.[0]||'',stylePreset:direct?.stylePreset||fallback?.stylePreset||'',benchmarkHandle:direct?.benchmarkHandle||fallback?.benchmarkHandle||''};};
 const calcScheduleTs=dayOffset=>{const n=Number(dayOffset)||0;if(n<=0)return Math.floor(Date.now()/1000)+600;const d=new Date(Date.now()+n*86400000);d.setHours(20,0,0,0);return Math.floor(d.getTime()/1000);};
 fetch('/api/psychology-benchmarks/tracks',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(Array.isArray(d?.tracks)){trackMap=new Map(d.tracks.map(t=>[t.id,t.name]));trackObjMap=new Map(d.tracks.map(t=>[t.id,t]));}if(Array.isArray(d?.accounts))tkAccMap=new Map(d.accounts.map(a=>[a.id,a]));if(Array.isArray(d?.stylePresets))stylePresetMap=new Map(d.stylePresets.map(p=>[p.id,p.label]));if(d?.sourceRouting)sourceRouting=d.sourceRouting;if(d?.trackPrimaryTarget)trackPrimaryTarget=d.trackPrimaryTarget;renderSourcePills();if(rows.length)render();}).catch(()=>{});
 const syncSourceOptions=list=>{const dl=$('importSourceOptions');if(!dl||!Array.isArray(list))return;const seen=new Set([...dl.querySelectorAll('option')].map(o=>o.value));for(const item of list){if(item?.value&&!seen.has(item.value)){const opt=document.createElement('option');opt.value=item.value;dl.appendChild(opt);seen.add(item.value);}}};
 function renderSourcePills(){
  const host=$('readySourcePills');if(!host)return;
  if(!sourceFacets.length&&!importer&&!trackMap.size){host.hidden=true;host.innerHTML='';return;}
  const metricFor=item=>kind==='photo'?item.photos:kind==='video'?item.videos:item.total;
  const totalAll=sourceFacets.reduce((sum,item)=>sum+metricFor(item),0);
  const pills=[{value:'',label:'全部赛道',count:totalAll},...sourceFacets.map(item=>({value:item.value,label:trackLabel(item.value),count:metricFor(item)}))];
  for(const [id,name] of trackMap.entries())if(!pills.some(p=>p.value===id))pills.push({value:id,label:name,count:0});
  if(importer&&!pills.some(p=>p.value===importer))pills.push({value:importer,label:trackLabel(importer),count:0});
  host.hidden=false;
  host.innerHTML=pills.map(p=>'<button type="button" data-ready-source="'+esc(p.value)+'" aria-pressed="'+String(importer===p.value)+'">'+esc(p.label)+' <span>'+p.count+'</span></button>').join('');
 }
 const selected=new Map();let loading=false,downloading=false,downloadController=null;
 const setDownloadStatus=(text,isError=false)=>{const el=$('readyDownloadStatus');el.textContent=text;el.classList.toggle('vh-status-error',Boolean(isError));};
 const remove=mountMaterialDelete(async(data)=>{selected.clear();if($('readyPreviewDialog').open)$('readyPreviewDialog').close();await load();$('readyDeleteStatus').textContent='已删除 '+data.deleted+' 条素材。';});
 function selectionState(){
  const busy=loading||downloading;
  const count=rows.filter(r=>selected.has(materialId(r.ref))).length;
  $('readySelectPage').checked=rows.length>0&&count===rows.length;$('readySelectPage').indeterminate=count>0&&count<rows.length;
  $('readySelectPage').disabled=busy||!rows.length;$('readyDownloadSelected').disabled=busy||!selected.size;$('readyDeleteSelected').disabled=busy||!selected.size;$('readyClearSelection').disabled=busy||!selected.size;
  const selectedVideos=[...selected.values()].filter(r=>r?.canVideo);
  if($('readyBatchPublish')){$('readyBatchPublish').disabled=busy||!canPublish||!selectedVideos.length;$('readyBatchPublish').textContent=selectedVideos.length?'批量发布所选（'+selectedVideos.length+'条）':'批量发布所选';}
  $('readyCancelDownload').hidden=!downloading;$('readyCancelDownload').disabled=!downloading;
  $('readyDownloadSelected').textContent=downloading?'正在下载…':'下载所选';
  $('readySelectedCount').textContent='已选 '+selected.size+' 条（可跨页选择，最多 100 条）';
  root.querySelectorAll('[data-select-material]').forEach(input=>{const checked=selected.has(materialId(rows[Number(input.dataset.selectMaterial)].ref));input.checked=checked;input.disabled=busy;input.closest('.vr-card').classList.toggle('is-selected',checked);});
  root.querySelectorAll('[data-delete-ready]').forEach(b=>b.disabled=busy);
 }
 function choose(r,checked){const key=materialId(r.ref);if(checked){if(selected.size>=100&&!selected.has(key)){$('readyDeleteStatus').textContent='一次最多选择 100 条素材。';return;}selected.set(key,r);}else selected.delete(key);}
 function clearSelection(){if(downloading)return;selected.clear();$('readyDeleteStatus').textContent='';setDownloadStatus('');selectionState();}
 async function startDownload(){
  if(downloading||loading||!selected.size)return;
  const snapshot=[...selected.values()],activeKind=kind;
  downloading=true;downloadController=new AbortController();$('readyDeleteStatus').textContent='';selectionState();
  try{
   const result=await downloadReadyMaterials(snapshot,{
    mediaFilter:activeKind,
    signal:downloadController.signal,
    onProgress:p=>{
     if(p.stage==='packaging')setDownloadStatus('正在生成压缩包（已获取 '+p.filesFetched+' 个文件，'+formatBytes(p.bytesFetched)+'）…');
     else setDownloadStatus('正在下载素材 '+p.completedItems+' / '+p.totalItems+'（已获取 '+p.filesFetched+' 个文件，'+formatBytes(p.bytesFetched)+'）…');
    }
   });
   const packText=result.archivesSaved>1?'，共分 '+result.archivesSaved+' 卷 ZIP 压缩包保存':'，已保存为 ZIP 压缩包';
   if(result.failures.length){
    setDownloadStatus('已完成下载：成功 '+result.succeededItems+' / '+result.totalItems+' 条（共 '+result.filesFetched+' 个文件，'+formatBytes(result.totalBytes)+'）'+packText+'；另有 '+result.failures.length+' 条记录存在读取失败，详见压缩包内 下载失败记录.txt。',true);
   }else{
    setDownloadStatus('已完成下载：'+result.succeededItems+' 条素材（共 '+result.filesFetched+' 个文件，'+formatBytes(result.totalBytes)+'）'+packText+'。');
   }
  }catch(e){
   if(e?.name==='AbortError')setDownloadStatus('已取消批量下载。');
   else setDownloadStatus(e?.message||'批量下载失败，请重试。',true);
  }finally{
   downloading=false;downloadController=null;selectionState();
  }
 }
 $('readySelectPage').onchange=e=>{rows.forEach(r=>choose(r,e.target.checked));selectionState();};
 $('readyDownloadSelected').onclick=startDownload;$('readyCancelDownload').onclick=()=>{downloadController?.abort();};
 $('readyClearSelection').onclick=clearSelection;$('readyDeleteSelected').onclick=()=>remove([...selected.values()]);
 const fmtBjInput=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;};
 const parseBjInput=val=>{const m=String(val||'').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);return m?Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4])-8,Number(m[5])):Date.now()+3600000;};
 $('batchPublishClose')?.addEventListener('click',()=>$('batchPublishDialog')?.close());
 $('readyBatchPublish')?.addEventListener('click',async()=>{
  const vids=[...selected.values()].filter(r=>r?.canVideo);
  if(!vids.length)return;
  const dlg=$('batchPublishDialog');if(!dlg)return;
  $('batchPublishSummary').textContent='已勾选 '+vids.length+' 条视频成片，每条仅发布一次，提交后永久锁定绝不复发。';
  $('batchPublishStatus').textContent='正在读取可发布账号…';
  $('batchPublishSubmit').disabled=true;
  $('batchPublishSchedule').value=fmtBjInput(Date.now()+3600000);
  dlg.showModal();
  try{
   const res=await fetch('/api/official-tiktok/publish-accounts?module=psychology&media=video',{cache:'no-store'}),data=await res.json();
   if(!res.ok)throw new Error(data.error||'读取账号失败');
   const accs=data.accounts||[];
   $('batchPublishAccount').innerHTML='<option value="">请选择发布账号</option>'+accs.map(a=>'<option value="'+esc(a.connectionId||a.id)+'">'+esc(a.username||a.displayName||a.connectionId||a.id)+'</option>').join('');
   const preTarget=resolveRoute(vids[0])?.targetAccountId||'';
   if(preTarget&&[...$('batchPublishAccount').options].some(o=>o.value===preTarget))$('batchPublishAccount').value=preTarget;
   $('batchPublishStatus').textContent='';
   $('batchPublishSubmit').disabled=false;
  }catch(err){$('batchPublishStatus').textContent=err.message||'读取账号失败';}
 });
 $('batchPublishForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const vids=[...selected.values()].filter(r=>r?.canVideo);
  const accId=$('batchPublishAccount').value;
  if(!vids.length||!accId)return;
  $('batchPublishSubmit').disabled=true;$('batchPublishStatus').textContent='正在创建批量发布排期…';
  try{
   const scheduleAt=Math.floor(parseBjInput($('batchPublishSchedule').value)/1000);
   const intervalMinutes=Number($('batchPublishInterval').value)||1440;
   const isAiGenerated=$('batchPublishAi').value==='true';
   const firstTrack=trackLabel(vids[0].importSource)||'素材库';
   const res=await fetch('/api/psychology-auto-publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),name:(firstTrack+' · 批量 '+vids.length+' 条').slice(0,80),mediaType:'video',template:'selected-video',sourceType:'video-hits',isAiGenerated,videoVersions:vids.map(v=>v.ref),count:vids.length,connectionIds:[accId],selection:'recent',query:'',scheduleAt,intervalMinutes,allowPeerReuse:false,rewriteCopy:false,musicIds:[]})});
   const data=await res.json();
   if(!res.ok)throw new Error(data.error||'批量发布提交失败');
   $('batchPublishDialog').close();
   selected.clear();
   globalThis.LFUI?.toast('已提交 '+vids.length+' 条视频的定时发布排期！');
   await load();
  }catch(err){$('batchPublishStatus').textContent=err.message||'批量发布提交失败';}
  finally{$('batchPublishSubmit').disabled=false;}
 });
 root.hidden=false;
 const detail=r=>'/psychology-video-hits/detail?id='+r.ref.sourceId+'&version='+r.ref.version;
 const created=value=>{const n=Number(value);return Number.isFinite(n)&&n>0?new Date(n).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';};
 const publish=(r,type,mode='normal')=>mode==='one'?'/tiktok-one?readySource='+r.ref.sourceId+'&readyVersion='+r.ref.version+'&readyRevision='+r.ref.revision+'&readyType='+type:'/psychology-publish?create='+mode+'&readySource='+r.ref.sourceId+'&readyVersion='+r.ref.version+'&readyRevision='+r.ref.revision+'&readyType='+type+(r.importSource?'&trackId='+encodeURIComponent(r.importSource):'');
 function render(){
  $('readyCards').innerHTML=rows.map((r,i)=>{
   const photo=r.canPhoto&&kind!=='video';
   const cover=photo?'<button class="vr-photo-cover" data-preview="'+i+'" aria-label="预览图文：'+esc(r.title)+'"><img src="'+esc(r.frames[0].previewUrl)+'" alt="'+esc(r.title)+' · 第1张" loading="lazy" referrerpolicy="no-referrer"><span>'+r.frames.length+' 张图片 · 点击预览</span></button>':'<div class="vr-player"><video controls playsinline preload="none" src="'+esc(r.previewUrl)+'" data-cover-src="'+esc(r.previewUrl)+'" aria-label="预览 '+esc(r.title)+'"></video><span class="video-cover-status" role="status">读取封面…</span><button type="button" class="video-cover-button" aria-label="播放视频预览" hidden><img alt="成片封面"><span aria-hidden="true">▶</span></button></div>';
   const route=resolveRoute(r);
   const targetId=route.targetAccountId;
   const styleBadge=route.stylePreset?'<span class="vr-source-badge">🎭 '+esc(styleLabel(route.stylePreset))+'</span>':'';
   const targetBadge=targetId?'<span class="vr-ready">🎯 '+esc(tkLabel(targetId))+'</span>':'<span class="vr-ready">待发布成片</span>';
   const publishDetailUrl=detail(r)+'&openPublish=1'+(targetId?'&targetAccount='+encodeURIComponent(targetId):'');
   const actionBtn=canPublish&&r.canVideo?'<a class="vr-primary" href="'+publishDetailUrl+'">去发布成片 →</a>':'';
   return '<article class="vr-card"><label class="vr-select"><input type="checkbox" data-select-material="'+i+'" aria-label="选择素材 '+esc(materialId(r.ref))+'">选择素材</label>'+cover+'<div class="vr-card-body"><div class="vr-badges"><span class="vr-source-badge">'+esc(trackLabel(r.importSource))+'</span>'+styleBadge+targetBadge+(r.canPhoto?'<span>图文 · '+r.frames.length+' 张</span>':'')+(r.canVideo?'<span>视频成片</span>':'')+'</div><h3>'+esc(r.title)+'</h3><p class="vr-provenance">'+esc(trackLabel(r.importSource))+(route.benchmarkHandle?' · 对标 '+esc(route.benchmarkHandle):'')+' · '+esc(r.name)+'</p><p class="vr-created">创建时间 <time datetime="'+(Number(r.createdAt)>0?new Date(r.createdAt).toISOString():'')+'">'+esc(created(r.createdAt))+'</time></p><details class="vr-caption"><summary>查看发布文案</summary><p>'+esc(r.caption)+'</p></details><div class="vr-card-actions">'+(canPublish?(actionBtn+(r.canPhoto?'<a class="vr-primary" href="'+publish(r,'photo')+'">创建图文任务</a>':'')):'<span class="vh-note">需要心理学发布权限才能创建任务</span>')+'</div><div class="vr-secondary"><button type="button" data-requeue-remake="'+i+'">🔄 不满意重做</button><a href="'+detail(r)+'">查看详情</a><button type="button" class="vh-danger" data-delete-ready="'+i+'">删除</button>'+(photo&&r.canVideo?'<button data-preview-video="'+i+'">播放成片</button>':'')+(canOnePublish&&r.canVideo?'<a href="'+publish(r,'video','one')+'">TikTok One 发布</a>':'')+'</div></div></article>';
  }).join('')||'<div class="vr-empty"><strong>暂无符合条件的待发布素材</strong><p>仅展示已启用、素材齐全且未提交发布的二创。可调整筛选，或到来源管理补齐并启用版本。</p><a href="/psychology-video-hits?view=sources">查看来源管理 →</a></div>';
  posters.refresh();selectionState();
 }
 async function load(){
  const seq=++requestId;loading=true;selectionState();controller?.abort();controller=new AbortController();$('readyStatus').textContent='正在读取待发布素材…';$('readyPrev').disabled=true;$('readyNext').disabled=true;
  try{
   const response=await fetch('/api/psychology-video-hits/ready?'+new URLSearchParams({page,pageSize,mediaType:kind,q:query,importSource:importer}),{cache:'no-store',signal:controller.signal}),data=await response.json();if(!response.ok)throw Error(data.error||'待发布素材读取失败');if(seq!==requestId)return;
   if(page>Math.max(1,Math.ceil(data.total/data.pageSize))){page=1;return load();}
   rows=data.items;sourceFacets=data.importSources||[];canPublish=data.canPublish;canOnePublish=Boolean(data.canOnePublish??data.canPublish);more=data.hasMore;
   syncSourceOptions(sourceFacets);renderSourcePills();
   for(const [k,value] of Object.entries({all:data.counts.total,photo:data.counts.photos,video:data.counts.videos}))$('readyCount-'+k).textContent=value;
   const signature=JSON.stringify([rows,canPublish,canOnePublish,kind]);if(signature!==lastSignature){lastSignature=signature;render();}
   $('readyStatus').textContent='当前筛选共 '+data.total+' 个待发布版本 · 已排除已发布、已提交任务和未准备好的内容';$('readyPage').textContent='第 '+(data.total?page:0)+' / '+Math.ceil(data.total/data.pageSize)+' 页';
  }catch(e){if(seq!==requestId||e.name==='AbortError')return;$('readyStatus').textContent=e.message;rows=[];more=false;lastSignature='';$('readyCards').innerHTML='<div class="vr-empty">读取失败，请点击刷新重试。</div>';for(const k of ['all','photo','video'])$('readyCount-'+k).textContent='—';}
  finally{if(seq===requestId){loading=false;selectionState();$('readyPrev').disabled=page<=1;$('readyNext').disabled=!more;}}
 }
 function showPhoto(){const frame=previewRow.frames[imageIndex];$('readyPreviewImage').src=frame.previewUrl;$('readyPreviewImage').alt=previewRow.title+' · 第 '+(imageIndex+1)+' 张';$('readyPreviewText').textContent=frame.text||'';$('readyPreviewPosition').textContent=(imageIndex+1)+' / '+previewRow.frames.length;$('readyImagePrev').disabled=imageIndex===0;$('readyImageNext').disabled=imageIndex===previewRow.frames.length-1;}
 function preview(row,video){previewRow=row;imageIndex=0;$('readyPreviewTitle').textContent=row.title;$('readyPreviewCaption').textContent=row.caption;$('readyPreviewPhotos').hidden=video;$('readyPreviewVideo').hidden=!video;if(video)$('readyPreviewVideo').src=row.previewUrl;else showPhoto();$('readyPreviewDialog').showModal();}
 $('readyCards').onchange=e=>{const input=e.target.closest('[data-select-material]');if(input){choose(rows[Number(input.dataset.selectMaterial)],input.checked);selectionState();}};
 $('readyCards').onclick=async e=>{
  const approve=e.target.closest('[data-approve-publish]');
  if(approve){
   const idx=Number(approve.dataset.approvePublish),row=rows[idx],route=resolveRoute(row);
   if(!row||!route.targetAccountId)return;
   const daySel=approve.closest('.vr-card')?.querySelector('[data-schedule-day]');
   const dayVal=daySel?Number(daySel.value):0;
   const dayText=daySel?.selectedOptions?.[0]?.textContent||'今天（+10分钟）';
   const targetName=tkLabel(route.targetAccountId);
   if(!confirm('确认 1 对 1 排期发给专属号 '+targetName+'（时间：'+dayText+'）？\n发布后该成片将永久锁定，绝不复发给其他账号。'))return;
   approve.disabled=true;approve.textContent='正在排期…';
   try{
    const res=await fetch('/api/psychology-auto-publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),name:(trackLabel(row.importSource)+' · '+targetName+' · '+row.title).slice(0,80),mediaType:'video',template:'selected-video',sourceType:'video-hits',isAiGenerated:true,videoVersions:[row.ref],count:1,connectionIds:[route.targetAccountId],selection:'recent',query:'',scheduleAt:calcScheduleTs(dayVal),intervalMinutes:60,allowPeerReuse:false,rewriteCopy:false,musicIds:[]})});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'提交排期失败');
    globalThis.LFUI?.toast('已排期发给 '+targetName+'（'+dayText+'），该成片已锁定防复发！');
    await load();
   }catch(err){
    globalThis.LFUI?.toast(err.message||'提交排期失败',true);
    approve.disabled=false;approve.textContent='✅ 排期发给 '+targetName;
   }
   return;
  }
  const requeue=e.target.closest('[data-requeue-remake]');
  if(requeue){
   const row=rows[Number(requeue.dataset.requeueRemake)];
   if(!row)return;
   const reason=prompt('请输入重做修改意见（可选，例如：节奏再快点 / 换更暗黑的画风）：','不满意，重新生成');
   if(reason===null)return;
   requeue.disabled=true;requeue.textContent='正在打回…';
   try{
    const res=await fetch('/api/psychology-benchmarks/tasks/requeue-by-source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sourceId:row.ref.sourceId,reason})});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'打回重做失败');
    globalThis.LFUI?.toast(data.requeued?'已打回待复刻队列，下一轮将按意见重新生成！':'已记录重做意见。');
    hooks.onDelete?.({kind:'version',id:row.ref.sourceId,version:row.ref.version,revision:row.ref.revision,title:row.title,refresh:async()=>{selected.clear();await load();}});
   }catch(err){
    globalThis.LFUI?.toast(err.message||'打回失败',true);
    requeue.disabled=false;requeue.textContent='🔄 不满意重做';
   }
   return;
  }
  const deletion=e.target.closest('[data-delete-ready]');if(deletion){const row=rows[Number(deletion.dataset.deleteReady)];hooks.onDelete?.({kind:'version',id:row.ref.sourceId,version:row.ref.version,revision:row.ref.revision,title:row.title,refresh:async()=>{selected.clear();await load();}});return;}const image=e.target.closest('[data-preview]'),video=e.target.closest('[data-preview-video]');if(image)preview(rows[Number(image.dataset.preview)],false);if(video)preview(rows[Number(video.dataset.previewVideo)],true);};
 $('readyClosePreview').onclick=()=>$('readyPreviewDialog').close();$('readyPreviewDialog').addEventListener('close',()=>{$('readyPreviewVideo').pause();$('readyPreviewVideo').removeAttribute('src');$('readyPreviewImage').removeAttribute('src');});
 $('readyImagePrev').onclick=()=>{if(imageIndex>0){imageIndex--;showPhoto();}};$('readyImageNext').onclick=()=>{if(imageIndex<previewRow.frames.length-1){imageIndex++;showPhoto();}};
 $('readyFilters').onsubmit=e=>{e.preventDefault();if(downloading)return;clearSelection();query=$('readyQuery').value.trim();importer=$('readyImporter').value.trim().toLowerCase();$('readyImporter').value=importer;page=1;load();};
 $('readySourcePills')?.addEventListener('click',e=>{if(downloading)return;const b=e.target.closest('[data-ready-source]');if(!b)return;clearSelection();importer=b.dataset.readySource||'';$('readyImporter').value=importer;page=1;load();});
 $('readyTypes').onclick=e=>{if(downloading)return;const b=e.target.closest('[data-ready-type]');if(!b)return;clearSelection();kind=b.dataset.readyType;page=1;for(const n of $('readyTypes').querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===b));renderSourcePills();load();};
 $('readyRefresh').onclick=()=>{if(downloading)return;clearSelection();posters.retryFailures();load();};$('readyPrev').onclick=()=>{page--;load();};$('readyNext').onclick=()=>{page++;load();};
 $('readyPageSize')?.addEventListener('change',e=>{if(downloading)return;pageSize=Number(e.target.value)||12;page=1;load();});
 root.addEventListener('play',e=>{if(e.target.tagName==='VIDEO')root.querySelectorAll('video').forEach(v=>{if(v!==e.target)v.pause();});},true);
 window.addEventListener('pageshow',e=>{if(e.persisted)load();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)load();});
 load();
}
