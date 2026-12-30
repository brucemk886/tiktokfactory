const $ = (id) => document.getElementById(id);
const BASE = '/api/psychology-benchmarks';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('zh-CN');
const stamp = (ms) => (ms ? new Date(ms).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '尚未抓取');

const state = {
  tab: new URLSearchParams(location.search).get('tab') === 'tasks' ? 'tasks' : 'accounts',
  importSource: new URLSearchParams(location.search).get('importSource') || '',
  status: 'all',
  query: '',
  tracks: [],
  automation: { autoScanEnabled: false, autoRemakeEnabled: false },
  stylePresets: [],
  retiredAccountIds: [],
  tiktokAccounts: [],
  trackSelectedAccounts: new Set(),
  accounts: [],
  tasks: [],
  facets: [],
  summary: {},
  editingPrevTargetId: ''
};

function stylePresetLabel(id) {
  if (!id) return '未指定';
  const hit = state.stylePresets.find((p) => p.id === id);
  return hit ? hit.label : id;
}

function tiktokAccountById(id) {
  if (!id) return null;
  return state.tiktokAccounts.find((a) => a.id === id) || null;
}

function targetAccountLabel(id) {
  if (!id) return '';
  const acc = tiktokAccountById(id);
  return acc ? acc.label : `@${id.slice(0, 12)}`;
}

function trackById(id) {
  return state.tracks.find((t) => t.id === id) || null;
}

function trackLabel(id) {
  if (!id) return '全部赛道';
  return trackById(id)?.name || id;
}

function ratioLabel(r) {
  return r === '16:9' ? '16:9 横屏' : r === '9:16' ? '9:16 竖屏' : '跟随原片';
}

async function api(path = '', method = 'GET', body) {
  const res = await fetch(BASE + path, {
    method,
    cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

function setStatus(id, text, isError = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-error', isError);
}

function setTab(next) {
  state.tab = next === 'tasks' ? 'tasks' : 'accounts';
  document.querySelectorAll('[data-bm-tab]').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.bmTab === state.tab));
  });
  $('bmAccountsPanel').hidden = state.tab !== 'accounts';
  $('bmTasksPanel').hidden = state.tab !== 'tasks';
  const u = new URL(location.href);
  if (state.tab === 'tasks') u.searchParams.set('tab', 'tasks');
  else u.searchParams.delete('tab');
  history.replaceState(null, '', u);
}

function renderSummary() {
  const s = state.summary || {};
  $('kpiEnabledAccounts').textContent = fmt(s.enabledAccounts);
  $('kpiTotalAccounts').textContent = `共 ${fmt(s.totalAccounts)} 个对标号`;
  $('kpiPending').textContent = fmt(s.pending);
  $('kpiClaimed').textContent = fmt(s.claimed);
  $('kpiDone').textContent = fmt(s.done);
  $('kpiFailed').textContent = fmt(s.failed);
}

function renderAutomation() {
  const a = state.automation || {};
  const scan = $('bmAutoScanToggle');
  const remake = $('bmAutoRemakeToggle');
  if (scan) {
    scan.checked = Boolean(a.autoScanEnabled);
    if ($('bmAutoScanLabel')) $('bmAutoScanLabel').textContent = scan.checked ? '已开启' : '已关闭';
  }
  if (remake) {
    remake.checked = Boolean(a.autoRemakeEnabled);
    if ($('bmAutoRemakeLabel')) $('bmAutoRemakeLabel').textContent = remake.checked ? '已开启' : '已关闭';
  }
}

function renderTracks() {
  const host = $('bmTrackCards');
  if (!host) return;
  const facetMap = new Map(state.facets.map((f) => [f.value, Number(f.total || 0)]));
  const allTotal = state.facets.reduce((s, f) => s + Number(f.total || 0), 0);
  const allCard = `
    <article class="bm-track-card${!state.importSource ? ' is-active' : ''}" data-select-track="">
      <div class="bm-track-card-top">
        <strong>全部赛道</strong>
        <span class="bm-badge is-source">${allTotal} 条</span>
      </div>
      <p class="bm-track-note">查看全部赛道的对标账号与待复刻队列；点击具体赛道可专注管理该赛道。</p>
      <div class="bm-track-meta">
        <span class="bm-badge">共 ${state.tracks.length} 个赛道</span>
      </div>
    </article>`;
  const trackCards = state.tracks.map((tr) => {
    const active = state.importSource === tr.id;
    const paused = tr.enabled === false;
    const accCount = state.accounts.filter((a) => a.importSource === tr.id).length;
    const count = facetMap.get(tr.id) || 0;
    return `
      <article class="bm-track-card${active ? ' is-active' : ''}${paused ? ' is-paused' : ''}" data-select-track="${esc(tr.id)}">
        <div class="bm-track-card-top">
          <strong>${esc(tr.name)}</strong>
          <span class="bm-badge ${paused ? 'is-off' : 'is-on'}">${paused ? '已暂停' : '运行中'}</span>
        </div>
        ${tr.styleNote ? `<p class="bm-track-note">${esc(tr.styleNote)}</p>` : `<p class="bm-track-note">点击筛选该赛道的对标账号与待复刻队列</p>`}
        <div class="bm-track-meta">
          <span class="bm-badge is-source">${accCount} 个对标号</span>
          <span class="bm-badge">${count} 条记录</span>
        </div>
        <div class="bm-track-actions">
          <button type="button" data-toggle-track="${esc(tr.id)}">${paused ? '开启赛道' : '暂停赛道'}</button>
          <button type="button" data-edit-track="${esc(tr.id)}">编辑</button>
          <a href="/psychology-video-hits?importSource=${encodeURIComponent(tr.id)}">素材库 ↗</a>
          <button type="button" class="bm-danger" data-delete-track="${esc(tr.id)}">删除</button>
        </div>
      </article>`;
  }).join('');
  host.innerHTML = allCard + trackCards;
  setStatus('bmTracksStatus', state.tracks.length
    ? `已创建 ${state.tracks.length} 个内容赛道${state.importSource ? ` · 当前选中：${trackLabel(state.importSource)}` : ''}。`
    : '还没有创建赛道。先点击右上角「＋ 新建赛道」（如 2D悬疑赛道、2D卡通人物赛道）并绑定 TikTok 账号。');
}

function syncTrackSelects() {
  const opts = state.tracks.length
    ? state.tracks.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')
    : '<option value="default">默认赛道</option>';
  for (const id of ['accTrackSelect', 'enqTrackSelect']) {
    const sel = $(id);
    if (sel) sel.innerHTML = opts;
  }
}

function renderPills() {
  const host = $('bmSourcePills');
  if (!state.facets.length && !state.importSource) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  const total = state.facets.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const pills = [{ value: '', label: '全部赛道', count: total }, ...state.facets.map((f) => ({ value: f.value, label: trackLabel(f.value), count: f.total }))];
  if (state.importSource && !pills.some((p) => p.value === state.importSource)) {
    pills.push({ value: state.importSource, label: trackLabel(state.importSource), count: 0 });
  }
  host.hidden = false;
  host.innerHTML = pills.map((p) =>
    `<button type="button" data-bm-source="${esc(p.value)}" aria-pressed="${String(state.importSource === p.value)}">${esc(p.label)} <span>${p.count}</span></button>`
  ).join('');
}

function renderAccounts() {
  const rows = state.accounts;
  $('bmAccountsRows').innerHTML = rows.length ? rows.map((a) => {
    const tkAcc = tiktokAccountById(a.targetAccountId);
    const targetBadge = a.targetAccountId
      ? `<span class="bm-badge is-on">🎯 ${esc(targetAccountLabel(a.targetAccountId))}</span>${tkAcc && tkAcc.followers !== null ? `<small>${fmt(tkAcc.followers)} 粉丝</small>` : ''}`
      : '<span class="bm-badge is-off">未绑 TK 号</span><small>点击「换绑」绑定 1 个专属号</small>';
    return `
    <tr>
      <td>
        <span class="bm-badge is-${esc(a.platform)}">${a.platform === 'youtube' ? 'YouTube' : 'TikTok'}</span>
        <strong> ${esc(a.handle)}</strong>
        ${a.displayName ? `<small>${esc(a.displayName)}</small>` : ''}
        <small><a href="${esc(a.profileUrl)}" target="_blank" rel="noopener noreferrer">打开主页 ↗</a> · 上次同步：${esc(stamp(a.lastSyncedAt))}</small>
        ${a.notes ? `<small>${esc(a.notes)}</small>` : ''}
      </td>
      <td>${a.importSource==='viral-watch' && a.stylePreset==='viral-watch' ? '仅监控' : targetBadge}</td>
      <td>
        <span class="bm-badge is-source">${esc(trackLabel(a.importSource))}</span>
        <small>${a.importSource==='viral-watch' && a.stylePreset==='viral-watch' ? '只记录近 7 天播放' : `🎭 ${esc(stylePresetLabel(a.stylePreset))} · ${a.audioMode === 'elevenlabs_en' ? '🎙️ EL重配' : '🔊 复用原音'}`}</small>
      </td>
      <td>
        <strong>${a.fetchMode === 'once' ? `一次性 · ${a.maxPages || 5}页（最多${(a.maxPages || 5) * 35}条）` : '每日抓取（最新35条）'}</strong>
        <small>${a.importSource==='viral-watch' && a.stylePreset==='viral-watch' ? '不自动加入复刻队列' : `播放 ≥ ${fmt(a.minViews)}${a.minDurationSec ? ` · ≥${a.minDurationSec}秒` : ''} · 最多入队 ${a.maxDailyItems} 条`}</small>
      </td>
      <td>
        待复刻 ${a.pendingCount} · 生产中 ${a.claimedCount}
        <small>已完成 ${a.doneCount} · 失败 ${a.failedCount}</small>
      </td>
      <td><span class="bm-badge ${a.enabled ? 'is-on' : 'is-off'}">${a.enabled ? '启用中' : '已暂停'}</span></td>
      <td>
        <div class="bm-row-actions">
          ${a.platform === 'tiktok' ? `<button type="button" data-sync-account="${esc(a.id)}">⚡ ${a.fetchMode === 'once' ? `抓取 ${a.maxPages || 5} 页` : '抓新爆款'}</button>` : ''}
          ${a.importSource==='viral-watch' && a.stylePreset==='viral-watch' ? '<a href="/psychology-benchmarks/viral">监控数据</a>' : `<button type="button" data-edit-account="${esc(a.id)}">🔄 换绑/编辑</button>
          <button type="button" data-enqueue-account="${esc(a.id)}">录入视频</button>`}
          <button type="button" data-toggle-account="${esc(a.id)}">${a.enabled ? '暂停' : '启用'}</button>
          <button type="button" class="bm-danger" data-delete-account="${esc(a.id)}">删除</button>
        </div>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="7">还没有添加对标账号。点击右上角「＋ 添加对标账号」绑定 1 对 1 爆款镜像即可开始。</td></tr>';
  setStatus('bmAccountsStatus', `共 ${rows.length} 个对标账号${state.importSource ? `（赛道：${trackLabel(state.importSource)}）` : ''}`);
}

const STATUS_LABELS = {
  pending: '待复刻',
  claimed: '生产中',
  done: '已完成',
  failed: '失败',
  skipped: '已跳过'
};

function renderTasks() {
  const rows = state.tasks;
  $('bmTasksRows').innerHTML = rows.length ? rows.map((t) => `
    <tr>
      <td>
        <strong>${esc(t.title || t.externalId)}</strong>
        <small><a href="${esc(t.videoUrl)}" target="_blank" rel="noopener noreferrer">${esc(t.videoUrl)}</a></small>
        <small>ID：<code>${esc(t.externalId)}</code> · 入队：${esc(stamp(t.createdAt))}</small>
      </td>
      <td>${t.benchmarkHandle ? esc(t.benchmarkHandle) : '<small>手动录入</small>'}</td>
      <td>
        <span class="bm-badge is-source">${esc(trackLabel(t.importSource))}</span>
        <small>${esc(t.aspectRatio)}</small>
      </td>
      <td>
        ${t.playCount ? `${fmt(t.playCount)} 播放` : '—'}
        <small>${t.durationSec ? `${t.durationSec} 秒` : '时长待读取'}</small>
      </td>
      <td>
        <span class="bm-badge is-${esc(t.status)}">${STATUS_LABELS[t.status] || esc(t.status)}</span>
        ${t.claimedBy && t.status === 'claimed' ? `<small>工人：${esc(t.claimedBy)}</small>` : ''}
        ${t.error ? `<small style="color:#b42332">${esc(t.error)}</small>` : ''}
        ${t.videoHitSourceId ? `<small><a href="/psychology-video-hits/detail?id=${encodeURIComponent(t.videoHitSourceId)}&version=${t.videoHitVersion || 1}">查看成片 ↗</a></small>` : ''}
      </td>
      <td>
        <div class="bm-row-actions">
          ${t.status !== 'pending' && t.status !== 'done' ? `<button type="button" data-retry-task="${esc(t.id)}">重试入队</button>` : ''}
          ${t.status === 'pending' ? `<button type="button" data-skip-task="${esc(t.id)}">跳过</button>` : ''}
          <button type="button" class="bm-danger" data-delete-task="${esc(t.id)}">删除</button>
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="6">当前条件下暂无待复刻任务。点击「＋ 录入对标视频」可手动粘贴链接入队，或等待抓取器自动写入。</td></tr>';
  setStatus('bmTasksStatus', `当前显示 ${rows.length} 条任务`);
}

function syncEnqueueAccountSelect(selectedId = '') {
  const select = $('enqAccount');
  select.innerHTML = '<option value="">不关联对标号（手动指定下方配置）</option>'
    + state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.handle)} · ${esc(a.importSource)}（${esc(a.stylePreset)} / ${esc(a.aspectRatio)}）</option>`).join('');
  select.value = selectedId || '';
}

async function load() {
  setStatus('bmAccountsStatus', '正在读取…');
  try {
    const qs = new URLSearchParams({ status: state.status });
    if (state.importSource) qs.set('importSource', state.importSource);
    if (state.query) qs.set('q', state.query);
    const data = await api('?' + qs.toString());
    state.summary = data.summary || {};
    state.automation = data.automation || { autoScanEnabled: false, autoRemakeEnabled: false };
    state.tracks = Array.isArray(data.tracks) ? data.tracks : [];
    state.stylePresets = Array.isArray(data.stylePresets) ? data.stylePresets : state.stylePresets;
    state.retiredAccountIds = Array.isArray(data.retiredAccountIds) ? data.retiredAccountIds : [];
    if (Array.isArray(data.tiktokAccounts)) state.tiktokAccounts = data.tiktokAccounts;
    state.facets = data.importSources || [];
    state.accounts = data.accounts || [];
    state.tasks = data.tasks || [];
    renderAutomation();
    renderTracks();
    syncTrackSelects();
    renderSummary();
    renderPills();
    renderAccounts();
    renderTasks();
  } catch (e) {
    setStatus('bmAccountsStatus', e.message, true);
    setStatus('bmTasksStatus', e.message, true);
  }
}

async function ensureTikTokAccountsLoaded() {
  if (state.tiktokAccounts.length) return;
  try {
    const data = await api('/tracks');
    if (Array.isArray(data.tracks)) state.tracks = data.tracks;
    state.tiktokAccounts = Array.isArray(data.accounts) ? data.accounts : [];
  } catch {
    state.tiktokAccounts = [];
  }
}

function filteredTrackTikTokAccounts() {
  const q = String($('trackAccountSearch')?.value || '').trim().toLowerCase();
  return state.tiktokAccounts.filter((a) => !q || `${a.label} ${a.username} ${a.displayName}`.toLowerCase().includes(q));
}

function renderTrackAccountList() {
  const host = $('trackAccountList');
  if (!host) return;
  const list = filteredTrackTikTokAccounts();
  $('trackAccountCount').textContent = `已选 ${state.trackSelectedAccounts.size} 个`;
  if (!state.tiktokAccounts.length) {
    host.innerHTML = '<p class="bm-status">暂无已同步的 TikTok 账号，请先到左侧「TikTok 账号」页点击一次「刷新账号」。</p>';
    return;
  }
  host.innerHTML = list.length ? list.map((a) => {
    const checked = state.trackSelectedAccounts.has(a.id);
    const initial = (String(a.username || a.label || 'T').replace(/^@/, '')[0] || 'T').toUpperCase();
    const avatar = /^https?:\/\//i.test(a.avatarUrl || '')
      ? `<img src="${esc(a.avatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : esc(initial);
    const fans = a.followers === null || a.followers === undefined ? '粉丝待同步' : `${fmt(a.followers)} 粉丝`;
    return `<label class="bm-tk-row"><input type="checkbox" data-tk-acc="${esc(a.id)}" ${checked ? 'checked' : ''}><span class="bm-tk-avatar">${avatar}</span><span class="bm-tk-info"><b>${esc(a.label)}</b><small>${esc(fans)}</small></span></label>`;
  }).join('') : '<p class="bm-status">没有匹配的 TikTok 账号。</p>';
}

async function openTrackDialog(track = null) {
  $('trackDialogTitle').textContent = track ? `编辑赛道 · ${track.name}` : '新建内容赛道';
  $('trackId').value = track?.id || '';
  $('trackName').value = track?.name || '';
  $('trackAspectRatio').value = 'auto';
  $('trackStyleNote').value = track?.styleNote || '';
  state.trackSelectedAccounts = new Set(track?.accountIds || []);
  setStatus('trackFormStatus', '');
  $('trackDialog').showModal();
}

function formatTargetDisplay(id) {
  if (!id) return '暂未绑定（先仅抓取入库）';
  const a = tiktokAccountById(id);
  if (!a) return `@${id.slice(0, 12)}`;
  const fans = a.followers === null || a.followers === undefined ? '' : ` · ${fmt(a.followers)}粉`;
  return `${a.label}${fans}`;
}

function setTargetComboOpen(open) {
  const menu = $('accTargetMenu');
  const trigger = $('accTargetTrigger');
  if (!menu || !trigger) return;
  menu.hidden = !open;
  trigger.setAttribute('aria-expanded', String(Boolean(open)));
  if (open) {
    renderTargetAccountOptions($('accId')?.value || '', $('accTargetAccount')?.value || '', state.editingPrevTargetId);
    setTimeout(() => $('accTargetSearch')?.focus(), 0);
  }
}

function renderTargetAccountOptions(editingId = '', selectedId = '', prevTargetId = '') {
  const listEl = $('accTargetList');
  if ($('accTargetDisplay')) $('accTargetDisplay').textContent = formatTargetDisplay(selectedId);
  if (!listEl) return;
  const q = String($('accTargetSearch')?.value || '').trim().toLowerCase();
  const usedBy = new Map();
  for (const a of state.accounts) {
    if (a.id !== editingId && a.targetAccountId) usedBy.set(a.targetAccountId, a.handle);
  }
  const matches = (a) => !q || `${a.label} ${a.username} ${a.displayName}`.toLowerCase().includes(q);
  const active = state.tiktokAccounts.filter((a) => (!a.retired || a.id === prevTargetId || a.id === selectedId) && matches(a));
  const retired = state.tiktokAccounts.filter((a) => a.retired && a.id !== prevTargetId && a.id !== selectedId && matches(a));
  const rowHtml = (a) => {
    const busy = usedBy.get(a.id);
    const fans = a.followers === null || a.followers === undefined ? '' : `${fmt(a.followers)}粉`;
    const tag = busy ? `多对一（已有 ${busy}）` : (a.retired ? '已弃用/限流' : fans);
    const cls = a.id === selectedId ? 'bm-combo-opt is-selected' : 'bm-combo-opt';
    return `<button type="button" class="${cls}" data-pick-target="${esc(a.id)}"><span>${esc(a.label)}</span>${tag ? `<small>${esc(tag)}</small>` : ''}</button>`;
  };
  const noneRow = !q
    ? `<button type="button" class="${!selectedId ? 'bm-combo-opt is-selected' : 'bm-combo-opt'}" data-pick-target=""><span>暂未绑定（先仅抓取入库）</span></button>`
    : '';
  const body = noneRow
    + active.map(rowHtml).join('')
    + (retired.length ? `<div class="bm-combo-group">已弃用 / 限流旧号</div>${retired.map(rowHtml).join('')}` : '');
  listEl.innerHTML = body || '<div class="bm-combo-empty">未找到匹配的 TikTok 账号</div>';
}

function syncAccountBindingSelects(currentAcc = null) {
  const editingId = currentAcc?.id || '';
  if ($('accTargetSearch')) $('accTargetSearch').value = '';
  if ($('accTargetAccount')) $('accTargetAccount').value = currentAcc?.targetAccountId || '';
  setTargetComboOpen(false);
  renderTargetAccountOptions(editingId, currentAcc?.targetAccountId || '', currentAcc?.targetAccountId || '');

  const presetSel = $('accStylePresetSelect');
  if (presetSel) {
    const catalog = state.stylePresets.length ? state.stylePresets : [
      { id: 'warm-chibi-1', label: 'Q漫暖纸风1（宝蓝卫衣男 + 珊瑚粉裙女）', fixedCharacter: true },
      { id: 'warm-chibi-2', label: 'Q漫暖纸风2（反戴帽橘夹克男 + 墨镜淡紫女）', fixedCharacter: true },
      { id: 'warm-chibi-3', label: 'Q漫暖纸风3（毛线帽姜黄外套男 + 丸子头酒红女）', fixedCharacter: true },
      { id: 'stickman-dialogue', label: '极简抽象火柴人（情景对话）', fixedCharacter: false },
      { id: 'suspense-25d', label: '2.5D暗黑悬疑（胶囊人/电影光影）', fixedCharacter: false },
      { id: 'follow-source', label: '无固定角色（跟随原片风格）', fixedCharacter: false },
    ];
    presetSel.innerHTML = catalog.map((p) => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('')
      + '<option value="__custom__">自定义新角色 IP 编号…</option>';
  }
}

function updateFetchModeUI() {
  const mode = $('accFetchMode')?.value || 'once';
  const isOnce = mode === 'once';
  document.querySelectorAll('#accFetchModeCards [data-fetch-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.fetchMode === mode);
  });
  if ($('accMaxPagesWrap')) $('accMaxPagesWrap').hidden = !isOnce;
  const pages = Math.max(1, Math.min(20, Number($('accMaxPages')?.value || 5)));
  document.querySelectorAll('#accMaxPagesWrap [data-pages-quick]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.pagesQuick) === pages);
  });
  if ($('accMaxPagesHint')) $('accMaxPagesHint').textContent = `预计最多扫描 ${pages * 35} 条，再按播放量与时长筛选`;
  if ($('accMaxItemsLabel')) $('accMaxItemsLabel').textContent = isOnce ? '本次最多入队条数' : '每日最多入队条数';
}

function updateAudioModeUI() {
  const audioMode = $('accAudioMode')?.value === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
  document.querySelectorAll('#accAudioModeCards [data-audio-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.audioMode === audioMode);
  });
}

function updateAccountBindingHints() {
  const editingId = $('accId').value;
  const targetId = $('accTargetAccount')?.value || '';
  const styleId = $('accStylePreset')?.value.trim() || '';
  const peersOnSameTarget = targetId ? state.accounts.filter((a) => a.id !== editingId && a.targetAccountId === targetId) : [];
  const targetHintEl = $('accTargetHint');
  if (peersOnSameTarget.length) {
    const names = peersOnSameTarget.slice(0, 3).map((a) => a.handle).join('、');
    setStatus('accTargetHint', `✅ 多对一合流供稿：将与 ${names}${peersOnSameTarget.length > 3 ? ` 等 ${peersOnSameTarget.length} 个对标号` : ''} 共同供稿给该 TK 号`, false);
    if (targetHintEl) { targetHintEl.hidden = false; targetHintEl.className = 'bm-status bm-hint-ok'; }
    if (!editingId && styleId === 'follow-source' && peersOnSameTarget[0]?.stylePreset && peersOnSameTarget[0].stylePreset !== 'follow-source') {
      const inherited = peersOnSameTarget[0].stylePreset;
      $('accStylePreset').value = inherited;
      const presetSel = $('accStylePresetSelect');
      if (presetSel) {
        const isKnown = [...presetSel.options].some((o) => o.value === inherited);
        presetSel.value = isKnown ? inherited : '__custom__';
        $('accStylePreset').hidden = isKnown;
      }
    }
  } else {
    setStatus('accTargetHint', '', false);
    if (targetHintEl) { targetHintEl.hidden = true; targetHintEl.className = 'bm-status'; }
  }

  const retireWrap = $('accRetireWrap');
  if (retireWrap) {
    const changed = Boolean(state.editingPrevTargetId && targetId !== state.editingPrevTargetId);
    retireWrap.hidden = !changed;
  }

  const currentStyleId = $('accStylePreset')?.value.trim() || '';
  const presetMeta = state.stylePresets.find((p) => p.id === currentStyleId);
  const crossAccountConflict = (presetMeta?.fixedCharacter && currentStyleId)
    ? state.accounts.find((a) => a.id !== editingId && a.stylePreset === currentStyleId && (!targetId || a.targetAccountId !== targetId))
    : null;
  const styleHintEl = $('accStyleHint');
  setStatus('accStyleHint', crossAccountConflict ? `⚠️ 跨号撞脸提醒：${stylePresetLabel(currentStyleId)} 已被其他 TK 号的对标 ${crossAccountConflict.handle} 使用。` : '', Boolean(crossAccountConflict));
  if (styleHintEl) {
    styleHintEl.hidden = !crossAccountConflict;
    styleHintEl.className = crossAccountConflict ? 'bm-status bm-hint-warn' : 'bm-status';
  }
}

async function openAccountDialog(account = null) {
  await ensureTikTokAccountsLoaded();
  syncTrackSelects();
  syncAccountBindingSelects(account);
  const defaultSource = account?.importSource || state.importSource || state.tracks[0]?.id || 'warm-chibi-1';
  const tr = trackById(defaultSource);
  const presetVal = account?.stylePreset || (defaultSource.startsWith('warm-chibi') ? defaultSource : 'follow-source');
  state.editingPrevTargetId = account?.targetAccountId || '';
  $('accountDialogTitle').textContent = account ? `编辑对标账号 · ${account.handle}` : '添加对标账号（支持多对一供稿）';
  $('accId').value = account?.id || '';
  $('accPlatform').value = account?.platform || 'tiktok';
  $('accHandle').value = account?.handle || '';
  $('accDisplayName').value = account?.displayName || '';
  $('accProfileUrl').value = account?.profileUrl || '';
  $('accTrackSelect').value = tr ? tr.id : '';
  $('accImportSource').value = defaultSource;
  $('accStylePreset').value = presetVal;
  const presetSel = $('accStylePresetSelect');
  if (presetSel) {
    const isKnown = [...presetSel.options].some((o) => o.value === presetVal);
    presetSel.value = isKnown ? presetVal : '__custom__';
    $('accStylePreset').hidden = isKnown;
  }
  $('accAspectRatio').value = account?.aspectRatio || ($('accPlatform').value === 'youtube' ? '16:9' : '9:16');
  if ($('accFetchMode')) $('accFetchMode').value = account ? (account.fetchMode === 'once' ? 'once' : 'daily') : 'once';
  if ($('accMaxPages')) $('accMaxPages').value = String(account?.maxPages || 5);
  if ($('accAudioMode')) $('accAudioMode').value = account?.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
  $('accMinViews').value = account ? String(account.minViews) : '100000';
  $('accMinDuration').value = account ? String(account.minDurationSec) : '60';
  $('accMaxDaily').value = account ? String(account.maxDailyItems) : '15';
  $('accAutoEnable').checked = Boolean(account?.autoEnableReady);
  $('accEnabled').checked = account ? Boolean(account.enabled) : true;
  if ($('accRetirePrev')) $('accRetirePrev').checked = true;
  $('accNotes').value = account?.notes || '';
  setStatus('accountFormStatus', '');
  updateFetchModeUI();
  updateAudioModeUI();
  updateAccountBindingHints();
  $('accountDialog').showModal();
}

function openEnqueueDialog(accountId = '') {
  syncTrackSelects();
  syncEnqueueAccountSelect(accountId);
  const acc = state.accounts.find((a) => a.id === accountId);
  const defaultSource = acc?.importSource || state.importSource || state.tracks[0]?.id || 'warm-chibi-1';
  const tr = trackById(defaultSource);
  $('enqTrackSelect').value = tr ? tr.id : '';
  $('enqImportSource').value = defaultSource;
  $('enqStylePreset').value = acc?.stylePreset || defaultSource;
  $('enqAspectRatio').value = acc?.aspectRatio || (tr && tr.aspectRatio !== 'auto' ? tr.aspectRatio : '16:9');
  $('enqUrls').value = '';
  setStatus('enqueueFormStatus', '');
  $('enqueueDialog').showModal();
}

document.querySelectorAll('[data-bm-tab]').forEach((btn) => {
  btn.addEventListener('click', () => setTab(btn.dataset.bmTab));
});
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => btn.closest('dialog')?.close());
});
$('bmSourcePills').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-bm-source]');
  if (!btn) return;
  state.importSource = btn.dataset.bmSource || '';
  load();
});
$('bmRefreshAccounts').addEventListener('click', load);
$('bmRefreshTasks').addEventListener('click', load);
$('bmTaskStatus').addEventListener('change', () => { state.status = $('bmTaskStatus').value; load(); });
$('bmTaskFilters').addEventListener('submit', (e) => { e.preventDefault(); state.query = $('bmTaskQuery').value.trim(); load(); });
$('openAccountBtn').addEventListener('click', () => openAccountDialog(null));
$('openEnqueueBtn').addEventListener('click', () => openEnqueueDialog(''));
$('openTrackBtn')?.addEventListener('click', () => openTrackDialog(null));
$('bmTracksRefresh')?.addEventListener('click', load);

async function runSync(path, triggerBtn, label, mode = 'recent') {
  const idleLabel = triggerBtn?.textContent || '抓爆款';
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = mode === 'history' ? '挖掘中…' : '抓取中…'; }
  setStatus('bmAccountsStatus', `正在通过 TikHub ${mode === 'history' ? '翻页挖掘历史爆款（最多 100 条）：' : '扫描新爆款：'}${label}…`);
  try {
    const body = { ...(path === '/sync' && state.importSource ? { importSource: state.importSource } : {}), mode };
    const res = await api(path, 'POST', body);
    await load();
    const errNote = res.errors?.length ? ` · 异常 ${res.errors.length} 个（${res.errors[0]}）` : '';
    const msg = `${mode === 'history' ? '历史爆款挖掘' : '抓取'}完成：扫描 ${res.scannedAccounts} 个对标号，新增 ${res.createdCount} 条达标爆款入队，跳过重复 ${res.duplicateCount} 条、未达门槛 ${res.skippedThreshold} 条${errNote}。`;
    setStatus('bmAccountsStatus', msg, Boolean(res.errors?.length && !res.createdCount));
    if (res.createdCount > 0) setTab('tasks');
  } catch (err) {
    setStatus('bmAccountsStatus', err.message || '抓取失败', true);
  } finally {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = idleLabel; }
  }
}

async function saveAutomationSwitch(patch) {
  try {
    const res = await api('/automation', 'PATCH', patch);
    state.automation = res.automation || state.automation;
    renderAutomation();
    globalThis.LFUI?.toast('自动化开关已保存。');
  } catch (err) {
    renderAutomation();
    globalThis.LFUI?.toast(err.message || '保存失败', true);
  }
}
$('bmAutoScanToggle')?.addEventListener('change', (e) => saveAutomationSwitch({ autoScanEnabled: e.target.checked }));
$('bmAutoRemakeToggle')?.addEventListener('change', (e) => saveAutomationSwitch({ autoRemakeEnabled: e.target.checked }));

$('bmTrackCards')?.addEventListener('click', async (e) => {
  if (e.target.closest('a')) return;
  const toggleBtn = e.target.closest('[data-toggle-track]');
  if (toggleBtn) {
    const tr = trackById(toggleBtn.dataset.toggleTrack);
    if (!tr) return;
    toggleBtn.disabled = true;
    try {
      await api(`/tracks/${encodeURIComponent(tr.id)}`, 'PATCH', { enabled: tr.enabled === false });
      await load();
      globalThis.LFUI?.toast(tr.enabled === false ? `已开启赛道「${tr.name}」` : `已暂停赛道「${tr.name}」（自动扫号与复刻将跳过该赛道）`);
    } catch (err) {
      setStatus('bmTracksStatus', err.message, true);
    } finally {
      toggleBtn.disabled = false;
    }
    return;
  }
  const editBtn = e.target.closest('[data-edit-track]');
  if (editBtn) {
    const tr = trackById(editBtn.dataset.editTrack);
    if (tr) openTrackDialog(tr);
    return;
  }
  const delBtn = e.target.closest('[data-delete-track]');
  if (delBtn) {
    const tr = trackById(delBtn.dataset.deleteTrack);
    if (!tr || !confirm(`确定删除赛道「${tr.name}」？已录入的对标账号和素材不会丢失。`)) return;
    try {
      await api(`/tracks/${encodeURIComponent(tr.id)}`, 'DELETE');
      if (state.importSource === tr.id) state.importSource = '';
      await load();
    } catch (err) {
      setStatus('bmTracksStatus', err.message, true);
    }
    return;
  }
  const card = e.target.closest('[data-select-track]');
  if (card) {
    state.importSource = card.dataset.selectTrack || '';
    load();
  }
});

$('trackAccountSearch')?.addEventListener('input', renderTrackAccountList);
$('trackAccountList')?.addEventListener('change', (e) => {
  const cb = e.target.closest('[data-tk-acc]');
  if (!cb) return;
  if (cb.checked) state.trackSelectedAccounts.add(cb.dataset.tkAcc);
  else state.trackSelectedAccounts.delete(cb.dataset.tkAcc);
  $('trackAccountCount').textContent = `已选 ${state.trackSelectedAccounts.size} 个`;
});
$('trackSelectVisibleBtn')?.addEventListener('click', () => {
  for (const a of filteredTrackTikTokAccounts()) state.trackSelectedAccounts.add(a.id);
  renderTrackAccountList();
});
$('trackClearSelectedBtn')?.addEventListener('click', () => {
  state.trackSelectedAccounts.clear();
  renderTrackAccountList();
});

$('trackForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('trackId').value.trim();
  const payload = {
    name: $('trackName').value.trim(),
    aspectRatio: $('trackAspectRatio').value,
    styleNote: $('trackStyleNote').value.trim(),
    accountIds: [...state.trackSelectedAccounts],
  };
  $('trackSaveBtn').disabled = true;
  setStatus('trackFormStatus', '正在保存赛道…');
  try {
    const res = await api(id ? `/tracks/${encodeURIComponent(id)}` : '/tracks', id ? 'PATCH' : 'POST', payload);
    $('trackDialog').close();
    if (!id && res.track?.id) state.importSource = res.track.id;
    await load();
  } catch (err) {
    setStatus('trackFormStatus', err.message, true);
  } finally {
    $('trackSaveBtn').disabled = false;
  }
});

$('accTrackSelect')?.addEventListener('change', () => {
  const tr = trackById($('accTrackSelect').value);
  if (!tr) return;
  $('accImportSource').value = tr.id;
  if (tr.aspectRatio !== 'auto') $('accAspectRatio').value = tr.aspectRatio;
});
$('accTargetTrigger')?.addEventListener('click', () => {
  const isOpen = !$('accTargetMenu')?.hidden;
  setTargetComboOpen(!isOpen);
});
$('accTargetSearch')?.addEventListener('input', () => {
  const editingId = $('accId')?.value || '';
  const currentVal = $('accTargetAccount')?.value || '';
  renderTargetAccountOptions(editingId, currentVal, state.editingPrevTargetId);
});
$('accTargetList')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-target]');
  if (!btn) return;
  const val = btn.dataset.pickTarget || '';
  if ($('accTargetAccount')) $('accTargetAccount').value = val;
  if ($('accTargetDisplay')) $('accTargetDisplay').textContent = formatTargetDisplay(val);
  setTargetComboOpen(false);
  updateAccountBindingHints();
});
$('accountDialog')?.addEventListener('click', (e) => {
  if (!$('accTargetMenu')?.hidden && !e.target.closest('#accTargetCombo')) {
    setTargetComboOpen(false);
  }
});
$('accStylePresetSelect')?.addEventListener('change', () => {
  const v = $('accStylePresetSelect').value;
  const isCustom = v === '__custom__';
  $('accStylePreset').hidden = !isCustom;
  if (!isCustom) $('accStylePreset').value = v;
  else { $('accStylePreset').value = ''; $('accStylePreset').focus(); }
  updateAccountBindingHints();
});
$('accStylePreset')?.addEventListener('input', updateAccountBindingHints);
$('accFetchModeCards')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-fetch-mode]');
  if (!btn) return;
  const mode = btn.dataset.fetchMode === 'once' ? 'once' : 'daily';
  if ($('accFetchMode')) $('accFetchMode').value = mode;
  if (mode === 'once' && Number($('accMaxDaily').value) <= 5) {
    $('accMaxDaily').value = '15';
  }
  updateFetchModeUI();
});
$('accAudioModeCards')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-audio-mode]');
  if (!btn) return;
  if ($('accAudioMode')) $('accAudioMode').value = btn.dataset.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
  updateAudioModeUI();
});
$('accMaxPagesWrap')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pages-quick]');
  if (!btn || !$('accMaxPages')) return;
  $('accMaxPages').value = String(btn.dataset.pagesQuick);
  updateFetchModeUI();
});
$('accMaxPages')?.addEventListener('input', updateFetchModeUI);
$('enqTrackSelect')?.addEventListener('change', () => {
  const tr = trackById($('enqTrackSelect').value);
  if (!tr) return;
  $('enqImportSource').value = tr.id;
  $('enqStylePreset').value = tr.id;
  if (tr.aspectRatio !== 'auto') $('enqAspectRatio').value = tr.aspectRatio;
});

$('enqAccount').addEventListener('change', () => {
  const acc = state.accounts.find((a) => a.id === $('enqAccount').value);
  if (!acc) return;
  $('enqImportSource').value = acc.importSource;
  $('enqStylePreset').value = acc.stylePreset;
  $('enqAspectRatio').value = acc.aspectRatio;
});

$('accountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('accId').value;
  const payload = {
    platform: $('accPlatform').value,
    handle: $('accHandle').value.trim(),
    displayName: $('accDisplayName').value.trim(),
    profileUrl: $('accProfileUrl').value.trim(),
    importSource: $('accImportSource').value.trim().toLowerCase(),
    stylePreset: $('accStylePreset').value.trim(),
    targetAccountId: $('accTargetAccount')?.value || '',
    retirePreviousAccount: Boolean($('accRetirePrev')?.checked && state.editingPrevTargetId && ($('accTargetAccount')?.value || '') !== state.editingPrevTargetId),
    fetchMode: $('accFetchMode')?.value === 'once' ? 'once' : 'daily',
    maxPages: Number($('accMaxPages')?.value || 5),
    audioMode: $('accAudioMode')?.value === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original',
    aspectRatio: $('accPlatform').value === 'youtube' ? '16:9' : '9:16',
    minViews: Number($('accMinViews').value || 0),
    minDurationSec: Number($('accMinDuration').value || 0),
    maxDailyItems: Number($('accMaxDaily').value || 5),
    autoEnableReady: $('accAutoEnable').checked,
    enabled: $('accEnabled').checked,
    notes: $('accNotes').value.trim()
  };
  $('accountSaveBtn').disabled = true;
  setStatus('accountFormStatus', '正在保存…');
  try {
    const res = await api(id ? `/accounts/${id}` : '/accounts', id ? 'PATCH' : 'POST', payload);
    $('accountDialog').close();
    await load();
    if (!id && payload.platform === 'tiktok' && payload.enabled && res?.account?.id) {
      const btn = document.querySelector(`[data-sync-account="${res.account.id}"]`);
      runSync(`/accounts/${res.account.id}/sync`, btn, res.account.handle, payload.fetchMode === 'once' ? 'history' : 'recent');
    }
  } catch (err) {
    setStatus('accountFormStatus', err.message, true);
  } finally {
    $('accountSaveBtn').disabled = false;
  }
});

$('enqueueForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const lines = $('enqUrls').value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return setStatus('enqueueFormStatus', '请至少输入一条视频链接。', true);
  const payload = {
    benchmarkAccountId: $('enqAccount').value || '',
    importSource: $('enqImportSource').value.trim().toLowerCase(),
    stylePreset: $('enqStylePreset').value.trim(),
    aspectRatio: $('enqAspectRatio').value,
    items: lines.map((videoUrl) => ({ videoUrl }))
  };
  $('enqueueSaveBtn').disabled = true;
  setStatus('enqueueFormStatus', '正在加入队列…');
  try {
    const res = await api('/tasks', 'POST', payload);
    $('enqueueDialog').close();
    setTab('tasks');
    await load();
    setStatus('bmTasksStatus', `已新增 ${res.createdCount} 条待复刻任务${res.duplicateCount ? `，自动跳过 ${res.duplicateCount} 条重复链接` : ''}。`);
  } catch (err) {
    setStatus('enqueueFormStatus', err.message, true);
  } finally {
    $('enqueueSaveBtn').disabled = false;
  }
});

$('bmAccountsRows').addEventListener('click', async (e) => {
  const syncBtn = e.target.closest('[data-sync-account]');
  if (syncBtn) {
    const acc = state.accounts.find((a) => a.id === syncBtn.dataset.syncAccount);
    if (acc) runSync(`/accounts/${acc.id}/sync`, syncBtn, acc.handle, acc.fetchMode === 'once' ? 'history' : 'recent');
    return;
  }
  const histBtn = e.target.closest('[data-sync-history]');
  if (histBtn) {
    const acc = state.accounts.find((a) => a.id === histBtn.dataset.syncHistory);
    if (acc) runSync(`/accounts/${acc.id}/sync`, histBtn, acc.handle, 'history');
    return;
  }
  const enq = e.target.closest('[data-enqueue-account]');
  if (enq) return openEnqueueDialog(enq.dataset.enqueueAccount);
  const edit = e.target.closest('[data-edit-account]');
  if (edit) {
    const acc = state.accounts.find((a) => a.id === edit.dataset.editAccount);
    if (acc) openAccountDialog(acc);
    return;
  }
  const toggle = e.target.closest('[data-toggle-account]');
  if (toggle) {
    const acc = state.accounts.find((a) => a.id === toggle.dataset.toggleAccount);
    if (!acc) return;
    try {
      await api(`/accounts/${acc.id}`, 'PATCH', { enabled: !acc.enabled });
      await load();
    } catch (err) {
      setStatus('bmAccountsStatus', err.message, true);
    }
    return;
  }
  const del = e.target.closest('[data-delete-account]');
  if (del) {
    const acc = state.accounts.find((a) => a.id === del.dataset.deleteAccount);
    if (!acc || !confirm(`确定删除对标账号 ${acc.handle}？已有待复刻记录会保留。`)) return;
    try {
      await api(`/accounts/${acc.id}`, 'DELETE');
      await load();
    } catch (err) {
      setStatus('bmAccountsStatus', err.message, true);
    }
  }
});

$('bmTasksRows').addEventListener('click', async (e) => {
  const retry = e.target.closest('[data-retry-task]');
  if (retry) {
    try {
      await api(`/tasks/${retry.dataset.retryTask}`, 'PATCH', { status: 'pending' });
      await load();
    } catch (err) {
      setStatus('bmTasksStatus', err.message, true);
    }
    return;
  }
  const skip = e.target.closest('[data-skip-task]');
  if (skip) {
    try {
      await api(`/tasks/${skip.dataset.skipTask}`, 'PATCH', { status: 'skipped' });
      await load();
    } catch (err) {
      setStatus('bmTasksStatus', err.message, true);
    }
    return;
  }
  const del = e.target.closest('[data-delete-task]');
  if (del) {
    if (!confirm('确定删除这条待复刻任务？')) return;
    try {
      await api(`/tasks/${del.dataset.deleteTask}`, 'DELETE');
      await load();
    } catch (err) {
      setStatus('bmTasksStatus', err.message, true);
    }
  }
});

setTab(state.tab);
load();
