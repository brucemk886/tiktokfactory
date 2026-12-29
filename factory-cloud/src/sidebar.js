import {hasPsychologyModule} from './psychology-permissions.js';
const ALL = ["admin", "operator"];

export const SIDEBAR_MODULES = Object.freeze([
  // 新模块默认只给 admin。不要把 operator 加进新功能，除非用户明确要求。
  moduleItem("hub", "/", "业务总览", ALL),
  moduleItem("mid-video", "/mid-video", "模板工作台", ALL, midVideoGroup()),
  moduleItem("schulte", "/schulte", "舒尔特训练", ALL, midVideoGroup()),
  moduleItem("quiz", "/quiz", "测试题", ["admin"], midVideoGroup()),
  moduleItem("podcast", "/podcast", "播客模板", ALL, midVideoGroup()),
  moduleItem("ai", "/ai", "AI 创作", ["admin"], midVideoGroup()),
  moduleItem("mid-video-effects", "/mid-video-effects", "数据概览", ALL, midVideoGroup()),
  moduleItem("mid-video-ops-report", "/mid-video-ops-report", "运营报表", ALL, midVideoGroup()),
  moduleItem("mid-video-publish", "/mid-video-publish", "视频发布", ALL, midVideoGroup()),
  moduleItem("novel-strategy", "/novel-strategy", "策略中心", ALL, novelPromotionGroup()),
  moduleItem("novel-library", "/novel-library", "小说书单", ALL, novelPromotionGroup()),
  moduleItem("novel-peer-hits", "/novel-peer-hits", "同行爆款", ALL, novelPromotionGroup()),
  moduleItem("novel-ops-report", "/novel-ops-report", "数据概览", ALL, novelPromotionGroup()),
  moduleItem("novel-effects", "/novel-effects", "小说数据统计", ALL, novelPromotionGroup()),
  moduleItem("operator-official", "/operator/official", "小说自运营", ALL, novelPromotionGroup()),
  moduleItem("tasks", "/tasks", "Reddit 自动发布", ALL, novelPromotionGroup()),
  moduleItem("novel-exceptions", "/novel-exceptions", "异常处理", ["admin"], novelPromotionGroup()),
  moduleItem("ai-accounts", "/ai-accounts", "生成账号管理", ["admin"], aiStudioGroup()),
  moduleItem("ai-center", "/ai-center", "创作中心", ["admin"], aiStudioGroup()),
  moduleItem("ai-queue", "/ai-queue", "生成队列", ["admin"], aiStudioGroup()),
  moduleItem("ai-image", "/ai-image", "图片生成", ["admin"], aiStudioGroup()),
  moduleItem("ai-video", "/ai-video", "视频生成", ["admin"], aiStudioGroup()),
  moduleItem("youtube", "/youtube", "YouTube 发布", ["admin"]),
  moduleItem("ai-results", "/ai-results", "生成结果", ["admin"], aiStudioGroup()),
  moduleItem("photo-factory", "/photo-factory", "内容方向", ["admin"], photoFactoryGroup()),
  moduleItem("photo-factory-library", "/photo-factory/library", "文案库", ["admin"], photoFactoryGroup()),
  moduleItem("photo-factory-templates", "/photo-factory/templates", "模板工作台", ["admin"], photoFactoryGroup()),
  moduleItem("photo-factory-autopilot", "/photo-factory/autopilot", "自动运营", ["admin"], photoFactoryGroup()),
  moduleItem("photo-factory-reports", "/photo-factory/reports", "运营报表", ["admin"], photoFactoryGroup()),
  moduleItem("psychology-studio", "/psychology-studio-scripts", "心理学工厂", ["admin"], psychologyCenterGroup()),
  moduleItem("psychology-benchmarks", "/psychology-benchmarks", "赛道与对标", ALL, psychologyGroup()),
  moduleItem("psychology-video-hits", "/psychology-video-hits", "素材库", ALL, psychologyGroup()),
  moduleItem("psychology", "/psychology-templates", "模板中心", ALL, legacyPsychologyToolsGroup()),
  moduleItem("psychology-collage", "/psychology-collage", "纸张拼贴模板", ALL, legacyPsychologyToolsGroup(), "psychology"),
  moduleItem("psychology-narrative", "/psychology-target-2", "单图互动测试模板", ALL, legacyPsychologyToolsGroup(), "psychology"),
  moduleItem("psychology-photo", "/psychology-photo", "图文发布模板", ALL, legacyPsychologyToolsGroup(), "psychology"),
  moduleItem("psychology-copy-library", "/psychology-copy-library", "文案库", ALL, legacyPsychologyToolsGroup()),
  moduleItem("psychology-publish", "/psychology-publish", "手动发布", ALL, psychologyGroup()),
  moduleItem("psychology-comments", "/psychology-comments", "定时评论", ALL, legacyPsychologyToolsGroup()),
  moduleItem("psychology-autopilot", "/psychology-autopilot", "自动运营", ALL, psychologyGroup()),
  moduleItem("psychology-publish-sources", "/psychology-publish-sources", "数据与记录", ALL, psychologyGroup()),
  moduleItem("psychology-effects", "/psychology-effects", "数据概览", ALL, psychologyGroup(), "psychology-publish-sources"),
  moduleItem("psychology-ops-report", "/psychology-ops-report", "运营报表", ALL, psychologyGroup(), "psychology-publish-sources"),
  // 以下功能计划下线（见 docs/handoffs/2026-10-14-content-factory-rename.md），暂保留以免影响已有任务和权限。
  moduleItem("psychology-peer-hits", "/psychology-peer-hits", "文案库来源管理", ALL, legacyPsychologyToolsGroup(), "psychology-copy-library"),
  moduleItem("psychology-production", "/psychology-production", "爆款复刻", ALL, psychologyGroup(), "psychology-publish-sources"),
  moduleItem("psychology-topic-bank", "/psychology-topic-bank", "模板题库", ALL, legacyPsychologyToolsGroup(), "psychology"),
  moduleItem("psychology-publish-designs", "/psychology-publish-designs", "图文样式", ALL, psychologyGroup(), "psychology-publish"),
  moduleItem("tiktok-one-publish", "/tiktok-one", "选片发布", ALL, tiktokOneGroup()),
  moduleItem("tiktok-one-report", "/tiktok-one-report", "One 数据报表", ALL, tiktokOneGroup()),
  moduleItem("psychology-website", "/psychology-website", "独立站转化", ALL, tiktokOneGroup()),
  moduleItem("tiktok-connections", "/tiktok-connections", "TikTok 账号", ALL, officialChannelGroup()),
  moduleItem("official-analytics", "/official-analytics", "授权账号数据", ALL, officialChannelGroup(), "tiktok-connections"),
  moduleItem("official-publish-records", "/official-publish-records", "官方发布记录", ALL, officialChannelGroup(), "tiktok-connections"),
  moduleItem("operator-third-party", "/operator/third-party", "小说自运营 · GeeLark 备用", ALL, geelarkBackupGroup()),
  moduleItem("geelark-profiles", "/geelark-profiles", "GeeLark 账户配置", ["admin"], geelarkBackupGroup()),
  moduleItem("geelark-tasks", "/geelark-tasks", "GeeLark · Reddit 自动发布", ALL, geelarkBackupGroup()),
  moduleItem("geelark-novel-effects", "/geelark-novel-effects", "GeeLark · 小说效果", ALL, geelarkBackupGroup()),
  moduleItem("analytics", "/analytics", "GeeLark · 数据总览", ALL, geelarkBackupGroup()),
  moduleItem("stats", "/stats", "GeeLark · 发布记录", ALL, geelarkBackupGroup()),
  moduleItem("analytics-settings", "/analytics-settings", "GeeLark · 抓取配置", ALL, geelarkBackupGroup()),
  moduleItem("work-journal", "/work-journal", "工作记录", ALL),
  moduleItem("image-settings", "/image-settings", "AI 生图设置", ["admin"]),
  moduleItem("factory-api", "/factory-api", "统一 API", ["admin"]),
  moduleItem("accounts", "/accounts", "账户管理", ["admin"])
]);

export function sidebarModuleIdsForRole(role) {
  return SIDEBAR_MODULES.filter((item) => item.roles.includes(role)).map((item) => item.id);
}

export function publicSidebarModules() {
  return SIDEBAR_MODULES.map(({ id, href, label, roles, group, navigationParent }) => ({
    id,
    href,
    label,
    roles: [...roles],
    group: group ? { ...group } : null,
    ...(navigationParent ? { navigationParent } : {})
  }));
}

export function visibleSidebarModules(user) {
  const selected = new Set(Array.isArray(user?.sidebarModules) ? user.sidebarModules : []);
  return SIDEBAR_MODULES.filter((item) => item.roles.includes(user?.role) && selected.has(item.id));
}

export function homePathForUser(user) {
  const visible = visibleSidebarModules(user);
  if (user?.role === "admin") return visible.find((item) => item.id === "hub")?.href || visible[0]?.href || "/";
  return visible[0]?.href || "";
}

export function moduleIdForPath(pathname) {
  const clean = String(pathname || "").replace(/\/$/, "").replace(/^(\/psychology[^.]*)\.html$/, "$1") || "/";
  const aliases = {
    "/youtube-records": "youtube",
    "/youtube-records.html": "youtube",
    "/psychology-studio": "psychology-studio",
    "/psychology-studio.html": "psychology-studio",
    "/psychology-studio-versions": "psychology-studio",
    "/psychology-studio-plans": "psychology-studio",
    "/psychology-studio-series": "psychology-studio",
    "/psychology-studio-episodes": "psychology-studio",
    "/psychology-studio-templates": "psychology-studio",
    "/psychology-studio-scripts": "psychology-studio",
    "/psychology-studio-films": "psychology-studio",
    "/psychology-studio-accounts": "psychology-studio",
    "/psychology-studio-styles": "psychology-studio",
    "/psychology-studio-daily": "psychology-studio",
    "/psychology-studio-results": "psychology-studio",
    "/psychology-studio-templates.html": "psychology-studio",
    "/psychology-website": "psychology-website",
    "/psychology-website.html": "psychology-website",
    "/psychology-benchmarks": "psychology-benchmarks",
    "/psychology-benchmarks.html": "psychology-benchmarks",
    "/psychology-publish-designs": "psychology-publish-designs",
    "/psychology-creative": "psychology-publish-designs",
    "/psychology-video-hits.html": "psychology-video-hits",
    "/psychology-video-hits/recreations": "psychology-video-hits",
    "/psychology-video-hits/detail": "psychology-video-hits",
    "/psychology-video-hits/import": "psychology-video-hits",
    "/psychology-video-hit-import": "psychology-video-hits",
    "/psychology-copy-library.html": "psychology-copy-library",
    "/psychology-copy-usage": "psychology-copy-library",
    "/psychology-copy-usage.html": "psychology-copy-library",
    "/psychology-autopilot.html": "psychology-autopilot",
    "/tiktok-one.html": "tiktok-one-publish",
    "/tiktok-one-report.html": "tiktok-one-report",
    "/tiktok-connections-organize": "tiktok-connections",
    "/official-account-detail": "official-analytics",
    "/official-account-videos": "official-analytics",
    "/official-video-detail": "official-analytics",
    "/novel-rewrite": "novel-library",
    "/novel-audio": "novel-library",
    "/rewrite-records": "novel-library",
    "/operator": "operator-official",
    "/ops-report": "novel-ops-report",
    "/official-group-report": "novel-ops-report",
    "/work-journal-mindmap": "work-journal",
    "/psychology": "psychology",
    "/psychology-narrative": "psychology-narrative",
    "/psychology-photo": "psychology-photo",
  };
  if (aliases[clean]) return aliases[clean];
  return SIDEBAR_MODULES.find((item) => item.href === clean)?.id || "";
}

const ACCOUNT_DATA_MODULES = Object.freeze(["official-analytics", "mid-video-effects", "psychology-effects"]);
const ACCOUNT_DATA_DETAIL_PATHS = Object.freeze(["/official-account-detail", "/official-account-videos", "/official-video-detail"]);

export function canAccessPath(user, pathname) {
  if (["/youtube","/youtube.html","/youtube-records","/youtube-records.html"].includes(pathname.replace(/\/+$/, ""))) return user?.role==="admin" && ["youtube","psychology-video-hits"].every(k=>user.sidebarModules?.includes(k));
  if (["/psychology-studio-scripts","/psychology-studio-films","/psychology-studio-accounts","/psychology-studio-styles","/psychology-studio-daily","/psychology-studio-results","/psychology-studio-versions","/psychology-studio-plans","/psychology-studio-series","/psychology-studio-episodes","/psychology-studio","/psychology-studio.html","/psychology-studio-templates","/psychology-studio-templates.html"].includes(pathname.replace(/\/+$/, ""))) return user?.role==="admin" && Boolean(user.sidebarModules?.includes("psychology-studio"));
  if (!user) return false;
  if(["ai-accounts","ai-center","ai-queue","ai-image","ai-video","ai-results"].includes(pathname.slice(1).replace(/\.html$/, "")))return user.role==="admin"&&hasPsychologyModule(user,pathname.slice(1).replace(/\.html$/, ""));
  if(["/image-settings","/image-settings.html","/factory-api","/factory-api.html"].includes(pathname))return user.role==="admin";
  if(pathname.startsWith("/photo-factory"))return user.role==="admin"&&(user.sidebarModules||[]).includes("photo-factory");
  const clean = String(pathname || "").replace(/\/$/, "") || "/";
  if(['/psychology-video-hits','/psychology-video-hits.html','/psychology-video-hits/recreations','/psychology-video-hits/detail','/psychology-video-hits/import','/psychology-video-hit-import.html'].includes(clean))return hasPsychologyModule(user,'psychology-video-hits');
  if (ACCOUNT_DATA_DETAIL_PATHS.includes(clean)) {
    return (user.sidebarModules || []).some((moduleId) => ACCOUNT_DATA_MODULES.includes(moduleId));
  }
  if(['/psychology-copy-usage','/psychology-copy-usage.html','/psychology-peer-hits','/psychology-peer-hits.html','/psychology-copy-library','/psychology-copy-library.html'].includes(clean))return hasPsychologyModule(user,'psychology-peer-hits','psychology-copy-library');
  // 爆款复刻 merged into the publish records page; either saved grant still opens it.
  if(['/psychology-production','/psychology-production.html','/psychology-publish-sources','/psychology-publish-sources.html'].includes(clean))return hasPsychologyModule(user,'psychology-production','psychology-publish-sources');
  const moduleId = moduleIdForPath(pathname);
  if (!moduleId) return true;
  if (moduleId === "tiktok-one-publish") return hasPsychologyModule(user, "tiktok-one-publish", "psychology-publish");
  if (moduleId === "tiktok-one-report") return hasPsychologyModule(user, "tiktok-one-report", "psychology-effects", "psychology-ops-report");
  if(moduleId.startsWith('psychology')) {
    // Preserve administrator bookmarks; members need the explicit new page grant.
    if(user.role==='admin' && moduleId==='psychology-website')return hasPsychologyModule(user,'psychology-website','psychology-autopilot');
    if(user.role==='admin' && moduleId==='psychology-publish-designs')return hasPsychologyModule(user,'psychology-publish-designs','psychology-publish');
    if(moduleId==='psychology-copy-library'||moduleId==='psychology-peer-hits')return hasPsychologyModule(user,'psychology-copy-library','psychology-peer-hits');
    if(moduleId==='psychology-production'||moduleId==='psychology-publish-sources')return hasPsychologyModule(user,'psychology-production','psychology-publish-sources');
    return hasPsychologyModule(user,moduleId);
  }
  if (moduleId === "accounts" || moduleId === "geelark-profiles") return user.role === "admin";
  return (user.sidebarModules || []).includes(moduleId);
}

function moduleItem(id, href, label, roles, group = null, navigationParent = null) {
  return Object.freeze({ id, href, label, roles: Object.freeze([...roles]), group, ...(navigationParent ? { navigationParent } : {}) });
}

export const ARCHIVED_SIDEBAR_GROUP_IDS = Object.freeze(["mid-video", "novel-promotion", "photo-factory", "psychology-legacy", "geelark-backup"]);

function midVideoGroup() {
  return Object.freeze({ id: "mid-video", label: "中视频", archived: true });
}

function novelPromotionGroup() {
  return Object.freeze({ id: "novel-promotion", label: "小说推文", archived: true });
}

function photoFactoryGroup() {
  return Object.freeze({ id: "photo-factory", label: "图文工厂", archived: true });
}

function aiStudioGroup() { return Object.freeze({ id: "ai-studio", label: "AI 创作中心" }); }

function psychologyCenterGroup() {
  return Object.freeze({ id: "psychology-center", label: "心理学中心" });
}

function psychologyGroup() {
  return Object.freeze({ id: "psychology", label: "内容工厂" });
}

function legacyPsychologyToolsGroup() {
  return Object.freeze({ id: "psychology-legacy", label: "旧版模板与互动工具", archived: true });
}

function tiktokOneGroup() {
  return Object.freeze({ id: "tiktok-one", label: "TikTok One" });
}

function officialChannelGroup() {
  return Object.freeze({ id: "official-channel", label: "TikTok账号" });
}

function geelarkBackupGroup() {
  return Object.freeze({ id: "geelark-backup", label: "GeeLark 备用", archived: true });
}
