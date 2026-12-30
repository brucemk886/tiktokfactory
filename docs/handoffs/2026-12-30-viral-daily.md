# Once-daily viral research operations

- Goal: Give Gemini a single daily intake task and surface promising topics without hourly collection.
- Decisions: One Beijing 09:00 task per date, available on demand. Existing full imports suppress duplicate runs. Gemini keeps its external timer. The worker does not start a browser or use a paid model. Read-only opportunity calculations use consecutive days, reach, recency, likes and up to ten optional Gemini fit reviews. Warnings appear in the dashboard on load and refresh.
- Files: viral-daily handler, benchmarks route and tests, Factory API catalog, viral-tracks UI, asset manifest and desktop test.
- Tests: 59 passed including single claim, heartbeat, failure, completion, authorization, score and desktop navigation.
- Remaining: External Gemini scheduler needs the new instructions. No live collection, rendering or publishing triggered.
- Next: Copy the instructions from the task tab and verify coverage after the next scheduled run.
