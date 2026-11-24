# Video Hits Ready Gallery Batch Download — 2026-11-24

## Goal
Allow operators on the desktop 内容工厂 → 爆款素材库 (`/psychology-video-hits`) ready-to-publish gallery to batch-download selected materials (photos, videos, or mixed cross-page selections up to 100 items) directly from the selection toolbar.

## Decisions
- Packaging runs in the browser as zero-dependency STORE-mode UTF-8 ZIP archives (`0x0800` flag set so Windows Explorer/7-Zip/WinRAR decode Chinese filenames cleanly without mojibake).
- Each selected material is organized into its own numbered folder (`01_<title>_<sourceSuffix>-v<version>/`) containing `文案.txt` (title, material ID, provenance, publish caption, and per-frame copy), ordered images (`01.<ext>`..`15.<ext>`), and/or the video file (`<index>_<title>_v<version>.<ext>`).
- Fetches run with bounded concurrency (3), `AbortController` cancellation (`取消下载`), and automatic 300 MB volume splitting (`第1卷.zip`, `第2卷.zip`, ...) to keep browser memory bounded on large video batches.
- Partial read failures do not discard succeeded items; a root `下载失败记录.txt` records any failed material/file. Selection is preserved after download.
- Added authenticated read-only route `GET|HEAD /api/psychology-video-hits/ready/frame/:sourceId/:version/:frameIndex/file` in `factory-cloud/src/psychology-video-hit-ready.js` so frames backed by external `image_url` download same-origin without CORS errors while enforcing fresh source/asset permissions, HTTPS URL validation, redirect checks, 8 MB limit, and image-signature validation.

## Files changed
- `factory-cloud/src/psychology-video-hit-ready.js`
- `factory-cloud/src/psychology-video-hit-ready.test.js`
- `public/psychology-video-hit-download.js`
- `public/psychology-video-hit-ready.js`
- `public/psychology-video-hits.html`
- `public/psychology-video-hits.css`
- `factory-cloud/src/ui-asset-manifest.js`
- `factory-cloud/package.json`
- `scripts/psychology-video-hit-download.test.js`
- `docs/CURRENT_STATE.md`
- `docs/handoffs/2026-11-24-video-hit-batch-download.md`

## Tests performed
- Focused backend, ZIP unit (including real Windows `.NET ZipFile::ExtractToDirectory` UTF-8 extraction), and desktop Puppeteer UI tests (`psychology-video-hit-ready.test.js`, `psychology-video-hit-bulk-delete.test.js`, `psychology-video-hit-download.test.js`, `psychology-video-hit-delete-ui.test.js`, `ui-assets.test.js`, and existing Video Hits backend suites).
- Visual desktop layout check at 1600×1100 via Puppeteer screenshot.

## Unfinished work
- None for ready-gallery batch download.

## Recommended next step
- If needed later, batch download can also be added to the per-source `/psychology-video-hits/recreations` table view.
