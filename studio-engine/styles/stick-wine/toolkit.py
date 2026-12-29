"""Style "stick-wine": white pictogram people without faces on wine red, in a cone of light, drawn with lines, scales and lists.

One of the stick figure styles. What they share is in drawn/stick.py.
"""
import functools
import math
import random
from pathlib import Path
from types import SimpleNamespace

import skia

import common
from common import H, W, at, beat, bump, camera, clip, cue, ease, grow, hit, lerp, mix, pop, seg  # noqa: F401
from draw import color, paint
from shapes import current, lerp2, letters, oval, poly, rrect, shake, smooth  # noqa: F401
from stick import BODIES, ICONS, LOOSE, brain, cone, halo, heart, hop, joints, linear, pose, shapes_of, stance, star

WINE, DEEP, WHITE, DIM, RED = '#4A0533', '#3C0429', '#FFFFFF', '#B99AB0', '#FF4D6D'
FLOOR = 1392  # where people stand
FACES = ()
LEGS = dict(stand=0, wide=15, jump=30)
text, width = letters(Path(__file__).resolve().parent / 'fonts', 'Montserrat')


def _person(cv, t, x, y, size, keys, woman, yaw, lean, squash, walk, legs, fill, cap):
    if legs not in LEGS:
        raise ValueError(f'legs {legs!r} do not exist. Use one of {sorted(LEGS)}')
    side, (arms, _) = 1 if yaw >= 0 else -1, pose(keys, t)
    m, breath = stance(x, y, size / 702, lean, squash), 5 * math.sin(t * 3 + 1)
    cv.save(); cv.concat(m)
    halo(cv, 0, -380, 520, '#FFE9F2', .2 if fill == WHITE else 0)
    for q in (-1, 1):
        up = 40 * max(0, q * math.sin(t * walk)) if walk else 0
        with at(cv, q * 44, -190, -q * LEGS[legs] + (22 * q * math.cos(t * walk) if walk else 0)):
            cv.drawPath(rrect(-32, -20 - up, 64, 192, 14), paint(fill)); cv.drawPath(rrect(-32 - (0 if side > 0 else 40), 144 - up, 104, 46, 23), paint(fill))
    if not walk and not LEGS[legs]:
        cv.drawLine(12 * side, -150, 12 * side, -8, paint(WINE, 1, 8))
    if woman:
        sway = 7 * math.sin(t * 3.6)
        trunk = smooth([(-70, -448 - breath), (70, -448 - breath), (104, -390), (150 + sway, -170), (sway, -160), (-150 + sway, -170), (-104, -390)], True, .09)
    else:
        trunk = smooth([(-84, -448 - breath), (84, -448 - breath), (118, -390), (116, -150), (-116, -150), (-118, -390)], True, .1)
    cv.drawPath(trunk, paint(fill))
    arms = [[(q * 98, -402 - breath)] + [(q * 98 + ax * 1.02, -402 - breath + ay * 1.02) for ax, ay in arm] for q, arm in zip((-1, 1), arms)]
    for arm in arms:
        line = smooth(arm, k=.1)
        cv.drawPath(line, paint(WINE, 1, 72)); cv.drawPath(line, paint(fill, 1, 54))
    hy = -590 - breath * 1.4
    cv.drawCircle(0, hy, 112, paint(fill)); cv.drawCircle(side * 110, hy + 18, 20, paint(fill))  # The nose says where somebody looks.
    if woman:
        w = 10 * math.sin(t * 4)
        cv.drawPath(smooth([(-side * 60, hy - 100), (-side * 150, hy - 110), (-side * (196 + w), hy - 20), (-side * (184 + w), hy + 90), (-side * 150, hy + 30), (-side * 92, hy - 10)], True), paint(fill))
    elif cap:
        cv.drawPath(rrect(-124, hy - 60, 248, 28, 14), paint(WINE)); cv.drawPath(rrect(20 if side > 0 else -160, hy - 70, 140, 26, 13), paint(fill))
    common.person(cv, 0, hy, 112, 702)
    cv.restore()
    return joints(m, (0, hy), arms)


def man(cv, t, x, y, size, keys, yaw=1, lean=0, squash=0, walk=0, legs='stand', fill=WHITE, cap=True):
    """Wears a cap. Returns head, handL and handR as (x, y)."""
    return _person(cv, t, x, y, size, keys, False, yaw, lean, squash, walk, legs, fill, cap)


def woman(cv, t, x, y, size, keys, yaw=1, lean=0, squash=0, walk=0, legs='stand', fill=WHITE):
    """Wears a dress and a ponytail. Returns head, handL and handR as (x, y)."""
    return _person(cv, t, x, y, size, keys, True, yaw, lean, squash, walk, legs, fill, False)


# ------------------------------------------------------------ the place
@functools.lru_cache(None)
def _cloth():
    """The red with fine threads. It is the same in every frame, so it is drawn once."""
    surface = skia.Surface(W + 120, H + 120)
    cv, r = surface.getCanvas(), random.Random(2)
    cv.drawPaint(paint(WINE, 1, shader=linear((0, 0), (0, H), ['#721150', '#5A0B3E', '#3E042A'])))
    for _ in range(3200):
        x, y = r.uniform(-90, W + 120), r.uniform(0, H + 120)
        cv.drawLine(x, y, x + r.uniform(20, 90), y, paint(r.choice(['#FFFFFF', '#000000']), .035, 2))
    # The finished paint is kept: setting a picture as shader copies it, which takes longer than drawing it.
    return paint(WINE, 1, shader=surface.makeImageSnapshot().makeShader(skia.TileMode.kClamp, skia.TileMode.kClamp, skia.SamplingOptions(), skia.Matrix.Translate(-60, -60)))


def cloth(cv, light=540, alpha=.42, width=330, floor=True):
    """The background. light: x of the cone of light from above, or None. width: half of its width at the floor. floor: the dashed line on which people stand."""
    cv.drawPaint(_cloth())
    if light is not None:
        cone(cv, light, 110, width, -30, FLOOR if floor else 2000, '#F3E6D8', alpha)
    if floor:
        if light is not None:
            cv.drawPath(oval(light, FLOOR, width, 30), paint('#FFE9DC', .5, 0, 18))
        for i in range(-2, 32):
            cv.drawLine(i * 37, FLOOR + 2, i * 37 + 20, FLOOR + 2, paint(WHITE, .75, 5))


def line(cv, path, w=8, alpha=1, glow=True):
    """A white line that shines. What people do not wear or hold is drawn with these."""
    if glow:
        cv.drawPath(path, paint(WHITE, .45 * alpha, w * 2, w * 1.3))
    cv.drawPath(path, paint(WHITE, alpha, w))


def solid(cv, path, fill=WHITE):
    """A white shape that shines."""
    cv.drawPath(path, paint(fill, .5, 14, 15)); cv.drawPath(path, paint(fill))


def number(cv, word, n, alpha=1):
    """A large number at the top left with a small word over it, such as TYPE 3. For lists."""
    text(cv, word, 110, 424, 34, WHITE, alpha=alpha, align='left'); text(cv, str(n), 110, 505, 122, WHITE, alpha=alpha, align='left')


def tick(cv, x, y, size, u):
    """A box of a check list. u: 0 empty, 1 ticked."""
    p = rrect(x - size / 2, y - size / 2, size, size, size * .22)
    if u > .05:
        cv.drawPath(p, paint(WHITE))
        with at(cv, x, y, 0, u * size / 72):
            cv.drawPath(poly([(-18, 0), (-4, 16), (22, -16)], False), paint(WINE, 1, 13))
    cv.drawPath(p, paint(WHITE, 1, size * .1))


def icon(cv, name, x, y, r, angle=0, scale=1, line=False, fill=WHITE):
    """line: only its outline. fill=WINE for icons that lie on something white."""
    _, shapes, lines = shapes_of(name)
    if r * scale <= 1:
        return
    with at(cv, x, y, angle, r * scale / 100):
        if line:
            for p in shapes:
                cv.drawPath(p, paint(fill, 1, 9))
        else:
            for p in shapes:
                cv.drawPath(p, paint(fill))
        for p, w in lines:
            cv.drawPath(p, paint(fill if line or name in LOOSE else WHITE if fill != WHITE else WINE, 1, w))


def disc(cv, name, x, y, r, scale=1, on=True):
    """An icon on a shining white disc, or in a thin ring while it is not `on`."""
    if scale <= .02:
        return
    r *= scale
    if on:
        solid(cv, oval(x, y, r, r)); icon(cv, name, x, y, r * .6, fill=WINE)
    else:
        cv.drawPath(oval(x, y, r, r), paint(WHITE, .8, 7)); icon(cv, name, x, y, r * .6, line=True)


def caption(cv, words, t, end):
    """What is being said, on a white strip on top."""
    t += .08  # A scene begins that much before its first word.
    now = current(words, t, 22, 4)
    if not now:
        return
    row = now[0]
    s = ' '.join(w['text'].strip(',.!?:;"') for w in row).upper()
    size = min(62, 62 * 860 / width(s, 62))
    w = width(s, size) + 92
    with at(cv, W / 2, 280, 0, .9 + .1 * pop(t, row[0]['start'], .16)):
        strip = rrect(-w / 2, -56, w, 112, 56)
        cv.drawPath(strip, paint(WINE, 1, 36))  # Red around it, so that it stays a strip in front of a white head.
        solid(cv, strip); text(cv, s, 0, 0, size, WINE)


# ------------------------------------------------------------ poster
LOOKS = ('man()', 'woman()', 'cap=False', 'yaw=-1', "legs='wide'", "legs='jump'", 'icon line=True')


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, look or icon."""
    cloth(cv)
    if kind == 'icon' or 'icon' in name:
        return icon(cv, name if kind == 'icon' else 'brain', 540, 900, 330, line=kind != 'icon')
    more = dict(cap=False) if 'cap' in name else dict(yaw=-1) if 'yaw' in name else dict(legs=name.split("'")[1]) if 'legs' in name else {}
    (woman if name == 'woman()' else man)(cv, .3, 540, FLOOR, 950, [(0, f'{name} {name}' if kind == 'pose' else 'hips cheer')], **more)


# Only drawing: nothing here can read or write a file.
_SKIA = 'Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle'.split()
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
PEOPLE = True
WHITE_CAPTION = True  # play.py measures whether the captions can be read on what is behind them.
BEAT = True  # play.py measures whether the big action of every scene lands on its word.
DARK = 1  # Every scene is wine red; people and lines shine on it.
__all__ = ('W H FLOOR WINE DEEP WHITE DIM RED lerp lerp2 mix seg pop bump hit grow ease shake hop cue beat at camera clip cloth line solid number tick icon disc halo cone linear man woman '
           'brain heart star color paint poly smooth rrect oval text width').split()
