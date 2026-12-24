# Ranking of published films

## Goal

Show which template, opening and characters perform best on TikTok, so that winners get more films and losers stop.

## Decisions

- Nothing new is fetched or stored. `ops_task_facts` already holds views, shares, completion, average watch time and 3-second retention per published item. `factory-cloud/src/studio-results.js` joins it to the film by `source = <video_source_id>:v1`. No migration.
- A film freezes its first sentence as `opening` in `psychology_studio_renders.spec_json`, next to `look` (characters, written by the character rotation). Older films use the present text and show 未记录角色.
- Opening kinds are plain English rules (`openingKind`), not a model. Other languages are one group.
- Only films older than 48 hours count. Score: percentile among the films of the period, views 40 %, 3-second retention, completion and share rate 20 % each, pulled to 50 by three average films. Advice needs five films per group. Constants are in `RULES`.
- Account numbers used to be stored for grouped accounts only, and on 2026-12-24 none of the 98 accounts had a group. `loadArchiveSyncScope` adds any account that published a film of the library. Reports still show grouped accounts only.
- Missing numbers are null, never 0.

## Tests performed

`studio-results.test.js` (publication record, hub push and ranking), `scripts/psychology-results-ui.test.js` (real browser). Whole suite compared with the parent commit on Linux.
Not tested: real TikTok numbers, because no film of the library had been published yet.

## Unfinished work

- YouTube. Plays, likes and comments are readable with the present grant. Retention, watch time and shares need the YouTube Analytics API, thus a new permission and a new consent per channel.
- Films uploaded by hand, outside the factory, are not counted.

## Recommended next step

Publish the first films, then check after two days that 3-second retention and completion arrive.
