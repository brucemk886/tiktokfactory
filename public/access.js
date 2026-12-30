ensureThemeStylesheet();
ensureConsoleAssets();

const NAV_CACHE_KEY = "lf:nav:v2";
const NAV_CACHE_TTL_MS = 5 * 60 * 1000;

function readNavCache() {
  try {
    const raw = sessionStorage.getItem(NAV_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.ts || Date.now() - parsed.ts > NAV_CACHE_TTL_MS || !Array.isArray(parsed.payload?.sidebarModules)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeNavCache(payload, rawJson) {
  try {
    sessionStorage.setItem(NAV_CACHE_KEY, JSON.stringify({ ts: Date.now(), json: rawJson, payload }));
  } catch {}
}

function clearNavCache() {
  try { sessionStorage.removeItem(NAV_CACHE_KEY); } catch {}
}

function applyNavigationPayload({ user, home, sidebarModules }) {
  document.documentElement.dataset.role = user.role;

  renderCanonicalSidebars(user, sidebarModules);
  applyRoleVisibility(user);
  const hasVideoHits = (user.sidebarModules || []).includes("psychology-video-hits");
  const psychologyHome = sidebarModules.find(item => item.id === (hasVideoHits ? "psychology-video-hits" : "psychology")) || sidebarModules.find(item => item.id === "psychology");
  if (psychologyHome) {
    document.documentElement.dataset.psychologyHome = psychologyHome.href;
    document.querySelectorAll('[data-business="psychology"]').forEach(card => { card.href = psychologyHome.href; });
  }
  document.querySelectorAll("[data-template-module]").forEach(card => {
    card.hidden = !(user.sidebarModules || []).includes(card.dataset.templateModule);
    if (card.dataset.topicBankHref && (user.sidebarModules || []).includes("psychology-topic-bank")) {
      card.href = card.dataset.topicBankHref;
      const action = card.querySelector("b");
      if (action) action.textContent = "进入题目列表 →";
    }
  });
  const homePath = home || (user.role === "admin" ? "/" : "");
  document.querySelectorAll(".app-brand, .tasks-brand").forEach((item) => {
    item.href = homePath || "#";
    const small = item.querySelector("small");
    const activeGroup = document.querySelector(".sidebar-group.is-open .sidebar-group-toggle span");
    const localWorker = ["localhost", "127.0.0.1"].includes(location.hostname);
    if (small) small.textContent = activeGroup?.textContent || (user.role === "admin" ? (localWorker ? "本地执行" : "业务总览") : "GeeLark 备用");
  });
  window.__LF_NAV_STATE = { user, home, sidebarModules };
  document.documentElement.dataset.sidebarReady = "true";
  window.dispatchEvent(new CustomEvent("lf:sidebar-ready", { detail: { user, home, sidebarModules } }));

  document.querySelectorAll("[data-account-name]").forEach((item) => {
    item.textContent = user.username;
  });
  document.querySelectorAll("[data-logout]").forEach((button) => {
    if (button.dataset.logoutBound) return;
    button.dataset.logoutBound = "true";
    button.addEventListener("click", async () => {
      clearNavCache();
      await fetch("/api/auth/logout", { method: "POST" });
      location.assign("/login");
    });
  });
}

async function loadNavigationGuard(forceFresh = false) {
  const cached = forceFresh ? null : readNavCache();
  if (cached) applyNavigationPayload(cached.payload);
  try {
    const response = await fetch("/api/auth/me?view=navigation", { cache: "no-store" });
    if (!response.ok) {
      clearNavCache();
      return location.assign("/login");
    }
    const payload = await response.json();
    if (!Array.isArray(payload.sidebarModules)) throw new Error("Sidebar catalog is unavailable.");
    const rawJson = JSON.stringify(payload);
    writeNavCache(payload, rawJson);
    if (!cached || cached.json !== rawJson) {
      applyNavigationPayload(payload);
    }
  } catch {
    if (!cached) location.assign("/login");
  }
}

loadNavigationGuard();
window.addEventListener("lf:refresh-sidebar", () => { clearNavCache(); loadNavigationGuard(true); });

function renderCanonicalSidebars(user, sidebarModules) {
  const visibleModules = Array.isArray(user.sidebarModules) ? new Set(user.sidebarModules) : null;
  document.querySelectorAll(".tasks-nav, .side-tabs").forEach((nav) => {
    ensureSidebarChrome(nav);
    nav.querySelectorAll("a[href], .sidebar-group, .sidebar-archived").forEach((item) => {
      if (!item.classList.contains("app-brand") && !item.classList.contains("tasks-brand")) item.remove();
    });
    const insertionPoint = nav.querySelector("[data-logout]");
    const fragment = document.createDocumentFragment();
    const available = sidebarModules.filter((item) => {
      if (item.navigationParent && (!visibleModules || visibleModules.has(item.navigationParent))) return false;
      if (!Array.isArray(item.roles) || !item.roles.includes(user.role)) return false;
      if (item.id === "youtube" && !visibleModules?.has("psychology-video-hits")) return false;
      return !visibleModules || visibleModules.has(item.id);
    }).flatMap((item) => {
      if (item.id === "youtube") {
        const group = { id: "youtube", label: "YouTube" };
        return [
          { ...item, group, label: "发布视频" },
          { ...item, group, id: "youtube-records", href: "/youtube-records", label: "发布记录" },
        ];
      }
      if (item.id === "psychology-benchmarks") {
        return [item, { ...item, id: "viral-tracks", href: "/psychology-benchmarks/viral", label: "爆款赛道" }];
      }
      if (item.id === "psychology-studio") {
        const group = { id: "psychology-center", label: "心理学中心" };
        return [
          { ...item, group, id: "psychology-studio-scripts", href: "/psychology-studio-scripts", label: "爆款视频" },
          { ...item, group, id: "psychology-studio-films", href: "/psychology-studio-films", label: "出片记录" },
          { ...item, group, id: "psychology-studio-templates", href: "/psychology-studio-templates", label: "视频画风" },
          { ...item, group, id: "psychology-studio-results", href: "/psychology-studio-results", label: "效果排名" },
          { ...item, group, label: "选题库", href: "/psychology-studio" },
        ];
      }
      return [item];
    });
    const topNodes = [], coreNodes = [], archivedNodes = [], systemNodes = [];
    const emittedGroups = new Set();
    let archivedActive = false;
    available.forEach((item) => {
      if (!item.group?.id) {
        (item.id === "hub" ? topNodes : systemNodes).push(createSidebarLink(item));
        return;
      }
      if (emittedGroups.has(item.group.id)) return;
      emittedGroups.add(item.group.id);
      const items = available.filter((candidate) => candidate.group?.id === item.group.id);
      const node = items.length === 1 && item.group.id !== "tiktok-one" ? createSidebarLink(items[0]) : createSidebarGroup(item.group, items);
      if (item.group.archived) {
        if (items.some(isSidebarActive)) archivedActive = true;
        archivedNodes.push(node);
      } else {
        coreNodes.push(node);
      }
    });
    topNodes.forEach((node) => fragment.append(node));
    coreNodes.forEach((node) => fragment.append(node));
    systemNodes.forEach((node) => fragment.append(node));
    if (archivedNodes.length) {
      const drawer = document.createElement("details");
      drawer.className = "sidebar-archived";
      if (archivedActive) drawer.open = true;
      const summary = document.createElement("summary");
      summary.className = "sidebar-archived-toggle";
      summary.textContent = `历史与备用（${archivedNodes.length}）`;
      const body = document.createElement("div");
      body.className = "sidebar-archived-body";
      archivedNodes.forEach((node) => body.append(node));
      drawer.append(summary, body);
      fragment.append(drawer);
    }
    nav.insertBefore(fragment, insertionPoint || null);
    if (!nav.querySelector(".sidebar-user")) {
      nav.insertBefore(createSidebarUser(user), insertionPoint || null);
    }
  });
}

function ensureThemeStylesheet() {
  if (document.querySelector('link[data-lf-theme], link[href="/theme-ops.css"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/theme-ops.css";
  link.dataset.lfTheme = "light";
  document.head.insertBefore(link, document.querySelector("link[data-lf-console]"));
}

function ensureSidebarChrome(nav) {
  if (nav.classList.contains("tasks-nav")) return;
  if (!nav.querySelector(".app-brand")) {
    const brand = document.createElement("a");
    brand.className = "app-brand";
    brand.href = "/";
    brand.setAttribute("aria-label", "Local Factory");
    brand.innerHTML = "<span>LF</span><b>Local Factory<small>业务总览</small></b>";
    nav.prepend(brand);
  }
  if (!nav.querySelector("[data-logout]")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nav-logout";
    button.dataset.logout = "";
    button.textContent = "退出登录";
    nav.append(button);
  }
}

function createSidebarUser(user) {
  const box = document.createElement("div");
  box.className = "sidebar-user";
  const mark = document.createElement("i");
  mark.textContent = String(user.username || "U").slice(0, 1).toUpperCase();
  const meta = document.createElement("div");
  const name = document.createElement("b");
  name.dataset.accountName = "";
  name.textContent = user.username || "";
  const role = document.createElement("small");
  role.textContent = user.role === "admin" ? "管理员" : "运营";
  meta.append(name, role);
  box.append(mark, meta);
  return box;
}

function isSidebarActive(item) {
  const current = sidebarPath(location.pathname);
  if (item.href === "/psychology-templates" && ["/psychology", "/psychology-collage", "/psychology-target-2", "/psychology-photo"].includes(current)) return true;
  if (item.href === "/psychology-publish-sources" && ["/psychology-effects", "/psychology-ops-report"].includes(current)) return true;
  return current === item.href;
}

function createSidebarLink(item) {
  const link = document.createElement("a");
  link.href = item.href;
  link.textContent = item.label;
  link.dataset.sidebarModule = item.id;
  if (isSidebarActive(item)) {
    link.className = "is-active";
    link.setAttribute("aria-current", "page");
  }
  return link;
}

function createSidebarGroup(group, items) {
  const active = items.some(isSidebarActive);
  const wrapper = document.createElement("div");
  wrapper.className = `sidebar-group${active ? " is-open" : ""}`;
  wrapper.dataset.sidebarGroup = group.id;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sidebar-group-toggle";
  button.setAttribute("aria-expanded", String(active));
  const label = document.createElement("span");
  label.textContent = group.label;
  const chevron = document.createElement("span");
  chevron.className = "sidebar-group-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "⌄";
  button.append(label, chevron);
  const children = document.createElement("div");
  children.className = "sidebar-group-items";
  children.hidden = !active;
  items.forEach((item) => children.append(createSidebarLink(item)));
  button.addEventListener("click", () => {
    const open = !wrapper.classList.contains("is-open");
    wrapper.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
    children.hidden = !open;
  });
  wrapper.append(button, children);
  return wrapper;
}

function sidebarPath(pathname) {
  const normalized = pathname.replace(/\/$/, "") || "/";
  if (["/psychology-video-hits/recreations", "/psychology-video-hits/detail", "/psychology-video-hits/import", "/psychology-video-hit-import.html"].includes(normalized)) return "/psychology-video-hits";
  if (["/psychology-copy-usage", "/psychology-copy-usage.html"].includes(normalized)) return "/psychology-copy-library";
  if (normalized === "/tiktok-connections-organize") return "/tiktok-connections";
  if (["/official-account-detail", "/official-account-videos", "/official-video-detail"].includes(normalized)) {
    const module = new URLSearchParams(location.search).get("module");
    if (module === "psychology") return "/psychology-effects";
    if (module === "mid-video") return "/mid-video-effects";
    return "/official-analytics";
  }
  if (["/novel-rewrite", "/novel-audio", "/rewrite-records"].includes(normalized)) return "/novel-library";
  if (normalized === "/psychology-narrative") return "/psychology-target-2";
  if (normalized === "/operator") return "/operator/third-party";
  return normalized;
}

function applyRoleVisibility(user) {
  document.querySelectorAll("[data-admin-only]").forEach((item) => {
    if (user.role !== "admin") item.hidden = true;
  });
}

function ensureConsoleAssets() {
  if (document.querySelector('link[data-lf-console]')) return;
  const link=document.createElement('link');link.rel='stylesheet';link.href='/admin-ui.css';link.dataset.lfConsole='true';document.head.append(link);
  const script=document.createElement('script');script.src='/admin-ui.js';script.defer=true;document.head.append(script);
}
