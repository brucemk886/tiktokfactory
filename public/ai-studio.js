export function start({el,node,button,api,jobRow,labels,refresh,update}){
 const route=location.pathname.replace('.html','').slice(4);
 const pages={accounts:'生成账号管理',center:'创作中心',queue:'生成队列',image:'图片生成',video:'视频生成',results:'生成结果'};
 const main=document.querySelector('main.av'),grid=main.querySelector('.av-grid');
 const heading=main.querySelector('h1');
 const link=(label,path)=>{const a=node('a',label);a.href=path;return a;};
 const block=(html,cls='av-box')=>{const section=node('section','',cls);section.innerHTML=html;return section;};
 const val=id=>el(id).value;
 const studio=async data=>{
  const res=await fetch('/api/ai-studio',data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{});
  const out=await res.json();if(!res.ok)throw Error(out.error||'请求失败');return out;
 };
 heading.textContent=pages[route];document.title=heading.textContent+' · AI';
 heading.nextElementSibling.textContent=({accounts:'管理视频设备、平台授权和图片生成账号。',center:'从选题开始，先确认每个镜头的生成提示词。',queue:'图片和视频任务 · 每 15 秒刷新一次',image:'输入提示词直接生成，或从创作中心导入分镜。',video:'完成后进入生成结果，可供已有自动运营计划选用。',results:'选择成片或勾选图片，进入发布页后再确认账号、文案和排期。'})[route];
 main.hidden=false;grid.classList.add('studio-view');
 el('settings').hidden=route==='accounts';
 if(route!=='accounts')el('settings').onclick=()=>location.assign('/ai-accounts');
 heading.parentElement.after(link('生成队列','/ai-queue'),link('生成结果','/ai-results'));
 if(route==='accounts'){
  grid.hidden=true;
  const modal=el('modal');
  const panel=block('<header><h2>图片生成</h2><a href="/image-settings">管理账号与额度 ↗</a></header><div id="studioAccounts"></div>');
  const video=block('');
  main.append(video,panel);el('close').hidden=true;
  video.append(...modal.childNodes);video.querySelector('h2').textContent='视频生成';
  fetch('/api/image-settings').then(r=>r.json()).then(d=>{
   const list=el('studioAccounts');
   list.append(node('p',d.enabled?'已开启 · 每日限额 '+d.limit:'尚未启用图片生成'));
   for(const a of [...(d.studios||[]),...(d.keys||[])])list.append(node('div',a.name+' · '+(a.enabled===false?'停用':a.id===d.active?'当前使用':'已配置'),'av-item'));
  }).catch(()=>el('studioAccounts').textContent='账号状态读取失败');
  return;
 }
 if(route==='center'){
  grid.innerHTML='';
  const form=block(`<h2>创作方向</h2><label>内容类型<select id="kind"><option>图集</option><option>视频</option></select></label>
  <label>选题方向与素材信息<textarea rows="6" id="topic" maxlength="2500" placeholder="输入创作方向、目标市场、用户痛点、商品或测试网站信息。也可以粘贴对标文案。"></textarea></label>
  <label>创作模板<select id="template"><option>遵循原选题</option><option>原生场景展示</option><option>前后效果对比</option><option>文字钩子种草</option><option>社交送礼种草</option></select></label>
  <div class="av-row"><label>内容语言<select id="language"><option>英语</option><option>西班牙语</option><option>中文</option></select></label><label><span id="units">图集张数</span><input id="amount" type="number" min="1" max="10" value="4"></label></div>
  <button id="plan" class="av-primary">AI 策划分镜</button><small>调用一次策划服务，确认前不会生成图片或视频。</small><p role="alert" id="error"></p>`);
  const preview=block('<h2>分镜预览</h2><p>策划完成后，可逐条调整生成提示词和发布文案。</p>');
  grid.append(form,preview);
  el('kind').onchange=()=>{el('units').textContent=val('kind')==='视频'?'视频条数':'图集张数';el('amount').value=val('kind')==='视频'?1:4;};
  el('plan').onclick=async()=>{
   if(!val('topic').trim()||!el('amount').checkValidity()||!val('amount')){el('error').textContent='请填写选题和 1–10 的数量';return;}
   const kind=val('kind');
   el('plan').disabled=true;el('plan').textContent='策划中…';el('error').textContent='';
   try{
    const v=await studio({action:'plan',kind,topic:val('topic'),count:+val('amount'),template:val('template'),language:val('language')});
    preview.innerHTML='<h2>分镜预览</h2><label>标题<input maxlength="120" id="plannedTitle"></label><label>发布文案<textarea rows="3" maxlength="2200" id="plannedCaption"></textarea></label>';
    el('plannedTitle').value=v.title;el('plannedCaption').value=v.caption;
    const fields=promptFields(preview,v.prompts);
    preview.append(button('进入'+(kind==='视频'?'视频':'图片')+'生成',()=>{
     sessionStorage.setItem('ai-plan',JSON.stringify({title:val('plannedTitle'),caption:val('plannedCaption'),prompts:fields.map(t=>t.value)}));
     location.assign((kind==='视频'?'/ai-video':'/ai-image')+'?plan=1');
    }));
   }catch(e){el('error').textContent=e.message;}finally{el('plan').disabled=false;el('plan').textContent='AI 策划分镜';}
  };
  return;
 }
 function promptFields(box,prompts){
  return prompts.map((text,i)=>{const label=node('label','提示词 '+(i+1)),t=node('textarea','');t.rows=5;t.value=text;t.required=true;t.maxLength=3000;label.append(t);box.append(label);return t;});
 }
 if(route==='video'||route==='image'){
  const form=el('create'),image=route==='image';
  grid.querySelector('section').hidden=true;
  grid.classList.add('solo');
  let draft=null;
  if(new URLSearchParams(location.search).has('plan')){
   draft=JSON.parse(sessionStorage.getItem('ai-plan')||'null');
   sessionStorage.removeItem('ai-plan');
  }
  form.querySelector('h2').textContent=image?'新建图片':'新建视频';
  if(draft){
   el('title').value=draft.title;el('caption').value=draft.caption;
   el('count').value=draft.prompts.length;el('count').readOnly=true;
   el('prompt').value=draft.prompts[0];
   el('prompt').closest('label').firstChild.nodeValue='提示词 1';
   const more=node('div','');el('prompt').parentElement.after(more);
   const fields=[el('prompt'),...promptFields(more,draft.prompts.slice(1))];
   fields.slice(1).forEach((t,i)=>t.parentElement.firstChild.nodeValue='提示词 '+(i+2));
   window.aiPrompts=()=>fields.map(t=>t.value);
  }
  if(!image){
   if(draft?.imageId){
    window.referenceLoading=true;
    window.useVideoImage(draft.imageId).catch(e=>el('feedback').textContent=e.message).finally(()=>{window.referenceLoading=false;update();});
   }
   return;
  }
  el('model').parentElement.hidden=true;el('duration').parentElement.hidden=true;
  el('prompt').parentElement.firstChild.nodeValue=draft?'提示词 1':'图片提示词';
  el('prompt').placeholder='描述场景、人物、商品、用光、镜头与画面短句';
  el('images').multiple=false;el('images').accept='image/png';
  form.querySelector('.av-files small').textContent='1 张 PNG，最大 3 MB · 使用支持参考图的生图密钥';
  el('info').textContent='使用图片账号设置中的生成服务和每日限额。';
  let ref='',batch=crypto.randomUUID();
  el('images').onchange=async e=>{
   ref='';el('thumbs').replaceChildren();const f=e.target.files[0];if(!f)return;
   if(f.type!=='image/png'||f.size>3075000){e.target.value='';el('feedback').textContent='请选择 3 MB 以内 PNG';return;}
   el('submit').disabled=true;const reader=new FileReader();
   reader.onload=()=>{ref=reader.result.split(',')[1];const img=node('img','');img.src=reader.result;el('thumbs').append(img);};
   reader.onloadend=()=>el('submit').disabled=false;reader.readAsDataURL(f);
  };
  form.oninput=()=>{batch=crypto.randomUUID();el('feedback').textContent='';};
  form.onsubmit=async e=>{
   e.preventDefault();
   if(!confirm('确认生成 '+val('count')+' 张图片并消耗对应额度？'))return;
   el('submit').disabled=true;
   try{
    await studio({action:'create',title:val('title'),caption:val('caption'),prompts:window.aiPrompts?.()||Array(+val('count')).fill(val('prompt')),batch,reference:ref,ratio:val('ratio')});
    location.assign('/ai-queue');
   }catch(e){el('feedback').textContent=e.message;el('submit').disabled=false;}
  };
  return;
 }
 labels.image='图片';
 const results=route==='results',selected=new Set();
 grid.classList.add('full');grid.innerHTML='';
 const panel=block(`<header><select id="filter"><option value="">全部类型</option><option value="image">图片</option><option value="muse">Muse</option><option value="seedance">Seedance</option></select><span id="summary"></span><button id="reload">刷新</button></header><div id="items"></div>`);
 grid.append(panel);
 const list=el('items');
 function publish(source,revision,one=false,type='video'){
  return (one?'/tiktok-one?':'/psychology-publish?create=normal&')+new URLSearchParams({readySource:source,readyVersion:1,readyRevision:revision,readyType:type});
 }
 if(results){
  list.className='av-cards';
  const album=button('官方 API 发布图文',async()=>{
   const r=await studio({action:'album',ids:[...selected]});
   location.assign(publish(r.source,r.revision,false,'photo'));
  });
  album.id='album';album.disabled=true;el('reload').before(album);
 }
 let jobs=[];
 function card(j){
  const wrap=node('article','','av-card'),image=j.model==='image';
  const path='/api/psychology-video-hits/'+(image?'assets':'videos')+'/'+j.id+'/file';
  const media=node(image?'img':'video','');media.src=path;
  if(image){media.loading='lazy';media.onclick=()=>window.open(path,'_blank','noopener');}
  else{media.controls=true;media.preload='none';}
  wrap.append(media,node('small',labels[j.model]+' · '+new Date(j.created).toLocaleString()),node('b',j.title));
  if(image){
   const cb=node('input','');cb.type='checkbox';cb.checked=selected.has(j.id);
   const label=node('label','选择图片');label.prepend(cb);
   cb.onchange=()=>{
    if(cb.checked&&selected.size>=15){cb.checked=false;return;}
    if(cb.checked)selected.add(j.id);else selected.delete(j.id);
    el('album').disabled=!selected.size;el('album').textContent='官方 API 发布图文（'+selected.size+'）';
   };
   wrap.append(label);
  }else if(j.revision){
   const id='vh-'+j.id.replaceAll('-','');
   wrap.append(link('官方 API 发布',publish(id,j.revision)),link('TikTok One 发布',publish(id,j.revision,true)),link('YouTube 发布','/youtube?asset='+encodeURIComponent(j.id)));
  }
  const reuse=(video,ref=false)=>{
   sessionStorage.setItem('ai-plan',JSON.stringify({title:j.title,caption:j.caption,prompts:[j.prompt],imageId:ref?j.id:null}));
   location.assign((video?'/ai-video':'/ai-image')+'?plan=1');
  };
  const actions=node('div','','result-actions');
  if(image)actions.append(button('转为视频',()=>reuse(true,true)));
  actions.append(button('复用提示词',()=>reuse(!image)));
  if(image)actions.append(button('移除',async()=>{
   if(!confirm('从 AI 结果移除这张图片？已创建的发布素材保留。'))return;
   await studio({action:'remove',id:j.id});selected.delete(j.id);
   el('album').disabled=!selected.size;el('album').textContent='官方 API 发布图文（'+selected.size+'）';
  }));
  wrap.append(actions);
  const details=node('details','');details.append(node('summary','提示词与文案'),node('p',j.prompt),node('p',j.caption));wrap.append(details);
  return wrap;
 }
 function render(){
  const visible=jobs.filter(j=>!val('filter')||j.model===val('filter')).filter(j=>!results||j.state==='completed'&&(j.model==='image'?j.cleanup_state==='active':j.revision));
  el('summary').textContent=visible.length+' 条';
  list.replaceChildren(...visible.map(j=>{
   if(results)return card(j);
   const row=jobRow(j);
   if(j.state==='queued'&&j.model==='image')row.append(button('取消',async()=>{await studio({action:'cancel',id:j.id});await load();}));
   return row;
  }));
  if(!visible.length)list.append(node('p',results?'暂无已完成的生成结果':'暂无任务'));
 }
 async function load(){
  try{
   const [video,images]=await Promise.all([api(),studio()]);
   jobs=[...video.jobs,...images.jobs].sort((a,b)=>b.created-a.created||a.pos-b.pos);render();
  }catch(e){el('summary').textContent=e.message;}
 }
 window.aiReload=load;el('filter').onchange=()=>{selected.clear();if(results){el('album').disabled=true;el('album').textContent='官方 API 发布图文';}render();};el('reload').onclick=load;load();
 if(!results){setInterval(load,15000);list.addEventListener('click',e=>{if(e.target.closest('button'))setTimeout(load,1000);});}
}
