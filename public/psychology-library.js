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
  let scripts = [], renders = [], filter = { form: query.get('form') === 'long' ? 'long' : 'short', sort: 'plays', q: '', page: 1 };

  function setFilter(change) {
    filter = { ...filter, ...change, page: 1 };
    all('[data-tab]', tools).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === filter.form)));
    $('select', tools).value = filter.sort;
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
      ${s?.boards.length ? '<small>改动文案后，已有分镜要重新写。</small>' : ''}`, '保存', async (d, note) => {
      const value = (name) => $(`[name=${name}]`, d).value, mode = value('mode'), file = mode === 'original' && $('[name=file]', d).files[0];
      const body = { title: value('title'), narration: value('narration'), caption: value('caption'), language: value('language'), form: value('form'), audio: { mode, voice: value('voice'), speed: Number(value('speed')) } };
      if (mode === 'original' && !file && !s?.mediaId) throw new Error('请选择原视频或原音频');
      if (file) body.mediaId = await upload(file, note);
      if (s) await api('/scripts/' + s.id, { ...body, revision: s.revision }, 'PATCH'); else { await api('/scripts', body); setFilter({ form: body.form, sort: 'new' }); }
      return mode === 'original' && file ? '已保存。电脑会自动识别原声，识别完就能写分镜。' : '已保存。';
    });
    const sync = () => { const original = $('[name=mode]', dlg).value === 'original'; all('[data-original]', dlg).forEach((el) => { el.hidden = !original; }); all('[data-tts]', dlg).forEach((el) => { el.hidden = original; }); };
    $('[name=mode]', dlg).onchange = sync; sync();
  }

  async function editBoard(s) {
    const { script } = await api('/scripts/' + s.id), boards = Object.fromEntries(script.boards.map((b) => [b.template, b]));
    const first = boards[s.templateHint] ? s.templateHint : script.boards[0]?.template || ready()[0].id;
    const dlg = dialog('分镜', `<label>模板<select name="template">${options(ready().map((t) => [t.id, label(t)]), first)}</select></label>
      <p class="lb-note" data-problem></p><div class="lb-actions"><button type="button" data-write ${bank.aiConfigured && !script.problem ? '' : 'disabled'}>AI 重新写</button><small>会覆盖这个模板现有的分镜，约需 1 分钟。</small></div>
      <label>分镜内容<textarea class="lb-code" name="board" rows="20" spellcheck="false"></textarea></label>`, '保存分镜', async (d) => {
      let board;
      try { board = JSON.parse($('[name=board]', d).value); } catch { throw new Error('内容不是有效的 JSON'); }
      const { problem } = await api(`/scripts/${s.id}/boards/${$('[name=template]', d).value}`, { board }, 'PUT');
      return problem ? `已保存，但还不能出片：${problem}` : '分镜已保存，可以出片。';
    });
    const show = () => {
      const board = boards[$('[name=template]', dlg).value];
      $('[name=board]', dlg).value = board ? JSON.stringify(board.board, null, 1) : '';
      $('[data-problem]', dlg).textContent = board ? board.problem : '这个模板还没有分镜。';
    };
    $('[name=template]', dlg).onchange = show; show();
    $('[data-write]', dlg).onclick = async (e) => {
      const id = $('[name=template]', dlg).value, submit = $('[data-submit]', dlg);
      e.target.disabled = submit.disabled = true; $('.wf-note', dlg).textContent = '正在写分镜…';
      try {
        await api(`/scripts/${s.id}/boards/${id}/generate`, {});
        boards[id] = (await api('/scripts/' + s.id)).script.boards.find((b) => b.template === id);
        show(); $('.wf-note', dlg).textContent = '写好了，并已保存。';
      } catch (error) { $('.wf-note', dlg).textContent = error.message; }
      e.target.disabled = submit.disabled = false;
    };
  }

  /** Writes missing storyboards one by one, then queues everything that can be filmed. */
  async function film(ids, templateId, ratios) {
    const items = [], failed = [];
    working = true;
    for (const [i, id] of ids.entries()) {
      const s = scripts.find((row) => row.id === id), board = s.boards.find((b) => b.template === templateId);
      try {
        if (s.status !== 'ready') throw new Error('还是草稿');
        if (s.problem) throw new Error(s.problem);
        if (!board || board.problem) { say(`正在写分镜 ${i + 1}/${ids.length}：${s.title}`); await api(`/scripts/${id}/boards/${templateId}/generate`, {}); }
        items.push({ scriptId: id, template: templateId, ratios });
      } catch (error) { failed.push(`《${s.title}》${error.message}`); }
    }
    let done = { created: [], skipped: [] };
    try { if (items.length) done = await api('/renders', { items }); } catch (error) { failed.push(error.message); }
    working = false;
    picked.clear();
    await load();
    say([done.created.length ? `已排队 ${done.created.length} 条视频。` : '', done.skipped.length ? `${done.skipped.length} 条已经在排队。` : '', failed.join('；')].filter(Boolean).join(' '), failed.length > 0);
  }

  function filmDialog(ids) {
    const hint = ids.length === 1 && scripts.find((s) => s.id === ids[0]);
    const current = [query.get('template'), hint?.templateHint, hint?.boards?.[0]?.template].find((id) => template(id)?.ready);
    const wide = query.has('ratio') ? query.get('ratio') === '16:9' : filter.form === 'long';
    dialog(`出片 ${ids.length} 条`, `<label>模板<select name="template">${options(ready().map((t) => [t.id, label(t)]), current)}</select></label>
      <div class="lb-actions"><label class="wf-check"><input type="checkbox" value="9:16" ${wide ? '' : 'checked'}>竖版 9:16（TikTok）</label><label class="wf-check"><input type="checkbox" value="16:9" ${wide ? 'checked' : ''}>横版 16:9（YouTube）</label></div>
      <small>还没有分镜的文案会先自动写分镜，每条约 1 分钟，期间不要关闭页面。两种画幅分别构图、各出一条。</small>`, '开始', async (d) => {
      const ratios = all('input:checked', d).map((el) => el.value), id = $('[name=template]', d).value;
      if (!ratios.length) throw new Error('请至少选一种画幅');
      film(ids, id, ratios); // Progress shows on the page, so the dialog can close.
      return '已开始。';
    });
  }

  function filmFigure(r) {
    const busy = ['queued', 'running'].includes(r.status), name = template(r.templateId)?.name || r.templateId;
    return `<figure class="${r.ratio === '16:9' ? 'is-wide' : ''}">${r.previewUrl ? `<video controls preload="metadata" src="${esc(r.previewUrl)}"></video>`
      : `<div class="lb-wait">${busy ? `${r.status === 'queued' ? '排队中' : `出片中 ${r.percent}%`}<br>${esc(r.message)}` : `${r.status === 'cancelled' ? '已取消' : '出片失败'}<br>${esc((r.error || r.message).split('\n')[0].slice(0, 90))}`}</div>`}
      <figcaption>${esc(name)} · ${r.ratio === '16:9' ? '横版' : '竖版'}${r.publishLinks ? ` · <a href="${esc(r.ratio === '16:9' ? r.publishLinks.youtube : r.publishLinks.tiktokNormal)}">去发布</a>` : ''}</figcaption></figure>`;
  }

  function scriptRow(s) {
    const films = renders.filter((r) => r.scriptId === s.id).slice(0, 4), draft = s.status === 'draft';
    return `<article class="lb-row" data-id="${esc(s.id)}"><div class="lb-head"><input type="checkbox" data-pick aria-label="选择《${esc(s.title)}》" ${picked.has(s.id) ? 'checked' : ''}><div><h2>${esc(s.title)}</h2>
      <p class="lb-meta">${s.audio.mode === 'original' ? '原声' : `AI 配音 · ${esc(bank.voices.find((v) => v.id === s.audio.voice)?.name || s.audio.voice)}`} · ${esc(s.language)} · 约 ${s.seconds} 秒${s.templateHint ? ` · 适合模板 ${esc(label(template(s.templateHint)))}` : ''}${s.sourceUrl && !s.source ? ` · <a href="${esc(s.sourceUrl)}" target="_blank" rel="noreferrer">看原视频</a>` : ''}</p></div>
      <span class="wf-stage" data-status="${draft ? '' : s.problem ? 'failed' : 'done'}">${draft ? '草稿' : s.problem ? '缺素材' : '可出片'}</span></div>${s.source ? stats(s.source) : ''}
      <p class="lb-text">${esc(s.narration || '（还没有文案）')}</p>${s.problem ? `<p class="lb-note">${esc(s.problem)}</p>` : ''}
      ${s.boards.length ? `<div class="lb-boards">${s.boards.map((b) => `<span class="ps-badge ${b.problem ? '' : 'is-ready'}" title="${esc(b.problem)}">${esc(template(b.template)?.name || b.template)} 分镜 ${b.shots} 个镜头${b.problem ? ' · 需要重写' : ''}</span>`).join('')}</div>` : ''}
      ${films.length ? `<div class="lb-films">${films.map(filmFigure).join('')}</div>` : ''}
      <div class="lb-actions">${draft ? '<button type="button" class="primary-action" data-do="approve">转为可用</button>' : `<button type="button" class="primary-action" data-do="film" ${s.problem ? 'disabled' : ''}>出片</button>`}
      <button type="button" data-do="edit">修改</button><button type="button" data-do="board">分镜</button>${s.audio.mode === 'original' && s.mediaId ? `<button type="button" data-do="listen" ${s.listenState === 'running' ? 'disabled' : ''}>重新识别</button>` : ''}<button type="button" data-do="remove">删除</button></div></article>`;
  }

  function batchBar() {
    const bar = $('#lbBatch');
    if (!bar) return;
    bar.hidden = !picked.size;
    bar.innerHTML = `<strong>已选 ${picked.size} 条</strong><button type="button" class="primary-action" data-batch="film">批量出片</button><button type="button" data-batch="clear">取消选择</button>`;
  }

  async function loadScripts() {
    const [page, work] = await Promise.all([api('/scripts?' + new URLSearchParams(filter)), api('/renders')]);
    scripts = page.scripts; renders = work.renders;
    for (const id of picked) if (!scripts.some((s) => s.id === id)) picked.delete(id);
    if (watching()) return;
    const waiting = renders.some((r) => ['queued', 'running'].includes(r.status)) || scripts.some((s) => s.listenState === 'running');
    const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
    list.innerHTML = (waiting && !work.workerStatus.online ? '<p class="lb-note">出片电脑没有在线。任务已排好，电脑上的出片程序启动后会自动开始。</p>' : '')
      + (scripts.map(scriptRow).join('') || `<p class="wf-empty">${filter.q ? '没有符合的文案。' : filter.form === 'long' ? '还没有长视频文案。可以点“新增文案”添加。' : '还没有短视频文案。可以新增一条，爆款监控抓到的文案也会自动放进来。'}</p>`)
      + (pages > 1 ? `<div class="lb-pager"><button type="button" data-page="-1" ${filter.page <= 1 ? 'disabled' : ''}>上一页</button>第 ${filter.page} / ${pages} 页，共 ${page.total} 条<button type="button" data-page="1" ${filter.page >= pages ? 'disabled' : ''}>下一页</button></div>` : '');
    batchBar();
    return waiting;
  }

  const approve = (s) => api('/scripts/' + s.id, { revision: s.revision, status: 'ready' }, 'PATCH');
  async function onScripts(event) {
    const box = event.target.closest('[data-pick]');
    if (box) { const id = box.closest('[data-id]').dataset.id; if (box.checked) picked.add(id); else picked.delete(id); return batchBar(); }
    const turn = event.target.closest('[data-page]');
    if (turn) { filter.page += Number(turn.dataset.page); return load(); }
    const button = event.target.closest('[data-do]');
    if (!button || working) return;
    const s = scripts.find((row) => row.id === button.closest('[data-id]').dataset.id), act = button.dataset.do;
    if (act === 'edit') return editScript(s);
    if (act === 'board') return editBoard(s);
    if (act === 'film') return filmDialog([s.id]);
    if (act === 'remove') return dialog('删除文案', `<p>删除《${esc(s.title)}》？还在排队的出片会取消，已经出好的视频保留在素材库。</p>`, '删除', async () => { await api(`/scripts/${s.id}/remove`, { revision: s.revision }); return '文案已删除。'; });
    if (act === 'approve') { await approve(s); say('已转为可用。'); }
    if (act === 'listen') { await api(`/scripts/${s.id}/listen`, {}); say('已排队识别。'); }
    await load();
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
      <p class="lb-text">${esc(t.description || '')}</p>${ok ? `<div class="lb-actions"><a href="/psychology-studio-scripts?template=${esc(t.id)}&amp;ratio=${ratio}">选文案出片 →</a></div>` : ''}</article>`;
    };
    list.innerHTML = `<div class="lb-grid">${bank.templates.map(card).join('')}</div>${!wide && bank.wanted.length ? `<h2 class="lb-section">已确认、等待制作的新画风</h2><div class="lb-grid">${bank.wanted.map((w) => `<article class="lb-card"><h2>${esc(w.name)}</h2><p class="lb-text">${esc(w.reason)}</p><p class="lb-meta">画风要先做出绘制程序，才能用来出片。</p></article>`).join('')}</div>` : ''}`;
  }

  // ---- Hits monitor ----
  let day = '';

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
    list.innerHTML = `<h2 class="lb-section">待确认的新画风 <span class="lb-count" ${data.waiting.styles ? '' : 'hidden'}>${data.waiting.styles}</span></h2>
      ${styles ? `<p class="lb-meta">点“导入模板库”后，这个画风进入待制作。要先做出绘制程序、你确认样片，才能用它出片。</p><div class="lb-grid">${styles}</div>` : '<p class="wf-empty">没有等你确认的新画风。</p>'}
      <h2 class="lb-section">${day ? `${esc(day)} 抓到的爆款` : '抓到的爆款'}（${hits.length}）</h2>
      ${hits.map((f) => `<article class="lb-row" data-script="${esc(f.scriptId)}"><div class="lb-head"><div><h2>${esc(f.title || f.externalId)}</h2><p class="lb-meta">约 ${f.durationSec} 秒 · ${when(f.createdAt)} 抓到${f.reason ? ` · ${esc(f.reason)}` : ''}</p></div>
        <span class="wf-stage" data-status="${f.template ? 'done' : ''}">${f.template ? `模板 ${esc(label(template(f.template) || { number: '', name: f.template }))}` : f.style ? `新画风 ${esc(names.get(f.style))}` : '只用文案'}</span></div>
        ${stats(f)}
        <div class="lb-actions">${f.scriptId ? '<button type="button" data-read>看文案</button><span class="lb-meta">文案已入库</span>' : '<span class="lb-meta">没有文案</span>'}</div></article>`).join('') || '<p class="wf-empty">没有抓到爆款。</p>'}`;
    $('#lbLast').textContent = data.lastImportAt ? `上次更新 ${when(data.lastImportAt)}` : '还没有运行过';
  }

  async function onDaily(event) {
    const decide = event.target.closest('[data-decide]'), id = event.target.closest('[data-script]')?.dataset.script;
    if (decide) {
      await api('/styles/' + decide.closest('[data-style]').dataset.style, { decision: decide.dataset.decide });
      say(decide.dataset.decide === 'import' ? '已进入待制作，可在“视频模板”里看到。' : '已忽略，以后同样的画风不再提醒。');
    } else if (event.target.closest('[data-read]')) return editScript((await api('/scripts/' + id)).script);
    else return;
    await load();
  }

  // ---- Shared ----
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
    tools.innerHTML = `${tabs('文案类型', [['short', '短视频文案'], ['long', '长视频文案']], filter.form)}<div class="lb-bar"><input type="search" placeholder="搜索标题或文案" aria-label="搜索标题或文案"><select aria-label="排序">${options([['plays', '播放量从高到低'], ['new', '最近更新']], filter.sort)}</select></div><div class="lb-bar lb-batch" id="lbBatch" hidden></div>`;
    $('[data-new]').onclick = () => editScript();
    let typing;
    $('select', tools).onchange = (e) => { setFilter({ sort: e.target.value }); load(); };
    $('input', tools).oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => { filter = { ...filter, q: e.target.value.trim(), page: 1 }; load(); }, 300); };
    tools.addEventListener('click', async (e) => {
      const tab = e.target.closest('[data-tab]'), batch = e.target.closest('[data-batch]')?.dataset.batch;
      if (tab) { picked.clear(); setFilter({ form: tab.dataset.tab }); return load(); }
      if (!batch || working) return;
      if (batch === 'film') return filmDialog([...picked]);
      picked.clear();
      await load();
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
    tools.innerHTML = '<div class="lb-bar"><label class="lb-meta">只看某天抓到的 <input type="date" aria-label="日期"></label><span id="lbLast" class="lb-meta"></span></div>';
    $('input', tools).onchange = (e) => { day = e.target.value; load(); };
  }
  list.addEventListener('click', (event) => { (view === 'daily' ? onDaily : view === 'scripts' ? onScripts : () => Promise.resolve())(event)?.catch?.((error) => say(error.message, true)); });
  (view === 'templates' ? Promise.resolve() : api('/templates').then((data) => { bank = data; $('[data-new]')?.removeAttribute('disabled'); }).catch((error) => say(error.message, true))).then(load);
})();
