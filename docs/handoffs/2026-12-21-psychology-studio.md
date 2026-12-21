# Handoff: Psychology Studio (Unified Topics & Live-Preview Video Templates)

## Goal
Build a decoupled, desktop-first **心理学中心** (`选题库` + `视频模板`) inside `factory.tiktokaitool.com` focused on validating TikTok `9:16` and YouTube `16:9` / Shorts video template traffic before adding website conversion hooks, X, or GEO.

## Decisions
- **Decoupled Schema (`0103_psychology_studio.sql`)**: Introduced `psychology_studio_topics` (topics independent of visual templates) and `psychology_studio_templates` (reusable video templates with customizable theme, timing, layout, ratio, and CTA overrides). Auto-grants `psychology-studio` to existing `admin` users while keeping member/operator grants and the 18 existing content-factory checkboxes untouched.
- **Navigation**: Added top-level admin sidebar group **心理学中心** (`psychology-center`) with two routes served by `public/psychology-studio.html`: `/psychology-studio` (`选题库`) and `/psychology-studio-templates` (`视频模板`), plus Hub shortcut card #05.
- **4 Curated Viral Video Templates + Live Browser Previewer**:
  - `T01` 四宫格连续淘汰 (`9:16`, `grid_elimination`)
  - `T02` 上下极限二选一 (`9:16`, `versus_duel`)
  - `T03` 暖纸多题连测 (`16:9` YouTube, `yt_linen_quiz`, supports 1–3 topic compilation preview)
  - `T04` 四图第一眼潜意识 (`9:16`, `pick_card_reveal`)
  - Uses CSS container queries (`cqw`), real-time `requestAnimationFrame` timeline playback, Web Audio synthesized countdown/stamp/chime SFX, clickable storyboard beats, fullscreen theater preview, and Render JSON export.
- **12 Pre-seeded Curated Topics + AI Batch Generation**: First load seeds 12 English/Chinese viral psychology topics backed by 20 live 35mm cards from `https://deeppersonaai.com/cards/*.webp` (idempotent KV guard so deletions persist), plus `POST /api/psychology-studio/topics/generate` using `KIE_API_KEY` Gemini Flash.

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
- Unit & integration tests (`node --test src/psychology-studio.test.js src/psychology-member-permissions.test.js ../scripts/sidebar-modules.test.js src/ui-assets.test.js`): 51/51 passed.
- Desktop `1440×900` visual QA on local `wrangler dev`: verified 0 console errors, 0 HTTP 404 image errors across all 20 card URLs, 0 horizontal overflow on both tabs and modals, live `9:16` `CUT` stamp preview, and unclipped `16:9` YouTube warm-linen 6-card spotlight preview.

## Unfinished Work
- Connect the exported Render JSON spec (`psychology-studio-render-v1`) to local Remotion rendering so approved Topic × Template combos batch-render MP4s directly into the material library and existing TikTok / YouTube publish queues.

## Recommended Next Step
Review the live templates and topics on `https://factory.tiktokaitool.com/psychology-studio`, finalize the 2–3 winning visual templates, then wire one-click Remotion MP4 batch rendering + `topic_id`/`template_id` performance tagging into the existing TikTok & YouTube queues.
