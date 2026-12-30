# 爆款赛道

- Goal: Import TikTok research into a multi-track overview under 赛道与对标.
- Decisions: Shared research data for benchmark readers. Admin writes via session or psychology benchmarks.viral.import, read via benchmarks.viral.list. Latest dated row per case-insensitive track and handle in factory_kv. Keep separate from operational tracks, crawls and queues.
- Files: viral-tracks UI and handler, benchmarks handler and tests, factory API catalog, navigation, route grants, asset manifest and desktop browser test.
- Tests: 58 passed across Factory API, benchmarks, member permissions, UI assets and desktop browser.
- Remaining: Source observations are unverified snapshots. No scheduled refresh or automatic onboarding.
- Next: Import fresh dated research via the same action. Keep keys and source records outside Git.
