"""Style "duo-drama": retro cartoon without outlines. Always the same two people: Max (tall, vain) and Lulu (small, big curls, sharp).

play.py takes from here what it takes from every toolkit, and `cut` (coloured bands that sweep over every cut) and `finish` (grain).
"""
import functools
import math
import random  # noqa: F401
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import skia

import common
from common import H, W, at, bump, camera, clip, cue, ease, grow, lerp, mix, pop, seg
from draw import color
from shapes import current, lerp2, letters, oval, paint, poly, rrect, shake, smooth

text, width = letters(Path(__file__).resolve().parent / 'fonts', 'LilitaOne')
NAVY, CREAM, TOMATO, MUSTARD, TEAL, PINK, SKY = '#1E2747', '#FFF1D8', '#EE5A36', '#F9B62C', '#12807C', '#F58FA0', '#8FD0CF'
MAX_SKIN, LULU_SKIN = '#F6C39C', '#C67A4B'

# lid: eyelids closed 0 to 1, brow: raised eyebrows, tilt: slope of the eyebrows (positive is angry)
FACES = dict(
    smug=dict(lid=.42, brow=10, tilt=6, mouth='smirk'),
    happy=dict(lid=0, brow=14, tilt=-4, mouth='grin'),
    joy=dict(lid=1, brow=18, tilt=-6, mouth='grin'),
    sly=dict(lid=.36, brow=4, tilt=9, mouth='smirk'),
    flat=dict(lid=.3, brow=0, tilt=0, mouth='flat'),
    shock=dict(lid=0, brow=34, tilt=-10, mouth='gasp', big=1.22),
    worry=dict(lid=0, brow=20, tilt=-14, mouth='wavy', big=1.06),
    strain=dict(lid=.25, brow=-8, tilt=16, mouth='teeth'),
    angry=dict(lid=.2, brow=-10, tilt=20, mouth='flat'),
    oo=dict(lid=0, brow=22, tilt=-4, mouth='oo', big=1.08),
)


def dots(cv, fill, alpha=.12, gap=46, fade=(0, H)):
    """Print dots that grow towards fade[1]."""
    p = paint(fill, alpha)
    for r in range(int(H / gap * 1.2) + 1):
        y = r * gap * .866
        k = max(0, min(1, (y - fade[0]) / (fade[1] - fade[0])))
        if k <= .03:
            continue
        for c in range(-1, W // gap + 2):
            cv.drawCircle(c * gap + (r % 2) * gap / 2, y, gap * .46 * k, p)


def noodle(cv, a, b, bend, w, fill):
    """A bent tube for an arm or a leg. Returns the angle of its end."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dy) or 1
    m = ((a[0] + b[0]) / 2 - dy / d * bend * 2, (a[1] + b[1]) / 2 + dx / d * bend * 2)
    path = skia.Path(); path.moveTo(*a); path.quadTo(*m, *b)
    cv.drawPath(path, paint(fill, 1, w))
    return math.degrees(math.atan2(b[1] - m[1], b[0] - m[0]))


def hand(cv, x, y, angle, skin, kind='open', side=1, size=1.0):
    """angle: where the wrist points."""
    cv.save(); cv.translate(x, y); cv.rotate(angle); cv.scale(size, size * side)
    dark = mix(skin, '#7A2E1E', .28)
    if kind == 'open':
        for a, n in ((-34, 58), (-12, 68), (10, 66), (31, 56)):
            r = math.radians(a)
            cv.drawLine(14, 0, 14 + n * math.cos(r), n * math.sin(r), paint(skin, 1, 21))
        cv.drawLine(6, 8, 14, 50, paint(skin, 1, 22))
        cv.drawPath(oval(14, 0, 32, 31), paint(skin))
    elif kind == 'point':
        cv.drawLine(14, -12, 88, -14, paint(skin, 1, 21))
        cv.drawPath(oval(18, 2, 34, 31), paint(skin))
        for y0 in (0, 14):
            cv.drawLine(34, y0, 46, y0, paint(dark, 1, 5))
    elif kind == 'fist':
        cv.drawPath(rrect(-14, -33, 62, 66, 27), paint(skin))
        for y0 in (-15, 1, 17):
            cv.drawLine(28, y0, 42, y0, paint(dark, 1, 5))
        cv.drawLine(2, 20, 26, 30, paint(mix(skin, '#FFFFFF', .12), 1, 20))
    else:
        raise ValueError(f"hand {kind!r} does not exist. Use 'open', 'point' or 'fist'")
    cv.restore()


def eye(cv, x, y, r, lookx, looky, lid, skin, side):
    ry = r * 1.14
    if lid >= .95:
        path = skia.Path(); path.moveTo(x - r * .8, y + 6); path.quadTo(x, y - r * .85, x + r * .8, y + 6)
        cv.drawPath(path, paint(NAVY, 1, 12))
        return
    cv.save()
    cv.clipPath(oval(x, y, r, ry), doAntiAlias=True)
    cv.drawPath(oval(x, y, r, ry), paint('#FFFFFF'))
    cv.drawCircle(x + lookx * r * .46, y + looky * r * .5, r * .5, paint(NAVY))
    cv.drawCircle(x + lookx * r * .46 + r * .16, y + looky * r * .5 - r * .18, r * .14, paint('#FFFFFF'))
    if lid > 0:
        cv.drawRect(skia.Rect.MakeLTRB(x - r - 2, y - ry - 2, x + r + 2, y - ry + 2 * ry * lid), paint(mix(skin, '#8A3B22', .18)))
    cv.restore()


def mouth(cv, kind, x, y, s, flip=1, skin=MAX_SKIN):
    cv.save(); cv.translate(x, y); cv.scale(s * flip, s)
    line = paint(NAVY, 1, 11)
    path = skia.Path()
    if kind == 'smirk':
        path.moveTo(-42, 4); path.quadTo(12, 26, 52, -20); cv.drawPath(path, line)
        cv.drawLine(46, -28, 60, -14, paint(NAVY, 1, 9))
    elif kind == 'flat':
        cv.drawLine(-36, 0, 36, 2, line)
    elif kind == 'wavy':
        path.moveTo(-46, 6); path.cubicTo(-30, -22, -16, 24, 0, 2); path.cubicTo(16, -22, 30, 22, 46, 0); cv.drawPath(path, line)
    elif kind == 'teeth':
        cv.drawPath(rrect(-54, -20, 108, 44, 18), paint(NAVY)); cv.drawPath(rrect(-46, -13, 92, 30, 11), paint('#FFFFFF'))
        for i in (-23, 0, 23):
            cv.drawLine(i, -13, i, 17, paint(NAVY, .55, 4))
    elif kind == 'oo':
        cv.drawPath(oval(0, 4, 18, 23), paint(NAVY))
    else:
        if kind == 'grin':
            path.moveTo(-58, -16); path.quadTo(0, 0, 58, -16); path.cubicTo(52, 62, -52, 62, -58, -16); path.close()
        else:  # gasp
            path.addOval(skia.Rect.MakeLTRB(-38, -26, 38, 74))
        cv.drawPath(path, paint('#5B1524'))
        cv.save(); cv.clipPath(path, doAntiAlias=True)
        cv.drawPath(oval(0, 58 if kind == 'gasp' else 42, 34, 26), paint('#F0626B'))
        if kind == 'grin':
            cv.drawRect(skia.Rect.MakeLTRB(-60, -20, 60, 6), paint('#FFFFFF'))
        cv.restore()
    cv.restore()


class Person:
    """Own coordinates: (0, 0) between the feet, up is negative. `draw` draws all but the arms, `arm` adds them, so that props fit in between."""

    def place(self, x, y, scale, lean=0, flip=1, squash=0):
        self.x, self.y, self.scale, self.lean, self.flip, self.squash = x, y, scale, lean, flip, squash
        return self

    def enter(self, cv):
        cv.save(); cv.translate(self.x, self.y); cv.rotate(self.lean)
        cv.scale(self.scale * self.flip * (1 + self.squash * .6), self.scale * (1 - self.squash))

    def local(self, x, y):
        """From the picture's coordinates to the person's own."""
        a = -math.radians(self.lean)
        dx, dy = x - self.x, y - self.y
        dx, dy = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)
        return dx / (self.scale * self.flip * (1 + self.squash * .6)), dy / (self.scale * (1 - self.squash))

    def arm(self, cv, side, to, bend=40, kind='fist', turn=None, front=True):
        """side: -1 left or 1 right shoulder. to: where the hand goes, in the picture."""
        self.enter(cv)
        a = (self.SHOULDER[0] * side, self.SHOULDER[1])
        b = self.local(*to)
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        ang = noodle(cv, a, b, bend, self.ARM, self.SLEEVE)
        r = math.radians(ang)
        cv.drawLine(b[0] - 4 * math.cos(r), b[1] - 4 * math.sin(r), b[0], b[1], paint(self.CUFF, 1, self.ARM + 7, cap=False))
        hand(cv, b[0] + 10 * math.cos(r), b[1] + 10 * math.sin(r), ang if turn is None else turn, self.SKIN, kind, side)
        cv.restore()

    def legs(self, cv, feet=None):
        for s in (-1, 1):
            fx, fy = (feet or {}).get(s, (s * self.STANCE, -20))
            noodle(cv, (s * self.STANCE * .8, -self.LEG - 20), (fx, fy), 0, 52, self.TROUSER)
            cv.drawPath(rrect(fx - 34 + s * 16, fy - 14, 72, 36, 17), paint(self.SHOE))

    def face(self, cv, t, f, look):
        if f not in FACES:
            raise ValueError(f'face {f!r} does not exist. Use one of {sorted(FACES)}')
        f = dict(FACES[f])
        blink = bump(t + self.BLINK, 2.6 * round((t + self.BLINK) / 2.6), .13) if f['lid'] < .9 else 0
        lid = max(f['lid'], min(.94, blink))
        big = f.get('big', 1)
        for s in (-1, 1):
            ex = s * self.EYE[0] + look[0] * 9
            eye(cv, ex, self.EYE[1], self.EYE[2] * big, look[0], look[1], lid if f['lid'] < .9 else 1, self.SKIN, s)
            y = self.EYE[1] - self.EYE[2] * 1.62 * big - f['brow'] * .6
            cv.drawLine(ex - 30, y + s * f['tilt'] * .9, ex + 30, y - s * f['tilt'] * .9, paint(self.BROW, 1, 17))
        return f

    def at(self, x, y):
        """From the person's own coordinates to the picture's."""
        dx, dy = x * self.scale * self.flip * (1 + self.squash * .6), y * self.scale * (1 - self.squash)
        a = math.radians(self.lean)
        return self.x + dx * math.cos(a) - dy * math.sin(a), self.y + dx * math.sin(a) + dy * math.cos(a)


class Max(Person):
    SKIN, SLEEVE, CUFF, TROUSER, SHOE, BROW = MAX_SKIN, TEAL, CREAM, '#33406E', NAVY, NAVY
    SHOULDER, ARM, LEG, STANCE, HEAD, EYE, BLINK = (92, -520), 50, 220, 44, (0, -730), (46, -770, 37), .7

    def draw(self, cv, t, face='smug', look=(0, 0), tilt=0, legs=True, feet=None, plaster=False, specs=0):
        self.enter(cv)
        if legs:
            self.legs(cv, feet)
        body = smooth([(-104, -520), (-70, -575), (0, -590), (70, -575), (104, -520), (100, -380), (92, -215), (0, -205), (-92, -215), (-100, -380)], True)
        cv.drawPath(body, paint(TEAL))
        cv.save(); cv.clipPath(body, doAntiAlias=True)
        cv.drawPath(poly([(-46, -600), (46, -600), (4, -400), (-4, -400)]), paint(CREAM))
        cv.drawPath(poly([(-13, -570), (13, -570), (20, -450), (0, -418), (-20, -450)]), paint(TOMATO))
        cv.drawPath(poly([(40, -600), (140, -600), (140, -180), (60, -180)]), paint(NAVY, .18))
        cv.drawCircle(10, -360, 8, paint(MUSTARD)); cv.drawCircle(10, -300, 8, paint(MUSTARD))
        cv.restore()
        cv.save(); cv.translate(0, -590); cv.rotate(tilt); cv.translate(0, 590)
        cv.drawLine(0, -560, 0, -640, paint(mix(MAX_SKIN, '#B0563A', .35), 1, 66, cap=False))
        for s in (-1, 1):
            cv.drawPath(oval(s * 116, -735, 24, 34), paint(mix(MAX_SKIN, '#D06A48', .3)))
        head = smooth([(-114, -800), (-104, -880), (0, -912), (104, -880), (114, -800), (108, -690), (74, -622), (0, -596), (-74, -622), (-108, -690)], True)
        cv.drawPath(head, paint(MAX_SKIN))
        cv.save(); cv.clipPath(head, doAntiAlias=True)
        cv.drawPath(poly([(60, -950), (160, -950), (160, -560), (30, -560), (78, -660), (92, -780)]), paint('#D9774E', .3))
        cv.restore()
        cv.drawPath(smooth([(-122, -812), (-134, -900), (-80, -960), (20, -982), (112, -956), (156, -990), (150, -920), (124, -870), (120, -806), (96, -858), (30, -884), (-50, -876), (-100, -850)], True, .15), paint(NAVY))
        path = skia.Path(); path.moveTo(-70, -930); path.quadTo(10, -962, 84, -932)
        cv.drawPath(path, paint('#4A5A92', 1, 9))
        f = self.face(cv, t, face, look)
        gx, gy = look[0] * 9, specs
        for s in (-1, 1):
            cv.drawCircle(s * 47 + gx, -770 + gy, 47, paint(TOMATO, 1, 11))
        cv.drawLine(-2 + gx, -774 + gy, 2 + gx, -774 + gy, paint(TOMATO, 1, 11))
        nx = 14 + look[0] * 20
        cv.drawPath(smooth([(nx - 30, -742), (nx, -752), (nx + 26, -735), (nx + 40, -694), (nx + 10, -676), (nx - 26, -688)], True), paint('#E99A72'))
        mouth(cv, f['mouth'], look[0] * 12 - 2, -644, .82)
        if plaster:
            cv.save(); cv.translate(-52, -868); cv.rotate(-24)
            cv.drawPath(rrect(-46, -17, 92, 34, 15), paint(CREAM)); cv.drawPath(rrect(-17, -17, 34, 34, 4), paint(PINK)); cv.restore()
        common.person(cv, 0, -745, 105, 980)
        cv.restore(); cv.restore()


class Lulu(Person):
    SKIN, SLEEVE, CUFF, TROUSER, SHOE, BROW = LULU_SKIN, CREAM, TOMATO, MUSTARD, TOMATO, '#5E1F2A'
    SHOULDER, ARM, LEG, STANCE, HEAD, EYE, BLINK = (90, -330), 48, 110, 46, (0, -520), (56, -520, 42), 1.6
    HAIR = '#8E2341'

    def draw(self, cv, t, face='happy', look=(0, 0), tilt=0, legs=True, feet=None, cheeks=0, hat=None, mouth_kind=None, plain=False):
        self.enter(cv)
        if legs:
            self.legs(cv, feet)
        body = smooth([(-98, -330), (-64, -374), (0, -384), (64, -374), (98, -330), (112, -200), (108, -100), (0, -88), (-108, -100), (-112, -200)], True)
        cv.save(); cv.clipPath(body, doAntiAlias=True)
        cv.drawPaint(paint(CREAM))
        for y in range(-376, -200, 34):
            cv.drawRect(skia.Rect.MakeLTRB(-140, y, 140, y + 15), paint(TOMATO))
        cv.drawPath(rrect(-66, -286, 132, 120, 16), paint(MUSTARD)); cv.drawRect(skia.Rect.MakeLTRB(-140, -210, 140, -60), paint(MUSTARD))
        for s in (-1, 1):
            cv.drawLine(s * 52, -280, s * 66, -390, paint(MUSTARD, 1, 26, cap=False)); cv.drawCircle(s * 50, -266, 12, paint(NAVY))
        cv.drawPath(rrect(-36, -222, 72, 50, 12), paint('#D98E12'))
        cv.restore()
        cv.save(); cv.translate(0, -370); cv.rotate(tilt); cv.translate(0, 370)
        bounce = 5 * math.sin(t * 5)
        for i in range(13):
            a = math.radians(-208 + i * 236 / 12)
            cv.drawCircle(178 * math.cos(a), -548 + 172 * math.sin(a) + bounce * (i % 2), 74 + 9 * (i % 3), paint(self.HAIR))
        cv.drawCircle(0, -580, 180, paint(self.HAIR))
        for x, y, r in ((-150, -640, 40), (-40, -742, 46), (110, -700, 40), (188, -560, 34)):
            p = skia.Path(); p.addArc(skia.Rect.MakeLTRB(x - r, y - r, x + r, y + r), 190, 150)
            cv.drawPath(p, paint('#C2456A', 1, 13))
        for s in (-1, 1):
            cv.drawPath(oval(s * (138 + cheeks * 26), -500, 20, 28), paint(mix(LULU_SKIN, '#7A2E1E', .25)))
            cv.drawCircle(s * (142 + cheeks * 26), -458, 15, paint(MUSTARD))
        c = cheeks
        head = smooth([(-134, -540), (-112, -630), (0, -660), (112, -630), (134, -540), (134 + 62 * c, -458), (92 + 60 * c, -400 + 14 * c), (0, -368 + 10 * c), (-92 - 60 * c, -400 + 14 * c), (-134 - 62 * c, -458)], True)
        cv.drawPath(head, paint(LULU_SKIN))
        for s in (-1, 1):
            cv.drawCircle(s * (92 + 30 * c), -452, 27 + 16 * c, paint('#EE5A36', .5))
        cv.drawPath(smooth([(-140, -560), (-132, -650), (0, -700), (132, -650), (140, -560), (104, -604), (52, -620), (8, -594), (-46, -622), (-100, -604)], True), paint(self.HAIR))
        band = skia.Path(); band.moveTo(-138, -636); band.quadTo(0, -742, 138, -636)
        cv.drawPath(band, paint(MUSTARD, 1, 34, cap=False))
        f = self.face(cv, t, face, look)
        cv.drawPath(oval(look[0] * 14, -474, 17, 13), paint(mix(LULU_SKIN, '#7A2E1E', .35)))
        k = mouth_kind or f['mouth']
        if k != 'none':
            mouth(cv, k, look[0] * 10, -424, .86, skin=LULU_SKIN)
        if hat:
            hat(cv, t)
        common.person(cv, 0, -505, 115, 800)
        cv.restore(); cv.restore()


# ------------------------------------------------------------ scenery and words
def wall(cv, fill, dot=NAVY, alpha=.12, fade=(200, 1900)):
    """Background: one flat colour with print dots."""
    cv.drawPaint(paint(fill)); dots(cv, dot, alpha, fade=fade)


def ground(cv, y, fill, edge=None):
    """Floor or table from y to the bottom, with a strip along its edge."""
    cv.drawRect(skia.Rect.MakeLTRB(-400, y, W + 400, H + 400), paint(fill)); cv.drawRect(skia.Rect.MakeLTRB(-400, y, W + 400, y + 20), paint(edge or mix(fill, NAVY, .3)))


def beam(cv, x, top, bottom, y=1400, fill='#FFE7A6', alpha=.26):
    """A spotlight from above. top and bottom: its half widths."""
    cv.drawPath(poly([(x - top, -200), (x + top, -200), (x + bottom, y), (x - bottom, y)]), paint(fill, alpha))


def shaded(cv, path, fill, side=.3, dark=None):
    """A flat shape whose right part is darker, as on the people. side: that part of its width."""
    b = path.getBounds()
    cv.drawPath(path, paint(fill))
    with clip(cv, path):
        cv.drawRect(skia.Rect.MakeLTRB(b.right() - b.width() * side, b.top() - 5, b.right() + 5, b.bottom() + 5), paint(dark or mix(fill, NAVY, .22)))


def burst(cv, x, y, r, fill, n=12, k=.62, rot=0):
    cv.drawPath(poly([(x + (r if i % 2 else r * k) * math.cos(math.pi * i / n + rot), y + (r if i % 2 else r * k) * math.sin(math.pi * i / n + rot)) for i in range(2 * n)]), paint(fill))


def bubble(cv, s, x, y, size, tail, scale=1, fill=CREAM, ink=NAVY):
    """Speech bubble centred at (x, y). tail: the point where it ends, near the mouth."""
    if scale <= .02:
        return
    w = width(s, size, 'LilitaOne') / 2 + size * .6
    cv.save(); cv.translate(x, y); cv.scale(scale, scale); cv.translate(-x, -y)
    d = 1 if tail[0] > x else -1
    cv.drawPath(poly([(x + d * w * .1, y + size * .5), (x + d * w * .62, y + size * .5), tail]), paint(fill))
    cv.drawPath(rrect(x - w, y - size * .85, 2 * w, size * 1.7, size * .75), paint(fill))
    text(cv, s, x, y, size, ink, 'LilitaOne')
    cv.restore()


def headline(cv, s, y, size, t, start, fill=CREAM, back=NAVY, rot=-3):
    k = pop(t, start, .2)
    if k <= 0:
        return
    w = width(s, size, 'Bangers') / 2 + 40
    cv.save(); cv.translate(W / 2, y); cv.rotate(rot); cv.scale(k, k)
    cv.drawPath(poly([(-w - 14, -size * .62), (w, -size * .7), (w + 16, size * .6), (-w, size * .66)]), paint(back))
    text(cv, s, 0, 0, size, fill, 'Bangers')
    cv.restore()


def caption(cv, words, t, end):
    """A slanted paper strip with the whole line; the spoken word turns red."""
    now = current(words, t, 16, 3)
    if not now:
        return
    (group, k), size = now, 104
    ws = [w['text'].strip(',.').upper() for w in group]
    gap = 26
    total = sum(width(w, size, 'Bangers') for w in ws) + gap * (len(ws) - 1)
    s = min(1, 900 / total) * (.9 + .1 * pop(t, group[0]['start'], .16))
    cv.save(); cv.translate(W / 2, 1650); cv.rotate(-2.5 if round(group[0]['start'] * 100) % 2 else 2); cv.scale(s, s)
    a, b = total / 2 + 46, 78
    cv.drawPath(poly([(-a + 12, -b + 16), (a + 16, -b + 8), (a - 2, b + 18), (-a + 20, b + 14)]), paint(NAVY))
    cv.drawPath(poly([(-a, -b), (a, -b - 8), (a - 14, b), (-a + 8, b - 4)]), paint(CREAM))
    x = -total / 2
    for i, w in enumerate(ws):
        n = width(w, size, 'Bangers')
        if i == k:
            cv.drawPath(poly([(x - 14, -58), (x + n + 12, -62), (x + n + 8, 58), (x - 10, 60)]), paint(TOMATO))
        text(cv, w, x, 0, size, '#FFFFFF' if i == k else NAVY, 'Bangers', align='left')
        x += n + gap
    cv.restore()


@functools.lru_cache(None)
def _grain():
    n = np.random.default_rng(5).normal(128, 26, (H, W)).clip(0, 255).astype('uint8')
    a = np.dstack([n, n, n, np.full_like(n, 255)])
    return skia.Image.fromarray(a, skia.kRGBA_8888_ColorType)


def finish(cv):
    """Paper grain over the finished frame."""
    p = skia.Paint(BlendMode=skia.BlendMode.kSoftLight); p.setAlphaf(.38)
    cv.drawImage(_grain(), 0, 0, skia.SamplingOptions(), p)


def cut(cv, since):
    u = (since + .10) / .24
    if 0 < u < 1:
        for d, fill in ((0, NAVY), (.12, CREAM), (.2, TOMATO)):
            x = lerp(-900, 1500, u) - d * 900
            cv.drawPath(poly([(x, -20), (x + 700 - d * 1500, -20), (x + 450 - d * 1500, 1940), (x - 250, 1940)]), paint(fill))


# ------------------------------------------------------------ poster
BODIES, ICONS = ("Max()", "Lulu()"), ()
LOOKS = ("arm 'open'", "arm 'fist'", "arm 'point'", 'Lulu cheeks=1', 'Lulu tilt=12', 'Max plaster=True', 'Max flip=-1')


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, face or look."""
    wall(cv, SKY, '#FFFFFF', .42, (1500, 0))
    if kind == 'pose':
        p = (Max() if 'Max' in name else Lulu()).place(540, 1700, 1.5)
        p.draw(cv, 1); p.arm(cv, -1, (200, 1300), 40); p.arm(cv, 1, (880, 1300), -40)
    elif kind == 'face':
        Max().place(300, 1950, 1.6).draw(cv, 1, name); Lulu().place(800, 1950, 1.55).draw(cv, 1, name)
    elif name.startswith('arm'):
        p = Lulu().place(300, 1700, 1.8)
        p.draw(cv, 1); p.arm(cv, 1, (800, 900), 40, name.split("'")[1])
    elif 'Max' in name:
        Max().place(540, 1950, 1.9, flip=-1 if 'flip' in name else 1).draw(cv, 1, 'smug', (.8, 0), plaster='plaster' in name)
    else:
        Lulu().place(540, 1950, 2).draw(cv, 1, 'happy', cheeks='cheeks' in name, tilt=12 if 'tilt' in name else 0)


# Only drawing: nothing here can read or write a file.
_SKIA = ('Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle').split()
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
PEOPLE = True  # Both report to common.person, so play.py can ask for one of them in nearly every scene.
METHODS = ('place', 'arm', 'enter', 'local', 'at')
__all__ = ('W H NAVY CREAM TOMATO MUSTARD TEAL PINK SKY lerp lerp2 mix seg pop bump grow ease shake cue at camera clip wall dots ground beam shaded burst bubble headline '
           'Max Lulu color paint poly smooth rrect oval text width').split()
