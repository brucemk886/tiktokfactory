# Novel seed audio pipeline

Date: 2026-08-14

## Goal

Start official novel testing with a first seed batch: 3 opening-audio versions per book. New books should generate those 3 versions automatically. The rewrite page should pick an ElevenLabs voice and save the MP3 into the operator audio library.

## Decisions

- Seed count is fixed at 3. Existing scripts are reused; if a novel has fewer than 3 usable openings, marketing generation fills the rest, then only the first 3 are sent to ElevenLabs.
- Audio files are written to the local audio library and copied into the operator-selected directory so official auto-selection can pick them up.
- Batch seeding is one novel per request so 50 books do not sit in a single HTTP call.
- New-book auto-seed is on by default and can be turned off in the catalog seed bar or the create form.
- Rewrite-page generation saves the current opening if needed, then generates audio for that script.

## Files changed

- `scripts/audio-library.js`
- `scripts/audio-library.test.js`
- `scripts/novel-content-library.js`
- `scripts/novel-content-library.test.js`
- `scripts/novel-seed-service.js`
- `scripts/novel-seed-service.test.js`
- `scripts/server.js`
- `public/novel-library.html`
- `public/novel-library.js`
- `public/novel-library.css`
- `public/novel-rewrite.html`
- `public/novel-rewrite.js`
- `public/novel-rewrite.css`
- `docs/CURRENT_STATE.md`

## Tests performed

- `node --test scripts/audio-library.test.js scripts/novel-content-library.test.js scripts/novel-seed-service.test.js`

## Unfinished work

- Restart `npm start` before using the new APIs. Static pages only need a hard refresh.
- First 50-book seed still depends on marketing generation plus ElevenLabs quota; failed books can be retried from the row 配音 button.
