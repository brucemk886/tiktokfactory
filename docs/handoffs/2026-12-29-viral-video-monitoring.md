# Viral video monitoring

- Goal: Give Gemini a video-level read and batch write API and show individual video growth on the research page.
- Decisions: psychology benchmarks.viral.videos.list (cursor or videoId) and benchmarks.viral.videos.import. Shared benchmark access, admin writes. Store video IDs as strings and merge dated samples in factory_kv. Same-day edits preserve omitted metrics. Earlier samples never replace newer metadata. Seed only existing representative links with unverified notes and no metrics. No TikHub, publishing or remake side effects.
- Files: viral-videos handler, benchmarks routing and tests, API catalog, viral-tracks UI, desktop tests and manifest.
- Tests: 58 API, permission, asset and desktop tests passed. No live publisher calls.
- Remaining: Gemini scheduling and data collection run externally.
- Next: Check the first two Gemini imports for each video to confirm growth.
