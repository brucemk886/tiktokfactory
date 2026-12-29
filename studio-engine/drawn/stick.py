"""What the stick figure styles share: poses, faces, light and icons. Each style draws its own people, places and words with them.

A person gets keys, [(second, 'left right face')]: one word for each arm and one for the face, held until the next key.
"""
import math

import skia

from common import at, grow, lerp, pop
from draw import color, paint
from shapes import oval, poly, rrect, smooth

# Elbow and hand of the right arm, measured from the shoulder; the left arm mirrors them.
ARMS = dict(down=((28, 95), (34, 185)), up=((58, -130), (34, -268)), cheer=((92, -52), (130, -150)), out=((95, 8), (186, -14)), hips=((98, 52), (26, 112)), chest=((84, 72), (-14, 58)),
            head=((104, -24), (66, -128)), press=((112, -190), (124, -372)), carry=((96, 58), (100, -34)), back=((40, 90), (80, 172)), shrug=((92, 56), (166, 6)), hold=((62, 88), (-34, 104)), low=((52, 88), (110, 160)))
# These point to one side of the picture, whichever arm it is.
SIDES = dict(toR=((92, 24), (182, -10)), toL=((-92, 24), (-182, -10)), upR=((86, -46), (150, -128)), upL=((-86, -46), (-150, -128)), lowR=((78, 66), (160, 92)), lowL=((-78, 66), (-160, 92)),
             pushR=((70, 40), (160, 30)), pushL=((-70, 40), (-160, 30)))
BODIES = (*ARMS, *SIDES)
FACES = ('joy', 'calm', 'smug', 'sad', 'cry', 'shock', 'strain', 'angry', 'sleep')


def _arm(name, side):
    if name in SIDES:
        return SIDES[name]
    if name not in ARMS:
        raise ValueError(f'arm {name!r} does not exist. Use one of {sorted(BODIES)}')
    return tuple((side * x, y) for x, y in ARMS[name])


def pose(keys, t):
    """Both arms at second t as [elbow, hand] from the shoulder, and the face."""
    i = max(k for k, key in enumerate(keys) if k == 0 or key[0] <= t)
    words, before = keys[i][1].split(), keys[max(0, i - 1)][1].split()
    for each in (words, before):
        if len(each) < 2:
            raise ValueError(f'a key needs two arms and a face, for example (0, "hips up joy"), not {" ".join(each)!r}')
    u, arms = 1 if i == 0 else pop(t, keys[i][0], .22), []
    for n, side in ((0, -1), (1, 1)):
        a, b = _arm(before[n], side), _arm(words[n], side)
        arms.append([tuple(lerp(a[k][j], b[k][j], u) + (5 * math.sin(t * 5 + n * 2 + k) if k else 0) for j in (0, 1)) for k in (0, 1)])
    return arms, words[2] if len(words) > 2 else 'calm'


def face(cv, name, x, y, t, ink, cheeks=False):
    """Eyes, brows and mouth around (x, y), for a head with a radius of about 110."""
    if name not in FACES:
        raise ValueError(f'face {name!r} does not exist. Use one of {FACES}')
    pen, blink = lambda w: paint(ink, 1, w), (t * .37 + .5) % 1 < .035  # Never in the first second after a cut, where it looks like a flicker.
    for q in (-1, 1):
        ex = x + q * 42
        if name in ('joy', 'sleep'):
            up = 1 if name == 'joy' else -1
            cv.drawPath(smooth([(ex - 20, y - 8 + 10 * up), (ex, y - 8 - 12 * up), (ex + 20, y - 8 + 10 * up)]), pen(12))
            if name == 'joy' and cheeks:
                cv.drawPath(oval(x + q * 72, y + 32, 18, 10), paint('#FF8FA3', .8))
        elif name == 'strain':
            cv.drawPath(smooth([(ex - q * 20, y - 18), (ex + q * 14, y - 4), (ex - q * 20, y + 10)]), pen(12))
        else:
            cv.drawPath(oval(ex, y - 4, 12, 2 if blink else 19 if name == 'shock' else 15), paint(ink))
            if name in ('sad', 'cry', 'shock'):
                cv.drawPath(smooth([(x + q * 64, y - 38), (x + q * 24, y - 56)]), pen(11))
            elif name == 'smug':
                cv.drawPath(smooth([(x + q * 22, y - 36), (x + q * 64, y - 46)]), pen(11))
            elif name == 'angry':
                cv.drawPath(smooth([(x + q * 16, y - 28), (x + q * 66, y - 54)]), pen(13))
            if name == 'cry':
                v = (t * 1.6 + .5 * q) % 1
                cv.drawPath(oval(ex + q * 8, y + 18 + 60 * v, 8, 12), paint('#6CC8FF', 1 - v * .6))
    if name == 'joy':
        cv.drawPath(smooth([(x - 34, y + 30), (x, y + 36), (x + 34, y + 30), (x + 20, y + 62), (x, y + 70), (x - 20, y + 62)], True), paint(ink))
    elif name == 'shock':
        cv.drawPath(oval(x, y + 52, 16, 22 + 3 * math.sin(t * 9)), paint(ink))
    elif name in ('sad', 'cry', 'angry'):
        cv.drawPath(smooth([(x - 26, y + 58), (x, y + 42), (x + 26, y + 58)]), pen(12))
    elif name == 'strain':
        cv.drawPath(smooth([(x - 30, y + 48), (x - 14, y + 40), (x, y + 50), (x + 14, y + 40), (x + 30, y + 48)]), pen(11))
    elif name == 'smug':
        cv.drawPath(smooth([(x - 20, y + 44), (x + 8, y + 52), (x + 36, y + 32)]), pen(12))
    else:
        cv.drawPath(smooth([(x - 26, y + 40), (x, y + 52), (x + 26, y + 40)]), pen(12))


def stance(x, y, scale, lean, squash):
    """The matrix of a person who stands at (x, y)."""
    m = skia.Matrix()
    m.setTranslate(x, y); m.preRotate(lean); m.preScale(scale * (1 + squash * .6), scale * (1 - squash))
    return m


def joints(m, head, arms):
    """What people return: the head and the hands in the coordinates of the scene."""
    spots = [m.mapXY(*q) for q in (head, arms[0][-1], arms[1][-1])]
    return dict(zip(('head', 'handL', 'handR'), [(q.x(), q.y()) for q in spots]))


# ------------------------------------------------------------ light
def linear(a, b, fills, alphas=None):
    return skia.GradientShader.MakeLinear([a, b], [color(c, alphas[i] if alphas else 1) for i, c in enumerate(fills)])


def halo(cv, x, y, r, fill, alpha=.5):
    """A soft round light."""
    if r > 0:
        shader = skia.GradientShader.MakeRadial((x, y), r, [color(fill, a) for a in (alpha, alpha * .35, 0)])
        cv.drawCircle(x, y, r, paint(fill, 1, shader=shader))


def cone(cv, x, top, bottom, y0, y1, fill, alpha, shift=0):
    """A beam from (x, y0) to (x + shift, y1). top and bottom: its half widths."""
    cv.drawPath(poly([(x - top, y0), (x + top, y0), (x + bottom + shift, y1), (x - bottom + shift, y1)]), paint(fill, 1, 0, 16, linear((0, y0), (0, y1), [fill, fill], [alpha, alpha * .25])))


# ------------------------------------------------------------ icons: solid shapes and the lines on them, about 200 wide around the origin
def _join(*paths):
    out = paths[0]
    for p in paths[1:]:
        out = skia.Op(out, p, skia.PathOp.kUnion_PathOp) or out
    return out


def _less(a, *paths):
    for p in paths:
        a = skia.Op(a, p, skia.PathOp.kDifference_PathOp) or a
    return a


def heart(x, y, r):
    p = skia.Path()
    p.moveTo(x, y + .95 * r); p.cubicTo(x - 1.5 * r, y - .1 * r, x - .85 * r, y - 1.15 * r, x, y - .4 * r); p.cubicTo(x + .85 * r, y - 1.15 * r, x + 1.5 * r, y - .1 * r, x, y + .95 * r)
    return p


def brain(s=1):
    """The outline of a brain and its folds, 300 wide at s=1."""
    shape = [(-150, 10), (-140, -50), (-100, -92), (-50, -108), (-5, -118), (50, -112), (105, -84), (142, -40), (152, 14), (128, 58), (84, 72), (64, 104), (22, 100), (6, 72), (-40, 78), (-90, 76), (-134, 54)]
    folds = [[(-118, -40), (-84, -22), (-92, 14), (-58, 30)], [(-52, -96), (-36, -56), (-62, -30), (-30, 0), (-8, -14)], [(8, -112), (20, -70), (-2, -44)], [(70, -98), (56, -58), (88, -38), (74, -6)],
             [(20, -10), (44, -28), (60, 14), (100, 14)], [(-20, 40), (20, 34), (44, 52)], [(112, -30), (126, -4)], [(-120, 40), (-88, 48)]]
    return smooth([(x * s, y * s) for x, y in shape], True), [smooth([(x * s, y * s) for x, y in q]) for q in folds]


def star(r, inner=.45, n=5):
    return poly([((r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / n - math.pi / 2), (r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / n - math.pi / 2)) for i in range(2 * n)])


def _arc(x, y, rx, ry, start, sweep, close=False):
    p = skia.Path()
    p.addArc(skia.Rect.MakeLTRB(x - rx, y - ry, x + rx, y + ry), start, sweep)
    if close:
        p.close()
    return p


def _line(*points):
    return poly(points, False)


def _chip():
    pins = [r for i in (-1, 0, 1) for r in (rrect(i * 42 - 8, -98, 16, 32, 6), rrect(i * 42 - 8, 66, 16, 32, 6), rrect(-98, i * 42 - 8, 32, 16, 6), rrect(66, i * 42 - 8, 32, 16, 6))]
    return [rrect(-68, -68, 136, 136, 20), *pins], [(rrect(-34, -34, 68, 68, 10), 9)]


def _scales():
    bowls = [_arc(q * 82, 7, 40, 37, 0, 180, True) for q in (-1, 1)]
    return [rrect(-46, 80, 92, 18, 8), rrect(-7, -84, 14, 170, 6), rrect(-92, -76, 184, 14, 7), *bowls], [(_line((q * 82 - 36, 6), (q * 82, -68), (q * 82 + 36, 6)), 7) for q in (-1, 1)]


def _gear():
    teeth = []
    for i in range(4):
        m = skia.Matrix(); m.setRotate(i * 45)
        bar = rrect(-20, -100, 40, 200, 8); bar.transform(m); teeth.append(bar)
    return [_join(oval(0, 0, 74, 74), *teeth)], [(oval(0, 0, 28, 28), 12)]


# name: (usual colour, its solid shapes and [(line, width)] on them). Lines in LOOSE lie beside the shapes and get their colour.
_ICONS = dict(
    brain=('#FF8FB0', lambda: ([brain(.72)[0]], [(q, 8) for q in brain(.72)[1]])),
    heart=('#FF3B5C', lambda: ([heart(0, 8, 92)], [])),
    broken=('#FF3B5C', lambda: ([heart(0, 8, 92)], [(_line((6, -34), (-20, 4), (18, 30), (-6, 92)), 12)])),
    chat=('#4DB8FF', lambda: ([_join(rrect(-100, -80, 200, 132, 40), poly([(-52, 40), (6, 40), (-56, 96)]))], [(oval(q * 46, -14, 7, 7), 14) for q in (-1, 0, 1)])),
    mountain=('#58D68D', lambda: ([poly([(-108, 84), (-22, -50), (20, 8), (46, -24), (108, 84)]), poly([(-22, -112), (46, -92), (-22, -70)])], [(_line((-22, -50), (-22, -112)), 9)])),
    scales=('#FFCB45', _scales),
    dumbbell=('#FF8A3D', lambda: ([rrect(-84, -11, 168, 22, 8), rrect(-84, -62, 34, 124, 12), rrect(50, -62, 34, 124, 12), rrect(-112, -38, 28, 76, 10), rrect(84, -38, 28, 76, 10)], [])),
    chip=('#A98BFF', _chip),
    star=('#FFD66B', lambda: ([star(104)], [])),
    bulb=('#FFE24A', lambda: ([oval(0, -28, 72, 72), rrect(-32, 40, 64, 58, 14)], [(_line((-24, -22), (-10, 6), (10, 6), (24, -22)), 9), (_line((-30, 66), (30, 66)), 8)])),
    bolt=('#FFE24A', lambda: ([poly([(20, -108), (-66, 16), (-8, 16), (-26, 108), (66, -26), (10, -26), (46, -108)])], [])),
    lock=('#FFC247', lambda: ([_less(_join(oval(0, -30, 58, 62), rrect(-58, -30, 116, 60, 0)), oval(0, -30, 32, 36), rrect(-32, -30, 64, 60, 0)), rrect(-76, -8, 152, 108, 18)], [(_line((0, 34), (0, 62)), 15)])),
    key=('#FFC247', lambda: ([_less(oval(-56, 0, 48, 48), oval(-56, 0, 20, 20)), rrect(-14, -11, 118, 22, 6), rrect(50, 4, 18, 38, 5), rrect(82, 4, 18, 32, 5)], [])),
    clock=('#4DB8FF', lambda: ([oval(0, 0, 96, 96)], [(_line((0, -58), (0, 0), (40, 24)), 13)])),
    coin=('#FFC247', lambda: ([oval(0, 0, 96, 96)], [(oval(0, 0, 70, 70), 7), (smooth([(28, -30), (0, -42), (-26, -24), (0, 0), (26, 22), (0, 42), (-28, 30)]), 11), (_line((0, -56), (0, 56)), 9)])),
    eye=('#7DF0B4', lambda: ([smooth([(-108, 0), (-56, -50), (0, -66), (56, -50), (108, 0), (56, 50), (0, 66), (-56, 50)], True)], [(oval(0, 0, 32, 32), 13), (oval(0, 0, 7, 7), 14)])),
    phone=('#4DB8FF', lambda: ([rrect(-58, -104, 116, 208, 22)], [(rrect(-40, -74, 80, 136, 6), 7), (_line((-10, 82), (10, 82)), 9)])),
    crown=('#FFD66B', lambda: ([poly([(-98, 66), (-104, -52), (-48, 4), (0, -84), (48, 4), (104, -52), (98, 66)])], [(_line((-86, 38), (86, 38)), 8)])),
    drop=('#5DBBFF', lambda: ([smooth([(0, -108), (46, -26), (66, 30), (40, 84), (0, 100), (-40, 84), (-66, 30), (-46, -26)], True, .12)], [(smooth([(-36, 34), (-28, 58), (-8, 70)]), 9)])),
    flame=('#FF8A3D', lambda: ([smooth([(4, -112), (34, -50), (62, -38), (78, 26), (50, 86), (0, 104), (-52, 86), (-78, 28), (-56, -22), (-28, -30)], True, .15)], [(smooth([(2, 6), (28, 42), (14, 76), (-16, 76), (-28, 44)], True), 8)])),
    moon=('#FFE9A6', lambda: ([_less(oval(0, 0, 98, 98), oval(46, -26, 82, 82))], [])),
    shield=('#4DB8FF', lambda: ([smooth([(0, -106), (44, -84), (88, -78), (84, 10), (52, 68), (0, 106), (-52, 68), (-84, 10), (-88, -78), (-44, -84)], True, .1)], [(_line((-36, 2), (-8, 32), (42, -30)), 14)])),
    book=('#7DF0B4', lambda: ([poly([(0, -52), (-104, -74), (-104, 62), (0, 84), (104, 62), (104, -74)])], [(_line((0, -48), (0, 78)), 9), *[(_line((q * 28, -18 + 34 * i), (q * 78, -30 + 34 * i)), 7) for q in (-1, 1) for i in (0, 1)]])),
    house=('#FFB36B', lambda: ([poly([(-108, -6), (0, -104), (108, -6)]), rrect(-74, -14, 148, 112, 6)], [(_line((-20, 96), (-20, 36), (20, 36), (20, 96)), 9)])),
    mask=('#C6A5FF', lambda: ([smooth([(-88, -80), (0, -66), (88, -80), (86, 16), (48, 78), (0, 102), (-48, 78), (-86, 16)], True, .12)], [*[(smooth([(q * 42 - 20, -14), (q * 42, -30), (q * 42 + 20, -14)]), 10) for q in (-1, 1)], (smooth([(-40, 34), (0, 60), (40, 34)]), 11)])),
    gear=('#9AA3C2', _gear),
    glass=('#9FD0FF', lambda: ([_join(oval(-22, -22, 74, 74), poly([(18, 38), (38, 18), (104, 84), (84, 104)]))], [(oval(-22, -22, 48, 48), 9)])),
    check=('#58D68D', lambda: ([oval(0, 0, 96, 96)], [(_line((-42, 2), (-12, 34), (46, -32)), 18)])),
    cross=('#FF3B4E', lambda: ([oval(0, 0, 96, 96)], [(_line((-34, -34), (34, 34)), 18), (_line((34, -34), (-34, 34)), 18)])),
)
LOOSE = ('scales', 'mountain')
ICONS = tuple(_ICONS)
_made = {}


def shapes_of(name):
    """(usual colour, solid shapes, lines) of an icon."""
    if name not in _ICONS:
        raise ValueError(f'icon {name!r} does not exist. Draw it yourself, or use one of {sorted(ICONS)}')
    if name not in _made:
        fill, make = _ICONS[name]
        _made[name] = (fill, *make())
    return _made[name]


def hop(t, phase=0, height=26, speed=8):
    """An offset for y: somebody bounces on the spot."""
    return -height * abs(math.sin(t * speed + phase))


__all__ = 'ARMS SIDES BODIES FACES ICONS LOOSE pose face stance joints linear halo cone heart brain star shapes_of hop at grow'.split()
