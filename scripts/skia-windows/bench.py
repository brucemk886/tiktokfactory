"""Draws frames of real templates with the installed skia and reports the time of one frame.

python bench.py <folder>: writes <template>.<look>.<n>.png and times.json. Two folders are compared with --compare a b.
"""
import importlib
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'studio-engine'
CASES = [('doll_icons', 'sea'), ('neon_lines', 'flow'), ('color_personality', 'classic'), ('emotion_atlas', 'marker'), ('red_silhouette', 'neon')]


def draw(out):
    sys.path.insert(0, str(ROOT))
    import skia
    from core.timing import align
    out.mkdir(parents=True, exist_ok=True)
    times = {'skia': skia.__version__}
    for template, look in CASES:
        script = json.loads((ROOT / 'templates' / template / 'sample.json').read_text('utf-8'))
        said = [w for w in ' '.join(shot['say'] for shot in script['shots']).split() if re.search(r'\w', w)]
        words = [{'text': w, 'start': round(.3 + i * .36, 3), 'end': round(.63 + i * .36, 3)} for i, w in enumerate(said)]
        length = words[-1]['end'] + 1
        film = importlib.import_module(f'templates.{template}.film').Film({**script, 'look': look}, align(script['shots'], words), length, '9:16')
        film.at(1.0)
        spent = 0
        for n in range(8):
            begin = time.perf_counter()
            image = film.at(length * (n + .5) / 8)
            image.makeRasterImage()
            spent += time.perf_counter() - begin
            (out / f'{template}.{look}.{n}.png').write_bytes(bytes(image.encodeToData(skia.kPNG, 100)))
        times[f'{template}.{look}'] = round(spent / 8 * 1000)
    (out / 'times.json').write_text(json.dumps(times, indent=1))
    print(times)


def compare(a, b):
    import numpy as np
    import skia
    for one in sorted(a.glob('*.png')):
        x, y = (skia.Image.open(str(p)).toarray().astype(int)[..., :3] for p in (one, b / one.name))
        gap = abs(x - y)
        print(f'{one.stem}: largest {gap.max()}, mean {gap.mean():.3f}, over 8 levels {100 * (gap.max(-1) > 8).mean():.3f}%')
    print((a / 'times.json').read_text(), (b / 'times.json').read_text())


if __name__ == '__main__':
    compare(Path(sys.argv[2]), Path(sys.argv[3])) if sys.argv[1] == '--compare' else draw(Path(sys.argv[1]))
