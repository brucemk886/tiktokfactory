// The psychology factory on one page shell: the hits monitor, the copy library and the template library.
(function () {
  const API = '/api/psychology-studio/library';
  const view = ['templates', 'films'].find((name) => location.pathname.includes(name)) || 'scripts';
  const $ = (q, el = document) => el.querySelector(q);
  const all = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#lbList'), tools = $('#lbTools'), actions = $('#lbActions'), status = $('#lbStatus');
  const query = new URLSearchParams(location.search);
  /** Films use the original sound in one of the styles. The old templates, remixes and AI voices stay out of sight until this
   * browser opens a page with ?old=1; ?old=0 puts them away again. */
  if (query.has('old')) { localStorage.setItem('studio-old', query.get('old')); query.delete('old'); }
  const OLD = localStorage.getItem('studio-old') === '1';
  let bank = { templates: [], styles: [], wanted: [], voices: [] }, timer, working = false;

  async function api(path, body, method = body ? 'POST' : 'GET') {
    const res = await fetch(API + path, { credentials: 'same-origin', method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
    return data;
  }
  /** Shows a message, with a link to the film records when films were ordered. */
  function say(message, error = false, ordered = false) {
    status.hidden = !message; status.textContent = message; status.classList.toggle('is-error', error);
    if (ordered && view !== 'films') status.insertAdjacentHTML('beforeend', ' <a href="/psychology-studio-films">看出片进度 →</a>');
  }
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
  const styled = (id) => bank.styles.find((s) => s.id === id);
  const label = (t) => (t.number ? `${t.number} · ${t.name}` : t.name);
  const labelOf = (id) => { const t = template(id) || styled(id); return t ? label(t) : id; };
  const TIERS = { main: '主力', trial: '小量试', paused: '先停用' };
  /** The best styles by the plays of comparable hits come first. */
  const ranked = (rows) => [...rows].sort((a, b) => a.rank - b.rank);
  const ready = () => ranked(bank.templates.filter((t) => t.ready));
  const watching = () => all('video').some((v) => !v.paused && !v.muted) || Boolean($('dialog[open]'));

  /** Shows the list. Automatic refreshes come every 10 to 60 seconds; an unchanged list is left alone. */
  let shown = '';
  const paint = (html) => { if (html !== shown) list.innerHTML = shown = html; };
  /** A video in a list: its small cover, which opens the video in a new tab. The video itself is never loaded here. */
  const cover = (href, picture, text) => `<a class="lb-cover" href="${esc(href)}" target="_blank" rel="noreferrer" title="${text}" aria-label="${text}">${picture ? `<img src="${esc(picture)}" alt="" loading="lazy">` : ''}<span aria-hidden="true">▶</span></a>`;
  /** An original opens on TikTok, or as our copy when its link is unknown. */
  const original = (link, media, picture) => cover(link || media, picture, link ? '去 TikTok 看原视频' : '播放原视频');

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
      try { const done = await action(dlg, note); dlg.close(); if (done?.ordered) say(done.ordered, false, true); else say(done || ''); await load(); }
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
  let selectedPlan = '', lastForm = 'short';
  const scriptTab = () => OLD && filter.form === 'plans' ? 'plans' : filter.sort === 'priority' ? 'priority' : filter.form;
  const PAGE = 20, SORT = { plays: '播放', daily: '日均播放', likes: '点赞', comments: '评论', shares: '分享', published: '发布时间', found: '抓取时间' };
  const FILTERS = {
    days: ['发布时间', [['3', '近 3 天'], ['7', '近 7 天'], ['30', '近 30 天']]],
    foundDays: ['抓取时间', [['1', '近 24 小时'], ['3', '近 3 天'], ['7', '近 7 天']]],
    plays: ['播放量', [['1000000', '100 万以上'], ['2000000', '200 万以上'], ['3000000', '300 万以上'], ['5000000', '500 万以上']]],
    template: ['适合模板', [['none', '还没归类']]],
    length: ['时长', [['short', '1 分钟内'], ['medium', '1–2 分钟'], ['long', '2 分钟以上']]],
    language: ['语言', []],
    film: ['出片情况', [['none', '还没出片'], ['busy', '正在出片'], ['done', '已出片']]],
    origin: ['来源', [['hit', '每天抓的爆款'], ['remix', '二创'], ['own', '自己新增']]],
  };
  if (!OLD) delete FILTERS.template;
  const LANGUAGES = { en: '英语', es: '西班牙语', pt: '葡萄牙语', fr: '法语', de: '德语', zh: '中文' }, language = (id) => LANGUAGES[id] || id;
  const START = { form: 'short', sort: 'plays', q: '', remixOf: '', page: 1, ...Object.fromEntries(Object.keys(FILTERS).map((key) => [key, ''])) };
  const silent = () => filter.form === 'silent';
  let hits = [], scripts = [], renders = [], pc = { online: false, writers: [] }, total = 0, filter = Object.fromEntries(Object.entries(START).map(([key, value]) => [key, query.get(view === 'scripts' && key === 'template' ? 'fit' : key) || value]));
  if (!OLD && filter.form === 'plans') filter.form = START.form;

  /** Changes the filters, shows them in the controls and keeps them in the address, so a reload or a link opens the same list. */
  function setFilter(change) {
    filter = { ...filter, page: 1, ...change };
    picked.clear();
    all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === scriptTab())));
    all('[data-filter]', tools).forEach((el) => { el.value = filter[el.dataset.filter]; el.classList.toggle('is-on', Boolean(filter[el.dataset.filter])); });
    if (document.activeElement !== $('[type=search]', tools)) $('[type=search]', tools).value = filter.q;
    const plans = scriptTab() === 'plans';
    if (['short', 'long'].includes(filter.form)) lastForm = filter.form;
    $('[data-new]').hidden = plans;
    $('#lbHits').hidden = plans;
    $('#lbBatch').hidden = true;
    $('[data-context]', tools).innerHTML = [
      scriptTab() === 'priority' ? `推荐${filter.form === 'long' ? '长' : '短'}视频 · 按日均播放和互动加权排序` : '',
      selectedPlan && !plans && !silent() ? `已选方案 · ${esc(selectedPlan)} <button type="button" data-clear-plan>取消套用</button>` : '',
    ].filter(Boolean).join('　');
    $('[data-reset]', tools).hidden = !(filter.sort === 'priority' || filter.q || filter.remixOf || Object.keys(FILTERS).some((key) => filter[key]));
    $('.lb-filters', tools).hidden = silent() || plans;
    const address = new URLSearchParams(query);
    for (const [key, value] of Object.entries(filter)) { const name = key === 'template' ? 'fit' : key; if (String(value) === String(START[key])) address.delete(name); else address.set(name, value); }
    history.replaceState(null, '', location.pathname + (String(address) ? '?' + address : ''));
  }

  function editScript(s) {
    const audio = s?.audio || { mode: OLD ? 'tts' : 'original', voice: 'am_michael', speed: 1 };
    const dlg = dialog(s ? '修改文案' : '新增文案', `${s?.source ? stats(s.source) : ''}
      <label>标题<input name="title" maxlength="120" value="${esc(s?.title)}" placeholder="不填会用文案开头"></label>
      <div class="wf-grid"><label>配音方式<select name="mode">${options([['tts', 'AI 配音（免费）'], ['original', '用原声']], audio.mode)}</select></label>
      <label data-tts>音色<select name="voice">${options(voices(), audio.voice)}</select></label>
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

  /** Queues films. Missing storyboards are written now, one by one, or wait for an AI (`wait`). `orders` is [{ script, ratios }], `order` holds template, look and sound. */
  async function film(orders, wait) {
    const items = [], failed = [];
    working = true;
    for (const [i, { script: s, ratios, order }] of orders.entries()) {
      const board = s.boards.find((b) => b.template === order.template);
      try {
        if (s.status !== 'ready') throw new Error('还是草稿');
        if (!wait && (!board || board.problem)) { say(`正在准备画面 ${i + 1}/${orders.length}：${s.title}`); await api(`/scripts/${s.id}/boards/${order.template}/generate`, order.audio ? { audio: order.audio } : {}); }
        items.push({ scriptId: s.id, ratios, ...order });
      } catch (error) { failed.push(`《${s.title}》${error.message}`); }
    }
    let done = { created: [], skipped: [], waiting: [] };
    try { if (items.length) done = await api('/renders', { items, ...(wait ? { boards: 'wait' } : {}) }); } catch (error) { failed.push(error.message); }
    working = false;
    picked.clear();
    await load();
    say([done.created.length ? `已排队 ${done.created.length} 条视频。` : '', done.waiting.length ? `${done.waiting.length} 条文案已发给电脑上的 AI 写画面，写好后自动出片。` : '', done.skipped.length ? `${done.skipped.length} 条已经在排队。` : '', failed.join('；')].filter(Boolean).join(' '), failed.length > 0, done.created.length + done.waiting.length + done.skipped.length > 0);
  }

  /** A text with its remixes: the original first, then the remixes from new to old. */
  async function versionsOf(s) {
    const root = s.remixOf?.id || s.id;
    const [source, made] = await Promise.all([root === s.id ? s : api('/scripts/' + root).then((data) => data.script, () => null), api(`/scripts?pageSize=50&remixOf=${root}`)]);
    return [...(source ? [source] : []), ...made.scripts];
  }

  const DEPTHS = [['same', '换说法：意思和结构不变，逐句重写'], ['angle', '换角度：保留开头钩子和节奏，换例子和场景'], ['topic', '换话题：只借结构，写一个相近的新话题']];
  const voices = () => bank.voices.map((v) => [v.id, `${v.name} · ${v.gender === 'male' ? '男' : '女'} · ${v.language === 'en-gb' ? '英音' : '美音'}`]);

  /** What keeps a text from being filmed as it is set now: [state, a few words, why, [action, its label]]. */
  function blocker(s) {
    const is = (state, text, why, action) => ({ state, text, why, action });
    if (!OLD && s.audio.mode !== 'original') return is('failed', '没用原声', '这条设成了 AI 配音，要改成用原声才能出片', ['edit', '改用原声']);
    if (!s.problem) return null;
    if (s.audio.mode === 'original' && !s.mediaId) return is('failed', '没有原视频', '没有原视频文件，要先上传', ['edit', '上传原视频']);
    if (s.audio.mode === 'original' && !s.hasWords) {
      if (s.listenState === 'running') return is('busy', '正在识别原声', '正在识别原声，识别完就能出片');
      // Hits are listened to before they arrive, so no words means that nobody speaks.
      if (s.listenState === '没有听到人声' || (!s.listenState && s.source)) return is('failed', '没有旁白', '原视频没有人说话，不能用原音频出片', OLD && s.narration && s.language === 'en' ? ['film', '用 AI 配音出片'] : null);
      return is('failed', s.listenState ? '原声没识别成' : '没识别原声', s.listenState ? `原声没有识别成功：${s.listenState}` : '还没有识别原声', ['listen', s.listenState ? '重新识别' : '识别原声']);
    }
    if (!s.narration) return is('failed', '没有文案', '还没有文案', ['edit', '填写文案']);
    return is('failed', '配音只支持英文', 'AI 配音只支持英文，可以改用原声，或者二创成英文', ['edit', '改用原声']);
  }

  /** Why a text cannot be filmed with a kind of sound, or ''. */
  const SOUNDS = {
    original: (v) => (!v ? '原文案已删除' : v.status !== 'ready' ? '还是草稿' : !v.mediaId ? '没有原视频文件，要先在“修改”里上传' : v.audio.mode !== 'original' ? '这条设成了 AI 配音，要先在“修改”里改成用原声' : blocker(v) ? blocker(v).why : ''),
    tts: (v) => (!v ? '原文案已删除' : v.status !== 'ready' ? '还是草稿' : !v.narration ? '还没有文案' : v.language !== 'en' ? 'AI 配音只支持英文，可以用二创写成英文' : ''),
    remix: (v) => (!v ? '原文案已删除' : v.narration ? '' : '还没有文案'),
  };

  /** The original soundtrack is the default. Another sound is only used when it is chosen here. */
  async function filmDialog(chosen) {
    if (!ready().length) return say('暂无可用模板，请先在视频模板页启用模板。', true);
    // One entry per original text, also when several of its remixes were picked.
    const families = [...new Map((await Promise.all(chosen.map(async (s) => ({ s, versions: await versionsOf(s) })))).map((f) => [f.s.remixOf?.id || f.s.id, f])).values()]
      .map(({ s, versions }) => ({ s, source: versions.find((v) => !v.remixOf), remixes: versions.filter((v) => v.remixOf && !SOUNDS.tts(v)) }));
    const [s] = chosen, single = families.length === 1, [{ remixes }] = families;
    const current = [query.get('template'), single && template(s.templateHint)?.tier !== 'paused' && s.templateHint, single && s.boards[0]?.template].find((id) => template(id)?.ready);
    const wide = query.has('ratio') ? query.get('ratio') === '16:9' : filter.form === 'long';
    const ratioBoxes = [['9:16', '竖版 9:16（TikTok）', !wide], ['16:9', '横版 16:9（YouTube）', wide]].map(([id, text, on]) => `<label class="wf-check"><input type="checkbox" name="ratio" value="${id}" ${on ? 'checked' : ''}>${text}</label>`).join('');
    const blocked = Object.fromEntries(Object.entries(SOUNDS).map(([kind, why]) => [kind, families.map((f) => ({ f, title: (f.source || f.s).title, why: kind === 'remix' && f.remixes.length ? '' : why(f.source) })).filter((row) => row.why)]));
    const open = (kind) => blocked[kind].length < families.length;
    const start = single && s.remixOf ? 'remix' : open('original') ? 'original' : '';
    const sounds = [['original', '原音频', '原视频的声音和文案'], ['tts', '重新配音', '文案不变，换成 AI 英文配音'], ['remix', '二创 + 新配音', '用改写的新文案，配 AI 英文配音']].map(([kind, name, hint]) => {
      const rows = blocked[kind], why = !rows.length ? '' : single ? rows[0].why : `${rows.length} 条用不了，会跳过：${rows.slice(0, 3).map((row) => `《${row.title}》${row.why}`).join('；')}${rows.length > 3 ? '…' : ''}`;
      return `<label class="lb-sound"><input type="radio" name="sound" value="${kind}" ${open(kind) ? '' : 'disabled'} ${start === kind ? 'checked' : ''}><span><strong>${name}</strong><small>${hint}</small>${why ? `<small class="lb-why">${esc(why)}</small>` : ''}</span></label>`;
    }).join('');
    const texts = single ? [...remixes.map((v) => [v.id, `用已有的：${v.title}`]), ['new', '现在写一条新的']] : [['auto', '有二创用最新的，没有就现在写'], ['new', '每条都写新的']];
    const writers = [['wait', '发给我电脑上的 AI 写（用已登录的 GPT、Claude，不用 KIE）'], ...(bank.aiConfigured ? [['now', '工厂马上写（用 KIE 额度，每条约 1 分钟）']] : [])];
    const plans = (await api('/presets')).presets;
    if (query.get('template') && !template(query.get('template'))?.ready) {
      if (!confirm('链接指定的模板当前不可用。要改选其他模板吗？')) return;
    }
    const dlg = dialog(`出片 ${families.length} 条`, `<div class="lb-actions"><select aria-label="出片方案" data-plan></select>
      <button type="button" data-save-plan>保存为方案</button><button type="button" data-drop-plan>删除方案</button></div>
      <small data-feedback role="status"></small>
      <label>模板<select name="template">${options(ready().map((t) => [t.id, `${label(t)}（${TIERS[t.tier]}）`]), current)}</select></label>
      <details><summary>按比例分配多个模板</summary><small>默认只用上方模板。填写权重后按下表分配，角色自动轮换。0 表示不参与。</small>
      ${ready().map((t) => `<label>${esc(label(t))}<input type="number" min="0" max="99" value="0" data-weight="${esc(t.id)}"></label>`).join('')}</details>
      <label data-looks>角色<select name="look"></select></label>
      <div class="lb-orders"><span>画幅</span><div class="lb-ratios">${ratioBoxes}</div></div>
      <div class="lb-orders"><span>声音</span><div class="lb-sounds">${sounds}</div></div>
      <div class="lb-choices" data-voiced><label data-remix>用哪条新文案<select name="text">${options(texts, single && s.remixOf && remixes.some((v) => v.id === s.id) ? s.id : texts[0][0])}</select></label>
      <label data-new>改写幅度<select name="depth">${options(DEPTHS, 'angle')}</select></label>
      <label>音色<select name="voice">${options([['', '按文案的设置'], ...voices()], '')}</select></label></div>
      <small data-new>点“开始”后，电脑上的 AI 先写新文案，再写画面、配音、出片，中间不用你操作。</small>
      <label data-writer>新文案的画面由谁写<select name="writer">${options(writers, localStorage.getItem('lb-film-writer') || 'wait')}</select></label>
      <small data-now>写的时候不要关闭页面。已经写过画面的文案会直接出片。</small>
      <div data-wait><small>点“开始”就行：电脑自动领取，一个 AI 写不了就换下一个，写好后自动出片，页面可以关闭。已经写过画面的文案会直接出片。</small> <small data-pc>${esc(pcNote())}</small> <small>想让别处的 AI 来写，也可以把说明复制给它。</small> <button type="button" data-guide>复制给 AI 的说明</button></div>`, '开始', async (d) => {
      const value = (name) => $(`[name=${name}]`, d).value, ratios = all('[name=ratio]:checked', d).map((el) => el.value), kind = $('[name=sound]:checked', d)?.value;
      if (!ratios.length) throw new Error('请至少选一种画幅');
      if (!kind) throw new Error('请选择声音');
      const usable = families.filter((f) => !blocked[kind].some((row) => row.f === f)), orders = [], fresh = [];
      for (const f of usable) {
        const script = kind !== 'remix' ? f.source : value('text') === 'new' ? null : single ? f.remixes.find((v) => v.id === value('text')) : f.remixes[0];
        if (script) orders.push({ script, ratios }); else fresh.push(f.source);
      }
      if (fresh.some((v) => !v)) throw new Error('原文案已删除，不能再写新的二创');
      const sound = kind === 'original' ? {} : { audio: 'tts', ...(value('voice') ? { voice: value('voice') } : {}) };
      const weights = distribution(), pool = Object.entries(weights).map(([id, weight]) => ({ id, weight, credit: 0 }));
      const sum = pool.reduce((n, t) => n + t.weight, 0);
      if (pool.some((t) => !ratios.every((r) => template(t.id).ratios.includes(r)))) throw new Error('参与分配的模板必须支持所选画幅');
      const next = () => {
        if (!sum) return { template: value('template'), ...(value('look') ? { look: value('look') } : {}), ...sound };
        pool.forEach((t) => { t.credit += t.weight; });
        const t = pool.reduce((a, b) => a.credit >= b.credit ? a : b);
        t.credit -= sum;
        return { template: t.id, ...sound };
      };
      const groups = new Map(), totals = new Map();
      function assign() {
        const order = next();
        totals.set(order.template, (totals.get(order.template) || 0) + ratios.length);
        return order;
      }
      for (const item of orders) item.order = assign();
      for (const script of fresh) {
        const order = assign();
        if (!groups.has(order.template)) groups.set(order.template, { order, ids: [] });
        groups.get(order.template).ids.push(script.id);
      }
      const { matches } = await api('/preflight', { ids: usable.map((f) => f.source?.id || f.s.id).concat(orders.map((o) => o.script.id)) });
      const seen = new Set(), warnings = [];
      for (const { script, order } of orders) {
        const prior = matches.filter((m) => m.id === script.id);
        const key = (script.narration || script.id).toLowerCase().replace(/[\s\p{P}]+/gu, '');
        const same = prior.some((m) => m.reason === 'same' && m.template === order.template && ratios.includes(m.ratio));
        const why = seen.has(key) ? '本批文案重复' : same ? '相同模板和画幅已有任务或成片' : prior.some((m) => m.reason === 'opening') ? '开头 80 个字符与历史文案相同' : prior.length ? '已有其他版本' : '';
        if (why) warnings.push(script.title + ' · ' + why + (prior.some((m) => m.published) ? '（已有发布记录）' : ''));
        seen.add(key);
      }
      for (const script of fresh) {
        const key = (script.narration || script.id).toLowerCase().replace(/[\s\p{P}]+/gu, '');
        if (seen.has(key)) warnings.push(script.title + ' · 本批原文重复');
        else if (matches.some((m) => m.id === script.id)) warnings.push(script.title + ' · 原文已有制作记录或相同开头，本次新写二创');
        seen.add(key);
      }
      const summary = [...totals].map(([id,n]) => label(template(id)) + ' × ' + n).join('、');
      if ((warnings.length || !single) && !confirm([`预计提交 ${usable.length * ratios.length} 条视频，跳过 ${blocked[kind].length} 条文案`, summary,
        ...(warnings.length ? [`发现 ${warnings.length} 条需核对的文案`, ...warnings] : []), '确认继续制作？'].join('\n'))) throw new Error('已取消，可以调整设置');
      const wait = value('writer') === 'wait', depth = value('depth');
      let sent = 0;
      for (const { ids, order } of groups.values()) {
        try { await api('/remixes', { scriptIds: ids, depth, count: 1, film: { ...order, ratios } }); sent += ids.length; }
        catch (error) { throw new Error(`已提交 ${sent} 条二创，请核对出片记录再重试。${error.message}`); }
      }
      if (orders.length) film(orders, wait); else picked.clear();
      return { ordered: fresh.length ? `${fresh.length} 条已发给电脑上的 AI 写新文案，写好后自动出片。` : '已开始。' };
    });
    const sync = () => {
      const kind = $('[name=sound]:checked', dlg)?.value, text = $('[name=text]', dlg).value, fresh = kind === 'remix' && (text === 'new' || (text === 'auto' && families.some((f) => !f.remixes.length)));
      const only = kind === 'remix' && (text === 'new' || (text === 'auto' && families.every((f) => !f.remixes.length))), wait = only || $('[name=writer]', dlg).value === 'wait';
      const show = (name, on) => all(`[data-${name}]`, dlg).forEach((el) => { el.hidden = !on; });
      show('voiced', kind === 'tts' || kind === 'remix'); show('remix', kind === 'remix'); show('new', fresh); show('writer', !only); show('now', !wait); show('wait', wait);
    };
    all('[name=sound],[name=text],[name=writer]', dlg).forEach((el) => { el.onchange = sync; }); sync();
    $('[name=writer]', dlg).addEventListener('change', (e) => localStorage.setItem('lb-film-writer', e.target.value)); // Only a choice made by hand is remembered.
    const cast = () => {
      const { casts = [], ratios = [] } = template($('[name=template]', dlg).value) || {};
      all('[name=ratio]', dlg).forEach((el) => { el.disabled = !ratios.includes(el.value); if (el.disabled) el.checked = false; el.parentElement.title = el.disabled ? '这个模板没有这种画幅' : ''; });
      $('[data-looks]', dlg).hidden = !casts.length;
      $('[name=look]', dlg).innerHTML = options([['', '自动轮换，选最久没用过的一套'], ...casts.map((look) => [look.id, look.name])], '');
    };
    $('[name=template]', dlg).onchange = cast; cast();
    const plan = $('[data-plan]', dlg), feedback = $('[data-feedback]', dlg), weights = all('[data-weight]', dlg);
    const field = (key) => $(`[name="${key}"]`, dlg);
    const distribution = () => Object.fromEntries(weights.filter((el) => {
      if (!el.checkValidity()) throw new Error('权重请填 0 到 99 的整数');
      return +el.value > 0;
    }).map((el) => [el.dataset.weight, +el.value]));
    function showWeights() {
      const active = weights.filter((el) => +el.value > 0).length;
      $('summary', dlg).textContent = active ? `正在按权重分配 ${active} 个模板 · 自动轮换角色` : '按比例分配多个模板';
      field('look').disabled = active > 0;
      field('template').disabled = active > 0;
      const available = active ? weights.filter((el) => +el.value > 0).map((el) => template(el.dataset.weight)) : [template(field('template').value)];
      all('[name=ratio]', dlg).forEach((el) => {
        el.disabled = !available.every((t) => t.ratios.includes(el.value));
        if (el.disabled) el.checked = false;
      });
    }
    weights.forEach((el) => { el.oninput = showWeights; });
    const refresh = (name = '') => {
      plan.innerHTML = options([['', '套用出片方案…'], ...plans.map((p) => [p.name, p.name])], name);
      $('[data-drop-plan]', dlg).disabled = !name;
    };
    refresh();
    const fields = ['template','look','depth','voice','writer'];
    $('[data-save-plan]', dlg).onclick = async () => {
      try {
        const settings = Object.fromEntries(fields.map((key) => [key, field(key).value]));
        settings.ratios = all('[name=ratio]:checked', dlg).map((el) => el.value);
        settings.sound = $('[name=sound]:checked', dlg)?.value;
        settings.weights = distribution();
        settings.fresh = field('text').value === 'new';
        if (Object.keys(settings.weights).some((id) => !settings.ratios.every((r) => template(id).ratios.includes(r)))) throw new Error('参与分配的模板必须支持所选画幅');
        if (!settings.sound || !settings.ratios.length) throw new Error('请先选择声音和画幅');
        const name = prompt('方案名称（最多 40 个字符）', plan.value)?.trim();
        if (!name) return;
        const index = plans.findIndex((p) => p.name === name);
        if (index >= 0 && !confirm('覆盖已有方案？')) return;
        await api('/presets', { name, settings });
        plans[index < 0 ? plans.length : index] = { name, settings };
        refresh(name); feedback.textContent = '已保存到当前账号。';
      } catch (error) { feedback.textContent = error.message; }
    };
    $('[data-drop-plan]', dlg).onclick = async () => {
      const name = plan.value;
      if (!name || !confirm('删除方案「' + name + '」？')) return;
      try {
        await api('/presets', { name, remove: true });
        plans.splice(plans.findIndex((p) => p.name === name), 1); refresh(); feedback.textContent = '方案已删除。';
      } catch (error) { feedback.textContent = error.message; }
    };
    plan.onchange = () => {
      $('[data-drop-plan]', dlg).disabled = !plan.value;
      if (!plan.value) return;
      const saved = plans.find((p) => p.name === plan.value).settings;
      const radio = all('[name=sound]', dlg).find((el) => el.value === saved.sound && !el.disabled);
      const t = template(saved.template);
      if (!radio || !t?.ready || Object.keys(saved.weights || {}).some((id) => !template(id)?.ready)
        || (!Object.keys(saved.weights || {}).length && !saved.ratios.every((r) => t.ratios.includes(r))) || (saved.look && !t.casts.some((c) => c.id === saved.look))
        || fields.slice(2).some((key) => ![...field(key).options].some((o) => o.value === saved[key]))) {
        feedback.textContent = '方案未应用。请检查模板、角色、配音和写作方式是否可用。'; return;
      }
      field('template').value = saved.template; cast();
      fields.slice(1).forEach((key) => { field(key).value = saved[key]; });
      weights.forEach((el) => { el.value = saved.weights?.[el.dataset.weight] || 0; });
      all('[name=ratio]', dlg).forEach((el) => { el.checked = saved.ratios.includes(el.value); });
      showWeights(); radio.checked = true;
      field('text').selectedIndex = saved.fresh ? field('text').options.length - 1 : 0;
      sync(); feedback.textContent = '已套用方案，请核对设置。';
    };
    if (selectedPlan) {
      plan.value = selectedPlan;
      if (plan.value) plan.onchange();
      else { selectedPlan = ''; feedback.textContent = '方案已删除，请重新选择。'; }
    }
    copyGuide(dlg, BOARD_GUIDE);
  }

  function filmFigure(r) {
    const busy = ['queued', 'running'].includes(r.status), name = template(r.templateId)?.name || r.templateId;
    return `<figure class="${r.ratio === '16:9' ? 'is-wide' : ''}">${r.previewUrl ? cover(r.previewUrl, '', '播放成片')
      : `<div class="lb-wait">${busy ? `${r.status === 'queued' ? '排队中' : `出片中 ${r.percent}%`}<br>${esc(r.message)}` : `${r.status === 'cancelled' ? '已取消' : '出片失败'}<br>${esc((r.error || r.message).split('\n')[0].slice(0, 90))}`}</div>`}
      <figcaption>${esc(name)} · ${r.ratio === '16:9' ? '横版' : '竖版'}${r.publishLinks && r.review === 'approved' ? ` · <a href="${esc(r.ratio === '16:9' ? r.publishLinks.youtube : r.publishLinks.tiktokNormal)}">去发布</a>` : r.previewUrl ? ' · <a href="/psychology-studio-films?state=done">查看审核</a>' : ''}</figcaption></figure>`;
  }

  const filmsOf = (s) => renders.filter((r) => r.scriptId === s.id);
  const voice = (s) => (s.audio.mode === 'original' ? '原声' : `AI 配音 ${esc(bank.voices.find((v) => v.id === s.audio.voice)?.name || s.audio.voice)}`);
  const length = (n) => (n >= 60 ? `${Math.floor(n / 60)} 分 ${n % 60} 秒` : `${n} 秒`);

  /** What the AI programs on the owner's PC can do now. */
  function pcNote() {
    if (!pc.online) return '现在：电脑上的工厂程序没有在线。可以先提交，启动后会自动开始写。';
    return `现在：${pc.writers.map((w) => `${w.name} ${w.ready ? '可用' : w.note}`).join('；')}${pc.writers.some((w) => w.ready) ? '' : '。可以先提交，恢复后会自动开始写'}。`;
  }

  /** One word on where a text stands, newest film first. */
  function stage(s) {
    const [film] = filmsOf(s), task = s.boardTask;
    if (s.status === 'draft') return ['', '草稿'];
    if (film?.status === 'running') return ['busy', `出片中 ${film.percent}%`];
    if (film?.status === 'queued') return ['busy', '排队中'];
    if (task.status === 'waiting') return ['busy', '等 AI 写画面'];
    if (task.status === 'writing') return ['busy', 'AI 在写画面'];
    if (film?.status === 'done') return ['done', '已出片'];
    if (blocker(s)) { const { state, text, action, why } = blocker(s); return [state, text, action, why]; }
    if (task.status === 'failed' && !(film?.createdAt > task.updatedAt)) return ['failed', '画面没写成'];
    if (film?.status === 'failed') return ['failed', '出片失败'];
    return ['ready', '可出片'];
  }

  function mainAction(s) {
    if (!OLD && s.status !== 'draft') return `${s.status === 'ready' && s.audio?.mode === 'original' ? '<button type="button" data-do="plan">给账号</button>' : ''}<button type="button" class="primary-action" data-do="styles" ${s.narration || s.mediaId ? '' : 'disabled'}>出片</button>`;
    return s.status === 'draft' ? '<button type="button" class="primary-action" data-do="approve">转为可用</button>' : `<button type="button" class="primary-action" data-do="film" ${s.narration || s.mediaId ? '' : 'disabled'} title="${esc(s.problem)}">出片</button>`;
  }

  const styleReady = () => bank.styles.some((s) => s.ready);
  const styleAction = (s) => (OLD && styleReady() && s.status === 'ready' ? `<button type="button" data-do="styles" ${s.narration ? '' : 'disabled'}>多画风出片</button>` : '');

  /** Where a text came from and what was written from it. */
  function remixTags(s) {
    const { count, status, message } = s.remixes;
    return (s.remixOf ? `<button type="button" class="is-remix" data-family="${esc(s.remixOf.id)}" title="来自《${esc(s.remixOf.title)}》">二创，来自《${esc(s.remixOf.title)}》</button>` : '')
      + (count ? `<button type="button" class="is-remix" data-remixes="${esc(s.id)}">有 ${count} 条二创</button>` : '')
      + (writing(s) ? `<span class="is-busy">${status === 'writing' ? '二创正在写' : '二创等 AI 写'}</span>` : status === 'failed' ? `<span class="is-failed" title="${esc(message)}">二创没写成</span>` : '');
  }
  const remixAction = (s) => (OLD ? `<button type="button" data-do="remix" ${canRemix(s) ? '' : 'disabled'}>二创</button>` : '');
  const canRemix = (s) => Boolean(s.narration) && !writing(s);
  const writing = (s) => ['waiting', 'writing'].includes(s.remixes.status);

  function scriptRow(s) {
    const [state, text, fix, why] = stage(s), v = s.source, fit = OLD && template(s.templateHint), link = v?.videoUrl || s.sourceUrl;
    return `<tr class="lb-item" data-id="${esc(s.id)}"><td><input type="checkbox" data-pick aria-label="选择《${esc(s.title)}》" ${picked.has(s.id) ? 'checked' : ''}></td>
      <td class="lb-main"><div class="lb-pick"><div class="lb-thumb">${s.mediaUrl || link ? original(link, s.mediaUrl, s.coverUrl) : '<span>无原片</span>'}</div><button type="button" class="lb-open" data-do="view">
        <span class="lb-words"><strong>${esc(s.title)}</strong><span class="lb-excerpt">${esc(s.narration || '（还没有文案）')}</span></span></button></div>
        <p class="lb-tags">${fit ? `<span class="is-fit">${esc(label(fit))}</span>` : ''}<span>${esc(language(s.language))}</span><span>${length(s.seconds)}</span>${v ? `<a href="${esc(v.videoUrl)}" target="_blank" rel="noreferrer">@${esc(v.accountName.replace(/^@/, ''))} ↗</a>` : s.sourceUrl ? `<a href="${esc(s.sourceUrl)}" target="_blank" rel="noreferrer">原视频 ↗</a>` : ''}${remixTags(s)}</p></td>
      ${['playCount', 'dailyPlays', 'likeCount', 'commentCount', 'shareCount'].map((key) => `<td class="lb-num">${v && v[key] !== null ? number(v[key]) : '—'}</td>`).join('')}
      <td class="lb-date">${v ? `${v.publishedAt ? when(v.publishedAt) : '发布时间未知'}<small>${isToday(v.foundAt) ? '<b>新</b>' : ''}${when(v.foundAt).slice(5)} 抓取</small>` : '—'}</td>
      <td class="lb-state"><span class="wf-stage" data-status="${state}" title="${esc(why || '')}">${text}</span>${fix ? `<button type="button" data-do="${fix[0]}">${fix[1]}</button>` : ''}</td>
      <td class="lb-do">${mainAction(s)}${styleAction(s)}${remixAction(s)}<button type="button" class="lb-danger" data-do="remove">删除</button></td></tr>`;
  }

  /** Opens the remixes of a text, or the text that a remix came from. */
  function showFamily(target) {
    const remixes = target.closest('[data-remixes]')?.dataset.remixes, family = target.closest('[data-family]')?.dataset.family;
    if (remixes) { setFilter({ ...START, form: filter.form, sort: filter.sort === 'priority' ? 'plays' : filter.sort, remixOf: remixes }); load(); }
    if (family) api('/scripts/' + family).then(({ script }) => viewScript(script)).catch((error) => say(error.message, true));
    return Boolean(remixes || family);
  }

  function viewScript(s) {
    const films = filmsOf(s).slice(0, 6), [state, text] = stage(s), dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog lb-detail';
    dlg.setAttribute('aria-label', s.title);
    dlg.dataset.id = s.id;
    dlg.innerHTML = `<header><h2>${esc(s.title)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body"><div class="lb-side">${s.mediaUrl ? original(s.source?.videoUrl || s.sourceUrl, s.mediaUrl, s.coverUrl) : '<div class="lb-wait">没有原视频</div>'}</div>
      <div class="lb-info"><p class="lb-tags"><span class="wf-stage" data-status="${state}">${text}</span><span>${esc(language(s.language))}</span><span>${length(s.seconds)}</span><span>${voice(s)}</span>${OLD && s.templateHint ? `<span class="is-fit">适合 ${esc(label(template(s.templateHint)))}</span>` : ''}</p>
      ${s.source ? stats(s.source) + (s.source.reason ? `<p class="lb-meta">推荐理由：${esc(s.source.reason)}</p>` : '') : ''}${blocker(s) ? `<p class="lb-note">${esc(blocker(s).why)}</p>` : ''}${s.boardTask.status === 'failed' ? `<p class="lb-note">上次画面没有写成：${esc(s.boardTask.message)}</p>` : ''}${s.remixOf || s.remixes.count || s.remixes.status ? `<p class="lb-tags">${remixTags(s)}</p>` : ''}${s.remixes.status === 'failed' ? `<p class="lb-note">上次二创没有写成：${esc(s.remixes.message)}</p>` : s.remixes.status === 'done' && s.remixes.message ? `<p class="lb-note">${esc(s.remixes.message)}</p>` : ''}${s.proof.state === 'done' && s.proof.note ? `<p class="lb-meta">AI 校对改了听错的词：${esc(s.proof.note)}</p>` : ''}<h3>完整文案</h3><p class="lb-full">${esc(s.narration || '（还没有文案）')}</p>
      ${films.length ? `<h3>成片</h3><div class="lb-films">${films.map(filmFigure).join('')}</div>` : ''}</div></div>
      <footer><button type="button" class="lb-danger" data-do="remove">删除</button>${s.audio.mode === 'original' && s.mediaId ? `<button type="button" data-do="listen" ${s.listenState === 'running' ? 'disabled' : ''}>重新识别</button>` : ''}<button type="button" data-do="edit">修改</button>${remixAction(s)}${styleAction(s)}${mainAction(s)}</footer>`;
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
    bar.innerHTML = `<strong>本页已选 ${picked.size} 条</strong>${silent() ? '' : !OLD ? '<button type="button" class="primary-action" data-batch="styles">批量出片</button>' : '<button type="button" class="primary-action" data-batch="film">批量出片</button>' + (styleReady() ? '<button type="button" data-batch="styles">多画风出片</button>' : '') + '<button type="button" data-batch="remix">批量二创</button>'}<button type="button" class="lb-danger" data-batch="remove">批量删除</button><button type="button" data-batch="clear">取消选择</button>`;
    const every = $('[data-every]', list);
    if (every) { every.checked = scripts.length > 0 && picked.size === scripts.length; every.indeterminate = picked.size > 0 && picked.size < scripts.length; }
  }

  /** Page numbers around the current page, with the first and the last one. */
  function pager(pages) {
    const near = [...new Set([1, filter.page - 1, filter.page, filter.page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    const go = (n, text, off) => `<button type="button" data-page="${n}" ${off ? 'disabled' : ''} ${n === filter.page && text === n ? 'aria-current="page"' : ''}>${text}</button>`;
    return `<div class="lb-pager"><span>共 ${total} 条，每页 ${PAGE} 条</span><nav aria-label="翻页">${go(filter.page - 1, '上一页', filter.page <= 1)}${near.map((n, i) => (i && n - near[i - 1] > 1 ? '<span>…</span>' : '') + go(n, n)).join('')}${go(filter.page + 1, '下一页', filter.page >= pages)}</nav></div>`;
  }

  /** What the daily run found: when it last ran, and the new styles it asks about. */
  function hitsNote({ lastImportAt, silent: without, waitingStyles }) {
    $('[data-count=silent]', tools).textContent = without;
    $('#lbHits').innerHTML = `${OLD && waitingStyles ? `<a href="/psychology-studio-templates">有 ${waitingStyles} 个新画风等你确认 →</a>` : ''}<span>${lastImportAt ? `爆款上次更新 ${when(lastImportAt)}` : '还没有抓过爆款'}</span>`;
  }

  /** Hits without a text, such as picture posts. They cannot be filmed, only looked at and removed. */
  async function loadSilent() {
    const asked = filter, [data, page] = await Promise.all([api('/finds?only=silent'), api('/scripts?pageSize=1')]);
    if (asked !== filter || watching()) return;
    const pages = Math.max(1, Math.ceil(data.finds.length / PAGE));
    if (filter.page > pages) { setFilter({ page: pages }); return loadSilent(); }
    hits = data.finds.slice((filter.page - 1) * PAGE, filter.page * PAGE); scripts = []; total = data.finds.length;
    for (const id of picked) if (!hits.some((f) => f.externalId === id)) picked.delete(id);
    all('[data-count]', tools).forEach((el) => { el.textContent = page.totals[el.dataset.count]; });
    hitsNote(page.hits);
    const html = hits.length ? `<div class="lb-silent"><p class="lb-meta">这些爆款没有旁白，比如静态图文，所以不能直接出片。</p>${hits.map((f) => `<article class="lb-row" data-hit="${esc(f.externalId)}"><div class="lb-head"><input type="checkbox" data-pick-hit aria-label="选择《${esc(f.title || f.externalId)}》" ${picked.has(f.externalId) ? 'checked' : ''}><div><h2>${esc(f.title || f.externalId)}</h2><p class="lb-meta">${when(f.createdAt)} 抓取${f.reason ? ` · ${esc(f.reason)}` : ''}</p></div><button type="button" class="lb-danger" data-remove-hit>删除</button></div>${stats(f)}</article>`).join('')}${pager(pages)}</div>`
      : '<p class="wf-empty">抓到的爆款都有文案。</p>';
    paint(html);
    batchBar();
  }

  function removeHits(ids) {
    const one = ids.length === 1 && hits.find((f) => f.externalId === ids[0]);
    confirmRemoval(one ? '删除爆款' : `删除 ${ids.length} 条爆款`, `<p>${one ? `删除《${esc(one.title || one.externalId)}》？` : `删除选中的 ${ids.length} 条？`}以后再抓到也不会写回来。</p>`, async () => {
      const { removed } = await api('/finds/remove', { externalIds: ids });
      picked.clear();
      return `已删除 ${removed} 条爆款。`;
    });
  }

  async function loadPlans() {
    const asked = filter, { presets } = await api('/presets');
    if (asked !== filter || watching()) return;
    const sound = { original: '原音频', tts: '重新配音', remix: '二创 + 新配音' };
    const title = (id) => template(id) ? label(template(id)) : id;
    const rows = presets.map(({ name, settings: config }) => {
      const weights = Object.entries(config.weights || {});
      const templates = weights.length ? weights.map(([id, n]) => title(id) + ' × ' + n).join('、') : title(config.template);
      return `<tr><td><strong>${esc(name)}</strong></td><td>${esc(templates)}</td><td>${esc(config.ratios.join('、'))}</td>
        <td>${esc(sound[config.sound])}</td><td><div class="lb-actions"><button type="button" data-use="${esc(name)}">选文案出片</button>
        <button type="button" class="lb-danger" data-discard="${esc(name)}">删除</button></div></td></tr>`;
    });
    paint(`<div class="lb-head"><p class="lb-meta">${rows.length ? '共 ' + rows.length + ' 个方案。' : '还没有保存的方案。'}选好文案后，在出片窗口配置模板、画幅和声音，点击「保存为方案」。</p>
      <button type="button" data-choose>去选文案</button></div>` + (rows.length ? `<div class="lb-table"><table><thead><tr><th>方案名称</th><th>模板与权重</th><th>画幅</th><th>声音</th><th>操作</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : ''));
  }

  async function loadScripts() {
    if (scriptTab() === 'plans') return loadPlans();
    if (silent()) return loadSilent();
    const asked = filter, sent = Object.fromEntries(Object.entries({ ...filter, pageSize: PAGE }).filter(([, value]) => value));
    if (sent.sort === 'new') delete sent.sort;
    const [page, work] = await Promise.all([api('/scripts?' + new URLSearchParams(sent)), api('/renders')]);
    if (asked !== filter) return; // A newer choice is already loading.
    const pages = Math.max(1, Math.ceil(page.total / PAGE));
    if (filter.page > pages) { setFilter({ page: pages }); return loadScripts(); }
    const waiting = work.renders.some((r) => ['queued', 'running'].includes(r.status)) || page.scripts.some((s) => s.listenState === 'running' || writing(s) || ['waiting', 'writing'].includes(s.boardTask.status));
    if (watching()) return waiting;
    scripts = page.scripts; renders = work.renders; pc = work.pcWriters; total = page.total;
    for (const id of picked) if (!scripts.some((s) => s.id === id)) picked.delete(id);
    all('[data-count]', tools).forEach((el) => { el.textContent = page.totals[el.dataset.count]; });
    hitsNote(page.hits);
    const spoken = $('[data-filter=language]', tools);
    if (spoken.options.length !== page.languages.length + 1) spoken.innerHTML = options([['', '语言'], ...page.languages.map((id) => [id, language(id)])], filter.language);
    const sorter = (key) => `<button type="button" data-sort="${key}" ${filter.sort === key ? 'class="is-on"' : ''} ${key === 'daily' ? 'title="播放量除以发布到最近一次更新数据的天数"' : ''}>${SORT[key]}<i aria-hidden="true">${filter.sort === key ? '↓' : '↕'}</i></button>`;
    const head = (...keys) => `<th class="lb-num" ${keys.includes(filter.sort) ? 'aria-sort="descending"' : ''}>${keys.map(sorter).join('<br>')}</th>`;
    const filtered = filter.q || filter.remixOf || Object.keys(FILTERS).some((key) => filter[key]);
    const html = (work.renders.some((r) => ['queued', 'running'].includes(r.status)) && !work.workerStatus.online ? '<p class="lb-note">出片电脑没有在线。任务已排好，电脑上的出片程序启动后会自动开始。</p>' : '')
      + (page.scripts.some((s) => s.boardTask.status === 'waiting' || s.remixes.status === 'waiting') && !(pc.online && pc.writers.some((w) => w.ready)) ? `<p class="lb-note">有文案在等 AI 写。${esc(pcNote())}</p>` : '')
      + (scripts.length ? `<div class="lb-table"><table><thead><tr><th><input type="checkbox" data-every aria-label="选择本页全部"></th><th>文案</th>${['plays', 'daily', 'likes', 'comments', 'shares'].map((key) => head(key)).join('')}${head('published', 'found')}<th>状态</th><th>操作</th></tr></thead><tbody>${scripts.map(scriptRow).join('')}</tbody></table>${pager(pages)}</div>`
        : `<p class="wf-empty">${filtered ? '没有符合条件的文案，可以放宽或清空筛选。' : filter.form === 'long' ? '还没有长视频。可以点“新增文案”添加。' : '还没有短视频。可以新增一条，每天抓到的爆款文案也会自动放进来。'}</p>`);
    paint(html); // Unchanged rows keep their loaded pictures.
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
      <section><h3>改写要求</h3><label>改写幅度<select name="depth">${options(DEPTHS, 'angle')}</select></label>
      <label>每条写几个版本<select name="count">${options([['1', '1 个'], ['2', '2 个'], ['3', '3 个']], '1')}</select></label>
      <label>补充要求（可不填）<textarea name="note" rows="4" maxlength="600" placeholder="例如：换成女生视角，结尾引导评论"></textarea></label>
      <small>每个版本存成新的英文文案，原文案不动。原声对不上新内容，所以二创用 AI 配音。</small>
      <small>提交后由你电脑上已登录的 AI 自动写。${esc(pcNote())}</small><small>想让别处的 AI 来写，也可以把说明复制给它。</small><div><button type="button" data-guide>复制给 AI 的说明</button></div></section></div>`, '提交二创', async (d) => {
      const value = (name) => $(`[name=${name}]`, d).value;
      const done = await api('/remixes', { scriptIds: chosen.map((row) => row.id), depth: value('depth'), count: Number(value('count')), note: value('note') });
      picked.clear();
      return `已提交 ${done.created.length} 条二创，电脑上的 AI 会自动写${done.skipped.length ? `，${done.skipped.length} 条之前已提交` : ''}。写好后，原文案下面会出现“有几条二创”。`;
    });
    copyGuide(dlg, REMIX_GUIDE);
    return dlg;
  }

  /** One film per chosen style, with the sound of the original video and pictures drawn for this text. */
  async function styleDialog(chosen) {
    // A version stands for the text it was written from: only that one has an original sound.
    const ids = [...new Set(chosen.map((s) => s.remixOf?.id || s.id))];
    const [{ channels, drawer, longest }, ...texts] = await Promise.all([api('/channels?scripts=' + ids.join(',')), ...ids.map((id) => chosen.find((s) => s.id === id) || api('/scripts/' + id).then((data) => data.script, () => null))]);
    const usable = channels.filter((c) => c.ready), silent = (s) => (OLD && s ? '' : SOUNDS.original(s)); // With the old ways on, a text can be rewritten and spoken instead.
    const blocked = texts.map((s) => ({ s, why: silent(s) })).filter((row) => row.why), good = texts.filter((s) => !silent(s)), long = good.filter((s) => s.audio.mode === 'original' && s.seconds > longest);
    if (!good.length) return say(blocked.length > 1 ? `选中的 ${blocked.length} 条都还不能出片：${blocked[0].why}${new Set(blocked.map((row) => row.why)).size > 1 ? '等' : ''}。` : `《${blocked[0].s?.title || chosen[0].title}》还不能出片：${blocked[0].why}。`, true);
    const mine = new Set(good.map((s) => s.id)), first = (usable.find((c) => c.id === query.get('template')) || usable[0]).id, name = (s) => `《${esc(s.title)}》`;
    const mute = OLD && good.length === 1 ? SOUNDS.original(good[0]) : '';
    const rows = families(usable, (c) => {
      const made = c.made.filter((id) => mine.has(id)).length;
      return `<div class="lb-style" data-style="${esc(c.id)}"><label class="wf-check"><input type="checkbox" name="style" value="${esc(c.id)}" ${c.id === first ? 'checked' : ''}>${sample(c)}<span><strong>${esc(c.name)}${c.account ? ` · ${esc(c.account)}` : ''}</strong><small>${esc(c.form)}，${esc(c.fit)}</small>
        ${made ? `<small class="lb-why">${good.length === 1 ? '这条文案已经用这套画风出过' : `${made} 条已经用这套画风出过`}</small>` : ''}</span></label>
        ${OLD ? `<label>文案和声音<select name="sound">${options([['original', '原文案 + 原音频'], ['remix', `二创 + ${bank.voices.find((v) => v.id === c.voice)?.name || c.voice} 配音`]], mute ? 'remix' : 'original')}</select></label>` : ''}</div>`;
    });
    const dlg = dialog(good.length > 1 ? `出片 · ${good.length} 条文案` : '出片', `<p class="lb-meta">${good.slice(0, 3).map(name).join('、')}${good.length > 3 ? ' 等' : ''}</p>
      ${blocked.length ? `<p class="lb-note">有 ${blocked.length} 条还不能出片，这次不提交：${blocked.slice(0, 3).map(({ s, why }) => `${s ? name(s) : ''}${esc(why)}`).join('；')}${blocked.length > 3 ? ' 等' : ''}</p>` : ''}
      <div class="lb-orders"><span>用哪套画风</span><div class="lb-styles-pick">${rows}</div></div>
      <p class="lb-note" data-shared></p>
      ${long.length ? `<div class="lb-note">${long.length === 1 ? `${good.length > 1 ? name(long[0]) : '这条'}原声有 ${length(long[0].seconds)}，` : `有 ${long.length} 条原声`}超过 ${longest / 60} 分钟，画的时间和 AI 额度会用得更多。<label class="wf-check"><input type="checkbox" name="long">仍然完整出片</label></div>` : ''}
      <label class="wf-check" data-again><input type="checkbox" name="again">已经出过的也再出一版（重新画画面）</label>
      ${OLD ? '<label>二创的补充要求（可不填）<textarea name="note" rows="2" maxlength="600" placeholder="例如：结尾引导评论"></textarea></label>' : ''}
      <p class="lb-note" data-sum></p><small>声音用对标视频的原声，片长跟原声走。画面由电脑上的 AI 按每句话重新设计，画好并检查后自动出片，页面可以关闭。</small>
      <small>${esc(drawerNote(drawer))}</small>`, '开始出片', async (d) => {
      const picks = all('.lb-style', d).filter((row) => $('[name=style]', row).checked).map((row) => ({ style: row.dataset.style, sound: $('[name=sound]', row)?.value || 'original' }));
      const done = await api('/channels/order', { scriptIds: good.map((s) => s.id), picks, note: $('[name=note]', d)?.value || '', again: $('[name=again]', d).checked, long: Boolean($('[name=long]', d)?.checked) });
      picked.clear();
      const total = done.versions + done.originals, left = [done.long ? `${done.long} 条原声超过 ${longest / 60} 分钟，没有提交。` : '', done.skipped ? `跳过 ${done.skipped} 条已经出过或正在做的。` : ''].join('');
      return total ? { ordered: `已提交 ${total} 条视频。${left}` } : `没有新提交。${left}`;
    });
    const sync = () => {
      const boxes = all('.lb-style', dlg), again = $('[name=again]', dlg).checked, tooLong = new Set($('[name=long]', dlg)?.checked ? [] : long.map((s) => s.id));
      boxes.forEach((row) => { const select = $('[name=sound]', row); if (select) { $('[value=original]', select).disabled = Boolean(mute); select.disabled = !$('[name=style]', row).checked; } });
      const chosenStyles = boxes.filter((row) => $('[name=style]', row).checked).map((row) => ({ ...usable.find((c) => c.id === row.dataset.style), own: ($('[name=sound]', row)?.value || 'original') === 'original' }));
      let made = 0, n = 0;
      for (const c of chosenStyles) for (const { id } of good) { if (c.made.includes(id) && !again) made += 1; else if (!c.own || !tooLong.has(id)) n += 1; }
      const own = chosenStyles.filter((c) => c.own), others = usable.filter((c) => !own.some((o) => o.id === c.id) && c.heard.some((id) => mine.has(id)));
      const shared = own.length > 1 || (own.length && others.length);
      $('[data-shared]', dlg).hidden = !shared;
      $('[data-shared]', dlg).textContent = shared ? `提醒：${others.length ? `“${others.map((c) => c.name).join('”、“')}”已经用过${good.length > 1 ? '其中一些' : '这条'}原声。` : ''}同一条原声发到几个账号，TikTok 可能判成重复内容。不影响出片，你决定。` : '';
      $('[data-again]', dlg).hidden = !usable.some((c) => c.made.some((id) => mine.has(id)));
      $('[data-sum]', dlg).textContent = `将出 ${n} 条视频${made ? `，${made} 条已出过会跳过` : ''}。`;
      $('[data-submit]', dlg).disabled = n < 1;
    };
    dlg.addEventListener('change', sync); sync();
    return dlg;
  }
  const drawerNote = (d) => `现画画面的程序：${!d.online ? '电脑没有在线，可以先提交，启动后自动开始。' : d.ready ? '可用。' : `${d.note || '暂时不可用'}。可以先提交，恢复后自动开始。`}`;

  /** Gives a recording to accounts of the matrix. The owner chooses them; the page says which cannot take it. */
  async function planDialog(s) {
    const today = new Date(), days = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() + i); return [d.toLocaleDateString('sv'), `${['今天', '明天', '后天'][i] || '周' + '日一二三四五六'[d.getDay()]}（${d.getMonth() + 1}月${d.getDate()}日）`]; });
    const dlg = dialog(`给账号 · ${s.title}`, `<label>哪天发<select name="day">${options(days, days[0][0])}</select></label><div class="lb-takers"><small>正在读取…</small></div><small>放进“账号矩阵”的排内容里，画风和角色按账号来。放好后到那里开始出片。</small>`, '放进去', async (d) => {
      const day = $('[name=day]', d).value, ids = all('[name=taker]:checked', d).map((el) => el.value), notes = [];
      if (!ids.length) throw new Error('请至少选一个账号');
      let done = 0;
      for (const id of ids) { try { await api('/matrix/plan', { account: id, day, scriptId: s.id }); done += 1; } catch (error) { notes.push(error.message); } }
      if (!done) throw new Error(notes.join('；'));
      return `已给 ${done} 个账号排上。${notes.join('；')}`;
    });
    const fill = async () => {
      const box = $('.lb-takers', dlg);
      try {
        const { accounts } = await api(`/matrix/takers?script=${s.id}&day=${$('[name=day]', dlg).value}`);
        box.innerHTML = accounts.map((a) => `<label class="wf-check"><input type="checkbox" name="taker" value="${esc(a.id)}" ${a.stop ? 'disabled' : ''}><span><b>${esc(a.name)}</b> ${esc(String(labelOf(a.style) || '').replace(/^\d+ · /, ''))}${a.theme ? ' · ' + esc(a.theme) : ''}<small class="${a.stop || a.note ? 'lb-why' : ''}">${a.stop ? '不能选：' + esc(a.stop) : esc(a.note || `这天已排 ${a.used} 条`)}</small></span></label>`).join('') || '<p>还没有账号，先到“账号矩阵”里添加。</p>';
      } catch (error) { box.textContent = error.message; }
    };
    $('[name=day]', dlg).onchange = fill;
    await fill();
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
    if (name === 'styles') return styleDialog([s]);
    if (name === 'plan') return planDialog(s);
    if (name === 'remove') return removeTexts([s]);
    if (name === 'approve') { await approve(s); say('已转为可用。'); }
    if (name === 'listen') { await api(`/scripts/${s.id}/listen`, {}); say('已排队识别。'); }
    await load();
  }

  async function onScripts(event) {
    const box = event.target.closest('[data-pick]'), hit = (name) => event.target.closest(`[data-${name}]`)?.dataset[name];
    if (filter.form === 'plans') {
      if (hit('discard')) {
        const name = hit('discard');
        if (!confirm('删除方案「' + name + '」？')) return;
        await api('/presets', { name, remove: true });
        if (selectedPlan === name) selectedPlan = '';
        return load();
      }
      if (hit('use') || event.target.closest('[data-choose]')) {
        selectedPlan = hit('use') || '';
        setFilter({ ...START, form: lastForm });
        return load();
      }
      return;
    }
    if (box) { const id = box.closest('[data-id]').dataset.id; if (box.checked) picked.add(id); else picked.delete(id); return batchBar(); }
    if (event.target.closest('[data-every]')) {
      picked.clear();
      if (event.target.checked) scripts.forEach((s) => picked.add(s.id));
      all('[data-pick]', list).forEach((el) => { el.checked = event.target.checked; });
      return batchBar();
    }
    if (event.target.closest('[data-pick-hit]')) { const id = hit('hit'); if (event.target.checked) picked.add(id); else picked.delete(id); return batchBar(); }
    if (event.target.closest('[data-remove-hit]')) return removeHits([hit('hit')]);
    if (showFamily(event.target)) return;
    if (hit('page')) { setFilter({ page: Number(hit('page')) }); await load(); return tools.scrollIntoView({ block: 'start' }); }
    if (hit('sort')) { setFilter({ sort: hit('sort') === filter.sort ? 'new' : hit('sort') }); return load(); }
    if (hit('do') && !working) await act(scripts.find((row) => row.id === hit('id')), hit('do'));
  }

  // ---- Template library ----
  let found = { finds: [], styles: [] };

  /** Styles of new hits that no template covers. The owner decides whether they are made. */
  function newStyles() {
    const rows = found.styles.filter((s) => s.decision === 'pending' && !s.ready);
    if (!rows.length) return '';
    return `<h2 class="lb-section">待确认的新画风 <span class="lb-count">${rows.length}</span></h2><p class="lb-meta">每天抓爆款时发现的、模板库里没有的画风。导入后进入待制作，要先做出绘制程序、你确认样片，才能用它出片。</p><div class="lb-grid lb-styles">${rows.map((s) => {
      const from = found.finds.filter((f) => f.style === s.key), sample = from.find((f) => f.mediaUrl);
      return `<article class="lb-card" data-style="${esc(s.key)}"><div class="lb-shot">${sample ? original(sample.videoUrl, sample.mediaUrl, sample.coverUrl) : '<div class="lb-wait">还没有预览视频，可以看原视频</div>'}</div><h2>${esc(s.name)}</h2><p class="lb-text">${esc(s.reason)}</p>
        ${from.length ? `<p class="lb-meta">${from.length} 条爆款用了这个画风：${from.slice(0, 5).map((f, i) => `<a href="${esc(f.videoUrl)}" target="_blank" rel="noreferrer">视频 ${i + 1}（${number(f.playCount)} 播放）</a>`).join('、')}</p>` : ''}
        <div class="lb-actions"><button type="button" class="primary-action" data-decide="import">导入模板库</button><button type="button" data-decide="ignore">忽略</button></div></article>`;
    }).join('')}</div><h2 class="lb-section">模板</h2>`;
  }

  let ratio = !OLD ? 'styles' : ['16:9', 'styles'].includes(query.get('ratio')) ? query.get('ratio') : '9:16', accounts = [];

  /** A short sample of a style, moving without sound. */
  const sample = (c) => `<video src="/studio-styles/${esc(c.id)}.mp4" poster="/studio-styles/${esc(c.id)}.webp" autoplay muted loop playsinline disablepictureinpicture aria-hidden="true"></video>`;

  /** The styles with a title over each family, such as the stick figures. `card` draws one style. */
  const families = (list, card) => [...new Set(list.map((c) => c.family))].map((family) => {
    const own = list.filter((c) => c.family === family);
    return `${family ? `<h2 class="lb-section">${esc(family)}<small>${own.length} 款</small></h2>` : ''}${own.map(card).join('')}`;
  }).join('');

  function playSample(c) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog lb-player';
    dlg.setAttribute('aria-label', `${c.name}示例视频`);
    dlg.innerHTML = `<header><h2>${esc(c.name)}</h2><button type="button" data-close>关闭</button></header><video src="/studio-styles/${esc(c.id)}.mp4" autoplay loop controls playsinline></video>`;
    document.body.append(dlg);
    $('[data-close]', dlg).onclick = () => dlg.close();
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    dlg.onclose = () => dlg.remove();
    dlg.showModal();
  }

  /** The styles for drawn films. Each belongs to one account and remembers what that account showed. */
  async function loadChannels() {
    const data = await api('/channels');
    if (watching() || ratio !== 'styles') return;
    accounts = data.channels;
    const { drawer } = data, trouble = !drawer.online || !drawer.ready;
    paint(`${trouble ? `<p class="lb-note">${esc(drawerNote(drawer))}</p>` : ''}
      <div class="lb-grid lb-samples">${families(accounts, (c) => `<article class="lb-card" data-channel="${esc(c.id)}"><button type="button" class="lb-sample" data-play aria-label="播放${esc(c.name)}示例，带声音">${sample(c)}<span aria-hidden="true">▶ 听声音</span></button>
        <div class="lb-head"><div><h2>${esc(c.name)}</h2><p class="lb-meta">${esc(c.fit)} · 已出 ${c.films} 条</p></div>${c.ready ? '' : '<span class="wf-stage">制作中</span>'}</div>
        <details><summary>更多</summary><dl class="lb-own"><div><dt>账号备注</dt><dd>${esc(c.account || '没填')} <button type="button" data-channel-edit>修改</button><small>记一下打算发到哪个账号，只给你自己看，可以不填。</small></dd></div>
          <div><dt>防重复记录</dt><dd>${c.used.length ? `${c.used.length} 条片 <button type="button" data-channel-used>查看</button>` : '还没有'}<small>画新片时自动避开最近用过的画面，不用你操作。</small></dd></div>
          ${OLD ? `<div><dt>AI 配音</dt><dd>${esc(voices().find(([id]) => id === c.voice)?.[1] || c.voice)}${c.speed === 1 ? '' : ` · ${c.speed} 倍速`}</dd></div>` : ''}</dl></details></article>`)}</div>`);
  }

  function editChannel(c) {
    dialog(`${c.name} · 账号备注`, `<label>打算发到哪个账号（可不填）<input name="account" maxlength="40" value="${esc(c.account)}" placeholder="例如 @mindfacts"></label>
      <div class="wf-grid" ${OLD ? '' : 'hidden'}><label>固定音色<select name="voice">${options(voices().map(([id, name]) => { const other = accounts.find((row) => row.id !== c.id && row.voice === id); return [id, other ? `${name}（${other.name}在用）` : name]; }), c.voice)}</select></label>
      <label>语速<input name="speed" type="number" min="0.7" max="1.4" step="0.05" value="${c.speed}"></label></div>${OLD ? '<small>每个账号用不同的声音。只影响以后的新视频。</small>' : ''}`, '保存', async (d) => {
      await api('/channels/' + c.id, { account: $('[name=account]', d).value, voice: $('[name=voice]', d).value, speed: Number($('[name=speed]', d).value) });
      return '已保存。';
    });
  }

  function showUsed(c) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog';
    dlg.setAttribute('aria-label', `${c.name}防重复记录`);
    dlg.innerHTML = `<header><h2>${esc(c.name)} · 防重复记录</h2><button type="button" data-close>关闭</button></header><div class="wf-body"><small>下面是最近 20 条片用过的画面。画新片时程序会自动避开，不用你操作。</small>
      ${c.used.map((f) => `<details><summary>${esc(f.title)} · ${when(f.at)}</summary><p class="lb-text">开头：${esc(f.opening)}</p><ol class="lb-visuals">${f.visuals.map((v) => `<li>${esc(v)}</li>`).join('')}</ol></details>`).join('')}</div>`;
    document.body.append(dlg);
    $('[data-close]', dlg).onclick = () => dlg.close();
    dlg.onclose = () => dlg.remove();
    dlg.showModal();
  }

  /** Every template is listed for both ratios; it can be used in a ratio once that composition is finished. */
  async function loadTemplates() {
    if (watching()) return;
    const roles = template(rolesOf);
    tools.hidden = Boolean(roles);
    [$('#lbTitle').textContent, $('#lbLead').textContent] = roles ? [`${label(roles)} · 角色`, '出片时在使用中的角色里自动轮换。停用和修改只影响以后的新视频，已出的片不变。'] : heads.templates;
    if (roles) return showRoles(roles);
    if (ratio === 'styles') return loadChannels();
    const wide = ratio === '16:9', name = wide ? '横版' : '竖版';
    const card = (t) => {
      const built = t.ready || t.disabled, ok = t.ready && t.ratios.includes(ratio), state = t.disabled ? '不可用' : ok ? '可用' : wide ? '横版待做' : '制作中', url = t.previews[ratio];
      return `<article class="lb-card"><div class="lb-shot ${wide ? 'is-wide' : ''}">${url ? cover(url, t.covers?.[ratio], '播放成片') : `<div class="lb-wait">${ok ? `出第一条${name}视频后，这里会显示成片` : state}</div>`}</div>
      <div class="lb-head"><div><h2>${esc(label(t))}</h2><p class="lb-meta"><b class="lb-tier" data-tier="${t.tier}">${TIERS[t.tier]}</b> ${ok ? `${name} ${ratio} · 原声或 AI 配音${t.casts?.length ? ` · ${t.casts.length} 套角色` : ''}` : t.disabled ? '已暂停新出片，已有任务继续执行' : '做好画面、你确认样片后开放'}</p></div><span class="wf-stage" data-status="${ok ? 'done' : ''}">${state}</span></div>
      <p class="lb-text">${esc(t.description || '')}</p><div class="lb-actions">${ok ? `<a href="/psychology-studio-scripts?template=${esc(t.id)}&amp;ratio=${ratio}">选文案出片 →</a>` : ''}${built ? `<button type="button" data-availability="${esc(t.id)}">${t.disabled ? "设为可用" : "设为不可用"}</button>` : ""}${built && t.looks.length ? `<button type="button" data-roles="${esc(t.id)}">管理角色</button>` : ''}<button type="button" class="lb-danger" data-hide="${esc(t.id)}">删除</button></div></article>`;
    };
    const gone = bank.templates.filter((t) => t.hidden);
    paint(`${newStyles()}<div class="lb-grid">${ranked(bank.templates.filter((t) => !t.hidden)).map(card).join('') || '<p class="wf-empty">模板都已删除，可以在下面恢复。</p>'}</div>${!wide && bank.wanted.length ? `<h2 class="lb-section">已确认、等待制作的新画风</h2><div class="lb-grid">${bank.wanted.map((w) => `<article class="lb-card"><h2>${esc(w.name)}</h2><p class="lb-text">${esc(w.reason)}</p><p class="lb-meta">画风要先做出绘制程序，才能用来出片。</p><div class="lb-actions"><button type="button" class="lb-danger" data-drop-style="${esc(w.id)}">删除</button></div></article>`).join('')}</div>` : ''}${gone.length ? `<h2 class="lb-section">已删除的模板</h2><div class="lb-gone">${gone.map((t) => `<p><strong>${esc(label(t))}</strong><button type="button" data-restore="${esc(t.id)}">恢复</button></p>`).join('')}</div>` : ''}`);
  }

  async function onTemplates(event) {
    const hit = (name) => event.target.closest(`[data-${name}]`)?.getAttribute(`data-${name}`), hide = hit('hide'), restore = hit('restore'), style = hit('drop-style'), decide = hit('decide');
    if (rolesOf) return onRoles(hit);
    const own = accounts.find((c) => c.id === hit('channel'));
    if (own && event.target.closest('[data-play]')) return playSample(own);
    if (own && event.target.closest('[data-channel-edit]')) return editChannel(own);
    if (own && event.target.closest('[data-channel-used]')) return showUsed(own);
    const id = hit('availability');
    if (id) {
      const enabled = template(id).disabled, button = event.target.closest('button');
      button.disabled = true;
      try {
        await api('/templates/' + id, { enabled });
        await load();
        say(enabled ? '模板已设为可用。' : '模板已设为不可用，已提交的任务继续执行。');
      } finally { button.disabled = false; }
      return;
    }
    if (hit('roles')) return openRoles(hit('roles'));
    if (decide) {
      await api('/styles/' + hit('style'), { decision: decide });
      say(decide === 'import' ? '已进入待制作，在本页下方可以看到。' : '已忽略，以后同样的画风不再提醒。');
      return load();
    }
    if (hide) return confirmRemoval('删除模板', `<p>删除模板“${esc(label(template(hide)))}”？竖版和横版都会移除，不能再选它出片。</p><small>已经排队和出好的视频、发布记录和数据都保留。以后可以在本页底部恢复。</small>`, async () => { await api('/templates/' + hide, { hidden: true }); return '模板已删除，可以在本页底部恢复。'; });
    if (style) return confirmRemoval('删除待制作的画风', `<p>删除“${esc(bank.wanted.find((w) => w.id === style).name)}”？以后抓到同样的画风也不再提醒。</p>`, async () => { await api('/styles/' + style, { decision: 'ignore' }); return '画风已删除。'; });
    if (restore) { await api('/templates/' + restore, { hidden: false }); say('模板已恢复。'); await load(); }
  }

  // ---- Characters of a template ----
  let rolesOf = query.get('roles') || '';
  const TILE = [180, 270], ACROSS = 20, MOST = 3, sheets = {}, pictures = {};
  const PALETTE = { skin: ['#FFE4D2', '#F6C9A0', '#E0A77C', '#C98E66', '#A9704A', '#8D5A3C', '#5E3B28'], hair: ['#2A2230', '#4A2F2A', '#8A4B32', '#C8613A', '#E3B25A', '#F2E2B8', '#C9CDD6', '#E0709A', '#5B6BB5'],
    other: ['#E5484D', '#F28C38', '#F2C14E', '#58B77A', '#2FA39A', '#4FA3E8', '#2F62B5', '#8E6FD8', '#F27DA0', '#8A5A3C', '#2B2F45', '#FFFFFF'] };
  const picture = (t, look, n) => `/studio-looks/${t.id}-${look.id}${n ? '-' + n : ''}.webp`;

  function openRoles(id) {
    rolesOf = id;
    history.pushState(null, '', id ? `?roles=${encodeURIComponent(id)}` : location.pathname);
    say(''); loadTemplates(); scrollTo(0, 0);
  }

  function loadPicture(src) {
    return pictures[src] ||= new Promise((done, fail) => { const img = new Image(); img.onload = () => done(img); img.onerror = () => { delete pictures[src]; fail(new Error('预览图没有加载出来，请刷新重试')); }; img.src = src; });
  }
  /** People of one set with what can be changed, and the picture tiles; null for a set that has no such parts. */
  async function sheetOf(t, look) {
    const { sheets: all } = await (sheets[t.id] ||= api(`/templates/${t.id}/looks`).catch((error) => { delete sheets[t.id]; throw error; }));
    return all[look.id] ? { people: all[look.id].people, img: await loadPicture(picture(t, look)) } : null;
  }

  const pen = Object.assign(document.createElement('canvas'), { width: TILE[0], height: TILE[1] }).getContext('2d', { willReadFrequently: true });
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  /** Draws a person at (x, y). Tile 0 of a shape is the person as made; the others say how strongly each colour shows in a pixel (see studio-engine/wardrobe.py). */
  function drawPerson(ctx, { img }, person, dress = {}, x = 0, y = 0) {
    const read = (n) => { pen.drawImage(img, (n % ACROSS) * TILE[0], Math.floor(n / ACROSS) * TILE[1], ...TILE, 0, 0, ...TILE); return pen.getImageData(0, 0, ...TILE); };
    const { shape, colors } = person, chosen = shape ? Math.max(0, shape.options.findIndex(([id]) => id === (dress[shape.key] ?? shape.value))) : 0;
    const first = person.tile + chosen * (colors.length + 1), out = read(first), sum = Float32Array.from(out.data);
    colors.forEach((c, i) => {
      const to = dress[c.key], change = to && channels(to).map((v, k) => (v - channels(c.value)[k]) / 255);
      if (!change?.some(Boolean)) return;
      const { data } = read(first + 1 + i);
      for (let p = 0; p < data.length; p += 4) for (let k = 0; k < 3; k += 1) sum[p + k] += data[p + k] * change[k];
    });
    out.data.set(sum); // Clamps to 0–255.
    ctx.putImageData(out, x, y);
  }

  function showRoles(t) {
    const using = t.looks.filter((look) => look.on), rest = t.looks.filter((look) => !look.on);
    const card = (look) => {
      const changed = Object.keys(look.dress).length > 0;
      return `<article class="lb-card lb-role ${look.on ? '' : 'is-off'}" data-look="${esc(look.id)}">${changed ? '<canvas aria-label="改过的人物"></canvas>' : `<button type="button" class="lb-look" data-zoom><img src="${picture(t, look, 1)}" alt="${esc(look.name)}，看大图"></button><div class="lb-scenes">${[2, 3].map((n) => `<button type="button" class="lb-look" data-zoom><img src="${picture(t, look, n)}" alt="${esc(look.name)}的其他画面，看大图"></button>`).join('')}</div>`}
      <div class="lb-head"><div><h2>${esc(look.name)}</h2>${changed ? '<p class="lb-meta">已改颜色或造型</p>' : ''}</div><span class="wf-stage" data-status="${look.on ? 'done' : 'ready'}">${look.on ? '使用中' : '已停用'}</span></div>
      <div class="lb-actions">${look.on ? '' : '<button type="button" class="primary-action" data-role="on">启用</button>'}<button type="button" data-role="edit">修改</button>${look.before ? '<button type="button" data-role="back">换回上一版</button>' : ''}${look.on ? `<button type="button" class="lb-danger" data-role="off" ${using.length > 1 ? '' : 'disabled title="至少要留一套"'}>停用</button>` : ''}</div></article>`;
    };
    shown = '';
    list.innerHTML = `<div class="lb-actions"><button type="button" data-role="leave">← 返回视频模板</button></div><h2 class="lb-section">使用中 ${using.length} / ${MOST} 套</h2><div class="lb-grid">${using.map(card).join('')}</div>${rest.length ? `<h2 class="lb-section">已停用</h2><div class="lb-grid">${rest.map(card).join('')}</div>` : ''}`;
    all('.lb-role canvas', list).forEach(async (canvas) => {
      const look = t.looks.find((row) => row.id === canvas.closest('[data-look]').dataset.look);
      try {
        const sheet = await sheetOf(t, look), across = Math.min(4, Math.ceil(sheet.people.length / 2));
        canvas.width = across * TILE[0]; canvas.height = Math.ceil(sheet.people.length / across) * TILE[1];
        const [red, green, blue] = (pen.drawImage(sheet.img, 0, 0), pen.getImageData(4, 4, 1, 1).data), ctx = canvas.getContext('2d');
        ctx.fillStyle = `rgb(${red} ${green} ${blue})`; ctx.fillRect(0, 0, canvas.width, canvas.height);
        sheet.people.forEach((person, i) => drawPerson(ctx, sheet, person, look.dress[person.id], (i % across) * TILE[0], Math.floor(i / across) * TILE[1]));
      } catch (error) { say(error.message, true); }
    });
  }

  function zoomRole(t, look) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog'; dlg.setAttribute('aria-label', look.name);
    dlg.innerHTML = `<header><h2>${esc(look.name)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body"><div class="lb-zoom">${[1, 2, 3].map((n) => `<img src="${picture(t, look, n)}" alt="">`).join('')}</div></div>`;
    document.body.append(dlg);
    dlg.onclose = () => dlg.remove();
    dlg.onclick = (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); };
    dlg.showModal();
  }

  async function onRoles(hit) {
    const t = template(rolesOf), look = t.looks.find((row) => row.id === hit('look')), what = hit('role');
    const change = async (body, done) => { await api(`/templates/${t.id}/looks/${look.id}`, body); return done; };
    if (what === 'leave') return openRoles('');
    if (look && hit('zoom') !== undefined) return zoomRole(t, look);
    if (!look || !what || working) return;
    if (what === 'edit') return editRole(t, look, await sheetOf(t, look), change);
    if (what === 'on' && t.looks.filter((row) => row.on).length >= MOST) {
      return dialog(`启用“${look.name}”，换下哪一套？`, `<small>一个模板最多用 ${MOST} 套。换下的会移到“已停用”，随时能恢复。</small><div class="lb-swap">${t.looks.filter((row) => row.on).map((row) => `<label><input type="radio" name="replace" value="${esc(row.id)}"><img src="${picture(t, row, 1)}" alt=""><span>${esc(row.name)}</span></label>`).join('')}</div>`, '换下并启用', async (dlg) => {
        const out = $('[name=replace]:checked', dlg)?.value;
        if (!out) throw new Error('请先选一套');
        return change({ on: true, replace: out }, `“${look.name}”已启用，“${t.looks.find((row) => row.id === out).name}”已停用。`);
      });
    }
    working = true;
    try { say(await change(...{ on: [{ on: true }, `“${look.name}”已启用。`], off: [{ on: false }, `“${look.name}”已停用，在下面可以重新启用。`], back: [{ back: true }, `“${look.name}”已换回上一版。`] }[what])); } finally { working = false; }
    await load();
  }

  function editRole(t, look, sheet, change) {
    const name = `<label>角色名字<input name="name" maxlength="20" value="${esc(look.name)}"></label>`;
    if (!sheet) return dialog(`修改“${look.name}”`, `${name}<small>这套角色的颜色和整套发光效果连在一起，暂时只能改名字。</small>`, '保存', (dlg) => change({ name: $('[name=name]', dlg).value }, '已保存。'));
    const dress = structuredClone(look.dress), { people } = sheet;
    let who = people[0];
    const canvas = (key) => `<canvas ${key} width="${TILE[0]}" height="${TILE[1]}"></canvas>`;
    const dlg = dialog(`修改“${look.name}”`, `<div class="lb-people">${people.map((p) => `<button type="button" data-person="${esc(p.id)}">${canvas('')}<span>${esc(p.name)}</span></button>`).join('')}</div>
      <div class="lb-dress"><div class="lb-before"><figure>${canvas('data-old')}<figcaption>现在</figcaption></figure><figure>${canvas('data-now')}<figcaption>改后</figcaption></figure></div><div class="lb-parts"></div></div>${name}<small>保存后，新出的视频用新版。上一版会保留，可以换回。</small>`, '保存并启用新版', async (d) => {
      const kept = Object.fromEntries(Object.entries(dress).filter(([, parts]) => Object.keys(parts).length));
      return change({ name: $('[name=name]', d).value, dress: kept }, `“${$('[name=name]', d).value.trim()}”已保存。`);
    });
    const paint = () => {
      const mine = dress[who.id] || {}, ctx = (el) => el.getContext('2d');
      drawPerson(ctx($('[data-old]', dlg)), sheet, who, look.dress[who.id]);
      drawPerson(ctx($('[data-now]', dlg)), sheet, who, mine);
      drawPerson(ctx($(`[data-person="${who.id}"] canvas`, dlg)), sheet, who, mine);
      all('[data-part]', dlg).forEach((el) => { const c = who.colors.find((row) => row.key === el.dataset.part), value = mine[c.key] || c.value; $('input', el).value = value.toLowerCase(); all('[data-color]', el).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === value))); });
      all('[data-shape]', dlg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shape === (mine[who.shape.key] ?? who.shape.value))));
      $('[data-plain]', dlg).disabled = !Object.keys(mine).length;
    };
    const set = (key, value, plain) => { const mine = dress[who.id] ||= {}; if (value === plain) delete mine[key]; else mine[key] = value; paint(); };
    const choose = (person) => {
      who = person;
      all('[data-person]', dlg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.person === who.id)));
      $('.lb-parts', dlg).innerHTML = `${who.shape ? `<div><b>${esc(who.shape.label)}</b><p>${who.shape.options.map(([id, text]) => `<button type="button" data-shape="${esc(id)}">${esc(text)}</button>`).join('')}</p></div>` : ''}${who.colors.map((c) => `<div data-part="${esc(c.key)}"><b>${esc(c.label)}</b><p>${[...new Set([c.value, ...(PALETTE[c.label === '皮肤' ? 'skin' : c.label === '头发' ? 'hair' : 'other'])])].map((hex) => `<button type="button" class="lb-color" data-color="${hex}" style="background:${hex}" aria-label="${esc(c.label)} ${hex}${hex === c.value ? '，原来的颜色' : ''}" title="${hex === c.value ? '原来的颜色' : hex}"></button>`).join('')}<input type="color" aria-label="${esc(c.label)}，自选颜色" title="自选颜色"></p></div>`).join('') || (who.shape ? '' : '<small>这个人物没有可以改的颜色。</small>')}<div><button type="button" data-plain>这个人恢复原样</button></div>`;
      paint();
    };
    people.forEach((p) => drawPerson($(`[data-person="${p.id}"] canvas`, dlg).getContext('2d'), sheet, p, dress[p.id]));
    const color = (el) => who.colors.find((c) => c.key === el.closest('[data-part]').dataset.part);
    $('.wf-body', dlg).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.person) choose(people.find((p) => p.id === b.dataset.person));
      else if (b.dataset.shape !== undefined) set(who.shape.key, b.dataset.shape, who.shape.value);
      else if (b.dataset.color) set(color(b).key, b.dataset.color, color(b).value);
      else if ('plain' in b.dataset) { delete dress[who.id]; paint(); }
    });
    $('.wf-body', dlg).addEventListener('input', (e) => { if (e.target.type === 'color') set(color(e.target).key, e.target.value.toUpperCase(), color(e.target).value); });
    choose(who);
    return dlg;
  }

  // ---- Film records ----
  const REVIEW = { pending: '待审核', approved: '已通过' };
  const STATES = [['', '全部'], ...Object.entries(REVIEW), ['busy', '进行中'], ['done', '已完成'], ['failed', '没成功']];
  let state = STATES.some(([id]) => id === query.get('state')) ? query.get('state') : '', filmPage = Math.max(1, Number(query.get('page')) || 1), films = [];
  const spent = (ms) => { const n = Math.max(0, Math.round(ms / 1000)); return n < 60 ? `${n} 秒` : n < 3600 ? `${Math.floor(n / 60)} 分 ${n % 60} 秒` : `${Math.floor(n / 3600)} 小时 ${Math.floor((n % 3600) / 60)} 分`; };
  /** The reason in words that say what to do, when the program's own message does not. */
  function reason(f) {
    const text = (f.error || f.message || '没有说明原因').split('\n')[0].replace(/^Error: /, '').slice(0, 200);
    if (/insufficient memory|out of memory|memoryerror/i.test(text)) return `电脑内存不够，关掉一些程序后重试（${text}）`;
    return /^(KeyError|TypeError|ValueError|IndexError|AttributeError|StopIteration)\b/.test(text) ? `画面里有模板画不出来的内容（${text}）` : text;
  }
  function filmState(f) {
    if (f.status === 'done') return ['done', '已完成'];
    if (f.status === 'cancelled') return ['failed', '已取消'];
    if (f.status === 'failed') return ['failed', f.kind === 'film' ? '出片失败' : f.kind === 'board' ? '画面没写成' : '二创没写成'];
    if (f.kind === 'film') return ['busy', f.status === 'queued' ? '排队等出片' : `出片中 ${f.percent}%`];
    const text = f.kind === 'board' ? '画面' : '新文案';
    return ['busy', f.status === 'waiting' ? `等 AI 写${text}` : `AI 在写${text}`];
  }

  function filmRow(f, now) {
    const [mood, text] = filmState(f), wide = f.ratios.every((r) => r === '16:9'), last = f.steps.length - 1;
    const sound = f.audio.mode === 'original' ? '原音频' : `AI 配音${f.audio.voice ? ' ' + esc(bank.voices.find((v) => v.id === f.audio.voice)?.name || f.audio.voice) : ''}`;
    const review = f.status === 'done' && f.review ? `<div class="lb-actions"><strong>${REVIEW[f.review]}</strong>
      ${f.review !== 'approved' ? '<button type="button" data-review="approved" class="primary-action">审核通过</button>' : ''}
      ${f.review !== 'pending' ? '<button type="button" data-review="pending">撤销审核</button>' : ''}
      ${f.publication ? `<b>TikTok · ${f.publication === 'published' ? '已发布' : f.publication === 'failed' ? '发布失败' : '已有发布任务'}</b>` : ''}</div>` : '';
    const steps = f.steps.map((s, i) => `<li data-step="${s.to ? (i === last && mood === 'failed' ? 'failed' : 'done') : 'busy'}"><span>${esc(s.name)}</span><b>${spent((s.to || now) - s.from)}</b>${s.by && s.by !== '本机 AI' ? `<small>${esc(s.by)}</small>` : ''}</li>`).join('');
    const picture = (url) => url ? `<img src="${esc(url)}" loading="lazy" alt="">` : '<i></i>';
    const preview = f.comparisonUrl && !f.removing
      ? `<figure class="lb-view lb-joined"><button type="button" data-both class="lb-cover" aria-label="播放对比视频">${picture(f.sourceCover)}${picture(f.coverUrl)}<span aria-hidden="true">▶</span></button><figcaption>左 · 原视频　右 · 成片</figcaption></figure>`
      : `<figure class="lb-view ${wide ? 'is-wide' : ''}">${f.previewUrl && !f.removing ? cover(f.previewUrl, f.coverUrl, '播放成片') : `<div class="lb-wait">${mood === 'busy' ? '还没出好' : '没有成片'}</div>`}<figcaption>${f.comparisonPending ? '正在拼接对比视频' : '成片'}</figcaption></figure>`;
    return `<article class="lb-film" data-film="${esc(f.id)}"><div class="lb-select">${selectable(f) ? `<input type="checkbox" data-film-pick value="${esc(f.id)}" aria-label="选择《${esc(f.title)}》">` : ''}</div><div class="lb-views">${preview}</div>
      <div class="lb-about"><div class="lb-head"><div><h2>${esc(f.title)}</h2><p class="lb-tags"><span class="is-fit">${esc(labelOf(f.template))}</span><span>${f.ratios.map((r) => (r === '16:9' ? '横版 16:9' : '竖版 9:16')).join('、')}</span><span>${sound}</span>${f.seconds ? `<span>片长 ${length(Math.round(f.seconds))}${styled(f.template) && f.status === 'done' && f.seconds < 60 ? ' · 不满 1 分钟' : ''}</span>` : ''}</p></div><span class="wf-stage" data-status="${mood}">${text}</span></div>
      ${f.status === 'running' ? `<div class="lb-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${f.percent}" aria-label="出片进度"><i style="width:${f.percent}%"></i></div><p class="lb-meta">${esc(f.message)}</p>` : ''}
      ${f.status === 'done' ? review : `<ol class="lb-steps">${steps}</ol>`}
      ${mood === 'failed' ? `<p class="lb-note">原因：${esc(reason(f))}</p>` : mood === 'busy' && f.kind !== 'film' && f.message ? `<p class="lb-note">${esc(f.message)}</p>` : ''}
      <div class="lb-actions"><span class="lb-meta">${when(f.createdAt)} 提交 · ${f.endedAt ? '共用' : '已用'} ${spent((f.endedAt || now) - f.createdAt)}</span>
      ${f.canRetry ? '<button type="button" class="primary-action" data-retry>重试</button>' : f.retried ? '<span class="lb-meta">已重新提交，见更新的记录</span>' : f.scriptDeleted && mood === 'failed' ? '<span class="lb-meta">文案已删除，不能重试</span>' : ''}
      ${f.comparisonUrl && !f.removing ? `<a href="${esc(f.comparisonUrl)}" download="${esc(f.title)}_对比.mp4">下载对比视频</a>` : ''}
      ${['failed','cancelled'].includes(f.status) ? '<button type="button" class="lb-danger" data-dismiss>删除记录</button>' : ''}
      ${f.kind === 'film' && f.status === 'done' ? `<button type="button" class="lb-danger" data-delete-film>${f.removing ? '重试删除' : '删除成片'}</button>` : ''}
      ${f.previewUrl && !f.removing ? `<a href="${esc(f.previewUrl)}" download="${esc(f.title.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 80) || 'film')}_${wide ? '横版' : '竖版'}.mp4">下载成片</a>${f.review === 'approved' && f.publishLinks ? `<a href="${esc(wide ? f.publishLinks.youtube : f.publishLinks.tiktokNormal)}">${f.publication && !wide ? '核对后再发布' : wide ? '去发布' : '去发布 · 可同步 IG / YouTube'}</a>` : ''}` : ''}</div></div></article>`;
  }

  async function loadFilms() {
    const asked = `${state} ${filmPage}`, data = await api('/films?' + new URLSearchParams({ ...(state ? { state } : {}), page: filmPage }));
    if (asked !== `${state} ${filmPage}`) return;
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize)), moving = data.counts.busy > 0 || data.films.some(f => f.comparisonPending);
    if (filmPage > pages) { filmPage = pages; return loadFilms(); }
    if (watching()) return moving;
    films = data.films; pc = data.pcWriters;
    for (const f of films) if (chosenFilms.has(f.id)) {
      if (selectable(f) && f.status===chosenFilms.get(f.id).status) chosenFilms.set(f.id,f);
      else chosenFilms.delete(f.id);
    }
    all('[data-count]', tools).forEach((el) => { el.textContent = data.counts[el.dataset.count || 'total'] ?? data.reviews[el.dataset.count]; });
    $('#lbOverview').innerHTML = `<strong>生产总览</strong>　写作 AI · ${pc.online && pc.writers.some((w) => w.ready) ? '就绪' : '未就绪'}　出片电脑 · ${data.workerStatus.online ? '在线' : '离线'}　<a href="/psychology-studio-results">发布与效果 →</a>`;
    const waits = (kind) => films.some((f) => (kind === 'film') === (f.kind === 'film') && ['waiting', 'queued'].includes(f.status));
    const notes = [waits('film') && !data.workerStatus.online ? '出片电脑没有在线。任务已排好，电脑上的工厂程序启动后会自动开始。' : '', waits('text') && !(pc.online && pc.writers.some((w) => w.ready)) ? `有视频在等 AI 写。${pcNote()}` : ''].filter(Boolean);
    const go = (n, text, off) => `<button type="button" data-films-page="${n}" ${off ? 'disabled' : ''}>${text}</button>`;
    paint(notes.map((text) => `<p class="lb-note">${esc(text)}</p>`).join('') + (films.length ? films.map((f) => filmRow(f, Date.now())).join('') + (pages > 1 ? `<div class="lb-pager">${go(filmPage - 1, '上一页', filmPage <= 1)}<span>第 ${filmPage} / ${pages} 页，共 ${data.total} 条</span>${go(filmPage + 1, '下一页', filmPage >= pages)}</div>` : '')
      : `<p class="wf-empty">${state ? '这里没有记录。' : '还没有出过片。在“爆款视频”里点“出片”，进度会显示在这里。'}</p>`));
    filmSelection();
    return moving;
  }

  function showFilms(change) {
    if (change.state !== undefined && change.state !== state) chosenFilms.clear();
    ({ state = state, page: filmPage = 1 } = change);
    all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === state)));
    all('video', list).forEach((v) => v.pause());
    const address = new URLSearchParams({ ...(state ? { state } : {}), ...(filmPage > 1 ? { page: filmPage } : {}) });
    history.replaceState(null, '', location.pathname + (String(address) ? '?' + address : ''));
    return load();
  }

  function compare(f) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog lb-compare';
    dlg.setAttribute('aria-label', '播放对比视频');
    dlg.innerHTML = `<header><h2>${esc(f.title)}</h2><button type="button" data-close>关闭</button></header>
      <div class="wf-body"><video playsinline controls autoplay src="${esc(f.comparisonUrl)}"></video>
      <small>左边为原视频，右边为成片。仅播放成片声音。</small></div>`;
    document.body.append(dlg);
    $('[data-close]', dlg).onclick = () => dlg.close();
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    dlg.onclose = () => { $('video',dlg).pause(); dlg.remove(); load(); };
    dlg.showModal();
  }

  const chosenFilms = new Map();
  let downloading = false;
  const selectable = f => ['done','failed','cancelled'].includes(f.status);
  function filmSelection() {
    const choices = films.filter(selectable), selected = [...chosenFilms.values()];
    const every = $('#allFilms'), count = choices.filter(f => chosenFilms.has(f.id)).length;
    every.checked = count > 0 && count === choices.length;
    every.indeterminate = count > 0 && !every.checked;
    every.disabled = !choices.length || downloading;
    $('#filmSelection').hidden = !choices.length && !selected.length;
    $('#filmCount').textContent = '已选 ' + selected.length + ' 条';
    for (const button of all('[data-film-batch]', tools)) {
      const key = button.dataset.filmBatch;
      const n = key.endsWith('Url') ? selected.filter(f => f[key] && !f.removing).length : selected.length;
      button.disabled = downloading || !n;
      button.hidden = !selected.length || (key === 'comparisonUrl' && !n);
      if (key.endsWith('Url')) button.textContent = (key === 'previewUrl' ? '批量下载成片' : '下载对比视频') + '（' + n + '）';
    }
    for (const el of all('[data-film-pick]',list)) {
      el.disabled = downloading;
      el.checked = chosenFilms.has(el.value);
      el.closest('article').classList.toggle('is-selected',el.checked);
    }
  }

  function removeSelected(rows) {
    const done = rows.filter(f => f.status === 'done').length;
    const detail = rows.map(f => `<li>${esc(f.title)} · ${esc(labelOf(f.template))} · ${filmState(f)[1]}</li>`).join('');
    const msg = done ? `将永久删除 ${done} 条成片及对应的对比视频，无法恢复。` : '';
    dialog('批量删除', `<p>确定删除选中的 ${rows.length} 条记录？</p><ul class="lb-delete-list">${detail}</ul>
      <small>${msg}保留原视频和文案，不影响重新提交的任务。</small>`, '确认删除', async (_,note) => {
      const failures = [];
      for (const [i,f] of rows.entries()) {
        note(`正在删除 ${i+1} / ${rows.length}`);
        try {
          await api('/films/'+encodeURIComponent(f.id)+(f.status==='done'?'/remove':'/dismiss'),{});
          chosenFilms.delete(f.id);
        } catch (error) { failures.push('《'+f.title+'》'+error.message); }
      }
      return `已删除 ${rows.length-failures.length} 条记录。` + (failures.length ? `未删除 ${failures.length} 条，已保留勾选。${failures.join('；')}` : '');
    });
  }

  async function downloadFilms(rows,key) {
    const files = rows.filter(f => f[key] && !f.removing);
    if (!files.length || downloading) return;
    downloading = true;
    filmSelection();
    const failures = [];
    try {
      const folder = window.showDirectoryPicker ? await window.showDirectoryPicker({mode:'readwrite'}) : null;
      for (const [i,f] of files.entries()) {
        say(`正在下载 ${i+1} / ${files.length} · ${f.title}`);
        const title = f.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').trim().slice(0,80) || '视频';
        const name = `${String(i+1).padStart(2,'0')}_${title}_${key==='comparisonUrl'?'对比':'成片'}`;
        try {
          const res = await fetch(f[key],{credentials:'same-origin'});
          if (!res.ok || !res.body || !/^(video\/|application\/octet-stream)/i.test(res.headers.get('content-type')||'')) throw Error('视频不可用');
          if (folder) {
            let fileName = name+'.mp4';
            for (let copy=1;;copy++) {
              try { await folder.getFileHandle(fileName); }
              catch (error) { if(error.name==='NotFoundError') break; throw error; }
              fileName = name+' ('+copy+').mp4';
            }
            const handle = await folder.getFileHandle(fileName,{create:true});
            await res.body.pipeTo(await handle.createWritable());
          } else {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(await res.blob());
            a.download = name+'.mp4';
            a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),60000);
          }
        } catch(error) { failures.push('《'+f.title+'》'+error.message); }
      }
      say((folder?'已保存 ':'已请求浏览器下载 ')+(files.length-failures.length)+' 个视频。'+(failures.length?'下载失败：'+failures.join('；'):''),!!failures.length);
    } catch(error) { say(error.name==='AbortError'?'已取消下载。':error.message,true); }
    finally { downloading=false; filmSelection(); }
  }

  async function networks() {
    async function call(body) {
      const r = await fetch('/api/shorts',body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '读取失败');
      return data;
    }
    const data = await call();
    const labels = {queued:'已排期',sending:'处理中',processing:'转码中',ready:'待发布',publishing:'发布中',published:'已发布',failed:'失败',unknown:'需核对'};
    const dlg = dialog('多平台发布', `<p>已审核的竖版成片 → 去发布 → 选择 TikTok 账号和同步平台。各平台独立执行。</p>
      <div class="lb-actions"><a href="/psychology-publish">TikTok 发布记录</a><a href="/youtube">连接 YouTube</a><a href="/youtube-records">YouTube 发布记录</a></div>
      <h3>Instagram Reels</h3>
      ${query.get('instagram') === 'failed' ? '<p class="lb-note">未完成授权，请检查应用设置后重试。</p>' : ''}
      ${data.configured ? '<button type="button" data-connect>连接 Instagram 专业账号</button>' : '<p class="lb-note">尚未配置 Meta 应用。配置后可连接 Instagram 创作者或企业账号。</p>'}
      ${data.accounts.map((a) => `<div class="lb-actions"><strong>@${esc(a.username)}</strong> 授权${a.expires<Date.now()?'已过期':'至 '+when(a.expires)} <button type="button" data-disconnect="${esc(a.account)}">断开</button></div>`).join('')}
      <h3>最近的 Reels 任务</h3>${data.jobs.map((j)=>`<p>${esc(j.title)} · @${esc(j.username)} · ${when(j.publish_at)} · <strong>${esc(labels[j.state])}</strong> ${esc(j.note)}</p>`).join('') || '<small>暂无任务</small>'}`, '完成', async()=> '');
    dlg.addEventListener('click',async e=>{
      const account=e.target.dataset.disconnect;
      try {
        if (e.target.hasAttribute('data-connect')) location.assign((await call({action:'connect'})).url);
        if (account && confirm('断开将移除本账号授权、未发布的 Reels 任务及本地记录。已经提交到平台的内容不受影响。继续吗？')) {
          await call({action:'disconnect',account}); dlg.close(); await networks();
        }
      } catch(error) { $('.wf-note',dlg).textContent=error.message; }
    });
  }

  async function onFilms(event) {
    const card = event.target.closest('[data-film]'), current = films.find((f) => f.id === card?.dataset.film);
    if (current && event.target.closest('[data-dismiss]')) {
      return confirmRemoval('删除记录', `<p>确定删除《${esc(current.title)}》的这条${current.status === 'cancelled' ? '已取消' : '失败'}记录？</p><small>保留原视频和文案，不影响已重新提交的任务。</small>`, async () => {
        await api('/films/' + encodeURIComponent(current.id) + '/dismiss', {});
        chosenFilms.delete(current.id);
        return '出片记录已删除。';
      });
    }
    if (current && event.target.closest('[data-delete-film]')) {
      return confirmRemoval('删除成片', `<p>确定删除《${esc(current.title)}》的这条成片和出片记录？</p><small>成片文件将永久删除，已有的对比视频也会删除，无法恢复。保留原视频和文案。</small>`, async () => {
        await api('/films/' + encodeURIComponent(current.id) + '/remove', {});
        chosenFilms.delete(current.id);
        return '成片和出片记录已删除。';
      });
    }
    if (current && event.target.matches('[data-film-pick]')) {
      if (event.target.checked) chosenFilms.set(current.id,current);
      else chosenFilms.delete(current.id);
      filmSelection();
      return;
    }
    const decision = event.target.closest('[data-review]');
    if (current && decision && !decision.disabled) {
      decision.disabled = true;
      try {
        await api('/review', { id: current.id, previous: current.review, review: decision.dataset.review });
        chosenFilms.delete(current.id);
        all('video', list).forEach((v) => v.pause());
        say('审核已更新 · ' + REVIEW[decision.dataset.review]);
        await load();
      } finally { decision.disabled = false; }
      return;
    }
    if (event.target.closest('[data-both]')) { all('video', list).forEach((v) => v.pause()); return compare(films.find((f) => f.id === event.target.closest('[data-film]').dataset.film)); }
    const page = event.target.closest('[data-films-page]')?.dataset.filmsPage, retry = event.target.closest('[data-retry]');
    if (page) { await showFilms({ page: Number(page) }); return tools.scrollIntoView({ block: 'start' }); }
    if (!retry || retry.disabled) return;
    retry.disabled = true;
    try { await api(`/films/${retry.closest('[data-film]').dataset.film}/retry`, {}); say('已按原来的设置重新提交。'); } finally { retry.disabled = false; }
    await showFilms({ state: state === 'failed' ? '' : state });
  }

  // ---- Shared ----
  list.innerHTML = '<p class="wf-empty">正在加载…</p>';
  async function load() {
    clearTimeout(timer);
    let moving = false;
    try {
      if (view === 'templates') { [bank, found] = await Promise.all([api('/templates'), api('/finds?only=styles')]); await loadTemplates(); }
      else moving = await (view === 'films' ? loadFilms() : loadScripts());
    } catch (error) { say(error.message, true); }
    timer = setTimeout(load, moving ? 10000 : 60000);
  }

  const heads = {
    scripts: ['爆款视频', '这里每天更新爆款视频，也可以手动新增文案。选好视频和画风，就能用原声出片。'],
    films: ['出片记录', '勾选后可批量下载或删除。审核通过后可选择发布账号和时间，不会自动发布。'],
    templates: !OLD ? ['视频画风', '点视频可以听声音。出片时在“爆款视频”里选一条，再选画风。'] : ['视频模板', '按同类爆款的播放数据排序。同一套模板分竖版和横版，两种画幅分别构图，共用可用状态。'],
  };
  [$('#lbTitle').textContent, $('#lbLead').textContent] = heads[view];
  if (view === 'scripts') {
    actions.innerHTML = '<button type="button" class="primary-action" data-new disabled>＋ 新增文案</button>';
    const count = (id) => `<span class="lb-total" data-count="${id}"></span>`;
    tools.innerHTML = `${tabs('文案类型', [['short', '短视频' + count('short')], ['long', '长视频' + count('long')], ['silent', '没有文案的爆款' + count('silent')], ['priority', '推荐选题'], ...(OLD ? [['plans', '出片方案']] : [])], scriptTab())}
      <div class="lb-meta" data-context></div>
      <p class="lb-hits" id="lbHits"></p><div class="lb-filters"><input type="search" placeholder="搜索标题、文案或账号" aria-label="搜索标题、文案或账号">${Object.entries(FILTERS).map(([key, [name, rows]]) => `<select data-filter="${key}" aria-label="${name}">${options([['', name], ...rows], filter[key])}</select>`).join('')}<button type="button" data-reset hidden>清空筛选</button></div>
      <div class="lb-bar lb-batch" id="lbBatch" hidden></div>`;
    $('[data-new]').onclick = () => editScript();
    let typing;
    tools.addEventListener('change', (e) => { const key = e.target.dataset.filter; if (key) { setFilter({ [key]: e.target.value }); load(); } });
    $('[type=search]', tools).oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => { setFilter({ q: e.target.value.trim() }); load(); }, 300); };
    setFilter({ page: Number(filter.page) || 1 });
    tools.addEventListener('click', async (e) => {
      const tab = e.target.closest('[data-tab]'), batch = e.target.closest('[data-batch]')?.dataset.batch;
      if (e.target.closest('[data-clear-plan]')) {
        selectedPlan = '';
        e.target.closest('[data-context]').innerHTML = filter.sort === 'priority' ? '按日均播放和互动加权排序' : '';
        return;
      }
      if (tab) {
        clearTimeout(typing);
        const next = tab.dataset.tab;
        all('video', list).forEach((v) => v.pause());
        if (next === 'priority') setFilter({ ...START, form: lastForm, sort: 'priority', film: 'none', origin: 'hit' });
        else setFilter({ ...(['priority', 'plans'].includes(scriptTab()) || next === 'plans' ? START : {}), form: next });
        return load();
      }
      if (e.target.closest('[data-reset]')) { setFilter({ ...START, form: filter.form, sort: filter.sort === 'priority' ? 'plays' : filter.sort }); return load(); }
      if (!batch || working) return;
      if (batch === 'film') return void filmDialog(scripts.filter((s) => picked.has(s.id))).catch((error) => say(error.message, true));
      if (batch === 'styles') return void styleDialog(scripts.filter((s) => picked.has(s.id))).catch((error) => say(error.message, true));
      if (batch === 'remix') return remixDialog(scripts.filter((s) => picked.has(s.id) && s.narration));
      if (batch === 'remove' && silent()) return removeHits([...picked]);
      if (batch === 'remove') return removeTexts(scripts.filter((s) => picked.has(s.id)));
      if (batch === 'clear') { picked.clear(); all('[data-pick],[data-pick-hit]', list).forEach((el) => { el.checked = false; }); batchBar(); }
    });
  }
  if (view === 'films') {
    actions.innerHTML = '<button type="button" data-networks>多平台发布</button><button type="button" class="primary-action" data-order>去选爆款视频</button>';
    $('[data-networks]').onclick = () => networks().catch((error) => say(error.message,true));
    if (query.has('instagram') || query.has('networks')) $('[data-networks]').click();
    $('[data-order]').onclick = () => { location.href = '/psychology-studio-scripts'; };
    tools.innerHTML = '<p id="lbOverview" class="lb-meta"></p>' + tabs('出片状态', STATES.map(([id, name]) => [id, `${name}<span class="lb-total" data-count="${id}"></span>`]), state) + `
      <div class="lb-bar lb-batch" id="filmSelection" hidden>
        <label><input type="checkbox" id="allFilms">全选本页</label><strong id="filmCount"></strong>
        <button type="button" data-film-batch="previewUrl">批量下载成片</button>
        <button type="button" data-film-batch="comparisonUrl">下载对比视频</button>
        <button type="button" data-film-batch="delete" class="lb-danger">批量删除</button>
        <button type="button" data-film-batch="clear">清空选择</button>
      </div>`;
    $('#allFilms').onchange = (e) => {
      for (const f of films.filter(selectable)) {
        if (e.target.checked) chosenFilms.set(f.id,f);
        else chosenFilms.delete(f.id);
      }
      filmSelection();
    };
    $('#filmSelection').onclick = (e) => {
      const action = e.target.dataset.filmBatch;
      if (!action || downloading || !chosenFilms.size) return;
      if (action === 'clear') { chosenFilms.clear(); return filmSelection(); }
      const rows = [...chosenFilms.values()];
      if (action === 'delete') return removeSelected(rows);
      downloadFilms(rows,action);
    };
    tools.addEventListener('click', (e) => { const tab = e.target.closest('[data-tab]'); if (tab) showFilms({ state: tab.dataset.tab }); });
  }
  if (view === 'templates') {
    addEventListener('popstate', () => { rolesOf = new URLSearchParams(location.search).get('roles') || ''; $('dialog[open]')?.close(); say(''); loadTemplates(); });
    tools.innerHTML = !OLD ? '' : tabs('模板类型', [['styles', '账号画风（新）'], ['9:16', '竖版模板'], ['16:9', '横版模板']], ratio);
    tools.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab) return;
      ratio = tab.dataset.tab;
      all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b === tab)));
      all('video', list).forEach((v) => v.pause());
      loadTemplates();
    });
  }
  list.addEventListener('click', (event) => { ({ scripts: onScripts, films: onFilms, templates: onTemplates })[view](event)?.catch?.((error) => say(error.message, true)); });
  (view === 'templates' ? Promise.resolve() : api('/templates').then((data) => { bank = data; $('[data-new]')?.removeAttribute('disabled');
    const fit = $('[data-filter=template]', tools);
    if (fit) { fit.innerHTML = options([['', '适合模板'], ...FILTERS.template[1], ...bank.templates.map((t) => [t.id, label(t)])], filter.template); } }).catch((error) => say(error.message, true))).then(load);
})();
