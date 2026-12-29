"""Style "stick-stage": white stick people with round heads on a dark stage, in warm light, with a reflection on the floor.

One of the stick figure styles. What they share is in drawn/stick.py.
"""
import json
import math
import random
from pathlib import Path
from types import SimpleNamespace

import skia

import common
from common import H, W, at, beat, bump, camera, clip, cue, ease, grow, hit, lerp, mix, pop, seg  # noqa: F401
from draw import color, font, paint, text
from shapes import current, lerp2, letters, oval, poly, rrect, shake, smooth  # noqa: F401
from stick import BODIES, FACES, ICONS, LOOSE, brain, cone, face, halo, heart, hop, joints, linear, pose, shapes_of, stance, star

BLACK, WHITE, RED, PINK, ORANGE, GOLD, GREEN, BLUE, PURPLE, WOOD, STEEL = '#0A0A0F', '#F7F6F2', '#FF3B5C', '#FF8FB0', '#FF8A3D', '#FFC247', '#58D68D', '#4DB8FF', '#A98BFF', '#C98A3A', '#C9CCD8'
FLOOR = 1338  # where people stand
# Who the two people are, their colours, the light and the captions. The owner fills these in on the website; cast.json has the fields and
# the usual values, cast.js checks them, and play.py puts what was chosen into common.look.
_USUAL = {field['key']: field['default'] for field in json.loads((Path(__file__).resolve().parent / 'cast.json').read_text('utf-8'))['fields']}
LOOK = {**_USUAL, **common.look}
HE, SHE, WORLD, CAPTION = ({key.split('.')[1]: value for key, value in LOOK.items() if key.startswith(group + '.')} for group in ('he', 'she', 'world', 'caption'))
INK = WORLD['ink']  # the outline of the people


def _ink_on(fill):
    """A face has to be seen on every colour."""
    return INK if abs(_light(fill) - _light(INK)) > .35 else BLACK if _light(fill) > .5 else WHITE


def _light(fill):
    return sum(int(fill[i:i + 2], 16) / 255 * share for i, share in ((1, .3), (3, .59), (5, .11)))


# Knee and foot of both legs, measured from the point between the feet.
LEGS = dict(stand=(((-36, -125), (-40, -22)), ((36, -125), (42, -22))), wide=(((-70, -130), (-110, -22)), ((70, -130), (110, -22))),
            push=(((-70, -150), (-190, -22)), ((80, -150), (60, -22))), sit=(((60, -230), (70, -90)), ((120, -232), (140, -90))), kneel=(((-70, -110), (-150, -22)), ((90, -150), (92, -22))),
            jump=(((-95, -200), (-150, -110)), ((95, -200), (150, -110))), tuck=(((-80, -270), (-60, -160)), ((80, -270), (60, -160))), kick=(((-30, -125), (-40, -22)), ((90, -230), (205, -250))))


def _person(cv, t, x, y, size, keys, who, yaw, lean, squash, walk, legs, fill, glasses):
    if legs not in LEGS:
        raise ValueError(f'legs {legs!r} do not exist. Use one of {sorted(LEGS)}')
    arms, mood = pose(keys, t)
    m, breath = stance(x, y, size / 620, lean, squash), 5 * math.sin(t * 3.4 + 1)
    feet, wear, hair, extra = LEGS[legs], who['wear'], who['hair'], who['extra']
    # Somebody in another colour, such as grey for a shadow, has it everywhere.
    cloth, hairs = (who['wearFill'], who['hairFill']) if fill == who['fill'] else (fill, fill)
    if walk:
        a, c = math.sin(t * walk), math.cos(t * walk)
        feet = ((-30 + 50 * a, -130), (-20 + 110 * a, -22 - 46 * max(0, c))), ((30 - 50 * a, -130), (20 - 110 * a, -22 - 46 * max(0, -c)))
        breath += 10 * abs(a)

    def limb(points, w, fill=fill):
        line = smooth(points, k=.12)
        cv.drawPath(line, paint(INK, 1, w + 16)); cv.drawPath(line, paint(fill, 1, w))

    def shape(path, fill, edge=18):
        cv.drawPath(path, paint(INK, 1, edge)); cv.drawPath(path, paint(fill))

    def arm(points):
        limb(points, 36, cloth if wear == 'suit' else fill)
        if wear == 'suit':
            cv.drawCircle(*points[-1], 19, paint(fill))
        elif wear == 'shirt':
            limb([points[0], lerp2(points[0], points[1], .62)], 46, cloth)
    cv.save(); cv.concat(m)
    for leg in feet:
        limb([(0, -250), *leg], 44, cloth if wear == 'suit' else fill)
    arms = [[(sx, -372 - breath)] + [(sx + ax, -372 - breath + ay) for ax, ay in arm] for sx, arm in zip({'dress': (-26, 26), 'plain': (-30, 30)}.get(wear, (-46, 46)), arms)]
    arm(arms[0])
    if wear == 'dress':
        sway = 8 * math.sin(t * 4 + 1)
        shape(smooth([(-34, -400 - breath), (34, -400 - breath), (92 + sway, -170), (sway, -156), (-92 + sway, -170)], True, .08), cloth)
    elif wear == 'plain':
        limb([(0, -385 - breath), (0, -245)], 62)
    else:
        shape(smooth([(-58, -402 - breath), (58, -402 - breath), (62, -300), (58, -205), (-58, -205), (-62, -300)], True, .06), cloth)
        if wear == 'suit':
            cv.drawPath(poly([(-32, -404 - breath), (32, -404 - breath), (0, -292)]), paint(WHITE if _light(cloth) < .6 else INK))
    if extra == 'tie':
        cv.drawPath(poly([(-11, -402 - breath), (11, -402 - breath), (17, -290), (0, -264), (-17, -290)]), paint(who['accent']))
    arm(arms[1])
    hx, hy = yaw * 14, -505 - breath
    if extra == 'scarf':
        side, wave = -1 if yaw >= 0 else 1, 12 * math.sin(t * 5)
        shape(smooth([(side * 10, -404), (side * 90, -412 + wave), (side * 168, -372 - wave), (side * 176, -322 - wave), (side * 96, -352 + wave), (side * 10, -362)], True, .14), who['accent'], 14)
        limb([(-46, -402 - breath), (0, -388 - breath), (46, -402 - breath)], 34, who['accent'])
    _hair(cv, t, hx, hy, yaw, hair, hairs, shape)
    cv.drawPath(oval(hx, hy, 108, 108), paint(INK, 1, 18)); cv.drawPath(oval(hx, hy, 108, 108), paint(fill))
    if hair in ('side', 'bob', 'long', 'ponytail') and extra != 'cap':  # What falls over the forehead.
        side = 1 if yaw >= 0 else -1
        with clip(cv, oval(hx, hy, 118, 118)):  # Over the edge of the head too, so that it is one shape with the hair behind.
            cv.drawPath(smooth([(hx - side * 130, hy - 20), (hx - side * 96, hy - 48), (hx - side * 10, hy - 66), (hx + side * 60, hy - 52), (hx + side * 130, hy - 22), (hx + side * 130, hy - 140), (hx - side * 130, hy - 140)], True, .08), paint(hairs))
            cv.drawPath(smooth([(hx - side * 130, hy - 20), (hx - side * 96, hy - 48), (hx - side * 10, hy - 66), (hx + side * 60, hy - 52), (hx + side * 130, hy - 22)], k=.08), paint(INK, 1, 9))
    fx, ink = hx + yaw * 34, _ink_on(fill)
    if extra == 'ribbon':
        cv.drawPath(smooth([(hx - 44 - yaw * 20, hy - 104), (hx - yaw * 20, hy - 94), (hx + 44 - yaw * 20, hy - 104)]), paint(who['accent'], 1, 17))
    elif extra == 'cap':
        side = 1 if yaw >= 0 else -1
        shell = skia.Path(); shell.addArc(skia.Rect.MakeLTRB(hx - 112, hy - 124, hx + 112, hy + 8), 180, 180); shell.close()
        shape(shell, who['accent'], 14); shape(rrect(hx + (0 if side > 0 else -176), hy - 68, 176, 22, 11), who['accent'], 10)
    if glasses:
        for q in (-1, 1):
            cv.drawCircle(fx + q * 42, hy - 6, 33, paint(ink, 1, 8))
        cv.drawLine(fx - 9, hy - 8, fx + 9, hy - 8, paint(ink, 1, 8))
    face(cv, mood, fx, hy, t, ink)
    common.person(cv, hx, hy, 108, 620)
    cv.restore()
    return joints(m, (hx, hy), arms)


def _hair(cv, t, hx, hy, yaw, hair, fill, shape):
    """What lies behind the head."""
    side = 1 if yaw >= 0 else -1
    if hair == 'knot':
        shape(oval(hx + 5 * math.sin(t * 5) - yaw * 20, hy - 138, 46, 46), fill, 17)
    elif hair == 'swoosh':
        w = 7 * math.sin(t * 4)
        line = smooth([(hx - 20, hy - 100), (hx - 34, hy - 142), (hx + 6 + w, hy - 168), (hx + 52 + w, hy - 150)], k=.16)
        cv.drawPath(line, paint(INK, 1, 42)); cv.drawPath(line, paint(fill, 1, 25))
    elif hair == 'side':
        shape(smooth([(hx - side * 122, hy + 6), (hx - side * 116, hy - 74), (hx - side * 40, hy - 134), (hx + side * 62, hy - 126), (hx + side * 120, hy - 58), (hx + side * 116, hy - 6)], True, .12), fill)
    elif hair in ('bob', 'long'):
        low, sway = 104 if hair == 'bob' else 176, 6 * math.sin(t * 3.6)
        shape(smooth([(hx - 70, hy - 124), (hx + 70, hy - 124), (hx + 126, hy - 40), (hx + 128 + sway, hy + low), (hx - 128 + sway, hy + low), (hx - 126, hy - 40)], True, .11), fill)
    elif hair == 'ponytail':
        w = 10 * math.sin(t * 4)
        shape(smooth([(hx - side * 60, hy - 96), (hx - side * 150, hy - 104), (hx - side * (194 + w), hy - 16), (hx - side * (182 + w), hy + 92), (hx - side * 148, hy + 34), (hx - side * 92, hy - 8)], True), fill)
        shape(oval(hx, hy - 8, 117, 118), fill)
    elif hair == 'curls':
        for turn in range(-4, 5):
            a = math.radians(-90 + turn * 24)
            shape(oval(hx + 104 * math.cos(a), hy + 104 * math.sin(a), 38, 38), fill, 16)


def boy(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', fill=HE['fill'], glasses=HE['glasses']):
    """The first person of the cast. Returns head, handL and handR as (x, y)."""
    return _person(cv, t, x, y, size, keys, HE, yaw, lean, squash, walk, legs, fill, glasses)


def girl(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', fill=SHE['fill']):
    """The second person of the cast. Returns head, handL and handR as (x, y)."""
    return _person(cv, t, x, y, size, keys, SHE, yaw, lean, squash, walk, legs, fill, SHE['glasses'])


# ------------------------------------------------------------ the stage
def room(cv, light=WORLD['lights'][0], x=540, y=800, strength=.55, wall=WORLD['wall'], top='#0B0A10'):
    """The dark background with one large glow of colour `light` around (x, y)."""
    cv.drawPaint(paint('#000000', 1, shader=linear((0, 0), (0, H), [top, wall, '#0A090C', '#030304'])))
    halo(cv, x, y, 900, light, strength)


def floor(cv, fill=WORLD['floor'], edge=WORLD['edge'], y=FLOOR):
    cv.drawRect(skia.Rect.MakeLTRB(-60, y - 12, W + 60, H + 60), paint('#000000', 1, shader=linear((0, y - 12), (0, H), [fill, '#050506'])))
    cv.drawRect(skia.Rect.MakeLTRB(-60, y - 14, W + 60, y - 9), paint(edge, .8))


def mirror(cv, people, y=FLOOR):
    """Draws `people()` standing on the shiny floor, with their reflection in it."""
    counted, common.now.people = common.now.people, None  # play.py must not measure the reflection.
    try:
        cv.save(); cv.clipRect(skia.Rect.MakeLTRB(-60, y + 4, W + 60, H)); cv.saveLayerAlpha(None, 46)
        cv.translate(0, 2 * y + 4); cv.scale(1, -1)
        people()
        cv.restore(); cv.restore()
    finally:
        common.now.people = counted
    cv.drawRect(skia.Rect.MakeLTRB(-60, y + 4, W + 60, H), paint('#000000', 1, shader=linear((0, y + 4), (0, 1770), ['#050506', '#050506'], [0, 1])))
    people()


def lamp(cv, x, strength=.6, width=330, shift=0, fill='#FFDCA0', y=FLOOR):
    """A spotlight from above that makes a pool of light on the floor. width: half of the pool."""
    cone(cv, x, 44, width, -20, y + 14, fill, strength, shift)
    cv.drawPath(oval(x + shift, y + 16, width, 44), paint(fill, .8 * strength, 0, 24))


def window(cv, x, y, w, h):
    """A window with a city at night and the moon."""
    pane = rrect(x, y, w, h, 8)
    cv.drawPath(pane, paint('#101A38'))
    with clip(cv, pane):
        r = random.Random(3)
        for _ in range(26):
            cv.drawCircle(x + r.uniform(0, w), y + r.uniform(0, h * .7), r.uniform(1.5, 3.5), paint(WHITE, .8))
        cv.drawCircle(x + w * .68, y + h * .3, 44, paint('#F4F0DC')); cv.drawCircle(x + w * .68 + 20, y + h * .3 - 10, 40, paint('#101A38'))
        for i in range(6):
            tall = 60 + (i * 37) % 90
            cv.drawRect(skia.Rect.MakeXYWH(x + i * w / 6, y + h - tall, w / 6 - 6, tall), paint('#060914'))
            for k in range(3):
                cv.drawRect(skia.Rect.MakeXYWH(x + i * w / 6 + 14, y + h - tall + 14 + k * 28, 11, 13), paint('#E8B65A', .9 if (i + k) % 2 else .15))
    cv.drawPath(pane, paint('#3A3440', 1, 16)); cv.drawLine(x + w / 2, y, x + w / 2, y + h, paint('#3A3440', 1, 11)); cv.drawLine(x, y + h / 2, x + w, y + h / 2, paint('#3A3440', 1, 11))


def garland(cv, t, y=330):
    """A string of warm bulbs across the picture."""
    points = [(x, y + 60 * abs(math.sin(x / 170))) for x in range(-20, 1121, 57)]
    cv.drawPath(smooth(points), paint('#3A3440', 1, 5))
    for i, (x, at_) in enumerate(points):
        halo(cv, x, at_ + 14, 52, '#FFC76B', .5 + .15 * math.sin(t * 3 + i)); cv.drawCircle(x, at_ + 14, 11, paint('#FFEDBE'))


def curtain(cv, fill='#5A1826', y=FLOOR):
    dark = mix(fill, '#000000', .72)
    for i in range(12):
        x = i * 98 - 20
        cv.drawRect(skia.Rect.MakeLTRB(x, 0, x + 98, y), paint(fill, 1, shader=linear((x, 0), (x + 98, 0), [dark, fill, dark])))
    cv.drawRect(skia.Rect.MakeLTRB(-60, 0, W + 60, y), paint('#000000', 1, shader=skia.GradientShader.MakeRadial((540, 900), 950, [color('#000000', 0), color('#000000', .8)])))


def stars(cv, seed=9, n=110, bottom=1150):
    r = random.Random(seed)
    for _ in range(n):
        cv.drawCircle(r.uniform(0, W), r.uniform(0, bottom), r.uniform(1.5, 5), paint(WHITE, .35 + .5 * r.random()))


def rain(cv, t, seed=7, n=46, fill='#BFD4FF'):
    r = random.Random(seed)
    for _ in range(n):
        x, y = r.uniform(0, W + 200), (r.uniform(0, 1900) + t * 1900) % 1950
        cv.drawLine(x - y * .12, y, x - y * .12 - 9, y + 70, paint(fill, .35, 4))


def neon(cv, s, y, size, fill=RED, on=1):
    """A neon sign of one to three words. on: how bright it is, 0 to 1."""
    f = font(size, 'Black')
    x = W / 2 - f.measureText(s) / 2
    for width, blur, a in ((26, 18, .75), (12, 4, .9)):
        cv.drawString(s, x, y, f, paint(fill, a * on, width, blur))
    # Solid letters: a thin outline alone cannot be read on a phone. Switched off, the tubes stay visible.
    cv.drawString(s, x, y, f, paint(mix(fill, '#15121C', .6 * (1 - on)), 1, 7)); cv.drawString(s, x, y, f, paint(mix(mix(fill, '#15121C', .6), mix(fill, '#FFFFFF', .72), on)))


def bubble(cv, s, x, y, size=60, scale=1, side=1):
    """A white speech bubble centred at (x, y). side: 1 or -1, where its tail goes."""
    if scale <= .02:
        return
    w, k = font(size, 'Bold').measureText(s) + size * 1.3, size / 58
    with at(cv, x, y, 0, scale):
        cv.drawPath(rrect(-w / 2, -66 * k, w, 122 * k, 38 * k), paint(WHITE)); cv.drawPath(poly([((side * 20 - 26) * k, 50 * k), ((side * 20 + 30) * k, 50 * k), (side * 46 * k, 100 * k)]), paint(WHITE))
        text(cv, s, 0, size * .32, size, BLACK, weight='Bold')


def solid(cv, path, fill, line=14, shader=None):
    """A shape in the outline of the people. Every prop is made of these."""
    cv.drawPath(path, paint(BLACK, 1, line)); cv.drawPath(path, paint(fill, 1, shader=shader))


def icon(cv, name, x, y, r, angle=0, scale=1, fill=None):
    usual, shapes, lines = shapes_of(name)
    fill = fill or usual
    if r * scale <= 1:
        return
    with at(cv, x, y, angle, r * scale / 100):
        for p in shapes:
            cv.drawPath(p, paint(BLACK, 1, 18))
        if name in LOOSE:
            for p, w in lines:
                cv.drawPath(p, paint(BLACK, 1, w + 16))
        for p in shapes:
            cv.drawPath(p, paint(fill))
        for p, w in lines:
            cv.drawPath(p, paint(fill if name in LOOSE else BLACK, 1, w))


def caption_shade(cv):
    """The light ends at the captions. play.py draws it only in scenes with something bright there, such as a close-up of a white person."""
    dark, alphas = ['#050506'] * 5, [0, .84, .92, .96, 1]
    if CAPTION['place'] == 'top':
        return cv.drawRect(skia.Rect.MakeLTRB(0, 0, W, 560), paint('#000000', 1, shader=linear((0, 560), (0, 80), dark, alphas)))
    cv.drawRect(skia.Rect.MakeLTRB(0, 1380, W, H), paint('#000000', 1, shader=linear((0, 1380), (0, 1380 + 4 * 120), dark, alphas)))


_FONTS = {name: letters(Path(__file__).resolve().parents[1] / folder / 'fonts', name) for name, folder in (('BebasNeue', 'stick-dolls'), ('Montserrat', 'stick-wine'), ('PermanentMarker', 'sketch-notes')) if CAPTION['font'] == name}


def caption(cv, words, t, end):
    """What is being said: one word, two or a short line."""
    if all(LOOK[key] == value for key, value in _USUAL.items() if key.startswith('caption.')):
        return _one_word(cv, words, t)
    count, y = int(CAPTION['count']), 330 if CAPTION['place'] == 'top' else 1580
    now = current(words, t + .08, {1: 1, 2: 18, 4: 22}[count], count)
    if not now:
        return
    row, spoken = now
    said = [w['text'].strip(',.!?:;"').upper() for w in row]
    if CAPTION['font'] in _FONTS:
        write, width = _FONTS[CAPTION['font']]
    else:
        width = lambda s, size: font(size, 'Black').measureText(s)  # noqa: E731
        write = lambda cv, s, x, y, size, fill, align: text(cv, s, x, y + size * .365, size, fill, weight='Black', align=align)  # noqa: E731
    size = {'BebasNeue': 150, 'PermanentMarker': 112}.get(CAPTION['font'], 104) * (1 if count == 1 else .88)
    gap = size * .3
    total = sum(width(s, size) for s in said) + gap * (len(said) - 1)
    size, gap = size * min(1, 930 / total), gap * min(1, 930 / total)
    x = W / 2 - (sum(width(s, size) for s in said) + gap * (len(said) - 1)) / 2
    for i, s in enumerate(said):
        wide = width(s, size)
        with at(cv, x + wide / 2, y, 0, .8 + .2 * pop(t, row[i]['start'] - .13, .12) if i == spoken else 1):
            fill = CAPTION['fill']
            if i == spoken and CAPTION['plate']:
                cv.drawPath(rrect(-wide / 2 - size * .16, -size * .6, wide + size * .32, size * 1.2, size * .18), paint(CAPTION['mark']))
                fill = '#FFFFFF' if _light(CAPTION['mark']) < .6 else BLACK
            elif i == spoken:
                fill = CAPTION['mark']
            if not (i == spoken and CAPTION['plate']):
                for dx, dy in ((-6, 0), (6, 0), (0, -6), (0, 6), (-4, -4), (4, 4), (-4, 4), (4, -4)):  # An edge that keeps the letters readable.
                    write(cv, s, dx, dy, size, '#000000', align='center')
            write(cv, s, 0, 0, size, fill if i <= spoken else mix(fill, '#000000', .55), align='center')
        x += wide + gap


def _one_word(cv, words, t):
    """The usual captions: one white word at a time."""
    said = [w for w in words if w['start'] <= t + .08]
    if said and t < said[-1]['end'] + .35:
        w = said[-1]
        s = w['text'].strip(',.!?:;"').upper()
        with at(cv, W / 2, 1580, 0, (.8 + .2 * pop(t, w['start'] - .13, .12)) * min(1, 960 / max(1, font(104, 'Black').measureText(s)))):
            text(cv, s, 0, 30, 104, '#FFFFFF', outline=20)


def portrait(cv):
    """Both people of the cast on their stage, for the website: what the owner has filled in, without any AI."""
    room(cv, WORLD['lights'][1], 600, 800, .65); floor(cv); lamp(cv, 760, .35, 330, 0, mix(WORLD['lights'][0], '#FFFFFF', .7))
    mirror(cv, lambda: (boy(cv, .4, 310, FLOOR, 860, [(0, 'hips toR smug')], .6), girl(cv, .4, 770, FLOOR, 830, [(0, 'chest cheer joy')], -.5)))


# ------------------------------------------------------------ poster
LOOKS = ('boy()', 'girl()', 'glasses=False', *(f"legs='{n}'" for n in LEGS))


def specimen(cv, kind, name):
    """One picture of the poster. kind: pose, face, look or icon."""
    room(cv); floor(cv)
    if kind == 'icon':
        return icon(cv, name, 540, 900, 330)
    arms = f'{name} {name}' if kind == 'pose' else 'hips cheer'
    who, more = (girl if name == 'girl()' else boy), dict(glasses=False) if 'glasses' in name else dict(legs=name.split("'")[1]) if 'legs' in name else {}
    if kind == 'face':
        who(cv, .3, 540, 2300, 1900, [(0, 'down down ' + name)])
    else:
        who(cv, .3, 540, FLOOR, 900, [(0, arms + ' calm')], **more)


# Only drawing: nothing here can read or write a file.
_SKIA = 'Path Rect RRect Paint GradientShader BlendMode PathOp Op ClipOp Matrix Point PathMeasure TileMode PathEffect DashPathEffect CornerPathEffect PathFillType PathDirection BlurStyle MaskFilter kNormal_BlurStyle'.split()
safe_skia = SimpleNamespace(**{n: getattr(skia, n) for n in _SKIA if hasattr(skia, n)})
PEOPLE = True
WHITE_CAPTION = True  # play.py measures whether the captions can be read on what is behind them.
FADES = True  # A close-up fades to black above the captions; that is part of the style.
BEAT = True  # play.py measures whether the big action of every scene lands on its word.
DARK = 1  # The stage is dark in every scene; the light on it is what is bright.
__all__ = ('W H FLOOR BLACK WHITE RED PINK ORANGE GOLD GREEN BLUE PURPLE WOOD STEEL lerp lerp2 mix seg pop bump hit grow ease shake hop cue beat at camera clip room floor mirror lamp window garland curtain stars rain neon bubble '
           'solid icon halo cone linear boy girl brain heart star color paint poly smooth rrect oval font text').split()
