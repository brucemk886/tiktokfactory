"""Style "chubby-crew": colourful rubber people with thick outlines on bright backgrounds.

play.py needs from a toolkit: __all__ (the names scenes get), safe_skia, caption, and BODIES, FACES, ICONS, LOOKS and specimen for the poster.
"""
import math
import random
from types import SimpleNamespace

import skia

import common
import rig
from body import _curve as curve
from body import gummy, shade
from common import H, W, at, bump, camera, clip, cue, grow, lerp, mix, pop, seg  # noqa: F401
from draw import View, color, ease, font, heart_path, paint, polyline, rounded, text

INK, WHITE = '#17131F', '#FFFFFF'
BLUE, PINK, YELLOW, ORANGE, PURPLE, GREEN, TEAL, RED, CREAM = '#3FA0FF', '#FF5FA8', '#FFC928', '#FF7A35', '#A46BFF', '#3FD36B', '#22D3D8', '#FF3B4E', '#F6F0E4'
COLORS = [BLUE, PINK, YELLOW, ORANGE, PURPLE, GREEN, TEAL]
for _name in ('phoneR', 'phoneL', 'tetherR', 'sitphoneR', 'sitphoneL', 'sithigh'):
    rig.BODIES.pop(_name)
rig.BODIES.update(
    stand=dict(shL=-38, elL=12, shR=38, elR=-12),
    hips=dict(shL=-62, elL=84, shR=62, elR=-84, head=-3),
    cheer=dict(shL=-122, elL=-30, shR=122, elR=30),
    liftup=dict(shL=-126, elL=-48, shR=126, elR=48),
    liftlow=dict(shL=-92, elL=-88, shR=92, elR=88),
    holdfront=dict(shL=-40, elL=75, shR=40, elR=-75),
    raiseR=dict(shR=120, elR=34, shL=-48, elL=95),
    raiseL=dict(shL=-120, elL=-34, shR=48, elR=-95),
    spread=dict(shL=-84, elL=-6, shR=84, elR=6),
    cover=dict(shL=-120, elL=196, shR=120, elR=-196, head=10, lean=6),
    swingbackL=dict(shL=-150, elL=-40, shR=-128, elR=-30, lean=-12),
    swingdownR=dict(shL=34, elL=14, shR=46, elR=8, lean=22, head=-10),
)


# ------------------------------------------------------------ drawing
def out(cv, path, fill, w=9):
    """A filled shape with the thick dark outline of this style."""
    cv.drawPath(path, paint(INK, 1, w * 2))
    cv.drawPath(path, paint(fill))


def box(cv, x, y, w, h, fill, r=16, line=9):
    p = skia.Path()
    p.addRRect(rounded(x, y, w, h, r))
    out(cv, p, fill, line) if line else cv.drawPath(p, paint(fill))


def ball(cv, x, y, r, fill, line=8):
    if line:
        cv.drawCircle(x, y, r + line, paint(INK))
    cv.drawCircle(x, y, r, paint(fill))


def shape(cv, points, fill, w=9):
    out(cv, polyline(points, True), fill, w)


def blob(cv, points, fill, w=9):
    out(cv, curve(points, True), fill, w)


def tube(cv, points, fill, width, line=9, smooth=True):
    """A thick outlined line: ropes, pipes, handles, arrows. Three points or more bend smoothly."""
    path = skia.Path(); path.moveTo(*points[0])
    if smooth and len(points) > 2:
        for a, b in zip(points[1:-2], points[2:-1]):
            path.quadTo(*a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        path.quadTo(*points[-2], *points[-1])
    else:
        for q in points[1:]:
            path.lineTo(*q)
    cv.drawPath(path, paint(INK, 1, width + line * 2)); cv.drawPath(path, paint(fill, 1, width))


def glow(cv, x, y, r, fill, alpha=0.7):
    cv.drawCircle(x, y, r, paint(fill, 1, shader=skia.GradientShader.MakeRadial((x, y), r, [color(fill, alpha), color(fill, alpha * .35), color(fill, 0)], [0, .5, 1])))


def rays(cv, x, y, fill, alpha, t, n=14, speed=12, r=2200):
    for i in range(n):
        a = math.radians(i * 360 / n + t * speed)
        b = a + math.pi / n
        cv.drawPath(polyline([(x, y), (x + r * math.cos(a), y + r * math.sin(a)), (x + r * math.cos(b), y + r * math.sin(b))], True), paint(fill, alpha))


def wash(cv, top, bottom):
    cv.drawPaint(paint(top, 1, shader=skia.GradientShader.MakeLinear([(0, 0), (0, H)], [color(top), color(bottom)])))


def floor(cv, y, fill, edge=None, planks=True):
    cv.drawRect(skia.Rect.MakeLTRB(-400, y, W + 400, H + 400), paint(fill, 1, shader=skia.GradientShader.MakeLinear([(0, y), (0, H)], [color(shade(fill, 1.14)), color(shade(fill, .72))])))
    for n in range(-7, 8) if planks else ():
        cv.drawPath(polyline([(W / 2 + n * 95 - 4, y), (W / 2 + n * 95 + 4, y), (W / 2 + n * 260 + 12, H + 60), (W / 2 + n * 260 - 12, H + 60)], True), paint('#000000', .09))
    cv.drawRect(skia.Rect.MakeLTRB(-400, y, W + 400, y + 10), paint(edge or shade(fill, .7)))


def shadow(cv, x, y, r, alpha=.28):
    cv.drawOval(skia.Rect.MakeLTRB(x - r, y - r * .13, x + r, y + r * .13), paint('#000000', alpha))


def label(cv, content, x, y, size, fill=WHITE, scale=1.0, angle=0, outline=None):
    """Big outlined letters, (x, y) is their centre."""
    if scale > .02:
        with at(cv, x, y, angle, scale):
            text(cv, content, 0, size * .36, size, fill, weight='Black', outline=size * .2 if outline is None else outline)


def tag(cv, content, x, y, size, fill, ink=WHITE, scale=1.0, angle=0, line=9):
    """Letters on a coloured plate, (x, y) is the centre."""
    if scale <= .02:
        return
    w = font(size, 'Black').measureText(content) + size * .9
    with at(cv, x, y, angle, scale):
        box(cv, -w / 2, -size * .72, w, size * 1.44, fill, size * .32, line)
        text(cv, content, 0, size * .36, size, ink, weight='Black')


def bubble(cv, x, y, w, h, fill=WHITE, side=1, line=9):
    """Speech bubble centred at (x, y). side: 1 tail to the lower right, -1 to the lower left."""
    p = skia.Path()
    p.addRRect(rounded(x - w / 2, y - h / 2, w, h, h * .32))
    tail = polyline([(x + side * w * .08, y + h * .40), (x + side * w * .34, y + h * .40), (x + side * w * .36, y + h * .82)], True)
    for q in (p, tail):
        cv.drawPath(q, paint(INK, 1, line * 2))
    for q in (p, tail):
        cv.drawPath(q, paint(fill))


def confetti(cv, t, seed=1, n=34, top=-100, bottom=1500, speed=420):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y, v, a, c = rnd.uniform(0, W), rnd.uniform(0, bottom - top), rnd.uniform(.6, 1.2) * speed, rnd.uniform(0, 360), rnd.choice(COLORS)
        with at(cv, x + 26 * math.sin(t * 4 + a), top + (y + v * t) % (bottom - top), a + t * 260):
            cv.drawRRect(rounded(-13, -8, 26, 16, 4), paint(c))


def burst(cv, x, y, u, r=120, fill=WHITE, n=9, width=18):
    """Impact lines that fly outwards while u goes from 0 to 1."""
    if 0 < u < 1:
        for i in range(n):
            a = i * 2 * math.pi / n
            p, q = r * (1 + u), r * (1.5 + 1.3 * u)
            cv.drawLine(x + p * math.cos(a), y + p * math.sin(a), x + q * math.cos(a), y + q * math.sin(a), paint(fill, 1 - u, width))


# ------------------------------------------------------------ the character
class Guy:
    """keys: [(second, 'pose and face words'[, duration])]. Poses ease into each other and are held."""

    def __init__(self, fill, keys, **look):
        self.a = rig.Actor('g', dict(look, color=fill))
        for k in sorted(keys, key=lambda k: k[0]):
            self.a.act(k[0], k[1], *(k[2:] or ()))

    def draw(self, cv, t, x, y, size, sx=1, sy=1, fill=None, arms=True, walk=0, **force):
        """Feet at (x, y). size: pixels from feet to the top of the head. Returns pixel positions of the joints."""
        ppm = size / 1.76
        p = self.a.pose(t)
        if walk:
            s = math.sin(t * walk)
            p.update(hipL=30 * s, hipR=-30 * s)
            if abs(p['shL']) < 45 and abs(p['shR']) < 45:  # Arms that are busy keep their pose.
                p.update(shL=-30 * s - 10, shR=30 * s + 10)
        unknown = set(force) - set(p)
        if unknown:
            raise ValueError(f'Guy.draw: unknown {sorted(unknown)}; joints and face values are {sorted(p)}')
        p.update(force)
        j = rig.solve(p)
        for q, d in (('L', -.115), ('R', .115)):
            for n in ('elbow' + q, 'hand' + q):
                j[n] = (j[n][0] + d * j['s'], j[n][1]) if arms else j['shoulder']
            j['arm' + q] = (j['shoulder'][0] + d * j['s'], j['shoulder'][1] - .03) if arms else j['shoulder']
        view, sx = View(W, H, 0, 0, ppm), sx * 1.16
        with at(cv, x, y, 0, sx, sy):
            gummy(cv, view, dict(self.a.look, color=fill) if fill else self.a.look, p, j, t)
            common.person(cv, *view(j['head']), rig.HEAD_R * j['s'] * ppm, size * j['s'])
        return {n: (x + view(q)[0] * sx, y + view(q)[1] * sy) for n, q in j.items() if isinstance(q, tuple)}


# ------------------------------------------------------------ icons: centre at the origin, radius about r
def _brain(cv, r):
    fill = '#FF9EC4'
    bumps = [(-.52, -.38, .42), (-.12, -.58, .42), (.34, -.50, .42), (.64, -.12, .38), (.52, .32, .36), (.08, .38, .40), (-.40, .30, .42), (-.70, -.02, .36)]
    for x, y, q in bumps:
        cv.drawCircle(x * r, y * r, q * r + r * .09, paint(INK))
    for x, y, q in bumps:
        cv.drawCircle(x * r, y * r, q * r, paint(fill))
    cv.drawCircle(0, -.05 * r, .5 * r, paint(fill))
    pen = paint(shade(fill, .62), 1, r * .075)
    for pts in ([(-.7, -.3), (-.4, -.15), (-.35, -.5)], [(-.15, -.8), (.05, -.45), (-.15, -.2)], [(.3, -.75), (.25, -.35), (.55, -.3)], [(-.75, .15), (-.4, .1), (-.35, .42)], [(-.1, .55), (-.05, .15), (.25, .1)], [(.8, -.05), (.5, .0), (.45, .35)]):
        cv.drawPath(curve([(a * r, b * r) for a, b in pts]), pen)


def _heart(cv, r):
    out(cv, heart_path(r * .92), '#FF3F6E', r * .09)
    cv.drawOval(skia.Rect.MakeXYWH(-.62 * r, -.55 * r, .32 * r, .22 * r), paint(WHITE, .75))


def _star(cv, r):
    shape(cv, [(q * r * math.sin(i * math.pi / 5), -q * r * math.cos(i * math.pi / 5)) for i in range(10) for q in ((1.05, .5)[i % 2],)], '#FFD84D', r * .09)


def _bulb(cv, r):
    box(cv, -.3 * r, .5 * r, .6 * r, .45 * r, '#AEB6C8', .1 * r, r * .09)
    blob(cv, [(-.3 * r, .65 * r), (-.45 * r, .3 * r), (-1.0 * r, .0), (-.9 * r, -.95 * r), (0, -1.3 * r), (.9 * r, -.95 * r), (1.0 * r, 0), (.45 * r, .3 * r), (.3 * r, .65 * r)], '#FFE14A', r * .09)
    cv.drawPath(polyline([(-.22 * r, -.35 * r), (-.1 * r, -.1 * r), (0, -.35 * r), (.1 * r, -.1 * r), (.22 * r, -.35 * r)]), paint('#E07A1F', 1, r * .08))


def _bolt(cv, r):
    shape(cv, [(.15 * r, -1.05 * r), (-.6 * r, .15 * r), (-.08 * r, .15 * r), (-.25 * r, 1.05 * r), (.6 * r, -.25 * r), (.08 * r, -.25 * r), (.45 * r, -1.05 * r)], '#FFE14A', r * .09)


def _lock(cv, r):
    ring = skia.Path(); ring.addArc(skia.Rect.MakeLTRB(-.45 * r, -1.0 * r, .45 * r, .1 * r), 180, 180); ring.lineTo(.45 * r, 0); ring.moveTo(-.45 * r, -.45 * r); ring.lineTo(-.45 * r, 0)
    cv.drawPath(ring, paint(INK, 1, r * .42)); cv.drawPath(ring, paint('#D7DEEA', 1, r * .22))
    box(cv, -.75 * r, -.2 * r, 1.5 * r, 1.1 * r, '#FFC928', .16 * r, r * .09)
    cv.drawCircle(0, .25 * r, .15 * r, paint(INK)); cv.drawLine(0, .25 * r, 0, .55 * r, paint(INK, 1, r * .13))


def _clock(cv, r):
    ball(cv, 0, 0, .92 * r, WHITE, r * .1)
    for i in range(12):
        a = i * math.pi / 6
        cv.drawLine(.72 * r * math.sin(a), .72 * r * math.cos(a), .8 * r * math.sin(a), .8 * r * math.cos(a), paint(INK, 1, r * .06))
    cv.drawLine(0, 0, 0, -.58 * r, paint(INK, 1, r * .1)); cv.drawLine(0, 0, .38 * r, .16 * r, paint(RED, 1, r * .1))


def _coin(cv, r):
    ball(cv, 0, 0, .9 * r, '#FFC928', r * .1); cv.drawCircle(0, 0, .7 * r, paint('#E5A50F', 1, r * .07))
    text(cv, '$', 0, .38 * r, 1.05 * r, '#8A5A00', weight='Black')


def _glass(cv, r):
    cv.drawLine(.4 * r, .4 * r, .95 * r, .95 * r, paint(INK, 1, r * .42)); cv.drawLine(.4 * r, .4 * r, .95 * r, .95 * r, paint('#C4702F', 1, r * .22))
    ball(cv, -.2 * r, -.2 * r, .7 * r, '#E9EDF5', r * .09); cv.drawCircle(-.2 * r, -.2 * r, .54 * r, paint('#9ADCFF'))
    cv.drawPath(curve([(-.55 * r, -.2 * r), (-.55 * r, -.5 * r), (-.25 * r, -.55 * r)]), paint(WHITE, 1, r * .1))


def _book(cv, r):
    for q, c in ((-1, '#4FB4FF'), (1, '#3FA0FF')):
        shape(cv, [(0, -.6 * r), (q * 1.05 * r, -.75 * r), (q * 1.05 * r, .6 * r), (0, .78 * r)], c, r * .09)
        cv.drawPath(polyline([(q * .1 * r, -.5 * r), (q * .9 * r, -.62 * r), (q * .9 * r, .48 * r), (q * .1 * r, .62 * r)], True), paint(WHITE))
        for y in (-.25, .0, .25):
            cv.drawLine(q * .25 * r, y * r, q * .75 * r, (y - .07) * r, paint('#9AA5BD', 1, r * .06))


def _phone(cv, r):
    box(cv, -.55 * r, -1.0 * r, 1.1 * r, 2.0 * r, '#2B2F45', .2 * r, r * .09); box(cv, -.42 * r, -.78 * r, .84 * r, 1.45 * r, '#7DD3FF', .06 * r, 0); cv.drawCircle(0, .83 * r, .08 * r, paint(WHITE))


def _trophy(cv, r):
    for q in (-1, 1):
        cv.drawCircle(q * .62 * r, -.5 * r, .32 * r, paint(INK, 1, r * .32)); cv.drawCircle(q * .62 * r, -.5 * r, .32 * r, paint('#FFC928', 1, r * .14))
    box(cv, -.5 * r, .72 * r, 1.0 * r, .28 * r, '#8A4B2F', .06 * r, r * .09); box(cv, -.12 * r, .2 * r, .24 * r, .55 * r, '#E5A50F', 0, r * .09)
    cup = skia.Path(); cup.moveTo(-.62 * r, -.95 * r); cup.lineTo(.62 * r, -.95 * r); cup.cubicTo(.62 * r, .1 * r, .3 * r, .35 * r, 0, .35 * r); cup.cubicTo(-.3 * r, .35 * r, -.62 * r, .1 * r, -.62 * r, -.95 * r); cup.close()
    out(cv, cup, '#FFD84D', r * .09); cv.drawLine(-.38 * r, -.7 * r, -.3 * r, -.2 * r, paint(WHITE, .8, r * .1))


def _cloud(cv, r):
    bumps = [(-.6, .15, .42), (-.15, -.2, .55), (.45, -.02, .46), (.75, .25, .32), (.1, .25, .42)]
    for grow_, c in ((r * .09, INK), (0, '#EAF2FC')):
        for x, y, q in bumps:
            cv.drawCircle(x * r, y * r, q * r + grow_, paint(c))


def _shield(cv, r):
    p = skia.Path(); p.moveTo(0, -1.0 * r); p.quadTo(.5 * r, -.72 * r, .85 * r, -.72 * r); p.cubicTo(.9 * r, .3 * r, .4 * r, .8 * r, 0, 1.05 * r); p.cubicTo(-.4 * r, .8 * r, -.9 * r, .3 * r, -.85 * r, -.72 * r); p.quadTo(-.5 * r, -.72 * r, 0, -1.0 * r); p.close()
    out(cv, p, '#4FB4FF', r * .09)
    with clip(cv, p):
        cv.drawRect(skia.Rect.MakeLTRB(0, -2 * r, 2 * r, 2 * r), paint('#2E86E0'))


def _gear(cv, r):
    for w, c in ((.46, INK), (.28, '#AEB8CC')):
        for i in range(4):
            a = i * math.pi / 4
            cv.drawLine(-.85 * r * math.cos(a), -.85 * r * math.sin(a), .85 * r * math.cos(a), .85 * r * math.sin(a), paint(c, 1, w * r))
        cv.drawCircle(0, 0, .62 * r + (.09 * r if c == INK else 0), paint(c))
    ball(cv, 0, 0, .24 * r, '#5B647C', r * .07)


def _house(cv, r):
    box(cv, -.68 * r, -.15 * r, 1.36 * r, 1.05 * r, '#FFE3B0', .04 * r, r * .09); shape(cv, [(-1.0 * r, -.1 * r), (0, -1.0 * r), (1.0 * r, -.1 * r)], RED, r * .09); box(cv, -.2 * r, .3 * r, .4 * r, .6 * r, '#8A4B2F', .04 * r, r * .06)


def _check(cv, r):
    ball(cv, 0, 0, .92 * r, GREEN, r * .1); cv.drawPath(polyline([(-.45 * r, .03 * r), (-.12 * r, .38 * r), (.5 * r, -.34 * r)]), paint(WHITE, 1, r * .26))


def _cross(cv, r):
    for w, c in ((.56, INK), (.36, RED)):
        cv.drawLine(-.7 * r, -.7 * r, .7 * r, .7 * r, paint(c, 1, w * r)); cv.drawLine(.7 * r, -.7 * r, -.7 * r, .7 * r, paint(c, 1, w * r))


def _drop(cv, r):
    blob(cv, [(0, -1.5 * r), (.75 * r, -.1 * r), (.8 * r, .95 * r), (-.8 * r, .95 * r), (-.75 * r, -.1 * r)], '#7FD6FF', r * .09); cv.drawCircle(-.25 * r, .35 * r, .14 * r, paint(WHITE, .9))


def _flame(cv, r):
    blob(cv, [(0, -1.15 * r), (.35 * r, -.45 * r), (.75 * r, -.45 * r), (.85 * r, .55 * r), (.2 * r, 1.0 * r), (-.55 * r, .95 * r), (-.95 * r, .25 * r), (-.45 * r, -.25 * r)], '#FFE14A', r * .09)
    cv.drawPath(curve([(0, -.2 * r), (.42 * r, .3 * r), (.2 * r, .8 * r), (-.3 * r, .8 * r), (-.42 * r, .25 * r)], True), paint('#FF4B2B'))


def _chat(cv, r):
    bubble(cv, .28 * r, -.38 * r, 1.25 * r, .85 * r, WHITE, 1, r * .09); bubble(cv, -.28 * r, .28 * r, 1.3 * r, .85 * r, '#4FB4FF', -1, r * .09)
    for q in (-.36, 0, .36):
        cv.drawCircle((-.28 + q) * r, .28 * r, .11 * r, paint(WHITE))


def _mail(cv, r):
    box(cv, -1.0 * r, -.68 * r, 2.0 * r, 1.36 * r, WHITE, .1 * r, r * .09); cv.drawPath(polyline([(-.95 * r, -.6 * r), (0, .2 * r), (.95 * r, -.6 * r)]), paint(INK, 1, r * .09))


def _gift(cv, r):
    for q in (-1, 1):
        cv.drawOval(skia.Rect.MakeLTRB(min(0, q * .6 * r), -1.0 * r, max(0, q * .6 * r), -.5 * r), paint(INK, 1, r * .3)); cv.drawOval(skia.Rect.MakeLTRB(min(0, q * .6 * r), -1.0 * r, max(0, q * .6 * r), -.5 * r), paint(YELLOW, 1, r * .13))
    box(cv, -.72 * r, -.2 * r, 1.44 * r, 1.1 * r, RED, .06 * r, r * .09); box(cv, -.88 * r, -.5 * r, 1.76 * r, .4 * r, '#FF6170', .06 * r, r * .09); box(cv, -.14 * r, -.5 * r, .28 * r, 1.4 * r, YELLOW, 0, 0)


def _sign(symbol, fill):
    return lambda cv, r: text(cv, symbol, 0, .75 * r, 2.1 * r, fill, weight='Black', outline=r * .36)


ICONS = dict(brain=_brain, heart=_heart, star=_star, bulb=_bulb, bolt=_bolt, lock=_lock, clock=_clock, coin=_coin, magnifier=_glass, book=_book, phone=_phone, trophy=_trophy, cloud=_cloud, shield=_shield, gear=_gear,
             house=_house, check=_check, cross=_cross, drop=_drop, flame=_flame, chat=_chat, mail=_mail, gift=_gift, question=_sign('?', '#FFE14A'), exclaim=_sign('!', '#FF5A4E'))


def icon(cv, name, x, y, r, angle=0, scale=1.0):
    if name not in ICONS:
        raise ValueError(f'icon {name!r} does not exist. Draw it yourself, or use one of {sorted(ICONS)}')
    if scale > .02:
        with at(cv, x, y, angle, scale):
            ICONS[name](cv, r)


# ------------------------------------------------------------ captions and poster
def caption(cv, words, t, end):
    """Draws what is being said at second t of the film. words: [{text, start, end}]"""
    for i, w in enumerate(words):
        after = words[i + 1]['start'] if i + 1 < len(words) else end
        if w['start'] <= t < (after if after - w['end'] < .2 else w['end'] + .1):
            with at(cv, W / 2, 1600, 0, .86 + .14 * min(1, (t - w['start']) / .08)):
                text(cv, w['text'], 0, 0, 108, weight='Black', outline=26)
            return


BODIES, FACES = rig.BODIES, rig.FACES
LOOKS = {**{f"head: {n or chr(39) * 2}": dict(head=n) for n in ('sprout', 'ears', 'horn', 'curl', 'spikes', '')}, 'glasses=True': dict(glasses=True), 'bow=True': dict(bow=True, head='')}


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, face, look or icon."""
    wash(cv, '#8FD3FF', '#D8F2FF')
    if kind == 'pose':
        floor(cv, 1500, '#6FA8DC'); Guy(BLUE, [(-1, name + ' smile')]).draw(cv, .3, 540, 1500, 1000)
    elif kind == 'face':
        Guy(YELLOW, [(-1, 'stand ' + name)]).draw(cv, .3, 540, 2300, 1900)
    elif kind == 'look':
        Guy(PINK, [(-1, 'stand smile')], **LOOKS[name]).draw(cv, .3, 540, 2300, 1700)
    else:
        icon(cv, name, 540, 960, 380)


# Only drawing: nothing here can read or write a file.
_SKIA = ('Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle').split()
PEOPLE = True  # Guy reports to common.person, so play.py can ask for a person in nearly every scene.
CAST = True  # Many characters: play.py asks for another main person after two scenes at most.
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
__all__ = ('W H INK WHITE BLUE PINK YELLOW ORANGE PURPLE GREEN TEAL RED CREAM COLORS lerp mix seg pop bump grow ease cue at camera clip out box ball shape blob tube glow rays wash floor shadow label tag bubble '
           'confetti burst Guy icon color paint polyline curve rounded font text shade').split()
