# Psychology factory: template library and copy library

## Goal

Turn the psychology center into a factory: a library of video templates and a library of copy, any text in any template, vertical for TikTok and horizontal for YouTube, with the original soundtrack or a free AI voice. The ten old quiz templates are removed.

## Decisions

- Templates are Python programs in `studio-engine/` (skia, no Blender or browser). Each frames 9:16 and 16:9 on its own. `studio-engine/registry.js` lists them; an entry without `sample` shows as "制作中" and cannot be rendered. To add a finished template: add its folder, import its `template.json` and `sample.json`, done.
- A text (`psychology_studio_scripts`) and its storyboards (`psychology_studio_boards`, one per template) are separate, so one text can be filmed in several templates. Moments in a storyboard refer to spoken words (`@word`), never to seconds, so it works with any voice.
- `scripts/studio-script.js` checks a storyboard in the Worker; the engine checks it again before drawing. The engine aligns narration and heard words, so "2" and "two" both get a time.
- Original audio: the source file is stored in R2 (`psychology_studio_media`), a `listen` job transcribes it on the local worker with faster-whisper, and the render job gets a signed link. AI voice: Kokoro, cached per text, voice and speed, so both ratios share a recording. AI voice is English only.
- Jobs keep the type `psychology-studio-render` with `spec.kind` `film` or `listen`. A worker must send `studioEngine: true` to claim them, so an older worker leaves them queued. Finished films use the existing upload and enter the material library.
- Daily finds: `studio.finds.import` stores hits, puts their text into the copy library as a draft, and records styles without a template. The owner's decision belongs to the style and survives repeated imports. "导入模板库" only marks a style as wanted; its drawing program still has to be written.
- Everything is available in the unified API (`studio.*` actions); files go to `PUT /api/integrations/psychology/studio/media/<uuid>`.
- Series, versions and plans needed the old templates, so they are no longer in the menu. Their code, routes and tables are untouched. The 15 seeded topics stay and feed the long YouTube episodes.

## Files changed

`studio-engine/`, `factory-cloud/src/studio-library.js`, migration `0107_studio_library.sql`, `scripts/studio-script.js`, `scripts/psychology-film-render.js`, `public/psychology-library.*`; small changes in `psychology-studio.js`, `jobs.js`, `factory-api*.js`, `index.js`, `sidebar.js`, `pages.js`, `public/access.js`, `public/hub.js`, the worker and its render job.

## Tests performed

- New: `studio-library.test.js`, `psychology-film-render.test.js`, `psychology-library-ui.test.js` (real browser), `studio-engine/tests`.
- Whole suite against the parent commit on Linux: the same 138 tests fail before and after, none new. Worker bundle builds (`wrangler deploy --dry-run`).
- Real renders in a Linux container: the 72-second reference with its original audio and a new 20-second text with a Kokoro voice, both ratios, no flicker.
- Not tested: Windows, faster-whisper through `listen.py`, automatic storyboards with the real model, production.

## Unfinished work

- Windows worker setup: `pip install -r studio-engine/requirements.txt` for the Python that renders, and in `config.json` `studioPython` (render), `whisperPython` (transcription, needs faster-whisper), optionally `studioJobs` and `whisperModel`. Without them `python` is used.
- Templates 2, 3, 4, 5, 13, 14, 18 and 20 are being made.
- Decide whether to delete the series, versions and plans code or to rebuild them on the new library.

## Recommended next step

Set up the Windows worker, deploy, and render one text in both ratios before queueing more.
