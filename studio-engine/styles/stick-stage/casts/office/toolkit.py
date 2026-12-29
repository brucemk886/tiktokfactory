"""Cast "office" of stick-stage: two people in dark suits with lit edges, at night in a city of glass, in cold neon light.

What it shares with the other casts comes from ../../toolkit.py, which play.py offers as `stage`.
"""
import math
import random
from types import SimpleNamespace  # noqa: F401

import skia

import common
from stage import *  # noqa: F401,F403
from stage import LEGS as _LEGS, W, H, at, bump, clip, color, cone, face, font, halo, joints, linear, mix, oval, paint, poly, pop, pose, rrect, shapes_of, smooth, stance

INK, SUIT, SKIN, CYAN, MAGENTA, VIOLET, ICE, STEEL = '#04060E', '#111A33', '#EAF4FF', '#27E1FF', '#FF2E93', '#7B5CFF', '#BFE9FF', '#5E719B'
FLOOR = 1290
LEGS = {name: tuple(tuple((x * 1.1, y * 1.32) for x, y in leg) for leg in legs) for name, legs in _LEGS.items()}


def _person(cv, t, x, y, size, keys, woman, yaw, lean, squash, walk, legs, edge, suit, skin):
    if legs not in LEGS:
        raise ValueError(f'legs {legs!r} do not exist. Use one of {sorted(LEGS)}')
    arms, mood = pose(keys, t)
    m, breath, feet = stance(x, y, size / 770, lean, squash), 5 * math.sin(t * 3.1 + 1), LEGS[legs]
    if walk:
        a, c = math.sin(t * walk), math.cos(t * walk)
        feet = ((-30 + 70 * a, -170), (-20 + 135 * a, -24 - 50 * max(0, c))), ((30 - 70 * a, -170), (20 - 135 * a, -24 - 50 * max(0, -c)))

    def limb(points, w, fill):
        path = smooth(points, k=.08)
        cv.drawPath(path, paint(edge, 1, w + 14)); cv.drawPath(path, paint(fill, 1, w))
    cv.save(); cv.concat(m)
    halo(cv, 0, -420, 430, edge, .26)
    for knee, foot in feet:
        limb([(0, -345), knee, foot], 40, skin if woman else suit)
        toe = 34 if yaw >= 0 else -34
        cv.drawPath(poly([(foot[0], foot[1] + 8), (foot[0] + toe, foot[1] + 14)], False), paint(edge, 1, 40)); cv.drawPath(poly([(foot[0], foot[1] + 8), (foot[0] + toe, foot[1] + 14)], False), paint(INK, 1, 27))
    arms = [[(q * 74, -540 - breath)] + [(q * 74 + ax * 1.06, -540 - breath + ay * 1.12) for ax, ay in arm] for q, arm in zip((-1, 1), arms)]
    behind = [arm for arm in arms if abs(arm[2][0]) >= 90]
    for arm in behind:
        limb(arm, 42, suit)
    if woman:
        coat = smooth([(-82, -572 - breath), (82, -572 - breath), (70, -440), (54, -400), (88, -250), (-88, -250), (-54, -400), (-70, -440)], True, .07)
    else:
        coat = smooth([(-108, -570 - breath), (108, -570 - breath), (92, -420), (80, -290), (-80, -290), (-92, -420)], True, .06)
    cv.drawPath(coat, paint(edge, 1, 16)); cv.drawPath(coat, paint(suit))
    shift = yaw * 20
    cv.drawPath(poly([(shift - 42, -574 - breath), (shift + 42, -574 - breath), (shift, -430)]), paint(SKIN))
    if woman:
        cv.drawCircle(shift, -505, 13, paint(MAGENTA))
    else:
        cv.drawPath(poly([(shift - 15, -574 - breath), (shift + 15, -574 - breath), (shift + 9, -540), (shift + 19, -440), (shift, -408), (shift - 19, -440), (shift - 9, -540)]), paint(MAGENTA))
    for arm in arms:
        if arm not in behind:
            limb(arm, 42, suit)
        cv.drawCircle(*arm[2], 27, paint(skin))
    hx, hy = yaw * 12, -668 - breath * 1.3
    head = oval(hx, hy, 86, 100)
    if woman:  # a straight bob
        bob = smooth([(hx - 60, hy - 112), (hx + 60, hy - 112), (hx + 116, hy - 40), (hx + 122, hy + 92), (hx - 122, hy + 92), (hx - 116, hy - 40)], True, .11)
        cv.drawPath(bob, paint(edge, 1, 15)); cv.drawPath(bob, paint(suit))
    cv.drawPath(head, paint(edge if not woman else INK, 1, 13)); cv.drawPath(head, paint(skin))
    if woman:
        cv.save(); cv.clipPath(head, True)
        cv.drawPath(poly([(hx - 130, hy - 130), (hx + 130, hy - 130), (hx + 130, hy - 40), (hx + 20, hy - 58), (hx - 130, hy - 34)]), paint(suit)); cv.restore()
    else:  # slicked back
        side = 1 if yaw >= 0 else -1
        hair = smooth([(hx + side * 82, hy - 40), (hx + side * 78, hy - 92), (hx + side * 20, hy - 132), (hx - side * 62, hy - 118), (hx - side * 100, hy - 60), (hx - side * 92, hy + 18), (hx - side * 70, hy - 30), (hx - side * 10, hy - 72)], True, .12)
        cv.drawPath(hair, paint(edge, 1, 13)); cv.drawPath(hair, paint(suit))
    with at(cv, hx + yaw * 26, hy + 12, 0, .82):
        face(cv, mood, 0, 0, t, INK)
    common.person(cv, hx, hy, 86, 770)
    cv.restore()
    return joints(m, (hx, hy), arms)


def man(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', edge=CYAN, suit=SUIT, skin=SKIN):
    """A dark suit with a lit edge, a tie, slicked hair."""
    return _person(cv, t, x, y, size, keys, False, yaw, lean, squash, walk, legs, edge, suit, skin)


def woman(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', edge=MAGENTA, suit='#2A1030', skin=SKIN):
    """A blazer with a lit edge, a straight bob."""
    return _person(cv, t, x, y, size, keys, True, yaw, lean, squash, walk, legs, edge, suit, skin)


# ------------------------------------------------------------ the city
def city(cv, sky='#101B5C', glow='#2C49FF', seed=4, y=FLOOR, near=True):
    """Always first: the night sky over a skyline of lit offices."""
    cv.drawPaint(paint(INK, 1, shader=linear((0, 0), (0, y), ['#050716', sky, mix(sky, glow, .55)])))
    halo(cv, 540, y - 60, 900, glow, .55)
    cv.drawRect(skia.Rect.MakeLTRB(0, y, W, H), paint(INK))
    r = random.Random(seed)
    for layer, (fill, lit, low, high) in enumerate((('#141F4F', .22, 420, 860), ('#080D24', .8, 220, 620)) if near else (('#141F4F', .3, 300, 700),)):
        x = -40
        for _ in range(16):
            w, h = r.randrange(90, 190), r.randrange(low, high)
            cv.drawRect(skia.Rect.MakeXYWH(x, y - h, w, h + 40), paint(fill))
            for i in range(int(w // 34)):
                for k in range(int(h // 44)):
                    if r.random() < .34:
                        cv.drawRect(skia.Rect.MakeXYWH(x + 14 + i * 32, y - h + 18 + k * 44, 16, 22), paint(r.choice([CYAN, ICE, VIOLET, MAGENTA]), lit * r.uniform(.5, 1)))
            x += w + 6


def street(cv, y=FLOOR, left=CYAN, right=MAGENTA):
    """A wet floor that carries the light of the signs."""
    cv.drawRect(skia.Rect.MakeLTRB(0, y, W, H), paint(INK, 1, shader=linear((0, y), (0, H), ['#0C1436', '#05070F', '#030409'])))
    for x, fill in ((230, left), (850, right)):
        cv.drawPath(oval(x, y + 130, 260, 150), paint(fill, .34, 0, 60))
    for i in range(9):
        cv.drawLine(540 + (i - 4) * 90, y, 540 + (i - 4) * 340, H, paint(CYAN, .13, 4))
    cv.drawLine(0, y, W, y, paint(CYAN, .5, 14, 9)); cv.drawLine(0, y, W, y, paint(ICE, .9, 4))


def glass(cv, path, fill=CYAN, alpha=.16, line=9):
    """A prop of glass and light: panes, screens, holograms."""
    cv.drawPath(path, paint(fill, .6, line * 2.2, 14)); cv.drawPath(path, paint(fill, alpha)); cv.drawPath(path, paint(mix(fill, '#FFFFFF', .45), 1, line))


def solid(cv, path, fill, edge=CYAN, line=9):
    """A dark or bright solid prop with a lit edge."""
    cv.drawPath(path, paint(edge, .5, line * 2.4, 12)); cv.drawPath(path, paint(fill)); cv.drawPath(path, paint(edge, 1, line))


def icon(cv, name, x, y, r, angle=0, scale=1, fill=CYAN):
    _, shapes, lines = shapes_of(name)
    if r * scale > 1:
        with at(cv, x, y, angle, r * scale / 100):
            for p in shapes:
                cv.drawPath(p, paint(fill, .6, 16, 14)); cv.drawPath(p, paint(fill))
            for p, w in lines:
                cv.drawPath(p, paint(INK if name not in ('scales', 'mountain') else fill, 1, w))


def caption(cv, words, t, end):
    """Two words at a time, slanted, at the left edge; the spoken one lies on a magenta plate."""
    t += .08
    pairs = [words[i:i + 2] for i in range(0, len(words), 2)]
    said = [p for p in pairs if p[0]['start'] <= t]
    if not said or t > said[-1][-1]['end'] + .35:
        return
    for i, w in enumerate(said[-1]):
        s = w['text'].strip(',.!?:;"').upper()
        f = font(min(124, 124 * 860 / max(1, font(124, 'Black').measureText(s))), 'Black')
        now = w['start'] <= t and (i == 1 or t < said[-1][-1]['start'] or len(said[-1]) == 1)
        cv.save(); cv.translate(84, 1500 + 140 * i); cv.skew(-.16, 0)
        if now:
            cv.drawRect(skia.Rect.MakeXYWH(-24, -106, f.measureText(s) + 54, 130), paint(MAGENTA, .55, 0, 18)); cv.drawRect(skia.Rect.MakeXYWH(-24, -106, f.measureText(s) + 54, 130), paint(MAGENTA))
        if now or w['start'] <= t:
            cv.drawString(s, 0, 0, f, paint(INK, 1, 14)) if not now else None
            cv.drawString(s, 0, 0, f, paint('#FFFFFF'))
        else:
            cv.drawString(s, 0, 0, f, paint(INK, 1, 14)); cv.drawString(s, 0, 0, f, paint(STEEL))
        cv.restore()
