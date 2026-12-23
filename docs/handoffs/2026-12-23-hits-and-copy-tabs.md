# Template 2, hits monitor and copy tabs

## Goal

Connect template 2 and rework the factory pages as the owner asked: hits need no copy review, the numbers of the original video are visible, copy is split into short and long, templates into vertical and horizontal.

## Decisions

- Template 2 is `doll-icons`, now named 纸艺双人小剧场 (paper theatre). The owner accepted the look and wants to tune it later: change `studio-engine/templates/doll_icons/` only, stored storyboards stay valid as long as the names in `template.json` stay.
- `scripts/studio-script.js` checks storyboards of templates with `icons`: sets, places, eyes, arms, icons, times, at most five cards, caption phrases, colours.
- `studio.finds.import` stores copy as `ready`. The monitor decides what qualifies (published within 7 days, over a million plays); the server does not check it again. Migration 0109 also makes the copy of earlier hits ready. `draft` still exists for texts created by hand or through the API.
- The numbers shown on a text come from `psychology_studio_finds` at read time (`source`), so each monitor run refreshes them. `source_ref` is `find:<external id>`.
- `form` is `short` or `long`. It is a label on the text; it does not limit templates or ratios, only the preselected ratio.
- Horizontal templates are the same templates in 16:9, not a separate set. A template without 16:9 in `ratios` shows as 横版待做.
- 每日待确认 is now 爆款监控, same address. YouTube 长视频 left the menu; `/psychology-studio-episodes`, its code and data are untouched.

## Tests performed

- `studio-library.test.js`, `psychology-library-ui.test.js` (real browser). Whole suite compared with the parent commit on Linux: the same 138 tests fail as before (Linux only), none new.
- Template 2 rendered in both ratios with the original soundtrack; brightness check over all frames found changes at scene cuts only.
- Not tested: rendering on Windows, automatic storyboards for template 2 with the real model.

## Unfinished work

- Templates 3, 4, 5, 13, 14, 18 and 20.
- Windows worker setup, see `2026-12-23-studio-library.md`.

## Recommended next step

Set up the Windows worker and film one text in templates 1 and 2.
