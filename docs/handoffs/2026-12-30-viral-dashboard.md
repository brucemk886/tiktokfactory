# Viral research daily dashboard

- Goal: Make the daily Gemini research actionable, including engagement-only video observations.
- Decisions: Default to dashboard, keep accounts and videos as deep links. Include all collected accounts in totals. Show latest research date, day-over-day follower and view gains, track shares and low-follower representatives with likes at least equal to followers. Rolling 24h requires a timestamp. Calendar three-day results use Beijing dates. Near-million range is 800k to below 1M.
- Files: public/viral-tracks HTML, CSS and JS, handlers viral-videos and viral-tracks, API catalog and asset manifest, benchmarks and desktop tests.
- Tests: 58 passed, including partial sample merge, permissions, dates, UI ranking, filtering and trend SVG.
- Remaining: Gemini must supply coverUrl and publishedAt to show covers and exact 24h eligibility. Continue sending available metrics even when views are unknown.
- Next: Check the following daily run for view growth and missing-metric coverage. No TikHub activation.
