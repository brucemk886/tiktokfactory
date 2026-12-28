"""Style "sketch-notes": one hand with a marker draws on a large sheet of dotted paper while the narrator explains.

A scene registers strokes on a `Page`, each with the second at which it starts and how long it takes. The page draws what is
finished at second t, and the hand follows the pen by itself. `SLIDE` makes play.py move the camera over the sheet instead of cutting.
"""
import functools
import math
import random
import zlib
from pathlib import Path
from types import SimpleNamespace

import skia

import common
from common import H, W, at, bump, camera, clip, cue, ease, grow, lerp, mix, pop, seg  # noqa: F401
from draw import color
from shapes import current, lerp2, letters, oval, paint, poly, rrect, smooth

SLIDE = .32
REST = (W / 2 + 620, H / 2 + 940)
INK, RED, PAPER, SKIN = '#1C2350', '#F0353C', '#FFFDF6', '#FFDCC2'
MARK = dict(yellow='#FFE23F', pink='#FF9EC0', blue='#7FD3FF', green='#9FEB8B', orange='#FFB65C', purple='#CDB0FF', mint='#7FEBD3', red='#FF6B62')
YELLOW, PINK, BLUE, GREEN, ORANGE, PURPLE, MINT, CORAL = MARK.values()
text, width = letters(Path(__file__).resolve().parent / 'fonts', 'PermanentMarker')


def _sample(path, step=7):
    """The points along every line of a path."""
    out, m = [], skia.PathMeasure(path, False)
    while True:
        n = m.getLength()
        if n > 0:
            k = max(2, int(n / step) + 1)
            out.append([(q.x(), q.y()) for q in (m.getPosTan(n * i / (k - 1))[0] for i in range(k))])
        if not m.nextContour():
            return out


def _wobble(points, seed, amount):
    """The unsteady hand: slow random shifts along the line."""
    r = random.Random(seed)
    a = [(r.uniform(.006, .02), r.uniform(0, 6.28), r.uniform(.4, 1)) for _ in range(6)]
    out, d = [], 0
    for i, (x, y) in enumerate(points):
        if i:
            d += math.hypot(x - points[i - 1][0], y - points[i - 1][1])
        out.append((x + amount * sum(w * math.sin(f * d + p) for f, p, w in a[:3]) / 1.6, y + amount * sum(w * math.sin(f * d + p) for f, p, w in a[3:]) / 1.6))
    return out


def _copy(data):
    path = skia.Path()
    path.readFromMemory(data)
    return path


# Every frame registers the same strokes again, so their points are kept.
@functools.lru_cache(600)
def _runs(data, seed, amount):
    return [_wobble(c, seed * 10 + i, amount) for i, c in enumerate(_sample(_copy(data)))]


@functools.lru_cache(300)
def _scribble(data, seed, w, angle):
    """The way of a marker that fills an area: to and fro, only as far as its edges."""
    area, r = _copy(data), random.Random(seed)
    b = area.getBounds(); cx, cy = b.centerX(), b.centerY()
    rad = math.hypot(b.width(), b.height()) / 2
    a = math.radians(angle); u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    pts, side, y = [], 1, -rad
    while y < rad:
        hits = [x for x in range(int(-rad), int(rad), 12) if area.contains(cx + u[0] * x + v[0] * y, cy + u[1] * x + v[1] * y)]
        if hits:
            for x in ((min(hits), max(hits)) if side > 0 else (max(hits), min(hits))):
                x += r.uniform(-8, 8)
                pts.append((cx + u[0] * x + v[0] * y, cy + u[1] * x + v[1] * y))
            side = -side
        y += w * .72
    if len(pts) < 2:
        pts = [(cx, cy), (cx + 1, cy)]
    return _sample(poly(pts, False), 16)[0]


class Page:
    """The strokes of one scene. Register all of them in every frame: `draw` shows how far each one is."""

    def __init__(self):
        self.items = []

    def _seed(self, *what):
        # From the stroke itself, not from its place in the list: a stroke that is left out must not change the others.
        return zlib.crc32(repr(what).encode()) % 100000

    def line(self, path, start, d, fill=INK, w=11, amount=3, hand=True, back=False):
        """One stroke along a path. back=True: behind everything else."""
        runs = _runs(bytes(path.serialize()), self._seed(round(start, 2), fill, w), amount)
        self.items.append(dict(kind='line', runs=runs, n=max(1, sum(map(len, runs))), start=start, d=max(.01, d), fill=fill, w=w, hand=hand and bool(runs), back=back))

    def fill(self, area, start, d, fill, w=46, angle=-35, hand=True):
        """Colours an area with the marker."""
        pts = _scribble(bytes(area.serialize()), self._seed(round(start, 2), fill), w, angle)
        self.items.append(dict(kind='fill', area=skia.Path(area), pts=pts, start=start, d=max(.01, d), fill=fill, w=w, hand=hand))

    def word(self, s, x, y, size, start, d, fill=INK, rot=0, align='center', hand=True):
        """Writes from left to right. y is the middle of the letters."""
        n = width(s, size)
        self.items.append(dict(kind='text', s=s, x=x - n / 2 if align == 'center' else x, y=y, size=size, n=n, start=start, d=max(.01, d), fill=fill, rot=rot, px=x, hand=hand))

    def arrow(self, a, b, start, d, bend=40, fill=INK, w=10):
        """From a to b. bend: how far it curves to one side."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        n = math.hypot(dx, dy) or 1
        m = ((a[0] + b[0]) / 2 - dy / n * bend, (a[1] + b[1]) / 2 + dx / n * bend)
        p = skia.Path(); p.moveTo(*a); p.quadTo(*m, *b)
        g = math.atan2(b[1] - m[1], b[0] - m[0])
        for s in (-1, 1):
            p.moveTo(*b); p.lineTo(b[0] - 34 * math.cos(g + s * .55), b[1] - 34 * math.sin(g + s * .55))
        self.line(p, start, d, fill, w, 1.5)

    def draw(self, cv, t, under=None, over=None, hand=True):
        """Paper, back strokes, under(cv), colour, strokes and words, over(cv), and the hand on top of all."""
        cv.drawPaint(paint(PAPER))
        dot = paint('#B9C6E6', .75)
        for i in range(W // 60 + 1):
            for j in range(H // 60 + 1):
                cv.drawCircle(i * 60, j * 60, 3.6, dot)
        rows = [(i, grow(t, i['start'], i['d'])) for i in self.items if t > i['start']]
        for i, u in rows:
            if i.get('back'):
                self._line(cv, i, u)
        if under:
            under(cv)
        for i, u in rows:
            if i['kind'] == 'fill':
                self._fill(cv, i, u)
        for i, u in rows:
            if i['kind'] != 'fill' and not i.get('back'):
                (self._line if i['kind'] == 'line' else self._text)(cv, i, u)
        if over:
            over(cv)
        if hand:  # Averaged over neighbouring moments, so that it moves smoothly.
            tips = [self._pen(t + d / 90, REST) for d in (-2, -1, 0, 1, 2)]
            _hand(cv, sum(p[0][0] for p in tips) / 5, sum(p[0][1] for p in tips) / 5, tips[2][1], .92, 3 * math.sin(t * 13))

    @staticmethod
    def _line(cv, i, u):
        left = max(1, round(i['n'] * u))
        path = skia.Path()
        for run in i['runs']:
            if left <= 0:
                break
            path.addPath(poly(run[:left] if left > 1 else run[:1] * 2, False)); left -= len(run)
        cv.drawPath(path, paint(i['fill'], 1, i['w']))

    @staticmethod
    def _fill(cv, i, u):
        k = max(2, round(len(i['pts']) * u))
        path = poly(i['pts'][:k], False)
        cv.save(); cv.clipPath(i['area'], True)
        cv.drawPath(path, paint(i['fill'], .72, i['w'] * 1.3))
        cv.drawPath(path, paint(i['fill'], 1, i['w'] * .74))
        cv.restore()

    @staticmethod
    def _text(cv, i, u):
        cv.save(); cv.translate(i['px'], i['y']); cv.rotate(i['rot']); cv.translate(-i['px'], -i['y'])
        if u < 1:
            x = i['x'] + i['n'] * u; z = i['size']
            cv.clipPath(poly([(i['x'] - z, i['y'] - z), (x + z * .15, i['y'] - z), (x - z * .15, i['y'] + z), (i['x'] - z, i['y'] + z)]), doAntiAlias=True)
        text(cv, i['s'], i['x'], i['y'], i['size'], i['fill'], align='left')
        cv.restore()

    @staticmethod
    def _tip(i, u):
        if i['kind'] == 'text':
            r = math.radians(i['rot']); x = i['x'] + i['n'] * u - i['px']; y = i['size'] * .30 * math.sin(u * len(i['s']) * 6.28)
            return i['px'] + x * math.cos(r) - y * math.sin(r), i['y'] + x * math.sin(r) + y * math.cos(r)
        if i['kind'] == 'fill':
            return i['pts'][min(len(i['pts']) - 1, int(len(i['pts']) * u))]
        k = min(i['n'] - 1, int(i['n'] * u))
        for run in i['runs']:
            if k < len(run):
                return run[k]
            k -= len(run)

    def _pen(self, t, rest):
        """Where the pen is and its colour. It glides between two strokes and makes room after .35 seconds without one."""
        todo = [i for i in self.items if i['hand']]
        now = [i for i in todo if i['start'] <= t < i['start'] + i['d']]
        if now:
            i = max(now, key=lambda k: k['start'])
            return self._tip(i, grow(t, i['start'], i['d'])), i['fill']
        past = [i for i in todo if i['start'] + i['d'] <= t]
        after = [i for i in todo if i['start'] > t]
        a = max(past, key=lambda k: k['start'] + k['d']) if past else None
        b = min(after, key=lambda k: k['start']) if after else None
        pa, ta = (self._tip(a, 1), a['start'] + a['d']) if a else (rest, t - 1)
        pb, tb = (self._tip(b, 0), b['start']) if b else (rest, 1e9)
        if not a and not b:
            return rest, INK
        f = (b or a)['fill']
        if tb - ta <= .35:
            return lerp2(pa, pb, seg(t, ta, tb)), f
        k = seg(t, ta, ta + .22) if t < tb - .2 else 1 - seg(t, tb - .2, tb)
        return lerp2(pa if t < tb - .2 else pb, rest, k), f


def _hand(cv, x, y, fill, s=1.0, wag=0):
    """The hand with the marker, its tip at (x, y)."""
    skin, line, shade_ = '#FFC9A3', INK, '#F2A67F'
    cv.save(); cv.translate(x, y); cv.rotate(wag); cv.scale(s, s)

    def part(path, f, w=9):
        cv.drawPath(path, paint(f)); cv.drawPath(path, paint(line, 1, w))
    part(poly([(372, 330), (470, 236), (640, 400), (540, 500)]), skin)
    part(smooth([(470, 440), (590, 312), (1900, 1622), (1780, 1750)], True, .0), '#3D7BFF')
    part(smooth([(438, 420), (566, 284), (624, 336), (500, 474)], True, .10), '#FFFFFF')
    part(smooth([(196, 176), (262, 96), (366, 92), (474, 190), (520, 290), (430, 392), (318, 372), (222, 290)], True), skin)
    for a, b in (((196, 262), (322, 300)), ((222, 314), (346, 344)), ((262, 362), (372, 376))):
        cv.drawLine(*a, *b, paint(line, 1, 70)); cv.drawLine(*a, *b, paint(skin, 1, 53))
    cv.save(); cv.rotate(41)
    part(poly([(0, 0), (30, -13), (30, 13)]), fill, 6)
    part(poly([(30, -20), (78, -31), (78, 31), (30, 20)]), '#FFFFFF')
    part(rrect(78, -34, 330, 68, 12), fill)
    cv.drawRect(skia.Rect.MakeLTRB(128, -20, 376, -6), paint('#FFFFFF', .55))
    cv.restore()
    for pts in ([(372, 130), (268, 78), (150, 88)], [(330, 330), (238, 268), (162, 176)]):
        p = smooth(pts)
        cv.drawPath(p, paint(line, 1, 74)); cv.drawPath(p, paint(skin, 1, 57))
    cv.drawPath(smooth([(398, 158), (420, 220), (398, 300), (346, 330)]), paint(skin, 1, 74))
    cv.drawPath(oval(158, 86, 15, 12), paint('#FFE9DC')); cv.drawPath(smooth([(300, 116), (322, 140)]), paint(shade_, 1, 8))
    cv.restore()


def profile(x, y, s=1.0, crown=True):
    """A head seen from the side, looking left. (x, y) is the middle of the brain, about 400 wide to each side at s=1. crown=False leaves the skull open."""
    def f(*points):
        return [(x + a * s, y + b * s) for a, b in points]
    p = skia.Path()
    if crown:
        p.addPath(smooth(f((-398, -30), (-380, -170), (-290, -300), (-130, -376), (60, -380), (240, -310), (360, -170), (396, 0), (360, 170), (290, 290), (268, 420), (300, 640))))
    else:
        p.addPath(smooth(f((396, -20), (360, 170), (290, 290), (268, 420), (300, 640))))
    p.addPath(smooth(f((-398, -30), (-412, 40), (-440, 130), (-498, 214), (-486, 246), (-424, 252), (-436, 292), (-420, 316), (-446, 346), (-416, 382), (-420, 440), (-372, 486), (-250, 474), (-168, 470), (-120, 540), (-128, 640)), k=.14))
    return p


def heart(x, y, r):
    return smooth([(x, y + r), (x - r * 1.1, y - r * .1), (x - r * .6, y - r * .9), (x, y - r * .42), (x + r * .6, y - r * .9), (x + r * 1.1, y - r * .1)], True)


def solid(cv, path, fill=PAPER, w=12, scale=1.0):
    """A finished object with outline, for things that move and are not drawn by the hand."""
    if scale > .02:
        cv.drawPath(path, paint(fill)); cv.drawPath(path, paint(INK, 1, w))


FACES = dict(calm=(0, 0), happy=(1, 0), sad=(-1, 0), shock=(0, 1), asleep=(.3, 0), angry=(-1, 0))


def person(cv, x, y, s=1.0, fill=YELLOW, face='calm', arms=(-40, 40), look=0, lean=0):
    """A small figure, feet at (x, y), 400 high at s=1. arms: degrees of the left and right arm, 0 hangs down, 180 points up."""
    if face not in FACES:
        raise ValueError(f'face {face!r} does not exist. Use one of {sorted(FACES)}')
    if s <= .02:
        return
    smile, gape = FACES[face]
    with at(cv, x, y, lean, s):
        for q in (-1, 1):
            cv.drawLine(q * 26, -120, q * 34, -8, paint(INK, 1, 14)); cv.drawLine(q * 34, -8, q * 58, -8, paint(INK, 1, 14))
        for q, a in zip((-1, 1), arms):
            r = math.radians(a)
            hx, hy = q * 52 + 118 * math.sin(r), -222 + 118 * math.cos(r)
            cv.drawLine(q * 52, -222, hx, hy, paint(INK, 1, 14)); solid(cv, oval(hx, hy, 15, 15), SKIN, 9)
        solid(cv, rrect(-62, -250, 124, 142, 44), fill, 12)
        solid(cv, oval(0, -322, 76, 74), SKIN, 12)
        cv.drawPath(smooth([(-72, -340), (-40, -392), (20, -402), (72, -346)]), paint(INK, 1, 26))
        for q in (-1, 1):
            ex = q * 27 + look * 16
            if face in ('happy', 'asleep'):
                cv.drawPath(smooth([(ex - 13, -322), (ex, -334 if face == 'happy' else -314), (ex + 13, -322)]), paint(INK, 1, 8))
            else:
                cv.drawCircle(ex, -324, 8 + 3 * gape, paint(INK))
            if face == 'angry':
                cv.drawLine(ex - 15, -350 + q * 7, ex + 15, -350 - q * 7, paint(INK, 1, 8))
        if gape:
            cv.drawPath(oval(look * 16, -284, 13, 17), paint(INK))
        else:
            cv.drawPath(smooth([(-22 + look * 16, -290 - 5 * smile), (look * 16, -290 + 9 * smile), (22 + look * 16, -290 - 5 * smile)]), paint(INK, 1, 8))
        common.person(cv, 0, -322, 75, 400)


def caption(cv, words, t, end):
    """A strip of paper held by tape; the marker runs over the spoken word."""
    now = current(words, t, 19, 4)
    if not now:
        return
    group, k = now
    size, name, gap = 92, 'PatrickHand', 25
    ws = [w['text'].strip(',.') for w in group]
    total = sum(width(w, size, name) for w in ws) + gap * (len(ws) - 1)
    s = min(1, 880 / total)
    a = max(230, total * s / 2 + 58)
    cv.save(); cv.translate(W / 2, 1655)
    cv.drawPath(rrect(-a + 6, -74, 2 * a, 166, 6), paint(INK, .16))
    cv.drawPath(rrect(-a, -84, 2 * a, 166, 6), paint('#FFFFFF')); cv.drawPath(rrect(-a, -84, 2 * a, 166, 6), paint(INK, 1, 6))
    for d in (-1, 1):
        cv.save(); cv.translate(d * a, -80); cv.rotate(d * 38); cv.drawRect(skia.Rect.MakeLTRB(-58, -20, 58, 20), paint('#7FD3FF', .85)); cv.restore()
    cv.scale(s, s)
    x = -total / 2
    for i, w in enumerate(ws):
        n = width(w, size, name)
        if i == k:
            u = grow(t, group[i]['start'], .10)
            cv.drawPath(poly([(x - 10, -36), (x + (n + 10) * u, -44), (x + (n + 8) * u, 44), (x - 14, 48)]), paint(MARK['yellow']))
        text(cv, w, x, 0, size, INK, name, align='left')
        x += n + gap
    cv.restore()


# ------------------------------------------------------------ poster
BODIES = ('person()', 'person(arms=(-150, 150))', 'person(arms=(-90, 160))', 'profile()', 'profile(crown=False)', 'heart()')
LOOKS, ICONS = dict(YELLOW=YELLOW, PINK=PINK, BLUE=BLUE, GREEN=GREEN, ORANGE=ORANGE, PURPLE=PURPLE, MINT=MINT, CORAL=CORAL), ()


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, face or look (the marker colours)."""
    cv.drawPaint(paint(PAPER))
    if kind == 'face':
        person(cv, 540, 2300, 4.6, face=name)
    elif name.startswith('person'):
        person(cv, 540, 1600, 3.2, arms=(-150, 150) if '-150' in name else (-90, 160) if '-90' in name else (-40, 40))
    elif name.startswith('profile'):
        cv.drawPath(profile(560, 850, 1, 'False' not in name), paint(INK, 1, 16))
    elif name.startswith('heart'):
        solid(cv, heart(540, 960, 330), PINK, 16)
    else:
        page = Page(); page.fill(rrect(140, 500, 800, 800, 90), 0, .1, LOOKS[name]); page.line(rrect(140, 500, 800, 800, 90), 0, .1, w=16); page.draw(cv, 1, hand=False)


# Only drawing: nothing here can read or write a file.
_SKIA = ('Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle').split()
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
SMALLEST = 400  # The drawing is the main subject here, not a person, so there is no PEOPLE. Figures that appear must still be large.
METHODS = ('line', 'fill', 'word', 'arrow')
__all__ = ('W H INK RED PAPER SKIN YELLOW PINK BLUE GREEN ORANGE PURPLE MINT CORAL lerp lerp2 mix seg pop bump grow ease cue at camera clip '
           'Page profile heart person solid color paint poly smooth rrect oval text width').split()
