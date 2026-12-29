"""python test_rules.py: every rule that play.py checks finds its fault, and good scenes stay without a complaint."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WALK = "    wash(cv, BLUE, PINK); j = Guy(YELLOW, [(0, 'cheer happy')]).draw(cv, t, 540 + 260 * math.sin(t * 3), 1400, 850, walk=12)\n"
OTHER = "    wash(cv, GREEN, CREAM); box(cv, 80, 300, 920, 260, RED); Guy(PINK, [(0, 'hips smug')]).draw(cv, t, 300 + 400 * t, 1400, 700, walk=12)\n"
HELD = "    wash(cv, BLUE, PINK); j = Guy(YELLOW, [(0, 'cheer happy')]).draw(cv, t, 540 + 260 * math.sin(t * 3), 1400, 850)\n    {}\n"
CASES = {  # name: (narration, sentences of the plan, code of the scenes, what plan must say, what rules must say)
    'good': ('one two three four five six', ['one two three', 'four five six'], [WALK, OTHER], '', ''),
    'a list in one scene': ('red, green, blue, and so it goes', ['red, green, blue,', 'and so it goes'], [WALK, OTHER], 'is a list', 'is a list'),
    'a list item by item': ('red, green, blue,', ['red,', 'green,', 'blue,'], [WALK, OTHER, "    wash(cv, RED, CREAM); Guy(TEAL, [(0, 'spread shock')]).draw(cv, t, 540, 2300 - 300 * t, 1700, walk=12)\n"], '', ''),
    'too long': (' '.join('abcdefgh'), [' '.join('abcdefgh')], [WALK], 'the most is', 'the most is'),
    'stands still': ('one two three four', ['one two three four'], ["    wash(cv, BLUE, PINK); Guy(YELLOW, [(0, 'cheer happy')]).draw(cv, t, 540, 1400, 850)\n"], '', 'almost nothing moves'),
    'small person': ('one two three four', ['one two three four'], ["    wash(cv, BLUE, PINK); ball(cv, 540, 600 + 200 * math.sin(t * 4), 300, RED); Guy(YELLOW, [(0, 'cheer happy')]).draw(cv, t, 200 + 60 * t, 1400, 330, walk=12)\n"], '', 'only 33'),
    'small through a camera': ('one two three four', ['one two three four'], ["    with camera(cv, .4):\n    " + WALK.replace('260', '700')], '', 'only 34'),
    'face behind a prop': ('one two three four', ['one two three four'], [HELD.format("x, y = j['head']; box(cv, x - 80, y - 90, 200, 180, RED)")], '', 'a face is covered'),
    'prop beside the face': ('one two three four', ['one two three four'], [HELD.format("x, y = j['handR']; box(cv, x - 40, y - 200, 90, 180, RED)")], '', ''),
    'no person': ('one two three four five six seven eight nine', ['one two three', 'four five six', 'seven eight nine'], ["    wash(cv, BLUE, PINK); ball(cv, 540, 600 + 300 * math.sin(t * 4), 300, RED)\n", "    wash(cv, BLUE, PINK); box(cv, 100 + 200 * t, 900, 500, 300, RED)\n", WALK], '', 'No person'),
    'the same picture twice': ('one two three four five six', ['one two three', 'four five six'], [WALK.replace('260', '30'), WALK.replace('260', '30').replace('BLUE, PINK', 'GREEN, CREAM').replace('YELLOW', 'TEAL')], '', 'the same picture'),
    'only the arms move': ('one two three four', ['one two three four'], ["    wash(cv, BLUE, PINK); ball(cv, 540, 600 + 200 * math.sin(t * 4), 300, RED); Guy(YELLOW, [(0, 'cheer happy')]).draw(cv, t, 540, 1400, 850)\n"], '', 'stays on one spot'),
    'dark film': ('one two three four five six', ['one two three', 'four five six'], [WALK.replace('BLUE, PINK', "'#201040', '#301050'"), OTHER.replace('GREEN, CREAM', "'#102040', '#202020'").replace('RED', "'#401010'")], '', 'is dark'),
    'one dark scene': ('one two three four five six', ['one two three', 'four five six'], [WALK, OTHER.replace('GREEN, CREAM', "'#102040', '#202020'").replace('RED', "'#401010'")], '', ''),
    'one person all the time': ('one two three four five six seven eight nine', ['one two three', 'four five six', 'seven eight nine'], [WALK, OTHER.replace('PINK', 'YELLOW'), "    wash(cv, RED, CREAM); Guy(YELLOW, [(0, 'spread shock')]).draw(cv, t, 540, 2300 - 300 * t, 1700, walk=12)\n"], '', 'the same main person'),
}

MAX = "    wall(cv, SKY); m = Max().place(200 + 300 * t, 1500, {}); m.draw(cv, t)\n"
LULU = "    wall(cv, MUSTARD); ground(cv, 1300, PINK); Lulu().place(800 - 250 * t, 1600 - 200 * t, 1.5).draw(cv, t); {}\n"
HOUSE = "    p = Page(); p.fill(rrect(100, 300, 880, 500, 60), 0, .8, ORANGE, 70); p.line(rrect(100, 300, 880, 500, 60), .8, .6, w=16); p.word('NO', 540, 550, 300, 1.4, .7, RED); p.draw(cv, t, over=lambda cv: person(cv, 540, 1400, {}))\n"
CURVE = "    p = Page(); p.line(poly([(150, 300), (150, 1350), (1000, 1350)], False), 0, .5, w=17); p.line(smooth([(150, 1300), (400, 900), (1000, 300)]), .5, .8, RED, 20); p.fill(rrect(600, 700, 200, 640, 10), 1.3, .8, GREEN, 60); p.draw(cv, t)\n"
STAGE = "    cue('one'); room(cv, RED); floor(cv); mirror(cv, lambda: girl(cv, t, 200 + 330 * t, FLOOR, {}, [(0, 'cheer cheer joy')], walk=12))\n"
ON = "    room(cv, RED); floor(cv); k = hit(t, {}); cv.drawRect(skia.Rect.MakeXYWH(60, 200, 500 * max(0, k), 200), paint(BLUE)); girl(cv, t, 300 + 420 * k, FLOOR, 800, [(0, 'cheer cheer joy')], lean=14 * math.sin(t * 5))\n"
HILL = "    k = .6 * hit(t, beat('four')) + .2 * hit(t, beat('five')) + .2 * hit(t, beat('six')); room(cv, BLUE); stars(cv); window(cv, 600, 300, 400, 500); solid(cv, oval(540, 1900, 900, 600), GREEN); boy(cv, t, 800 - 300 * k, 1420 - 200 * k, 800, [(0, 'press press shock')], legs='jump')\n"
DOLL = "    cue({}); space(cv, RED); panel(cv, 60, 620, 960, 300); doll(cv, t, {}, FLOOR, {}, WHITE, [(0, 'cheer cheer joy')], top='tuft')\n"
SIGN = "    cue('one'); cloth(cv); man(cv, t, 200 + 330 * t, FLOOR, {}, [(0, 'cheer cheer')], walk=12)\n"
RULER = "    cue('four'); cloth(cv, 300); line(cv, rrect(800, 450, 190, 940, 20), 9); [line(cv, poly([(800, 500 + 80 * i), (870, 500 + 80 * i)]), 6) for i in range(11)]; woman(cv, t, 330 + 130 * hit(t, beat('five')), FLOOR, 600 + 200 * t, [(0, 'hips upR')])\n"
OTHERS = {  # the same for the other styles
    'duo-drama': {
        'Max and Lulu': ('one two three four five six', ['one two three', 'four five six'], [MAX.format(1), LULU.format('0')], '', ''),
        'small Max': ('one two three', ['one two three'], [MAX.format(.4)], '', 'only 392'),
        'Lulu behind a prop': ('one two three', ['one two three'], [LULU.format('cv.drawCircle(800 - 250 * t, 842 - 200 * t, 200, paint(NAVY))')], '', 'a face is covered'),
    },
    'sketch-notes': {
        'a drawing needs no person': ('one two three four five six', ['one two three', 'four five six'], [HOUSE.format(1.1), CURVE], '', ''),
        'small figure': ('one two three', ['one two three'], [HOUSE.format(.7)], '', 'only 280'),
    },
    'stick-stage': {
        'a dark stage and its reflection': ('one two three four five six', ['one two three', 'four five six'], [STAGE.format(800), HILL], '', ''),
        'lands on the word': ('one two three', ['one two three'], [ON.format("cue('two')")], '', ''),
        'a close-up that fades out under the caption': ('one two three', ['one two three'], [ON.format("cue('two')").replace('FLOOR, 800', '2000, 1700').replace('14 *', '1 *').replace('420 * k', '160 * k')], '', ''),
        'jumps again after the cut': ('one two three four five six', ['one two three', 'four five six'], [ON.format("cue('two')"), ON.format("cue('four')").replace('cv.drawRect(skia.Rect.MakeXYWH(60, 200, 500 * max(0, k), 200), paint(BLUE))', 'cv.drawRect(skia.Rect.MakeXYWH(1080 * k - 1080, 0, 1080, 1300), paint(BLUE))')], '', 'a second time'),
        'the camera shakes in every scene': ('one two three four five six', ['one two three', 'four five six'], [STAGE.format(800).replace('floor(cv)', 'floor(cv); cv.translate(*shake(t, 9))'), HILL.replace('stars(cv)', 'stars(cv); cv.translate(*shake(t, 9))')], '', 'the camera shakes'),
        'waits for the last word': ('one two three four', ['one two three four'], ["    room(cv, RED); floor(cv); girl(cv, t, 250 + 500 * hit(t, beat('four')), FLOOR, 800, [(0, 'cheer cheer joy')])\n"], '', 'the picture'),
        'lands late': ('one two three', ['one two three'], [ON.format("cue('two') + .5")], '', 'moments taken from the voice'),
        'timed without the voice': ('one two three', ['one two three'], [ON.format('.5')], '', 'never uses beat() or cue()'),
        'everything moves': ('one two three', ['one two three'], [ON.format("cue('two')") + "    [cv.drawRect(skia.Rect.MakeXYWH(120 * i + 900 * t % 120, 0, 60, 500), paint(GOLD)) for i in range(-1, 10)]\n"], '', 'too much moves'),
        'small boy': ('one two three', ['one two three'], [STAGE.format(400)], '', 'only 400'),
        'girl behind a prop': ('one two three', ['one two three'], [STAGE.format(800) + "    solid(cv, oval(200 + 330 * t, 690, 120, 120), RED)\n"], '', 'a face is covered'),
    },
    'stick-dolls': {
        'a black background': ('one two three four five six', ['one two three', 'four five six'], [DOLL.format("'one'", '200 + 330 * t', 800), DOLL.format("'four'", '540', 750).replace('540', '400 + 300 * hit(t, beat(\'four\')) + 60 * math.sin(t * 3)').replace('panel(cv, 60, 620, 960, 300)', 'beam(cv, 540)')], '', ''),
        'a white head behind the caption': ('one two three', ['one two three'], [DOLL.format("'two'", "540 + 90 * hit(t, cue('two')) + 40 * math.sin(t * 3)", 800).replace('FLOOR', '1000')], '', 'behind the caption'),
        'only a doll that waves': ('one two three four', ['one two three four'], [DOLL.format("'one'", '540', 800) + '    cv.drawRect(skia.Rect.MakeXYWH(440 + 450 * math.sin(t * 6), 1180, 200, 300), paint(RED))\n'], '', 'stays on one spot'),
    },
    'stick-wine': {
        'everything is wine red': ('one two three four five six', ['one two three', 'four five six'], [SIGN.format(850), RULER], '', ''),
        'a head behind the strip': ('one two three', ['one two three'], [SIGN.format(1000).replace('FLOOR', '1130')], '', 'behind the caption'),
        'small man': ('one two three', ['one two three'], [SIGN.format(420)], '', 'only 420'),
    },
}


def main():
    failed, cases = 0, [(style, *row) for style, rows in {'chubby-crew': CASES, **OTHERS}.items() for row in rows.items()]
    for style, name, (text, says, scenes, plan, broken) in cases:
        with tempfile.TemporaryDirectory() as folder:
            job, words = Path(folder), text.split()
            job.joinpath('words.json').write_text(json.dumps(dict(end=len(words) * .7, words=[dict(text=w, start=.7 * i, end=.7 * i + .6) for i, w in enumerate(words)])))
            job.joinpath('plan.json').write_text(json.dumps(dict(scenes=[dict(say=say) for say in says])))
            job.joinpath('scenes.py').write_text('\n\n'.join(f'def scene_{i:02d}(cv, t, d):\n{code}' for i, code in enumerate(scenes, 1)))
            run = lambda command: subprocess.run([sys.executable, '-B', str(HERE / 'play.py'), command, str(job), '--style', str(HERE.parent / 'styles' / style)], capture_output=True, text=True, encoding='utf-8')
            first, second = run('plan'), run('rules')
            found = json.loads(second.stdout) if second.returncode == 0 else [second.stdout + second.stderr[-500:]]
            good = (plan in first.stdout and first.returncode == bool(plan)) and (len(found) == 1 and broken in found[0] if broken else not found)
            failed += not good
            print('ok  ' if good else 'FAIL', name, '' if good else f'=> {first.stdout.strip()[:200]} | {found}')
    print(f'{failed} failed of {len(cases)}')
    sys.exit(bool(failed))


if __name__ == '__main__':
    main()
