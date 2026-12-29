"""python test_cast.py: with a cast of its own a style draws the same scene with other people, and the usual cast stays as it is."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
STYLE = HERE.parent / 'styles' / 'stick-stage'
FIELDS = json.loads((STYLE / 'cast.json').read_text('utf-8'))['fields']
SCENE = "def scene_01(cv, t, d):\n    k = hit(t, beat('two')); room(cv); floor(cv)\n    boy(cv, t, 250 + 200 * k, FLOOR, 800, [(0, 'cheer hips joy')]); girl(cv, t, 800, FLOOR, 800, [(0, 'chest up sad')], fill='#888888' if t > .5 else SHE_FILL)\n"


def run(command, look):
    with tempfile.TemporaryDirectory() as folder:
        job = Path(folder)
        words = [dict(text=w, start=.1 + i * .4, end=.45 + i * .4) for i, w in enumerate('one two three'.split())]
        (job / 'words.json').write_text(json.dumps(dict(words=words, end=1.4)))
        (job / 'plan.json').write_text(json.dumps(dict(scenes=[dict(say='one two three')])))
        (job / 'scenes.py').write_text(SCENE.replace('SHE_FILL', repr({**{f['key']: f['default'] for f in FIELDS}, **(look or {})}['she.fill'])))
        if look is not None:
            (job / 'cast.json').write_text(json.dumps(dict(look=look)))
        done = subprocess.run([sys.executable, str(HERE / 'play.py'), command, str(job), *(['0', '20'] if command == 'frames' else []), '--style', str(STYLE)], capture_output=True, text=True, encoding='utf-8')
        assert done.returncode == 0, (look, done.stdout[-600:], done.stderr[-600:])
        if command == 'preview':
            return (job / 'preview.webp').read_bytes()
        return [p.read_bytes() for p in sorted((job / 'frames').glob('*.jpg'))]


usual = run('frames', None)
assert run('frames', {f['key']: f['default'] for f in FIELDS}) == usual, 'the usual values draw the usual cast'
seen = {}
most = max(len(f['options']) for f in FIELDS if f['type'] == 'select')
for n in range(most):  # Every option of every field is drawn at least once.
    look = {f['key']: f['options'][n % len(f['options'])][0] for f in FIELDS if f['type'] == 'select'}
    look.update({'he.fill': '#FFD9B8', 'she.glasses': True, 'caption.plate': bool(n % 2), 'caption.mark': '#FF2E93', 'world.ink': '#27E1FF' if n % 3 else '#0A0A0F'})
    frames = run('frames', look)
    assert frames != usual and tuple(frames) not in seen, look
    seen[tuple(frames)] = n
    assert 2000 < len(run('preview', look)) < 60000
print(f'{most} casts are drawn, the usual one is unchanged')
