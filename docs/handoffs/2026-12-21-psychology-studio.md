# Handoff: Psychology Studio (Unified Topics & Live-Preview Video Templates)

## Goal
Build a decoupled, desktop-first **心理学中心** (`选题库` + `视频模板`) inside `factory.tiktokaitool.com` focused on validating TikTok `9:16` and YouTube `16:9` / Shorts video template traffic before adding website conversion hooks, X, or GEO.

## Decisions
- **Decoupled Schema (`0103_psychology_studio.sql`)**: Introduced `psychology_studio_topics` (topics independent of visual templates) and `psychology_studio_templates` (reusable video templates with customizable theme, timing, layout, ratio, and CTA overrides). Auto-grants `psychology-studio` to existing `admin` users while keeping member/operator grants and the 18 existing content-factory checkboxes untouched.
- **Navigation & Strict Page Decoupling**: Added top-level admin sidebar group **心理学中心** (`psychology-center`) with two cleanly decoupled views served by `public/psychology-studio.html` (no duplicate in-page tabs), plus Hub shortcut card #05:
  - `/psychology-studio` (`选题库`): 100% pure topic asset management — full-width 2-column topic card grid, 4 pure topic KPIs, `✨ AI 批量出题` + `＋ 新增选题`, and an on-demand `▶ 试播预览` button on each topic opening `#psTheaterDialog` (grouped `横版 16:9` H01–H03 & `竖版 9:16` V01–V03 switcher + live stage + `🖼 封面预览` + clickable beats).
  - `/psychology-studio-templates` (`视频模板`): 100% pure visual template studio — `＋ 新建视频模板`, 4 pure template KPIs, 6 built-in template cards (`3 横 + 3 竖`), parameter tuner, and live preview stage with sample-topic dropdown.
- **3-Layer Orthogonal Model (`内容库 × 展示模板 × 变现目标`)**:
  - **5 Horizontal YouTube `16:9` (`H01–H05`)**: `H01` 3图隐藏积分连测 (`yt_score_quiz`, 平台原生 · 分成), `H02` This or That (`yt_this_or_that`, 平台原生 · 起号), `H03` 4~6格暖亚麻多图 (`yt_linen_quiz`, 平台原生 · 分成), `H04` 深度榜单 `#04→#01` (`yt_ranked_reveal`, 平台原生 · 分成), `H05` 沉浸式 5卡淘汰 (`yt_card_cut`, 网站同款交互 · 引流).
  - **5 Vertical TikTok / Shorts `9:16` (`V01–V05`)**: `V01` 四宫格淘汰 (`grid_elimination`, 网站同款交互 · 引流/起号), `V02` 上下对决 (`versus_duel`, 平台原生 · 起号), `V03` 四图潜意识 (`pick_card_reveal`, 平台原生 · 起号/引流), `V04` 61s+ 中视频连测 (`vertical_midform_quiz`, 平台原生 · TK 61s+ 分成), `V05` `$1,000,000` 预算拍卖/依恋触发卡 (`budget_auction_card`, 网站同款交互 · 引流).
  - **3 Monetization Tracks**: `起号拉流` (`psych-studio-growth`), `平台广告分成` (`psych-studio-ad`), `独立站引流` (`psych-studio-site`) — automatically controls round/duration targets, ending CTA, and Material Library `import_source` track routing.
- **End-to-End Real MP4 Rendering & Material Library Auto-Ingest (`0104_psychology_studio_renders.sql`)**:
  - `POST /api/psychology-studio/renders` enqueues `psychology-studio-render` jobs in `factory_jobs` (capability-guarded with `psychologyStudioRender: true` in `claimTypeFilter` so older workers ignore them).
  - `scripts/psychology-studio-render-job.js` caches remote card WebPs locally, synthesizes synchronized stereo WAV audio (`scripts/psychology-studio-audio.js`), renders crisp `1080×1920` or `1920×1080` 30fps H.264+AAC MP4s via `remotion/psychology-studio-video.jsx`, probes them with `ffprobe`, and `scripts/factory-cloud-worker.js` streams finished MP4s via `PUT /api/worker/psychology-studio-renders/:id/upload` directly into R2 + `psychology_video_hits` + `psychology_video_assets`, unlocking 1-click TikTok (`/psychology-publish`), TikTok One (`/tiktok-one`), and YouTube (`/youtube?asset=`) deep-links.
- **20 Pre-seeded Curated Topics + AI Batch Generation**: Idempotent `v3` seed upgrade preserves custom templates and user deletions.

## Files Changed
- `factory-cloud/migrations/0103_psychology_studio.sql`
- `factory-cloud/migrations/0104_psychology_studio_renders.sql`
- `scripts/psychology-studio-storyboard.js`
- `scripts/psychology-studio-audio.js`
- `scripts/psychology-studio-render-job.js`
- `scripts/factory-cloud-worker.js`
- `remotion/psychology-studio-video.jsx`
- `remotion/root.jsx`
- `factory-cloud/src/psychology-studio.js`
- `factory-cloud/src/jobs.js`
- `factory-cloud/src/psychology-studio.test.js`
- `factory-cloud/src/sidebar.js`
- `factory-cloud/src/pages.js`
- `factory-cloud/src/index.js`
- `factory-cloud/src/ui-asset-manifest.js`
- `factory-cloud/package.json`
- `public/psychology-studio.html`
- `public/psychology-studio.css`
- `public/psychology-studio.js`
- `public/access.js`
- `public/hub.js`
- `docs/CURRENT_STATE.md`

## Tests Performed
- Unit & integration tests (`node --test src/psychology-studio.test.js src/psychology-member-permissions.test.js ../scripts/sidebar-modules.test.js src/ui-assets.test.js src/jobs.test.js`): 67/67 passed (including V04 >= 61s duration check, worker capability guard, and MP4 upload -> Material Library -> TikTok/YouTube publish links).
- Real Remotion MP4 render QA: rendered `V05` (`1080×1920`, `15.21s`, H.264+AAC, 12.4 MB) and `H01` (`1920×1080`, `32.79s`, H.264+AAC, 12.5 MB) and visually inspected 6 extracted frames.
- Desktop `1440×900` visual QA on local `wrangler dev`: verified 0 console errors, 0 HTTP 4xx/5xx errors, 0 horizontal overflow, all 10 templates (`5 横 + 5 竖`), origin/monetization badges, `#psRenderDialog` -> `#psQueueDialog` live enqueue, and live `V05` `$1,000,000` budget auction preview.

## Unfinished Work
- Add optional voiceover TTS (Kokoro / ElevenLabs) overlay on top of the synthesized SFX/ambient track if desired after initial traffic validation, and connect per-topic/per-template analytics attribution once published videos accumulate views.

## Recommended Next Step
Start the local worker (`node scripts/server.js` with `work/factory-cloud-worker.json`) to auto-claim queued MP4 renders, test 2–3 real clips per monetization track (`起号拉流` / `广告分成` / `独立站引流`) across TikTok and YouTube, and iterate on the top-performing templates.
