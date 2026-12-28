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
