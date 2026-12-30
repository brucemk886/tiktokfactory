# Local render scratch paths

- Goal: Make large temporary render media configurable independently of final exports and persistent state.
- Decisions: Local config renderTempDir overrides FACTORY_RENDER_TEMP. Without either setting the previous directories remain effective. Use the scratch folder for worker child TEMP/TMP/TMPDIR, comparison pairs, drawer, psychology projects, remixes and core intermediate video files. Keep credentials, job metadata and final paths unchanged.
- Files: scripts/storage-paths.js and tests, factory-cloud-worker.js, studio-comparisons.js, video-core.js, psychology render job entry points and video remix.
- Tests: Worker, storage, film, remix and drawer suites. Smoke-tested local FFmpeg and ffprobe output on the configured volume.
- Remaining: Third-party apps with their own scratch preferences need to honor the dedicated AI_RENDER_TEMP path. Windows global temporary storage is unchanged.
- Next: Use the new local config on the next worker start. Do not restart running jobs.
