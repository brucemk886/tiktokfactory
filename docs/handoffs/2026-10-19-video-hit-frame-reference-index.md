# Video Hit image reference index — 2026-10-19

## Goal and measured cause
Reduce idle Factory D1 read amplification. Production Insights measured249 image-orphan SELECTs reading4,610,648,091 rows with zero returned candidates in the last24h (average18,516,659/read). Production EXPLAIN showed a correlated SCAN f on psychology_video_hit_frames. Its existing primary key begins source_id, not asset_id. The five-minute collector keeps running on non-publishing days.

## Decisions and files
- factory-cloud/migrations/0093_video_hit_frame_asset_index.sql: add idempotent full index psychology_video_hit_frames_asset(asset_id). All values are indexed, supporting the existing exact reference predicate without query changes.
- factory-cloud/src/psychology-video-hit-cleanup.test.js:3000-image regression captures the actual collector SQL, proves old SCAN versus new covering-index SEARCH, checks identical candidate sets, idempotent migration and no frame loss, and retains referenced and queued-job-held images.
- docs/CURRENT_STATE.md: concise durable state entry.
- No retention rules, cron cadence, cleanup candidate SQL, job protections or publishing behavior changed. No data deletion or active-task interruption.

## Validation
- Focused cleanup/bulk-delete40/40 passed.
- Full factory-cloud npm test1570/1570 passed, zero skipped. Initial environment lacked puppeteer-core, causing21 import failures; installed the declared25.3.0 version under ignored isolated work/factory-d1-test-deps and pointed only the release root dependency junction there. No package/lock changes. Browser suites naturally completed; no test preload or process termination applied.
- git diff --check and UI asset manifest check required before commit/deploy.

## Release / next step
Commit/push main with clean HEAD==origin/main, deploy only npm run deploy from factory-cloud; remote migration must apply0093, no bypass. Then production EXPLAIN must show SEARCH f USING COVERING INDEX psychology_video_hit_frames_asset before one read-only execution of the unchanged candidate SELECT. Report actual rows_read and compare against prior average with timeframe caveat. One-time index build writes are expected; no repeated expensive pre-index query is needed.
Deployment/version and measured post-index rows are recorded in the parent task handoff after success. Full-day billing reduction needs a later complete-day observation; do not claim already incurred charges disappear.
