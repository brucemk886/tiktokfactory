"""Runs scenes that an AI wrote. Usage, always with a job folder that holds scenes.py, plan.json and words.json:

    play.py check  <job>                 exit code 1 and a message when a scene is not allowed, fails or does not match the words
    play.py sheets <job> <name>          contact sheets <name>-1.jpg ... and <name>-notes.json with what was measured
    play.py frames <job> <part> <parts>  every <parts>-th frame as <job>/frames/00000.jpg
    play.py flicker <job>                measures the finished frames
    play.py poses  <job>                 poses.jpg: every pose, face and icon of the style
    play.py plan   <job>                 checks that plan.json follows the narration and the rules for scenes
    play.py preview <job>                preview.webp: the people, colours and captions of cast.json, for styles with `portrait`
    play.py rules  <job>                 a JSON list of everything in the drawn film that breaks a rule, empty when it is fine

cast.json in the job folder, {"look": {…}}, chooses other people, colours and captions than the usual ones of the style, see styles/cast.js.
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
import re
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
if len(sys.argv) > 2 and (Path(sys.argv[2]) / 'cast.json').is_file():  # Another cast than the usual one, see styles/cast.js.
    common.look.update(json.loads((Path(sys.argv[2]) / 'cast.json').read_text('utf-8'))['look'])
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
    __slots__ = (*CANVAS, '_total', '_shot')  # The last two are for common.person. Scenes cannot name them: they are not in ATTRIBUTES.

    def __init__(self, cv, shot=None):
        for name in CANVAS:
            setattr(self, name, getattr(cv, name))
        self._total, self._shot = cv.getTotalMatrix, shot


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
        self.space, self.bright = None, {}

    def paint(self, cv, s, t, shot=None):
        """Draws scene s as it looks t seconds after its start."""
        draw = self.space.get(f'scene_{s["n"]:02d}')
        if not draw:
            return cv.drawColor(color('#FF00FF'))
        common.now.words, common.now.start, common.now.end = s['words'], s['start'], s['end']
        depth = cv.getSaveCount()
        draw(Canvas(cv, shot), max(0.0, t), s['end'] - s['start'])
        if cv.getSaveCount() != depth:
            raise Refused(f'scene_{s["n"]:02d}: every cv.save() needs its cv.restore()')

    def small(self, t, scale=.25):
        """The picture at second t in a small size, without captions or transitions, and the people in it."""
        s = next(s for s in reversed(self.scenes) if s['start'] <= t + 1e-6)
        surface = skia.Surface(round(common.W * scale), round(common.H * scale))
        cv = surface.getCanvas()
        cv.clear(color('#000000')); cv.scale(scale, scale)
        look = lambda: surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[:, :, :3].astype(np.int16)
        common.now.people, common.now.zoom = [], 1 / scale
        try:
            self.paint(cv, s, t - s['start'], look)
            return surface.makeImageSnapshot(), look(), common.now.people
        finally:
            common.now.people = None

    def behind(self, t, shade=True):
        """How much of what lies behind the caption at second t is about as bright as white letters, 0 to 1."""
        s = next(s for s in reversed(self.scenes) if s['start'] <= t + 1e-6)
        surface = skia.Surface(common.W // 5, common.H // 5)
        cv = surface.getCanvas()
        cv.clear(color('#000000')); cv.scale(.2, .2)
        look = lambda: surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[:, :, :3].astype(np.int16)
        self.paint(cv, s, t - s['start'])
        if shade:
            self.shade(cv, s)
        before = look()
        K.caption(cv, self.words, t, self.end)
        rows, columns = np.nonzero(np.abs(look() - before).max(2) > 24)
        if not len(rows):
            return 0.0
        area = before[max(0, rows.min() - 4):rows.max() + 5, max(0, columns.min() - 10):columns.max() + 11]  # With a margin of 20 and 50 pixels.
        return float((area @ (.3, .59, .11) > BRIGHT).mean())

    def shade(self, cv, s):
        """Darkens the picture behind the captions in a scene that is bright there, for toolkits with `caption_shade`. The same during the whole scene."""
        if not hasattr(K, 'caption_shade'):
            return
        if s['n'] not in self.bright:
            self.bright[s['n']] = max(self.behind(float(t), False) for t in np.arange(s['start'] + .1, s['end'], .2)) > .04
        if self.bright[s['n']]:
            K.caption_shade(cv)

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
            self.shade(cv, s)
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


# ------------------------------------------------------------ the rules that a program can check
LONGEST, STILL, SMALLEST, COVERED, ALIKE = 3.5, .6, 560, .3, .72  # seconds, seconds, pixels, share of the face, likeness of two pictures
STANDS, DIM, DARK, SAME = 45, 100, .2, 2  # pixels a head has to travel, brightness of a dark scene (0 to 255), share of the film that may be dark, scenes in a row with one main person


EARLY, LATE, TWICE, MUCH, RESTLESS = .17, .14, 19, 9, 8  # seconds before and after a moment that count as on the beat; percent of the picture that changes from frame to frame: right after a cut, on average, usually
DEAD, HOLD, STEP, WAIT = .6, .6, 2.5, 1.1  # percent of the picture: less is frozen, more is a step of the action; seconds without either while somebody speaks
ROOTED, SHAKES = 4, 1  # one scene in so many may have a main person who stays in place, scenes in which the camera may shake


BRIGHT, HARD = 140, .15  # brightness (0 to 255) at which white letters get lost, share of the area behind the caption that may be so bright


def legible(film):
    """Where bright things lie behind the captions. For toolkits with white captions, WHITE_CAPTION."""
    found = []  # Where `caption_shade` is only the last resort, the picture is judged without it.
    for s in film.scenes:
        times = np.arange(s['start'] + .1, s['end'] - .01, .1)
        for a, b in runs([film.behind(float(t), hasattr(K, 'FADES')) > HARD for t in times], .15)[:1]:
            found.append(f'scene_{s["n"]:02d}: something white or bright is behind the caption from {times[a]:.1f} to {times[b]:.1f}s of the film, so the words are hard to read. Keep the area of the captions dark: move or scale the person or prop so that it stays outside, or leave a dark place there')
    return found


def beats(film):
    """Where the pictures miss the rhythm of the voice. For toolkits with BEAT."""
    found = []
    for s in film.scenes:
        name, before, moves, soft = f'scene_{s["n"]:02d}', None, [], []
        times = np.arange(s['start'] + .01, s['end'] - .01, 1 / FPS)
        common.now.cued.pop(s['start'], None)
        for t in times:
            surface = skia.Surface(216, 384)
            cv = surface.getCanvas(); cv.clear(color('#000000')); cv.scale(.2, .2)
            film.paint(cv, s, float(t) - s['start'])
            large = surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[:296, :, :3].astype(np.int16)
            now = large[::2, ::2], large.reshape(74, 4, 54, 4, 3).mean((1, 3))  # The mean of 20 pixels does not see edges that tremble.
            for row, k, least in ((moves, 0, 24), (soft, 1, 20)):
                row.append(0 if before is None else float((np.abs(now[k] - before[k]).max(2) > least).mean() * 100))
            before = now
        first, moments = s['words'][0]['text'].strip(',.!?'), common.now.cued.get(s['start'])
        if not moments:
            found.append(f'{name} never uses beat() or cue(), so nothing in it is timed to the voice. Take moment = beat({first!r}) or a stronger word and let the one big action land exactly there, with hit(t, moment)')
            continue
        if len(moves) < 8:
            continue
        force = np.convolve(moves, (.5, .5), 'same')
        at = float(times[int(force.argmax())]) - s['start']
        if np.mean(moves[1:4]) > max(TWICE, 1.3 * np.mean(moves[1:])):
            found.append(f'{name}: the picture jumps a second time right after the cut, because poses, faces and places already change in its first tenth of a second. The cut is a beat of its own. Hold the first pose, let the action be seen, and let it land later, at moment = beat({first!r}) or on a later word, with hit(t, moment); the pose changes at moment - .1')
        elif np.mean(moves[1:]) > MUCH or np.median(moves[1:]) > RESTLESS:
            found.append(f'{name}: too much moves. Keep the one action that carries the sentence. The camera, the background, the other person and all other props stand still, without shaking, rays, sparks or rings')
        elif force.max() > max(6, 2.5 * np.median(force)) and not any(-EARLY < at - moment < LATE for moment in moments):
            found.append(f'{name}: the strongest movement comes {at:.2f}s after the start of the scene, but the moments taken from the voice are {", ".join(f"{m:.2f}" for m in sorted(moments))}. Let it land exactly at one of them, with hit(t, moment) and without adding seconds')
        for limit, most, what in ((DEAD, HOLD, 'is frozen'), (STEP, WAIT, 'only waits')):
            gap = [(times[a], times[b]) for a, b in runs([move < limit for move in soft[1:]], most * FPS / 10)]
            gap = [(a, b, ' '.join(w['text'] for w in s['words'] if w['end'] > a and w['start'] < b)) for a, b in gap]
            gap = [row for row in gap if min(row[1], s['words'][-1]['end']) - row[0] > most]  # Rest after the last word is right.
            if gap:
                a, b, words = gap[0]
                found.append(f'{name}: the picture {what} from {a:.1f} to {b:.1f}s of the film, while the voice says "{words}". Let the one action begin earlier and go on in steps on the strong words, each with hit(t, beat(word)): one more piece, a step closer, a bend deeper. No second mover and no trembling')
                break
    shaking = [name for name in re.split(r'^def ', film.source, flags=re.M) if name.startswith('scene_') and re.search(r'\bshake\(', name)]
    if len(shaking) > SHAKES:
        found.append(f'{", ".join(row[:8] for row in shaking)}: the camera shakes. It may do so in one scene of the film at most')
    return found


def plan_rules(film):
    """What is wrong with the way the narration is cut into scenes."""
    found = []
    for s in film.scenes:
        name, seconds, words = f'scene {s["n"]}', s['end'] - s['start'], [w['text'] for w in s['words']]
        items = [part.split() for part in ' '.join(words).split(',') if part.strip()]
        some = len(items) >= 3 and all(len(part) <= 3 for part in items)
        if some and s['start'] < 3 and seconds / len(items) >= .5:
            found.append(f'{name} is a list at the opening of the film. Make every item a scene of its own, each with another picture and another action')
        elif seconds > LONGEST and len(words) > 3:
            found.append(f'{name} lasts {seconds:.1f} seconds, the most is {LONGEST}. Cut it into two scenes with two different pictures')
    return found


def rules(film):
    """What breaks a rule in the finished pictures, as sentences for the one who draws."""
    found, rooted, alone, middles, smallest = [], [], [], [], getattr(K, 'SMALLEST', SMALLEST)  # A style may draw smaller people.
    dark, casts = [], []
    for s in film.scenes:
        name, times = f'scene_{s["n"]:02d}', np.arange(s['start'] + .02, s['end'] - .01, .1)
        moves, heights, hidden, before, shown, paths = [], [], [], None, [], {}
        for t in times:
            image, final, people = film.small(float(t))
            now = pixels(image)[:148]
            if before is not None:
                moves.append(float((np.abs(now - before).max(2) > 24).mean() * 100))
            before = now
            shown.append(now)
            people = [(i, p) for i, p in enumerate(people) if 0 < p.x < final.shape[1] and 0 < p.y < final.shape[0]]
            tallest = max((p.height for _, p in people), default=0)
            heights.append(tallest)
            for i, p in people:
                if p.height > .9 * tallest:
                    paths.setdefault(i, []).append((p.x * common.W / final.shape[1], p.y * common.W / final.shape[1], p.height, *skin(p)))
            people = [p for _, p in people]
            first = [covered(p, final) for p in people if p.height > .9 * tallest]
            hidden.append(max(first) if 0 < len(first) <= 4 else 0)  # In a crowd people may stand in front of each other.
        quiet = runs([m < 1 for m in moves], STILL + .3 * hasattr(K, 'BEAT'))
        for a, b in quiet:
            found.append(f'{name}: almost nothing moves from {times[a]:.1f} to {times[b]:.1f}s of the film. Let something happen there')
        for a, b in runs([h > COVERED for h in hidden], .3):
            found.append(f'{name}: a face is covered from {times[a]:.1f} to {times[b]:.1f}s of the film. Move the prop, hand, bubble or tag away from it')
        height = float(np.median(heights)) if heights else 0
        if height < 1:
            alone.append(name)
        elif height < smallest:
            found.append(f'{name}: the largest person is only {height:.0f} pixels tall, at least {smallest} are needed' + (' and 750 to 1000 are better. Make the person the main subject, larger than the machine or object' if hasattr(K, 'PEOPLE') else '. Draw the figure larger'))
        main = [np.array(path) for path in paths.values() if len(path) > len(times) / 2]
        casts.append((name, [np.median(path[:, 3:], 0) for path in main]))
        if hasattr(K, 'PEOPLE') and main and not quiet and len(times) >= 15 and max(np.ptp(path[:, :3], 0).max() for path in main) < STANDS:
            rooted.append(name)
            found.append(f'{name}: the main person stays on one spot and only the arms, the face or the things around move. Give the whole body one big action that carries the story: run, jump, fall, climb, get thrown, pushed or squashed')
        if np.median([shot.mean((0, 1)) @ (.3, .59, .11) for shot in shown]) < DIM:
            dark.append((name, s['end'] - s['start']))
        middles.append((name, [outline(shown[int(len(shown) * u)]) for u in (.35, .55, .8)]))
    if hasattr(K, 'BEAT') and len(rooted) <= len(film.scenes) // ROOTED:  # There the one action of a scene may be that of a prop.
        found = [row for row in found if 'stays on one spot' not in row]
    if hasattr(K, 'PEOPLE') and len(alone) > max(1, len(film.scenes) // 5):
        found.append(f'No person can be seen most of the time in {", ".join(alone)}. A person must be the main subject of nearly every scene; at most {max(1, len(film.scenes) // 5)} may do without')
    share, most = sum(seconds for _, seconds in dark) / film.end, getattr(K, 'DARK', DARK)
    if share > most and len(dark) > 1:
        found.append(f'{share:.0%} of the film is dark, at most {most:.0%} may be: {", ".join(name for name, _ in dark)}. Keep the darkness only where the story needs it as a contrast and give the other scenes bright, warm backgrounds and floors')
    if hasattr(K, 'CAST'):  # The style has many characters, so the same one must not lead one scene after the other.
        row, shared = [], []
        for name, cast in [*casts, ('', [])]:
            still = [one for one in shared if any(np.abs(one - two).max() < 40 for two in cast)]
            if still:
                row.append(name); shared = still
                continue
            if len(row) > SAME:
                found.append(f'{", ".join(row)} have the same main person one after the other, at most {SAME} scenes in a row may. Let another character with another colour lead some of them, on a background of another colour')
            row, shared = [name], cast
    left = middles
    while left:
        (first, one), *others = left
        same = [name for name, two in others if max(float((p * q).sum()) for p in one for q in two) > ALIKE]
        if same:
            found.append(f'{", ".join([first, *same])} show the same picture with other colours or symbols. Change the place, the composition and what the person does, so that no two of them look alike')
        left = [row for row in others if row[0] not in same]
    return found + (legible(film) if hasattr(K, 'WHITE_CAPTION') else []) + (beats(film) if hasattr(K, 'BEAT') else [])


def runs(flags, seconds):
    """First and last index of every stretch of True that lasts at least so long, at ten pictures a second."""
    start, found = None, []
    for i, flag in enumerate([*flags, False]):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            if i - start >= seconds * 10 - 1e-6:
                found.append((start, min(i, len(flags) - 1)))
            start = None
    return found


def skin(p):
    """The colour of a person, taken from the face."""
    y, x = np.ogrid[:p.picture.shape[0], :p.picture.shape[1]]
    face = p.picture[(x - p.x) ** 2 + (y - p.y) ** 2 < (.8 * p.r) ** 2]
    return np.median(face, 0) if len(face) else np.zeros(3)


def covered(p, final):
    """The share of a face that looks different in the finished picture from when the person was drawn."""
    y, x = np.ogrid[:final.shape[0], :final.shape[1]]
    face = (x - p.x) ** 2 + (y - p.y) ** 2 < (.8 * p.r) ** 2
    return float((np.abs(final - p.picture).max(2)[face] > 45).mean()) if face.any() else 0


def outline(picture):
    """Where a picture has edges, whatever its colours."""
    a = picture[13:141].mean(2).reshape(64, 2, 54, 2).mean((1, 3))
    g = np.minimum(np.abs(np.diff(a, axis=1))[:-1] + np.abs(np.diff(a, axis=0))[:, :-1], 60)
    g = (g[:-1, :-1] + g[1:, :-1] + g[:-1, 1:] + g[1:, 1:]) / 4
    g = g - g.mean()
    return g / max(np.linalg.norm(g), 1e-6)


def sheets(film, job, name):
    notes, cells = [], []
    for s in film.scenes:
        frames, problem = run_scene(film, s)
        if problem:
            notes.append(problem); continue
        cells += [(f'{s["n"]:02d}  {t:.1f}s', image) for t, image in (frames if s['end'] - s['start'] > 1 else frames[1::2])]
    first = [(f'{t:.1f}s', film.frame(t)) for t in [i * .25 for i in range(12)]]
    for index, group in enumerate([first] + [cells[i:i + 18] for i in range(0, len(cells), 18)], 1):
        grid(group, 6, job / f'{name}-{index}.jpg')
    (job / f'{name}-notes.json').write_text(json.dumps(notes or rules(film), ensure_ascii=False), 'utf-8')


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


def preview(job):
    surface = skia.Surface(common.W, common.H)
    cv = surface.getCanvas()
    words = [dict(text=word, start=i * .4, end=i * .4 + .38) for i, word in enumerate('THIS IS YOUR CAST'.split())]
    K.portrait(cv)
    K.caption(cv, words, .95, 1.6)
    small = surface.makeImageSnapshot().resize(540, 960, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    for quality in range(86, 20, -8):
        data = bytes(small.encodeToData(skia.kWEBP, quality))
        if len(data) < 60_000:
            break
    (job / 'preview.webp').write_bytes(data)
    print('ok')


def main():
    command, job = sys.argv[1], Path(sys.argv[2]).resolve()
    if command == 'poses':
        return poses(job)
    if command == 'preview':
        return preview(job)
    if command == 'flicker':
        return flicker(job)
    try:
        film = Film(job)
        if command == 'plan':
            if plan_rules(film):
                raise Refused('\n'.join(plan_rules(film)))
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
    if command == 'rules':
        print(json.dumps([*plan_rules(film), *rules(film)], ensure_ascii=False))
    elif command == 'sheets':
        sheets(film, job, sys.argv[3])
    elif command == 'frames':
        frames(film, job, int(sys.argv[3]), int(sys.argv[4]))
    else:
        print('ok')


if __name__ == '__main__':
    main()
