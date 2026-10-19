# Video Hit cleanup hourly cadence — 2026-10-19

## Goal
User requested changing automatic material cleanup from every5minutes to hourly after the asset-reference index cost fix.

## Decisions / files
- factory-cloud/src/index.js: remove only psychology-video-hit-cleanup from the five-minute branch; add a dedicated hourly branch with early return so daily maintenance does not run hourly.
- factory-cloud/wrangler.jsonc: add 0 * * * * while retaining minute, five-minute and both daily triggers.
- factory-cloud/src/psychology-video-hit-cleanup.js: policy.intervalMinutes60.
- public/psychology-video-hits.html: status dialog says 每小时检查一次.
- factory-cloud/src/psychology-video-hit-cleanup.test.js: policy assertion and integration coverage that hourly runs collector once, no daily maintenance, five-minute publication recovery remains and collector is absent, all cron expressions unique/configured, status copy consistent.
- docs/CURRENT_STATE.md: hourly cadence entry.
Original24-hour grace, reference/active-job protections, cleanup limits and failure policies unchanged. Eligible files/slots may wait up to about another hour for automatic cleanup. No active render/publish jobs interrupted.

## Validation
45/45 focused cleanup and scheduler/maintenance tests passed, zero skipped; real provider publishing mocked, no live publishing called. UI manifest and diff checks required before release. Previous full1570/1570 validation belongs to the preceding index release, not this change.

## Release / next step
Commit/pushmain, clean HEAD==origin/main, deploy only npm run deploy from factory-cloud with remote D1 migration check. Verify Cloudflare confirms hourly trigger and live source has correct isolated branches and policy60; avoid invoking collector on production just to test cadence. Save final commit/version in parent task handoff. No further work planned after verification.
