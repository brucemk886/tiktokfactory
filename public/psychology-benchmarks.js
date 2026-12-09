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
  accounts: [],
  tasks: [],
  facets: [],
  summary: {}
};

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

function renderPills() {
  const host = $('bmSourcePills');
  if (!state.facets.length && !state.importSource) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  const total = state.facets.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const pills = [{ value: '', label: '全部赛道', count: total }, ...state.facets.map((f) => ({ value: f.value, label: f.value, count: f.total }))];
  if (state.importSource && !pills.some((p) => p.value === state.importSource)) {
    pills.push({ value: state.importSource, label: state.importSource, count: 0 });
  }
  host.hidden = false;
  host.innerHTML = pills.map((p) =>
    `<button type="button" data-bm-source="${esc(p.value)}" aria-pressed="${String(state.importSource === p.value)}">${esc(p.label)} <span>${p.count}</span></button>`
  ).join('');
}

function renderAccounts() {
  const rows = state.accounts;
  $('bmAccountsRows').innerHTML = rows.length ? rows.map((a) => `
    <tr>
      <td>
        <span class="bm-badge is-${esc(a.platform)}">${a.platform === 'youtube' ? 'YouTube' : 'TikTok'}</span>
        <strong> ${esc(a.handle)}</strong>
        ${a.displayName ? `<small>${esc(a.displayName)}</small>` : ''}
        <small><a href="${esc(a.profileUrl)}" target="_blank" rel="noopener noreferrer">打开主页 ↗</a> · 上次同步：${esc(stamp(a.lastSyncedAt))}</small>
        ${a.notes ? `<small>${esc(a.notes)}</small>` : ''}
      </td>
      <td><span class="bm-badge is-source">${esc(a.importSource)}</span></td>
      <td>
        <strong>${esc(a.stylePreset)}</strong>
        <small>画幅 ${esc(a.aspectRatio)} · ${a.autoEnableReady ? '回传自动启用' : '回传待人工确认'}</small>
      </td>
      <td>
        播放 ≥ ${fmt(a.minViews)}
        <small>${a.minDurationSec ? `时长 ≥ ${a.minDurationSec} 秒` : '不限时长'} · 每日最多 ${a.maxDailyItems} 条</small>
      </td>
      <td>
        待复刻 ${a.pendingCount} · 生产中 ${a.claimedCount}
        <small>已完成 ${a.doneCount} · 失败 ${a.failedCount}</small>
      </td>
      <td><span class="bm-badge ${a.enabled ? 'is-on' : 'is-off'}">${a.enabled ? '启用中' : '已暂停'}</span></td>
      <td>
        <div class="bm-row-actions">
          <button type="button" data-enqueue-account="${esc(a.id)}">录入视频</button>
          <button type="button" data-edit-account="${esc(a.id)}">编辑</button>
          <button type="button" data-toggle-account="${esc(a.id)}">${a.enabled ? '暂停' : '启用'}</button>
          <button type="button" class="bm-danger" data-delete-account="${esc(a.id)}">删除</button>
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="7">还没有添加对标账号。点击右上角「＋ 添加对标账号」绑定一个对标源即可开始。</td></tr>';
  setStatus('bmAccountsStatus', `共 ${rows.length} 个对标账号${state.importSource ? `（赛道：${state.importSource}）` : ''}`);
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
        <span class="bm-badge is-source">${esc(t.importSource)}</span>
        <small>${esc(t.stylePreset)} · ${esc(t.aspectRatio)}</small>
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
    state.facets = data.importSources || [];
    state.accounts = data.accounts || [];
    state.tasks = data.tasks || [];
    renderSummary();
    renderPills();
    renderAccounts();
    renderTasks();
  } catch (e) {
    setStatus('bmAccountsStatus', e.message, true);
    setStatus('bmTasksStatus', e.message, true);
  }
}

function openAccountDialog(account = null) {
  $('accountDialogTitle').textContent = account ? `编辑对标账号 · ${account.handle}` : '添加对标账号';
  $('accId').value = account?.id || '';
  $('accPlatform').value = account?.platform || 'tiktok';
  $('accHandle').value = account?.handle || '';
  $('accDisplayName').value = account?.displayName || '';
  $('accProfileUrl').value = account?.profileUrl || '';
  $('accImportSource').value = account?.importSource || state.importSource || 'warm-chibi-1';
  $('accStylePreset').value = account?.stylePreset || account?.importSource || 'warm-chibi-1';
  $('accAspectRatio').value = account?.aspectRatio || '9:16';
  $('accMinViews').value = account ? String(account.minViews) : '50000';
  $('accMinDuration').value = account ? String(account.minDurationSec) : '60';
  $('accMaxDaily').value = account ? String(account.maxDailyItems) : '5';
  $('accAutoEnable').checked = Boolean(account?.autoEnableReady);
  $('accEnabled').checked = account ? Boolean(account.enabled) : true;
  $('accNotes').value = account?.notes || '';
  setStatus('accountFormStatus', '');
  $('accountDialog').showModal();
}

function openEnqueueDialog(accountId = '') {
  syncEnqueueAccountSelect(accountId);
  const acc = state.accounts.find((a) => a.id === accountId);
  $('enqImportSource').value = acc?.importSource || state.importSource || 'warm-chibi-1';
  $('enqStylePreset').value = acc?.stylePreset || acc?.importSource || 'warm-chibi-1';
  $('enqAspectRatio').value = acc?.aspectRatio || '9:16';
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
    aspectRatio: $('accAspectRatio').value,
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
    await api(id ? `/accounts/${id}` : '/accounts', id ? 'PATCH' : 'POST', payload);
    $('accountDialog').close();
    await load();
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
