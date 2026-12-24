"""S04 白底版的三种小人：line 线条小人，ball 彩色圆团，zoo 动物。
外形由 template.json 的 casts 决定（STYLE['cast'] 是 {人物: 外形}），表情、姿势、道具和深色版共用。"""
import math

import skia

from ..scene_kit import box, clamp, dark, fill, light, line, mix, noise, oval, poly, rr, smooth, solve

INK = '#1A1720'
SIN = math.sin
STYLE = {'cast': {}, 'world': None}
PAPER = {'white': '#FFFFFF', 'notebook': '#FFFDF5', 'pastel': '#FFFFFF'}
SOFT = {'navy': '#CFE0FF', 'plum': '#F3D3EE', 'teal': '#C6EFE8', 'brown': '#FFE1C2', 'violet': '#DDD3FF', 'green': '#D0F0CE', 'wine': '#FFD2D9', 'slate': '#D9E3EE'}
SIZE = {'line': dict(torso=176, neck=2, headr=108, uarm=100, farm=94, thigh=122, shin=112, shw=6, hipw=5, foot=10),
        'ball': dict(torso=58, neck=-74, headr=150, uarm=88, farm=88, thigh=74, shin=66, shw=128, hipw=58, foot=12),
        'zoo': dict(torso=150, neck=4, headr=112, uarm=92, farm=84, thigh=100, shin=92, shw=44, hipw=30, foot=14)}


def bare():
    return STYLE['world'] is not None


def who(look):
    return STYLE['cast'].get(look) or STYLE['cast'].get('you') or {}


def back(c, W, H, world, t=0):
    name = STYLE['world']
    c.clear(skia.Color(*(int(PAPER[name][i:i + 2], 16) for i in (1, 3, 5))))
    if name == 'notebook':                                       # 方格本：格线、红边线、活页孔
        for i in range(1, 32):
            c.drawLine(0, i * 62, W, i * 62, line('#BBD7F2', 2.5, .75))
        for i in range(1, 18):
            c.drawLine(i * 62, 0, i * 62, H, line('#BBD7F2', 2.5, .75))
        c.drawLine(70, 0, 70, H, line('#F59AA5', 5, .9))
        for y in (300, 960, 1620):
            c.drawCircle(30, y, 17, fill('#D9D4C6'))
    elif name == 'pastel':                                       # 身后一大块软边的圆，颜色跟着镜头走
        h = SOFT.get(world, '#CFE0FF')
        blob = smooth([(540 + (560 + 46 * SIN(i * 2.1)) * math.cos(i * math.tau / 9), 900 + (640 + 50 * SIN(i * 1.7 + 1)) * SIN(i * math.tau / 9)) for i in range(9)], True)
        c.drawPath(blob, fill(h))
        for i in range(14):
            x, y = noise(i, 3) * W, 130 + noise(i, 7) * 1500
            c.drawCircle(x, y, 7 + 9 * noise(i, 5), line(dark(h, .18), 5, .5))


def _o(c, path, h, w=8):
    c.drawPath(path, fill(h)); c.drawPath(path, line(INK, w))


def _oc(c, x, y, rx, ry, h, w=8):
    c.drawOval(oval(x, y, rx, ry), fill(h)); c.drawOval(oval(x, y, rx, ry), line(INK, w))


def eyes(c, f, blink, gaze, gap=40, y=-10, size=1.0, ball=True, brow=True):
    """眼睛和眉毛。ball 为假时只画两个黑点。"""
    for s in (-1, 1):
        x = s * gap
        if f in ('happy', 'laugh', 'sing'):
            c.drawPath(skia.Path().moveTo(x - 21 * size, y + 8).quadTo(x, y - 24 * size, x + 21 * size, y + 8), line(INK, 9))
        elif f == 'sleep':
            c.drawPath(skia.Path().moveTo(x - 21 * size, y).quadTo(x, y + 20 * size, x + 21 * size, y), line(INK, 9))
        elif ball:
            r = (34 if f == 'wow' else 28) * size
            c.drawOval(oval(x, y, r, max(4, r * 1.12 * blink)), fill('#FFFFFF')); c.drawOval(oval(x, y, r, max(4, r * 1.12 * blink)), line(INK, 6))
            if blink > .4:
                c.drawCircle(x + gaze[0] * 11 - s * 4, y + gaze[1] * 11, (9 if f == 'wow' else 12) * size, fill(INK))
        else:
            r = (17 if f == 'wow' else 12) * size
            c.drawOval(oval(x + gaze[0] * 5, y, r, max(3, r * 1.3 * blink)), fill(INK)); c.drawCircle(x + gaze[0] * 5 + 4, y - 6, 4 * size, fill('#FFFFFF', blink))
        if brow and f not in ('calm', 'happy', 'laugh', 'sleep'):
            up, tilt = y - (62 if f == 'wow' else 46) * size, {'sad': -11, 'worry': -13, 'mad': 15, 'smug': 5}.get(f, 0)
            c.drawLine(x - 21 * size, up + s * tilt, x + 21 * size, up - s * tilt, line(INK, 8))


def mouth(c, f, t, y=52, k=1.0):
    p = skia.Path()
    if f == 'wow':
        c.drawOval(oval(0, y + 6, 15 * k, 22 * k), fill(INK)); return
    if f in ('happy', 'laugh'):
        p.moveTo(-34 * k, y - 8).quadTo(0, y + 4, 34 * k, y - 8).quadTo(24 * k, y + 34 * k, 0, y + 34 * k).quadTo(-24 * k, y + 34 * k, -34 * k, y - 8).close()
        c.drawPath(p, fill(INK)); c.drawOval(oval(0, y + 22 * k, 14 * k, 8 * k), fill('#F0525F')); return
    if f in ('sing', 'mad'):
        r = (13 + 8 * abs(SIN(t * 9))) * k; c.drawOval(oval(0, y + 6, 20 * k, r + 4), fill(INK)); c.drawOval(oval(0, y + 6 + r * .5, 11 * k, r * .4), fill('#F0525F')); return
    if f == 'sad':
        p.moveTo(-26 * k, y + 16).quadTo(0, y - 12, 26 * k, y + 16)
    elif f == 'worry':
        p = smooth([(k * (-28 + i * 14), y + 6 + (6 if i % 2 else -5)) for i in range(5)])
    elif f == 'flat':
        p.moveTo(-22 * k, y + 4).lineTo(22 * k, y + 4)
    elif f == 'smug':
        p.moveTo(-20 * k, y + 6).quadTo(10 * k, y + 16, 30 * k, y - 10)
    else:
        p.moveTo(-26 * k, y - 4).quadTo(0, y + 22, 26 * k, y - 4)
    c.drawPath(p, line(INK, 8))


# ---------------------------------------------------------------- 线条小人
def _line_head(c, d, f, t, gray, blink, gaze):
    skin, h, hair = mix(d['skin'], '#D5D5DA', gray), mix(d['hairColor'], '#8A8A92', gray), d['hair']
    if hair == 'braids':
        for s in (-1, 1):
            for i in range(4):
                _oc(c, s * (104 + 5 * i), 44 + i * 36, 23 - 2 * i, 23, h, 6)
            c.drawCircle(s * 124, 192, 11, fill(d.get('tie', '#E5484D')))
    elif hair == 'long':
        _o(c, skia.Path().moveTo(-96, -50).cubicTo(-160, 40, -136, 150, -150, 196).lineTo(150, 196).cubicTo(136, 150, 160, 40, 96, -50).close(), h)
    elif hair == 'bob':
        _o(c, skia.Path().addRRect(rr(-128, -112, 128, 74, 40)), h)
    egg = skia.Path().moveTo(0, -112).cubicTo(78, -112, 112, -50, 108, 14).cubicTo(104, 78, 60, 110, 0, 110).cubicTo(-60, 110, -104, 78, -108, 14).cubicTo(-112, -50, -78, -112, 0, -112).close()
    _o(c, egg, skin)
    pen = line(INK, 8)
    if hair == 'wisps':                                          # 光头三根毛
        for a in (-20, 0, 22):
            c.save(); c.rotate(a * .5); c.drawPath(skia.Path().moveTo(0, -112).quadTo(a, -150, a * 1.5 + 5 * SIN(t * 3), -166), pen); c.restore()
    elif hair in ('braids', 'long', 'bob'):
        c.save(); c.clipPath(egg, doAntiAlias=True)
        fringe = skia.Path().moveTo(-130, -130).lineTo(130, -130).lineTo(130, 6).quadTo(80, -60, 6, -84).quadTo(-80, -60, -130, 6).close() if hair != 'bob' else skia.Path().moveTo(-130, -130).lineTo(130, -130).lineTo(130, -44).lineTo(-130, -44).close()
        c.drawPath(fringe, fill(h)); c.drawPath(fringe, pen); c.restore(); c.drawPath(egg, pen)
    elif hair == 'tuft':
        _o(c, skia.Path().moveTo(-106, -22).lineTo(-116, -84).lineTo(-80, -82).lineTo(-78, -138).lineTo(-34, -116).lineTo(-8, -162).lineTo(26, -118).lineTo(74, -142).lineTo(76, -88).lineTo(114, -84).lineTo(106, -22).lineTo(70, -56).lineTo(24, -44).lineTo(-20, -62).lineTo(-66, -44).close(), h)
    elif hair == 'curl':
        for i in range(8):
            a = math.radians(-102 + i * 29); _oc(c, 104 * SIN(a), -14 - 104 * math.cos(a), 32, 32, h, 7)
        c.save(); c.clipPath(egg, doAntiAlias=True); c.drawRect(box(-120, -130, 120, -72), fill(h)); c.restore()
    elif hair == 'cap':
        _o(c, skia.Path().moveTo(-112, -36).cubicTo(-112, -168, 112, -168, 112, -36).close(), h); _o(c, skia.Path().moveTo(20, -52).lineTo(168, -40).quadTo(176, -22, 150, -20).lineTo(20, -30).close(), dark(h, .15))
    elif hair == 'old':
        for s in (-1, 1):
            for i in range(3):
                _oc(c, s * (104 - 5 * i), -10 - 34 * i, 24, 24, h, 6)
    if d.get('beard'):
        c.save(); c.clipPath(egg, doAntiAlias=True); b = skia.Path().moveTo(-130, 24).quadTo(-60, 30, -40, 34).quadTo(0, 20, 40, 34).quadTo(60, 30, 130, 24).lineTo(130, 130).lineTo(-130, 130).close(); c.drawPath(b, fill(h)); c.drawPath(b, pen); c.restore(); c.drawPath(egg, pen)
    for s in (-1, 1):
        c.drawOval(oval(s * 72, 34, 19, 12), fill('#FF6B6B', .38 * (1 - gray)))
    eyes(c, f, blink, gaze, ball=d.get('ball', True)); mouth(c, f, t)
    if d.get('glasses'):
        for s in (-1, 1):
            c.drawCircle(s * 42, -8, 38, line(INK, 7))
        c.drawLine(-6, -10, 6, -10, line(INK, 7))


def _line(c, d, j, f, t, gray, blink, gaze, hold, turn):
    pen = line(INK, 13); pen.setStrokeJoin(skia.Paint.kRound_Join)

    def limb(*p):
        q = skia.Path().moveTo(*p[0]); [q.lineTo(*v) for v in p[1:]]; c.drawPath(q, pen)
    skin, top = mix(d['skin'], '#D5D5DA', gray), mix(d.get('top', '#FFFFFF'), '#B9B9C2', gray)
    limb(j['shL'], j['elL'], j['haL']); _oc(c, *j['haL'], 15, 15, skin, 6)
    for s in 'LR':
        x, y = j['ft' + s]; limb(j['hp' + s], j['kn' + s], j['ft' + s]); _oc(c, x + 14, y, 27, 13, d.get('shoe', skin), 7)
    limb(j['chest'], j['hip'])
    (hx, hy), (x, y) = j['hip'], j['chest']; a = math.degrees(math.atan2(x - hx, hy - y)); n = math.hypot(x - hx, y - hy)
    c.save(); c.translate(x, y); c.rotate(a)
    if d.get('wear') == 'dress':
        _o(c, skia.Path().moveTo(-30, 0).lineTo(30, 0).lineTo(86, n + 40).quadTo(0, n + 62, -86, n + 40).close(), top)
    elif d.get('wear') == 'shirt':
        _o(c, skia.Path().addRRect(rr(-46, -2, 46, n + 14, 26)), top)
        if d.get('tie'):
            _o(c, poly((-9, 8), (9, 8), (15, 74), (0, 94), (-15, 74)), d['tie'], 5)
    c.restore()
    high = j['haR'][1] < y - 20 or j['elR'][1] < y - 20
    arm = lambda: (limb(j['shR'], j['elR'], j['haR']), _oc(c, *j['haR'], 15, 15, skin, 6))
    if high and not hold:
        limb(j['shR'], j['elR'], j['haR'])
    _put(c, d, j, f, t, gray, blink, gaze, turn)
    if hold:
        hold(c, j)
    if high and not hold:
        _oc(c, *j['haR'], 15, 15, skin, 6)
    else:
        arm()


def _put(c, d, j, f, t, gray, blink, gaze, turn):
    c.save(); c.translate(*j['head']); c.rotate(j['tilt'])
    HEADS[d['kind']](c, d, f, t, gray, blink, gaze); c.restore()


# ---------------------------------------------------------------- 彩色圆团
def _ball_head(c, d, f, t, gray, blink, gaze):
    h, b = mix(d['color'], '#B9B9C2', gray), mix(d['band'], '#DCDCE2', gray)
    q = 1 + .018 * SIN(t * 3.2); c.save(); c.scale(q, 2 - q)
    top = d.get('top', '')
    if top == 'ears':
        for s in (-1, 1):
            _oc(c, s * 96, -112, 44, 44, h)
    elif top == 'leaf':
        c.drawLine(0, -140, 0, -186, line(INK, 9))
        for s in (-1, 1):
            _o(c, skia.Path().moveTo(0, -184).quadTo(s * 20, -232, s * 74, -222).quadTo(s * 58, -176, 0, -184).close(), '#7CCB6A')
    elif top == 'horns':
        for s in (-1, 1):
            _o(c, poly((s * 50, -126), (s * 108, -196), (s * 108, -92)), b)
    elif top == 'tuft':
        c.drawPath(skia.Path().moveTo(0, -140).cubicTo(-60, -210, 50, -240, 26, -172), line(INK, 10))
    elif top == 'bow':
        for s in (-1, 1):
            _o(c, poly((40, -148), (40 + s * 58, -186), (40 + s * 58, -108)), b)
    p = skia.Path().moveTo(0, -150).cubicTo(100, -150, 168, -76, 168, 22).cubicTo(168, 104, 108, 134, 0, 134).cubicTo(-108, 134, -168, 104, -168, 22).cubicTo(-168, -76, -100, -150, 0, -150).close()
    c.drawPath(p, fill(h)); c.save(); c.clipPath(p, doAntiAlias=True)
    c.drawPath(skia.Path().moveTo(-190, 30).quadTo(0, 62, 190, 30).lineTo(190, 84).quadTo(0, 116, -190, 84).close(), fill(b))
    c.drawOval(oval(60, 60, 220, 190), line(dark(h, .22), 60, .22))
    c.drawPath(skia.Path().moveTo(-122, -60).quadTo(-96, -112, -46, -126), line('#FFFFFF', 17, .75)); c.restore(); c.drawPath(p, line(INK, 8))
    for s in (-1, 1):
        c.drawOval(oval(s * 100, 16, 22, 13), fill('#FF5A6E', .34 * (1 - gray)))
    eyes(c, f, blink, gaze, 50, -26, 1.12, d.get('ball', True)); mouth(c, f, t, 24, .95)
    if d.get('glasses'):
        for s in (-1, 1):
            c.drawCircle(s * 50, -26, 42, line(INK, 7))
        c.drawLine(-9, -28, 9, -28, line(INK, 7))
    c.restore()


def _ball(c, d, j, f, t, gray, blink, gaze, hold, turn):
    pen = line(INK, 13); h = mix(d['color'], '#B9B9C2', gray)

    def limb(*p):
        q = skia.Path().moveTo(*p[0]).quadTo(*p[1], *p[2]); c.drawPath(q, pen)
    for s in 'LR':
        x, y = j['ft' + s]; limb(j['hp' + s], j['kn' + s], j['ft' + s]); _oc(c, x + 10, y, 29, 14, dark(h, .1), 7)
    up = [s for s in 'LR' if j['ha' + s][1] < j['chest'][1] + 6]
    for s in 'LR':
        if s not in up:
            limb(j['sh' + s], j['el' + s], j['ha' + s]); _oc(c, *j['ha' + s], 18, 18, h, 7)
    _put(c, d, j, f, t, gray, blink, gaze, turn)
    if hold:
        hold(c, j)
    for s in up:
        limb(j['sh' + s], j['el' + s], j['ha' + s]); _oc(c, *j['ha' + s], 18, 18, h, 7)


# ---------------------------------------------------------------- 动物
def _zoo_head(c, d, f, t, gray, blink, gaze):
    a = d['animal']; h, b = mix(d['color'], '#B9B9C2', gray), mix(d['band'], '#E4E4EA', gray); w = 3 * SIN(t * 2.4)
    if a in ('cat', 'fox', 'dog', 'rabbit', 'bear', 'pig'):
        for s in (-1, 1):
            c.save(); c.scale(s, 1)
            if a in ('cat', 'fox'):
                n = 34 if a == 'fox' else 0; _o(c, poly((22, -92), (92 + w, -168 - n), (112, -40)), h); c.drawPath(poly((56, -96), (88 + w, -142 - n), (98, -66)), fill(b))
            elif a == 'dog':
                _o(c, skia.Path().moveTo(66, -92).cubicTo(150, -128, 176, -20, 138 + w, 58).cubicTo(112, 66, 96, 20, 88, -30).close(), dark(h, .28))
            elif a == 'rabbit':
                c.save(); c.translate(46, -92); c.rotate(12 + w); _oc(c, 0, -88, 32, 98, h); c.drawOval(oval(0, -84, 15, 68), fill(b)); c.restore()
            elif a == 'bear':
                _oc(c, 84, -84, 38, 38, h); c.drawCircle(84, -84, 18, fill(b))
            else:
                _o(c, poly((30, -96), (106, -136), (108, -50)), dark(h, .1))
            c.restore()
    elif a == 'hedgehog':
        _o(c, poly(*[((160 if i % 2 else 122) * SIN(math.radians(-128 + i * 16)), 4 - (160 if i % 2 else 122) * math.cos(math.radians(-128 + i * 16))) for i in range(17)]), d['band'])
    elif a == 'owl':
        for s in (-1, 1):
            _o(c, skia.Path().moveTo(s * 26, -96).quadTo(s * 84, -104, s * 132, -132).quadTo(s * 126, -78, s * 106, -40).close(), h)
    face = skia.Path().addOval(oval(0, 0, 116, 106)); _o(c, face, b if a == 'hedgehog' and False else h)
    c.save(); c.clipPath(face, doAntiAlias=True)
    if a == 'fox':
        for s in (-1, 1):
            c.drawPath(skia.Path().moveTo(0, 34).cubicTo(s * 40, 0, s * 80, 6, s * 130, -10).lineTo(s * 130, 130).lineTo(0, 130).close(), fill(b))
    elif a in ('dog', 'bear', 'cat'):
        c.drawOval(oval(0, 62, 60, 52), fill(b))
        if a == 'dog':
            c.drawOval(oval(44, -12, 46, 52), fill(b))
    elif a == 'owl':
        for s in (-1, 1):
            c.drawCircle(s * 44, -10, 56, fill(b))
    c.restore(); c.drawPath(face, line(INK, 8))
    for s in (-1, 1):
        c.drawOval(oval(s * 84, 34, 17, 11), fill('#FF5A6E', .36 * (1 - gray)))
    eyes(c, f, blink, gaze, 44, -14, 1.0, d.get('ball', False))
    if a == 'pig':
        _oc(c, 0, 26, 34, 23, dark(h, .1), 6)
        for s in (-1, 1):
            c.drawOval(oval(s * 11, 26, 5, 8), fill(INK))
    elif a == 'owl':
        _o(c, poly((-15, 16), (15, 16), (0, 40)), '#F6A93B', 6)
    else:
        c.drawOval(oval(0, 24, 15 if a != 'dog' else 20, 10 if a != 'dog' else 14), fill('#E9707F' if a in ('cat', 'rabbit') else INK))
    mouth(c, f, t, 58 if a != 'pig' else 66, .72)
    if a == 'cat':
        for s in (-1, 1):
            for y in (22, 40):
                c.drawLine(s * 82, y + 6, s * 142, y - 4 + w, line(INK, 5))
    if d.get('glasses'):
        for s in (-1, 1):
            c.drawCircle(s * 44, -12, 34, line(INK, 7))
        c.drawLine(-10, -14, 10, -14, line(INK, 7))


def _zoo(c, d, j, f, t, gray, blink, gaze, hold, turn):
    h, top = mix(d['color'], '#B9B9C2', gray), mix(d['top'], '#C9C9D0', gray)

    def limb(p, k, w=30):
        q = skia.Path().moveTo(*p[0]).lineTo(*p[1]).lineTo(*p[2])
        for z, n in ((INK, w + 15), (k, w)):
            pen = line(z, n); pen.setStrokeJoin(skia.Paint.kRound_Join); c.drawPath(q, pen)
    (hx, hy), (x, y) = j['hip'], j['chest']; a = math.degrees(math.atan2(x - hx, hy - y)); n = math.hypot(x - hx, y - hy)
    if d['animal'] in ('cat', 'fox', 'dog'):
        p = skia.Path().moveTo(hx - 30, hy - 20).cubicTo(hx - 120, hy + 10, hx - 130, hy - 90, hx - 118 + 10 * SIN(t * 3), hy - 130); z = 46 if d['animal'] == 'fox' else 22
        c.drawPath(p, line(INK, z + 15)); c.drawPath(p, line(h, z))
    limb((j['shL'], j['elL'], j['haL']), dark(top, .1)); _oc(c, *j['haL'], 21, 21, h, 7)
    for s in 'LR':
        u, v = j['ft' + s]; limb((j['hp' + s], j['kn' + s], j['ft' + s]), h, 32); _oc(c, u + 10, v - 2, 34, 17, dark(h, .1), 7)
    c.save(); c.translate(x, y); c.rotate(a)
    _o(c, skia.Path().moveTo(-46, -8).lineTo(46, -8).quadTo(74, n * .5, 70, n + 18).quadTo(0, n + 38, -70, n + 18).quadTo(-74, n * .5, -46, -8).close(), top)
    if d.get('wear') == 'stripes':
        for q in (.35, .62, .88):
            c.drawLine(-60, n * q, 60, n * q, line('#FFFFFF', 13))
    elif d.get('wear') == 'tie':
        _o(c, poly((-10, 6), (10, 6), (17, 82), (0, 104), (-17, 82)), '#E5484D', 6)
    c.restore()
    high = j['haR'][1] < y - 20 or j['elR'][1] < y - 20
    if high and not hold:
        limb((j['shR'], j['elR'], j['haR']), top)
    _put(c, d, j, f, t, gray, blink, gaze, turn)
    if hold:
        hold(c, j)
    if not high or hold:
        limb((j['shR'], j['elR'], j['haR']), top)
    _oc(c, *j['haR'], 21, 21, h, 7)


HEADS = dict(line=_line_head, ball=_ball_head, zoo=_zoo_head)
BODIES = dict(line=_line, ball=_ball, zoo=_zoo)


def head(c, look, face, t, gray=0.0, blink=1.0, gaze=(0, 0)):
    d = who(look); HEADS[d['kind']](c, d, face, t, gray, blink, gaze)


def body(c, pose, look, face, t, turn, gray, blink, gaze, hold):
    d = who(look); j = solve(pose, SIZE[d['kind']])
    c.save(); c.scale(turn, 1); BODIES[d['kind']](c, d, j, face, t, gray, blink, gaze, hold, turn); c.restore()
    return j


def bust(c, look, face, t, blink=1.0, gaze=(0, 0), pose=None):
    """四宫格里的大头半身，原点在这一格的中心。圆团画整只。"""
    d = who(look); k = d['kind']; bob = 5 * SIN(t * 2.6)
    if k == 'ball':
        c.save(); c.translate(0, 34 + bob); c.scale(.98, .98); HEADS[k](c, d, face, t, 0, blink, gaze); c.restore(); return
    top = d.get('top', '#4E9FE0'); skin = d.get('skin') or d['color']
    _o(c, skia.Path().moveTo(-150, 196).cubicTo(-150, 96, -90, 84, 0, 84).cubicTo(90, 84, 150, 96, 150, 196).close(), top)
    if d.get('wear') == 'stripes':
        for y in (128, 164):
            c.drawLine(-118, y, 118, y, line('#FFFFFF', 13))
    c.save(); c.translate(0, (18 if d.get('animal') == 'rabbit' else -4 if k == 'zoo' else -14) + bob); c.rotate(3 * SIN(t * 2)); c.scale(*((.86, .86) if d.get('animal') == 'rabbit' else (1.04, 1.04) if k == 'zoo' else (1.14, 1.14))); HEADS[k](c, d, face, t, 0, blink, gaze); c.restore()
    r = 1 if gaze[0] >= 0 else -1                                # 一只手，跟着表情做动作
    x, y = {'worry': (118, -52), 'sad': (104, 40), 'wow': (110, 56), 'mad': (150, -30), 'happy': (158, -40), 'laugh': (158, -50), 'sing': (158, -20)}.get(face, (150, 70))
    y += bob; p = skia.Path().moveTo(-r * 132, 176).quadTo(-r * (x + 52), 110, -r * x, y)
    c.drawPath(p, line(INK, 46)); c.drawPath(p, line(top, 30)); _oc(c, -r * x, y, 27, 27, skin, 8)


def cell(c, s, t, blink, icons):
    """四宫格里的一格：没有框，一个大头半身，右上角一个跟内容有关的小图案。"""
    gx = .9 if s.icon else 0
    if s.pal:
        c.save(); c.translate(118, 40); c.scale(.66, .66); bust(c, s.pal, s.palFace, t + 1, 1, (-.9, 0)); c.restore()
    c.save(); c.translate(-70 if s.pal else -24 if s.icon else 0, 0); c.scale(.96, .96); bust(c, s.look, s.face, t, blink, (gx, 0)); c.restore()
    if s.icon:
        c.save(); c.translate(172, -130 + 6 * SIN(t * 2.4)); c.rotate(5 * SIN(t * 1.8)); c.scale(1.02, 1.02); icons[s.icon](c, t, ''); c.restore()


def wash(paint, c):
    """背景场景淡成浅色铅笔稿，人物才跳得出来。"""
    if not bare():
        paint(c); return
    p = skia.Paint(); a, b = .56, .47
    p.setColorFilter(skia.ColorFilters.Matrix([a, 0, 0, 0, b, 0, a, 0, 0, b, 0, 0, a, 0, b, 0, 0, 0, 1, 0]))
    c.saveLayer(None, p); paint(c); c.restore()
