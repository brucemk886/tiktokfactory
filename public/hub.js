const CORE_BUSINESSES = [
  {
    id: "psychology",
    groupId: "psychology",
    href: document.documentElement.dataset.psychologyHome || "/psychology-video-hits",
    index: "01",
    mark: "工",
    tone: "psy",
    title: "内容工厂",
    body: "多赛道爆款素材库、视频/图文发布、自动运营排期与独立站转化复盘。",
    action: "进入爆款素材库"
  },
  {
    id: "official-channel",
    groupId: "official-channel",
    href: "/tiktok-connections",
    index: "02",
    mark: "官",
    tone: "video",
    title: "官方通道",
    body: "集中管理已授权 TikTok 账号、项目分组、粉丝同步与官方发布记录。",
    action: "管理 TikTok 账号"
  },
  {
    id: "psychology-autopilot",
    moduleId: "psychology-autopilot",
    href: "/psychology-autopilot",
    index: "03",
    mark: "运",
    tone: "tool",
    title: "自动运营",
    body: "按赛道绑定待发布素材池，自动排期与全天候队列监控恢复。",
    action: "进入自动运营"
  }
];

const ARCHIVED_BUSINESSES = [
  {
    id: "mid-video",
    groupId: "mid-video",
    href: "/mid-video",
    title: "中视频（历史）",
    body: "舒尔特训练、播客模板与中视频发布"
  },
  {
    id: "novel-promotion",
    groupId: "novel-promotion",
    href: "/operator/official",
    title: "小说推文（历史）",
    body: "小说书单、同行爆款与官方自运营"
  },
  {
    id: "photo-factory",
    groupId: "photo-factory",
    href: "/photo-factory",
    title: "图文工厂（历史）",
    body: "独立图文方向配置与多组试验"
  },
  {
    id: "geelark-backup",
    groupId: "geelark-backup",
    href: "/operator/third-party",
    title: "GeeLark 备用",
    body: "第三方自运营、小说效果、数据抓取与发布记录"
  }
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
  const grid = document.getElementById("businessGrid");
  if (grid) {
    const psyHref = document.documentElement.dataset.psychologyHome || "/psychology-video-hits";
    grid.innerHTML = visibleCore.map((item) => `
      <a class="hub-card tone-${item.tone}" href="${item.id === "psychology" ? psyHref : item.href}" data-business="${item.id}">
        <div class="hub-card-top">
          <em>${item.index}</em>
          <i class="hub-card-mark">${item.mark}</i>
        </div>
        <strong>${item.title}</strong>
        <span>${item.body}</span>
        <b>${item.action} →</b>
      </a>
    `).join("");
  }

  const archivedSection = document.getElementById("hubArchivedSection");
  const archivedGrid = document.getElementById("archivedBusinessGrid");
  if (archivedSection && archivedGrid) {
    const visibleArchived = ARCHIVED_BUSINESSES.filter((item) => hasGroup(item.groupId));
    archivedSection.hidden = !visibleArchived.length;
    archivedGrid.innerHTML = visibleArchived.map((item) => `
      <a class="hub-link-card" href="${item.href}" data-business="${item.id}">
        <strong>${item.title}</strong>
        <small>${item.body}</small>
      </a>
    `).join("");
  }

  document.querySelectorAll("[data-hub-module]").forEach((el) => {
    if (enabled && !enabled.has(el.dataset.hubModule)) el.hidden = true;
  });
}

renderHub(window.__LF_NAV_STATE || null);
window.addEventListener("lf:sidebar-ready", (event) => {
  renderHub(event.detail || window.__LF_NAV_STATE || null);
});
