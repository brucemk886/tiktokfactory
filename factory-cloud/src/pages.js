const PAGE_FILES = {
  "/youtube": "youtube.html",
  "/youtube-records": "youtube-records.html",
  "/psychology-benchmarks": "psychology-benchmarks.html",
  "/psychology-video-hits": "psychology-video-hits.html",
  "/psychology-video-hits/import": "psychology-video-hit-import.html",
  "/psychology-video-hits/recreations": "psychology-video-hits.html",
  "/psychology-video-hits/detail": "psychology-video-hits.html",
  "/psychology-website": "psychology-website.html",
  "/ai-accounts": "ai-video.html",
  "/ai-center": "ai-video.html",
  "/ai-queue": "ai-video.html",
  "/ai-image": "ai-video.html",
  "/ai-results": "ai-video.html",
  "/ai-video": "ai-video.html",
  "/image-settings": "image-settings.html",
  "/factory-api": "factory-api.html",
  "/photo-factory": "photo-factory.html",
  "/photo-factory/library": "photo-factory.html",
  "/photo-factory/templates": "photo-factory.html",
  "/photo-factory/autopilot": "photo-factory.html",
  "/photo-factory/reports": "photo-factory.html",
  "/": "hub.html",
  "/work-journal": "work-journal.html",
  "/work-journal-mindmap": "work-journal-mindmap.html",
  "/login": "login.html",
  "/setup": "setup.html",
  "/accounts": "accounts.html",
  "/geelark-profiles": "geelark-profiles.html",
  "/mid-video": "mid-video.html",
  "/podcast": "index.html",
  "/schulte": "schulte.html",
  "/psychology-collage": "psychology-collage.html",
  "/psychology-target-2": "psychology-narrative.html",
  "/psychology-narrative": "psychology-narrative.html",
  "/psychology-photo": "psychology-photo.html",
  "/quiz": "quiz.html",
  "/ai": "ai.html",
  "/novel-strategy": "novel-strategy.html",
  "/novel-library": "novel-library.html",
  "/novel-peer-hits": "novel-peer-hits.html",
  "/novel-effects": "novel-effects.html",
  "/novel-audio": "novel-audio.html",
  "/novel-rewrite": "novel-rewrite.html",
  "/rewrite-records": "rewrite-records.html",
  "/operator": "operator.html",
  "/operator/official": "operator.html",
  "/operator/third-party": "operator.html",
  "/tasks": "tasks.html",
  "/novel-exceptions": "novel-exceptions.html",
  "/geelark-tasks": "tasks.html",
  "/psychology": "psychology.html",
  "/psychology-templates": "psychology-templates.html",
  "/psychology-peer-hits": "psychology-peer-hits.html",
  "/psychology-production": "psychology-production.html",
  "/tiktok-connections": "tiktok-connections.html",
  "/tiktok-connections-organize": "tiktok-connections-organize.html",
  "/official-group-report": "official-group-report.html",
  "/ops-report": "official-group-report.html",
  "/novel-ops-report": "official-group-report.html",
  "/mid-video-ops-report": "official-group-report.html",
  "/psychology-ops-report": "psychology-operations.html",
  "/mid-video-publish": "module-publish.html",
  "/psychology-topic-bank": "psychology-topic-bank.html",
  "/psychology-publish-designs": "psychology-creative.html",
  "/psychology-copy-library": "psychology-copy-library.html",
  "/psychology-copy-usage": "psychology-copy-usage.html",
  "/psychology-publish": "psychology-auto-publish.html",
  "/tiktok-one": "psychology-auto-publish.html",
  "/tiktok-one-report": "official-group-report.html",
  "/psychology-comments": "psychology-comments.html",
  "/psychology-publish-sources": "psychology-publish-sources.html",
  "/psychology-autopilot": "psychology-autopilot.html",
  "/mid-video-effects": "official-analytics.html",
  "/psychology-effects": "official-group-report.html",
  "/official-analytics": "official-analytics.html",
  "/official-publish-records": "official-publish-records.html",
  "/official-account-detail": "official-account-detail.html",
  "/official-account-videos": "official-account-videos.html",
  "/official-video-detail": "official-video-detail.html",
  "/geelark-novel-effects": "novel-effects.html",
  "/analytics": "analytics.html",
  "/analytics-settings": "analytics-settings.html",
  "/stats": "stats.html",
  "/reddit": "reddit.html",
  "/asset-cutter": "asset-cutter.html"
};

const PUBLIC_PATHS = new Set(["/login", "/setup", "/login.js", "/setup.js", "/app.css", "/access.css", "/theme-ops.css"]);

export function pageFileFor(pathname) {
  if (PAGE_FILES[pathname]) return PAGE_FILES[pathname];
  return "";
}

export function isPublicPath(pathname) {
  return PUBLIC_PATHS.has(pathname);
}

export function rewriteAssetRequest(request, url, fileName) {
  const next = new URL(url);
  next.pathname = `/${fileName}`;
  return new Request(next, request);
}
