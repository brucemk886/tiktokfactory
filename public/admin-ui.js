/* Shared shell enhancement: no business requests or permission changes. */
(() => {
  const icon=name=>Object.assign(document.createElement('img'),{src:'/vendor/bootstrap-icons/'+name+'.svg',alt:'',className:'lf-icon'});
  function decorateIcons(){
    const groups={psychology:'collection-play',novel:'book','mid-video':'collection-play',official:'shield-check','tiktok-one':'journal-text'};
    document.querySelectorAll('.sidebar-group-toggle').forEach(button=>{if(button.querySelector('.lf-icon'))return;const id=button.parentElement.dataset.sidebarGroup||'';const name=Object.entries(groups).find(([key])=>id.includes(key))?.[1]||'collection-play';button.prepend(icon(name));});
    document.querySelectorAll('.side-tabs>a:not(.app-brand),.tasks-nav>a').forEach(link=>{if(link.querySelector('.lf-icon'))return;const href=link.getAttribute('href');link.prepend(icon(href==='/'||href==='/hub'?'house-door':href==='/accounts'?'people':href==='/tiktok-connections'?'shield-check':'journal-text'));});
  }
  // Use the rendered navigation so search follows the current account's permissions.
  function moduleSearch(nav) {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'lf-search';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>查找页面 <kbd>Ctrl K</kbd>';
    const dialog = document.createElement('dialog');
    dialog.className = 'lf-switcher';
    dialog.setAttribute('aria-label', '查找页面');
    dialog.innerHTML = '<div><input type="search" placeholder="输入页面或分组名称" aria-label="搜索页面" autofocus><button type="button" aria-label="关闭">Esc</button></div><nav aria-label="匹配页面"></nav>';
    document.body.append(dialog);
    const input = dialog.querySelector('input');
    const results = dialog.querySelector('nav');
    function render() {
      results.replaceChildren();
      const query = input.value.trim().toLowerCase();
      for (const link of nav.querySelectorAll('a[data-sidebar-module]')) {
        if (link.closest('[hidden]:not(.sidebar-group-items)')) continue;
        const group = link.closest('.sidebar-group')?.querySelector('.sidebar-group-toggle span')?.textContent || '';
        if (!(group + link.textContent).toLowerCase().includes(query)) continue;
        const row = document.createElement('a');
        row.href = link.href;
        row.textContent = link.textContent;
        const label = document.createElement('small');
        label.textContent = group;
        row.append(label);
        results.append(row);
      }
      if (!results.childElementCount) results.textContent = '没有匹配的页面';
      results.scrollTop = 0;
    }
    trigger.onclick = () => {
      input.value = '';
      render();
      trigger.focus();
      dialog.showModal();
      input.focus();
    };
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
    input.oninput = render;
    dialog.onkeydown = event => {
      if (event.key === 'Enter' && event.target === input && !event.isComposing) results.firstElementChild?.click();
      if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
      if (!['ArrowDown','ArrowUp'].includes(event.key) || event.isComposing) return;
      event.preventDefault();
      const nodes = [input, ...results.children];
      nodes[(nodes.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length].focus();
    };
    window.addEventListener('lf:sidebar-ready', () => { if (dialog.open) render(); });
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      trigger.click();
    });
    return trigger;
  }
  function init(){
    const nav=document.querySelector('.side-tabs,.tasks-sidebar');
    if(!nav)return;
    if(document.querySelector('.lf-console-bar')){decorateIcons();return;}
    document.body.classList.add('lf-console');
    const title=nav.querySelector('a[aria-current=page]')?.textContent?.trim()||document.querySelector('main h1')?.textContent?.trim()||document.title.split('·')[0].trim();
    const group=document.querySelector('.sidebar-group.is-open .sidebar-group-toggle span')?.textContent||'工作台';
    const bar=document.createElement('header');bar.className='lf-console-bar';
    const toggle=document.createElement('button');toggle.type='button';toggle.className='lf-nav-toggle';toggle.append(icon('list'));toggle.setAttribute('aria-label','展开或收起导航');nav.id=nav.id||'lf-sidebar';toggle.setAttribute('aria-controls',nav.id);
    const crumb=document.createElement('nav');crumb.className='lf-breadcrumb';crumb.setAttribute('aria-label','当前位置');const parent=document.createElement('span');parent.textContent=group;const sep=document.createElement('span');sep.textContent='/';sep.setAttribute('aria-hidden','true');const current=document.createElement('strong');current.textContent=title;crumb.append(parent,sep,current);
    const date=document.createElement('time');date.className='lf-console-date';date.textContent=new Date().toLocaleDateString('zh-CN',{...(globalThis.location?.pathname?.startsWith('/psychology')?{timeZone:'Asia/Shanghai'}:{}),year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'});
    const avatar=document.createElement('span');avatar.className='lf-top-user';const username=document.querySelector('.sidebar-user b')?.textContent||'';avatar.textContent=username.slice(0,1).toUpperCase();avatar.title=username;
    bar.append(toggle,crumb,moduleSearch(nav),date,avatar);document.body.prepend(bar);
    const backdrop=document.createElement('button');backdrop.type='button';backdrop.className='lf-mobile-backdrop';backdrop.setAttribute('aria-label','关闭导航');document.body.append(backdrop);
    const mobile=matchMedia('(max-width:760px)');
    function sync(){const shown=mobile.matches?document.body.classList.contains('lf-nav-open'):!document.body.classList.contains('lf-nav-hidden');toggle.setAttribute('aria-expanded',String(shown));nav.inert=!shown;document.querySelector('main')?.toggleAttribute('inert',mobile.matches&&shown);}
    toggle.addEventListener('click',()=>{document.body.classList.toggle(mobile.matches?'lf-nav-open':'lf-nav-hidden');sync();if(mobile.matches&&document.body.classList.contains('lf-nav-open'))nav.querySelector('a,button')?.focus();});
    function closeNav(){document.body.classList.remove('lf-nav-open');sync();toggle.focus();}
    backdrop.addEventListener('click',closeNav);document.addEventListener('keydown',event=>{if(!mobile.matches||!document.body.classList.contains('lf-nav-open'))return;if(event.key==='Escape')closeNav();if(event.key==='Tab'){const nodes=[...Array.from(nav.querySelectorAll('a,button')).filter(n=>n.getClientRects().length),backdrop];const first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}};});mobile.addEventListener('change',()=>{document.body.classList.remove('lf-nav-open');sync();});sync();
    decorateIcons();
  }
  const host=document.createElement('div');host.className='lf-toasts';host.setAttribute('aria-live','polite');host.setAttribute('aria-atomic','false');document.body.append(host);
  function toast(text,error=false){if(Array.from(host.children).some(n=>n.firstChild?.textContent===text))return;const box=document.createElement('div');box.className='lf-toast'+(error?' is-error':'');box.setAttribute('role',error?'alert':'status');const content=document.createElement('span');content.textContent=text;const close=document.createElement('button');close.type='button';close.setAttribute('aria-label','关闭通知');close.append(icon('x-lg'));close.onclick=()=>box.remove();box.append(content,close);host.append(box);while(host.children.length>3)host.firstChild.remove();if(!error)setTimeout(()=>box.remove(),6500);}
  globalThis.LFUI={...(globalThis.LFUI||{}),toast};
  if(document.documentElement.dataset.sidebarReady)init();
  window.addEventListener('lf:sidebar-ready',init);
})();
