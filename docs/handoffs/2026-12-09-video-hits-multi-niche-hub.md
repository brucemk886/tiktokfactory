# Video Hits Multi-Niche Content Distribution Hub

## Goal

Generalize the Content Factory Video Hits gallery, manual video/photo publishing pickers, autopilot plans, and unified Factory API so multiple niches / account IPs (such as `warm-chibi-1`, `warm-chibi-2`, `warm-chibi-3`, `gpt-dot`, `grokbot`) operate cleanly through one shared distribution hub without cross-niche leakage.

## Decisions

- Reused `psychology_video_hits.import_source` as the zero-breaking-change niche/pipeline identifier across Video Hits, manual publishing, and autopilot.
- Added additive D1 migration `0094_autopilot_import_source.sql` (`psychology_autopilots.content_import_source TEXT NOT NULL DEFAULT ''`). Legacy pilots stay empty (all sources) with identical idempotency hashes.
- Ready gallery (`/api/psychology-video-hits/ready`), source list (`/api/psychology-video-hits`), video picker (`/api/psychology-video-library?source=video-hits`), and photo picker (`/api/psychology-video-hits/photo-library`) now return dynamic `importSources` facet counts and support exact `importSource` filtering.
- `normalizeAutoPublish` and `drawHitVideoBatch` accept optional `importSource` for `sourceType: "video-hits"`, strictly isolating draws to one niche.
- Autopilot (`POST /api/psychology-autopilot`) accepts optional `contentImportSource` for `contentSource: "video-hits"` and forwards it to both `video-hits-video` and `video-hits-photo` execution paths.
- Exposed `psychology / videoHits.ready` in `/api/v1/factory` (`factory-api-catalog.js` & `factory-api.js`).
- Upgraded desktop UI in Video Hits (1-click niche/source filter pills + live counts + dynamic datalist + card niche badge), Publish (niche filter selectors in One video picker, normal video-hit draw, and photo picker), and Autopilot (niche badge on pilot cards).

## Files changed

- `factory-cloud/migrations/0094_autopilot_import_source.sql`
- `scripts/psychology-auto-publish.js`
- `factory-cloud/src/psychology-video-hit-ready.js`
- `factory-cloud/src/psychology-video-hits.js`
- `factory-cloud/src/psychology-video-hit-publishing.js`
- `factory-cloud/src/psychology-video-hit-photos.js`
- `factory-cloud/src/psychology-video-library.js`
- `factory-cloud/src/psychology-autopilot.js`
- `factory-cloud/src/factory-api.js`
- `factory-cloud/src/factory-api-catalog.js`
- `factory-cloud/src/ui-asset-manifest.js`
- `factory-cloud/src/psychology-video-hit-multi-niche.test.js`
- `public/psychology-video-hits.html`, `public/psychology-video-hits.css`, `public/psychology-video-hit-ready.js`, `public/psychology-video-hits.js`
- `public/psychology-auto-publish.html`, `public/psychology-auto-publish.js`, `public/psychology-video-picker.js`, `public/psychology-hit-photo-picker.js`
- `public/psychology-autopilot.js`
- `docs/CURRENT_STATE.md`

## Tests performed

- `node factory-cloud/scripts/ui-asset-manifest.mjs --check`: passed.
- `node --test --experimental-test-isolation=none` across 11 test files (`psychology-video-hit-multi-niche.test.js`, `psychology-video-hit-ready.test.js`, `psychology-video-hits.test.js`, `psychology-video-hit-photos.test.js`, `psychology-video-hit-admin.test.js`, `psychology-video-hit-bulk-delete.test.js`, `psychology-video-hit-cleanup.test.js`, `psychology-autopilot.test.js`, `factory-api.test.js`, `psychology-member-permissions.test.js`, `scripts/sidebar-modules.test.js`): 210 passed, 0 failed.

## Unfinished work

None for Stage 2.

## Recommended next step

Configure `factory_chibi_bridge.py` with per-account `importSource` slugs (`warm-chibi-1`, `warm-chibi-2`, `warm-chibi-3`) or proceed to Stage 3 (legacy module archival and navigation streamlining).
