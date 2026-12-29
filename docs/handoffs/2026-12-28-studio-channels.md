# Films in drawn styles (2026-12-28)

## Goal

First stage: the owner ticks hits and a style, and gets films with the original sound of the hit and newly drawn pictures. The old templates are replaced on the pages. Rewriting texts and AI voices come later; their code stays.

## Decisions

- An order uses the original sound unless a pick says `sound: 'remix'`. A film ends 0.8 seconds after the last word of the recording (`TAIL` in `scripts/studio-drawn-film.js`), and the pictures are designed for the same length.
- An original recording is never cut or rewritten. One over two minutes is only ordered with `long: true`, which the owner ticks in the dialog. The same recording in several styles is allowed with a reminder.
- Ordering a finished film again draws it anew. An order after a failed film uses the finished drawing.
- The old templates, remixes, AI voices and saved plans are hidden in `public/psychology-library.js` (`OLD`). A browser that opens `/psychology-studio-scripts?old=1` gets them back, `?old=0` hides them. Old films and their records are shown as before, and the server still takes old orders.
- A style is listed in `studio-engine/styles/registry.js` and goes through the pipeline as if it were a template id: remix, storyboard, film, film record.
- The page shows every style with a sample of about ten seconds, `public/studio-styles/<id>.mp4` and `.webp` (first frame). A new style needs both. The account is only a note of the owner; it changes nothing.
- `ready: false` hides a style from orders. The owner opened the first three on 2026-12-28 and `stick-stage` on 2026-12-29. `stick-dolls` and `stick-wine` stay closed until the owner has seen a film that the drawing AI made in each.
- Account name and voice per style are in `psychology_studio_channels` (migration `0122`). Two styles cannot share a voice.
- A remix order writes a version for its style. A repeated opening, or more than 20% repeated pictures compared with the account's last 20 films and the other versions of the text, is sent back. The rules are in `scripts/studio-style.js`.
- A film with an AI voice follows the length of its text, but lasts two minutes at most (`LONGEST` in `scripts/studio-style.js`). A longer source is condensed. The PC measures the recording before it draws; when it is too long, the same request writes the text again with the measured speed, up to three times.
- Only `scripts/studio-drawer.js` on the owner's PC takes these storyboards. An AI designs the pictures, writes the drawing code, repairs errors and looks at stills for three rounds. `"studioDrawer": false` in `config.json` turns it off.
- The owner's rules for pictures hold for every style and AI: `studio-engine/drawn/guide.md` states them, `play.py plan` refuses a bad cut into scenes, and `play.py rules` measures the drawn film (standing still, covered faces, small people, dark film, same picture). What it finds goes into every review and then into up to two repairs; the rest is logged and does not stop the film. A toolkit says what applies to it with `PEOPLE`, `CAST`, `SMALLEST` and `DARK`, and reports people with `common.person`. In `sketch-notes` the drawing is the main subject. After a change run `test_rules.py` too.
- Which AI draws is in `scripts/studio-artists.js`. An AI is either asked step by step (`ask`, Codex) or works on files in a task folder (`make`, meant for Google Antigravity): `TASK.md` says what to do, it writes `plan.json`, `scenes.py` and `report.md`, and the factory runs the program and brings back errors and frames. Such an AI runs no commands. One that is used up, signed out or fails is replaced by the next, which gets the plan and code so far. When none can work, the film waits. Antigravity comes first, then Codex; `studioArtists` in `config.json` changes that. The film record names the AI.
- Antigravity is wired in `scripts/studio-antigravity.js` with the model `gemini-helium-high`. It may only use its task folder: `--settings` bans every neighbour on the way from the root, because `allowNonWorkspaceAccess: false` alone did not hold on the owner's PC, and the event stream is watched and stopped when a tool leaves the folder. The task folder must not be in the system's temp folder. A refused action ends a run with status SUCCESS, only `denied_actions` tells. The rules file holds folder names of the PC and is deleted after each run. `studioArtistOptions` in `config.json` sets the model per AI, and for Codex the `effort`; without it Codex uses its own model with `high`. A film is only begun with 25% of the 5-hour quota and 6% of the weekly one left (`agy usage --json`); a 30-second film took 4.8% and 0.9%.
- The stick figures are one `family` in the registry with three styles: `stick-stage` (white people on a lit dark stage), `stick-dolls` (glowing figurines on black), `stick-wine` (white pictograms on wine red). The page and the order dialog put a family under one title; everything else, such as orders and the record of used pictures, belongs to the single style. What the three draw alike (arm poses, faces, icons, light) is in `studio-engine/drawn/stick.py`. They are dark on purpose: `DARK = 1` in their toolkits switches the rule about dark films off, and their guides say what is asked for instead. `BEAT = True` stands for calm films on the beat of the voice, and `play.py rules` measures it: one action per scene that goes on in steps on the strong words, the rest stands still, no second jump right after a cut (the cut is a beat of its own), the strongest movement at a moment that `beat()` or `cue()` gave, nothing frozen for more than 0.6 seconds and no step of the action more than 1.1 seconds after the last one while somebody speaks, and the camera shakes in one scene at most. `beat(word)` in `common.py` gives the moment at which an action lands: the start of the word, the last letter of a word like TV, never sooner than 0.28 seconds after the cut; `hit(t, moment)` moves there. An earlier version asked for the impact at the start of the word; the owner saw that this is off the beat although it measured well. `WHITE_CAPTION = True` measures how much white lies behind the captions and sends the scene back. A toolkit may have `caption_shade(cv)`, which `play.py` draws under the captions during a whole scene that is bright there; with `FADES` this counts as part of the style (close-ups in `stick-stage`), otherwise the scene is still sent back. The older styles do not have `BEAT` or `WHITE_CAPTION` and are judged as before. The owner approved samples of 15 seconds on 2026-12-28.
- One way of writing scenes in all toolkits: `scene_01(cv, t, d)`. In `sketch-notes` a scene registers strokes on a `Page` in every frame and the hand follows the pen. A toolkit can add `SLIDE` (the camera moves over one large sheet), `cut(cv, since)` (drawn over every cut) and `finish(cv)` (over the finished frame).

## Code that an AI wrote

It runs in `studio-engine/drawn/play.py`, which allows only listed syntax, names and canvas methods, and blocks files outside the job folder, the network and subprocesses. It is started without keys in its environment. A `toolkit.py` must never list skia itself, a surface, an image or a typeface in `__all__`. After a change to `play.py` or a toolkit, run `python studio-engine/drawn/test_play.py --style studio-engine/styles/<id>`; CI does so for every style. It also runs the example in the style's `guide.md`.

## Checked

- The whole chain with made-up GPT replies, the real sandbox and the real film renderer.
- A film with an original recording that is longer than its last word: picture and sound end together.
- Not checked: the factory with real Antigravity or GPT replies in any style, the owner's Windows PC with this branch.
- The complete cloud suite has the same 135 failures as `main`. One more, in `remake-images-ui.test.js`, came from the load and passed twice alone.

## Not done

- Antigravity (high) drew 15 seconds in `stick-stage` six times while the rules were worked out. The sixth film passed all rules without a repair in 9.4 minutes, and the owner approved it. What was still weak: a close-up with hands and an object crossed over the chest, small people in the last scene, small things in a list scene. `stick-dolls` and `stick-wine` are being tried with the same rules; their samples on the page were made by hand with the same figures.
- One real hit through the whole factory. Films in batches only after that.
- Remixes for the styles are built, but out of sight.

## Going live

`npm run deploy` from `factory-cloud` on a clean `main` applies migration `0122` (one new table, three new columns with defaults) and publishes the website. Then restart the factory program on the PC. To go back, deploy the previous commit: the old code works with the new database.
