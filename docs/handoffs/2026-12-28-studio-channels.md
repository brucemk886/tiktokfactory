# One text, several styles (2026-12-28)

## Goal

The owner only grows the text library: tick texts, tick styles, press 开始 once. Every style yields its own film. One account keeps one style for good, and its films must not repeat each other.

## Decisions

- A style is listed in `studio-engine/styles/registry.js` and goes through the pipeline as if it were a template id: remix, storyboard, film, film record. The old templates are unchanged.
- `ready: false` hides a style from orders. All three are `false` until the owner has approved them for production.
- Account name and voice per style are in `psychology_studio_channels` (migration `0122`). Two styles cannot share a voice. The original audio can go to one style per text.
- Each version is rewritten for its style. A repeated opening, or more than 20% repeated pictures compared with the account's last 20 films and the other versions of the text, is sent back. The rules are in `scripts/studio-style.js`.
- A film follows the length of its text, but lasts two minutes at most (`LONGEST` in `scripts/studio-style.js`). A longer source is condensed. The PC measures the recording before it draws; when it is too long, the same request writes the text again with the measured speed, up to three times. An original recording over two minutes is not cut, that account gets a new text instead.
- Only `scripts/studio-drawer.js` on the owner's PC takes these storyboards. An AI designs the pictures, writes the drawing code, repairs errors and looks at stills for three rounds. `"studioDrawer": false` in `config.json` turns it off.
- The owner's rules for pictures hold for every style and AI: `studio-engine/drawn/guide.md` states them, `play.py plan` refuses a bad cut into scenes, and `play.py rules` measures the drawn film (standing still, covered faces, small people, dark film, same picture). What it finds goes into every review and then into up to two repairs; the rest is logged and does not stop the film. A toolkit says what applies to it with `PEOPLE`, `CAST`, `SMALLEST` and `DARK`, and reports people with `common.person`. In `sketch-notes` the drawing is the main subject. After a change run `test_rules.py` too.
- Which AI draws is in `scripts/studio-artists.js`. An AI is either asked step by step (`ask`, Codex) or works on files in a task folder (`make`, meant for Google Antigravity): `TASK.md` says what to do, it writes `plan.json`, `scenes.py` and `report.md`, and the factory runs the program and brings back errors and frames. Such an AI runs no commands. One that is used up, signed out or fails is replaced by the next, which gets the plan and code so far. When none can work, the film waits. `studioArtists` in `config.json` sets the order. The film record names the AI.
- Antigravity is wired in `scripts/studio-antigravity.js` but closed (`GEMINI_OPEN` in `scripts/studio-artists.js`) until its pictures are approved. It may only use its task folder: `--settings` bans every neighbour on the way from the root, because `allowNonWorkspaceAccess: false` alone did not hold on the owner's PC, and the event stream is watched and stopped when a tool leaves the folder. The task folder must not be in the system's temp folder. A refused action ends a run with status SUCCESS, only `denied_actions` tells. The rules file holds folder names of the PC and is deleted after each run. `studioArtistOptions` in `config.json` sets the model per AI, and for Codex the `effort`; without it Codex uses its own model with `high`. A film is only begun with 25% of the 5-hour quota and 6% of the weekly one left (`agy usage --json`); a 30-second film took 4.8% and 0.9%.
- Three toolkits, one way of writing scenes: `scene_01(cv, t, d)`. In `sketch-notes` a scene registers strokes on a `Page` in every frame and the hand follows the pen. A toolkit can add `SLIDE` (the camera moves over one large sheet), `cut(cv, since)` (drawn over every cut) and `finish(cv)` (over the finished frame).

## Code that an AI wrote

It runs in `studio-engine/drawn/play.py`, which allows only listed syntax, names and canvas methods, and blocks files outside the job folder, the network and subprocesses. It is started without keys in its environment. A `toolkit.py` must never list skia itself, a surface, an image or a typeface in `__all__`. After a change to `play.py` or a toolkit, run `python studio-engine/drawn/test_play.py --style studio-engine/styles/<id>`; CI does so for every style. It also runs the example in the style's `guide.md`.

## Checked

- The whole chain with made-up GPT replies, the real sandbox and the real film renderer.
- Not checked: real GPT replies, the owner's Windows PC, a real AI voice in this chain.
- The complete cloud suite has 135 failures. The same 135 fail on `715ace9` without this change.

## Not done

- The owner has approved the samples of all three styles. They open (`ready: true`) once films that an AI made by itself are good enough.
- Opening Antigravity, see above.

## Going live

Migration, then the cloud, then `git pull` and restart of the factory program on the PC.
