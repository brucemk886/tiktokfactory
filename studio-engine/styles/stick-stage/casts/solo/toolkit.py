"""Cast "solo" of stick-stage: one thin chalk figure with a red scarf and a fat white cat on a blackboard. Only what matters is red.

What it shares with the other casts comes from ../../toolkit.py, which play.py offers as `stage`.
"""
import functools
import math
import random
from pathlib import Path

import skia

import common
from shapes import letters
from stage import *  # noqa: F401,F403
from stage import LEGS, W, H, at, bump, clip, cone, face, grow, halo, joints, linear, mix, oval, paint, poly, pop, pose, rrect, shapes_of, smooth, stance

BOARD, CHALK, GREY, RED = '#101213', '#F4F3EC', '#7E8584', '#FF2F3F'
FLOOR = 1400
text, width = letters(Path(__file__).resolve().parent / 'fonts', 'PermanentMarker')


def hero(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', fill=CHALK, scarf=RED):
    """A line for a body, a large hollow head, a red scarf that flies behind him."""
    if legs not in LEGS:
        raise ValueError(f'legs {legs!r} do not exist. Use one of {sorted(LEGS)}')
    arms, mood = pose(keys, t)
    m, breath, feet = stance(x, y, size / 700, lean, squash), 5 * math.sin(t * 3.3 + 1), LEGS[legs]
    if walk:
        a, c = math.sin(t * walk), math.cos(t * walk)
        feet = ((-30 + 50 * a, -130), (-20 + 110 * a, -10 - 46 * max(0, c))), ((30 - 50 * a, -130), (20 - 110 * a, -10 - 46 * max(0, -c)))
    cv.save(); cv.concat(m)
    for knee, foot in feet:
        toe = 34 if yaw >= 0 else -34
        cv.drawPath(smooth([(0, -230), knee, (foot[0], foot[1] + 12)], k=.1), paint(fill, 1, 21)); cv.drawLine(foot[0], foot[1] + 12, foot[0] + toe, foot[1] + 12, paint(fill, 1, 21))
    cv.drawLine(0, -230, 0, -400 - breath, paint(fill, 1, 21))
    arms = [[(0, -372 - breath)] + [(ax * 1.1, -372 - breath + ay) for ax, ay in arm] for arm in arms]
    for arm in arms:
        cv.drawPath(smooth(arm, k=.1), paint(fill, 1, 21)); cv.drawCircle(*arm[2], 19, paint(fill))
    hx, hy = yaw * 16, -545 - breath
    side, wave = -1 if yaw >= 0 else 1, 14 * math.sin(t * 5)
    tail = smooth([(side * 20, -418), (side * 120, -440 + wave), (side * 214, -396 - wave), (side * 236, -336 - wave), (side * 130, -372 + wave), (side * 20, -374)], True, .14)
    cv.drawPath(tail, paint(scarf))
    head = oval(hx, hy, 142, 136)
    cv.drawPath(head, paint(BOARD)); cv.drawPath(head, paint(fill, 1, 19))
    cv.drawPath(smooth([(-76, -416), (0, -388), (76, -416)]), paint(scarf, 1, 46))
    with at(cv, hx + yaw * 38, hy + 4, 0, 1.12):
        face(cv, mood, 0, 0, t, fill)
    common.person(cv, hx, hy, 142, 700)
    cv.restore()
    return joints(m, (hx, hy), arms)


def cat(cv, t, x, y, size, mood='calm', yaw=1, lean=0, squash=0, pose='sit', fill=CHALK):
    """A fat white cat. mood: a face. pose: sit, paw (one paw forward) or stretch (up on its hind legs). Returns head and paw."""
    if pose not in ('sit', 'paw', 'stretch'):
        raise ValueError(f"pose {pose!r} does not exist. Use one of ('sit', 'paw', 'stretch')")
    side = 1 if yaw >= 0 else -1
    m, tall = stance(x, y, size / 400, lean, squash), 70 if pose == 'stretch' else 0
    cv.save(); cv.concat(m)
    wag = 26 * math.sin(t * 3)
    cv.drawPath(smooth([(-side * 90, -40), (-side * 190, -50), (-side * 214, -140 + wag), (-side * 170, -200 + wag)]), paint(fill, 1, 44))
    body = smooth([(-120, -6), (-138, -120), (-82, -236 - tall), (82, -236 - tall), (138, -120), (120, -6)], True, .15)
    cv.drawPath(body, paint(BOARD, 1, 18)); cv.drawPath(body, paint(fill))
    paw = {'sit': (side * 46, -14), 'paw': (side * 214, -150), 'stretch': (side * 190, -330)}[pose]
    if pose != 'sit':
        arm = smooth([(side * 70, -170 - tall), (side * 150, -170 - tall * .8), paw])
        cv.drawPath(arm, paint(BOARD, 1, 72)); cv.drawPath(arm, paint(fill, 1, 54))
    for q in (-1, 1):
        cv.drawPath(oval(q * 52, -12, 44, 24), paint(BOARD, 1, 8)); cv.drawPath(oval(q * 52, -12, 44, 24), paint(fill))
    hx, hy = side * 10, -292 - tall
    head = smooth([(hx - 128, hy + 16), (hx - 128, hy - 66), (hx - 112, hy - 148), (hx - 50, hy - 100), (hx + 50, hy - 100), (hx + 112, hy - 148), (hx + 128, hy - 66), (hx + 128, hy + 16), (hx + 70, hy + 84), (hx - 70, hy + 84)], True, .11)
    cv.drawPath(head, paint(BOARD, 1, 18)); cv.drawPath(head, paint(fill))
    with at(cv, hx + side * 18, hy, 0, .95):
        face(cv, mood, 0, 0, t, BOARD)
    for q in (-1, 1):
        for k in (-1, 1):
            cv.drawLine(hx + q * 92, hy + 30 + k * 10, hx + q * 166, hy + 30 + k * 26, paint(fill, 1, 6))
    common.person(cv, hx, hy, 104, 400)
    cv.restore()
    spots = [m.mapXY(*q) for q in ((hx, hy), paw)]
    return dict(head=(spots[0].x(), spots[0].y()), paw=(spots[1].x(), spots[1].y()))


# ------------------------------------------------------------ the blackboard
@functools.lru_cache(None)
def _slate():
    surface = skia.Surface(W, H)
    cv, r = surface.getCanvas(), random.Random(5)
    cv.drawPaint(paint(BOARD))
    halo(cv, 540, 820, 1050, '#3A4242', .55)
    for _ in range(26):  # where something has been wiped off
        x, y = r.uniform(-100, 1000), r.uniform(200, 1800)
        cv.drawPath(smooth([(x, y), (x + r.uniform(80, 260), y + r.uniform(-60, 60)), (x + r.uniform(280, 480), y + r.uniform(-50, 50))]), paint(CHALK, .022, r.uniform(60, 150), 16))
    for _ in range(900):
        cv.drawCircle(r.uniform(0, W), r.uniform(0, H), r.uniform(.8, 2.4), paint(CHALK, r.uniform(.05, .25)))
    return surface.makeImageSnapshot()


def board(cv, floor=True, y=FLOOR):
    """Always first: the blackboard, with one chalk line as the floor."""
    cv.drawPaint(paint(BOARD, 1, shader=_slate().makeShader(skia.TileMode.kClamp, skia.TileMode.kClamp, skia.SamplingOptions())))
    if floor:
        chalk(cv, smooth([(60, y + 8), (300, y + 4), (620, y + 11), (1020, y + 5)]), 10)


def chalk(cv, path, w=11, fill=CHALK, alpha=1):
    """A line of chalk: rough at its edges."""
    p = paint(fill, .35 * alpha, w + 7)
    p.setPathEffect(skia.DiscretePathEffect.Make(9, 5))
    cv.drawPath(path, p)
    p = paint(fill, alpha, w)
    p.setPathEffect(skia.DiscretePathEffect.Make(16, 2.2))
    cv.drawPath(path, p)


def filled(cv, path, fill=CHALK):
    """A solid shape of chalk."""
    cv.drawPath(path, paint(BOARD, 1, 16)); cv.drawPath(path, paint(fill)); chalk(cv, path, 6, fill)


def ring(cv, x, y, rx, ry, u=1):
    """The teacher's red circle around what matters, drawn while u goes from 0 to 1."""
    if u > 0:
        n = max(2, int(34 * u))
        chalk(cv, smooth([(x + rx * (1 + .012 * i / 6) * math.cos(-2 + i * 2.25 * math.pi / 34), y + ry * (1 + .014 * i / 6) * math.sin(-2 + i * 2.25 * math.pi / 34)) for i in range(n + 1)]), 15, RED)


def icon(cv, name, x, y, r, angle=0, scale=1, fill=CHALK):
    _, shapes, lines = shapes_of(name)
    if r * scale > 1:
        with at(cv, x, y, angle, r * scale / 100):
            for p in shapes:
                cv.drawPath(p, paint(fill))
            for p, w in lines:
                cv.drawPath(p, paint(BOARD if name not in ('scales', 'mountain') else fill, 1, w))


def caption(cv, words, t, end):
    """Up to four words in chalk letters on top; the word that is spoken is red and underlined."""
    t += .08
    from shapes import current
    now = current(words, t, 20, 4)
    if not now:
        return
    row, spoken = now
    said = [w['text'].strip(',.!?:;"') for w in row]
    size = min(112, 112 * 930 / width(' '.join(said), 112))
    x = W / 2 - width(' '.join(said), size) / 2
    for i, s in enumerate(said):
        text(cv, s, x, 290, size, RED if i == spoken else CHALK, alpha=1 if i <= spoken else .3, align='left')
        if i == spoken:
            chalk(cv, smooth([(x - 6, 372), (x + width(s, size) / 2, 364), (x + width(s, size) + 8, 374)]), 13, RED)
        x += width(s + ' ', size)
