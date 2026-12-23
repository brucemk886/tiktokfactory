// Two production lines on one page shell: TikTok/Shorts series and YouTube long episodes.
(function () {
  const API = '/api/psychology-studio';
  const long = location.pathname.includes('episodes');
  const $ = (q, el = document) => el.querySelector(q);
  const all = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#lnList'), status = $('#lnStatus');
  let bank, items = [], limits, timer;

  async function api(path, body) {
    const res = await fetch(API + path, { credentials: 'same-origin', method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
    return data;
  }
  function say(message, error = false) { status.hidden = !message; status.textContent = message; status.classList.toggle('is-error', error); }
  const clock = (sec) => `${Math.floor(sec / 60)} 分 ${Math.round(sec % 60)} 秒`;
  const options = (rows, current) => rows.map(([id, label]) => `<option value="${esc(id)}" ${id === current ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const targets = () => bank.sites.length ? bank.sites.map((s) => [s.id, s.title]) : [['home', 'DeepPersonaAI 测试大厅']];

  /** Dialog with one submit action. It stays open, with the reason, when the request fails. */
  function dialog(title, body, submit, action) {
    const dlg = document.createElement('dialog');
    dlg.className = 'wf-dialog';
    dlg.setAttribute('aria-label', title);
    dlg.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" data-close>关闭</button></header><div class="wf-body">${body}</div>
      <footer><span class="wf-note" role="status"></span><button type="button" class="primary-action" data-submit>${esc(submit)}</button></footer>`;
    document.body.append(dlg);
    let busy = false;
    dlg.oncancel = (e) => { if (busy) e.preventDefault(); };
    dlg.onclose = () => dlg.remove();
    $('[data-close]', dlg).onclick = () => { if (!busy) dlg.close(); };
    $('[data-submit]', dlg).onclick = async (e) => {
      if (busy) return;
      busy = true; e.target.disabled = true; $('.wf-note', dlg).textContent = '请稍候…';
      try { const done = await action(dlg); dlg.close(); say(done || ''); await load(); }
      catch (error) { $('.wf-note', dlg).textContent = error.message; }
      busy = false; e.target.disabled = false;
    };
    dlg.showModal();
    return dlg;
  }
  const picker = (topics) => `<div class="ln-pick">${topics.map((t) => `<label class="wf-check"><input type="checkbox" value="${esc(t.id)}">${esc(t.title)}</label>`).join('') || '没有适合的可生产选题'}</div>`;
  const picked = (dlg) => all('.ln-pick input:checked', dlg).map((i) => i.value);
  const ready = () => bank.topics.filter((t) => t.status === 'ready' && t.options?.length >= 2);

  // ---- Short series ----
  const shortLayouts = ['grid_elimination', 'versus_duel', 'pick_card_reveal', 'budget_auction_card'];
  const minimum = { grid_elimination: 3 };
  function newSeries() {
    const templates = bank.templates.filter((t) => t.enabled && shortLayouts.includes(t.layout));
    const dlg = dialog('新建短视频系列', `
      <div class="wf-grid"><label>系列名称<input name="name" maxlength="60" placeholder="例如：Love Cut"></label>
      <label>视频模板<select name="template">${options(templates.map((t) => [t.id, t.name]))}</select></label>
      <label>目标<select name="goal">${options([['growth', '起号：评论互动'], ['site_traffic', '网站引流']])}</select></label>
      <label>落地页<select name="target">${options([['auto', '按选题自动匹配'], ...targets()])}</select></label></div>
      <label>可发库存目标<input name="stock" type="number" min="3" max="200" value="40"></label>
      <div><small>选 1–10 道同类选题。系统先出 3 条样片，通过后按库存目标自动补片。</small></div><div data-topics></div>`, '出 3 条样片', async () => {
      const value = (name) => $(`[name=${name}]`, dlg).value;
      await api('/series', { name: value('name'), templateId: value('template'), goal: value('goal'), target: value('target'), stock: Number(value('stock')), topicIds: picked(dlg) });
      return '样片已进入渲染队列。';
    });
    const draw = () => {
      const layout = templates.find((t) => t.id === $('[name=template]', dlg).value)?.layout;
      $('[data-topics]', dlg).innerHTML = picker(ready().filter((t) => t.options.length >= (minimum[layout] || 2)));
    };
    const sync = () => { $('[name=target]', dlg).closest('label').hidden = $('[name=goal]', dlg).value !== 'site_traffic'; };
    $('[name=template]', dlg).onchange = draw; $('[name=goal]', dlg).onchange = sync; draw(); sync();
  }
  const stage = { sampling: ['待审样片', ''], running: ['自动补片中', 'done'], paused: ['已暂停', 'failed'] };
  function seriesRow(s) {
    const [label, tone] = stage[s.status], r = s.results, num = (v, f = (x) => Math.round(x).toLocaleString()) => v == null ? '—' : f(v), pct = (x) => (x > 1 ? x : x * 100).toFixed(0) + '%';
    const done = s.samples.length && s.samples.every((x) => x.previewUrl);
    const samples = s.status === 'sampling' ? `<div class="ln-samples">${s.samples.map((x) => `<figure>${x.previewUrl
      ? `<video controls preload="metadata" src="${esc(x.previewUrl)}"></video>` : `<div class="ln-wait">${x.status === 'failed' ? '出片失败<br>' + esc(x.error || x.message) : `渲染中 ${x.percent}%`}</div>`}<figcaption>${esc(x.hook)}</figcaption></figure>`).join('')}</div>` : '';
    const facts = s.status === 'sampling' ? '' : `<dl class="ln-facts">
      <div><dt>可发 / 目标</dt><dd>${s.ready} / ${s.stock}</dd></div><div><dt>出片中</dt><dd>${s.rendering}</dd></div><div><dt>已发布</dt><dd>${r.published}</dd></div>
      <div><dt>72 小时平均播放</dt><dd>${num(r.avgViews)}</dd></div><div><dt>最高播放</dt><dd>${num(r.bestViews)}</dd></div><div><dt>3 秒留存</dt><dd>${num(r.retention3, pct)}</dd></div><div><dt>完播率</dt><dd>${num(r.completion, pct)}</dd></div></dl>`;
    const actions = s.status === 'sampling'
      ? `<button type="button" class="primary-action" data-do="approve" ${done ? '' : 'disabled'}>通过，开始自动补片</button><button type="button" data-do="resample">换 3 条样片</button>`
      : `<button type="button" data-do="${s.status === 'running' ? 'pause' : 'resume'}">${s.status === 'running' ? '暂停补片' : '继续补片'}</button><button type="button" data-do="stock">改库存目标</button>
         <a href="/psychology-autopilot?importSource=${encodeURIComponent(s.importSource)}">用这个系列建托管 →</a><a href="/psychology-video-hits?importSource=${encodeURIComponent(s.importSource)}">查看成片 →</a>`;
    return `<article class="ln-row" data-id="${esc(s.id)}"><div class="ln-head"><div><h2>${esc(s.name)}</h2><p>${s.topicIds.length} 道选题 · ${s.goal === 'site_traffic' ? '网站引流' : '起号'}${s.status === 'sampling' ? '' : ` · 素材来源 ${esc(s.importSource)}`}</p></div>
      <span class="wf-stage" data-status="${tone}">${label}</span></div>${s.note ? `<p class="ln-note">${esc(s.note)}</p>` : ''}${samples}${facts}<div class="ln-actions">${actions}</div></article>`;
  }

  // ---- YouTube episodes ----
  function newEpisode() {
    const dlg = dialog('新建一期长视频', `
      <label>这一期的核心观点（AI 写稿时使用）<textarea name="angle" rows="2" maxlength="300" placeholder="例如：你舍不得放弃的，比你想要的更能说明你"></textarea></label>
      <div class="wf-grid"><label>落地页<select name="target">${options(targets())}</select></label><label>写稿方式<select name="ai">${options([['1', 'AI 写整期旁白（调用 1 次付费接口）'], ['', '只用选题现有文案建稿']])}</select></label></div>
      <div><small>选 5–10 道题，按勾选顺序排列。稿子可以逐句修改，满意后再出片。</small></div>${picker(ready())}`, '生成稿件', async () => {
      await api('/episodes', { topicIds: order, angle: $('[name=angle]', dlg).value, target: $('[name=target]', dlg).value, ai: Boolean($('[name=ai]', dlg).value) });
      return '稿件已生成，请打开修改。';
    });
    let order = [];
    $('.ln-pick', dlg).onchange = (e) => { order = order.filter((id) => id !== e.target.value); if (e.target.checked) order.push(e.target.value); };
  }
  const area = (path, label, value, rows = 3) => `<label>${label}<textarea data-path="${path}" rows="${rows}">${esc(value)}</textarea></label>`;
  const field = (path, label, value, max) => `<label>${label}<input data-path="${path}" maxlength="${max}" value="${esc(value)}"></label>`;
  function editEpisode(ep) {
    let s = structuredClone(ep.script);
    const block = (key, label, rows) => `<section class="ln-round"><h3>${label}</h3>${field(key + '.line', '画面大字', s[key].line, 80)}${area(key + '.say', '旁白', s[key].say, rows)}</section>`;
    const dlg = dialog('修改稿件', `
      ${field('title', '视频标题', s.title, 95)}${area('description', '视频简介（落地页链接会自动放在第一行）', s.description, 2)}
      <div class="wf-grid"><label>落地页<select data-path="target">${options(targets(), s.target)}</select></label><label>旁白声音<select data-path="voice">${options(voices.map((v) => [v, v]), s.voice)}</select></label></div>
      ${block('open', '开场', 3)}
      ${s.rounds.map((r, i) => `<section class="ln-round"><h3>第 ${i + 1} 轮</h3>${field(`rounds.${i}.prompt`, '题目', r.prompt, 90)}${area(`rounds.${i}.say`, '旁白', r.say, 2)}
        ${r.cards.map((c, k) => `<div class="ln-card" data-card="${i}.${k}"><img src="${esc(c.imageUrl)}" alt="" loading="lazy">${field(`rounds.${i}.cards.${k}.label`, '卡片', c.label, 32)}${area(`rounds.${i}.cards.${k}.say`, '解读旁白', c.say)}<button type="button" data-drop aria-label="删除卡片 ${esc(c.label)}">删除</button></div>`).join('')}</section>`).join('')}
      ${block('ending', '结尾', 5)}${block('cta', '引导', 2)}`, '保存', async () => {
      s = structuredClone(ep.script);
      for (const el of all('[data-path]', dlg)) {
        const keys = el.dataset.path.split('.'), last = keys.pop();
        keys.reduce((node, key) => node[key], s)[last] = el.value;
      }
      const kept = new Set(all('[data-card]', dlg).map((el) => el.dataset.card));
      s.rounds.forEach((r, i) => { r.cards = r.cards.filter((c, k) => kept.has(`${i}.${k}`)); });
      const { estimateSec } = await api(`/episodes/${ep.id}/save`, { revision: ep.revision, script: s });
      return `已保存，预计 ${clock(estimateSec)}。`;
    });
    // Each round needs at least two cards.
    $('.wf-body', dlg).addEventListener('click', (e) => {
      const drop = e.target.closest('[data-drop]');
      if (!drop) return;
      const round = drop.closest('.ln-round');
      drop.closest('.ln-card').remove();
      if (all('.ln-card', round).length <= 2) all('[data-drop]', round).forEach((b) => { b.disabled = true; });
    });
    all('.ln-round', dlg).forEach((round) => { if (all('.ln-card', round).length <= 2) all('[data-drop]', round).forEach((b) => { b.disabled = true; }); });
  }
  function episodeRow(ep) {
    const r = ep.render, current = r && r.revision === ep.revision, busy = r && ['queued', 'running'].includes(r.status);
    const [label, tone] = !r ? ['待审稿件', ''] : busy ? [`出片中 ${r.percent}%`, ''] : r.status === 'failed' ? ['出片失败', 'failed'] : current ? ['已出片', 'done'] : ['稿件有新修改', ''];
    const fits = ep.estimateSec >= limits.minSec && ep.estimateSec <= limits.maxSec;
    return `<article class="ln-row ln-episode" data-id="${esc(ep.id)}">${r?.previewUrl ? `<video controls preload="metadata" src="${esc(r.previewUrl)}"></video>` : `<div class="ln-cover">${ep.script.rounds.slice(0, 3).map((x) => `<img src="${esc(x.cards[0].imageUrl)}" alt="">`).join('')}</div>`}
      <div><div class="ln-head"><div><h2>${esc(ep.script.title)}</h2><p>${ep.script.rounds.length} 轮 · ${r?.previewUrl && current ? clock(r.durationSec) : '预计 ' + clock(ep.estimateSec)}</p></div><span class="wf-stage" data-status="${tone}">${label}</span></div>
      ${!fits ? '<p class="ln-note">时长需要在 4–9 分钟之间才能出片，请增减旁白。</p>' : ''}${r?.status === 'failed' ? `<p class="ln-note">${esc(r.error || r.message)}</p>` : ''}
      <div class="ln-actions"><button type="button" data-do="edit" ${busy ? 'disabled' : ''}>修改稿件</button>
      <button type="button" class="primary-action" data-do="render" ${busy || !fits || (current && r.status === 'done') ? 'disabled' : ''}>通过并出片</button>
      ${r?.publishLinks ? `<a href="${esc(r.publishLinks.youtube)}">发布到 YouTube →</a>` : ''}<button type="button" data-do="remove" ${busy ? 'disabled' : ''}>删除稿件</button></div></div></article>`;
  }

  let voices = [];
  async function load() {
    clearTimeout(timer);
    try {
      const data = await api(long ? '/episodes' : '/series');
      items = long ? data.episodes : data.series; voices = data.voices || []; limits = data.limits;
      // A refresh must not restart a video that is being watched.
      if (!all('video', list).some((v) => !v.paused) && !$('dialog[open]')) {
        list.innerHTML = items.map(long ? episodeRow : seriesRow).join('') || `<p class="wf-empty">${long ? '还没有长视频。选 5–10 道题写成一期，改好稿子再出片。' : '还没有系列。选一组同类选题和一个模板，先看 3 条样片。'}</p>`;
      }
    } catch (error) { say(error.message, true); }
    const moving = items.some((x) => long ? ['queued', 'running'].includes(x.render?.status) : x.rendering || x.samples.some((s) => ['queued', 'running'].includes(s.status)));
    timer = setTimeout(load, moving ? 10000 : 60000);
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-do]');
    if (!button) return;
    const id = button.closest('[data-id]').dataset.id, item = items.find((x) => x.id === id), act = button.dataset.do;
    if (act === 'edit') return editEpisode(item);
    if (act === 'stock') {
      const dlg = dialog('改库存目标', `<label>可发库存目标（3–200 条）<input name="stock" type="number" min="3" max="200" value="${item.stock}"></label>`, '保存', async () => { await api(`/series/${id}/stock`, { stock: Number($('[name=stock]', dlg).value) }); return '库存目标已更新。'; });
      return;
    }
    if (act === 'remove') { dialog('删除稿件', `<p>删除《${esc(item.script.title)}》的稿件？已经出好的视频会保留在素材库。</p>`, '删除', async () => { await api(`/episodes/${id}/remove`, { revision: item.revision }); return '稿件已删除。'; }); return; }
    button.disabled = true;
    try {
      const result = await api(`/${long ? 'episodes' : 'series'}/${id}/${act}`, long ? { revision: item.revision } : {});
      say(result.note || { approve: '已通过。系统会在 5 分钟内开始补片。', resample: '新样片已进入渲染队列。', render: '已进入渲染队列：先配音，再出片。' }[act] || '已更新。');
    } catch (error) { say(error.message, true); }
    await load();
  });

  $('#lnTitle').textContent = long ? 'YouTube 长视频' : '短视频系列';
  $('#lnLead').textContent = long ? '每期一个观点、一份可修改的英文旁白稿。通过后自动配音出片。' : 'TikTok 竖版短视频。每个系列审一次样片，之后自动补片、自动检查，由自动托管发布。';
  $('#lnNew').textContent = long ? '＋ 新建一期' : '＋ 新建系列';
  $('#lnNew').disabled = true;
  $('#lnNew').onclick = () => (long ? newEpisode() : newSeries());
  Promise.all([api('/bootstrap'), api('/workflow')]).then(([b, w]) => { bank = { topics: b.topics, templates: b.templates, sites: w.sites || [] }; $('#lnNew').disabled = false; }).catch((error) => say(error.message, true));
  load();
})();
