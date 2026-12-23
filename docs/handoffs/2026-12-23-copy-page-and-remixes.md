# Copy page and remixes (2026-12-23)

- `视频文案` is a table of ten texts per page. Filters: publish date, plays, fitting template, length, language, film state, origin. Column heads sort. Filters live in the URL (`fit` is the template filter, `remixOf` lists the remixes of one text). A row opens a detail view.
- The storyboard button is gone. A storyboard is written when a text is first filmed in a template (still through KIE).
- **Remixes** (`factory-cloud/src/studio-remix.js`, rules and prompt in `scripts/studio-remix.js`): a remix is a new English text with an AI voice, linked by `remix_of`; the source is never changed. The factory calls no paid model.
  - `runner=pc`: a `psychology-studio-render` job with `spec.kind=remix`. `scripts/studio-remix-writer.js` asks the signed-in Claude Code on the PC, then Codex. Order: `remixWriters` in `config.json`. Only workers that send `studioRemix` claim it.
  - `runner=api`: waits for `studio.remixes.claim` / `studio.remixes.finish`. A claim is free again after 30 minutes. `studio.scripts.remix` stores a finished remix without a request.
  - More than 30 % copied five-word phrases is rejected.
- Filming asks for a version per ratio: vertical starts with the original (original soundtrack), horizontal with the newest remix. Both can be changed.
- `studio-engine/render.py` uses at most 6 processes by default (`studioJobs` overrides it), and stops with a message when a drawing process dies. The first film on the PC hung because 23 processes ran out of virtual memory.
- Migration `0110_studio_remixes.sql`.

## Follow-up: template 3 and faster pages

- Template 3 `red-silhouette` (S03, 9:16 only) is connected. `templates/scene_kit/` is shared drawing code, not a template. `scripts/studio-script.js` checks its moves, tools, effects, symbols and props.
- The owner's PC reaches the Worker through a US exit, and D1 is in Singapore, so each query in a row costs about 240 ms. `getSession` is one joined query now, and the library reads the renderer's status only for `/renders`. Opening the template page takes 3 consecutive queries instead of 6 (page, navigation excluded).
