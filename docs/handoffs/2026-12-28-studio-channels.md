# One text, several styles (2026-12-28)

## Goal

The owner only grows the text library: tick texts, tick styles, press 开始 once. Every style yields its own film. One account keeps one style for good, and its films must not repeat each other.

## Decisions

- A style is listed in `studio-engine/styles/registry.js` and goes through the pipeline as if it were a template id: remix, storyboard, film, film record. The old templates are unchanged.
- `ready: false` hides a style from orders. All three are `false` until the owner has approved them for production.
- Account name and voice per style are in `psychology_studio_channels` (migration `0122`). Two styles cannot share a voice. The original audio can go to one style per text.
- Each version is rewritten for its style. A repeated opening, or more than 20% repeated pictures compared with the account's last 20 films and the other versions of the text, is sent back. The rules are in `scripts/studio-style.js`.
- Only `scripts/studio-drawer.js` on the owner's PC takes these storyboards. GPT designs the pictures, writes the drawing code in batches, repairs errors and looks at stills for three rounds. `"studioDrawer": false` in `config.json` turns it off.

## Code that GPT wrote

It runs in `studio-engine/drawn/play.py`, which allows only listed syntax, names and canvas methods, and blocks files outside the job folder, the network and subprocesses. It is started without keys in its environment. A `toolkit.py` must never list skia itself, a surface, an image or a typeface in `__all__`. After a change to `play.py` or a toolkit, run `python studio-engine/drawn/test_play.py --style studio-engine/styles/<id>`; CI does so for every style.

## Checked

- The whole chain with made-up GPT replies, the real sandbox and the real film renderer.
- Not checked: real GPT replies, the owner's Windows PC, a real AI voice in this chain.
- The complete cloud suite has 135 failures. The same 135 fail on `715ace9` without this change.

## Not done

- `duo-drama` and `sketch-notes` have samples but no `toolkit.py`. `sketch-notes` registers strokes with a start time instead of drawing every frame, so it needs a second way of writing scenes.

## Going live

Migration, then the cloud, then `git pull` and restart of the factory program on the PC.
