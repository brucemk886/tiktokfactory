# Library pages without videos

## Goal
视频文案, 出片记录 and 视频模板 were slow to open, above all for the owner, whose proxy line carried 0.2-0.3 Mbps in a test on 2026-12-26.

## Decisions
- Lists show small covers (about 9-30 KB) and never load a video. An original opens on TikTok, or as our copy when its link is unknown; a film opens its own file in a new tab. 并排播放 and 抽检 still load videos, on a click only.
- Originals stay stored: films still need their picture and sound.
- The factory program on the main PC cuts the covers (`scripts/studio-covers.js`), one at a time, from the first 3 MB of a video. State is in `psychology_studio_covers` (migration 0121), pictures are in R2 under `studio-covers/`. Until a cover exists the page shows a plain tile with a play button.
- An automatic refresh leaves an unchanged list alone.
- Videos and covers may stay in the signed-in browser for a day (`private, max-age=86400`, with ETag), pictures of characters for an hour. They were `no-store` before, so a video that is removed can still be played for a day from a browser that has already loaded it.
- The copy list and the 自动运营 overview read what they can at the same time.

## Tests
`src/studio-library.test.js`, `src/ui-assets.test.js`, `scripts/studio-covers.test.js`, `scripts/psychology-library-ui.test.js`.

## Release
`npm run deploy` applies migration 0121. Then update and restart the factory program on the main PC, or no covers are made.
