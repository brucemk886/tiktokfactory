function sourceDayWindow(from,to=from){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||''))return '暂无时间范围';
 const end=new Date(Date.parse(to+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 return from+' 08:00 至 '+end+' 08:00（北京时间）';
}

const REPORT_PATH = location.pathname.replace(/\/$/, "");
const MODULE_FROM_PATH = {
  "/novel-ops-report": "novel-promotion",
  "/mid-video-ops-report": "mid-video",
  "/psychology-ops-report": "psychology",
  "/psychology-effects": "psychology",
};

const MODULE_LABEL = {
  "novel-promotion": "小说推文",
  "mid-video": "中视频",
  "psychology": "心理学",
};

function reportNoun() {
  if (location.pathname.replace(/\/$/, "") === "/psychology-effects") return "数据概览";
  return state.module === "novel-promotion" ? "数据概览" : "运营报表";
}

function reportTitle() {
  return reportNoun() === "数据概览"
    ? "数据概览"
    : `${MODULE_LABEL[state.module] || "项目"} · 运营报表`;
}

function reportCopy(project = {}) {
  if (state.module === "novel-promotion") {
    return project.name
      ? `${project.name} 看项目账号的发布和播放，不区分是不是小说内容。`
      : "看小说推文项目账号的发布和播放，不区分是不是小说内容。";
  }
  if (REPORT_PATH === "/psychology-effects") return "查看心理学项目账号的发布、播放、互动与主页访问数据。";
  return project.name
    ? `${project.name} 按今天、昨天、近7天和最近30天看分组发布和播放。`
    : "这个模块还没有项目。";
}

const IS_PSYCHOLOGY_OVERVIEW = REPORT_PATH === "/psychology-effects";
const IS_STANDALONE_ONE = REPORT_PATH === "/tiktok-one-report";
const PAGE_SIZE = 10;
const PAGE_BUCKETS = { high: "highView", low: "lowView", normal: "midView" };
const PRESET_PERIODS = ["today", "yesterday", "7d", "30d"];
const params = new URLSearchParams(location.search);
const todayKey = shanghaiDateKey();
const state = {
  module: MODULE_FROM_PATH[REPORT_PATH] || params.get("module") || "",
  period: normalizePeriodParam(params.get("period")),
  groupId: params.get("group") || "",
  fromKey: params.get("from") || params.get("date") || "",
  toKey: params.get("to") || params.get("date") || "",
  media: IS_PSYCHOLOGY_OVERVIEW&&["photo","video","unknown"].includes(params.get("media"))?params.get("media"):"all",
  data: null,
  loadedScope: null,
  traffic: null,
  trafficStatus: "pending",
  trafficPage: 1,
  pages: { high: 1, low: 1, normal: 1 },
  activeTab: ["high", "low", "anomaly"].includes(params.get("tab")) ? params.get("tab") : "high",
};

if (IS_PSYCHOLOGY_OVERVIEW && state.fromKey && state.toKey) {
  syncPeriodFromDates();
} else if (PRESET_PERIODS.includes(state.period) || !state.fromKey || !state.toKey) {
  applyPeriodRange(PRESET_PERIODS.includes(state.period) ? state.period : "today");
} else {
  syncPeriodFromDates();
}

let reportRequest = 0;
let reportController;

bindToolbar();
if (document.documentElement?.classList.contains("psychology-module")) document.body?.classList.add("psychology-module");
if (IS_PSYCHOLOGY_OVERVIEW) document.body?.classList.add("psychology-effects-page");
if(!IS_STANDALONE_ONE&&(!IS_PSYCHOLOGY_OVERVIEW||params.get('channel')!=='tiktok-one'))loadReport();

function bindToolbar() {
  if(IS_PSYCHOLOGY_OVERVIEW){const select=document.querySelector('#effectsMedia');select.value=state.media;select.addEventListener('change',()=>{state.media=select.value;syncQuery();loadReport();});}

  document.querySelectorAll("[data-result-tab]").forEach((button, index, buttons) => {
    button.addEventListener("click", () => selectResultTab(button.dataset.resultTab));
    button.addEventListener("keydown", (event) => {
      const next = event.key === "ArrowRight" ? (index + 1) % buttons.length
        : event.key === "ArrowLeft" ? (index + buttons.length - 1) % buttons.length
        : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      buttons[next].focus();
      selectResultTab(buttons[next].dataset.resultTab);
    });
  });
  updateResultTabs();
  document.querySelectorAll("#periodTabs [data-period]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.period === state.period);
    button.addEventListener("click", () => {
      applyPeriodRange(button.dataset.period);
      markActivePeriod();
      if (state.period === "range") return;
      syncQuery();
      loadReport();
    });
  });
  document.querySelector("#groupSelect")?.addEventListener("change", (event) => {
    state.groupId = event.target.value;
  });
  document.querySelector("#queryBtn")?.addEventListener("click", () => {
    if (readFilters() === false) return;
    syncQuery();
    loadReport();
  });
  document.querySelector("#projectReportToggle")?.addEventListener("change", (event) => {
    const projectId = state.data?.project?.id;
    if (!projectId) {
      event.target.checked = !event.target.checked;
      return;
    }
    toggleProjectReport(projectId, event.target.checked);
  });
  markActivePeriod();
}

async function loadReport() {
  const requestId = ++reportRequest;
  reportController?.abort();
  const controller = new AbortController();
  reportController = controller;
  const title = document.querySelector("#pageTitle");
  const copy = document.querySelector("#pageCopy");
  const meta = document.querySelector("#reportMeta");
  if (!state.module) {
    title.textContent = "运营报表";
    copy.textContent = "请从小说推文、中视频或心理学模块进入。";
    meta.textContent = "还没有指定项目。";
    renderEmpty("运营报表按项目和分组分别落库。");
    return;
  }
  title.textContent = reportTitle();
  document.title = title.textContent;
  meta.textContent = "正在读取报表…";
  document.querySelector("#publishStatus").textContent = "";
  state.data = null;
  state.loadedScope = null;
  renderEmpty("正在读取报表…");
  try {
    const query = new URLSearchParams({ module: state.module, period: state.period, view: "analytics" });
    if(IS_PSYCHOLOGY_OVERVIEW)query.set("media",state.media);
    if (state.groupId) query.set("group", state.groupId);
    if (state.fromKey) query.set("from", state.fromKey);
    if (state.toKey) query.set("to", state.toKey);
    if (REPORT_PATH === "/psychology-effects") void loadTraffic(query, requestId, controller.signal);
    const publishQuery = new URLSearchParams(query);
    publishQuery.set("view", "publish");
    // Start both reads together; slow receipts never delay rendering analytics.
    const publishPromise = fetch(`/api/official-tiktok/ops-report?${publishQuery}`, { cache: "no-store", signal: controller.signal })
      .then(async response => ({ ok: response.ok, data: await response.json() }))
      .catch(() => ({ ok: false, data: {} }));
    const response = await fetch(`/api/official-tiktok/ops-report?${query}`, { cache: "no-store", signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (requestId !== reportRequest) return;
    if (!response.ok) throw new Error(data.error || "读取报表失败。");
    state.data = data;
    state.loadedScope = {
      groupId: String(data.report?.groupId ?? query.get("group") ?? ""),
      fromKey: data.report?.fromKey || query.get("from") || "",
      toKey: data.report?.toKey || query.get("to") || "",
    };
    if (!state.groupId && data.report?.groupId) state.groupId = data.report.groupId;
    if (IS_PSYCHOLOGY_OVERVIEW && data.report?.fromKey && data.report?.toKey) {
      state.fromKey = data.report.fromKey;
      state.toKey = data.report.toKey;
      syncPeriodFromDates();
    } else if (PRESET_PERIODS.includes(data.report?.period)) {
      applyPeriodRange(data.report.period);
    } else {
      if (data.report?.fromKey) state.fromKey = data.report.fromKey;
      if (data.report?.toKey) state.toKey = data.report.toKey;
      if (data.report?.period) state.period = normalizePeriodParam(data.report.period);
    }
    state.pages = { high: 1, low: 1, normal: 1 };
    render();
    if (data.publishStatus === "pending" && data.report?.enabled) {
      void loadPublishOutcome(publishPromise, requestId, controller.signal);
    }
  } catch (error) {
    if (requestId !== reportRequest || controller.signal.aborted) return;
    meta.textContent = error.message || "读取报表失败。";
    renderEmpty(error.message || "读取报表失败。");
  }
}

async function loadPublishOutcome(publishPromise, requestId, signal) {
  try {
    const { ok, data } = await publishPromise;
    if (requestId !== reportRequest) return;
    if (!ok || data.publishStatus !== "ready") throw new Error("publish unavailable");
    state.data.report.summary = { ...state.data.report.summary, ...data.report.summary };
    state.data.publishStatus = "ready";
  } catch (error) {
    if (requestId !== reportRequest || signal.aborted) return;
    state.data.publishStatus = "unavailable";
  }
  renderSummary();
}

function render() {
  const data = state.data || {};
  const project = data.project || {};
  const groups = data.groups || [];
  const report = data.report || {};
  const scopeName = reportScopeName(report, groups);
  document.querySelector("#pageCopy").textContent = reportCopy(project);
  fillSelects(data);
  markActivePeriod();
  bindReportToggle(project);
  renderProjectBar(project, groups);
  if (!report.enabled) {
    document.querySelector("#reportMeta").textContent = `这个项目还没打开${reportNoun()}。`;
    renderEmpty("打开最上方的开关后，会按项目和分组分别统计 0 播、低播、高播和均播。");
    return;
  }
  if (report.missing) {
    document.querySelector("#reportMeta").textContent = `${rangeLabel(report)} · ${scopeName} · 还没有这一段的落库快照`;
    renderEmpty("这一段还没有落库快照。改成当天查询，或等定时任务跑完后再看。");
    return;
  }
  const summary = report.summary || {};
  const sourceLabel = data.source === "snapshot" ? "历史快照" : "实时查询";
  document.querySelector("#reportMeta").textContent = `${rangeLabel(report)} · ${scopeName} · ${sourceLabel} · 低播 < ${report.thresholds?.lowView || 200} · 高播 ≥ ${report.thresholds?.highView || 1000}`;
  if(IS_PSYCHOLOGY_OVERVIEW)renderMediaComparison(report.mediaBreakdown,report.media,'overview');
  renderSummary();
  renderAnomalies(report.anomalyAccounts || [], report.buckets?.zeroView || []);
  updateResultTabs();
  renderBucket("highSection", "高播视频", `播放达到 ${report.thresholds?.highView || 1000} 以上。`, report.buckets?.highView || [], "high");
  renderBucket("lowSection", "低播视频", `播放低于 ${report.thresholds?.lowView || 200}。`, report.buckets?.lowView || [], "low");
  if (!Array.isArray(report.buckets?.midView) && Number(summary.midView) > 0) {
    document.querySelector("#normalSection").innerHTML = '<div class="empty">该历史快照未保存正常播放视频明细，请选择今天、昨天、近7天或最近30天查询。</div>';
  } else {
    renderBucket("normalSection", "正常播放视频", `播放 ≥ ${report.thresholds?.lowView || 200} 且 < ${report.thresholds?.highView || 1000}。`, report.buckets?.midView || [], "normal");
  }
}

function loadedReportGroupId(report) {
  return String(report.groupId ?? state.loadedScope?.groupId ?? state.groupId ?? "");
}

function reportScopeName(report, groups) {
  if (REPORT_PATH === "/psychology-effects") {
    const groupId = loadedReportGroupId(report);
    if (!groupId) return "心理学全部分组";
    const groupName = report.groupName && report.groupName !== "全部项目"
      ? report.groupName : groups.find((item) => item.id === groupId)?.name;
    return `心理学 · ${groupName || "所选分组"}`;
  }
  return report.groupName || (state.groupId ? groups.find((item) => item.id === state.groupId)?.name : "全部项目") || "全部项目";
}

function renderSummary() {
  const report = state.data?.report || {};
  const status = state.data?.publishStatus;
  const publishNumber = value => status === "pending" || status === "unavailable" ? "—" : formatNumber(value);
  document.querySelector("#publishStatus").textContent = status === "pending"
    ? "发布结果读取中…" : status === "unavailable" ? "发布结果暂时不可用，点击查询重试。" : "";
  const summary = report.summary || {};
  if (IS_PSYCHOLOGY_OVERVIEW) {
    if (!report.enabled || report.missing) return;
    renderEffectsSummary(summary, value => status === "pending" || status === "unavailable" || value == null ? "—" : formatNumber(value));
    return;
  }
  document.querySelector("#summaryGrid").innerHTML = [
    ["发布总数", publishNumber(summary.publishTotal ?? ((Number(summary.publishSuccess) || 0) + (Number(summary.publishFailed) || 0)))],
    ["发布视频", formatNumber(summary.published)],
    ["发布成功", publishNumber(summary.publishSuccess)],
    ["发布失败", publishNumber(summary.publishFailed)],
    ["风控账号", publishNumber(summary.riskAccountCount)],
    ["0 播", formatNumber(summary.zeroView)],
    ["低播", formatNumber(summary.lowView)],
    ["高播", formatNumber(summary.highView)],
    ["总播放", formatNumber(summary.views)],
    ...(REPORT_PATH === "/psychology-effects" ? [
      ["主页访问次数", state.traffic?.summary?.profileViews == null ? "—" : formatNumber(state.traffic.summary.profileViews), "按北京08:00至次日08:00的官方日报统计，数据有延迟；覆盖情况见底部明细。"],
      ["主页访问比", state.traffic?.summary?.ratio == null ? "—" : `${(state.traffic.summary.ratio * 100).toFixed(2)}%`, "同账号、同日主页访问 ÷ 同期播放；与旁边总播放的统计口径不同，详见底部说明。"],
    ] : []),
    ["均播", formatNumber(summary.avgView ?? averageViews(summary))],
    ["异常账号", formatNumber(summary.anomalyAccountCount)],
  ].map(([label, value, hint]) => `<div class="metric"${hint ? ` title="${escapeHtml(hint)}"` : ""}><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
}

function renderEffectsSummary(summary, publishNumber) {
  const report = state.data?.report || {};
  const mediaLabel={all:'全部类型',photo:'图文',video:'视频',unknown:'类型未知'}[report.media||'all'];
  const traffic = state.traffic?.summary;
  const count = value => value == null ? "—" : formatNumber(value);
  const coverage = traffic ? `可配对账号 ${count(traffic.coveredAccounts)} / ${count(traffic.totalAccounts)}`
    : state.trafficStatus === "unavailable" ? "日报暂时不可用，查询可重试" : "正在读取 官方日报（北京08:00切日）…";
  const metrics = [
    ["video", "发布作品", count(summary.published), mediaLabel+" · 所选北京时间发布 · 已归档作品"],
    ["play", "总播放", count(summary.views), mediaLabel+" · 已同步累计播放"],
    ["profile", "主页访问次数", count(traffic?.profileViews), `账号全部类型 · 官方日报（北京08:00切日） · ${coverage}`],
    ["ratio", "主页访问比", traffic?.ratio == null ? "—" : `${(traffic.ratio * 100).toFixed(2)}%`, "账号全部类型 · 同日报访问 ÷ 同期播放"],
  ];
  document.querySelector("#summaryGrid").innerHTML = metrics.map(([icon, label, value, hint]) =>
    `<div class="metric"><div class="effects-metric-icon" aria-hidden="true">${effectsMetricIcon(icon)}</div><div class="effects-metric-copy"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(hint)}</small></div></div>`
  ).join("");
  document.querySelector("#overviewSecondary").hidden = false;
  document.querySelector("#performanceOverview").innerHTML = `<div class="effects-panel-heading"><h2>作品表现</h2><span>${mediaLabel} · 累计播放</span></div>${effectsStatList([
    ["均播", count(summary.avgView ?? (summary.views != null && summary.published != null ? averageViews(summary) : null))],
    ["高播", count(summary.highView)], ["正常播放", count(summary.midView)],
    ["低播", count(summary.lowView)], ["0 播", count(summary.zeroView)],
    ["异常账号", count(summary.anomalyAccountCount), "is-alert"],
  ])}<p class="effects-panel-note">低播为 0 &lt; 播放 &lt; ${escapeHtml(report.thresholds?.lowView || 200)}；正常播放为 ${escapeHtml(report.thresholds?.lowView || 200)} 至 ${escapeHtml((report.thresholds?.highView || 1000) - 1)}，高播 ≥ ${escapeHtml(report.thresholds?.highView || 1000)}。异常账号指本期出现 0 播视频的账号。</p>`;
  document.querySelector("#publishOverview").innerHTML = `<div class="effects-panel-heading"><h2>发布结果 · 全部类型</h2><span>${state.data?.publishStatus === "pending" ? "独立读取中" : state.data?.publishStatus === "unavailable" ? "暂时不可用" : "官方中台回执"}</span></div>${effectsStatList([
    ["发布总数", publishNumber(summary.publishTotal ?? (summary.publishSuccess != null && summary.publishFailed != null ? Number(summary.publishSuccess) + Number(summary.publishFailed) : null))],
    ["发布成功", publishNumber(summary.publishSuccess)], ["发布失败", publishNumber(summary.publishFailed), "is-alert"],
    ["风控账号", publishNumber(summary.riskAccountCount), "is-alert"],
  ])}<p class="effects-panel-note">回执按所选日期查询，与上方已同步作品数量分别统计。读取中或暂时不可用时显示 —，不会当作 0。</p>`;
  renderProjectBar(state.data?.project || {}, state.data?.groups || []);
}

function effectsStatList(rows) {
  return `<dl class="effects-stats">${rows.map(([label, value, tone = ""]) => `<div class="${tone}"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>`;
}

function effectsMetricIcon(name) {
  const paths = {
    video: '<rect x="3" y="5" width="14" height="14" rx="3"/><path d="m17 10 4-2v8l-4-2"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
    profile: '<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
    ratio: '<path d="m6 18 12-12"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.play}</svg>`;
}

function fillSelects(data) {
  const scopes = data.scopes || [
    ...(data.canSeeProjectTotal ? [{ id: "", name: "全部项目" }] : []),
    ...(data.groups || []).map((item) => ({ id: item.id, name: item.name })),
  ];
  const groupSelect = document.querySelector("#groupSelect");
  if (!groupSelect) return;
  const current = state.groupId || data.report?.groupId || "";
  groupSelect.innerHTML = scopes.map((item) => (
    `<option value="${escapeHtml(item.id)}"${item.id === current ? " selected" : ""}>${escapeHtml(REPORT_PATH === "/psychology-effects" && !item.id ? "心理学全部分组" : item.name)}</option>`
  )).join("") || `<option value="">暂无分组</option>`;
  state.groupId = groupSelect.value;
}

function markActivePeriod() {
  if (IS_PSYCHOLOGY_OVERVIEW) {
    document.querySelector("#customRange").hidden = state.period !== "range";
    document.querySelector("#effectsFromDate").value = state.fromKey;
    document.querySelector("#effectsToDate").value = state.toKey;
  }
  document.querySelectorAll("#periodTabs [data-period]").forEach((item) => {
    item.classList.toggle("is-active", item.dataset.period === state.period);
  });
}

function bindReportToggle(project) {
  const toggle = document.querySelector("#projectReportToggle");
  const label = document.querySelector("#reportToggleLabel");
  if (!toggle) return;
  toggle.disabled = !project.id;
  toggle.checked = Boolean(project.reportEnabled);
  if (label) label.textContent = project.reportEnabled ? "已开统计" : "未开统计";
}

function renderProjectBar(project, groups) {
  const node = document.querySelector("#groupPanel");
  if (!project.id) {
    node.innerHTML = `<div class="empty">这个模块还没有项目。</div>`;
    return;
  }
  if (IS_PSYCHOLOGY_OVERVIEW) {
    const report = state.data?.report || {};
    const accountTotal = state.traffic?.summary?.totalAccounts;
    const accountLabel = loadedReportGroupId(report) ? "分组日报范围账号" : "日报范围账号";
    node.innerHTML = `<div><div class="effects-scope-heading"><strong>${escapeHtml(reportScopeName(report, groups))}</strong><span class="effects-scope-tag">${accountLabel} ${accountTotal == null ? "—" : formatNumber(accountTotal)}</span></div><div class="effects-scope-note">${escapeHtml(project.name || "心理学项目")} · 当前项目与账号权限范围内的已归档账号；所选日报未返回指标显示 —。</div></div><details class="effects-groups"><summary>${groups.length} 个授权分组 · 查看范围</summary><p>${escapeHtml(groups.map(item => item.name).join("、") || "这个项目下还没有授权分组。")}</p></details>`;
    return;
  }
  node.innerHTML = `<div class="section-title"><div><p>PROJECT</p><h2>${escapeHtml(project.name || "未命名项目")}</h2></div></div>
    <p class="section-hint">${groups.length ? `包含 ${groups.map((item) => item.name).join("、")}。每个分组单独落库，方便分开测试。` : "这个项目下还没有分组，先到 TikTok 账号页把账号分进去。"}</p>`;
}

async function toggleProjectReport(projectId, enabled) {
  const label = document.querySelector("#reportToggleLabel");
  if (label) label.textContent = enabled ? "已开统计" : "未开统计";
  try {
    const response = await fetch(`/api/official-tiktok/projects/${encodeURIComponent(projectId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reportEnabled: enabled }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "更新开关失败。");
    loadReport();
  } catch (error) {
    document.querySelector("#reportMeta").textContent = error.message || "更新开关失败。";
    loadReport();
  }
}

function renderEmpty(message) {
  const comparison=document.querySelector('#mediaComparison');if(comparison)comparison.hidden=true;
  updateResultTabs();
  document.querySelector("#summaryGrid").innerHTML = "";
  if (IS_PSYCHOLOGY_OVERVIEW) {
    document.querySelector("#overviewSecondary").hidden = true;
    document.querySelector("#performanceOverview").innerHTML = "";
    document.querySelector("#publishOverview").innerHTML = "";
    document.querySelector("#groupPanel").innerHTML = "";
  }
  ["anomalySection", "lowSection", "highSection", "normalSection"].forEach((id) => {
    document.querySelector(`#${id}`).innerHTML = `<div class="empty">${escapeHtml(message)}</div>`;
  });
}

function renderAnomalies(rows, zeroVideos = []) {
  const node = document.querySelector("#anomalySection");
  if (!rows.length) {
    node.innerHTML = `<div class="section-title"><div><p>ACCOUNT ALERT</p><h2>异常账号</h2></div></div><div class="empty">这一时段没有 0 播账号。</div>`;
    return;
  }
  node.innerHTML = `<p class="section-hint">该时段有 0 播视频的账号，展开查看对应视频。</p><div class="report-anomalies">${rows.map((item) => {
    const videos = zeroVideos.filter((video) => item.account ? video.account === item.account : video.username === item.username);
    return `<details class="report-anomaly"><summary><strong>@${escapeHtml(item.username || item.label || "-")}</strong><span>0 播 ${formatNumber(item.zero)} 条 · 发布 ${formatNumber(item.published)} 条 · 总播放 ${formatNumber(item.views)}</span></summary>${videos.length ? videoTable(videos, "anomaly") : '<div class="empty">该快照暂无对应视频明细。</div>'}</details>`;
  }).join("")}</div>`;
}

function renderBucket(id, title, hint, rows, pageKey = "") {
  const node = document.querySelector(`#${id}`);
  if (!rows.length) {
    node.innerHTML = `${pageKey === "normal" ? "" : `<div class="section-title"><div><p>VIDEO</p><h2>${escapeHtml(title)}</h2></div></div>`}<div class="empty">${escapeHtml(hint)} 这一时段没有这类视频。</div>`;
    return;
  }
  const paged = pageKey ? paginateItems(rows, state.pages[pageKey] || 1) : { items: rows, page: 1, pageCount: 1, total: rows.length };
  if (pageKey) state.pages[pageKey] = paged.page;
  node.innerHTML = `<p class="section-hint">${escapeHtml(hint)} · ${paged.total} 条</p>${videoTable(paged.items, pageKey === "normal" ? state.activeTab : pageKey)}${pageKey ? renderPager(pageKey, paged) : ""}`;
  if (pageKey) bindPager(node, pageKey);
}

function paginateItems(items, page) {
  const list = Array.isArray(items) ? items : [];
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE) || 1);
  const current = Math.min(pageCount, Math.max(1, Number(page) || 1));
  const start = (current - 1) * PAGE_SIZE;
  return {
    items: list.slice(start, start + PAGE_SIZE),
    page: current,
    pageCount,
    total: list.length,
  };
}

function renderPager(pageKey, paged) {
  if (paged.total <= PAGE_SIZE) return "";
  const buttons = [];
  buttons.push(`<button type="button" data-page="${paged.page - 1}" ${paged.page <= 1 ? "disabled" : ""}>上一页</button>`);
  for (let page = 1; page <= paged.pageCount; page++) {
    if (paged.pageCount > 9 && page !== 1 && page !== paged.pageCount && Math.abs(page - paged.page) > 2) {
      if (buttons[buttons.length - 1] !== "<span>…</span>") buttons.push("<span>…</span>");
      continue;
    }
    buttons.push(`<button type="button" data-page="${page}" class="${page === paged.page ? "is-active" : ""}">${page}</button>`);
  }
  buttons.push(`<button type="button" data-page="${paged.page + 1}" ${paged.page >= paged.pageCount ? "disabled" : ""}>下一页</button>`);
  return `<div class="ops-video-pager" data-bucket="${escapeHtml(pageKey)}"><span>每页 ${PAGE_SIZE} 条 · 共 ${paged.pageCount} 页 · ${paged.total} 条</span>${buttons.join("")}</div>`;
}

function bindPager(node, pageKey) {
  node.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = Number(button.dataset.page);
      const pageCount = Math.max(1, Math.ceil((state.data?.report?.buckets?.[PAGE_BUCKETS[pageKey]] || []).length / PAGE_SIZE) || 1);
      if (!Number.isFinite(next) || next < 1 || next > pageCount || next === state.pages[pageKey]) return;
      state.pages[pageKey] = next;
      render();
      document.querySelector(`#${pageKey}Section`)?.scrollIntoView({ block: "start" });
    });
  });
}

function tiktokWatchUrl(video = {}) {
  const existing = String(video.shareLink || video.videoUrl || video.url || "").trim();
  if (/tiktok\.com\/@[\w.]+\/video\/\d{10,}/i.test(existing)) return existing;
  const id = String(video.id || video.videoId || "").trim();
  const username = String(video.username || "").replace(/^@/, "").trim();
  if (/^\d{10,}$/.test(id) && username) return `https://www.tiktok.com/@${encodeURIComponent(username)}/video/${id}`;
  return "";
}

function videoTitleCell(item) {
  const title = escapeHtml(item.title || item.id || "未命名视频");
  const href = tiktokWatchUrl(item);
  return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${title}</a>` : title;
}

function videoJumpCell(item) {
  const href = tiktokWatchUrl(item);
  return href
    ? `<a class="table-action" href="${escapeHtml(href)}" target="_blank" rel="noreferrer">打开</a>`
    : "—";
}

function readFilters() {
  state.groupId = document.querySelector("#groupSelect")?.value || "";
  if (!IS_PSYCHOLOGY_OVERVIEW || state.period !== "range") return;
  const from = document.querySelector("#effectsFromDate").value;
  const to = document.querySelector("#effectsToDate").value;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || !Number.isFinite(days) || days < 1 || days > 90) {
    document.querySelector("#reportMeta").textContent = "请选择有效日期，结束日期不能早于开始日期，范围最多 90 天。";
    return false;
  }
  state.fromKey = from;
  state.toKey = to;
  syncPeriodFromDates();
}

function applyPeriodRange(period) {
  state.period = normalizePeriodParam(period);
  if (state.period === "range") return;
  if (state.period === "yesterday") {
    state.fromKey = shiftDateKey(todayKey, -1);
    state.toKey = state.fromKey;
    return;
  }
  if (state.period === "7d") {
    state.fromKey = shiftDateKey(todayKey, -6);
    state.toKey = todayKey;
    return;
  }
  if (state.period === "30d") {
    state.fromKey = shiftDateKey(todayKey, -29);
    state.toKey = todayKey;
    return;
  }
  state.fromKey = todayKey;
  state.toKey = todayKey;
}

function syncPeriodFromDates() {
  const matched = PRESET_PERIODS.find((period) => {
    const from = period === "yesterday" ? shiftDateKey(todayKey, -1)
      : period === "7d" ? shiftDateKey(todayKey, -6)
        : period === "30d" ? shiftDateKey(todayKey, -29)
          : todayKey;
    const to = period === "yesterday" ? from : todayKey;
    return state.fromKey === from && state.toKey === to;
  });
  state.period = matched || (IS_PSYCHOLOGY_OVERVIEW ? "range" : "today");
  markActivePeriod();
}

function syncQuery() {
  const next = new URL(location.href);
  if(IS_PSYCHOLOGY_OVERVIEW)next.searchParams.set("media",state.media);
  next.searchParams.set("period", state.period);
  next.searchParams.set("tab", state.activeTab);
  if (state.groupId) next.searchParams.set("group", state.groupId);
  else next.searchParams.delete("group");
  if (state.fromKey) next.searchParams.set("from", state.fromKey);
  else next.searchParams.delete("from");
  if (state.toKey) next.searchParams.set("to", state.toKey);
  else next.searchParams.delete("to");
  next.searchParams.delete("date");
  history.replaceState({}, "", next);
}

function rangeLabel(report) {
  const from = report.fromKey || report.dateKey || state.loadedScope?.fromKey || state.fromKey;
  const to = report.toKey || report.dateKey || state.loadedScope?.toKey || state.toKey;
  if (IS_PSYCHOLOGY_OVERVIEW && (report.period === "range" || (report.period === "today" && from !== todayKey))) return from === to ? `自定日期 · ${from}` : `${from} 至 ${to}`;
  if (report.period === "yesterday") return `昨天 · ${from}`;
  if (report.period === "7d") return `近7天 · ${from} 至 ${to}`;
  if (report.period === "30d") return `最近30天 · ${from} 至 ${to}`;
  if (report.period === "week") return `本周 · ${from} 至 ${to}`;
  if (report.period === "range") return from === to ? `自定日期 · ${from}` : `${from} 至 ${to}`;
  if (from && to && from !== to) return `${from} 至 ${to}`;
  return `今天 · ${from || to || ""}`;
}

function averageViews(summary) {
  const published = Number(summary.published || 0);
  return published ? Math.round(Number(summary.views || 0) / published) : 0;
}

function shanghaiDateKey(timestamp = Date.now()) {
  return new Date(timestamp).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

function shiftDateKey(dateKey, days) {
  return shanghaiDateKey(Date.parse(`${dateKey}T00:00:00+08:00`) + days * 86_400_000);
}

function normalizePeriodParam(value) {
  const period = String(value || "").trim();
  if (period === "week") return "7d";
  return PRESET_PERIODS.includes(period) || (IS_PSYCHOLOGY_OVERVIEW && period === "range") ? period : "today";
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("zh-CN");
}

function formatTime(value) {
  const timestamp = Number(value || 0);
  return timestamp ? new Date(timestamp).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) : "-";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function selectResultTab(tab) {
  if (!["high", "low", "anomaly"].includes(tab)) return;
  state.activeTab = tab;
  updateResultTabs();
  syncQuery();
}
function updateResultTabs() {
  const report = state.data?.report;
  const counts = report?.enabled && !report.missing ? {
    high: report.buckets?.highView?.length || 0,
    low: report.buckets?.lowView?.length || 0,
    anomaly: report.anomalyAccounts?.length || 0,
  } : null;
  const labels = { high: "高播视频", low: "低播视频", anomaly: "异常账号" };
  document.querySelectorAll("[data-result-tab]").forEach((button) => {
    const tab = button.dataset.resultTab;
    const active = tab === state.activeTab;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    button.textContent = labels[tab] + (counts ? " (" + counts[tab] + ")" : "");
  });
  for (const tab of Object.keys(labels)) {
    document.querySelector("#" + tab + "Section").hidden = tab !== state.activeTab;
  }
}
function videoDetailHref(item, tab = state.activeTab) {
  if (!item.account || !item.id) return "";
  const back = new URL(location.href);
  back.searchParams.set("tab", tab);
  const query = new URLSearchParams({
    account: item.account, video: item.id, module: state.module,
    returnTo: back.pathname + back.search,
  });
  return "/official-video-detail?" + query;
}
function videoTable(items, tab) {
  return (IS_PSYCHOLOGY_OVERVIEW ? '<p class="effects-mobile-table-hint">左右滑动查看播放与操作 →</p>' : '') + '<div class="table-wrap"><table class="report-video-table"><thead><tr><th>作品</th>' + (IS_PSYCHOLOGY_OVERVIEW?'<th>类型</th>':'') + '<th>账号</th><th>播放</th><th>点赞</th><th>发布时间</th><th>操作</th></tr></thead><tbody>' +
    items.map((item) => {
      const detail = videoDetailHref(item, tab);
      return '<tr><td class="report-video-title">' + videoTitleCell(item) + '</td>'+(IS_PSYCHOLOGY_OVERVIEW?'<td>'+({photo:'图文',video:'视频',unknown:'类型未知'}[item.media]||'类型未知')+'</td>':'')+'<td>@' + escapeHtml(item.username || "-") +
        '</td><td>' + (item.views==null?'—':formatNumber(item.views)) + '</td><td>' + (item.likes==null?'—':formatNumber(item.likes)) + '</td><td>' + formatTime(item.createdAt) +
        '</td><td><div class="report-video-actions">' + (detail ? '<a class="table-action primary-table-action" href="' + escapeHtml(detail) + '">视频详情</a>' : '<span>暂无详情</span>') +
        videoJumpCell(item) + '</div></td></tr>';
    }).join("") + '</tbody></table></div>';
}


async function loadTraffic(query, requestId, signal) {
  const panel = document.querySelector('#trafficPanel');
  document.querySelector('#trafficDetails').hidden = false;
  panel.innerHTML = '<h2>主页访问</h2><p role="status">正在读取同期播放与主页访问…</p>';
  state.traffic = null;
  state.trafficStatus = "pending";
  state.trafficPage = 1;
  try {
    const q = new URLSearchParams(query); q.set('view', 'traffic');
    const response = await fetch(`/api/official-tiktok/ops-report?${q}`, {cache:'no-store', signal});
    const data = await response.json();
    if (requestId !== reportRequest || signal.aborted) return;
    if (!response.ok) throw new Error(data.error || '主页访问读取失败，请点击查询重试。');
    if (!data.report?.enabled) { document.querySelector('#trafficDetails').hidden = true; return; }
    state.traffic = data.traffic;
    state.trafficStatus = "ready";
    renderTraffic();
    if (state.data?.report?.enabled) renderSummary();
  } catch (error) {
    if (requestId !== reportRequest || signal.aborted) return;
    state.trafficStatus = "unavailable";
    panel.innerHTML = `<h2>主页访问</h2><p role="alert">${escapeHtml(error.message)}</p>`;
    if (state.data?.report?.enabled) renderSummary();
  }
}

function renderTraffic() {
  const panel = document.querySelector('#trafficPanel');
  const data = state.traffic;
  if (!data) return;
  const s = data.summary;
  const count = v => v === null ? '—' : formatNumber(v);
  const ratio = v => v === null ? '—' : `${(v * 100).toFixed(2)}%`;
  const totalPages = Math.max(1, Math.ceil(data.accounts.length / PAGE_SIZE));
  state.trafficPage = Math.min(totalPages, Math.max(1, state.trafficPage));
  const rows = data.accounts.slice((state.trafficPage - 1) * PAGE_SIZE, state.trafficPage * PAGE_SIZE);
  panel.innerHTML = `<div class="section-title"><h2>主页访问</h2><span>${escapeHtml(sourceDayWindow(data.fromKey,data.toKey))}</span></div>
    <p class="section-hint">每天后台更新。TikTok 日报存在延迟，今天可能尚无数据；未返回显示为 —。这里统计日期内发生的播放，上方的视频表现统计所选日期发布视频的累计播放。</p>
    <div class="traffic-metrics">${[
      ['同期视频播放', count(s.videoViews)], ['主页访问次数', count(s.profileViews)],
      ['主页访问比', ratio(s.ratio)], ['可配对账号', `${s.coveredAccounts} / ${s.totalAccounts}`],
    ].map(([label,value])=>`<div class="metric"><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
    <p class="section-hint">访问比 = 同账号、同日的主页访问 ÷ 视频播放。参与计算：${formatNumber(s.pairedProfileViews)} 次访问 / ${formatNumber(s.pairedVideoViews)} 次播放，共 ${s.pairedDays} 个账号日。仅供趋势参考，主页访问可能来自搜索等其他入口，不代表视频观众转化率。</p>
    <p class="section-hint">所选范围最新数据日：${escapeHtml(s.latestDate ? sourceDayWindow(s.latestDate) : '尚无')} · 最近同步：${s.updatedAt ? escapeHtml(formatTime(s.updatedAt)) : '等待首次同步'}</p>
    <div class="traffic-table-wrap"><table class="traffic-table"><thead><tr><th>账号</th><th>同期播放</th><th>主页访问</th><th>访问比</th><th>配对天数</th><th>最近同步</th><th>数据状态</th></tr></thead><tbody>${rows.length ? rows.map(row => {
      const status = row.syncStatus === 'error' ? '本次同步失败' : row.pairedDays === row.expectedDays ? '完整' : row.pairedDays ? '部分日期可用' : row.syncStatus === 'pending' ? '等待首次同步' : '所选日期未返回完整指标';
      return `<tr><td>${escapeHtml(row.label)}</td><td>${count(row.videoViews)}</td><td>${count(row.profileViews)}</td><td title="仅按配对日期计算">${ratio(row.ratio)}</td><td>${row.pairedDays} / ${row.expectedDays}</td><td>${row.updatedAt ? escapeHtml(formatTime(row.updatedAt)) : '—'}</td><td>${status}</td></tr>`;
    }).join('') : '<tr><td colspan="7">当前分组暂无账号。</td></tr>'}</tbody></table></div>
    <div class="traffic-pager"><button type="button" data-traffic-page="-1" ${state.trafficPage === 1 ? 'disabled' : ''}>上一页</button><span>第 ${state.trafficPage} / ${totalPages} 页 · 共 ${data.accounts.length} 个账号</span><button type="button" data-traffic-page="1" ${state.trafficPage === totalPages ? 'disabled' : ''}>下一页</button></div>`;
  panel.querySelectorAll('[data-traffic-page]').forEach(button => button.addEventListener('click', () => {
    state.trafficPage += Number(button.dataset.trafficPage); renderTraffic();
  }));
}

function renderMediaComparison(rows,selected,kind){
 const node=document.querySelector('#mediaComparison');if(!node)return;
 node.hidden=!Array.isArray(rows);if(node.hidden)return;
 const num=v=>v==null?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:1});
 const labels={photo:'图文',video:'视频',unknown:'类型未知'};
 const rowsHTML=rows.filter(r=>r.media!=='unknown'||r.published>0).map(r=>'<tr'+(r.media===selected?' class="is-selected"':'')+'><th scope="row">'+labels[r.media]+'</th><td>'+num(r.published)+'</td><td>'+num(r.synced)+' / '+num(r.missing)+'</td><td>'+num(r.views)+'</td><td>'+num(r.avgViews)+'</td><td>'+num(r.highView)+'</td><td>'+(r.highRate==null?'—':(r.highRate*100).toFixed(1)+'%')+'</td><td>'+num(r.likes)+' / '+num(r.comments)+' / '+num(r.shares)+'</td></tr>').join('');
 node.innerHTML='<div class="media-comparison-head"><h2>图文与视频对比</h2><span>同日期 · 同分组 · 两类并排比较</span></div><div class="table-wrap"><table><thead><tr><th>内容类型</th><th>'+ (kind==='operations'?'已发布记录':'归档作品') +'</th><th>播放已同步 / 待同步</th><th>累计播放</th><th>平均播放</th><th>高播 ≥ 1,000</th><th>高播占比</th><th>累计赞 / 评 / 转</th></tr></thead><tbody>'+rowsHTML+'</tbody></table></div><p>按北京时间实际发布日统计，播放与互动为最新累计值；均播与高播占比只用已同步播放的作品。'+(kind==='operations'?'本表只含工厂发布记录，非平台账号的全部历史作品。':'按发布记录或明确的作品类型识别；无法确认的单列“类型未知”。主页访问和中台发布回执为账号全部类型，不能按内容类型拆分。')+'</p>';
}
