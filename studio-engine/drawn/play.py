"""Runs scenes that an AI wrote. Usage, always with a job folder that holds scenes.py, plan.json and words.json:

    play.py check  <job>                 exit code 1 and a message when a scene is not allowed, fails or does not match the words
    play.py sheets <job> <name>          contact sheets <name>-1.jpg ... and <name>-notes.json with what was measured
    play.py frames <job> <part> <parts>  every <parts>-th frame as <job>/frames/00000.jpg
    play.py flicker <job>                measures the finished frames
    play.py poses  <job>                 poses.jpg: every pose, face and icon of the style
    play.py plan   <job>                 checks that plan.json follows the narration

--style <folder> chooses the style: a folder with toolkit.py. Without it, styles/chubby-crew next to this folder is used.

What a scene can do is limited four times: only an allowed subset of Python and only listed attribute names are accepted
(`inspect`), it runs without Python's file, import and system functions (`load`), it gets a canvas that can only draw (`Canvas`),
and once it runs, this process itself refuses files outside the job folder, the network and other programs (`guard`).
`guard` does not see files that skia opens in C++. That is why scenes must never reach a skia surface, image, stream or typeface:
keep `Canvas` and `ATTRIBUTES` lists of what is allowed, never lists of what is forbidden. test_play.py holds known escapes.
"""
import ast
import json
import math
import random
import sys
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
STYLE = HERE.parent / 'styles' / 'chubby-crew'
if '--style' in sys.argv:
    _at = sys.argv.index('--style')
    STYLE = Path(sys.argv[_at + 1]).resolve()
    del sys.argv[_at:_at + 2]
sys.path[:0] = [str(HERE), str(STYLE)]
import numpy as np  # noqa: E402
if (HERE.parent / 'core' / 'fast_skia.py').is_file():  # Many times faster on Windows; other systems keep the installed one.
    sys.path.append(str(HERE.parent))
    from core import fast_skia  # noqa: E402
    fast_skia.use()
import skia  # noqa: E402

import common  # noqa: E402
import toolkit as K  # noqa: E402
from draw import color, font, text  # noqa: E402

FPS = 30
BANNED = {'open', 'exec', 'eval', 'compile', 'globals', 'locals', 'vars', 'getattr', 'setattr', 'delattr', 'input', 'breakpoint', 'help', 'type', 'object', 'super', 'memoryview', 'dir', 'id', 'exit', 'quit'}
BUILTINS = 'abs all any bool dict divmod enumerate filter float int isinstance iter len list map max min next pow print range reversed round set slice sorted str sum tuple zip ValueError True False None'.split()


CANVAS = {n for n in dir(skia.Canvas) if n.startswith('draw') and not any(w in n.lower() for w in ('picture', 'drawable', 'annotation', 'image', 'atlas', 'glyph', 'blob'))} | set(
    'save restore saveLayer saveLayerAlpha translate rotate scale skew concat clipPath clipRect clipRRect'.split())
RISKY = ('dump', 'serial', 'memory', 'encode', 'decode', 'write', 'read', 'file', 'stream', 'surface', 'image', 'picture', 'save', 'load', 'open', 'buffer', 'data', 'bytes', 'typeface', 'format', 'seed', 'state', 'device', 'context')


def _allowed():
    drawing = [getattr(K.safe_skia, n) for n in vars(K.safe_skia)]
    names = {n for thing in (*drawing, math, random.Random, str, list, dict, tuple, set, float, int) for n in dir(thing)} | set(vars(K.safe_skia))
    return {n for n in names if not n.startswith('_') and not any(w in n.lower() for w in RISKY)} | CANVAS | {'draw', 'Random', 'measureText'} | set(getattr(K, 'METHODS', ()))


ATTRIBUTES = _allowed()


# The parts of Python that scenes may use. `match` is missing on purpose: its patterns read attributes without naming them as such.
SYNTAX = (ast.Module, ast.FunctionDef, ast.arguments, ast.arg, ast.Return, ast.Pass, ast.Break, ast.Continue, ast.Expr, ast.Assign, ast.AugAssign, ast.For, ast.If, ast.With, ast.withitem, ast.Assert,
          ast.expr, ast.expr_context, ast.boolop, ast.operator, ast.unaryop, ast.cmpop, ast.comprehension, ast.keyword)
NOT_EXPRESSIONS = (ast.Await, ast.Yield, ast.YieldFrom)


class Refused(Exception):
    pass


class Canvas:
    """The canvas that scenes and the toolkit draw on: the drawing methods of a skia canvas and nothing else."""
    __slots__ = tuple(CANVAS)

    def __init__(self, cv):
        for name in CANVAS:
            setattr(self, name, getattr(cv, name))


def inspect(source):
    """Refuses code outside the allowed language, with every reason at once and the line itself: the writer never sees line numbers of the merged file."""
    tree, reasons = ast.parse(source, 'scenes.py'), {}
    for top in tree.body:
        if not isinstance(top, (ast.FunctionDef, ast.Assign)):
            reasons[top.lineno, 'only functions and constants at the top level'] = ''
            continue
        owner = f'{top.name}: ' if isinstance(top, ast.FunctionDef) else ''
        for node in ast.walk(top):
            for reason in refusals(node):
                reasons.setdefault((getattr(node, 'lineno', top.lineno), reason), owner)
    if reasons:
        raise Refused('\n'.join(f'{owner}{reason}. The line: {source_line(source, n)}' for (n, reason), owner in sorted(reasons.items())[:40]))


def refusals(node):
    if isinstance(node, (ast.Import, ast.ImportFrom)):
        yield 'no imports, the toolkit, math, random and skia are already there'
    elif isinstance(node, NOT_EXPRESSIONS) or not isinstance(node, SYNTAX):
        yield f'"{type(node).__name__}" is Python syntax that scenes may not use'
    name = node.id if isinstance(node, ast.Name) else node.name if isinstance(node, ast.FunctionDef) else ''
    if name in BANNED:
        yield f'"{name}" is not available in scenes'
    if name.startswith('__'):
        yield f'"{name}": names may not start with two underscores'
    if isinstance(node, ast.Attribute):
        if node.attr in BANNED or node.attr not in ATTRIBUTES:
            yield f'".{node.attr}" is not available in scenes' + (', use f-strings' if node.attr == 'format' else '')
        if not isinstance(node.ctx, ast.Load):
            yield 'attributes cannot be changed'
        if isinstance(node.value, ast.Name) and node.value.id == 'random' and node.attr != 'Random':
            yield f'"random.{node.attr}" makes every frame different, use random.Random(number)'


def load(job):
    source = (job / 'scenes.py').read_text('utf-8')
    inspect(source)
    real = __builtins__ if isinstance(__builtins__, dict) else vars(__builtins__)
    space = {name: getattr(K, name) for name in K.__all__}
    space.update(math=math, random=random, skia=K.safe_skia, __builtins__={n: real[n] for n in BUILTINS})
    exec(compile(source, 'scenes.py', 'exec'), space)
    return space


def guard(job):
    inside = [str(p.resolve()).lower() for p in (job, HERE, STYLE)]
    system = [str(Path(p).resolve()).lower() for p in {sys.prefix, sys.base_prefix, *(q for q in sys.path if 'python' in q.lower())}]

    def hook(event, args):
        if event in ('open', 'os.listdir', 'os.scandir') and args and isinstance(args[0], (str, bytes)):
            path = str(Path(args[0] if isinstance(args[0], str) else args[0].decode()).resolve()).lower()
            writes = event == 'open' and isinstance(args[1], str) and any(c in args[1] for c in 'wax+')
            if path.startswith(inside[0]) or (not writes and any(path.startswith(p) for p in inside + system)):
                return
            raise PermissionError(f'not allowed: {event} {path}')
        if event.split('.')[0] in ('socket', 'subprocess', 'ctypes', 'winreg', 'shutil', 'urllib', 'ftplib', 'smtplib', 'webbrowser', '_winapi') or event in ('os.system', 'os.exec', 'os.spawn', 'os.startfile', 'os.remove', 'os.rename', 'os.rmdir', 'os.link', 'os.symlink', 'os.putenv', 'os.kill', 'os.fork', 'os.posix_spawn'):
            raise PermissionError(f'not allowed: {event}')
    sys.addaudithook(hook)


class Film:
    def __init__(self, job):
        data = json.loads((job / 'words.json').read_text('utf-8'))
        self.words, self.end = data['words'], data['end']
        plan = json.loads((job / 'plan.json').read_text('utf-8'))
        self.scenes, at = [], 0
        for n, item in enumerate(plan['scenes'], 1):
            said = [w for w in item['say'].split() if common.plain(w)]
            heard = self.words[at:at + len(said)]
            if not said or [common.plain(w) for w in said] != [common.plain(w['text']) for w in heard]:
                raise Refused(f'scene {n}: "say" must continue the narration word for word. Expected next: ' + ' '.join(w['text'] for w in self.words[at:at + 12]))
            self.scenes.append(dict(n=n, words=heard, start=0.0 if n == 1 else round(heard[0]['start'] - .08, 3)))
            at += len(said)
        if at != len(self.words):
            raise Refused('the last scene must reach the end of the narration. Missing: ' + ' '.join(w['text'] for w in self.words[at:]))
        for a, b in zip(self.scenes, self.scenes[1:] + [dict(start=self.end)]):
            a['end'] = b['start']
            if a['end'] - a['start'] < .5:
                raise Refused(f'scene {a["n"]} is shorter than half a second')
        self.space = None

    def paint(self, cv, s, t):
        """Draws scene s as it looks t seconds after its start."""
        draw = self.space.get(f'scene_{s["n"]:02d}')
        if not draw:
            return cv.drawColor(color('#FF00FF'))
        common.now.words, common.now.start, common.now.end = s['words'], s['start'], s['end']
        depth = cv.getSaveCount()
        draw(Canvas(cv), max(0.0, t), s['end'] - s['start'])
        if cv.getSaveCount() != depth:
            raise Refused(f'scene_{s["n"]:02d}: every cv.save() needs its cv.restore()')

    def frame(self, t, captions=True):
        i = next(i for i in reversed(range(len(self.scenes))) if self.scenes[i]['start'] <= t + 1e-6)
        s, since = self.scenes[i], t - self.scenes[i]['start']
        surface = skia.Surface(common.W, common.H)
        cv = surface.getCanvas()
        cv.clear(color('#000000'))
        slide = getattr(K, 'SLIDE', 0)
        if i and since < slide:  # Both scenes are on one large sheet, and the camera moves from one to the other.
            x = round(common.W * common.ease(since / slide))
            for scene, moment, left in ((self.scenes[i - 1], s['start'] - self.scenes[i - 1]['start'], -x), (s, since, common.W - x)):
                cv.save(); cv.translate(left, 0); cv.clipRect(skia.Rect.MakeWH(common.W, common.H))
                self.paint(cv, scene, moment)
                cv.restore()
        else:
            cv.save()
            if i and not slide and not hasattr(K, 'cut'):  # A small punch on every cut.
                z = 1 + .08 * (1 - common.seg(t, s['start'], s['start'] + .16))
                cv.translate(common.W / 2, common.H / 2); cv.scale(z, z); cv.translate(-common.W / 2, -common.H / 2)
            self.paint(cv, s, since)
            cv.restore()
        if hasattr(K, 'cut'):
            for other in self.scenes[1:]:
                K.cut(cv, t - other['start'])
        if captions:
            K.caption(cv, self.words, t, self.end)
        if hasattr(K, 'finish'):
            K.finish(cv)
        return surface.makeImageSnapshot()


def pixels(image):
    small = image.resize(108, 192, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear)) if hasattr(image, 'resize') else image
    return np.asarray(small.toarray(colorType=skia.kRGBA_8888_ColorType))[:, :, :3].astype(np.int16)


def run_scene(film, scene):
    """Draws a scene at 6 moments. Returns the frames, or the error as a message."""
    a, d = scene['start'], scene['end'] - scene['start']
    try:
        return [(a + d * u, film.frame(a + d * u)) for u in (.02, .2, .4, .6, .8, .97)], ''
    except Exception as error:
        rows = [f for f in traceback.extract_tb(error.__traceback__) if f.filename == 'scenes.py']
        where = f' (in {rows[-1].name}, the line: {source_line(film.source, rows[-1].lineno)})' if rows else ''
        return [], f'scene_{scene["n"]:02d}: {type(error).__name__}: {error}{where}'


def source_line(source, n):
    lines = source.splitlines()
    return lines[n - 1].strip()[:200] if 0 < n <= len(lines) else ''


def check(film):
    problems = []
    for s in film.scenes:
        if film.space.get(f'scene_{s["n"]:02d}'):
            problems.append(run_scene(film, s)[1])
    return [p for p in problems if p]


def sheets(film, job, name):
    notes, cells = [], []
    for s in film.scenes:
        frames, problem = run_scene(film, s)
        if problem:
            notes.append(problem); continue
        cells += [(f'{s["n"]:02d}  {t:.1f}s', image) for t, image in frames]
        # How much of the picture moves between two neighbouring moments, without captions.
        moves = []
        for u in (.15, .35, .55, .75, .9):
            t = s['start'] + u * (s['end'] - s['start'])
            a, b = (pixels(film.frame(q, False)) for q in (t, min(t + .1, s['end'] - .01)))
            moves.append(float(np.abs(a - b).max(2).__gt__(24).mean() * 100))
        if sum(moves) / len(moves) < 1.0:
            notes.append(f'scene_{s["n"]:02d}: almost nothing moves ({sum(moves) / len(moves):.1f}% of the picture changes in a tenth of a second)')
    first = [(f'{t:.1f}s', film.frame(t)) for t in [i * .25 for i in range(12)]]
    for index, group in enumerate([first] + [cells[i:i + 18] for i in range(0, len(cells), 18)], 1):
        grid(group, 6, job / f'{name}-{index}.jpg')
    (job / f'{name}-notes.json').write_text(json.dumps(notes, ensure_ascii=False), 'utf-8')


def grid(cells, columns, path, w=300, h=533, title=34):
    rows = math.ceil(len(cells) / columns)
    surface = skia.Surface(columns * w, rows * (h + title))
    cv = surface.getCanvas(); cv.clear(color('#101018'))
    for i, (name, image) in enumerate(cells):
        x, y = i % columns * w, i // columns * (h + title)
        text(cv, name, x + w / 2, y + 25, min(22, 22 * (w - 8) / font(22, 'Bold').measureText(name)), weight='Bold')
        cv.drawImageRect(image, skia.Rect.MakeXYWH(x + 3, y + title, w - 6, h - 3), skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    path.write_bytes(bytes(surface.makeImageSnapshot().encodeToData(skia.kJPEG, 88)))


def frames(film, job, part, parts):
    folder = job / 'frames'
    folder.mkdir(exist_ok=True)
    for i in range(part, math.floor(film.end * FPS + .5), parts):  # Rounded as in studio-drawn-film.js, which counts the frames.
        (folder / f'{i:05d}.jpg').write_bytes(bytes(film.frame(i / FPS).encodeToData(skia.kJPEG, 96)))
    print('ok')


def flicker(job):
    """Frames that jump away and straight back: the eye sees those as flicker."""
    small = []
    for path in sorted((job / 'frames').glob('*.jpg')):
        small.append(pixels(skia.Image.MakeFromEncoded(skia.Data.MakeWithCopy(path.read_bytes()))).mean(2))
    a = np.stack(small)
    d, back = np.abs(np.diff(a, axis=0)).mean((1, 2)), np.abs(a[2:] - a[:-2]).mean((1, 2))
    hits = [round((i + 1) / FPS, 2) for i in range(len(back)) if min(d[i], d[i + 1]) > 6 and back[i] < .5 * min(d[i], d[i + 1])]
    print(json.dumps(dict(frames=len(a), flicker=hits)))


def poses(job):
    cells = []
    for kind, title, names in (('pose', '', K.BODIES), ('face', 'face: ', K.FACES), ('look', '', K.LOOKS), ('icon', 'icon: ', K.ICONS)):
        for name in names:
            surface = skia.Surface(common.W, common.H)
            K.specimen(surface.getCanvas(), kind, name)
            cells.append((title + name, surface.makeImageSnapshot()))
    grid(cells, 14, job / 'poses.jpg', 150, 266, 26)


def main():
    command, job = sys.argv[1], Path(sys.argv[2]).resolve()
    if command == 'poses':
        return poses(job)
    if command == 'flicker':
        return flicker(job)
    try:
        film = Film(job)
        if command == 'plan':
            return print('ok')
        film.source = (job / 'scenes.py').read_text('utf-8')
        for weight in ('Black', 'Bold'):
            font(50, weight)
        guard(job)
        film.space = load(job)
        problems = check(film) if command == 'check' else []
    except (Refused, SyntaxError, ValueError, KeyError, TypeError, NameError, AttributeError, IndexError, ZeroDivisionError) as error:
        rows = [f for f in traceback.extract_tb(error.__traceback__) if f.filename == 'scenes.py']
        where = f' (the line: {source_line(film.source, rows[-1].lineno)})' if rows else f' (the line: {(error.text or "").strip()[:200]})' if isinstance(error, SyntaxError) else ''
        problems = [f'{type(error).__name__}: {error}{where}']
    if problems:
        print('\n'.join(problems)); sys.exit(1)
    if command == 'sheets':
        sheets(film, job, sys.argv[3])
    elif command == 'frames':
        frames(film, job, int(sys.argv[3]), int(sys.argv[4]))
    else:
        print('ok')


if __name__ == '__main__':
    main()
