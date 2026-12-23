# Two production lines: TikTok series and YouTube episodes (2026-12-21)

Both lines use the topic bank. Scripts, review and output are separate.

## TikTok series — `/psychology-studio-series`
- Create: 1–10 topics + one short vertical template (V01, V02, V03, V05) + goal + landing page + stock target. Three samples render first, under `<source>-sample` and disabled.
- Approve once. The five-minute cron then refills to the stock target, at most 10 per tick, skipping duplicates and copy that would break the picture (`variantProblem`).
- Three failed renders in 24 hours, or no combinations left, pauses the series with a reason.
- Results compare only posts older than 72 hours.
- Publishing uses the existing autopilot with import source `series-xxxxxxxx`; the page links there with the source filled in. Autopilot still needs an account group. Series videos are sent with `isAiGenerated: true`; other sources are unchanged.

## YouTube episodes — `/psychology-studio-episodes`
- 5–10 topics become one narrated script. AI writes it only on explicit submit (one paid KIE call, never retried); pictures always come from the bank. Every line is editable.
- Render needs 4–9 minutes estimated, no identical narration, and under half of the prompts shared with an earlier rendered episode.
- Local render: Kokoro voice per line (cached by text and voice) → real durations → `PsychologyEpisode` 1920×1080. Files stay under the 95 MB library limit.
- Upload is manual through `/youtube?asset=…`. The landing-page link with UTM is the first line of the description.

## Also changed
- V01/V02: no blank opening, playable until one card is left, text kept clear of the TikTok interface.
- Known: V04 (over 60 seconds, vertical) still overflows and is not offered for series.

## Deploy
1. Apply migration `0106_studio_series.sql`.
2. In `factory-cloud`: `npm run deploy` (clean tree, HEAD = origin/main).
3. Update and restart the Windows render worker: the renderer and compositions changed. Kokoro must be installed there (`D:/localfactory-data/tools/kokoro`).
4. Check: create one series, confirm three samples render; create one episode without AI, confirm it opens for editing.

## Verification
- 8 new tests pass. The full suite shows the same 135 failures as unmodified origin/main in the Linux workspace; no new ones.
- Both pages were driven in a browser against the real handlers with an in-memory database. One 5:08 episode was rendered with real narration. No account was published to and no paid AI call was made.
