const CORE_BUSINESSES = [
  {
    id: "psychology",
    groupId: "psychology",
    get href() { return document.documentElement.dataset.psychologyHome || "/psychology-video-hits"; },
    index: "01",
    mark: "collection-play",
    tone: "psy",
    title: "内容工厂",
    body: "对标账号库、待复刻队列、多赛道爆款素材库与自动运营排期发布。",
    action: "进入内容工厂"
  },
  {
    id: "tiktok-one",
    groupId: "tiktok-one",
    href: "/tiktok-one",
    index: "02",
    mark: "journal-text",
    tone: "tool",
    title: "TikTok One",
    body: "独立选片挂锚点发布、One 官方数据报表与独立站转化归因。",
    action: "进入 TikTok One"
  },
  {
    id: "official-channel",
    groupId: "official-channel",
    href: "/tiktok-connections",
    index: "03",
    mark: "people",
    tone: "video",
    title: "TikTok账号",
    body: "集中管理已授权 TikTok 账号、项目分组、粉丝同步与官方发布记录。",
    action: "管理 TikTok 账号"
  },
  {id:"ai-studio",groupId:"ai-studio",href:"/ai-center",index:"04",mark:"collection-play",tone:"tool",title:"AI 创作中心",body:"策划图文与视频、批量生成素材，选择官方 API 或 TikTok One 发布。",action:"开始创作"},
  {id:"psychology-center",groupId:"psychology-center",href:"/psychology-studio-scripts",index:"05",mark:"collection-play",tone:"psy",title:"心理学中心",body:"用视频模板库和文案库批量出片，竖版发 TikTok，横版发 YouTube。每天确认新爆款和新画风。",action:"进入心理学工厂"}
];

function renderHub(navState) {
  const user = navState?.user;
  const catalog = Array.isArray(navState?.sidebarModules) ? navState.sidebarModules : [];
  const enabled = user && Array.isArray(user.sidebarModules) ? new Set(user.sidebarModules) : null;
  const hasGroup = (groupId) => {
    if (!enabled || !catalog.length) return true;
    return catalog.some((item) => item.group?.id === groupId && enabled.has(item.id));
  };
  const hasModule = (moduleId) => !enabled || enabled.has(moduleId);

  const visibleCore = CORE_BUSINESSES.filter((item) =>
    item.moduleId ? hasModule(item.moduleId) : hasGroup(item.groupId)
  );
  document.querySelector(".hub-actions")?.replaceChildren(...visibleCore.map(item => {
    const link = document.createElement("a");
    link.href = item.href;
    link.textContent = item.title;
    return link;
  }));
  const grid = document.getElementById("businessGrid");
  if (grid) {

    grid.innerHTML = visibleCore.map((item) => `
      <a class="hub-card tone-${item.tone}" href="${item.href}" data-business="${item.id}">
        <div class="hub-card-top">
          <em>${item.index}</em>
          <i class="hub-card-mark"><img src="/vendor/bootstrap-icons/${item.mark}.svg" alt=""></i>
        </div>
        <strong>${item.title}</strong>
        <span>${item.body}</span>
        <b>${item.action} →</b>
      </a>
    `).join("");
  }

  document.querySelectorAll("[data-hub-module]").forEach((el) => {
    if (enabled && !enabled.has(el.dataset.hubModule)) el.hidden = true;
  });
}

if (window.__LF_NAV_STATE) renderHub(window.__LF_NAV_STATE);
window.addEventListener("lf:sidebar-ready", (event) => {
  renderHub(event.detail || window.__LF_NAV_STATE || null);
});
