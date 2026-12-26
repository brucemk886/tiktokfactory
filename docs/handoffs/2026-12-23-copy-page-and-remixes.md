# Copy page and remixes (2026-12-23)

- `视频文案` is a table of ten texts per page. Filters: publish date, plays, fitting template, length, language, film state, origin. Column heads sort. Filters live in the URL (`fit` is the template filter, `remixOf` lists the remixes of one text). A row opens a detail view.
- The storyboard button is gone. A storyboard is written when a text is first filmed in a template (by whom: see the last section).
- **Remixes** (`factory-cloud/src/studio-remix.js`, rules and prompt in `scripts/studio-remix.js`): a remix is a new English text with an AI voice, linked by `remix_of`; the source is never changed. The factory calls no paid model.
  - The button (or `studio.remixes.create`) only stores a request. Any AI takes it with `studio.remixes.claim` and hands in with `studio.remixes.finish`; the factory does not name or prefer a model. A claim is free again after 30 minutes. `studio.scripts.remix` stores a finished remix without a request. Nothing is written until an AI asks for work.
  - PR 5 had a writer on the PC (Claude Code, then Codex); it was removed at the owner's wish. Migration `0111` releases what it had queued; `job_id` is unused.
  - More than 30 % copied five-word phrases is rejected.
- Filming asks for a version per ratio: vertical starts with the original (original soundtrack), horizontal with the newest remix. Both can be changed.
- `studio-engine/render.py` uses at most 6 processes by default (`studioJobs` overrides it), and stops with a message when a drawing process dies. The first film on the PC hung because 23 processes ran out of virtual memory.
- Migration `0110_studio_remixes.sql`.

## Follow-up: template 3 and faster pages

- Template 3 `red-silhouette` (S03, 9:16 only) is connected. `templates/scene_kit/` is shared drawing code, not a template. `scripts/studio-script.js` checks its moves, tools, effects, symbols and props.
- The owner's PC reaches the Worker through a US exit, and D1 is in Singapore, so each query in a row costs about 240 ms. `getSession` is one joined query now, and the library reads the renderer's status only for `/renders`. Opening the template page takes 3 consecutive queries instead of 6 (page, navigation excluded).
- Template 2 `doll-icons` is version 3 (glowing dolls, 9:16 only); its earlier paper look, which also had 16:9, is in Git history. `studio.renders.list` returns `fileUrl`, which the project key can read.
- Template 4 `emotion-atlas` (S04, 9:16 only) is connected. Each template's storyboard check is chosen in `checkFor` of `scripts/studio-script.js`.

## Follow-up: who writes the storyboard

- The owner keeps both ways, chosen in the film dialog (the browser remembers it). `工厂马上写` uses KIE as before. `等我的 AI 来写` sends `boards: 'wait'` with `/renders`: a film without a usable storyboard becomes a task instead of an error. Without that field `/renders` behaves as before.
- `factory-cloud/src/studio-boards.js`: any AI takes a task with `studio.boards.claim` (the reply holds the complete `prompt`) and hands in with `studio.boards.finish`. A storyboard that passes the check queues the film; nothing is published. A claim is free again after 30 minutes. One text has one open task per template, which collects the ratios. A storyboard stored with `studio.boards.write` or by KIE releases a waiting film too.
- `guide` in a template's `template.json` tells the writer how to direct it. All connected templates but 4 have one; template 4 gets it with its next version.
- The writers were only tested with stand-ins, not with a real model.
- Template 2 draws its glow faster, with the same picture.
- Migration `0112_studio_board_tasks.sql`.

## Follow-up: templates 13, 14 and 18; 20 dropped

- `dating-you` (S13), `color-personality` (S14) and `wireframe-data` (S18) are connected, 9:16 only. The owner dropped 20 (`animal-fable`); it is no longer in the registry. 5 still waits for his decision.
- Their shots list people (`who`) and props (`kind`) in one `show`; `showProblem` in `scripts/studio-script.js` checks them. `poses`, `people` and `icons` in `template.json` tell a writer the allowed names. `needs` names the props that must carry their own words, because the built-in words are French or Spanish.
- `scene_kit/signs.py` holds small pictures that 13 and 14 share.

## Follow-up: several sets of characters per template

- `casts` in `template.json` lists the sets: `[{ id, name, cast }]`, the first is the original one. A film carries its set as `look` at the top of the script. Without `casts` nothing changes.
- `lookPicker` in `studio-library.js` takes the set that the template has not shown for the longest time. Both ratios of one order share it. The film dialog, or `look` in an item of `studio.renders.create`, chooses one by hand; the choice is kept while a film waits for its storyboard (migration `0113_studio_board_task_look.sql`).
- Storyboard writers are told to leave hair, clothes and colours alone unless the narration demands them.

## Follow-up: capture time and plays per day

- The copy table shows when a hit was captured (`foundAt`, marked 新 on that day) under its publish time, and has a column 日均播放 (`dailyPlays`): plays divided by the days between publication and the monitor's latest look, at least one day. Sort keys: `daily`, `found`.

## Follow-up: removing things

- All four pages remove one entry or several, after a confirmation. Films, publish records and their numbers always stay.
- Copy: `POST /scripts/remove { ids }`. Queued films of the text are cancelled, open remix and storyboard tasks are withdrawn.
- Hits: `POST /finds/remove { externalIds, scripts }`; `scripts: true` removes the texts too. A removed hit keeps its row with `deleted_at`, so `/finds` does not bring it back and only refreshes its numbers (`removed: true` in the result).
- Templates: `POST /templates/:id { hidden }` takes one off the list and puts it back. Ordering a film in it is refused meanwhile; earlier orders go on. Deleting a style that waits to be made sets its decision to `ignore`.
- Topics: `POST /api/psychology-studio/topics/remove { ids }`.
- Migration `0114_studio_removal.sql`.

## Follow-up: the hits monitor page is merged

- `/psychology-studio-daily` redirects to `/psychology-studio-scripts` and is out of the menu. `POST /finds` for the daily run is unchanged.
- 视频文案 has a tab for hits without a text (`GET /finds?only=silent`), a filter by capture time (`foundDays`), the time of the last run and a link when styles wait. `hits` in the reply of `GET /scripts` carries these numbers.
- 视频模板 shows the styles that wait for a decision (`GET /finds?only=styles`).
- Removing a text is enough to remove its hit from the pages: the text's row stays with `deleted_at`, so the daily run never writes it back, and the hit still serves as the example of its style.

## Follow-up: four sets of characters, templates in the order of the data

- Templates 1, 2, 3, 13 and 14 have four `casts` each; the first is the original look, the others change species, scene and colours. `world`, `mirror`, `layout` and `others` in a set are read by the template only. `templates/scene_kit/casts.py` picks the set.
- A storyboard no longer needs a `cast` for people that the sets dress (`boardProblem` accepts them, and `doubles` for the small figures on a phone screen in template 1).
- `ink` of template 3 is empty by default: a colour there would override the set.
- `rank` and `tier` in `registry.js` hold the owner's data ranking of 2026-12-24: main 2, 14, 4; trial 13, 18, 3; paused 1, 5. The template page and the film dialog follow it. A paused template is only offered last; it can still be filmed.

## Follow-up: neon lines, white versions of the emotion atlas

- `neon-lines` (8, trial, 9:16) draws glowing people, brains and waves. Its shots hold `signs` and `people`; `signProblem` in `scripts/studio-script.js` checks them, including values that a sign's `about` lists as `key：a | b`.
- `emotion-atlas` has four sets; three of them are on white, like most hits of this style.
- `scene_kit/glow.py` adds the glow on pixel arrays. It reuses its arrays, so one process must not draw two frames at once.

## Follow-up: white figures and the level list

- `wine-red-figures` (21) and `iq-level-list` (22) are the two styles the owner imported from the daily finds; their ids equal the style keys, so the styles leave the waiting list by themselves. Both are 9:16 and offer three sets of characters; a fourth waits in `parked` (`rust`, `monsters`). They stand on trial behind the counted templates, because the ranking of 2026-12-24 has no reliable numbers for them.
- `figureProblem` in `scripts/studio-script.js` checks their shots. The level list also needs a `headline` of one or two lines, and `level` before the scenes `level` and `board` (`levelProblem`).
- `scene_kit/icons.py` holds the line icons that both templates share.
