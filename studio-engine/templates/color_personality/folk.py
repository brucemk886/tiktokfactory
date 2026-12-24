"""S14 的另外三种人物：monster 毛茸茸的糖果怪兽，fruit 水果脑袋，giant 小头大个子的平涂插画。
动作、表情和默认人物通用；人物 id 不变。每种配一个自己的房间画法，颜色仍跟着分镜选的房间走。"""
import math

import skia

from ..scene_kit import box, dark, fill, light, line, linear, mix, noise, oval, poly, radial, rr, smooth, solve

SIN = math.sin
BODY = dict(
    monster=dict(torso=236, neck=6, headr=118, uarm=142, farm=132, thigh=70, shin=70, shw=138, hipw=74, foot=20),
    fruit=dict(torso=196, neck=26, headr=158, uarm=138, farm=130, thigh=158, shin=158, shw=78, hipw=38, foot=20),
    giant=dict(torso=318, neck=40, headr=66, uarm=196, farm=186, thigh=230, shin=232, shw=132, hipw=66, foot=20))
SIZE = dict(monster=1.26, fruit=1.04, giant=.94)


def eyes(c, f, gap, y, r, ink, lid, gx, gy, white='#FFFFFF', iris='#3A2A40', one=False, lash=False, brow=None):
    for q in ((0,) if one else (-1, 1)):
        x = q * gap; R = r * (1.5 if one else 1)
        if f in ('happy', 'smile', 'shut'):
            up = 1 if f == 'shut' else -1; c.drawPath(skia.Path().moveTo(x - R * .75, y - up * -4).quadTo(x, y + up * R * .95, x + R * .75, y - up * -4), line(ink, r * .30))
        elif f == 'pain' and not one:
            c.drawLine(x - q * R * .7, y - R * .4, x + q * R * .5, y, line(ink, r * .3)); c.drawLine(x - q * R * .7, y + R * .4, x + q * R * .5, y, line(ink, r * .3))
        else:
            k = 1.18 if f == 'wow' else 1; c.save(); c.translate(x, y); c.scale(k, k * max(.1, lid))
            if white:
                c.drawCircle(0, 0, R, fill(white)); c.drawCircle(gx * R * .38, gy * R * .38, R * .60, fill(iris)); c.drawCircle(gx * R * .38, gy * R * .38, R * .34, fill('#140D18')); c.drawCircle(gx * R * .38 + R * .2, gy * R * .38 - R * .24, R * .17, fill('#FFFFFF'))
            else:
                c.drawOval(oval(gx * R * .3, gy * R * .3, R * .42, R * .55), fill(ink))
            c.restore()
            if lash:
                for k in (0, 1):
                    c.drawLine(x + (q or 1) * R * (.75 + .2 * k), y - R * (.7 - .3 * k), x + (q or 1) * R * (1.15 + .25 * k), y - R * (1.1 - .3 * k), line(ink, r * .18))
        if brow:
            up, tilt = {'wow': (1.95, 0), 'sad': (1.45, -.34), 'worry': (1.5, -.34), 'pain': (1.2, .3), 'smug': (1.35, .2)}.get(f, (1.55, 0)); w = q or 1
            c.drawLine(x - R * .7, y - up * R + w * tilt * R, x + R * .7, y - up * R - w * tilt * R, line(brow, r * .28))


def mouth(c, f, y, w, t, ink, teeth=False):
    red = '#7E1F2E'
    if f == 'wow':
        c.drawOval(oval(0, y + 4, w * .42, w * .6), fill(red))
    elif f == 'talk':
        o = w * (.2 + .4 * abs(SIN(t * 10.5) * math.cos(t * 3.7))); c.drawOval(oval(0, y, w * .62, o), fill(red)); c.drawOval(oval(0, y + o * .5, w * .34, o * .4), fill('#E86A78'))
    elif f == 'happy':
        p = skia.Path().moveTo(-w, y - w * .3).quadTo(0, y, w, y - w * .3).cubicTo(w * .8, y + w, -w * .8, y + w, -w, y - w * .3).close(); c.drawPath(p, fill(red)); c.save(); c.clipPath(p, doAntiAlias=True); c.drawOval(oval(0, y + w * .75, w * .55, w * .35), fill('#E86A78'))
        if teeth:
            for q in (-.5, .5):
                c.drawPath(poly((w * (q - .2), y - w * .4), (w * (q + .2), y - w * .4), (w * q, y + w * .22)), fill('#FFFFFF'))
        c.restore()
    elif f in ('sad', 'worry'):
        c.drawPath(skia.Path().moveTo(-w * .6, y + w * .3).quadTo(0, y - w * .4, w * .6, y + w * .3), line(ink, w * .22))
    elif f == 'pain':
        c.drawPath(smooth([(-w * .8, y + 4), (-w * .4, y - 6), (0, y + 4), (w * .4, y - 6), (w * .8, y + 4)]), line(ink, w * .22))
    elif f == 'smug':
        c.drawPath(skia.Path().moveTo(-w * .5, y + 3).quadTo(w * .3, y + w * .3, w * .8, y - w * .3), line(ink, w * .22))
    else:
        c.drawPath(skia.Path().moveTo(-w * .65, y - 2).quadTo(0, y + w * (.55 if f in ('smile', 'shut') else .3), w * .65, y - 2), line(ink, w * .22))
        if teeth:
            c.drawPath(poly((w * .1, y + w * .06), (w * .46, y + w * .04), (w * .3, y + w * .42)), fill('#FFFFFF'))


def fur(c, pts, h, edge, t, spike=13):
    """带毛边的一团：沿轮廓一圈小尖毛。"""
    p = smooth(pts, True); m = skia.PathMeasure(p, True); n = int(m.getLength() // 21); q = skia.Path()
    for i in range(n):
        pos, tan = m.getPosTan(i / n * m.getLength()); pos2, _ = m.getPosTan((i + .5) / n * m.getLength()); k = spike * (1 + .3 * noise(i, 3)) * (1 + .08 * SIN(t * 3 + i))
        a = (pos.x(), pos.y()); b = (pos2.x() + tan.y() * k, pos2.y() - tan.x() * k)
        if not i:
            q.moveTo(*a)
        else:
            q.lineTo(*a)
        q.lineTo(*b)
    q.close(); pen = line(edge, 9); c.drawPath(q, pen); c.drawPath(q, h)
    return p


def draw(c, d, pose, face, t, turn, gray, blink, gaze, hold):
    kind = d['kind']; j = solve(pose, BODY[kind]); z = SIZE[kind]; tone = lambda h, k=.92: mix(h, '#8D93A0', gray * k)
    c.save(); c.scale(turn * z, z)
    high = {s: j['ha' + s][1] < j['chest'][1] - 20 for s in 'LR'}; front = {s: abs(j['ha' + s][0] - j['hip'][0]) < 120 and not high[s] for s in 'LR'}
    arm, body, head = PARTS[kind](c, d, j, face, t, blink, gaze, tone)
    for s in 'LR':
        if not (high[s] or front[s] or s == 'R' and hold):
            arm(s)
    body(); c.save(); c.translate(*j['head']); c.rotate(j['tilt'])
    if turn < 0:
        c.scale(-1, 1)
    head(); c.restore()
    if hold:
        hold(c, j)
    for s in 'LR':
        if high[s] or front[s] or s == 'R' and hold:
            arm(s)
    c.restore()


def monster(c, d, j, f, t, lid, gaze, tone):
    h, spot, horn = tone(d['color']), tone(d['spot']), tone(d.get('horn', '#FFF0C8')); e = light(h, .45); shape = d.get('shape', 'egg')

    def arm(s):
        q = -1 if s == 'L' else 1; a, b, w = j['sh' + s], j['el' + s], j['ha' + s]; p = skia.Path().moveTo(a[0] - q * 34, a[1] + 40).quadTo(*b, *w)
        c.drawPath(p, line(e, 65)); c.drawPath(p, line(dark(h, .07), 56))
        for k in (-26, 0, 26):
            c.drawCircle(w[0] + k, w[1] + (18 if w[1] > b[1] else -18), 17, fill(e)); c.drawCircle(w[0] + k, w[1] + (18 if w[1] > b[1] else -18), 13, fill(spot))
        c.drawCircle(*w, 31, fill(dark(h, .07)))

    def body():
        for s in 'LR':
            q = -1 if s == 'L' else 1; x, y = j['ft' + s]; c.drawLine(*j['hp' + s], x, y - 10, line(e, 79)); c.drawLine(*j['hp' + s], x, y - 10, line(dark(h, .14), 70)); c.drawOval(oval(x + q * 12, y + 6, 60, 24), fill(e)); c.drawOval(oval(x + q * 12, y + 6, 55, 20), fill(spot))
        (hx, hy), (x, y) = j['hip'], j['head']; w, top = {'egg': (176, 126), 'tall': (138, 128), 'wide': (208, 170), 'pear': (200, 104)}[shape]; m = ((hx + x) / 2, (hy + y) / 2)
        if d.get('tail'):
            c.drawPath(smooth([(hx - 100, hy), (hx - 220, hy + 10), (hx - 260, hy - 70 + 16 * SIN(t * 4))]), line(e, 57)); c.drawPath(smooth([(hx - 100, hy), (hx - 220, hy + 10), (hx - 260, hy - 70 + 16 * SIN(t * 4))]), line(dark(h, .1), 48))
        fur(c, [(x, y - 126), (x + top * .78, y - 84), (x + top, y + 10), (m[0] + (w + top) / 2, m[1]), (hx + w, hy - 26), (hx + w * .66, hy + 62), (hx, hy + 76), (hx - w * .66, hy + 62), (hx - w, hy - 26), (m[0] - (w + top) / 2, m[1]), (x - top, y + 10), (x - top * .78, y - 84)], linear((0, y - 130), (0, hy + 70), [(0, light(h, .16)), (1, dark(h, .16))]), e, t)
        c.drawOval(oval(hx + (x - hx) * .22, hy - 62, w * .60, 100), fill(light(spot, .12), .9))
        for i in range(3):
            c.drawPath(smooth([(hx - 40 + i * 12, hy - 96 + i * 38), (hx + (x - hx) * .2, hy - 84 + i * 38), (hx + 40 - i * 12, hy - 96 + i * 38)]), line(dark(spot, .16), 6, .6))

    def head():
        kind = d.get('top', 'horns')
        for q in (-1, 1):
            c.save(); c.scale(q, 1)
            if kind == 'horns':
                p = skia.Path().moveTo(44, -112).cubicTo(60, -190, 120, -200, 138, -230).cubicTo(150, -150, 118, -96, 92, -78).close(); c.drawPath(p, fill(horn)); c.drawPath(p, line(dark(horn, .3), 5)); c.drawLine(76, -150, 112, -132, line(dark(horn, .2), 6))
            elif kind == 'ears':
                c.save(); c.translate(100, -84); c.rotate(28 + 5 * SIN(t * 3)); c.drawOval(oval(30, -40, 40, 84), fill(e)); c.drawOval(oval(30, -40, 36, 80), fill(h)); c.drawOval(oval(30, -36, 19, 54), fill(spot)); c.restore()
            elif kind == 'stalks':
                a = 58 + 7 * SIN(t * 2.4); c.drawPath(smooth([(26, -112), (36, -160), (a, -196)]), line(dark(h, .2), 13)); c.drawCircle(a, -204, 25, fill(spot)); c.drawCircle(a, -204, 25, line(e, 5))
            c.restore()
        if kind == 'mohawk':
            for i in range(7):
                a = -48 + i * 16; c.save(); c.rotate(a + 2 * SIN(t * 3 + i)); c.drawPath(poly((-19, -112), (0, -196 - 16 * (i % 2)), (19, -112)), fill(spot)); c.restore()
        one = d.get('eye') == 1; eyes(c, f, 45, -16, 34, '#3A2028', lid, *gaze, iris=d.get('iris', '#4A7BD0'), one=one, lash=d.get('lash'), brow=dark(h, .45))
        if d.get('glasses'):
            for q in (-1, 1):
                c.drawCircle(q * 45, -16, 42, line('#33406B', 7))
        for q in (-1, 1):
            c.drawOval(oval(q * 84, 34, 20, 12), fill('#FF6E8E', .45))
        mouth(c, f, 56, 40, t, '#3A2028', True)
    return arm, body, head


def fruit(c, d, j, f, t, lid, gaze, tone):
    kind, top, leg = d['fruit'], tone(d['top']), tone(d['legs']); ink = '#2E2338'; glove = tone('#FFFFFF'); skin = tone(d['color']); leaf = tone('#4FA64E')

    def stick(a, b, h, w, q):
        p = skia.Path().moveTo(*a).lineTo(*b).lineTo(*h); c.drawPath(p, line('#FFFFFF', w + 8, .85)); c.drawPath(p, line(q, w))

    def arm(s):
        q = -1 if s == 'L' else 1; a, b, h = j['sh' + s], j['el' + s], j['ha' + s]; stick(a, b, h, 24, dark(skin, .12)); m = (a[0] + (b[0] - a[0]) * .55, a[1] + (b[1] - a[1]) * .55); c.drawLine(*a, *m, line(dark(top, .08), 44)); c.drawCircle(*h, 31, fill(dark(glove, .16))); c.drawCircle(*h, 27, fill(glove))
        for k in (-14, 0, 14):
            c.drawCircle(h[0] + k, h[1] + (17 if h[1] > b[1] else -17), 11, fill(glove))

    def body():
        for s in 'LR':
            q = -1 if s == 'L' else 1; stick(j['hp' + s], j['kn' + s], j['ft' + s], 26, dark(skin, .12)); x, y = j['ft' + s]
            if not d.get('dress'):
                k = j['kn' + s]; c.drawLine(*j['hp' + s], j['hp' + s][0] + (k[0] - j['hp' + s][0]) * .62, j['hp' + s][1] + (k[1] - j['hp' + s][1]) * .62, line(leg, 60, cap=skia.Paint.kButt_Cap))
            c.drawRRect(rr(x - 30 + q * 8, y - 14, x + 46 + q * 8 - (16 if q < 0 else 0), y + 24, 18), fill(tone(d.get('shoes', '#E5404F')))); c.drawRect(box(x - 26 + q * 8, y + 14, x + 40 + q * 8 - (16 if q < 0 else 0), y + 24), fill('#FFFFFF'))
        ch, hp = j['chest'], j['hip']; dx, dy = hp[0] - ch[0], hp[1] - ch[1]; n = math.hypot(dx, dy) or 1; ux, uy = dx / n, dy / n; P = lambda a, b: (ch[0] + uy * a + ux * b, ch[1] - ux * a + uy * b); w = 88
        b = skia.Path().moveTo(*P(-w + 20, -6)); b.lineTo(*P(w - 20, -6)); b.quadTo(*P(w + 4, 6), *P(w, 60)); b.lineTo(*P(w + (54 if d.get('dress') else -6), n + (104 if d.get('dress') else 26))); b.lineTo(*P(-w - (54 if d.get('dress') else -6), n + (104 if d.get('dress') else 26))); b.lineTo(*P(-w, 60)); b.quadTo(*P(-w - 4, 6), *P(-w + 20, -6)); b.close()
        c.drawPath(b, linear(P(-w, 100), P(w, 100), [(0, dark(top, .18)), (.5, light(top, .12)), (1, dark(top, .18))])); c.save(); c.clipPath(b, doAntiAlias=True)
        if d.get('wear') == 'stripes':
            for y in range(40, 360, 56):
                c.drawLine(*P(-190, y), *P(190, y), line('#FFFFFF', 22, .7))
        elif d.get('wear') == 'dots':
            for i in range(-3, 4):
                for k in range(7):
                    c.drawCircle(*P(i * 50 + 25 * (k % 2), 36 + k * 46), 10, fill('#FFFFFF', .8))
        elif d.get('wear') == 'vest':
            c.drawPath(poly(P(-34, -10), P(34, -10), P(0, 130)), fill('#FFFFFF')); c.drawPath(poly(P(-10, 0), P(10, 0), P(15, 84), P(0, 104), P(-15, 84)), fill(tone('#E5404F')))
        c.restore(); c.drawPath(b, line('#FFFFFF', 5, .85))

    def head():
        G = lambda h, r=170: radial((-40, -50), r * 1.35, [(0, light(h, .30)), (.55, h), (1, dark(h, .20))]); out = lambda p, h: (c.drawPath(p, G(h)), c.drawPath(p, line(light(h, .55), 5)))
        ey, gap = 0, 48
        if kind == 'strawberry':
            out(smooth([(0, -134), (96, -140), (152, -70), (124, 40), (56, 128), (0, 156), (-56, 128), (-124, 40), (-152, -70), (-96, -140)], True), skin)
            for x, y in ((-106, -64), (-52, -100), (6, -108), (62, -100), (110, -60), (-92, 22), (96, 24), (-50, 92), (48, 96), (0, 128)):
                c.drawOval(oval(x, y, 6, 10), fill('#FFE38A'))
            for i in range(7):
                c.save(); c.translate(0, -138); c.rotate(-96 + i * 32 + 2 * SIN(t * 2 + i)); c.drawPath(smooth([(0, 6), (-25, -38), (0, -92), (25, -38)], True), fill(leaf if i % 2 else dark(leaf, .15))); c.restore()
        elif kind == 'orange':
            p = skia.Path().addCircle(0, 0, 148); out(p, skin)
            for i in range(26):
                a, r = i * 2.4, 134 * math.sqrt((i + .5) / 26); c.drawCircle(math.cos(a) * r, SIN(a) * r, 4, fill(dark(skin, .2), .55))
            c.drawLine(0, -142, 8, -182, line('#7A5236', 15)); c.save(); c.translate(8, -168); c.rotate(24 + 5 * SIN(t * 2)); c.drawPath(smooth([(0, 0), (44, -36), (104, -22), (52, 16)], True), fill(leaf)); c.restore()
        elif kind == 'pear':
            out(smooth([(0, -190), (52, -170), (72, -96), (120, -10), (138, 70), (86, 144), (0, 158), (-86, 144), (-138, 70), (-120, -10), (-72, -96), (-52, -170)], True), skin); c.drawLine(0, -184, 14, -232, line('#7A5236', 14)); c.save(); c.translate(12, -214); c.rotate(14 + 5 * SIN(t * 2)); c.drawPath(smooth([(0, 0), (40, -34), (96, -20), (48, 14)], True), fill(leaf)); c.restore(); ey = 22
        elif kind == 'pineapple':
            for i in range(9):
                a = -64 + i * 16; c.save(); c.translate(0, -120); c.rotate(a + 2 * SIN(t * 2 + i)); c.drawPath(poly((-24, 10), (0, -150 + abs(a)), (24, 10)), fill(leaf if i % 2 else dark(leaf, .18))); c.restore()
            p = smooth([(0, -146), (86, -122), (124, -20), (110, 90), (54, 150), (-54, 150), (-110, 90), (-124, -20), (-86, -122)], True); out(p, skin); c.save(); c.clipPath(p, doAntiAlias=True)
            for i in range(-6, 7):
                c.drawLine(i * 48 - 200, -200, i * 48 + 200, 200, line(dark(skin, .22), 5, .7)); c.drawLine(i * 48 + 200, -200, i * 48 - 200, 200, line(dark(skin, .22), 5, .7))
            c.restore(); c.drawOval(oval(0, 20, 94, 78), fill(light(skin, .22)))
        else:                                        # 牛油果
            p = smooth([(0, -186), (62, -160), (92, -70), (138, 40), (112, 124), (0, 162), (-112, 124), (-138, 40), (-92, -70), (-62, -160)], True); out(p, skin); c.save(); c.scale(.82, .84); c.drawPath(p, fill(tone('#E6EE9C'))); c.restore(); c.drawCircle(0, 106, 40, radial((-10, 92), 48, [(0, '#C68A5A'), (1, '#7A4A2C')])); ey = -34
        eyes(c, f, gap, ey, 31, ink, lid, *gaze, iris=d.get('iris', '#4A3020'), lash=d.get('lash'), brow=dark(skin, .55))
        if d.get('glasses'):
            for q in (-1, 1):
                c.drawCircle(q * gap, ey, 41, line('#33406B', 7))
            c.drawLine(-8, ey, 8, ey, line('#33406B', 7))
        for q in (-1, 1):
            c.drawOval(oval(q * 86, ey + 44, 20, 12), fill('#FF4E6E', .40))
        mouth(c, f, ey + 62 - (14 if kind == 'avocado' else 0), 30, t, ink)
    return arm, body, head


def giant(c, d, j, f, t, lid, gaze, tone):
    skin, hair, top, leg = (tone(d[k]) for k in ('skin', 'hair', 'top', 'legs')); shoe = tone(d.get('shoes', '#2A2140')); BUTT = skia.Paint.kButt_Cap

    def taper(a, b, h, w0, w1, w2, q):
        """两节由粗到细的肢体，关节是圆的。"""
        for (x, y), (x2, y2), u, v in ((a, b, w0, w1), (b, h, w1, w2)):
            n = math.hypot(x2 - x, y2 - y) or 1; ax, ay = (y2 - y) / n, -(x2 - x) / n; c.drawPath(poly((x + ax * u, y + ay * u), (x2 + ax * v, y2 + ay * v), (x2 - ax * v, y2 - ay * v), (x - ax * u, y - ay * u)), fill(q)); c.drawCircle(x, y, u, fill(q)); c.drawCircle(x2, y2, v, fill(q))

    def arm(s):
        q = -1 if s == 'L' else 1; a, b, h = j['sh' + s], j['el' + s], j['ha' + s]; a = (a[0] - q * 34, a[1] + 34); taper(a, b, h, 56, 46, 27, dark(top, .14) if q < 0 else light(top, .10))
        n = math.hypot(h[0] - b[0], h[1] - b[1]) or 1; ux, uy = (h[0] - b[0]) / n, (h[1] - b[1]) / n; c.drawLine(*h, h[0] + ux * 34, h[1] + uy * 34, line(skin, 46)); c.drawLine(h[0] + ux * 6, h[1] + uy * 6, h[0] + ux * 20 + uy * 32, h[1] + uy * 20 - ux * 32, line(skin, 19))

    def body():
        for s in 'LR':
            q = -1 if s == 'L' else 1; a, b, h = j['hp' + s], j['kn' + s], j['ft' + s]; taper(a, b, h, 84, 60, 32, leg if q < 0 else dark(leg, .16)); c.drawRect(box(h[0] - 24, h[1] - 30, h[0] + 24, h[1] - 4), fill(skin)); c.drawPath(skia.Path().moveTo(h[0] - 34, h[1] + 24).lineTo(h[0] - 32, h[1] - 14).cubicTo(h[0] + 14, h[1] - 26, h[0] + q * 70, h[1] - 4, h[0] + q * 78, h[1] + 24).close(), fill(shoe))
        ch, hp = j['chest'], j['hip']; dx, dy = hp[0] - ch[0], hp[1] - ch[1]; n = math.hypot(dx, dy) or 1; ux, uy = dx / n, dy / n; P = lambda a, b: (ch[0] + uy * a + ux * b, ch[1] - ux * a + uy * b)
        c.drawLine(*j['head'], *P(0, 20), line(dark(skin, .16), 50, cap=BUTT)); hem = n + (190 if d.get('dress') else 40); w = 176 if d.get('dress') else 148
        b = smooth([P(0, -8), P(96, 4), P(146, 70), P(128, n * .5), P(w, hem - 20), P(0, hem + 14), P(-w, hem - 20), P(-128, n * .5), P(-146, 70), P(-96, 4)], True); c.drawPath(b, fill(top)); c.save(); c.clipPath(b, doAntiAlias=True); k = d.get('wear', ''); tr = tone(d.get('trim', '#FFFFFF'))
        if k == 'stripes':
            for y in range(50, 620, 84):
                c.drawLine(*P(-260, y), *P(260, y), line(tr, 36, cap=BUTT))
        elif k == 'dots':
            for i in range(-3, 4):
                for m in range(9):
                    c.drawCircle(*P(i * 82 + 41 * (m % 2), 30 + m * 62), 19, fill(tr))
        elif k == 'half':
            c.drawLine(*P(-300, n * .74 + 200), *P(300, n * .74 + 200), line(tr, 400, cap=BUTT))
        elif k == 'coat':
            c.drawPath(poly(P(-50, -20), P(50, -20), P(26, hem + 30), P(-26, hem + 30)), fill(tr))
        c.drawPath(b, linear(P(20, 0), P(170, 0), [(0, '#1B0F2A', 0), (1, '#1B0F2A', .16)])); c.restore()

    def head():
        k = d.get('style', ''); h2 = dark(hair, .12); s = 5 * SIN(t * 2)
        if k == 'cloud':
            for x, y, r in ((-58, -10, 48), (-64, -70, 54), (-10, -108, 60), (56, -80, 54), (70, -18, 44), (0, -50, 66)):
                c.drawCircle(x, y, r, fill(h2))
        elif k == 'flow':
            c.drawPath(smooth([(0, -98), (64, -80), (70, -10), (40, 20), (-40, 40), (-70, 110), (-130 + s, 190), (-230 + s, 200), (-290 + s * 2, 130), (-200 + s, 120), (-130, 50), (-96, -40)], True), fill(h2))
        elif k == 'bun':
            c.drawCircle(-10, -112, 42, fill(h2))
        elif k == 'tail':
            c.drawPath(smooth([(-30, -80), (-130, -100), (-190 + s, -20), (-160 + s * 2, 90), (-126, 20), (-90, -20)], True), fill(h2))
        c.drawPath(smooth([(0, -76), (52, -58), (62, 0), (48, 56), (0, 80), (-48, 56), (-62, 0), (-52, -58)], True), fill(skin))
        if d.get('beard'):
            c.drawPath(smooth([(-64, 2), (-40, 26), (0, 22), (40, 26), (64, 2), (56, 78), (0, 122), (-56, 78)], True), fill(hair))
        T = {'cloud': [(-62, -16), (-70, -70), (0, -92), (70, -70), (62, -16), (34, -48), (-30, -46)], 'flow': [(-68, 24), (-78, -50), (-20, -96), (56, -80), (70, -10), (40, -44), (-20, -52), (-52, -20)], 'bun': [(-64, -8), (-60, -66), (0, -88), (60, -66), (64, -8), (30, -54), (-30, -54)], 'tail': [(-66, 0), (-68, -60), (-6, -94), (62, -74), (66, -20), (20, -56), (-44, -30)], 'flat': [(-66, -4), (-76, -74), (-10, -106), (84, -96), (72, -40), (62, -10), (44, -48), (-44, -44)], 'swoop': [(-66, -4), (-74, -70), (-30, -112), (60, -118), (104, -78), (62, -52), (62, -14), (40, -50), (-40, -42)]}.get(k)
        if T:
            c.drawPath(smooth(T, True), fill(hair))
        ink = '#2A1830'; eyes(c, f, 24, 2, 17, ink, lid, *gaze, white=None, lash=d.get('lash'), brow=dark(hair, .3) if k else ink)
        if d.get('glasses'):
            for q in (-1, 1):
                c.drawCircle(q * 24, 2, 20, line(ink, 5))
        c.drawPath(poly((0, 4), (13, 30), (-4, 30)), fill(dark(skin, .2)))
        for q in (-1, 1):
            c.drawCircle(q * 40, 28, 11, fill('#FF5E6E', .45))
        if not (d.get('beard') and f == 'calm'):
            mouth(c, f, 48, 19, t, ink)
    return arm, body, head


PARTS = dict(monster=monster, fruit=fruit, giant=giant)


# ---------------------------------------------------------------- 房间
def candy(c, W, H, a, b, floor, name):
    """糖果乐园：棉花糖云、棒棒糖树、奶油山坡。"""
    c.drawRect(box(0, 0, W, H), linear((0, 0), (0, H * .8), [(0, a), (1, light(b, .18))])); g = H * .775
    for i in range(6):
        x, y = W * (.08 + .19 * i), H * (.16 + .13 * noise(i, 2) + .10 * (i % 2))
        c.saveLayerAlpha(None, 96)
        for dx, dy, r in ((-70, 6, 48), (-20, -18, 66), (48, 0, 54), (0, 20, 60)):
            c.drawCircle(x + dx, y + dy, r, fill('#FFFFFF'))
        c.restore()
    c.drawPath(smooth([(-80, g - 60), (W * .2, g - 220), (W * .5, g - 90), (W * .8, g - 260), (W + 80, g - 80)]).lineTo(W + 80, H).lineTo(-80, H), fill(mix(b, '#FFFFFF', .26)))
    for i, (x, y, r) in enumerate(((.07, -330, 100), (.24, -210, 66), (.80, -240, 74), (.94, -400, 112))):
        x, y = x * W, g + y; c.drawLine(x, y, x, g + 40, line('#FFFFFF', 22)); h = ('#FF6F9F', '#FFC83D', '#5CC8E8', '#A57BE8')[i]; c.drawCircle(x, y, r, fill(h)); p = [(x + (r * .92 * k / 40) * math.cos(k * .42), y + (r * .92 * k / 40) * SIN(k * .42)) for k in range(41)]; c.drawPath(smooth(p), line('#FFFFFF', r * .17, .85))
    f = mix(floor, '#FF9EC4', .45); c.drawPath(smooth([(-80, g + 20), (W * .3, g - 34), (W * .66, g + 24), (W + 80, g - 24)]).lineTo(W + 80, H).lineTo(-80, H), linear((0, g), (0, H), [(0, light(f, .18)), (1, dark(f, .12))]))
    for i in range(70):
        x, y = W * noise(i, 5), g + 50 + (H - g) * noise(i, 6); c.save(); c.translate(x, y); c.rotate(360 * noise(i, 7)); c.drawRRect(rr(-17, -5, 17, 5, 5), fill(('#FFFFFF', '#FFC83D', '#5CC8E8', '#FF6F9F')[i % 4], .9)); c.restore()


def market(c, W, H, a, b, floor, name):
    """水果摊：条纹棚、木架上的果篮、格子桌布一样的地面。"""
    c.drawRect(box(0, 0, W, H), linear((0, 0), (0, H * .8), [(0, a), (1, b)])); g = H * .775
    for i in range(16):                              # 放射光
        t = i / 16 * math.tau; c.drawPath(poly((W / 2, H * .5), (W / 2 + 2600 * math.cos(t), H * .5 + 2600 * SIN(t)), (W / 2 + 2600 * math.cos(t + .19), H * .5 + 2600 * SIN(t + .19))), fill('#FFFFFF', .10))
    wood = '#B9794E'
    for s in (0, 1):
        x0, x1 = (-20, W * .27) if not s else (W * .73, W + 20)
        for k in range(3):
            y = g - 90 - k * 230; c.drawRect(box(x0, y, x1, y + 24), fill(wood)); c.drawRect(box(x0, y + 24, x1, y + 34), fill(dark(wood, .3)))
            for i in range(5):
                x = x0 + 44 + i * (x1 - x0 - 70) / 4; h = ('#E5404F', '#F59A2E', '#7CB83E', '#8E5AB0', '#FFD23F')[(i + k * 2 + s) % 5]; c.drawCircle(x, y - 34, 37, fill(h)); c.drawCircle(x - 11, y - 46, 9, fill('#FFFFFF', .5)); c.drawLine(x, y - 68, x + 7, y - 82, line('#4F7A3E', 7))
    for i in range(-1, 14):
        x = i * W / 13; p = skia.Path().moveTo(x, 0).lineTo(x + W / 13, 0).lineTo(x + W / 13, 400).cubicTo(x + W / 13, 470, x, 470, x, 400).close(); c.drawPath(p, fill('#FFFFFF' if i % 2 else mix('#E5404F', a, .25)))
    c.drawRect(box(0, g, W, H), fill(mix(floor, '#FFFFFF', .55)))
    for i in range(20):
        for k in range(8):
            if (i + k) % 2:
                q0, q1 = 1 + k * .16, 1 + (k + 1) * .16; y0, y1 = g + k * 74, g + (k + 1) * 74; X = lambda u, q: W / 2 + (u * W / 14 - W * .7) * q; c.drawPath(poly((X(i, q0), y0), (X(i + 1, q0), y0), (X(i + 1, q1), y1), (X(i, q1), y1)), fill(mix(floor, '#E5404F', .35), .8))


def collage(c, W, H, a, b, floor, name):
    """平涂插画：大圆太阳、不规则色块、巨大的叶子。"""
    c.drawRect(box(0, 0, W, H), fill(mix(a, b, .5))); g = H * .775; x, y = W * .64, H * .40; c.drawCircle(x, y, W * .33, fill(light(b, .30)))
    c.drawPath(smooth([(-60, H * .30), (W * .22, H * .24), (W * .38, H * .40), (W * .24, H * .56), (W * .36, g), (-60, g + 50)], True), fill(dark(a, .12)))
    c.drawPath(smooth([(W + 60, H * .52), (W * .82, H * .50), (W * .70, H * .64), (W * .80, g + 40), (W + 60, g + 50)], True), fill(mix(a, '#FFB98A', .45)))
    c.drawRect(box(0, g, W, H), fill(floor)); c.drawPath(smooth([(-60, g + 60), (W * .3, g + 10), (W * .7, g + 70), (W + 60, g + 20)]).lineTo(W + 60, H).lineTo(-60, H), fill(dark(floor, .10)))
    for x, s, h, q in ((.13, 1.35, '#2F7A6B', 1), (.90, 1.55, '#E8705F', -1), (.99, 1.1, '#F2B93B', -1), (.01, 1.0, '#F2B93B', 1)):
        c.save(); c.translate(x * W, g + 60); c.scale(s * q, s); c.drawLine(0, 0, 0, -420, line(dark(h, .2), 11))
        for i in range(5):
            for m in (-1, 1):
                c.save(); c.translate(0, -90 - i * 74); c.scale(m, 1); c.rotate(-34); c.drawPath(smooth([(0, 0), (60, -40), (150 - i * 14, -26), (76, 22)], True), fill(h if m > 0 else dark(h, .14))); c.restore()
        c.restore()


ROOMS = dict(candy=candy, market=market, collage=collage)
