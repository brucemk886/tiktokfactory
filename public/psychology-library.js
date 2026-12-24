// The psychology factory on one page shell: the hits monitor, the copy library and the template library.
(function () {
  const API = '/api/psychology-studio/library';
  const view = location.pathname.includes('daily') ? 'daily' : location.pathname.includes('templates') ? 'templates' : 'scripts';
  const $ = (q, el = document) => el.querySelector(q);
  const all = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#lbList'), tools = $('#lbTools'), actions = $('#lbActions'), status = $('#lbStatus');
  const query = new URLSearchParams(location.search);
  let bank = { templates: [], wanted: [], voices: [] }, timer, working = false;

  async function api(path, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(API + path, { credentials: 'same-origin', method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
    return data;
  }
  function say(message, error = false) { status.hidden = !message; status.textContent = message; status.classList.toggle('is-error', error); }
  const options = (rows, current) => rows.map(([id, label]) => `<option value="${esc(id)}" ${id === current ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const number = (n) => (n >= 10000 ? `${+(n / 10000).toFixed(1)} 万` : String(n));
  const when = (stamp) => { const d = new Date(stamp), two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
  const isToday = (stamp) => new Date(stamp).toDateString() === new Date().toDateString();
  /** Numbers of an original video, with a link to it. */
  const stats = (v) => `<dl class="lb-stats">${[['播放', v.playCount], ['点赞', v.likeCount], ['评论', v.commentCount], ['分享', v.shareCount]].map(([name, n]) => `<div><dt>${name}</dt><dd>${number(n)}</dd></div>`).join('')}
    <div><dt>发布时间</dt><dd>${v.publishedAt ? when(v.publishedAt) : '未知'}</dd></div><div><dt>账号</dt><dd>${esc(v.accountName ? '@' + v.accountName.replace(/^@/, '') : '未知')}</dd></div><a href="${esc(v.videoUrl)}" target="_blank" rel="noreferrer">看原视频</a></dl>`;
  /** Two or more views of one page. */
  const tabs = (name, rows, current) => `<div class="lb-tabs" role="group" aria-label="${name}">${rows.map(([id, text]) => `<button type="button" data-tab="${id}" aria-pressed="${id === current}">${text}</button>`).join('')}</div>`;
  const template = (id) => bank.templates.find((t) => t.id === id);
  const label = (t) => `${t.number} · ${t.name}`;
  const ready = () => bank.templates.filter((t) => t.ready);
  const watching = () => all('video').some((v) => !v.paused) || Boolean($('dialog[open]'));

  /** Dialog with one submit action. It stays open, with the reason, when the request fails. */
  function dialog(title, body, submit, action) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog';
    dlg.setAttribute('aria-label', title);
    dlg.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body">${body}</div>
      <footer><span class="wf-note" role="status"></span><button type="button" class="primary-action" data-submit>${esc(submit)}</button></footer>`;
    document.body.append(dlg);
    let busy = false;
    const note = (text) => { $('.wf-note', dlg).textContent = text; };
    dlg.oncancel = (e) => { if (busy) e.preventDefault(); };
    dlg.onclose = () => dlg.remove();
    $('[data-close]', dlg).onclick = () => { if (!busy) dlg.close(); };
    $('[data-submit]', dlg).onclick = async (e) => {
      if (busy) return;
      busy = true; e.target.disabled = true; note('请稍候…');
      try { const done = await action(dlg, note); dlg.close(); say(done || ''); await load(); }
      catch (error) { note(error.message); }
      busy = false; e.target.disabled = false;
    };
    dlg.showModal();
    return dlg;
  }

  /** Asks before removing. `text` is HTML that says what goes and what stays. */
  const confirmRemoval = (title, text, action) => dialog(title, text, '删除', action);

  async function upload(file, note) {
    if (file.size > 95 * 1024 * 1024) throw new Error('文件须在 95MB 以内');
    note('正在上传…');
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const res = await fetch(`${API}/media/${crypto.randomUUID()}`, { method: 'PUT', credentials: 'same-origin', body: file, headers: { 'X-File-Name': encodeURIComponent(file.name), 'X-File-Size': String(file.size), 'X-Content-SHA256': digest } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '上传失败');
    return data.mediaId;
  }

  // ---- Copy library ----
  const picked = new Set();
  const PAGE = 10, SORT = { plays: '播放', daily: '日均播放', likes: '点赞', comments: '评论', shares: '分享', published: '发布时间', found: '抓取时间' };
  const FILTERS = {
    days: ['发布时间', [['3', '近 3 天'], ['7', '近 7 天'], ['30', '近 30 天']]],
    plays: ['播放量', [['1000000', '100 万以上'], ['2000000', '200 万以上'], ['3000000', '300 万以上'], ['5000000', '500 万以上']]],
    template: ['适合模板', [['none', '还没归类']]],
    length: ['时长', [['short', '1 分钟内'], ['medium', '1–2 分钟'], ['long', '2 分钟以上']]],
    language: ['语言', []],
    film: ['出片情况', [['none', '还没出片'], ['busy', '正在出片'], ['done', '已出片']]],
    origin: ['来源', [['hit', '爆款监控'], ['remix', '二创'], ['own', '自己新增']]],
  };
  const LANGUAGES = { en: '英语', es: '西班牙语', pt: '葡萄牙语', fr: '法语', de: '德语', zh: '中文' }, language = (id) => LANGUAGES[id] || id;
  const START = { form: 'short', sort: 'plays', q: '', remixOf: '', page: 1, ...Object.fromEntries(Object.keys(FILTERS).map((key) => [key, ''])) };
  let scripts = [], renders = [], total = 0, shown = '', filter = Object.fromEntries(Object.entries(START).map(([key, value]) => [key, query.get(view === 'scripts' && key === 'template' ? 'fit' : key) || value]));

  /** Changes the filters, shows them in the controls and keeps them in the address, so a reload or a link opens the same list. */
  function setFilter(change) {
    filter = { ...filter, page: 1, ...change };
    picked.clear();
    all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === filter.form)));
    all('[data-filter]', tools).forEach((el) => { el.value = filter[el.dataset.filter]; el.classList.toggle('is-on', Boolean(filter[el.dataset.filter])); });
    if (document.activeElement !== $('[type=search]', tools)) $('[type=search]', tools).value = filter.q;
    $('[data-reset]', tools).hidden = !(filter.q || filter.remixOf || Object.keys(FILTERS).some((key) => filter[key]));
    const address = new URLSearchParams(query);
    for (const [key, value] of Object.entries(filter)) { const name = key === 'template' ? 'fit' : key; if (String(value) === String(START[key])) address.delete(name); else address.set(name, value); }
    history.replaceState(null, '', location.pathname + (String(address) ? '?' + address : ''));
  }

  function editScript(s) {
    const audio = s?.audio || { mode: 'tts', voice: 'am_michael', speed: 1 };
    const dlg = dialog(s ? '修改文案' : '新增文案', `${s?.source ? stats(s.source) : ''}
      <label>标题<input name="title" maxlength="120" value="${esc(s?.title)}" placeholder="不填会用文案开头"></label>
      <div class="wf-grid"><label>配音方式<select name="mode">${options([['tts', 'AI 配音（免费）'], ['original', '用原声']], audio.mode)}</select></label>
      <label data-tts>音色<select name="voice">${options(bank.voices.map((v) => [v.id, `${v.name} · ${v.gender === 'male' ? '男' : '女'} · ${v.language === 'en-gb' ? '英音' : '美音'}`]), audio.voice)}</select></label>
      <label data-tts>语速<input name="speed" type="number" min="0.7" max="1.4" step="0.05" value="${audio.speed}"></label>
      <label>用于<select name="form">${options([['short', '短视频'], ['long', '长视频']], s?.form || filter.form)}</select></label>
      <label>语言<input name="language" maxlength="12" value="${esc(s?.language || 'en')}"></label></div>
      <label data-original>原视频或原音频${s?.mediaId ? '（已上传，选新文件会替换并重新识别）' : ''}<input name="file" type="file" accept=".mp4,.mov,.webm,.mp3,.m4a,.wav"></label>
      <label>文案<textarea name="narration" rows="9" placeholder="完整旁白">${esc(s?.narration)}</textarea></label>
      <small data-original>用原声时，文案可以留空，上传后由电脑自动识别。识别错的词可以改，但要和原声说的一致。</small>
      <label>发布文案（可不填）<textarea name="caption" rows="3">${esc(s?.caption)}</textarea></label>
      `, '保存', async (d, note) => {
      const value = (name) => $(`[name=${name}]`, d).value, mode = value('mode'), file = mode === 'original' && $('[name=file]', d).files[0];
      const body = { title: value('title'), narration: value('narration'), caption: value('caption'), language: value('language'), form: value('form'), audio: { mode, voice: value('voice'), speed: Number(value('speed')) } };
      if (mode === 'original' && !file && !s?.mediaId) throw new Error('请选择原视频或原音频');
      if (file) body.mediaId = await upload(file, note);
      if (s) await api('/scripts/' + s.id, { ...body, revision: s.revision }, 'PATCH'); else { await api('/scripts', body); setFilter({ form: body.form, sort: 'new' }); }
      return mode === 'original' && file ? '已保存。电脑会自动识别原声，识别完就能出片。' : '已保存。';
    });
    const sync = () => { const original = $('[name=mode]', dlg).value === 'original'; all('[data-original]', dlg).forEach((el) => { el.hidden = !original; }); all('[data-tts]', dlg).forEach((el) => { el.hidden = original; }); };
    $('[name=mode]', dlg).onchange = sync; sync();
  }

  /** Queues films. Missing storyboards are written now, one by one, or wait for an AI (`wait`). `orders` is [{ script, ratios }]. */
  async function film(orders, templateId, wait, look) {
    const items = [], failed = [];
    working = true;
    for (const [i, { script: s, ratios }] of orders.entries()) {
      const board = s.boards.find((b) => b.template === templateId);
      try {
        if (s.status !== 'ready') throw new Error('还是草稿');
        if (s.problem) throw new Error(s.problem);
        if (!wait && (!board || board.problem)) { say(`正在准备画面 ${i + 1}/${orders.length}：${s.title}`); await api(`/scripts/${s.id}/boards/${templateId}/generate`, {}); }
        items.push({ scriptId: s.id, template: templateId, ratios, ...(look ? { look } : {}) });
      } catch (error) { failed.push(`《${s.title}》${error.message}`); }
    }
    let done = { created: [], skipped: [], waiting: [] };
    try { if (items.length) done = await api('/renders', { items, ...(wait ? { boards: 'wait' } : {}) }); } catch (error) { failed.push(error.message); }
    working = false;
    picked.clear();
    await load();
    say([done.created.length ? `已排队 ${done.created.length} 条视频。` : '', done.waiting.length ? `${done.waiting.length} 条文案等 AI 写画面，写好后自动出片。` : '', done.skipped.length ? `${done.skipped.length} 条已经在排队。` : '', failed.join('；')].filter(Boolean).join(' '), failed.length > 0);
  }

  /** A text with its remixes: the original first, then the remixes from new to old. */
  async function versionsOf(s) {
    const root = s.remixOf?.id || s.id;
    const [source, made] = await Promise.all([root === s.id ? s : api('/scripts/' + root).then((data) => data.script, () => null), api(`/scripts?pageSize=50&remixOf=${root}`)]);
    return [...(source ? [source] : []), ...made.scripts];
  }

  /** TikTok starts with the original soundtrack and YouTube with the newest remix; both can be changed. */
  async function filmDialog(chosen) {
    const families = await Promise.all(chosen.map(versionsOf)), [s] = chosen, single = chosen.length === 1, versions = families[0];
    const current = [query.get('template'), single && s.templateHint, single && s.boards[0]?.template].find((id) => template(id)?.ready);
    const wide = query.has('ratio') ? query.get('ratio') === '16:9' : filter.form === 'long';
    const usable = (v) => v.status === 'ready' && !v.problem, isRemix = (v) => Boolean(v.remixOf);
    const name = (v) => (isRemix(v) ? `二创：${v.title}` : `原版（${v.audio.mode === 'original' ? '原音频' : 'AI 配音'}）`);
    const rows = [['9:16', '竖版 9:16（TikTok）', !wide, false], ['16:9', '横版 16:9（YouTube）', wide, true]].map(([id, text, on, remix]) => {
      const first = single && (isRemix(s) ? s : versions.find((v) => usable(v) && isRemix(v) === remix) || s);
      const choices = single ? versions.map((v) => [v.id, name(v) + (usable(v) ? '' : ' · 还不能出片')]) : [['original', '用原版'], ['remix', '用二创版，没有二创的用原版']];
      return `<div class="lb-order"><label class="wf-check"><input type="checkbox" value="${id}" ${on ? 'checked' : ''}>${text}</label><select data-version="${id}" aria-label="${text}用哪一版文案">${options(choices, single ? first.id : remix ? 'remix' : 'original')}</select></div>`;
    }).join('');
    const writers = [...(bank.aiConfigured ? [['now', '工厂马上写（用 KIE 额度，每条约 1 分钟）']] : []), ['wait', '等我的 AI 来写（Claude、GPT、Gemini 都可以，不用 KIE）']];
    const dlg = dialog(`出片 ${chosen.length} 条`, `<label>模板<select name="template">${options(ready().map((t) => [t.id, label(t)]), current)}</select></label>
      <label data-looks>角色<select name="look"></select></label>
      <div class="lb-orders"><span>画幅和文案版本</span>${rows}</div>
      <small>原版用原视频的声音和文案，二创版用改写后的文案和 AI 配音。</small>
      <label>新文案的画面由谁写<select name="writer">${options(writers, localStorage.getItem('lb-writer') || 'now')}</select></label>
      <small data-now>写的时候不要关闭页面。已经写过画面的文案会直接出片。</small>
      <div data-wait><small>AI 从接口领取，交回后自动开始出片，页面可以关闭。已经写过画面的文案会直接出片。</small> <button type="button" data-guide>复制给 AI 的说明</button></div>`, '开始', async (d) => {
      const ratios = all('input:checked', d).map((el) => el.value), orders = new Map();
      if (!ratios.length) throw new Error('请至少选一种画幅');
      for (const ratio of ratios) {
        const pick = $(`[data-version="${ratio}"]`, d).value;
        for (const family of families) {
          const original = family.find((v) => !isRemix(v)) || family[0];
          const script = single ? family.find((v) => v.id === pick) : pick === 'remix' ? family.find((v) => isRemix(v) && usable(v)) || original : original;
          const order = orders.get(script.id) || { script, ratios: [] };
          if (!order.ratios.includes(ratio)) order.ratios.push(ratio);
          orders.set(script.id, order);
        }
      }
      const writer = $('[name=writer]', d).value;
      localStorage.setItem('lb-writer', writer);
      film([...orders.values()], $('[name=template]', d).value, writer === 'wait', $('[name=look]', d).value); // Progress shows on the page, so the dialog can close.
      return '已开始。';
    });
    const sync = () => { const wait = $('[name=writer]', dlg).value === 'wait'; $('[data-now]', dlg).hidden = wait; $('[data-wait]', dlg).hidden = !wait; };
    $('[name=writer]', dlg).onchange = sync; sync();
    const cast = () => {
      const casts = template($('[name=template]', dlg).value)?.casts || [];
      $('[data-looks]', dlg).hidden = !casts.length;
      $('[name=look]', dlg).innerHTML = options([['', '自动轮换，选最久没用过的一套'], ...casts.map((look) => [look.id, look.name])], '');
    };
    $('[name=template]', dlg).onchange = cast; cast();
    copyGuide(dlg, BOARD_GUIDE);
  }

  function filmFigure(r) {
    const busy = ['queued', 'running'].includes(r.status), name = template(r.templateId)?.name || r.templateId;
    return `<figure class="${r.ratio === '16:9' ? 'is-wide' : ''}">${r.previewUrl ? `<video controls preload="metadata" src="${esc(r.previewUrl)}"></video>`
      : `<div class="lb-wait">${busy ? `${r.status === 'queued' ? '排队中' : `出片中 ${r.percent}%`}<br>${esc(r.message)}` : `${r.status === 'cancelled' ? '已取消' : '出片失败'}<br>${esc((r.error || r.message).split('\n')[0].slice(0, 90))}`}</div>`}
      <figcaption>${esc(name)} · ${r.ratio === '16:9' ? '横版' : '竖版'}${r.publishLinks ? ` · <a href="${esc(r.ratio === '16:9' ? r.publishLinks.youtube : r.publishLinks.tiktokNormal)}">去发布</a>` : ''}</figcaption></figure>`;
  }

  const filmsOf = (s) => renders.filter((r) => r.scriptId === s.id);
  const voice = (s) => (s.audio.mode === 'original' ? '原声' : `AI 配音 ${esc(bank.voices.find((v) => v.id === s.audio.voice)?.name || s.audio.voice)}`);
  const length = (n) => (n >= 60 ? `${Math.floor(n / 60)} 分 ${n % 60} 秒` : `${n} 秒`);

  /** One word on where a text stands, newest film first. */
  function stage(s) {
    const [film] = filmsOf(s), task = s.boardTask;
    if (s.status === 'draft') return ['', '草稿'];
    if (film?.status === 'running') return ['busy', `出片中 ${film.percent}%`];
    if (film?.status === 'queued') return ['busy', '排队中'];
    if (task.status === 'waiting') return ['busy', '等 AI 写画面'];
    if (task.status === 'writing') return ['busy', 'AI 在写画面'];
    if (film?.status === 'done') return ['done', '已出片'];
    if (s.problem) return ['failed', '缺素材'];
    if (task.status === 'failed' && !(film?.createdAt > task.updatedAt)) return ['failed', '画面没写成'];
    if (film?.status === 'failed') return ['failed', '出片失败'];
    return ['ready', '可出片'];
  }

  function mainAction(s) {
    return s.status === 'draft' ? '<button type="button" class="primary-action" data-do="approve">转为可用</button>' : `<button type="button" class="primary-action" data-do="film" ${s.problem ? 'disabled' : ''} title="${esc(s.problem)}">出片</button>`;
  }

  /** Where a text came from and what was written from it. */
  function remixTags(s) {
    const { count, status, message } = s.remixes;
    return (s.remixOf ? `<button type="button" class="is-remix" data-family="${esc(s.remixOf.id)}" title="来自《${esc(s.remixOf.title)}》">二创，来自《${esc(s.remixOf.title)}》</button>` : '')
      + (count ? `<button type="button" class="is-remix" data-remixes="${esc(s.id)}">有 ${count} 条二创</button>` : '')
      + (writing(s) ? `<span class="is-busy">${status === 'writing' ? '二创正在写' : '二创等 AI 领取'}</span>` : status === 'failed' ? `<span class="is-failed" title="${esc(message)}">二创没写成</span>` : '');
  }
  const canRemix = (s) => Boolean(s.narration) && !writing(s);
  const writing = (s) => ['waiting', 'writing'].includes(s.remixes.status);

  function scriptRow(s) {
    const [state, text] = stage(s), v = s.source, fit = template(s.templateHint);
    return `<tr class="lb-item" data-id="${esc(s.id)}"><td><input type="checkbox" data-pick aria-label="选择《${esc(s.title)}》" ${picked.has(s.id) ? 'checked' : ''}></td>
      <td class="lb-main"><button type="button" class="lb-open" data-do="view"><span class="lb-thumb">${s.mediaUrl ? `<video preload="metadata" muted playsinline tabindex="-1" src="${esc(s.mediaUrl)}#t=0.6"></video>` : '<span>无原片</span>'}</span>
        <span class="lb-words"><strong>${esc(s.title)}</strong><span class="lb-excerpt">${esc(s.narration || '（还没有文案）')}</span></span></button>
        <p class="lb-tags">${fit ? `<span class="is-fit">${esc(label(fit))}</span>` : ''}<span>${esc(language(s.language))}</span><span>${length(s.seconds)}</span>${v ? `<a href="${esc(v.videoUrl)}" target="_blank" rel="noreferrer">@${esc(v.accountName.replace(/^@/, ''))} ↗</a>` : s.sourceUrl ? `<a href="${esc(s.sourceUrl)}" target="_blank" rel="noreferrer">原视频 ↗</a>` : ''}${remixTags(s)}</p></td>
      ${['playCount', 'dailyPlays', 'likeCount', 'commentCount', 'shareCount'].map((key) => `<td class="lb-num">${v && v[key] !== null ? number(v[key]) : '—'}</td>`).join('')}
      <td class="lb-date">${v ? `${v.publishedAt ? when(v.publishedAt) : '发布时间未知'}<small>${isToday(v.foundAt) ? '<b>新</b>' : ''}${when(v.foundAt).slice(5)} 抓取</small>` : '—'}</td>
      <td><span class="wf-stage" data-status="${state}">${text}</span></td>
      <td class="lb-do">${mainAction(s)}<button type="button" data-do="remix" ${canRemix(s) ? '' : 'disabled'}>二创</button><button type="button" class="lb-danger" data-do="remove">删除</button></td></tr>`;
  }

  /** Opens the remixes of a text, or the text that a remix came from. */
  function showFamily(target) {
    const remixes = target.closest('[data-remixes]')?.dataset.remixes, family = target.closest('[data-family]')?.dataset.family;
    if (remixes) { setFilter({ ...START, form: filter.form, sort: filter.sort, remixOf: remixes }); load(); }
    if (family) api('/scripts/' + family).then(({ script }) => viewScript(script)).catch((error) => say(error.message, true));
    return Boolean(remixes || family);
  }

  function viewScript(s) {
    const films = filmsOf(s).slice(0, 6), [state, text] = stage(s), dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog lb-detail';
    dlg.setAttribute('aria-label', s.title);
    dlg.dataset.id = s.id;
    dlg.innerHTML = `<header><h2>${esc(s.title)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body"><div class="lb-side">${s.mediaUrl ? `<video controls preload="metadata" src="${esc(s.mediaUrl)}"></video>` : '<div class="lb-wait">没有原视频</div>'}</div>
      <div class="lb-info"><p class="lb-tags"><span class="wf-stage" data-status="${state}">${text}</span><span>${esc(language(s.language))}</span><span>${length(s.seconds)}</span><span>${voice(s)}</span>${s.templateHint ? `<span class="is-fit">适合 ${esc(label(template(s.templateHint)))}</span>` : ''}</p>
      ${s.source ? stats(s.source) : ''}${s.problem ? `<p class="lb-note">${esc(s.problem)}</p>` : ''}${s.boardTask.status === 'failed' ? `<p class="lb-note">上次画面没有写成：${esc(s.boardTask.message)}</p>` : ''}${s.remixOf || s.remixes.count || s.remixes.status ? `<p class="lb-tags">${remixTags(s)}</p>` : ''}${s.remixes.status === 'failed' ? `<p class="lb-note">上次二创没有写成：${esc(s.remixes.message)}</p>` : ''}<h3>完整文案</h3><p class="lb-full">${esc(s.narration || '（还没有文案）')}</p>
      ${films.length ? `<h3>成片</h3><div class="lb-films">${films.map(filmFigure).join('')}</div>` : ''}</div></div>
      <footer><button type="button" class="lb-danger" data-do="remove">删除</button>${s.audio.mode === 'original' && s.mediaId ? `<button type="button" data-do="listen" ${s.listenState === 'running' ? 'disabled' : ''}>重新识别</button>` : ''}<button type="button" data-do="edit">修改</button><button type="button" data-do="remix" ${canRemix(s) ? '' : 'disabled'}>二创</button>${mainAction(s)}</footer>`;
    document.body.append(dlg);
    dlg.onclose = () => { dlg.remove(); load(); };
    dlg.onclick = (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
      if (showFamily(e.target)) return dlg.close();
      const button = e.target.closest('[data-do]');
      if (button && !working) { dlg.close(); act(s, button.dataset.do).catch((error) => say(error.message, true)); }
    };
    dlg.showModal();
  }

  function batchBar() {
    const bar = $('#lbBatch');
    if (!bar) return;
    bar.hidden = !picked.size;
    bar.innerHTML = `<strong>本页已选 ${picked.size} 条</strong><button type="button" class="primary-action" data-batch="film">批量出片</button><button type="button" data-batch="remix">批量二创</button><button type="button" class="lb-danger" data-batch="remove">批量删除</button><button type="button" data-batch="clear">取消选择</button>`;
    const every = $('[data-every]', list);
    if (every) { every.checked = scripts.length > 0 && picked.size === scripts.length; every.indeterminate = picked.size > 0 && picked.size < scripts.length; }
  }

  /** Page numbers around the current page, with the first and the last one. */
  function pager(pages) {
    const near = [...new Set([1, filter.page - 1, filter.page, filter.page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    const go = (n, text, off) => `<button type="button" data-page="${n}" ${off ? 'disabled' : ''} ${n === filter.page && text === n ? 'aria-current="page"' : ''}>${text}</button>`;
    return `<div class="lb-pager"><span>共 ${total} 条，每页 ${PAGE} 条</span><nav aria-label="翻页">${go(filter.page - 1, '上一页', filter.page <= 1)}${near.map((n, i) => (i && n - near[i - 1] > 1 ? '<span>…</span>' : '') + go(n, n)).join('')}${go(filter.page + 1, '下一页', filter.page >= pages)}</nav></div>`;
  }

  async function loadScripts() {
    const asked = filter, sent = Object.fromEntries(Object.entries({ ...filter, pageSize: PAGE }).filter(([, value]) => value));
    if (sent.sort === 'new') delete sent.sort;
    const [page, work] = await Promise.all([api('/scripts?' + new URLSearchParams(sent)), api('/renders')]);
    if (asked !== filter) return; // A newer choice is already loading.
    const pages = Math.max(1, Math.ceil(page.total / PAGE));
    if (filter.page > pages) { setFilter({ page: pages }); return loadScripts(); }
    const waiting = work.renders.some((r) => ['queued', 'running'].includes(r.status)) || page.scripts.some((s) => s.listenState === 'running' || writing(s) || ['waiting', 'writing'].includes(s.boardTask.status));
    if (watching()) return waiting;
    scripts = page.scripts; renders = work.renders; total = page.total;
    for (const id of picked) if (!scripts.some((s) => s.id === id)) picked.delete(id);
    all('[data-count]', tools).forEach((el) => { el.textContent = page.totals[el.dataset.count]; });
    const spoken = $('[data-filter=language]', tools);
    if (spoken.options.length !== page.languages.length + 1) spoken.innerHTML = options([['', '语言'], ...page.languages.map((id) => [id, language(id)])], filter.language);
    const sorter = (key) => `<button type="button" data-sort="${key}" ${filter.sort === key ? 'class="is-on"' : ''} ${key === 'daily' ? 'title="播放量除以发布到最近一次更新数据的天数"' : ''}>${SORT[key]}<i aria-hidden="true">${filter.sort === key ? '↓' : '↕'}</i></button>`;
    const head = (...keys) => `<th class="lb-num" ${keys.includes(filter.sort) ? 'aria-sort="descending"' : ''}>${keys.map(sorter).join('<br>')}</th>`;
    const filtered = filter.q || filter.remixOf || Object.keys(FILTERS).some((key) => filter[key]);
    const html = (work.renders.some((r) => ['queued', 'running'].includes(r.status)) && !work.workerStatus.online ? '<p class="lb-note">出片电脑没有在线。任务已排好，电脑上的出片程序启动后会自动开始。</p>' : '')
      + (scripts.length ? `<div class="lb-table"><table><thead><tr><th><input type="checkbox" data-every aria-label="选择本页全部"></th><th>文案</th>${['plays', 'daily', 'likes', 'comments', 'shares'].map((key) => head(key)).join('')}${head('published', 'found')}<th>状态</th><th>操作</th></tr></thead><tbody>${scripts.map(scriptRow).join('')}</tbody></table>${pager(pages)}</div>`
        : `<p class="wf-empty">${filtered ? '没有符合条件的文案，可以放宽或清空筛选。' : filter.form === 'long' ? '还没有长视频文案。可以点“新增文案”添加。' : '还没有短视频文案。可以新增一条，爆款监控抓到的文案也会自动放进来。'}</p>`);
    if (html !== shown) list.innerHTML = shown = html; // Unchanged rows keep their loaded pictures.
    batchBar();
    return waiting;
  }

  const approve = (s) => api('/scripts/' + s.id, { revision: s.revision, status: 'ready' }, 'PATCH');
  /** What an AI needs to take work through the API. The key is not in it: the owner gives that to each AI. */
  const guide = (work, name, need, claim, finish, body) => `请帮我写心理学短视频的${work}，通过工厂接口领取和提交。
接口：POST ${location.origin}/api/v1/factory
请求头：Authorization: Bearer <我给你的项目密钥>，Content-Type: application/json
每个请求带一个新的 UUID 作 requestId；重试同一个请求时用原来的。

1. 领取：{"module":"psychology","action":"${claim}","params":{"body":{}},"requestId":"UUID"}
   返回的 ${name} 里有${need}。${name} 为 null 表示没有要写的，可以停下。
2. 按 prompt 写好。
3. 提交：{"module":"psychology","action":"${finish}","params":{"id":"${name}.id","body":${body}},"requestId":"UUID"}
   被拒绝时按提示修改，换新的 requestId 再交。写不了就把 body 换成 {"error":"原因"}。
4. 回到第 1 步，直到 ${name} 为 null。领取后 30 分钟内要提交。`;
  const REMIX_GUIDE = () => guide('二创文案', 'remix', '原文案 narration 和写作要求 prompt', 'studio.remixes.claim', 'studio.remixes.finish', '{"items":[{"title":"","narration":"","caption":""}]}');
  const BOARD_GUIDE = () => guide('分镜', 'task', '完整的写作要求 prompt，文案、规则和示例都在里面', 'studio.boards.claim', 'studio.boards.finish', '{"board":{…prompt 要求的 JSON 对象…}}');
  function copyGuide(dlg, text) {
    $('[data-guide]', dlg).onclick = async (e) => {
      try { await navigator.clipboard.writeText(text()); e.target.textContent = '已复制'; } catch { $('.wf-note', dlg).textContent = '浏览器不让复制，请到“统一 API”页面看说明。'; }
    };
  }

  function remixDialog(chosen) {
    const [s] = chosen, single = chosen.length === 1;
    const dlg = dialog(single ? '二创' : `二创 ${chosen.length} 条`, `<div class="lb-remix"><section><h3>原文案</h3>${single ? `<p class="lb-full">${esc(s.narration)}</p>` : `<ul class="lb-full">${chosen.map((row) => `<li>${esc(row.title)}</li>`).join('')}</ul>`}</section>
      <section><h3>改写要求</h3><label>改写幅度<select name="depth">${options([['same', '换说法：意思和结构不变，逐句重写'], ['angle', '换角度：保留开头钩子和节奏，换例子和场景'], ['topic', '换话题：只借结构，写一个相近的新话题']], 'angle')}</select></label>
      <label>每条写几个版本<select name="count">${options([['1', '1 个'], ['2', '2 个'], ['3', '3 个']], '1')}</select></label>
      <label>补充要求（可不填）<textarea name="note" rows="4" maxlength="600" placeholder="例如：换成女生视角，结尾引导评论"></textarea></label>
      <small>每个版本存成新的英文文案，原文案不动。原声对不上新内容，所以二创用 AI 配音。</small>
      <small>提交后等 AI 从接口领取，Claude、GPT、Gemini 都可以写。要让它们知道怎么做，把说明复制给它们。</small><div><button type="button" data-guide>复制给 AI 的说明</button></div></section></div>`, '提交二创', async (d) => {
      const value = (name) => $(`[name=${name}]`, d).value;
      const done = await api('/remixes', { scriptIds: chosen.map((row) => row.id), depth: value('depth'), count: Number(value('count')), note: value('note') });
      picked.clear();
      return `已提交 ${done.created.length} 条二创，等 AI 领取${done.skipped.length ? `，${done.skipped.length} 条之前已提交` : ''}。写好后，原文案下面会出现“有几条二创”。`;
    });
    copyGuide(dlg, REMIX_GUIDE);
    return dlg;
  }

  function removeTexts(chosen) {
    confirmRemoval(chosen.length > 1 ? `删除 ${chosen.length} 条文案` : '删除文案', `<p>${chosen.length > 1 ? `删除选中的 ${chosen.length} 条文案？` : `删除《${esc(chosen[0].title)}》？`}</p>
      <small>还在排队的出片会取消。已经出好的视频、发布记录和数据都保留。从爆款抓来的文案，以后不会再自动写回来。</small>`, async () => {
      await api('/scripts/remove', { ids: chosen.map((s) => s.id) });
      picked.clear();
      return `已删除 ${chosen.length} 条文案。`;
    });
  }

  async function act(s, name) {
    if (name === 'view') return viewScript(s);
    if (name === 'edit') return editScript(s);
    if (name === 'remix') return remixDialog([s]);
    if (name === 'film') return filmDialog([s]);
    if (name === 'remove') return removeTexts([s]);
    if (name === 'approve') { await approve(s); say('已转为可用。'); }
    if (name === 'listen') { await api(`/scripts/${s.id}/listen`, {}); say('已排队识别。'); }
    await load();
  }

  async function onScripts(event) {
    const box = event.target.closest('[data-pick]'), hit = (name) => event.target.closest(`[data-${name}]`)?.dataset[name];
    if (box) { const id = box.closest('[data-id]').dataset.id; if (box.checked) picked.add(id); else picked.delete(id); return batchBar(); }
    if (event.target.closest('[data-every]')) {
      picked.clear();
      if (event.target.checked) scripts.forEach((s) => picked.add(s.id));
      all('[data-pick]', list).forEach((el) => { el.checked = event.target.checked; });
      return batchBar();
    }
    if (showFamily(event.target)) return;
    if (hit('page')) { setFilter({ page: Number(hit('page')) }); await load(); return tools.scrollIntoView({ block: 'start' }); }
    if (hit('sort')) { setFilter({ sort: hit('sort') === filter.sort ? 'new' : hit('sort') }); return load(); }
    if (hit('do') && !working) await act(scripts.find((row) => row.id === hit('id')), hit('do'));
  }

  // ---- Template library ----
  let ratio = query.get('ratio') === '16:9' ? '16:9' : '9:16';

  /** Every template is listed for both ratios; it can be used in a ratio once that composition is finished. */
  async function loadTemplates() {
    if (watching()) return;
    const wide = ratio === '16:9', name = wide ? '横版' : '竖版';
    const card = (t) => {
      const ok = t.ready && t.ratios.includes(ratio), state = ok ? '可出片' : wide ? '横版待做' : '制作中', url = ok && t.previews[ratio];
      return `<article class="lb-card"><div class="lb-shot">${url ? `<video controls preload="metadata" src="${esc(url)}"></video>` : `<div class="lb-wait">${ok ? `出第一条${name}视频后，这里会显示成片` : state}</div>`}</div>
      <div class="lb-head"><div><h2>${esc(label(t))}</h2><p class="lb-meta">${ok ? `${name} ${ratio} · 原声或 AI 配音` : '做好画面、你确认样片后开放'}</p></div><span class="wf-stage" data-status="${ok ? 'done' : ''}">${state}</span></div>
      <p class="lb-text">${esc(t.description || '')}</p><div class="lb-actions">${ok ? `<a href="/psychology-studio-scripts?template=${esc(t.id)}&amp;ratio=${ratio}">选文案出片 →</a>` : ''}<button type="button" class="lb-danger" data-hide="${esc(t.id)}">删除</button></div></article>`;
    };
    const gone = bank.templates.filter((t) => t.hidden);
    list.innerHTML = `<div class="lb-grid">${bank.templates.filter((t) => !t.hidden).map(card).join('') || '<p class="wf-empty">模板都已删除，可以在下面恢复。</p>'}</div>${!wide && bank.wanted.length ? `<h2 class="lb-section">已确认、等待制作的新画风</h2><div class="lb-grid">${bank.wanted.map((w) => `<article class="lb-card"><h2>${esc(w.name)}</h2><p class="lb-text">${esc(w.reason)}</p><p class="lb-meta">画风要先做出绘制程序，才能用来出片。</p><div class="lb-actions"><button type="button" class="lb-danger" data-drop-style="${esc(w.id)}">删除</button></div></article>`).join('')}</div>` : ''}${gone.length ? `<h2 class="lb-section">已删除的模板</h2><div class="lb-gone">${gone.map((t) => `<p><strong>${esc(label(t))}</strong><button type="button" data-restore="${esc(t.id)}">恢复</button></p>`).join('')}</div>` : ''}`;
  }

  async function onTemplates(event) {
    const hit = (name) => event.target.closest(`[data-${name}]`)?.getAttribute(`data-${name}`), hide = hit('hide'), restore = hit('restore'), style = hit('drop-style');
    if (hide) return confirmRemoval('删除模板', `<p>删除模板“${esc(label(template(hide)))}”？竖版和横版都会移除，不能再选它出片。</p><small>已经排队和出好的视频、发布记录和数据都保留。以后可以在本页底部恢复。</small>`, async () => { await api('/templates/' + hide, { hidden: true }); return '模板已删除，可以在本页底部恢复。'; });
    if (style) return confirmRemoval('删除待制作的画风', `<p>删除“${esc(bank.wanted.find((w) => w.id === style).name)}”？以后抓到同样的画风也不再提醒。</p>`, async () => { await api('/styles/' + style, { decision: 'ignore' }); return '画风已删除。'; });
    if (restore) { await api('/templates/' + restore, { hidden: false }); say('模板已恢复。'); await load(); }
  }

  // ---- Hits monitor ----
  const chosenHits = new Set();
  let day = '', hitsShown = [];

  function hitsBar() {
    const bar = $('#lbBatch');
    bar.hidden = !hitsShown.length;
    bar.innerHTML = `<label><input type="checkbox" data-hits-all> 全选</label>${chosenHits.size ? `<strong>已选 ${chosenHits.size} 条</strong><button type="button" class="lb-danger" data-hits-remove>批量删除</button>` : ''}`;
    const every = $('[data-hits-all]', bar);
    every.checked = hitsShown.length > 0 && chosenHits.size === hitsShown.length;
    every.indeterminate = chosenHits.size > 0 && !every.checked;
  }

  function removeHits(ids) {
    const texts = hitsShown.filter((f) => ids.includes(f.externalId) && f.scriptId).length, one = ids.length === 1 && hitsShown.find((f) => f.externalId === ids[0]);
    confirmRemoval(one ? '删除爆款' : `删除 ${ids.length} 条爆款`, `<p>${one ? `从爆款监控删除《${esc(one.title || one.externalId)}》？` : `从爆款监控删除选中的 ${ids.length} 条？`}以后再抓到也不会写回来。</p>
      ${texts ? `<label class="wf-check"><input type="checkbox" name="scripts">同时删除文案库里的${one ? '这条' : ` ${texts} 条`}文案</label>` : ''}<small>已经出好的视频、发布记录和数据都保留。</small>`, async (dlg) => {
      let removed = 0, scripts = 0;
      for (let i = 0; i < ids.length; i += 50) { const done = await api('/finds/remove', { externalIds: ids.slice(i, i + 50), scripts: Boolean($('[name=scripts]', dlg)?.checked) }); removed += done.removed; scripts += done.scripts; }
      chosenHits.clear();
      return `已删除 ${removed} 条爆款${scripts ? `和 ${scripts} 条文案` : ''}。`;
    });
  }

  async function loadDaily() {
    const from = day ? new Date(day + 'T00:00') : 0, to = new Date(from);
    to.setDate(to.getDate() + 1);
    const data = await api('/finds' + (day ? `?from=${+from}&to=${+to}` : ''));
    if (watching()) return;
    const hits = data.finds.filter((f) => !day || (f.createdAt >= +from && f.createdAt < +to)), names = new Map(data.styles.map((s) => [s.key, s.name]));
    const preview = (f) => (f.mediaUrl ? `<video controls preload="metadata" src="${esc(f.mediaUrl)}"></video>` : '');
    const styles = data.styles.filter((s) => s.decision === 'pending' && !s.ready).map((s) => {
      const hits = data.finds.filter((f) => f.style === s.key), sample = hits.find((f) => f.mediaUrl);
      return `<article class="lb-card" data-style="${esc(s.key)}"><div class="lb-shot">${sample ? preview(sample) : '<div class="lb-wait">还没有上传预览视频，可以看原视频</div>'}</div><h2>${esc(s.name)}</h2><p class="lb-text">${esc(s.reason)}</p>
        <p class="lb-meta">${hits.length} 条爆款用了这个画风：${hits.slice(0, 5).map((f, i) => `<a href="${esc(f.videoUrl)}" target="_blank" rel="noreferrer">视频 ${i + 1}（${number(f.playCount)} 播放）</a>`).join('、')}</p>
        <div class="lb-actions"><button type="button" class="primary-action" data-decide="import">导入模板库</button><button type="button" data-decide="ignore">忽略</button></div></article>`;
    }).join('');
    hitsShown = hits;
    for (const id of chosenHits) if (!hits.some((f) => f.externalId === id)) chosenHits.delete(id);
    list.innerHTML = `<h2 class="lb-section">待确认的新画风 <span class="lb-count" ${data.waiting.styles ? '' : 'hidden'}>${data.waiting.styles}</span></h2>
      ${styles ? `<p class="lb-meta">点“导入模板库”后，这个画风进入待制作。要先做出绘制程序、你确认样片，才能用它出片。</p><div class="lb-grid">${styles}</div>` : '<p class="wf-empty">没有等你确认的新画风。</p>'}
      <h2 class="lb-section">${day ? `${esc(day)} 抓到的爆款` : '抓到的爆款'}（${hits.length}）</h2>
      ${hits.map((f) => `<article class="lb-row" data-script="${esc(f.scriptId)}" data-hit="${esc(f.externalId)}"><div class="lb-head"><input type="checkbox" data-pick-hit aria-label="选择《${esc(f.title || f.externalId)}》" ${chosenHits.has(f.externalId) ? 'checked' : ''}><div><h2>${esc(f.title || f.externalId)}</h2><p class="lb-meta">约 ${f.durationSec} 秒 · ${when(f.createdAt)} 抓到${f.reason ? ` · ${esc(f.reason)}` : ''}</p></div>
        <span class="wf-stage" data-status="${f.template ? 'done' : ''}">${f.template ? `模板 ${esc(label(template(f.template) || { number: '', name: f.template }))}` : f.style ? `新画风 ${esc(names.get(f.style))}` : '只用文案'}</span></div>
        ${stats(f)}
        <div class="lb-actions">${f.scriptId ? '<button type="button" data-read>看文案</button><span class="lb-meta">文案已入库</span>' : '<span class="lb-meta">没有文案</span>'}<button type="button" class="lb-danger" data-remove-hit>删除</button></div></article>`).join('') || '<p class="wf-empty">没有抓到爆款。</p>'}`;
    hitsBar();
    $('#lbLast').textContent = data.lastImportAt ? `上次更新 ${when(data.lastImportAt)}` : '还没有运行过';
  }

  async function onDaily(event) {
    const box = event.target.closest('[data-pick-hit]'), hit = event.target.closest('[data-hit]')?.dataset.hit;
    if (box) { if (box.checked) chosenHits.add(hit); else chosenHits.delete(hit); return hitsBar(); }
    if (event.target.closest('[data-remove-hit]')) return removeHits([hit]);
    const decide = event.target.closest('[data-decide]'), id = event.target.closest('[data-script]')?.dataset.script;
    if (decide) {
      await api('/styles/' + decide.closest('[data-style]').dataset.style, { decision: decide.dataset.decide });
      say(decide.dataset.decide === 'import' ? '已进入待制作，可在“视频模板”里看到。' : '已忽略，以后同样的画风不再提醒。');
    } else if (event.target.closest('[data-read]')) return editScript((await api('/scripts/' + id)).script);
    else return;
    await load();
  }

  // ---- Shared ----
  list.innerHTML = '<p class="wf-empty">正在加载…</p>';
  async function load() {
    clearTimeout(timer);
    let moving = false;
    try {
      if (view === 'templates') { bank = await api('/templates'); await loadTemplates(); }
      else moving = await (view === 'daily' ? loadDaily() : loadScripts());
    } catch (error) { say(error.message, true); }
    timer = setTimeout(load, moving ? 10000 : 60000);
  }

  const heads = {
    daily: ['爆款监控', '每天自动抓心理学爆款。达标的文案直接进文案库，模板库没有的画风由你决定要不要做。'],
    scripts: ['视频文案', '一条文案可以套不同模板，竖版和横版各出一条。用原声还是 AI 配音，每条单独选。'],
    templates: ['视频模板', '同一套模板分竖版和横版，两种画幅分别构图。'],
  };
  [$('#lbTitle').textContent, $('#lbLead').textContent] = heads[view];
  if (view === 'scripts') {
    actions.innerHTML = '<button type="button" class="primary-action" data-new disabled>＋ 新增文案</button>';
    const count = (id) => `<span class="lb-total" data-count="${id}"></span>`;
    tools.innerHTML = `${tabs('文案类型', [['short', '短视频文案' + count('short')], ['long', '长视频文案' + count('long')]], filter.form)}
      <div class="lb-filters"><input type="search" placeholder="搜索标题、文案或账号" aria-label="搜索标题、文案或账号">${Object.entries(FILTERS).map(([key, [name, rows]]) => `<select data-filter="${key}" aria-label="${name}">${options([['', name], ...rows], filter[key])}</select>`).join('')}<button type="button" data-reset hidden>清空筛选</button></div>
      <div class="lb-bar lb-batch" id="lbBatch" hidden></div>`;
    $('[data-new]').onclick = () => editScript();
    let typing;
    tools.addEventListener('change', (e) => { const key = e.target.dataset.filter; if (key) { setFilter({ [key]: e.target.value }); load(); } });
    $('[type=search]', tools).oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => { setFilter({ q: e.target.value.trim() }); load(); }, 300); };
    setFilter({ page: Number(filter.page) || 1 });
    tools.addEventListener('click', async (e) => {
      const tab = e.target.closest('[data-tab]'), batch = e.target.closest('[data-batch]')?.dataset.batch;
      if (tab) { setFilter({ form: tab.dataset.tab }); return load(); }
      if (e.target.closest('[data-reset]')) { setFilter({ ...START, form: filter.form, sort: filter.sort }); return load(); }
      if (!batch || working) return;
      if (batch === 'film') return void filmDialog(scripts.filter((s) => picked.has(s.id))).catch((error) => say(error.message, true));
      if (batch === 'remix') return remixDialog(scripts.filter((s) => picked.has(s.id) && s.narration));
      if (batch === 'remove') return removeTexts(scripts.filter((s) => picked.has(s.id)));
      if (batch === 'clear') { picked.clear(); all('[data-pick]', list).forEach((el) => { el.checked = false; }); batchBar(); }
    });
  }
  if (view === 'templates') {
    tools.innerHTML = tabs('画幅', [['9:16', '竖版'], ['16:9', '横版']], ratio);
    tools.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab) return;
      ratio = tab.dataset.tab;
      all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b === tab)));
      all('video', list).forEach((v) => v.pause());
      loadTemplates();
    });
  }
  if (view === 'daily') {
    tools.innerHTML = '<div class="lb-bar"><label class="lb-meta">只看某天抓到的 <input type="date" aria-label="日期"></label><span id="lbLast" class="lb-meta"></span></div><div class="lb-bar lb-batch" id="lbBatch" hidden></div>';
    $('[type=date]', tools).onchange = (e) => { day = e.target.value; load(); };
    $('#lbBatch').onclick = (e) => {
      if (e.target.closest('[data-hits-remove]')) return removeHits([...chosenHits]);
      if (!e.target.closest('[data-hits-all]')) return;
      const on = chosenHits.size < hitsShown.length;
      chosenHits.clear();
      if (on) hitsShown.forEach((f) => chosenHits.add(f.externalId));
      all('[data-pick-hit]', list).forEach((el) => { el.checked = on; });
      hitsBar();
    };
  }
  list.addEventListener('click', (event) => { (view === 'daily' ? onDaily : view === 'scripts' ? onScripts : onTemplates)(event)?.catch?.((error) => say(error.message, true)); });
  (view === 'templates' ? Promise.resolve() : api('/templates').then((data) => { bank = data; $('[data-new]')?.removeAttribute('disabled');
    const fit = $('[data-filter=template]', tools);
    if (fit) { fit.innerHTML = options([['', '适合模板'], ...FILTERS.template[1], ...bank.templates.map((t) => [t.id, label(t)])], filter.template); } }).catch((error) => say(error.message, true))).then(load);
})();
