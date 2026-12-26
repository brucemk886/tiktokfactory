# Studio engine

Python templates that turn a stored script plus a soundtrack into an MP4, in 9:16 and 16:9. No Blender, no browser.

    pip install -r requirements.txt
    python render.py --script script.json --words words.json --audio voice.wav --ratio 16:9 --out out.mp4
    python render.py --script … --words … --audio … --ratio 9:16 --stills 0.5 12.3 --out folder

`progress 60/2179` lines on stdout report progress. A script error ends the run with a non-zero exit code before rendering starts.

## Files

    core/draw.py       colours, fonts, text, panels, spotlight, floor reflection, vignette
    core/timing.py     places shots and "@word" moments on the soundtrack
    core/captions.py   one word at a time (9:16) or highlighted phrases (16:9)
    templates/<id with underscores>/
        template.json  what the factory shows and what a script may use
        film.py        class Film, see below
        sample.json    a script that renders
    fonts/             Inter (SIL OFL)

## A template

`film.py` must define `Film(script, words, duration, ratio)` with `layout.width`, `layout.height` and `at(t)`, which returns the
finished `skia.Image` for second `t`. Raise `ValueError` in the constructor for a script that cannot be rendered.
`at` must depend only on `t`: frames are drawn out of order in several processes. No global state, no unseeded randomness.

Frame each ratio on purpose. 16:9 is not a crop of 9:16: put panels and titles beside the people, use the full width for the set.
Keep text out of the top 150 px and bottom 340 px in 9:16, where the TikTok interface sits.

## A script

    {
      "schema": "studio-script/1",
      "template": "stickman-story",
      "title": "Why he won't let you go",
      "language": "en",
      "audio": {"mode": "original"},                       or {"mode": "tts", "voice": "am_michael", "speed": 1}
      "cast": {"boy": {}, "girl": {"skirt": "#FF5C4D"}},   template specific
      "shots": [{"say": "why a man refuses to let you go,", ...template specific fields}]
    }

- `say` holds the exact narration of the shot, with punctuation. All `say` texts together are the whole soundtrack, word for word.
- A shot starts `lead` seconds (default 0.08) before its first word and lasts until the next one.
- Moments are written against the words, never as absolute seconds, so a script works with any voice: `"@guy"`, `"@guy#2"` (second
  time it is said in this shot), `"@guy+0.2"`, `"@start"`, `"@end-0.3"`, `"+1.2"` (seconds after the shot starts).
- `words.json` is `[{"text": "why", "start": 0.12, "end": 0.38}]`, in seconds and in order, for both kinds of audio.
  `render.py` aligns it with the narration first, so a word that was recognised or tokenised differently still gets a time.

Stick-figure positions are metres: x = 0 is the centre, a person is about 1.8 m tall, and z is the height above the floor.

## Pictures

In `emotion-atlas`, a shot may name a full-screen background: `"picture": "night.png"`. Pass the folder with `--images folder`.
People, props and captions are still drawn by the template. A script that names a missing picture is refused before rendering.
The factory does not generate or send pictures to the film workers yet.
