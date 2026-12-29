"""What every style shares: numbers and time, spoken words, and moving the origin or the camera. A toolkit starts with `from common import *`."""
import math
from contextlib import contextmanager
from types import SimpleNamespace

from draw import ease, grow

W, H = 1080, 1920


# ------------------------------------------------------------ numbers and time
def lerp(a, b, u):
    return a + (b - a) * u


def mix(a, b, u):
    u = max(0, min(1, u))
    return '#%02X%02X%02X' % tuple(round(lerp(int(a[i:i + 2], 16), int(b[i:i + 2], 16), u)) for i in (1, 3, 5))


def seg(t, a, b):
    """0 before a, 1 after b, eased in between."""
    return ease((t - a) / (b - a)) if b > a else float(t >= b)


def pop(t, start, d=0.26):
    """Scale for things that appear: 0, then a little more than 1, then 1."""
    u = grow(t, start, d)
    return 0 if u <= 0 else 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2


def bump(t, start, d=0.3):
    """0, up to 1 and back to 0. For hops, flashes and squashes."""
    return math.sin(math.pi * grow(t, start, d))


look = {}  # {field of the style's cast.json: value}, what the owner has chosen for this account. play.py fills it before the toolkit is loaded.
now = SimpleNamespace(words=[], start=0.0, end=0.0, people=None, zoom=1, cued={})


def person(cv, x, y, r, height):
    """Every toolkit calls this right after it has drawn a person, in the coordinates it has drawn in: the middle and the radius of the
    face, and the height from the feet to the top of the head. play.py measures with it how large people are and whether faces stay free."""
    if now.people is None or not hasattr(cv, '_total'):
        return
    m = cv._total()
    size = math.hypot(m.getSkewX(), m.getScaleY()) * now.zoom
    middle = m.mapXY(x, y)
    now.people.append(SimpleNamespace(x=middle.x(), y=middle.y(), r=r * size / now.zoom, height=height * size, picture=cv._shot()))


def plain(word):
    return ''.join(c for c in word.lower().replace('\u2019', "'") if c.isalnum() or c == "'")


def cue(word, nth=1):
    """Seconds after the start of this scene at which `word` is spoken."""
    hits = [w['start'] - now.start for w in now.words if plain(w['text']) == plain(word)]
    if len(hits) < nth:
        raise ValueError(f'cue({word!r}, {nth}): this scene only says: ' + ' '.join(w['text'] for w in now.words))
    now.cued.setdefault(now.start, set()).add(hits[nth - 1])
    return hits[nth - 1]


SETTLE = .28  # A cut is a beat of its own. What lands sooner after it looks like a second cut.


def beat(word, nth=1):
    """Seconds after the start of this scene at which the big action of `word` lands: at its start; for letters that are spoken one
    by one, such as TV, at the last letter; and never so soon after the cut that nobody can follow it."""
    start = cue(word, nth)
    w = [w for w in now.words if plain(w['text']) == plain(word)][nth - 1]
    letters = ''.join(c for c in w['text'] if c.isalnum())
    if 2 <= len(letters) <= 4 and letters.isalpha() and letters.isupper():
        start += (w['end'] - w['start']) * (.7 if len(letters) == 2 else 1 - 1 / len(letters))
    moment = max(start, min(SETTLE, (now.end - now.start) * .6))
    now.cued[now.start].add(moment)
    return moment


def hit(t, moment, wind=.3):
    """For the one big action of a scene: 0, a wind-up to the other side, then a strike that can be followed with the eye and lands
    at full force exactly at `moment`, a little too far, then 1 and rest. It begins `wind` seconds before, at least .2."""
    u, wind = t - moment, max(.2, wind)
    if u < -wind:
        return 0.0
    if u < -.14:
        return -.14 * ease((u + wind) / (wind - .14))
    if u < 0:
        return lerp(-.14, 1, (1 + u / .14) ** 1.6)
    return 1 + .13 * math.exp(-9 * u) * math.sin(u * 22)


# ------------------------------------------------------------ drawing
@contextmanager
def at(cv, x=0, y=0, angle=0, sx=1, sy=None):
    """with at(cv, 540, 900, angle=8, sx=.9): draw around the origin"""
    cv.save()
    cv.translate(x, y); cv.rotate(angle); cv.scale(sx, sx if sy is None else sy)
    try:
        yield cv
    finally:
        cv.restore()


@contextmanager
def camera(cv, zoom=1, x=W / 2, y=H / 2, angle=0):
    """Everything inside is seen by a camera that looks at (x, y)."""
    cv.save()
    cv.translate(W / 2, H / 2); cv.rotate(angle); cv.scale(zoom, zoom); cv.translate(-x, -y)
    try:
        yield cv
    finally:
        cv.restore()


@contextmanager
def clip(cv, path):
    cv.save(); cv.clipPath(path, True)
    try:
        yield cv
    finally:
        cv.restore()


__all__ = 'W H lerp mix seg pop bump hit grow ease cue beat at camera clip'.split()
