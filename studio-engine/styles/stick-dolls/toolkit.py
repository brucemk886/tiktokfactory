"""Style "stick-dolls": simple figurines without legs on black, glowing icons and big lit letters on top.

One of the stick figure styles. What they share is in drawn/stick.py.
"""
import math
from pathlib import Path
from types import SimpleNamespace

import skia

import common
from common import H, W, at, beat, bump, camera, clip, cue, ease, grow, hit, lerp, mix, pop, seg  # noqa: F401
from draw import color, paint
from shapes import current, lerp2, letters, oval, poly, rrect, shake, smooth  # noqa: F401
from stick import BODIES, FACES, ICONS, LOOSE, brain, cone, face, halo, heart, hop, joints, linear, pose, shapes_of, stance, star

BLACK, NIGHT, WHITE, YELLOW, SKY, MINT, ROSE, RED, VIOLET, ORANGE, GREY = '#04050B', '#141B3E', '#FFFFFF', '#FFE24A', '#5DBBFF', '#7DF0B4', '#FF9DB4', '#FF4D5E', '#C6A5FF', '#FFB36B', '#9AA3C2'
FLOOR = 1430  # where people stand
TOPS = ('tuft', 'cap', '')
_EDGE = '#070A1A'
text, width = letters(Path(__file__).resolve().parent / 'fonts', 'BebasNeue')


def doll(cv, t, x, y, size, fill, keys, yaw=0, lean=0, squash=0, top='', body=None):
    """A figurine of one colour. top: 'tuft', 'cap' or ''. body(cv): paints on its front. Returns head, handL and handR as (x, y)."""
    if top not in TOPS:
        raise ValueError(f'top {top!r} does not exist. Use one of {TOPS}')
    arms, mood = pose(keys, t)
    m, breath = stance(x, y, size / 630, lean, squash), 5 * math.sin(t * 3.2 + 1)
    arms = [[(q * 116, -282 - breath)] + [(q * 116 + ax, -282 - breath + ay) for ax, ay in arm] for q, arm in zip((-1, 1), arms)]

    def limb(points, edge):
        line = smooth(points, k=.13)
        cv.drawPath(line, paint(_EDGE, 1, edge)); cv.drawPath(line, paint(fill, 1, 58))
    cv.save(); cv.concat(m)
    halo(cv, 0, -330, 420, fill, .24)
    for arm in arms:
        limb(arm, 74)
    trunk = skia.Path()
    trunk.moveTo(-150, 0); trunk.lineTo(-150, -190); trunk.cubicTo(-150, -330, -90, -372 - breath, 0, -372 - breath); trunk.cubicTo(90, -372 - breath, 150, -330, 150, -190); trunk.lineTo(150, 0); trunk.close()
    cv.drawPath(trunk, paint(_EDGE, 1, 14)); cv.drawPath(trunk, paint(fill))
    if body:
        with clip(cv, trunk):
            body(cv)
    for arm in arms:
        if abs(arm[2][0]) < 130:  # This one lies in front of the body.
            limb(arm, 72)
    hy = -508 - breath * 1.4
    head = oval(0, hy, 122, 122)
    cv.drawPath(head, paint(_EDGE, 1, 14)); cv.drawPath(head, paint(fill, 1, 10, 14)); cv.drawPath(head, paint(fill))
    if top == 'cap':
        shell = skia.Path(); shell.addArc(skia.Rect.MakeLTRB(-126, hy - 132, 126, hy + 112), 180, 180); shell.close()
        cap = YELLOW if fill != YELLOW else SKY
        cv.drawPath(shell, paint(cap)); cv.drawPath(rrect(20 if yaw < 0 else -190, hy - 22, 170, 24, 12), paint(cap)); cv.drawCircle(0, hy - 132, 14, paint(cap))
    elif top == 'tuft':
        for q in (-26, 0, 26):
            cv.drawPath(smooth([(q * .5, hy - 114), (q * 1.2 + 5 * math.sin(t * 5), hy - 152)]), paint(fill, 1, 16))
    face(cv, mood, yaw * 30, hy + 4, t, _EDGE)
    common.person(cv, 0, hy, 122, 630)
    cv.restore()
    return joints(m, (0, hy), arms)


# ------------------------------------------------------------ the place
def space(cv, light='#1E3FD0', strength=.5, y=960):
    """The black background with one large glow of colour `light`, and the dark hill on which people stand."""
    cv.drawPaint(paint(BLACK)); halo(cv, W / 2, y, 900, light, strength)
    cv.drawPath(oval(W / 2, FLOOR + 40, 900, 170), paint('#1C2550'))
    shade = paint('#0C1022', 1, shader=linear((0, FLOOR - 120), (0, H), ['#10152E', '#05060D']))
    cv.drawPath(oval(W / 2, FLOOR + 48, 900, 170), shade); cv.drawRect(skia.Rect.MakeLTRB(-60, FLOOR + 48, W + 60, H + 60), shade)


def beam(cv, x, top=60, bottom=300, y0=-20, y1=FLOOR, fill=YELLOW, alpha=.35):
    cone(cv, x, top, bottom, y0, y1, fill, alpha)


def rays(cv, x, y, inner, outer, fill, turn=0, n=14):
    """Short strokes of light around a point: something has just happened there. fill: a colour or a list of colours."""
    fills = [fill] if isinstance(fill, str) else fill
    for i in range(n):
        a = i * 2 * math.pi / n + turn
        cv.drawLine(x + inner * math.cos(a), y + inner * math.sin(a), x + outer * math.cos(a), y + outer * math.sin(a), paint(fills[i % len(fills)], .95, 16))


def lit(cv, path, fill, alpha=1, line=0):
    """A flat shape that shines. Every prop is made of these. line: only its outline, that wide."""
    cv.drawPath(path, paint(fill, .55 * alpha, line * 1.7 if line else 12, 15)); cv.drawPath(path, paint(fill, alpha, line))


def panel(cv, x, y, w, h, fill=VIOLET, r=34):
    """A dark screen or board with a shining edge."""
    p = rrect(x, y, w, h, r)
    cv.drawPath(p, paint(fill, .6, 22, 18)); cv.drawPath(p, paint(NIGHT)); cv.drawPath(p, paint(fill, 1, 13))


def cross(cv, x, y, r, u, w=36):
    """A red cross that is drawn while u goes from 0 to 1. Strikes out what is wrong."""
    if u <= 0:
        return
    u, p = min(1, u), skia.Path()
    p.addPath(poly([(x - r, y - r), (x - r + 2 * r * min(1, u * 2), y - r + 2 * r * min(1, u * 2))], False))
    if u > .5:
        p.addPath(poly([(x + r, y - r), (x + r - 2 * r * (u * 2 - 1), y - r + 2 * r * (u * 2 - 1))], False))
    cv.drawPath(p, paint(RED, .7, w * 1.4, 16)); cv.drawPath(p, paint(BLACK, 1, w * 1.5)); cv.drawPath(p, paint(RED, 1, w))


def icon(cv, name, x, y, r, angle=0, scale=1, fill=None, flat=False):
    """flat: without its light, for icons on a figure."""
    usual, shapes, lines = shapes_of(name)
    fill = fill or usual
    if r * scale <= 1:
        return
    with at(cv, x, y, angle, r * scale / 100):
        if not flat:
            for p in shapes:
                cv.drawPath(p, paint(fill, .5, 10, 14))
        for p in shapes:
            cv.drawPath(p, paint(fill))
        for p, w in lines:
            cv.drawPath(p, paint(fill if name in LOOSE else '#10142C', 1, w))


def caption_shade(cv):
    """Darkness behind the captions. play.py draws it only in scenes with something bright there."""
    cv.drawRect(skia.Rect.MakeWH(W, 620), paint('#000000', 1, shader=linear((0, 0), (0, 620), ['#050506'] * 5, [.94, .92, .9, .88, 0])))


def caption(cv, words, t, end):
    """What is being said, in large lit letters on top. The spoken word is yellow, what comes next is faint. A line of one short word is larger."""
    t += .08  # A scene begins that much before its first word.
    now = current(words, t, 20, 4)
    if not now:
        return
    line, spoken = now
    said = [w['text'].strip(',.!?:;"').upper() for w in line]
    rows, size, gap = [[0]], 176, .24
    if len(said) == 1 and len(said[0]) <= 4:
        size = 270
    for i in range(1, len(said)):
        if width(' '.join(said[k] for k in [*rows[-1], i]), size) > 940:
            rows.append([])
        rows[-1].append(i)
    y = 330 if len(rows) == 1 else 290
    for row in rows:
        s = min(size, size * 960 / max(1, width(' '.join(said[k] for k in row), size)))
        x = W / 2 - (sum(width(said[k], s) for k in row) + gap * s * (len(row) - 1)) / 2
        for k in row:
            w = width(said[k], s)
            with at(cv, x + w / 2, y, 0, 1 + .12 * bump(t, line[k]['start'], .2)):
                if k > spoken:
                    text(cv, said[k], 0, 0, s, WHITE, alpha=.25)
                else:
                    text(cv, said[k], 0, 0, s, YELLOW if k == spoken else WHITE, glow=16)
            x += w + gap * s
        y += size * .93


# ------------------------------------------------------------ poster
LOOKS = tuple(f"top='{n}'" for n in TOPS)


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, face, look or icon."""
    space(cv)
    if kind == 'icon':
        icon(cv, name, W / 2, 900, 330)
    elif kind == 'face':
        doll(cv, .3, W / 2, 2300, 1800, WHITE, [(0, 'down down ' + name)], top='tuft')
    else:
        doll(cv, .3, W / 2, FLOOR, 900, WHITE if 'cap' not in name else SKY, [(0, f'{name} {name} calm' if kind == 'pose' else 'hips cheer joy')], top='tuft' if kind == 'pose' else name.split("'")[1])


# Only drawing: nothing here can read or write a file.
_SKIA = 'Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle'.split()
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
PEOPLE = True
WHITE_CAPTION = True  # play.py measures whether the captions can be read on what is behind them.
BEAT = True  # play.py measures whether the big action of every scene lands on its word.
DARK = 1  # The background is black in every scene; people, icons and letters shine on it.
__all__ = ('W H FLOOR BLACK NIGHT WHITE YELLOW SKY MINT ROSE RED VIOLET ORANGE GREY lerp lerp2 mix seg pop bump hit grow ease shake hop cue beat at camera clip space beam rays lit panel cross icon halo cone linear doll '
           'brain heart star color paint poly smooth rrect oval text width').split()
