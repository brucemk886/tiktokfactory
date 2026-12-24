"""S14 的人物：高挑比例、长圆头、带渐变的衣服，衣服外面一圈浅色细描边。"""
import math

import skia

from ..scene_kit import box, clamp, dark, fill, light, line, linear, mix, oval, radial, rr, smooth, solve

BODY = dict(torso=290, neck=52, headr=118, uarm=152, farm=142, thigh=196, shin=196, shw=112, hipw=50, foot=20)
SKIN = '#F7C9A9'
# 皮肤、发色、发型、上衣、裤子、是否裙子、眼睛颜色、配件
FIELDS = ('skin', 'hair', 'style', 'top', 'legs', 'dress', 'eyes', 'extra')
LOOKS = {
    'vera': ('#F7C9A9', '#7A2F2A', 'waves', '#2F74E0', '#F1E4CF', False, '#6B3F22', 'collar lashes freckles'),
    'leo': ('#F9D3B8', '#E07A2E', 'thick', '#3DA86B', '#4A3A5E', False, '#2F7A5C', 'beard'),
    'ana': ('#9A5F3E', '#2B1B22', 'puffs', '#F2705F', '#F2705F', True, '#3E2416', 'hoops lashes'),
    'omar': ('#C98E63', '#D5D8E2', 'side', '#E9B032', '#5A4636', False, '#4A2F1C', 'glasses buttons'),
    'kai': ('#EFC09A', '#F0CB62', 'crop', '#28B5B0', '#33406B', False, '#2F6FB0', 'hood'),
}
BACKS = ('waves', 'puffs', 'long', 'bob', 'pony', 'bun', 'braids', 'afro', 'locs')
TOPS = {
    'waves': [(-100, 6), (-118, -60), (-86, -128), (-10, -150), (72, -138), (116, -72), (100, 10), (88, -44), (52, -84), (14, -98), (-24, -70), (-70, -46)],
    'puffs': [(-100, -24), (-92, -104), (0, -142), (92, -104), (100, -24), (62, -80), (0, -96), (-62, -80)],
    'side': [(-102, -16), (-108, -92), (-34, -146), (60, -140), (108, -88), (102, -20), (84, -64), (30, -92), (-40, -78), (-78, -58)],
    'crop': [(-100, -26), (-110, -84), (-76, -120), (-54, -150), (-20, -134), (14, -162), (40, -134), (78, -142), (92, -100), (110, -70), (100, -26), (70, -72), (0, -82), (-70, -70)],
    'thick': [(-101, 0), (-110, -78), (-60, -138), (14, -152), (80, -128), (112, -70), (101, 0), (86, -50), (40, -88), (-16, -92), (-60, -78), (-86, -50)],
    'center': [(-102, 14), (-120, -60), (-78, -132), (0, -146), (78, -132), (120, -60), (102, 14), (90, -34), (48, -64), (0, -110), (-48, -64), (-90, -34)],
    'fringe': [(-102, 14), (-120, -60), (-80, -134), (0, -152), (80, -134), (120, -60), (102, 14), (92, -36), (50, -46), (0, -42), (-50, -46), (-92, -36)],
    'buzz': [(-99, -22), (-100, -80), (-54, -126), (0, -134), (54, -126), (100, -80), (99, -22), (82, -70), (40, -90), (0, -92), (-40, -90), (-82, -70)],
    'quiff': [(-99, -22), (-106, -90), (-84, -150), (-10, -188), (76, -178), (112, -128), (106, -66), (99, -22), (84, -72), (30, -92), (-30, -90), (-80, -70)],
}
FRONT = {'long': 'center', 'bob': 'fringe', 'pony': 'side', 'bun': 'puffs', 'braids': 'center', 'afro': 'buzz', 'locs': 'buzz', 'curls': 'buzz'}
FACES = ('calm', 'smile', 'happy', 'wow', 'sad', 'worry', 'shut', 'pain', 'smug', 'talk')
INK = '#3A2028'


def blob(c, h, pts, e):
    for x, y, r in pts:
        c.drawCircle(x, y, r + 4, fill(e))
    for x, y, r in pts:
        c.drawCircle(x, y, r, fill(h))


def hair_back(c, s, h):
    d = dark(h, .18); e = light(h, .35)
    if s == 'long':
        p = smooth([(-92, -100), (-126, -20), (-128, 90), (-132, 220), (-70, 246), (0, 236), (70, 246), (132, 220), (128, 90), (126, -20), (92, -100), (0, -150)], True); c.drawPath(p, fill(d)); c.drawPath(p, line(e, 4, .8))
    elif s == 'bob':
        p = smooth([(-92, -100), (-128, -20), (-134, 60), (-122, 116), (-60, 122), (60, 122), (122, 116), (134, 60), (128, -20), (92, -100), (0, -150)], True); c.drawPath(p, fill(d)); c.drawPath(p, line(e, 4, .8))
    elif s == 'pony':
        p = smooth([(-60, -120), (-150, -130), (-196, -40), (-176, 70), (-190, 150), (-140, 110), (-128, 10), (-96, -50)], True); c.drawPath(p, fill(d)); c.drawPath(p, line(e, 4, .8))
    elif s == 'bun':
        c.drawCircle(6, -176, 54, fill(d)); c.drawCircle(6, -176, 54, line(e, 4, .8)); c.drawArc(oval(6, -176, 28, 28), 180, 220, False, line(e, 5, .6))
    elif s == 'braids':
        for q in (-1, 1):
            blob(c, d, [(q * (108 + 5 * i), 30 + 38 * i, 28 - 2 * i) for i in range(6)], e); c.drawCircle(q * 136, 246, 11, fill('#FFC83D'))
    elif s == 'afro':
        blob(c, d, [(math.cos(a) * 118, -56 + math.sin(a) * 112, 54) for a in (math.radians(22 - i * 22.4) for i in range(11))], e); c.drawCircle(0, -56, 130, fill(d))
    elif s == 'locs':
        for i in range(9):
            x = -120 + i * 30
            for w, m in ((33, e), (26, d)):
                c.drawPath(smooth([(x * .7, -90), (x, 0), (x * 1.04, 132 + 14 * (i % 2))]), line(m, w))
    if s == 'waves':
        p = smooth([(-96, -96), (-132, -20), (-122, 50), (-142, 112), (-118, 176), (-62, 196), (0, 184), (62, 196), (118, 176), (142, 112), (122, 50), (132, -20), (96, -96), (0, -150)], True)
        c.drawPath(p, fill(d)); c.drawPath(p, line(light(h, .35), 4, .8))
    elif s == 'puffs':
        for q in (-1, 1):
            c.drawCircle(q * 112, -108, 66, fill(d)); c.drawCircle(q * 112, -108, 66, line(light(h, .35), 4, .8))


def crown(c, style, hair, top):
    """头顶和刘海。"""
    p = smooth(top, True)
    if style == 'curls':
        blob(c, hair, [(-94, -58, 28), (-76, -98, 33), (-38, -126, 35), (6, -134, 36), (50, -122, 35), (82, -92, 32), (96, -54, 27), (-46, -86, 27), (0, -92, 28), (46, -84, 27)], dark(hair, .4)); return
    c.drawPath(p, linear((0, -150), (0, 0), [(0, light(hair, .16)), (1, dark(hair, .12))])); c.drawPath(p, line(dark(hair, .4), 4))
    if style in ('buzz', 'afro', 'locs'):
        return
    for i in range(3):
        c.drawPath(smooth([(-58 + i * 22, -84 - i * 11), (-10 + i * 20, -112 - i * 6), (44 + i * 14, -104 + i * 4)]), line(light(hair, .3), 5, .55))


def head(c, looks, look, f, t, gray, lid, gx, gy):
    skin, hair, style, _, _, _, iris, extra = looks[look]
    skin, hair, iris = (mix(a, '#9AA0AC', gray * .9) for a in (skin, hair, iris))
    ink = mix(INK, '#4A4E5A', gray)
    hair_back(c, style, hair)
    for q in (-1, 1):
        c.drawOval(oval(q * 98, 6, 17, 25), fill(dark(skin, .06))); c.drawOval(oval(q * 98, 6, 17, 25), line(dark(skin, .35), 4))
        if 'hoops' in extra:
            c.drawCircle(q * 102, 46, 15, line('#FFC83D', 6))
    face = smooth([(0, -118), (72, -94), (97, -20), (88, 54), (46, 110), (0, 124), (-46, 110), (-88, 54), (-97, -20), (-72, -94)], True)
    c.drawPath(face, radial((-22, -30), 190, [(0, light(skin, .18)), (.6, skin), (1, dark(skin, .12))]))
    c.save(); c.clipPath(face, doAntiAlias=True)
    if 'beard' in extra:
        p = smooth([(-110, 8), (-80, 34), (-56, 50), (-30, 46), (0, 40), (30, 46), (56, 50), (80, 34), (110, 8), (110, 140), (0, 150), (-110, 140)], True)
        c.drawPath(p, fill(hair)); c.drawOval(oval(0, 74, 31, 19), fill(skin))
    c.restore(); c.drawPath(face, line(dark(skin, .38), 4.5))
    top = TOPS[FRONT.get(style, style)] if style != 'bald' else []
    if style != 'bald':
        crown(c, style, hair, top)
    if 'freckles' in extra and not gray:                 # 雀斑
        for q in (-1, 1):
            for dx, dy in ((-10, -2), (2, 5), (12, -3)):
                c.drawCircle(q * 56 + dx, 32 + dy, 3, fill(dark(skin, .42), .7))
    for q in (-1, 1):
        c.drawOval(oval(q * 60, 40, 21, 12), fill('#FF6E6E', .30 * (1 - gray)))
        x, y = q * 41, -4
        if f in ('happy', 'smile'):
            c.drawPath(skia.Path().moveTo(x - 20, y + 5).quadTo(x, y - 21, x + 20, y + 5), line(ink, 7.5))
        elif f == 'shut':
            c.drawPath(skia.Path().moveTo(x - 20, y - 3).quadTo(x, y + 16, x + 20, y - 3), line(ink, 7.5))
        elif f == 'pain':
            c.drawLine(x - q * 17, y - 11, x + q * 13, y, line(ink, 7.5)); c.drawLine(x - q * 17, y + 11, x + q * 13, y, line(ink, 7.5))
        else:
            r = 33 if f == 'wow' else 28
            c.save(); c.translate(x, y); c.scale(1, max(.1, lid))
            c.drawOval(oval(0, 0, r, r * 1.08), fill('#FFFFFF')); c.drawOval(oval(0, 0, r, r * 1.08), line(ink, 4.5))
            c.drawCircle(gx * 11, gy * 11, 17, fill(iris)); c.drawCircle(gx * 11, gy * 11, 9.5, fill('#1D1218')); c.drawCircle(gx * 11 + 5, gy * 11 - 6, 5, fill('#FFFFFF'))
            c.restore()
            if 'lashes' in extra:
                for k in (0, 1):
                    c.drawLine(x + q * (20 + 6 * k), y - 20 + 9 * k, x + q * (31 + 7 * k), y - 30 + 11 * k, line(ink, 5))
        up, tilt = {'wow': (-62, 0), 'sad': (-46, -10), 'worry': (-47, -10), 'pain': (-36, 9), 'smug': (-44, 6)}.get(f, (-49, 0))
        c.drawPath(skia.Path().moveTo(x - 23, up + 5 + q * tilt).quadTo(x, up - 8, x + 23, up + 5 - q * tilt), line(dark(hair, .35), 8.5))
    if 'stache' in extra:
        c.drawPath(skia.Path().moveTo(0, 48).cubicTo(18, 40, 38, 48, 46, 64).cubicTo(28, 64, 14, 62, 0, 56).cubicTo(-14, 62, -28, 64, -46, 64).cubicTo(-38, 48, -18, 40, 0, 48).close(), fill(hair))
    if 'glasses' in extra:
        for q in (-1, 1):
            c.drawCircle(q * 41, -4, 37, line('#33406B', 6))
        c.drawLine(-6, -6, 6, -6, line('#33406B', 6))
    c.drawPath(skia.Path().moveTo(-3, 14).cubicTo(-14, 34, -6, 42, 9, 37), line(dark(skin, .42), 5))
    m = 70
    red = mix('#7E1F2E', '#4A4E5A', gray)
    if f == 'wow':
        c.drawOval(oval(0, m + 4, 14, 20), fill(red))
    elif f == 'talk':
        o = 5 + 12 * abs(math.sin(t * 10.5) * math.cos(t * 3.7))
        c.drawOval(oval(0, m + 2, 20, o), fill(red)); c.drawOval(oval(0, m + 2 + o * .5, 11, o * .4), fill('#E86A78'))
    elif f == 'happy':
        p = skia.Path().moveTo(-31, m - 10).quadTo(0, m, 31, m - 10).cubicTo(26, m + 30, -26, m + 30, -31, m - 10).close()
        c.drawPath(p, fill(red)); c.save(); c.clipPath(p, doAntiAlias=True); c.drawRect(box(-30, m - 14, 30, m + 1), fill('#FFFFFF')); c.drawOval(oval(0, m + 24, 17, 11), fill('#E86A78')); c.restore()
    elif f in ('sad', 'worry'):
        c.drawPath(skia.Path().moveTo(-19, m + 9).quadTo(0, m - 11, 19, m + 9), line(ink, 7))
    elif f == 'pain':
        c.drawPath(smooth([(-24, m + 4), (-12, m - 5), (0, m + 4), (12, m - 5), (24, m + 4)]), line(ink, 7))
    elif f == 'smug':
        c.drawPath(skia.Path().moveTo(-16, m + 3).quadTo(8, m + 9, 24, m - 10), line(ink, 7))
    else:
        c.drawPath(skia.Path().moveTo(-20, m - 2).quadTo(0, m + (15 if f in ('smile', 'shut') else 7), 20, m - 2), line(ink, 7))


def persona(c, pose, looks=LOOKS, look='vera', face='calm', t=0.0, turn=1, gray=0.0, blink=1.0, gaze=(0, 0), hold=None):
    """原点在两脚中间，站直高约 1000。返回关节坐标。hold(c, j) 画手里拿的东西。"""
    j = solve(pose, BODY)
    skin, _, _, top, leg, dress, _, extra = looks[look]
    skin, top, leg = (mix(a, '#8D93A0', gray * .92) for a in (skin, top, leg))
    edge = mix(light(top, .72), '#C9CDD6', gray)
    c.save(); c.scale(turn, 1)

    def limb(pts, w, paint, e):
        p = skia.Path().moveTo(*pts[0])
        p.lineTo(*pts[1]); p.lineTo(*pts[2])
        c.drawPath(p, line(e, w + 9)); c.drawPath(p, line(paint, w))

    def arm(s):
        q = -1 if s == 'L' else 1
        a, b, h = j['sh' + s], j['el' + s], j['ha' + s]
        a = (a[0] - q * 14, a[1] + 16)
        limb((a, b, h), 54, light(top, .16), edge)
        c.save(); c.translate(*h)
        c.drawCircle(0, 0, 28, fill(skin)); c.drawCircle(0, 0, 28, line(dark(skin, .35), 4.5)); c.drawArc(oval(2, 2, 12, 12), 200, 250, False, line(dark(skin, .35), 4)); c.restore()
    for s in 'LR':                                   # 腿和鞋
        q = -1 if s == 'L' else 1
        k, f = j['kn' + s], j['ft' + s]
        limb((j['hp' + s], k, f), 44 if dress else 66, skin if dress else leg, mix(dark(skin, .3), '#C9CDD6', gray) if dress else mix('#FFFFFF', '#C9CDD6', gray))
        c.drawPath(skia.Path().moveTo(f[0] - 30, f[1] + 24).cubicTo(f[0] - 34, f[1] - 22, f[0] + 26, f[1] - 26, f[0] + 34 + q * 12, f[1] + 24).close(), fill(mix('#2A2038', '#5A5E6A', gray)))
    high = {s: j['ha' + s][1] < j['chest'][1] - 30 for s in 'LR'}
    front = {s: abs(j['ha' + s][0] - j['hip'][0]) < 118 and not high[s] for s in 'LR'}
    if not (high['L'] or front['L']):
        arm('L')
    if not (high['R'] or front['R'] or hold):
        arm('R')
    ch, hp = j['chest'], j['hip']
    dx, dy = hp[0] - ch[0], hp[1] - ch[1]
    n = math.hypot(dx, dy) or 1
    ux, uy = dx / n, dy / n                           # 身体方向
    P = lambda a, b: (ch[0] + uy * a + ux * b, ch[1] - ux * a + uy * b)
    c.drawLine(*P(0, -56), *P(0, 14), line(dark(skin, .3), 62, cap=skia.Paint.kButt_Cap)); c.drawLine(*P(0, -56), *P(0, 14), line(dark(skin, .08), 54, cap=skia.Paint.kButt_Cap))
    w = 96
    b = skia.Path().moveTo(*P(-36, -4))
    b.quadTo(*P(0, 16), *P(36, -4)); b.quadTo(*P(w + 18, 2), *P(w + 14, 52)); b.lineTo(*P(w - 8, n * .55))
    if dress:
        b.lineTo(*P(w + 58, n + 150)); b.quadTo(*P(0, n + 176), *P(-w - 58, n + 150))
    else:
        b.lineTo(*P(w + 2, n + 34)); b.quadTo(*P(0, n + 46), *P(-w - 2, n + 34))
    b.lineTo(*P(-w + 8, n * .55)); b.lineTo(*P(-w - 14, 52)); b.quadTo(*P(-w - 18, 2), *P(-36, -4)); b.close()
    c.drawPath(b, linear(P(-w, 100), P(w, 100), [(0, dark(top, .22)), (.5, light(top, .12)), (1, dark(top, .22))])); c.drawPath(b, line(edge, 5))
    if 'collar' in extra:
        for q in (-1, 1):
            p = skia.Path().moveTo(*P(0, 14)); p.lineTo(*P(q * 40, -8)); p.lineTo(*P(q * 62, 38)); p.lineTo(*P(q * 18, 52)); p.close()
            c.drawPath(p, fill(mix('#FFFFFF', '#C9CDD6', gray))); c.drawPath(p, line(mix('#B9C8E8', '#8D93A0', gray), 4))
    elif 'hood' in extra:
        for q in (-1, 1):
            c.drawLine(*P(q * 20, 20), *P(q * 22, 94), line('#FFFFFF', 6))
    elif 'buttons' in extra:
        c.drawLine(*P(0, 14), *P(0, n + 38), line(dark(top, .35), 5))
        for y in (90, 160, 230):
            c.drawCircle(*P(14, y), 7, fill(dark(top, .4)))
    elif 'turtle' in extra:
        p = skia.Path().moveTo(*P(-40, 8)); p.lineTo(*P(-36, -36)); p.lineTo(*P(36, -36)); p.lineTo(*P(40, 8)); p.close(); c.drawPath(p, fill(light(top, .10))); c.drawPath(p, line(edge, 5))
    elif 'tie' in extra:
        p = skia.Path().moveTo(*P(-12, 6)); p.lineTo(*P(12, 6)); p.lineTo(*P(22, 150)); p.lineTo(*P(0, 180)); p.lineTo(*P(-22, 150)); p.close(); c.drawPath(p, fill(mix(leg, '#1D1A2E', .25)))
    elif 'scarf' in extra:
        c.drawLine(*P(26, 20), *P(34, 130), line(leg, 40)); c.drawPath(smooth([P(-52, -4), P(0, 26), P(52, -4)]), line(light(leg, .12), 44))
    if 'stripes' in extra:
        c.save(); c.clipPath(b, doAntiAlias=True)
        for y in range(60, 340, 58):
            c.drawLine(*P(-150, y), *P(150, y), line('#FFFFFF', 20, .55))
        c.restore()
    c.save(); c.translate(*j['head']); c.rotate(j['tilt'])
    if turn < 0:
        c.scale(-1, 1)
    head(c, looks, look, face, t, gray, blink, *gaze); c.restore()
    if hold:
        hold(c, j)
    for s in 'LR':
        if high[s] or front[s] or (s == 'R' and hold):
            arm(s)
    c.restore()
    return j
