# Viral track trends and watch-only benchmarks

- Goal: Compare dated research, find small accounts with high reach, and monitor selected handles.
- Decisions: Compare matched main-list entries only. Preserve earlier samples on newer imports. Same-date edits replace the current sample. Flag positive followers up to 50k with 1M+ representative views. Admin opt-in creates an unbound viral-watch benchmark. Existing accounts remain unchanged. Scan the latest posts under existing benchmark scheduling, keep 30 observed days of rolling 7-day maxima and skip remake insertion.
- Files: viral-tracks handler and UI, psychology-benchmarks handler and UI, related tests and asset manifest.
- Tests: UI filtering, add, matched growth, API grants, mock TikHub sync, duplicate prevention, no automatic queue entries.
- Remaining: Only one research date at launch. No live account enrolled during testing.
- Next: Import a second dated sample or inspect watch results after enrollment and two scan days.
