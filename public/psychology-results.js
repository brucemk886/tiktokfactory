// Ranking of published films by template, opening and characters.
(function () {
  const $ = (q, el = document) => el.querySelector(q);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const query = new URLSearchParams(location.search), list = $('#lbList'), tools = $('#lbTools'), status = $('#lbStatus');
  const TABS = { template: '画风', openingKind: '开头类型', opening: '具体开头', look: '角色', combo: '画风 + 开头' };
  const PERIODS = { 7: '近 7 天', 30: '近 30 天', 90: '近 90 天', all: '全部时间' };
  const ADVICE = { grow: '加量', keep: '继续发', stop: '停掉', more: '样本不足' };
  let tab = TABS[query.get('by')] ? query.get('by') : 'template', days = PERIODS[query.get('days')] ? query.get('days') : '90', data;

  const number = (n) => (n === null ? '—' : n >= 10000 ? `${+(n / 10000).toFixed(1)} 万` : String(Math.round(n)));
  const percent = (n, digits = 0) => (n === null ? '—' : `${(n * 100).toFixed(digits)}%`);
  const when = (stamp) => (stamp ? new Date(stamp).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
  const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">${text} ↗</a>` : '');

  const row = (r, i) => `<tr><td class="lb-num">${r.score === null ? '—' : i + 1}</td><td class="rs-name">${esc(r.name)}${r.best ? `<small>最好的一条 ${number(r.best.views)} 播放 ${link(r.best.url, '看视频')}</small>` : ''}</td>
    <td class="lb-num">${r.published}</td><td class="lb-num">${r.comparable}</td><td class="lb-num">${number(r.medianViews)}</td><td class="lb-num">${percent(r.retention3)}</td><td class="lb-num">${percent(r.completion)}</td><td class="lb-num">${percent(r.shareRate, 1)}</td>
    <td class="lb-num">${r.score ?? '—'}</td><td><span class="rs-advice" data-advice="${r.advice}">${ADVICE[r.advice]}</span>${tab === 'template' ? r.advice === 'stop' ? ' <a href="/psychology-studio-templates">管理画风</a>' : ` <a href="/psychology-studio-scripts?template=${encodeURIComponent(r.id)}&amp;film=none">选爆款视频出片</a>` : ''}</td></tr>`;

  const stage = (f) => (f.state === 'failed' ? '发布失败' : f.state !== 'published' ? '等待发布' : !f.synced ? '等数据' : f.comparable ? '已计入' : '未满 48 小时');
  const film = (f) => `<tr><td class="rs-name">${esc(f.title)}<small>${esc(f.templateName)}${f.lookName ? ` · ${esc(f.lookName)}` : ''} · ${f.audio === 'original' ? '原音频' : 'AI 配音'}${f.remix ? ' · 二创' : ''} ${link(f.url, '看视频')}</small></td>
    <td>${esc(f.account || '—')}</td><td>${when(f.publishedAt || f.scheduleAt)}</td><td class="lb-num">${number(f.views)}</td><td class="lb-num">${percent(f.retention3)}</td><td class="lb-num">${percent(f.completion)}</td><td class="lb-num">${number(f.shares)}</td><td title="${esc(f.error)}">${stage(f)}</td></tr>`;
  const table = (heads, rows) => `<div class="lb-table"><table><thead><tr>${heads.map(([name, right]) => `<th${right ? ' class="lb-num"' : ''}>${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

  function show() {
    const { counts, rules, films } = data, rows = data.rankings[tab];
    list.innerHTML = `<dl class="rs-counts">${[['已出片', counts.made], ['已发布到 TikTok', counts.published], ['已有数据', counts.synced], [`满 ${rules.matureHours} 小时，计入排名`, counts.comparable]].map(([name, n]) => `<div><dt>${name}</dt><dd>${n}</dd></div>`).join('')}</dl>
      ${rows.length ? table([['名次', 1], [TABS[tab]], ['已发', 1], ['计入', 1], ['播放中位数', 1], ['3 秒留存', 1], ['完播率', 1], ['分享率', 1], ['综合分', 1], ['建议']], rows.map(row))
        + `<p class="rs-help">综合分 0 到 100，50 是平均水平。播放占四成，3 秒留存、完播率、分享率各占两成，和这段时间发的其他片子比。每组满 ${rules.minFilms} 条才给建议。“—”表示 TikTok 还没有返回这项数据。</p>`
        : '<p class="wf-empty">当前时间范围内没有发布记录。从“爆款视频”出片并通过工厂发布到 TikTok 后，就能在这里查看效果。</p>'}
      ${films.length ? `<h2>每条视频</h2>${table([['视频'], ['账号'], ['发布时间'], ['播放', 1], ['3 秒留存', 1], ['完播率', 1], ['分享', 1], ['状态']], films.map(film))}` : ''}`;
  }

  async function load() {
    const asked = days;
    try {
      const res = await fetch(`/api/psychology-studio/library/results?days=${asked}`, { credentials: 'same-origin' }), body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `请求失败（HTTP ${res.status}）`);
      if (asked !== days) return;
      data = body; status.hidden = true; show();
    } catch (error) { status.hidden = false; status.classList.add('is-error'); status.textContent = error.message; }
  }
  function remember() { history.replaceState(null, '', `${location.pathname}?${new URLSearchParams({ by: tab, days })}`); }

  $('#lbActions').innerHTML = `<select aria-label="发布时间">${Object.entries(PERIODS).sort(([a], [b]) => (Number(a) || 1e9) - (Number(b) || 1e9)).map(([id, name]) => `<option value="${id}" ${id === days ? 'selected' : ''}>${name}</option>`).join('')}</select>`;
  $('#lbActions select').onchange = (e) => { days = e.target.value; remember(); load(); };
  tools.innerHTML = `<div class="lb-tabs" role="group" aria-label="按什么排名">${Object.entries(TABS).map(([id, name]) => `<button type="button" data-tab="${id}" aria-pressed="${id === tab}">${name}</button>`).join('')}</div>`;
  tools.onclick = (e) => {
    const button = e.target.closest('[data-tab]');
    if (!button) return;
    tab = button.dataset.tab; remember();
    tools.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    if (data) show();
  };
  load();
})();
