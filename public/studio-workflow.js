window.studioWorkflow = function({state,esc,apiFetch,showGlobalStatus,renderTopicsList,openQueueDialog,openAiDialog,preview}) {
  const $=(q,el=document)=>el.querySelector(q);
  const all=(q,el=document)=>[...el.querySelectorAll(q)];
  const post=(path,body)=>apiFetch(path,{method:'POST',body});
  const channels={tiktok:'TikTok',youtube_shorts:'YouTube Shorts',youtube_long:'YouTube 横版'};
  const goals={growth:'评论互动',site_traffic:'网站引流',ad_revenue:'观看时长'};
  const styles={realistic:'生活实拍',cinematic:'电影感',editorial:'杂志摄影',illustration:'手绘插画'};
  const names={relationship:'亲密关系与依恋',self:'性格与社交镜像',life:'人生与事业发展'};
  const lines=Object.entries(names).map(([id,label])=>({id,label}));
  const planLines={mix:'综合轮选 · 60 / 25 / 15',...names};
  const platforms=Object.keys(channels);
  const base='/psychology-studio';
  const versions=base+'-versions';
  const plans=base+'-plans';
  const panel=$('#wfPanel'), tools=$('#wfActions');
  const selected=new Set();
  let data,offset=0,sequence=0;
  const line=t=>data.groups[t.category];
  const opts=(obj,current)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${k===String(current)?'selected':''}>${esc(v)}</option>`).join('');
  const shortTime=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai',hourCycle:'h23'});
  const link=(url,label)=>`<a href="${esc(url)}">${esc(label)}</a>`;
  function syncCategory(){
    const list=state.categories.filter(c=>state.filterCat==='all'||line({category:c.id})===state.filterCat);
    $('#wfCategory').innerHTML=opts({'':'全部主题',...Object.fromEntries(list.map(c=>[c.id,c.label]))});
  }
  function syncMulti(){
    for(const id of selected) if(!state.topics.some(t=>t.id===id&&t.status==='ready')) selected.delete(id);
    $('#wfMulti').disabled=!selected.size;
    $('#wfMulti').textContent='批量创作'+(selected.size?' · '+selected.size:'');
    $('#wfReset').hidden=!selected.size;
  }
  $('#wfMulti').insertAdjacentHTML('beforebegin','<button id="wfReset" hidden>清空</button>');
  $('#wfReset').onclick=()=>{selected.clear();syncMulti();renderTopicsList()};
  $('#wfMulti').onclick=()=>create([...selected]);
  $('#psTopicsList').addEventListener('change',e=>{
    const id=e.target.dataset.choose;
    if(!id)return;
    if(e.target.checked)selected.add(id);else selected.delete(id);
    syncMulti();
  });
  $('#wfCategory').onchange=renderTopicsList;
  $('#psBench').onclick=()=>window.openStudioBenchmarks(ref=>openAiDialog(ref));
  const checkbox=t=>`<input type="checkbox" data-choose="${esc(t.id)}" aria-label="选择 ${esc(t.title)}" ${t.status!=='ready'?'disabled':''} ${selected.has(t.id)?'checked':''}>`;
  function identity(t){
    const stat=data.stats.find(s=>s.topic_id===t.id);
    const url=versions+'?topic='+encodeURIComponent(t.id);
    return `<div class="wf-meta">${esc(names[line(t)])} · 已提交出片 ${t.usedCount||0} 次
    ${stat?link(url,stat.n+' 个版本 · '+stat.drafts+' 待审 →'):' · 尚未创建版本'}
    ${t.referenceUrl?`<a href="${esc(t.referenceUrl)}" target="_blank" rel="noopener noreferrer">查看对标 ↗</a>`:''}</div>`;
  }
  const stats=()=>data.stats.reduce((a,t)=>({total:a.total+t.n,drafts:a.drafts+t.drafts}),{total:0,drafts:0});
  async function load(){
    data=await apiFetch('/workflow');
    syncCategory();
    syncMulti();
  }
  function dialog(title,body,actions) {
    const dlg=document.createElement('dialog');
    dlg.className='wf-dialog';
    dlg.setAttribute('aria-label',title);
    dlg.innerHTML=`<header><h2>${esc(title)}</h2><button data-close>关闭</button></header>
      <div class="wf-body">${body}</div>
      <footer><span class="wf-note" role="status"></span>${actions}</footer>`;
    document.body.append(dlg);
    $('[data-close]',dlg).onclick=()=>dlg.close();
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
    return dlg;
  }
  function bind(el,fn) {
    el.onclick=async()=>{
      const dlg=el.closest('dialog'),cancel=dlg?.oncancel,note=dlg&&$('.wf-note',dlg);
      if(dlg?.dataset.busy)return;
      if(dlg){
        dlg.dataset.busy='1';
        note.textContent='请稍候…';
        dlg.oncancel=e=>e.preventDefault();
        $('button[data-close]',dlg).disabled=true;
      }
      el.disabled=true;
      try{await fn();if(note?.textContent==='请稍候…')note.textContent=''}
      catch(e){if(dlg?.open)note.textContent=e.message;else showGlobalStatus(e.message,true)}
      finally{
        el.disabled=false;
        if(dlg){delete dlg.dataset.busy;dlg.oncancel=cancel;$('button[data-close]',dlg).disabled=false}
      }
    };
  }
  function channelRow(platform,existing,topics) {
    const ratio=platform==='youtube_long'?'16:9':'9:16';
    const c=existing?.channels.find(x=>x.platform===platform);
    const enabled=existing?!!c:platform!=='youtube_long';
    const templates=state.templates.filter(t=>t.enabled!==false&&t.ratio===ratio&&
      topics.every(s=>s.options.length>=(state.layouts.find(l=>l.id===t.layout)?.minOptions||2)));
    const goal=platform==='youtube_shorts'?'growth':'site_traffic';
    const hint={tiktok:'直觉选择，带动评论',youtube_shorts:'快速对决或看图选一',youtube_long:'完整玩法与深入解读'}[platform];
    return `<div class="wf-channel" data-platform="${platform}">
      <label class="wf-check"><input type="checkbox" ${enabled?'checked':''}><span>${channels[platform]} <small>${ratio}</small><br><small>${hint}</small></span></label>
      <label>运营目标<select name="goal">${opts(goals,c?.goal||goal)}</select></label>
      <label>视频模板<select name="templateId">${opts({'':'按玩法自动匹配',...Object.fromEntries(templates.map(t=>[t.id,t.name]))},c?.templateId)}</select></label>
      <label>配图提示词风格<select name="style">${opts(styles,c?.style||stylesDefault[platform])}</select></label>
      </div>`;
  }
  const stylesDefault={tiktok:'realistic',youtube_shorts:'cinematic',youtube_long:'editorial'};
  function create(ids=[],plan=null){
    const daily=!!plan;
    const topics=ids.map(id=>state.topics.find(t=>t.id===id)).filter(Boolean);
    if(!daily&&!topics.length)return;
    const siteMap={auto:data.siteUnavailable?'独立站暂时不可用':'按选题自动匹配测试',...Object.fromEntries(data.sites.map(s=>[s.id,s.title]))};
    const config=daily?`<div class="wf-grid">
      <label>计划名称<input name="name" value="${esc(plan.name||'每日选题')}" maxlength="60"></label>
      <label>主线<select name="line">${opts(planLines,plan.line)}</select></label>
      <label>每天选题数<select name="count">${opts({1:1,2:2,3:3},plan.count)}</select></label>
      <label>执行时间（北京）<input name="time" type="time" value="${esc(plan.time||'09:00')}"></label>
      </div><small>综合轮选按三条主线的历史版本占比补足差额，主线内优先选择最近较少使用的题。</small>`:
      `<strong>${esc(topics.map(t=>t.title).join(' / '))}</strong>`;
    const controls=daily?`<label class="wf-check"><input name="enabled" type="checkbox" ${plan.enabled?'checked':''}>保存后启用</label>
      <button id="wfTry">预览选题</button><button id="wfSave" class="primary-action">保存计划</button>`:
      `<button id="wfSave" class="primary-action">创建待审版本</button>`;
    const dlg=dialog(daily?(plan.id?'编辑计划':'新建运营计划'):'生成创作版本',`${config}
      <div>${platforms.map(p=>channelRow(p,plan?.id?plan:null,topics)).join('')}</div>
      <div class="wf-tools">
      <label id="wfSite">引流落地页<select name="target">${opts(siteMap,plan?.target)}</select></label>
      ${daily?'':`<label>每题每渠道<select name="repeat">${opts({1:'1 个版本',2:'2 个版本',3:'3 个版本'})}</select></label>
      <label class="wf-check"><input name="ai" type="checkbox" ${state.aiConfigured?'':'disabled'}>AI 改写文案与提示词（1 次付费调用）</label>`}
      </div>
      <div class="wf-summary"><b id="wfEstimate"></b><br><span>先复用原题图片，生成每张图的新提示词。审核时可换图，再决定是否出片。${daily?'计划仅创建免费草稿。':''}</span></div>
      <div id="wfTrial"></div>`,controls);
    const field=name=>$('[name="'+name+'"]',dlg);
    function read() {
      const channels=all('.wf-channel',dlg).filter(row=>$('input',row).checked).map(row=>({
        platform:row.dataset.platform,...Object.fromEntries(all('select',row).map(s=>[s.name,s.value]))
      }));
      const common={channels,target:field('target').value};
      return daily?{...common,id:plan.id,name:field('name').value,line:field('line').value,count:+field('count').value,time:field('time').value,enabled:field('enabled').checked}:
        {...common,topicIds:ids,repeat:+field('repeat').value,ai:field('ai').checked};
    }
    function estimate(){
      const b=read(),n=b.channels.length*(daily?b.count:ids.length*b.repeat);
      $('#wfSite',dlg).hidden=!b.channels.some(c=>c.goal==='site_traffic');
      $('#wfEstimate',dlg).textContent=(daily?'每天最多 ':'预计 ')+n+' 个版本'+(n>9?'，请减至 9 个以内':b.ai?' · 确认后调用 AI':' · 无需 AI 费用');
      $('#wfSave',dlg).disabled=!n||n>9;
      $('#wfTrial',dlg).replaceChildren();
      for(const row of all('.wf-channel',dlg))for(const s of all('select',row))s.disabled=!$('input',row).checked;
    }
    dlg.oninput=estimate;estimate();
    if(daily)bind($('#wfTry',dlg),async()=>{
      const {drafts}=await post('/plans',{...read(),action:'preview'});
      $('#wfTrial',dlg).innerHTML=drafts.map(d=>`<p><b>${esc(channels[d.platform])} · ${esc(d.template)}</b>　${esc(d.title)}<br>${esc(d.hook)}</p>`).join('');
    });
    bind($('#wfSave',dlg),async()=>{
      const b=read();
      if(daily){
        await post('/plans',{...b,action:'save'});
        dlg.close();await load();showPlans();showGlobalStatus('计划已保存');
      }else{
        if(b.ai&&!confirm('即将付费调用一次 AI 改写本批草稿，不会自动生图或发布。继续吗？'))return;
        const {created}=await post('/versions',b);
        dlg.close();
        location.assign(versions+'?created='+created+(topics.length===1?'&topic='+encodeURIComponent(ids[0]):''));
      }
    });
  }

  const task=(v,action,draft)=>post('/versions/'+v.id+'/'+action,{revision:v.revision,draft});
  function editVersion(source) {
    const v=structuredClone(source), locked=!!v.render;
    const card=(o,i)=>`<article class="wf-card"><div><img src="${esc(o.imageUrl)}" alt="${esc(o.label)}">
      ${locked?'':`<button data-image="${i}">换图 · ${i+1}</button>`}</div>
      <div><label>卡片标题<input data-key="label" maxlength="48" value="${esc(o.label)}"></label>
      <label>副标题<input data-key="sub" maxlength="64" value="${esc(o.sub)}"></label>
      <label>揭晓<textarea data-key="reveal" maxlength="260" rows="2">${esc(o.reveal)}</textarea></label>
      <details><summary>反转与画面提示词</summary>
      <textarea aria-label="情境反转" rows="2" data-key="twist" maxlength="220">${esc(o.twist)}</textarea>
      <textarea aria-label="画面提示词" rows="5" data-key="imagePrompt" maxlength="3000">${esc(o.imagePrompt)}</textarea></details></div></article>`;
    const dlg=dialog(channels[v.platform]+' · V'+v.version+'  '+v.title,`
      <div class="wf-line"><b>${esc(v.template.name)} · ${esc(goals[v.goal])} · ${esc(v.angle)}</b>
      ${locked?'已提交，复制后可修改':'<button id="wfImages">整组换图</button>'}</div>
      <fieldset ${locked?'disabled':''}>
      <label>开场 / 视频标题<input name="hookEn" maxlength="100" value="${esc(v.hookEn)}"></label>
      <label>结尾引导语<input name="ctaEn" maxlength="120" value="${esc(v.ctaEn)}"></label>
      <label class="wf-wide">发布文案<textarea name="caption" maxlength="1600" rows="3">${esc(v.caption)}</textarea></label>
      ${v.tracking?`<div class="wf-meta wf-wide">${v.platform==='youtube_long'?'发布时插入描述首行':'可复制到账号主页'} · <a target="_blank" rel="noopener" href="${esc(v.tracking)}">${esc(v.site)} ↗</a></div>`:''}
      ${v.options.map(card).join('')}</fieldset>`,
      `${v.tracking?'<button id="wfCopy">复制追踪链接</button>':''}<button id="wfPlay">试播</button>
      ${locked?'':'<button id="wfKeep">保存草稿</button><button class="primary-action" id="wfSubmit">保存并提交出片</button>'}`);
    const cards=all('.wf-card',dlg);
    const read=()=>{
      for(const f of all('[name]',dlg))v[f.name]=f.value;
      cards.forEach((c,i)=>all('[data-key]',c).forEach(f=>v.options[i][f.dataset.key]=f.value));
      return v;
    };
    if(v.tracking)bind($('#wfCopy',dlg),async()=>{
      await navigator.clipboard.writeText(v.tracking);
      $('.wf-note',dlg).textContent='链接已复制';
    });
    bind($('#wfPlay',dlg),async()=>preview(await task(v,'preview',locked?undefined:read())));
    if(locked)return;
    let dirty=false;
    const mark=()=>{dirty=true;$('.wf-note',dlg).textContent='修改仅对当前版本生效，请保存'};
    dlg.oninput=mark;
    const leave=()=>!dirty||confirm('有未保存的更改，确定放弃吗？');
    dlg.oncancel=e=>{if(!leave())e.preventDefault()};
    $('[data-close]',dlg).onclick=()=>{if(leave())dlg.close()};
    function replace(i,o) {
      Object.assign(v.options[i],o);
      $('img',cards[i]).src=o.imageUrl;
      $('[data-key=imagePrompt]',cards[i]).value=o.imagePrompt;
      mark();
    }
    function images(index){
      read();
      const input={topicId:v.topicId,title:v.title,hookEn:v.hookEn,platform:v.platform,variantId:v.id};
      if(index===undefined)window.openStudioCardImage({...input,options:v.options,onBatchSelect:list=>list.forEach((o,i)=>replace(i,o))});
      else window.openStudioCardImage({...input,option:v.options[index],index,onSelect:(imageUrl,imagePrompt)=>replace(index,{imageUrl,imagePrompt})});
    }
    $('#wfImages',dlg).onclick=()=>images();
    all('[data-image]',dlg).forEach(el=>el.onclick=()=>images(+el.dataset.image));
    async function save(render) {
      if(render&&!confirm('确认此版本并提交 MP4 合成？提交后如需修改，可复制为新版本。合成后仍需手动确认发布。'))return;
      const saved=await task(v,'save',read());
      v.revision=saved.revision;
      Object.assign(source,structuredClone(v));
      dirty=false;
      if(render)await task(v,'render');
      dlg.close();
      await list();
      showGlobalStatus(render?'已提交出片，完成后可前往对应发布页。':'已保存当前版本。');
    }
    bind($('#wfKeep',dlg),()=>save(false));bind($('#wfSubmit',dlg),()=>save(true));
  }
  const stages={queued:'排队中',running:'合成中',done:'已出片',failed:'出片失败',cancelled:'已取消'};
  function item(v){
    const r=v.render,p=r?.publishLinks;
    const publish=!p?'':v.platform==='tiktok'?link(p.tiktokNormal,'TikTok 发布 →')+link(p.tiktokOne,'TikTok One →'):link(p.youtube,'YouTube 发布 →');
    return `<article class="wf-item">
      <div class="wf-line"><b>${channels[v.platform]} · V${v.version}</b>
        <span class="wf-stage" data-status="${esc(r?.status)}">${r?esc(stages[r.status]||r.status):'待审核'} ${r&&['running','queued'].includes(r.status)?r.percent+'%':''}</span></div>
      <div class="wf-strip">${v.options.slice(0,5).map(o=>`<img loading="lazy" src="${esc(o.imageUrl)}" title="${esc(o.label)}" alt="${esc(o.label)}">`).join('')}</div>
      <strong>${esc(v.title)}</strong>
      <div class="wf-meta">${esc(goals[v.goal])} · ${esc(v.template.name)} · ${esc(styles[v.style])}</div>
      <div class="wf-hook">${esc(v.hookEn)}</div>
      <small>${esc(v.planId?(data.plans.find(p=>p.id===v.planId)?.name||'运营计划'):'手动创作')} · ${shortTime(v.createdAt)} 北京时间</small>
      ${r?.error?`<div class="wf-note">${esc(r.error)}</div>`:''}
      <div class="wf-tools"><button data-edit class="primary-action">${r?'查看脚本':'审核与换图'}</button>
      ${r?.previewUrl?`<a target="_blank" rel="noopener" href="${esc(r.previewUrl)}">看成片</a>`:'<button data-play>试播</button>'}
      <button data-clone>复制二创</button>${r?'':'<button data-remove>删除</button>'}${publish}</div></article>`;
  }
  async function list(){
    const seq=++sequence;
    const filters=Object.fromEntries(all('select',tools).map(s=>[s.name,s.value]));
    const {items,more}=await apiFetch('/versions?'+new URLSearchParams({...filters,offset}));
    if(sequence!==seq)return;
    if(!items.length&&offset){offset=Math.max(0,offset-24);return list()}
    panel.innerHTML=items.length?`<div class="wf-list">${items.map(item).join('')}</div>
      <div class="wf-tools wf-pager"><button id="wfPrev" ${offset?'':'disabled'}>上一页</button>第 ${offset/24+1} 页<button id="wfNext" ${more?'':'disabled'}>下一页</button></div>`:
      `<div class="wf-empty">暂无符合条件的版本。${link(base,'从选题库开始创作 →')}</div>`;
    all('.wf-item',panel).forEach((row,i)=>{
      const v=items[i];
      $('[data-edit]',row).onclick=()=>editVersion(v);
      if($('[data-play]',row))bind($('[data-play]',row),async()=>preview(await task(v,'preview')));
      bind($('[data-clone]',row),async()=>{
        await task(v,'clone');
        $('[name=stage]',tools).value='draft';offset=0;await list();showGlobalStatus('已复制为独立草稿，点击审核与换图继续创作。');
      });
      if(!v.render)bind($('[data-remove]',row),async()=>{
        if(confirm('删除此草稿？选题与其他版本会保留。')){await task(v,'remove');await list()}
      });
    });
    const tracked=items.filter(v=>v.tracking);
    if(tracked.length){
      panel.insertAdjacentHTML('afterbegin','<div class="wf-tools"><button id="wfReport">查看本页引流转化</button><small>近 30 天 · 仅统计通过专属链接开始的测试，按会话计数。付费含后续退款。</small></div>');
      bind($('#wfReport'),async()=>{
        const res=await fetch('/api/psychology-website?studioVersions='+tracked.map(v=>v.id).join(','));
        const result=await res.json();
        if(!res.ok)throw Error(result.error||'需要网站报表和项目负责人权限');
        if(sequence!==seq)return;
        all('.wf-item',panel).forEach((el,i)=>{
          const v=items[i];
          if(!v.tracking)return;
          const count=result.counts.find(n=>n.id===v.id);
          $('.wf-feedback',el)?.remove();
          $('.wf-hook',el).insertAdjacentHTML('afterend',`<div class="wf-feedback wf-summary">开始 ${count?.started||0}　完成 ${count?.finished||0}　付费 ${count?.paid||0}</div>`);
        });
      });
    }
    if(items.length){
      $('#wfPrev').onclick=()=>{offset-=24;refresh()};
      $('#wfNext').onclick=()=>{offset+=24;refresh()};
    }
  }
  function refresh(){list().catch(e=>showGlobalStatus(e.message,true))}
  function showPlans(){
    panel.innerHTML=`<div class="wf-summary"><b>每天定时选题 → 分渠道生成草稿 → 审核换图 → 合成 → 确认发布</b><br>
      北京时间执行，通常在设定时间后 5 分钟内运行。每条计划每天最多选 3 题，可分别配置模板和目标。不会自动调用付费服务或发布。</div>
      <div class="wf-list">${data.plans.map(p=>`<article class="wf-item">
      <div class="wf-line"><strong>${esc(p.name)}</strong><span class="wf-stage" data-status="${p.enabled?'done':''}">${p.enabled?'运行中':'已暂停'}</span></div>
      <div>${esc(planLines[p.line])} · 每天 ${esc(p.time)} · ${p.count} 题</div>
      ${p.channels.map(c=>`<div class="wf-meta">${channels[c.platform]} · ${esc(goals[c.goal])} · ${esc(state.templates.find(t=>t.id===c.templateId)?.name||(c.templateId?'模板已停用':'自动匹配'))}</div>`).join('')}
      <small>${p.enabled?'下次 '+shortTime(p.nextAt):'暂停期间不会定时执行'} ${p.lastAt?' · 上次 '+shortTime(p.lastAt)+' '+esc(p.lastNote):''}</small>
      <div class="wf-tools"><button data-run>立即生成一批</button><button data-edit>编辑</button><button data-toggle>${p.enabled?'暂停':'启用'}</button></div></article>`).join('')}</div>
      ${data.plans.length?'':'<div class="wf-empty">尚无计划，点击「新建计划」可先预览选题和开场。</div>'}`;
    all('.wf-item',panel).forEach((row,i)=>{
      const p=data.plans[i];
      $('[data-edit]',row).onclick=()=>create([],p);
      bind($('[data-toggle]',row),async()=>{await post('/plans/toggle',{id:p.id,enabled:!p.enabled});await load();showPlans()});
      bind($('[data-run]',row),async()=>{
        const {created}=await post('/plans',{...p,action:'run'});
        location.assign(versions+'?created='+created);
      });
    });
  }
  async function show(){
    const path=location.pathname.replace(/\/$/,'');
    if(![versions,plans].includes(path))return;
    const scheduling=path===plans;
    for(const id of ['psTopicsKpis','psTopicsActions','psTopicsPanel'])$('#'+id).hidden=true;
    tools.hidden=panel.hidden=false;
    const title=scheduling?'运营计划':'创作版本';
    document.title=title+' · 心理学中心';
    $('#psPageTitle').textContent=title;
    $('#psPageLead').textContent=scheduling?'按主线自动轮选已审核选题，定时生成各渠道的独立草稿。':'每个版本单独保存脚本和配图。出片后，可将成片和文案带到对应渠道。';
    all('.side-tabs a').filter(a=>a.getAttribute('href')?.startsWith(base)).forEach(a=>a.classList.toggle('is-active',a.getAttribute('href')===path));
    if(scheduling){
      tools.innerHTML=`<button class="primary-action" id="wfNew">＋ 新建计划</button>${link(versions,'查看创作版本 →')}`;
      $('#wfNew').onclick=()=>create([],{});showPlans();return;
    }
    const params=new URLSearchParams(location.search);
    tools.innerHTML=`<select aria-label="原题" name="topic">${opts({'':'全部选题',...Object.fromEntries(state.topics.map(t=>[t.id,t.title]))},params.get('topic'))}</select>
      <select name="platform" aria-label="渠道">${opts({'':'全部渠道',...channels})}</select>
      <select name="stage" aria-label="状态">${opts({'':'全部状态',draft:'待审核',render:'已提交合成',done:'已出片',failed:'出片失败'})}</select>
      <button id="wfRefresh">刷新</button><button id="wfQueue">渲染队列</button>${link(base,'去选题库')+link(plans,'运营计划')}`;
    $('#wfQueue').onclick=openQueueDialog;
    $('#wfRefresh').onclick=refresh;
    tools.onchange=()=>{offset=0;refresh()};
    await list();
    if(+params.get('created')>0){
      showGlobalStatus('已生成 '+Number(params.get('created'))+' 个独立版本，等待审核。');
      params.delete('created');history.replaceState(null,'',versions+(params.size?'?'+params:''));
    }
  }
  return {load,show,checkbox,identity,lines,line,stats,syncCategory,create,syncMulti};
};

// The topic theater previews existing cards. Only offer mechanics that make sense
// without rewriting the question. The full template editor stays unrestricted.
window.studioWorkflow.previewTemplates = function(topic, templates, layouts, filterPlatform = 'all') {
  const choices = {
    pick_one: ['pick_card_reveal','yt_linen_quiz','versus_duel'],
    scene_quiz: ['yt_linen_quiz','pick_card_reveal','versus_duel'],
    elimination: ['grid_elimination','yt_card_cut','versus_duel'],
    versus: ['versus_duel','yt_this_or_that'],
    this_or_that: ['yt_this_or_that','versus_duel'],
    score_quiz: ['yt_score_quiz','vertical_midform_quiz','pick_card_reveal'],
    ranked_list: ['yt_ranked_reveal','pick_card_reveal','yt_linen_quiz'],
    budget_auction: ['budget_auction_card']
  };
  if (!topic || !Object.hasOwn(choices,topic.gameplay)) return [];
  const order=choices[topic.gameplay];
  const allowed=new Set((topic.platforms||[]).map(p=>p==='youtube_long'?'16:9':'9:16'));
  const preferred=filterPlatform==='all'?'':filterPlatform==='youtube_long'?'16:9':'9:16';
  // Legacy direct renders fill these layouts with stock images below these counts.
  const required={yt_card_cut:5,yt_score_quiz:4,vertical_midform_quiz:4};
  const rank=t=>order.indexOf(t.layout)+(preferred && t.ratio!==preferred ? order.length : 0);
  return templates.filter(t=>{
    const layout=layouts.find(l=>l.id===t.layout);
    return t.enabled && order.includes(t.layout) && layout && t.ratio===layout.defaultRatio &&
      (!allowed.size || allowed.has(t.ratio)) &&
      (topic.options?.length||0)>=Math.max(layout.minOptions,required[t.layout]||0);
  }).sort((a,b)=>rank(a)-rank(b));
};
