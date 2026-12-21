# Handoff: Psychology Studio (Unified Topics & Live-Preview Video Templates)

## Goal
Build a decoupled, desktop-first **心理学中心** (`选题库` + `视频模板`) inside `factory.tiktokaitool.com` focused on validating TikTok `9:16` and YouTube `16:9` / Shorts video template traffic before adding website conversion hooks, X, or GEO.

## Decisions
- **Decoupled Schema (`0103_psychology_studio.sql`)**: Introduced `psychology_studio_topics` (topics independent of visual templates) and `psychology_studio_templates` (reusable video templates with customizable theme, timing, layout, ratio, and CTA overrides). Auto-grants `psychology-studio` to existing `admin` users while keeping member/operator grants and the 18 existing content-factory checkboxes untouched.
- **Navigation & Strict Page Decoupling**: Added top-level admin sidebar group **心理学中心** (`psychology-center`) with two cleanly decoupled views served by `public/psychology-studio.html` (no duplicate in-page tabs), plus Hub shortcut card #05:
  - `/psychology-studio` (`选题库`): 100% pure topic asset management — full-width 2-column topic card grid, 4 pure topic KPIs, `✨ AI 批量出题` + `＋ 新增选题`, and an on-demand `▶ 试播预览` button on each topic opening `#psTheaterDialog` (grouped `横版 16:9` H01–H03 & `竖版 9:16` V01–V03 switcher + live stage + `🖼 封面预览` + clickable beats).
  - `/psychology-studio-templates` (`视频模板`): 100% pure visual template studio — `＋ 新建视频模板`, 4 pure template KPIs, 6 built-in template cards (`3 横 + 3 竖`), parameter tuner, and live preview stage with sample-topic dropdown.
- **3 Horizontal + 3 Vertical Viral Video Templates + Live Browser Previewer**:
  - **YouTube `16:9` (3)**:
    - `H01` YT 3图隐藏积分连测 (`yt_score_quiz`: Rules → 3 unlabeled portrait photos + circular badge/timer → hidden `1/2/3` score pop → final score-bracket archetype reveal + 1-click 6-card YouTube thumbnail cover preview)
    - `H02` YT This or That 审美二选一 (`yt_this_or_that`: Left vs Right split-screen + centered `OR` badge)
    - `H03` YT 4~6格多图直觉解读 (`yt_linen_quiz`: warm-linen multi-card spotlight)
  - **TikTok / Shorts `9:16` (3)**:
    - `V01` 竖版四宫格连续淘汰 (`grid_elimination`)
    - `V02` 竖版上下极限二选一 (`versus_duel`)
    - `V03` 竖版四图第一眼潜意识 (`pick_card_reveal`)
  - Uses CSS container queries (`cqw`), real-time `requestAnimationFrame` timeline playback, Web Audio synthesized countdown/stamp/chime SFX, clickable storyboard beats, fullscreen theater preview, and Render JSON export.
- **17 Pre-seeded Curated Topics + AI Batch Generation**: Includes 5 YouTube 200K–1.1M view verified hit themes (Red/Green Flag, Loved/Hated/Secretly Admired, Which Career Suits You, Introvert/Extrovert/Ambivert, True Aesthetic Style) plus 12 relationship/life/attachment topics backed by 20 live 35mm cards from `https://deeppersonaai.com/cards/*.webp`, with idempotent `v2` seed upgrade that preserves custom templates and user deletions.

## Files Changed
- `factory-cloud/migrations/0103_psychology_studio.sql`
- `factory-cloud/src/psychology-studio.js`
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
- Unit & integration tests (`node --test src/psychology-studio.test.js src/psychology-member-permissions.test.js ../scripts/sidebar-modules.test.js src/ui-assets.test.js`): 52/52 passed.
- Desktop `1440×900` visual QA on local `wrangler dev`: verified 0 console errors, 0 HTTP 404 image errors across all 20 card URLs, 0 horizontal overflow, pure decoupled `/psychology-studio` (2-column full-width topic bank + on-demand `#psTheaterDialog` preview with H01–H03 / V01–V03 grouped switcher) and pure `/psychology-studio-templates` workbench with high-contrast `.ps-beat-btn.is-current` active beats.

## Unfinished Work
- Connect the exported Render JSON spec (`psychology-studio-render-v1`) to local Remotion rendering so approved Topic × Template combos batch-render MP4s directly into the material library and existing TikTok / YouTube publish queues.

## Recommended Next Step
Review the live templates and topics on `https://factory.tiktokaitool.com/psychology-studio`, finalize the 2–3 winning visual templates, then wire one-click Remotion MP4 batch rendering + `topic_id`/`template_id` performance tagging into the existing TikTok & YouTube queues.
