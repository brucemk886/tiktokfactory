// The account matrix: the look of every account, what it shows on which day, and the styles with their characters.
// Everything here is the owner's choice; the page only shows what the factory would refuse and why.
(function () {
  const API = '/api/psychology-studio/library';
  const view = location.pathname.includes('styles') ? 'styles' : 'accounts';
  const $ = (q, el = document) => el.querySelector(q), all = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#lbList'), tools = $('#lbTools'), actions = $('#lbActions'), status = $('#lbStatus');
  const THEMES = ['恋爱', '人际关系', '职场人性', '智商性格', '情绪', '知识原理', '家庭'];
  const SHORT = { planned: '已选好，还没出片', waiting: '排队等画', drawing: '正在画', rendering: '正在出片', done: '已出片，等你看', approved: '审核通过，可以发布', published: '已发布', failed: '没出成', gone: '成片已删除' };
  const WISHES = [['new', '已登记'], ['making', '制作中'], ['sample', '样片待确认'], ['done', '已接入']];
  let data = null, tab = new URLSearchParams(location.search).get('tab') === 'plan' ? 'plan' : 'accounts', timer, shown = '', find = '', only = '';

  const two = (n) => String(n).padStart(2, '0'), dayOf = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  const dayName = (day) => [dayOf(0), dayOf(1), dayOf(2)].indexOf(day) >= 0 ? ['今天', '明天', '后天'][[dayOf(0), dayOf(1), dayOf(2)].indexOf(day)] : '周' + '日一二三四五六'[new Date(`${day}T12:00:00`).getDay()];
  let day = dayOf(0);
  const time = (s) => `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`, number = (n) => (n >= 10000 ? `${+(n / 10000).toFixed(1)} 万` : String(n || 0));
  const options = (rows, current) => rows.map(([id, name]) => `<option value="${esc(id)}" ${String(id) === String(current) ? 'selected' : ''}>${esc(name)}</option>`).join('');

  async function api(path, body) {
    const res = await fetch(path.startsWith('/api/') ? path : API + path, { credentials: 'same-origin', method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(answer.error || `请求失败（HTTP ${res.status}）`);
    return answer;
  }
  function say(message, error = false) { status.hidden = !message; status.textContent = message; status.classList.toggle('is-error', error); }

  /** A dialog with at most one submit action. It stays open, with the reason, when the request fails. */
  function dialog(title, body, submit, action) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog';
    dlg.setAttribute('aria-label', title);
    dlg.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body">${body}</div><footer><span class="wf-note" role="status"></span>${submit ? `<button type="button" class="primary-action" data-submit>${esc(submit)}</button>` : ''}</footer>`;
    document.body.append(dlg);
    let busy = false;
    /** Runs a request once at a time and closes the dialog when it went well. */
    dlg.run = async (work) => {
      if (busy) return;
      busy = true; $('.wf-note', dlg).textContent = '请稍候…';
      try { const done = await work(); dlg.close(); say(done || ''); await load(); } catch (error) { $('.wf-note', dlg).textContent = error.message; }
      busy = false;
    };
    dlg.oncancel = (e) => { if (busy) e.preventDefault(); };
    dlg.onclose = () => dlg.remove();
    $('[data-close]', dlg).onclick = () => { if (!busy) dlg.close(); };
    if (submit) $('[data-submit]', dlg).onclick = () => dlg.run(() => action(dlg));
    dlg.showModal();
    return dlg;
  }
  const ask = (title, text, submit, action) => dialog(title, `<p>${text}</p>`, submit, action);

  const styleOf = (id) => data.styles.find((s) => s.id === id), castOf = (a) => styleOf(a.style)?.casts.find((c) => c.id === a.cast);
  const accountOf = (id) => data.accounts.find((a) => a.id === id);
  /** The picture of a set of characters: its own preview, else the sample of the style. */
  function picture(style, cast) {
    if (cast?.own && !cast.preview) return `<span class="mx-none">${cast.previewState === 'failed' ? '预览没画成' : '等电脑画预览'}</span>`;
    const src = cast?.preview || (style.kind === 'drawn' ? `/studio-styles/${style.id}.webp` : cast?.id ? `/studio-looks/${style.id}-${cast.id}-1.webp` : '');
    return src ? `<img class="mx-pic" src="${esc(src)}" alt="" loading="lazy">` : '<span class="mx-none">暂无图</span>';
  }
  const lookOf = (a) => { const s = styleOf(a.style); return s ? picture(s, castOf(a)) : '<span class="mx-none">选画风</span>'; };

  // ---- Accounts ----
  const chosen = () => data.accounts.filter((a) => (!find || (a.name + a.theme).toLowerCase().includes(find.toLowerCase())) && (!only || (only === 'none' ? a.problem : a.style === only)));
  const empty = () => (data.accounts.length ? '<p class="wf-empty">没有符合的账号。</p>' : '<p class="wf-empty">还没有账号。点右上角“添加账号”，把要跑的号加进来。</p>');

  function showAccounts() {
    return `<div class="mx-accounts">${chosen().map((a) => { const s = styleOf(a.style), c = castOf(a);
      return `<button type="button" class="mx-account" data-account="${esc(a.id)}">${s ? lookOf(a) : '<span class="mx-none">点这里<br>选画风</span>'}<strong>${esc(a.name)}</strong><small>${s ? `${esc(s.name)} · ${esc(c?.name || '角色已删除')}<br>${esc(a.theme || '没填主题')}${a.mid ? ' · 中视频' : ''}` : '还没选，不能出片'}${a.problem && s ? `<br><span class="mx-warn">${esc(a.problem)}</span>` : ''}</small></button>`; }).join('')}</div>${chosen().length ? '' : empty()}`;
  }

  async function addAccounts() {
    const dlg = dialog('添加账号', `<h3>从已接入的 TikTok 账号里选</h3><input type="search" placeholder="搜索账号" aria-label="搜索账号"><div class="mx-check"><small>正在读取…</small></div>
      <h3>或者手动填<small>一行一个名字，以后也能改</small></h3><textarea name="names" rows="3" placeholder="@mindfacts"></textarea>`, '添加', async (d) => {
      const accounts = [...all('[name=tt]:checked', d).map((el) => ({ connectionId: el.value, name: el.dataset.name })), ...$('[name=names]', d).value.split('\n').map((name) => ({ name: name.trim() })).filter((row) => row.name)];
      const { added } = await api('/matrix/accounts', { accounts });
      return `已添加 ${added} 个账号，点账号给它选画风。`;
    });
    const box = $('.mx-check', dlg), have = new Set(data.accounts.map((a) => a.connectionId).filter(Boolean));
    try {
      const { accounts = [] } = await api('/api/official-tiktok/publish-accounts');
      const rows = accounts.map((a) => ({ id: String(a.connectionId || a.id || ''), name: a.username ? '@' + String(a.username).replace(/^@/, '') : a.displayName || a.label || '未命名' })).filter((a) => a.id && !have.has(a.id));
      box.innerHTML = rows.map((a) => `<label class="wf-check"><input type="checkbox" name="tt" value="${esc(a.id)}" data-name="${esc(a.name)}">${esc(a.name)}</label>`).join('') || '<small>没有可以添加的账号了。</small>';
    } catch (error) { box.innerHTML = `<small>暂时读不到 TikTok 账号：${esc(error.message)}可以先在下面手动填。</small>`; }
    $('[type=search]', dlg).oninput = (e) => all('label', box).forEach((el) => { el.hidden = !el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()); });
  }

  function editAccount(a) {
    const draft = { style: a.style, cast: a.cast }, users = (style, cast) => data.accounts.filter((o) => o.id !== a.id && o.style === style && o.cast === cast).map((o) => o.name);
    const open = data.styles.filter((s) => s.open || s.id === a.style);
    const dlg = dialog(`设置 ${a.name}`, `<div class="wf-grid" style="grid-template-columns:2fr 2fr 1.4fr;align-items:end"><label>账号名字<input name="name" maxlength="40" value="${esc(a.name)}"></label><label>主题<input name="theme" maxlength="20" list="mxThemes" value="${esc(a.theme)}" placeholder="自己填，例如 恋爱"></label><label class="wf-check"><input type="checkbox" name="mid" ${a.mid ? 'checked' : ''}>已开中视频，只用超过 1 分钟的原声</label></div>
      <datalist id="mxThemes">${THEMES.map((t) => `<option value="${t}">`).join('')}</datalist>
      <h3>画风</h3><div class="mx-pick">${open.map((s) => `<label><input type="radio" name="style" value="${esc(s.id)}" ${s.id === a.style ? 'checked' : ''}>${picture(s, s.casts.find((c) => c.used))}<span>${esc(s.name)}</span><small>${s.kind === 'drawn' ? '逐句画' : '固定版式'}</small></label>`).join('')}</div>
      <div data-casts style="display:grid;gap:16px"></div><div><button type="button" class="lb-danger" data-remove>从矩阵里移除</button></div>`, '保存', async (d) => {
      await api('/matrix/accounts/' + a.id, { ...draft, name: $('[name=name]', d).value, theme: $('[name=theme]', d).value, mid: $('[name=mid]', d).checked });
      return '已保存，以后给这个账号出片会自动带上。';
    });
    const casts = () => {
      const s = styleOf(draft.style);
      $('[data-casts]', dlg).innerHTML = !s ? '' : `<h3>角色组<small>人物、配色、场景和字幕一起换</small></h3><div class="mx-pick">${s.casts.filter((c) => c.used || c.id === draft.cast).map((c) => { const by = users(s.id, c.id);
        return `<label><input type="radio" name="cast" value="${esc(c.id)}" ${c.id === draft.cast ? 'checked' : ''}>${picture(s, c)}<span>${esc(c.name)}</span>${by.length ? `<small class="mx-warn">${esc(by.join('、'))} 也在用</small>` : c.theme ? `<small>${esc(c.theme)}</small>` : ''}</label>`; }).join('')}</div><small>想要别的角色，在“视频画风”里新增，存好就会出现在这里。</small>`;
    };
    casts();
    dlg.addEventListener('change', (e) => {
      if (e.target.name === 'style') { const free = styleOf(e.target.value).casts.filter((c) => c.used); Object.assign(draft, { style: e.target.value, cast: (free.find((c) => !users(e.target.value, c.id).length) || free[0]).id }); casts(); }
      if (e.target.name === 'cast') draft.cast = e.target.value;
    });
    $('[data-remove]', dlg).onclick = () => { dlg.close(); ask('移除账号', `从矩阵里移除“${esc(a.name)}”？还没出片的安排一起清掉，已经出的片和 TikTok 上的账号都不受影响。`, '移除', async () => { await api('/matrix/accounts/' + a.id, { remove: true }); return '账号已移除。'; }); };
  }

  // ---- What the accounts show ----
  const planned = () => data.plan.filter((p) => p.day === day && p.state === 'planned');

  function showPlan() {
    const today = data.plan.filter((p) => p.day === day), places = data.accounts.length * data.slots, drawn = today.filter((p) => !['done', 'approved', 'published', 'gone'].includes(p.state) && styleOf(p.style || accountOf(p.account)?.style)?.kind === 'drawn').length;
    const bar = (n, of) => `<i><u style="width:${of ? Math.min(100, n / of * 100) : 0}%"></u></i>`;
    return `<div class="mx-meters"><div><b>${dayName(day)}已排 ${today.length} 条</b><small>共 ${places} 个位置</small>${bar(today.length, places)}</div>
      <div class="${drawn > data.drawnADay ? 'is-over' : ''}"><b>要逐句画 ${drawn} 条</b><small>一个反重力账号每天约 ${data.drawnADay} 条（估算）${drawn > data.drawnADay ? '，画不完的会顺延' : ''}</small>${bar(drawn, data.drawnADay)}</div></div>
      <div class="mx-board">${chosen().map((a) => `<div class="mx-row"><div class="mx-who">${lookOf(a)}<div><b>${esc(a.name)}</b><small>${esc(styleOf(a.style)?.name || '还没选画风')}${a.theme ? ' · ' + esc(a.theme) : ''}</small></div></div>${Array.from({ length: data.slots }, (_, i) => {
        const p = today.find((row) => row.account === a.id && row.slot === i + 1), key = `data-slot="${esc(a.id)} ${i + 1}"`;
        if (!p) return `<button type="button" class="mx-slot is-empty" ${key} ${a.problem ? 'disabled' : ''}>${a.problem ? esc(a.problem) : '＋ 选原声'}</button>`;
        const bad = p.stop || p.state === 'failed', done = ['done', 'approved', 'published'].includes(p.state);
        return `<button type="button" class="mx-slot ${bad ? 'is-bad' : p.state === 'planned' && p.warn ? 'is-note' : done ? 'is-done' : ''}" ${key} title="${esc(p.title)}"><b>${esc(p.title)}</b><small>${esc(p.stop || (p.state === 'planned' ? p.warn || `${time(p.seconds)} · ${SHORT.planned}` : p.state === 'failed' ? `没出成：${p.note}` : SHORT[p.state] + (p.state === 'rendering' ? ' ' + p.note : '')))}</small></button>`; }).join('')}</div>`).join('')}</div>${chosen().length ? '' : empty()}`;
  }

  /** The owner looks for a recording. `now` is what the place holds already. */
  function pickSound(a, slot, now) {
    const extra = !now ? '' : `<div class="wf-summary">现在是《${esc(now.title)}》${now.state === 'failed' ? `，没出成：${esc(now.note)}` : ''}　${now.state === 'failed' ? '<button type="button" data-again>再出一次</button> ' : ''}<button type="button" data-take>拿走</button></div>`;
    const dlg = dialog(`给 ${a.name} 选原声 · ${dayName(day)}第 ${slot} 条`, `${extra}<input type="search" placeholder="搜标题或文案" aria-label="搜标题或文案"><div class="mx-list"><small>正在读取…</small></div><div class="lb-pager"></div>`);
    let page = 1, words = '', typing, asked = 0;
    const box = $('.mx-list', dlg);
    const fill = async () => {
      const turn = ++asked;
      try {
        const got = await api(`/matrix/sounds?account=${encodeURIComponent(a.id)}&day=${day}&page=${page}&q=${encodeURIComponent(words)}`);
        if (turn !== asked) return;
        box.innerHTML = got.sounds.map((s) => `<button type="button" class="mx-sound" data-sound="${esc(s.id)}" ${s.stop ? 'disabled' : ''}>${s.cover ? `<img src="${esc(s.cover)}" alt="" loading="lazy">` : '<i></i>'}<span><strong>${esc(s.title)}</strong><em>${esc(s.text)}</em>${s.stop ? `<em class="is-stop">不能选：${esc(s.stop)}</em>` : s.note ? `<em class="is-note">可以选。${esc(s.note)}</em>` : ''}</span><span class="mx-num"><b>${time(s.seconds)}</b>${s.plays ? `${number(s.plays)} 播放` : ''}</span></button>`).join('') || '<p class="wf-empty">没有找到能用的原声。先在“爆款视频”里收进来。</p>';
        $('.lb-pager', dlg).innerHTML = got.pages > 1 ? `<button type="button" data-step="-1" ${page === 1 ? 'disabled' : ''}>上一页</button>${page} / ${got.pages}<button type="button" data-step="1" ${page === got.pages ? 'disabled' : ''}>下一页</button>` : '';
      } catch (error) { box.innerHTML = `<p class="wf-empty">${esc(error.message)}</p>`; }
    };
    $('[type=search]', dlg).oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => { words = e.target.value.trim(); page = 1; fill(); }, 250); };
    dlg.addEventListener('click', (e) => {
      const sound = e.target.closest('[data-sound]'), step = e.target.closest('[data-step]');
      if (step) { page += Number(step.dataset.step); fill(); }
      if (sound) dlg.run(async () => { await api('/matrix/plan', { account: a.id, day, slot, scriptId: sound.dataset.sound }); return ''; });
      if (e.target.closest('[data-take]')) dlg.run(async () => { await api('/matrix/plan/' + now.id, {}); return ''; });
      if (e.target.closest('[data-again]')) dlg.run(() => order([now.id]));
    });
    fill();
  }

  async function order(ids) {
    const { ordered, refused } = await api('/matrix/order', { ids });
    return `${ordered ? `已提交 ${ordered} 条，在“出片记录”里看进度。` : '没有提交。'}${refused.join('；')}`;
  }

  // ---- Styles ----
  function showStyles() {
    const card = (s) => {
      const by = data.accounts.filter((a) => a.style === s.id).map((a) => a.name), drawn = s.kind === 'drawn';
      return `<article class="mx-style ${s.open ? '' : 'is-off'}" data-style="${esc(s.id)}">${drawn ? `<video src="/studio-styles/${esc(s.id)}.mp4" poster="/studio-styles/${esc(s.id)}.webp" muted loop playsinline controls preload="none" aria-label="${esc(s.name)}示例"></video>` : picture(s, s.casts.find((c) => c.used))}
        <div class="mx-about"><div class="lb-head"><div><h2>${esc(s.name)}</h2></div><span class="wf-stage" data-status="${s.open ? 'done' : ''}">${s.open ? '可用' : drawn ? '已停用' : '没接入'}</span></div>
        <p class="lb-meta">${esc(s.fit)}<br>${by.length ? '在用：' + esc(by.join('、')) : '还没有账号在用'}</p>
        <div class="mx-casts">${s.casts.map((c) => (c.own ? `<button type="button" data-cast="${esc(c.id)}" class="${c.used ? '' : 'is-off'}" title="修改这组角色">${picture(s, c)}${esc(c.name)}${c.used ? '' : '（停用）'}</button>` : `<figure class="${c.used ? '' : 'is-off'}">${picture(s, c)}${esc(c.name)}</figure>`)).join('')}${s.fields.length ? '<button type="button" class="mx-add" data-cast=""><span class="mx-none">＋</span>新增角色组</button>' : ''}</div>
        ${drawn && !s.fields.length ? '<p class="lb-meta">这款目前只有原有角色，还不能自己加。</p>' : ''}
        <div class="lb-actions">${drawn || s.casts.length < 2 ? '' : `<a href="/psychology-studio-templates?roles=${esc(s.id)}">修改角色 →</a>`}<button type="button" data-open="${s.open ? '' : '1'}">${s.open ? '停用' : drawn ? '启用' : '接入，让账号能选'}</button></div></div></article>`;
    };
    const drawn = data.styles.filter((s) => s.kind === 'drawn'), fixed = data.styles.filter((s) => s.kind === 'layout');
    return `<div class="mx-head"><h2>逐句画的画风<small>每句话现画一个画面，变化多，较慢</small></h2></div><div class="mx-styles">${drawn.map(card).join('')}</div>
      <div class="mx-head"><h2>固定版式的画风<small>版式做好，每条只换内容，较快。点“接入”后账号就能选</small></h2></div><div class="mx-styles">${fixed.map(card).join('')}</div>
      <div class="mx-head"><h2>要接入的新画风</h2><button type="button" data-wish="">＋ 登记新画风</button></div>
      <ol class="mx-steps"><li><b>你登记</b>贴一条对标视频，写清要什么</li><li><b>做成画风</b>画法、规则和角色选项</li><li><b>你看样片</b>不满意就改</li><li><b>自动出现在上面</b>账号马上能选，也能自己加角色</li></ol>
      <div class="mx-list">${data.requests.map((r) => `<div class="mx-wish" data-wish-row="${esc(r.id)}"><div><b>${esc(r.name)}</b> <small>${r.kind === 'drawn' ? '逐句画' : '固定版式'}</small><p class="lb-meta">${esc(r.note)} ${r.sourceUrl ? `<a href="${esc(r.sourceUrl)}" target="_blank" rel="noreferrer">看对标视频</a>` : ''}</p></div><select aria-label="进度">${options(WISHES, r.state)}</select><button type="button" data-wish="${esc(r.id)}">修改</button><button type="button" class="lb-danger" data-wish-remove>删除</button></div>`).join('') || '<p class="lb-meta">还没有登记。</p>'}</div>`;
  }

  /** One control per field that the style says can be set, see studio-engine/styles/<style>/cast.json. */
  function control(f, value) {
    const name = `name="${esc(f.key)}"`, now = value ?? f.default, hint = f.hint ? `<small>${esc(f.hint)}</small>` : '';
    if (f.type === 'select') return `<label>${esc(f.name)}<select ${name}>${options(f.options, now)}</select></label>`;
    if (f.type === 'color') return `<label>${esc(f.name)}<input type="color" ${name} value="${esc(now)}">${hint}</label>`;
    if (f.type === 'colors') return `<label class="is-wide">${esc(f.name)}<span class="mx-colors" data-min="${f.min}" data-max="${f.max}">${now.map((c) => `<input type="color" ${name} value="${esc(c)}">`).join('')}<button type="button" data-less aria-label="少一个颜色">－</button><button type="button" data-more aria-label="多一个颜色">＋</button></span></label>`;
    if (f.type === 'switch') return `<label class="wf-check"><input type="checkbox" ${name} ${now ? 'checked' : ''}>${esc(f.name)}</label>`;
    return `<label class="is-wide">${esc(f.name)}<textarea ${name} rows="2" maxlength="${f.max || 200}">${esc(now)}</textarea>${hint}</label>`;
  }
  const valueOf = (f, dlg) => { const els = all(`.mx-fields [name="${f.key}"]`, dlg); return f.type === 'switch' ? els[0].checked : f.type === 'colors' ? els.map((el) => el.value.toUpperCase()) : f.type === 'color' ? els[0].value.toUpperCase() : els[0].value; };

  function editCast(s, c) {
    const groups = [...new Set(s.fields.map((f) => f.group))], base = c || s.casts[0];
    const dlg = dialog(c ? `修改角色组 · ${c.name}` : `${s.name} · 新增角色组`, `<div class="mx-cast"><div>${c ? picture(s, c) : picture(s, base)}<small>${!c ? '先照着原有角色改。存好后电脑会画一张预览，不花 AI 额度。' : c.previewState === 'done' ? '改完存好，电脑会重画这张预览。已经出的片不变。' : c.previewState === 'failed' ? `预览没画成：${esc(c.previewNote)}` : '电脑在线时会自动画预览。'}</small></div>
      <div><div class="mx-fields" style="grid-template-columns:1fr 1fr"><label>名字<input data-name maxlength="20" value="${esc(c?.name)}" placeholder="例如 都市二人组"></label><label>适合的主题（可不填）<input data-theme maxlength="20" value="${esc(c?.theme)}"></label></div>
      ${groups.map((g) => `<h3>${esc(g)}</h3><div class="mx-fields">${s.fields.filter((f) => f.group === g).map((f) => control(f, base.look?.[f.key])).join('')}</div>`).join('')}
      ${c ? `<div><button type="button" data-used>${c.used ? '停用这组角色' : '重新启用'}</button></div>` : ''}</div></div>`, '保存', async (d) => {
      await api('/matrix/casts' + (c ? '/' + c.id : ''), { style: s.id, name: $('[data-name]', d).value, theme: $('[data-theme]', d).value, look: Object.fromEntries(s.fields.map((f) => [f.key, valueOf(f, d)])) });
      return '角色组已保存，账号里马上能选。';
    });
    dlg.addEventListener('click', (e) => {
      const box = e.target.closest('.mx-colors'), colors = box && all('input', box);
      if (e.target.closest('[data-more]')) { e.preventDefault(); if (colors.length < Number(box.dataset.max)) colors.at(-1).after(colors.at(-1).cloneNode()); }
      if (e.target.closest('[data-less]')) { e.preventDefault(); if (colors.length > Number(box.dataset.min)) colors.at(-1).remove(); }
    });
    if (c) $('[data-used]', dlg).onclick = () => dlg.run(async () => { await api('/matrix/casts/' + c.id, { used: !c.used }); return c.used ? '已停用，账号不能再选它。' : '已启用。'; });
  }

  function editWish(r) {
    dialog(r ? '修改登记' : '登记新画风', `<label>名字<input name="name" maxlength="30" value="${esc(r?.name)}" placeholder="例如 黏土小人"></label>
      <label>哪一种<select name="kind">${options([['drawn', '逐句画：每句话现画一个画面'], ['layout', '固定版式：版式做好，每条换内容']], r?.kind)}</select></label>
      <label>对标视频链接<input name="url" value="${esc(r?.sourceUrl)}" placeholder="https://www.tiktok.com/…"></label><label>要什么样子<textarea name="note" rows="4" maxlength="600" placeholder="喜欢它的哪一点，哪里要改">${esc(r?.note)}</textarea></label>`, '保存', async (d) => {
      await api('/matrix/requests' + (r ? '/' + r.id : ''), { name: $('[name=name]', d).value, kind: $('[name=kind]', d).value, sourceUrl: $('[name=url]', d).value, note: $('[name=note]', d).value });
      return '已登记。';
    });
  }

  // ---- The page ----
  function draw() {
    const scroll = all('video', list).some((v) => !v.paused);
    if (view === 'accounts') {
      all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
      $('[data-days]').hidden = tab !== 'plan';
      $('[data-days]').innerHTML = Array.from({ length: 7 }, (_, i) => dayOf(i)).map((d) => `<button type="button" data-day="${d}" aria-pressed="${d === day}">${dayName(d)}<small>${d.slice(5).replace('-', '月')}日 · ${data.plan.filter((p) => p.day === d).length} 条</small></button>`).join('');
      const ready = planned().filter((p) => !p.stop).length;
      actions.innerHTML = tab === 'plan' ? `<button type="button" class="primary-action" data-order ${ready ? '' : 'disabled'}>开始出片（${ready} 条）</button>` : '<button type="button" class="primary-action" data-add>＋ 添加账号</button>';
      const select = $('[data-only]'), wanted = options([['', `全部账号（${data.accounts.length}）`], ['none', '还不能出片的'], ...data.styles.filter((s) => data.accounts.some((a) => a.style === s.id)).map((s) => [s.id, s.name])], only);
      if (select.innerHTML !== wanted) select.innerHTML = wanted;
    }
    const html = view === 'styles' ? showStyles() : tab === 'plan' ? showPlan() : showAccounts();
    if (html !== shown && !scroll) list.innerHTML = shown = html;
  }

  async function load() {
    clearTimeout(timer);
    try {
      data = await api(`/matrix?from=${dayOf(0)}`);
      draw();
    } catch (error) { say(error.message, true); }
    timer = setTimeout(() => ($('dialog[open]') ? (timer = setTimeout(load, 20000)) : load()), 20000);
  }

  [$('#lbTitle').textContent, $('#lbLead').textContent] = view === 'styles' ? ['视频画风', '管理能选的画风和角色。在“账号矩阵”里把它们分给账号。'] : ['账号矩阵', '每个账号用什么画风、什么角色、发什么内容，都由你选。出片时自动带上账号的样子。'];
  document.title = `${$('#lbTitle').textContent} · 心理学中心`;
  if (view === 'styles') actions.innerHTML = '<button type="button" class="primary-action" data-wish="">＋ 登记新画风</button>';
  else tools.innerHTML = `<div class="lb-tabs" role="group" aria-label="账号矩阵"><button type="button" data-tab="accounts">我的账号</button><button type="button" data-tab="plan">排内容</button></div><div class="mx-bar"><div class="mx-days" data-days></div><p class="lb-meta"></p><select data-only aria-label="筛选账号"></select><input type="search" data-find placeholder="搜账号或主题" aria-label="搜账号或主题"></div>`;

  tools.addEventListener('input', (e) => { if (e.target.matches('[data-find]')) find = e.target.value.trim(); if (e.target.matches('[data-only]')) only = e.target.value; if (data) draw(); });
  document.addEventListener('click', (e) => {
    if (!data || e.target.closest('dialog')) return;
    const hit = (name) => e.target.closest(`[data-${name}]`)?.getAttribute(`data-${name}`), fail = (error) => say(error.message, true);
    if (hit('tab')) { tab = hit('tab'); history.replaceState(null, '', location.pathname + (tab === 'plan' ? '?tab=plan' : '')); say(''); return draw(); }
    if (hit('day')) { day = hit('day'); return draw(); }
    if (e.target.closest('[data-add]')) return void addAccounts().catch(fail);
    if (hit('account')) return editAccount(accountOf(hit('account')));
    if (hit('slot')) {
      const [id, slot] = hit('slot').split(' '), p = data.plan.find((row) => row.day === day && row.account === id && row.slot === Number(slot));
      if (p && !['planned', 'failed'].includes(p.state)) { location.href = '/psychology-studio-films'; return; }
      return pickSound(accountOf(id), Number(slot), p);
    }
    if (e.target.closest('[data-order]')) {
      const rows = planned().filter((p) => !p.stop);
      return ask('开始出片', `给 ${new Set(rows.map((p) => p.account)).size} 个账号出 ${rows.length} 条，画面按各自的画风和角色来，声音用原声。只出片，不会自动发布。`, '开始出片', () => order(rows.map((p) => p.id)));
    }
    const wish = hit('wish');
    if (wish !== undefined && wish !== null) return editWish(data.requests.find((r) => r.id === wish));
    if (e.target.closest('[data-wish-remove]')) { const id = hit('wish-row'); return ask('删除登记', '删除这条新画风登记？', '删除', async () => { await api('/matrix/requests/' + id, { remove: true }); return '已删除。'; }); }
    const style = hit('style') && styleOf(hit('style')), cast = hit('cast');
    if (style && cast !== undefined && cast !== null) return editCast(style, style.casts.find((c) => c.own && c.id === cast));
    if (style && e.target.closest('[data-open]')) return void api('/matrix/styles/' + style.id, { open: !style.open }).then(() => { say(style.open ? `“${style.name}”已停用，账号不能再选它。` : `“${style.name}”已可用，账号里马上能选。`); return load(); }).catch(fail);
  });
  list.addEventListener('change', (e) => { const row = e.target.closest('[data-wish-row]'); if (row) api('/matrix/requests/' + row.dataset.wishRow, { state: e.target.value }).then(load).catch((error) => say(error.message, true)); });
  load();
})();
