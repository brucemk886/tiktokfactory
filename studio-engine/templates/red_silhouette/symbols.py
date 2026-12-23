"""人物身后的暗色大图标（ink 暗色），以及少数用亮色画的手持物（hot 亮色）。
每个函数画在以 (0,0) 为中心、约 ±250 的范围里。p：u 出现后的秒数，t 时间，at 变化时刻（绝对秒，可选）。"""
import math

import skia

from ..scene_kit import box, clamp, ease, fill, font, heart_path, lerp, line, noise, oval, poly, pop, rr, smooth, text, trim
from .figure import effect, figure, pose

W = 15
K = '#000000'


def _k(p, d=.6):
    return ease((p['t'] - p['at']) / d) if p.get('at') else 0.0


def _head(x=0, y=0, s=1.0):
    """朝右的侧脸轮廓。"""
    h = skia.Path().moveTo(-96, 262).cubicTo(-90, 196, -96, 168, -128, 120).cubicTo(-196, 10, -160, -200, 24, -206).cubicTo(150, -210, 196, -110, 190, -20)
    h.cubicTo(190, 8, 222, 46, 230, 66).cubicTo(234, 80, 214, 86, 204, 88).cubicTo(214, 112, 204, 120, 200, 128).cubicTo(208, 150, 204, 190, 164, 192).cubicTo(116, 196, 92, 190, 88, 262)
    m = skia.Matrix.Translate(x, y); m.preScale(s, s); h.transform(m)
    return h


def _man(c, p, name, x, y, size, turn=1, look='', face='', tool=None, fx='', hold=0.0):
    """巨大的暗色人影。"""
    t = p['t'] + hold
    c.save(); c.translate(x, y); c.scale(size * turn, size)
    view, q = pose(name, t, p['u'])
    j = figure(c, view, q, p['ink'], look, face, t, (lambda c, j: tool(c, j, p['ink'], t)) if tool else None)
    if fx:
        c.save(); c.translate(*j['head']); effect(c, fx, p['ink'], t); c.restore()
    c.restore()


def crowd(c, p):
    """背后一群人边推搡边哄笑，其中一个笑弯了腰。"""
    _man(c, p, 'walk', 372, 330, 1.12, -1, 'hat', tool=None)
    _man(c, p, 'giggle', -352, 330, 1.18, 1, '', 'laugh')
    _man(c, p, 'guffaw', 104, 330, 1.18, -1, '', 'laugh', fx='ache')
    _man(c, p, 'nudge', -172, 330, 1.18, 1, '', 'laugh', hold=.7)


def giant_walk(c, p):
    """巨大的影子若无其事地走开。"""
    _man(c, p, 'walk', 40 + 16 * p['u'], 330, 1.36)


def giant_wave(c, p):
    """戴着笑脸、打着领带的影子在挥手。"""
    _man(c, p, 'wave', 70, 330, 1.36, 1, 'smiley', 'laugh')


def giant_fight(c, p):
    """影子挥着拳头，火气越来越大。"""
    _man(c, p, 'fight', -30, 330, 1.34, 1, fx='scribble')


def giant_loom(c, p):
    """影子俯下身，整个压过来。"""
    _man(c, p, 'loom', -110, 330, 1.34, 1, fx='scribble')


def giant_haul(c, p):
    """影子抱着大石头，一步一步往前挪。"""
    from .props import rock
    _man(c, p, 'haul', 0, 330, 1.34, 1, tool=rock, fx='sweat')


def giant_calm(c, p):
    """安静站着的影子，向外散着波纹。"""
    _man(c, p, 'stand', 0, 330, 1.36)
    for i in range(13):
        c.save(); c.translate(0, -20); c.rotate(-120 + i * 20); r = 258 + 14 * math.sin(p['t'] * 3 + i)
        c.drawPath(smooth([(11 * math.sin(k * 1.6 + p['t'] * 5), -r - k * 13) for k in range(7)]), line(p['ink'], 9)); c.restore()


def swears(c, p):
    """难听的话变成气泡，一个个冒出来。"""
    f = font('Outfit-SemiBold', 112)
    for i, (x, y, w, h, s) in enumerate(((-70, -120, 210, 86, '#?!*'), (190, 60, 96, 34, ''), (-230, 70, 84, 32, ''))):
        k = pop(clamp(p['u'] / .3 - i * .8))
        if k <= 0:
            continue
        c.save(); c.translate(x, y + 7 * math.sin(p['t'] * 2 + i * 2)); c.scale(k, k)
        c.drawRRect(rr(-w, -h, w, h, h), fill(p['ink'])); c.drawPath(poly((-w * .5, h - 8), (-w * .1, h - 8), (-w * .5, h + 44)), fill(p['ink']))
        if s:
            for n, ch in enumerate(s):
                text(c, ch, -126 + n * 84, 40 + 5 * math.sin(p['t'] * 9 + n * 2), f, fill(K))
        c.restore()


def unplugged(c, p):
    """拔掉的插头：没电了。"""
    ink, t = p['ink'], p['t']
    k = ease(p['u'] / .7)
    c.drawRRect(rr(60, -120, 230, 110, 34), line(ink, W))
    for y in (-46, 34):
        c.drawCircle(128, y, 13, fill(ink))
    c.drawCircle(145, -5, 66, line(ink, 9))
    c.save(); c.translate(-60 - 70 * k, 30 + 60 * k + 8 * math.sin(t * 2)); c.rotate(26 * k)
    c.drawRRect(rr(-70, -46, 24, 46, 20), fill(ink)); c.drawLine(24, -22, 66, -22, line(ink, 14)); c.drawLine(24, 22, 66, 22, line(ink, 14))
    c.drawPath(skia.Path().moveTo(-70, 0).cubicTo(-190, 0, -90, 170, -210, 190), line(ink, W)); c.restore()
    if math.sin(t * 9) > .2:
        for a in (-.5, 0, .5):
            c.drawLine(26 - 26 * math.cos(a), 26 * math.sin(a) - 30, 26 - 54 * math.cos(a), 54 * math.sin(a) - 30, line(ink, 8))


def arrows(c, p):
    """箭雨落下来，在伞面上弹开。"""
    for i in range(9):
        k = (p['t'] * .95 + noise(i, 1)) % 1
        x = -280 + 70 * i
        top = 120 + abs(x) * .32
        y = -190 + (top + 190) * min(1, k * 1.5)
        a = clamp(k * 9) if k < .66 else 1 - (k - .66) / .34
        c.save(); c.translate(x, y - (70 * (k - .66) if k > .66 else 0)); c.rotate(0 if k < .66 else (k - .66) * 260 * (1 if i % 2 else -1))
        c.drawLine(0, -110, 0, -10, line(p['ink'], 11, a)); c.drawPath(poly((-20, -26), (0, 6), (20, -26)), fill(p['ink'], a))
        for d in (0, 18):
            c.drawPath(skia.Path().moveTo(-16, -122 + d).lineTo(0, -106 + d).lineTo(16, -122 + d), line(p['ink'], 7, a))
        c.restore()


def frozen(c, p):
    """脑袋里结冰：麻木。"""
    c.drawPath(trim(_head(-20, 0), ease(p['u'] / .8)), line(p['ink'], W))
    c.save(); c.translate(0, -50); c.rotate(p['t'] * 9)
    k = pop(clamp(p['u'] / .4 - .8))
    for i in range(6):
        c.save(); c.rotate(i * 60); c.drawLine(0, 0, 0, -112 * k, line(p['ink'], W))
        for y in (-56, -84):
            c.drawPath(skia.Path().moveTo(-24 * k, (y - 22) * k).lineTo(0, y * k).lineTo(24 * k, (y - 22) * k), line(p['ink'], 11))
        c.restore()
    c.restore()


def fuel(c, p):
    """油表指针掉到 E。"""
    ink = p['ink']
    c.drawPath(skia.Path().addArc(oval(0, 90, 230, 230), 180, 180), line(ink, W)); c.drawLine(-230, 90, 230, 90, line(ink, W))
    for i in range(7):
        a = math.radians(180 + 30 * i)
        c.drawLine(math.cos(a) * 200, 90 + math.sin(a) * 200, math.cos(a) * 166, 90 + math.sin(a) * 166, line(ink, 11))
    f = font('Outfit-SemiBold', 70); text(c, 'E', -128, 66, f, fill(ink)); text(c, 'F', 128, 66, f, fill(ink))
    a = math.radians(lerp(312, 188, ease(p['u'] / 1.5)) + (2.5 * math.sin(p['t'] * 13) if p['u'] > 1.4 else 0))
    c.drawLine(0, 90, math.cos(a) * 176, 90 + math.sin(a) * 176, line(p['hot'], 10)); c.drawCircle(0, 90, 24, fill(ink))


def hands(c, p):
    """深夜里，影子般的手慢慢伸过来。"""
    ink, t = p['ink'], p['t']
    c.drawPath(skia.Op(skia.Path().addCircle(0, -170, 70), skia.Path().addCircle(34, -190, 60), skia.PathOp.kDifference_PathOp), fill(ink))
    k = ease(clamp((t - p['at']) / 1.4 if p.get('at') else p['u'] / 1.6))
    for s in (-1, 1):
        c.save(); c.scale(s, 1); c.translate(420 - 170 * k, 20 + 8 * math.sin(t * 2 + s)); c.rotate(-10 + 4 * math.sin(t * 1.7 + s))
        c.drawPath(poly((240, -40), (20, -34), (20, 60), (240, 80)), fill(ink)); c.drawCircle(20, 13, 48, fill(ink))
        for i, (a, n) in enumerate(((-34, 104), (-13, 132), (6, 128), (25, 108))):
            r = math.radians(180 + a + 6 * math.sin(t * 4 + i)); q = math.radians(180 + a - 34 * (1 - .5 * k))
            x, y = 20 + math.cos(r) * n * .62, 13 + math.sin(r) * n * .62
            c.drawPath(skia.Path().moveTo(20, 13).lineTo(x, y).lineTo(x + math.cos(q) * n * .55, y + math.sin(q) * n * .55), line(ink, 23))
        c.restore()


def cassette(c, p):
    """磁带倒回去重放。"""
    ink, t = p['ink'], p['t']
    c.drawRRect(rr(-250, -160, 250, 160, 34), line(ink, W)); c.drawRRect(rr(-160, -70, 160, 60, 60), line(ink, W))
    for x, r in ((-94, 34 + 16 * (.5 + .5 * math.sin(t))), (94, 34 + 16 * (.5 - .5 * math.sin(t)))):
        c.drawCircle(x, -5, r, line(ink, 9)); c.save(); c.translate(x, -5); c.rotate(-t * 210)
        for i in range(3):
            c.rotate(120); c.drawLine(0, 9, 0, 28, line(ink, 9))
        c.restore()
    c.drawPath(skia.Path().moveTo(-150, 160).lineTo(-122, 104).lineTo(122, 104).lineTo(150, 160), line(ink, 11))
    if math.sin(t * 6) > -.4:
        for x in (-34, 14):
            c.drawPath(poly((x + 30, -138), (x - 12, -112), (x + 30, -86)), fill(ink))


def ear(c, p):
    """竖起耳朵分辨语气里的真假。"""
    ink = p['ink']
    q = skia.Path().moveTo(-70, 60).cubicTo(-150, -40, -120, -200, 10, -200).cubicTo(120, -200, 160, -90, 96, 0).cubicTo(60, 50, 70, 80, 50, 130).cubicTo(26, 184, -50, 180, -62, 120)
    c.save(); c.translate(-110, 10); c.drawPath(trim(q, ease(p['u'] / .7)), line(ink, 18))
    c.drawPath(skia.Path().moveTo(-56, -50).cubicTo(-64, -140, 66, -160, 66, -70).cubicTo(66, -20, 0, -20, 10, 50), line(ink, 14)); c.restore()
    for i in range(9):
        h = 24 + 96 * abs(math.sin(p['t'] * 5 + i * .9)) * (1 - abs(i - 4) / 6)
        c.drawLine(90 + i * 24, -h / 2, 90 + i * 24, h / 2, line(ink, 11))


def wall(c, p):
    """城墙的砖一块块往下掉。"""
    for r in range(6):
        for q in range(5):
            x = (q - 2.5 + (r % 2) * .5) * 118
            i = r * 5 + q
            k = clamp((p['t'] - (p.get('at') or p['t'] + 9)) / .8 - noise(i, 5) * .7) if r < 4 else 0
            c.save(); c.translate(x + 59, -210 + r * 72 + 420 * k * k); c.rotate(60 * k * (noise(i, 8) - .5))
            c.drawRRect(rr(-51, -28, 51, 28, 8), line(p['ink'], 10, 1 - k)); c.restore()


def bandaid(c, p):
    """贴着创可贴的心，还在跳。"""
    b = 1 + .05 * max(0, math.sin(p['t'] * 6.2)) ** 3
    c.save(); c.scale(4.5 * b, 4.5 * b); c.drawPath(heart_path(1), line(p['ink'], W / 4.5)); c.restore()
    k = pop(clamp(p['u'] / .3 - .8))
    c.save(); c.translate(24, -24); c.rotate(-32); c.scale(k, k)
    c.drawRRect(rr(-106, -36, 106, 36, 36), fill(K)); c.drawRRect(rr(-106, -36, 106, 36, 36), line(p['ink'], 11)); c.drawRect(box(-36, -36, 36, 36), line(p['ink'], 8))
    for x in (-13, 13):
        for y in (-13, 13):
            c.drawCircle(x, y, 5, fill(p['ink']))
    c.restore()


def lifebuoy(c, p):
    """救生圈：大脑只想活下来。"""
    c.save(); c.translate(0, -30 + 10 * math.sin(p['t'] * 2)); c.rotate(12 * math.sin(p['t'] * 1.3))
    c.drawCircle(0, 0, 210, line(p['ink'], W)); c.drawCircle(0, 0, 104, line(p['ink'], W))
    for i in range(4):
        c.save(); c.rotate(45 + 90 * i)
        c.drawPath(skia.Op(skia.Op(skia.Path().addCircle(0, 0, 210), skia.Path().addCircle(0, 0, 104), skia.PathOp.kDifference_PathOp), skia.Path().addRect(box(-52, -260, 52, 0)), skia.PathOp.kIntersect_PathOp), fill(p['ink']))
        c.restore()
    c.restore()


def spiral(c, p):
    """脑袋里的念头越转越深。"""
    c.drawPath(_head(-20, 0), line(p['ink'], W))
    pts = [((8 + 4.3 * i) * math.cos(i * .42 - p['t'] * 1.7), -46 + (8 + 4.3 * i) * math.sin(i * .42 - p['t'] * 1.7)) for i in range(int(6 + 24 * ease(p['u'] / 1.2)))]
    c.drawPath(smooth(pts), line(p['ink'], 13))


def scale(c, p):
    """天平慢慢沉下去。"""
    ink = p['ink']
    a = 15 * ease(p['u'] / 1.0) + 1.5 * math.sin(p['t'] * 2)
    c.drawLine(0, -190, 0, 170, line(ink, W)); c.drawLine(-90, 176, 90, 176, line(ink, W)); c.drawCircle(0, -196, 18, fill(ink))
    r = math.radians(a)
    for s in (-1, 1):
        x, y = s * 200 * math.cos(r), -160 + s * 200 * math.sin(r)
        c.drawLine(0, -160, x, y, line(ink, W))
        for d in (-70, 70):
            c.drawLine(x, y, x + d, y + 140, line(ink, 7))
        c.drawPath(skia.Path().moveTo(x - 84, y + 140).quadTo(x, y + 220, x + 84, y + 140).close(), line(ink, 12))
        if s > 0:
            c.drawCircle(x - 20, y + 108, 32, fill(ink)); c.drawCircle(x + 34, y + 112, 26, fill(ink))


def puzzle(c, p):
    """脑袋里的拼图自己拼好。"""
    c.drawPath(_head(-20, 0), line(p['ink'], W))
    for i, (x, y) in enumerate(((-60, -110), (56, -110), (-60, 4), (56, 4))):
        k = pop(clamp(p['u'] / .35 - i * .75))
        dx, dy = ((-1, -1), (1, -1), (-1, 1), (1, 1))[i]
        c.save(); c.translate(x + dx * 70 * (1 - k), y + dy * 70 * (1 - k)); c.rotate(40 * (1 - k))
        c.drawRRect(rr(-50, -50, 50, 50, 10), fill(p['ink'], .35 + .65 * clamp(k)))
        c.drawCircle(-dx * 52 if i in (0, 3) else 0, -dy * 52 if i in (1, 2) else 0, 19, fill(p['ink'], .35 + .65 * clamp(k)))
        c.restore()


def stars(c, p):
    """零散的点连成一个重复的图案。"""
    P = [(-280, 40), (-190, -120), (-90, 20), (0, -140), (90, 0), (190, -150), (280, -10)]
    for i, (x, y) in enumerate(P):
        k = clamp(p['u'] / .22 - i * .8)
        if i and k > 0:
            a = P[i - 1]
            c.drawLine(a[0], a[1], lerp(a[0], x, k), lerp(a[1], y, k), line(p['ink'], 9))
        c.drawCircle(x, y, 17 + 3 * math.sin(p['t'] * 5 + i), fill(p['ink']))
    for i in range(14):
        c.drawCircle(-300 + 600 * noise(i, 1), -230 + 330 * noise(i, 2), 4 + 3 * noise(i, 3), fill(p['ink'], .5 + .5 * math.sin(p['t'] * 3 + i)))


def stopsign(c, p):
    """八角牌：到此为止。"""
    k = pop(p['u'] / .3)
    c.scale(k, k)
    c.drawLine(0, 170, 0, 330, line(p['ink'], 24))
    o = [(190 * math.cos(math.radians(22.5 + 45 * i)), 190 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    c.drawPath(poly(*o), line(p['ink'], W)); c.drawPath(poly(*[(x * .84, y * .84) for x, y in o]), fill(p['ink'])); c.drawRRect(rr(-92, -22, 92, 22, 10), fill(K))


def doorhead(c, p):
    """脑袋上有一扇门，评论被弹出去；at 之后门关上。"""
    ink = p['ink']
    c.drawPath(_head(40, 0), line(ink, W))
    k = ease((p['t'] - p['at']) / .45) if p.get('at') else ease(p['u'] / 1.2 - .5)
    c.drawRRect(rr(-20, -130, 110, 90, 10), line(ink, 9))
    w = lerp(26, 130, k)
    c.drawPath(poly((-20, -130), (-20 + w, -130 + 26 * (1 - k)), (-20 + w, 90 + 26 * (1 - k)), (-20, 90)), fill(ink)); c.drawCircle(-20 + w - 20, -14, 8, fill(K))
    for i in range(4):
        q = (p['t'] * .55 + i / 4) % 1
        x = -330 + 230 * min(1, q * 2) if q < .5 else -100 - 260 * (q - .5) * 2
        y = -150 + i * 84 + (0 if q < .5 else 150 * ((q - .5) * 2) ** 2)
        c.save(); c.translate(x, y); c.rotate(0 if q < .5 else -70 * (q - .5) * 2)
        c.drawRRect(rr(-56, -30, 56, 30, 18), fill(ink, 1 if q < .5 else 2 - 2 * q)); c.drawPath(poly((10, 26), (44, 26), (44, 54)), fill(ink, 1 if q < .5 else 2 - 2 * q))
        for d in (-26, 0, 26):
            c.drawCircle(d, 0, 6, fill(K))
        c.restore()


def calm(c, p):
    """安静的光从人身后散开。"""
    for i in range(12):
        c.save(); c.rotate(i * 30 + p['t'] * 4); r = 200 + 14 * math.sin(p['t'] * 2 + i)
        c.drawPath(smooth([(9 * math.sin(k * 1.6 + p['t'] * 2), -r - k * 15) for k in range(6)]), line(p['ink'], 9)); c.restore()
    c.drawPath(trim(skia.Path().addCircle(0, 0, 168), ease(p['u'] / 1.2)), line(p['ink'], W))


def brain(c, p):
    """侧脸里装着大脑，一圈圈思路在里面跑。"""
    ink, t = p['ink'], p['t']; c.drawPath(_head(-20, 0), line(ink, W)); s = 1 + .03 * math.sin(t * 4); c.save(); c.translate(-6, -70); c.scale(s, s)
    q = smooth([(-108, 20), (-120, -40), (-70, -92), (-10, -96), (52, -96), (108, -58), (116, 4), (74, 48), (10, 44), (-50, 60)], True); c.drawPath(q, line(ink, 12)); c.save(); c.clipPath(q, doAntiAlias=True)
    for i in range(5):
        c.drawPath(smooth([(-130 + k * 30, -84 + i * 34 + 14 * math.sin(k * 1.5 + i * 1.7 + t * 1.6)) for k in range(10)]), line(ink, 9))
    c.restore(); c.restore()


def tear(c, p):
    """一只大眼睛，泪水越积越满，最后掉下来。"""
    ink, t = p['ink'], p['t']; e = skia.Path().moveTo(-230, -40).cubicTo(-120, -190, 120, -190, 230, -40).cubicTo(120, 80, -120, 80, -230, -40).close(); c.drawPath(e, line(ink, W))
    c.save(); c.clipPath(e, doAntiAlias=True); c.drawCircle(10 * math.sin(t), -56, 78, line(ink, 14)); c.drawCircle(10 * math.sin(t), -56, 34, fill(ink)); y = 40 - 60 * ease(p['u'] / 2.0)
    w = skia.Path().moveTo(-260, 120).lineTo(-260, y); [w.lineTo(x, y + 8 * math.sin(x * .03 + t * 4)) for x in range(-260, 261, 20)]; w.lineTo(260, 120).close(); c.drawPath(w, fill(ink, .75)); c.restore()
    for i in range(5):
        a = math.radians(-150 + i * 30); c.drawLine(math.cos(a) * 210, -30 + math.sin(a) * 150, math.cos(a) * 262, -30 + math.sin(a) * 200, line(ink, 11))
    k = (t * .55) % 1; y = 40 + 190 * k * k; c.drawPath(skia.Path().moveTo(110, y - 46).cubicTo(120, y - 16, 146, y, 146, y + 24).cubicTo(146, y + 66, 74, y + 66, 74, y + 24).cubicTo(74, y, 100, y - 16, 110, y - 46).close(), fill(ink, math.sin(k * math.pi)))


def pedals(c, p):
    """一只脚踩油门，一只脚踩刹车。"""
    ink, t = p['ink'], p['t']
    for x, n, d in ((-120, 'STOP', 26), (120, 'GO', 26 * (.5 + .5 * math.sin(t * 6)))):
        c.drawLine(x, -230, x, -110 + d, line(ink, W)); c.drawRRect(rr(x - 86, -116 + d, x + 86, 120 + d, 26), line(ink, W)); text(c, n, x, 24 + d, font('Outfit-SemiBold', 58), fill(ink))
        for i in range(3):
            c.drawLine(x - 50, 58 + i * 20 + d, x + 50, 58 + i * 20 + d, line(ink, 7))


def football(c, p):
    """橄榄球旋转着飞过来。"""
    ink, t = p['ink'], p['t']; c.save(); c.translate(0, -20 + 16 * math.sin(t * 2)); c.rotate(-28 + 12 * math.sin(t * 2.4)); c.drawPath(skia.Path().moveTo(-230, 0).quadTo(0, -230, 230, 0).quadTo(0, 230, -230, 0).close(), line(ink, W)); c.drawLine(-90, 0, 90, 0, line(ink, 13))
    for x in (-60, -20, 20, 60):
        c.drawLine(x, -28, x, 28, line(ink, 13))
    for x in (-150, 150):
        c.drawPath(skia.Path().moveTo(x, -72).quadTo(x + (18 if x > 0 else -18), 0, x, 72), line(ink, 13))
    c.restore()


def alarm(c, p):
    """警报灯乱闪；at 之后安静下来。"""
    ink, t = p['ink'], p['t']; q = 1 - _k(p, .5); c.drawPath(skia.Path().moveTo(-110, 120).lineTo(-110, -20).cubicTo(-110, -170, 110, -170, 110, -20).lineTo(110, 120).close(), line(ink, W)); c.drawRRect(rr(-160, 120, 160, 180, 18), fill(ink)); c.drawCircle(0, 10, 34 + 8 * math.sin(t * 12) * q, fill(ink)); c.drawLine(0, 40, 0, 110, line(ink, 13))
    for i in range(7):
        a = math.radians(-180 + i * 30); r = 190 + 20 * math.sin(t * 14 + i); c.drawLine(math.cos(a) * r, -10 + math.sin(a) * r, math.cos(a) * (r + 64), -10 + math.sin(a) * (r + 64), line(ink, 13, q))


def heartbeat(c, p):
    """越跳越快的心，后面拖着心电线。"""
    ink, t = p['ink'], p['t']; b = 1 + .07 * max(0, math.sin(t * 9)) ** 2; c.save(); c.translate(0, -60); c.scale(3.6 * b, 3.6 * b); c.drawPath(heart_path(1), line(ink, W / 3.6)); c.restore()
    pts = [(x, 190 - 90 * math.exp(-(((x + t * 260) % 230 - 90) / 14) ** 2) + 50 * math.exp(-(((x + t * 260) % 230 - 122) / 14) ** 2)) for x in range(-300, 301, 6)]; c.drawPath(smooth(pts), line(ink, 11))


SYMBOLS = {f.__name__: f for f in (crowd, giant_walk, giant_wave, giant_fight, giant_loom, giant_haul, giant_calm, swears, unplugged, arrows, frozen, fuel, hands, cassette, ear, wall, bandaid,
                                   lifebuoy, spiral, scale, puzzle, stars, stopsign, doorhead, calm, brain, tear, pedals, football, alarm, heartbeat)}
