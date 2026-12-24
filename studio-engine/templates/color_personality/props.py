"""S14 的场景和道具。道具以 (0,0) 为中心。"""
import math

import skia

from ..scene_kit import box, clamp, dark, ease, fill, fit, font, heart_path, lerp, light, line, linear, mix, noise, oval, poly, pop, radial, ramp, rr, smooth, text, trim

from ..scene_kit.signs import pump as _pump, sign as _sign

SIN = math.sin
BOLD = 'Figtree-ExtraBold'
CREAM = '#FFF6EA'
HUES = {'blue': '#1F5FC9', 'red': '#B3202F', 'green': '#1F8A52', 'purple': '#6A3BB0', 'gold': '#C98512', 'gray': '#5F6675'}
# 房间：墙上、墙下、踢脚、地板、花纹
ROOMS = {
    'cream': ('#FFF3E1', '#FBE2C4', '#E9C9A2', '#D2A877', 'dots'), 'blue': ('#2B62C4', '#4C8FE8', '#1E3F86', '#223C73', 'dots'),
    'violet': ('#4B3FA8', '#6C5CD0', '#2A2566', '#332C70', 'stripes'), 'peach': ('#FFE3C6', '#FFD0A6', '#D79A66', '#B66F38', 'hearts'),
    'sky': ('#6FA8F5', '#B4D4FF', '#4B7FD6', '#7A5A40', 'hearts'), 'teal': ('#74CBC6', '#BDEBE2', '#4FA09B', '#C8A574', 'waves'),
    'red': ('#A81F2E', '#E2563A', '#5E1220', '#4A0F1E', 'stripes'), 'navy': ('#0E2A5C', '#1C549E', '#081B3E', '#123468', 'dots'),
    'night': ('#14132F', '#2B2A5C', '#0C0B20', '#2A2240', 'stars'), 'deep': ('#18429A', '#3F7FDA', '#163067', '#1E3A74', 'dots'),
}


def heart(c, x, y, s, h, a=1.0):
    c.save(); c.translate(x, y); c.scale(s, s)
    p = skia.Path().moveTo(0, 30).cubicTo(-14, 16, -36, 4, -34, -14).cubicTo(-32, -34, -8, -34, 0, -16).cubicTo(8, -34, 32, -34, 34, -14).cubicTo(36, 4, 14, 16, 0, 30).close()
    c.drawPath(p, fill(h, a)); c.drawPath(p, line('#FFFFFF', 4, a * .8)); c.restore()


def room(name, W, H):
    """整张房间背景，比画面大一圈，镜头推拉时不露边。"""
    a, b, base, floor, pat = ROOMS[name]

    def paint(c):
        c.drawRect(box(0, 0, W, H), linear((0, 0), (0, H * .74), [(0, a), (1, b)]))
        y0 = H * .74
        for i in range(9):
            for k in range(12):
                x, y = (i + .5 * (k % 2)) * W / 8, k * 150 + 40
                if y > y0 - 40:
                    continue
                if pat == 'dots':
                    c.drawCircle(x, y, 17, fill('#FFFFFF', .09 if name != 'cream' else .5))
                elif pat == 'hearts':
                    heart(c, x, y, .62, '#F08A6A' if name == 'peach' else '#FFFFFF', .22)
                elif pat == 'waves':
                    c.drawPath(smooth([(x - 40, y), (x - 20, y - 12), (x, y), (x + 20, y + 12), (x + 40, y)]), line('#FFFFFF', 7, .28))
                elif pat == 'stars':
                    c.drawCircle(x, y, 3 + 3 * noise(i, k), fill('#FFFFFF', .25))
        if pat == 'stripes':
            for i in range(0, 15, 2):
                c.drawRect(box(i * W / 14, 0, (i + 1) * W / 14, y0), fill('#FFFFFF', .055))
        c.drawRect(box(0, y0, W, y0 + 78), fill(base)); c.drawRect(box(0, y0, W, y0 + 9), fill(light(base, .3), .7))
        c.drawRect(box(0, y0 + 78, W, H), linear((0, y0 + 78), (0, H), [(0, floor), (1, dark(floor, .28))]))
        for i in range(6):
            y = y0 + 120 + i * i * 14 + i * 34
            c.drawLine(0, y, W, y, line(dark(floor, .22), 4, .6))
    return paint


def lake(c, t, W, H):
    """湖面：雪山、落日、会动的水波。"""
    c.drawRect(box(0, 0, W, 1240), linear((0, 0), (0, 1240), [(0, '#5CC3F2'), (1, '#FFE9C7')]))
    c.drawCircle(W * .70, 720, 250 + 8 * SIN(t * 1.4), fill('#FFE48A', .35)); c.drawCircle(W * .70, 720, 150, fill('#FFD24D'))
    for pts, h in ((((-20, 1240), (180, 800), (330, 980), (560, 690), (820, 1010), (980, 880), (W + 40, 1100), (W + 40, 1240)), '#8FB3E0'), (((-20, 1240), (120, 1060), (330, 1120), (620, 990), (900, 1130), (W + 40, 1020), (W + 40, 1240)), '#5E8FC9')):
        c.drawPath(poly(*pts), fill(h))
    c.drawPath(poly((560, 690), (500, 768), (540, 756), (570, 790), (606, 752), (636, 776)), fill('#FFFFFF', .9)); c.drawPath(poly((180, 800), (142, 884), (180, 868), (216, 850)), fill('#FFFFFF', .9))
    for i in range(3):
        x = (i * 460 + t * 22) % (W + 400) - 200
        y = 470 + i * 90
        for dx, r in ((-60, 34), (-14, 50), (44, 40)):
            c.drawCircle(x + dx, y, r, fill('#FFFFFF', .75))
        c.drawRRect(rr(x - 96, y, x + 86, y + 36, 18), fill('#FFFFFF', .75))
    c.drawRect(box(0, 1230, W, H), linear((0, 1230), (0, H), [(0, '#3FA6DD'), (1, '#1C5FA8')]))
    for i in range(11):
        y = 1262 + i * i * 5 + i * 22
        q = t * (26 + i * 5) * (1 if i % 2 else -1)
        c.drawPath(smooth([(x, y + 7 * SIN((x + q) / 62)) for x in range(-20, int(W) + 60, 40)]), line('#FFFFFF', 4 + i * .4, .28))


def iceberg(c, t, W, H):
    """冰山剖面：水面在 y=1060，水下一直延伸到 y=3300。"""
    c.drawRect(box(-200, -200, W + 200, 1060), linear((0, 0), (0, 1060), [(0, '#8FD3F7'), (1, '#E6F8FF')]))
    c.drawRect(box(-200, 1060, W + 200, 3500), linear((0, 1060), (0, 3300), [(0, '#2F8FD6'), (.5, '#1650A0'), (1, '#071E4C')]))
    tip = poly((330, 1064), (400, 960), (470, 900), (640, 890), (700, 950), (770, 1064)); c.drawPath(tip, fill('#FFFFFF')); c.drawPath(poly((640, 890), (700, 950), (770, 1064), (600, 1064)), fill('#CDEBFA'))
    under = [(230, 1060), (150, 1300), (190, 1620), (90, 1900), (230, 2240), (330, 2560), (540, 2820), (720, 2560), (880, 2280), (960, 1960), (870, 1640), (930, 1320), (850, 1060)]
    c.drawPath(poly(*under), linear((0, 1060), (0, 2800), [(0, '#BDE8FA'), (.6, '#5FA9DE'), (1, '#2A5FAE')]))
    for a, b, d in (((230, 1060), (420, 1500), (190, 1620)), ((850, 1060), (690, 1460), (870, 1640)), ((420, 1500), (560, 2060), (230, 2240)), ((690, 1460), (560, 2060), (880, 2280))):
        c.drawPath(poly(a, b, d), fill('#FFFFFF', .13))
    c.drawPath(smooth([(x, 1060 + 9 * SIN(x / 66 + t * 2.4)) for x in range(-220, int(W) + 260, 40)]), line('#FFFFFF', 11, .85))
    for i in range(16):
        k = (t * .16 + noise(i, 6)) % 1
        c.drawCircle(noise(i, 7) * W, 3200 - 2100 * k, 9 + 13 * noise(i, 8), line('#FFFFFF', 4, .45))
    for i in range(5):                               # 小鱼
        q = 1 if i % 2 else -1
        x, y = (noise(i, 1) * W + q * t * 70) % (W + 200) - 100, 1500 + i * 270
        c.save(); c.translate(x, y); c.scale(q, 1); c.drawOval(oval(0, 0, 40, 20), fill('#FFC83D')); c.drawPath(poly((-34, 0), (-66, -20), (-66, 20)), fill('#FFC83D')); c.drawCircle(20, -4, 4, fill('#1D1218')); c.restore()


# ---------- 标签 ----------
def label(c, s, t, F):
    f = fit(BOLD, 74, s.text, 780); w = f.measureText(s.text) / 2
    h = HUES[s.hue]
    k = pop(s.u / .28)
    c.rotate(s.tilt + 1.2 * SIN(t * 2.2 + s.seed)); c.scale(k, k)
    q = f.getSize() * .78
    a, b = (h, CREAM) if s.solid else (CREAM, h)
    r = rr(-w - 44, -q, w + 44, q, 20)
    c.drawRRect(rr(-w - 38, -q + 12, w + 50, q + 13, 20), fill('#0A0A20', .28)); c.drawRRect(r, fill(a)); c.drawRRect(r, line(CREAM if s.solid else h, 9)); text(c, s.text, 0, f.getSize() * .35, f, fill(b))


def burst(c, s, t, F):
    k = pop(s.u / .25) * (1 + .03 * SIN(t * 17)); c.scale(k, k); c.rotate(-5)
    f = fit(BOLD, 116, s.text, 640); w = f.measureText(s.text) / 2
    n = 16
    p = poly(*[(math.cos(i * math.pi / n) * (w + 60) * (1.42 if i % 2 else 1.08), math.sin(i * math.pi / n) * 128 * (1.5 if i % 2 else 1.05)) for i in range(n * 2)])
    h = HUES[s.hue]
    c.drawPath(p, fill('#FFD43B' if s.hue == 'red' else '#8FE0FF')); c.drawPath(p, line(h, 10)); text(c, s.text, 0, f.getSize() * .35, f, fill(h))


def bubble(c, s, t, F):
    f = font(BOLD, 52); w = f.measureText(s.text) / 2 + 40
    k = pop(s.u / .25); c.scale(k, k); c.translate(0, 7 * SIN(t * 2 + s.seed))
    h = {'white': '#FFFFFF', 'blue': '#4C8FE8', 'violet': '#7A58C8'}[s.tone]
    p = skia.Op(skia.Path().addRRect(rr(-w, -52, w, 52, 36)), poly((s.tail * w * .4 - 24, 40), (s.tail * w * .4 + 24, 40), (s.tail * w * .62, 96)), skia.PathOp.kUnion_PathOp)
    c.drawPath(p, fill(h)); c.drawPath(p, line('#3A2F5C' if s.tone == 'white' else '#FFFFFF', 6)); text(c, s.text, 0, 18, f, fill('#2A2038' if s.tone == 'white' else '#FFFFFF'))


def mark(c, s, t, F):
    k = pop(s.u / .25); c.scale(k, k); h = '#1F9A57' if s.v == 'ok' else '#D32B3A'
    c.drawCircle(0, 0, 54, fill(h)); c.drawCircle(0, 0, 54, line('#FFFFFF', 8)); q = ease((s.u - .1) / .25)
    for p in ([(-23, 2), (-7, 19), (25, -17)],) if s.v == 'ok' else ([(-19, -19), (19, 19)], [(19, -19), (-19, 19)]):
        c.drawPath(trim(poly(*p, close=False), q), line('#FFFFFF', 14))


def bar(c, s, t, F):
    f = font(BOLD, 44); text(c, s.text, 0, -44, f, fill('#FFFFFF')); c.drawRRect(rr(-230, -24, 230, 32, 28), fill('#FFFFFF')); c.drawRRect(rr(-230, -24, 230, 32, 28), line('#1F3F86', 7))
    c.drawRRect(rr(-220, -14, -220 + 440 * max(.07, s.v), 22, 18), fill('#28B56A')); text(c, f'{round(s.v * 100)} %', 0, 19, font(BOLD, 40), fill('#1F2F5C'))


# ---------- 道具 ----------
def buckets(c, s, t, F):
    """一架子颜料桶；蓝色那桶到 jump 时跳起来。"""
    c.drawRRect(rr(-470, 92, 470, 128, 10), fill('#A8713F')); c.drawRRect(rr(-470, 92, 470, 128, 10), line('#FFFFFF', 4, .6))
    for i, h in enumerate(('#E23B4B', '#F4B92F', '#2F74E0', '#36B26A', '#9A6BE0')):
        x = -372 + i * 186
        me = i == 2
        y = -250 * s.jump if me else 7 * abs(SIN(t * 3 + i)) * -1
        c.save(); c.translate(x, y); c.rotate(-14 * SIN(s.jump * math.pi) if me else 0); k = 1 + .35 * s.jump if me else 1 - .12 * s.jump; c.translate(0, 92); c.scale(k, k); c.translate(0, -92)
        c.drawArc(oval(0, -50, 62, 62), 180, 180, False, line('#8B93A8', 7))
        b = poly((-68, -50), (68, -50), (56, 90), (-56, 90)); c.drawPath(b, linear((-68, 0), (68, 0), [(0, '#B9C0D2'), (.4, '#F3F5FA'), (1, '#9AA2B8')])); c.drawRect(box(-61, 2, 61, 58), fill(h))
        c.drawOval(oval(0, -50, 68, 20), fill(h)); c.drawOval(oval(0, -50, 68, 20), line('#FFFFFF', 5))
        c.drawPath(smooth([(-46, -40), (-44, 8), (-34, 24), (-24, 6), (-20, -34)]), fill(h)); c.restore()


def splash(c, s, t, F):
    """蓝色颜料泼满整个画面。"""
    r = 1700 * ease(s.u / .5)
    p = smooth([(math.cos(i / 14 * math.tau) * r * (1 + .16 * SIN(i * 2.7)), math.sin(i / 14 * math.tau) * r * (1 + .16 * SIN(i * 2.7))) for i in range(14)], True)
    c.drawPath(p, fill('#3B7CE0'))
    for i in range(14):
        a = i / 14 * math.tau + .2
        q = r * (1.12 + .3 * noise(i, 4)); c.drawCircle(math.cos(a) * q, math.sin(a) * q, 46 * noise(i, 5) + 14, fill('#3B7CE0'))


def butterflies(c, s, t, F):
    """一群灰色蝴蝶里有一只蓝色的，慢慢飞到前面。"""
    for i in range(9):
        a = i / 9 * math.tau + t * .25
        x, y = math.cos(a) * (330 + 40 * SIN(i * 2)), math.sin(a) * 190 + 24 * SIN(t * 2 + i)
        _wing(c, x, y, .62, '#A9B4CC', t * 1.1 + i, .75)
    _wing(c, lerp(120, 285, s.k) + 26 * SIN(t * 1.3), 60 * s.k + 20 * SIN(t * 2), 1.0 + .75 * s.k, '#5CC8FF', t, 1)


def _wing(c, x, y, k, h, t, a):
    f = .35 + .65 * abs(SIN(t * 9))
    c.save(); c.translate(x, y); c.rotate(12 * SIN(t * 1.7)); c.scale(k, k)
    for q in (-1, 1):
        c.save(); c.scale(q * f, 1)
        p = skia.Path().moveTo(4, -4).cubicTo(20, -76, 96, -76, 82, -20).cubicTo(74, 6, 40, 8, 4, 6).cubicTo(50, 12, 70, 40, 48, 58).cubicTo(30, 70, 12, 44, 4, 12).close()
        c.drawPath(p, fill(h, a)); c.drawPath(p, line('#FFFFFF', 5, a)); c.drawCircle(56, -34, 11, fill('#FFFFFF', a * .7)); c.restore()
    c.drawLine(0, -22, 0, 34, line('#22305C', 11, a)); c.drawLine(0, -20, -14, -46, line('#22305C', 4, a)); c.drawLine(0, -20, 14, -46, line('#22305C', 4, a)); c.restore()


def stars(c, s, t, F):
    for i in range(7):
        a = i / 7 * math.tau - 1.2
        k = (.5 + .5 * abs(SIN(t * 4 + i * 1.7))) * ease(s.u / .25)
        x, y = math.cos(a) * 400, math.sin(a) * 330
        c.save(); c.translate(x, y); c.scale(k, k); p = skia.Path().moveTo(0, -44).quadTo(6, -6, 44, 0).quadTo(6, 6, 0, 44).quadTo(-6, 6, -44, 0).quadTo(-6, -6, 0, -44); c.drawPath(p, fill('#FFF3B8')); c.restore()


def boat(c, s, t, F):
    c.rotate(1.6 * SIN(t * 1.3))
    b = skia.Path().moveTo(-430, -70).quadTo(0, 10, 430, -70).cubicTo(390, 60, 330, 130, 240, 140).lineTo(-240, 140).cubicTo(-330, 130, -390, 60, -430, -70).close()
    c.drawPath(b, linear((0, -70), (0, 140), [(0, '#F2705F'), (1, '#B93B45')])); c.drawPath(b, line('#FFFFFF', 6)); c.drawPath(smooth([(-398, -8), (0, 70), (398, -8)]), line('#FFFFFF', 13, .9))
    c.save(); c.translate(250, 0); c.rotate(24 + 9 * SIN(t * 1.3)); c.drawLine(0, -170, 0, 190, line('#8A5A34', 21)); c.drawRRect(rr(-34, 150, 34, 280, 28), fill('#A8713F')); c.restore()
    c.drawPath(smooth([(-560 + i * 80, 128 + 13 * SIN(i * 1.1 + t * 3)) for i in range(15)]), line('#FFFFFF', 11, .8))


def cat(c, s, t, F):
    h, d = '#F0A24B', '#C97A2A'
    c.drawPath(smooth([(70, 60), (130, 30), (128 + 12 * SIN(t * 3), -40), (150 + 26 * SIN(t * 3), -78)]), line(h, 25))
    c.drawPath(smooth([(-70, 88), (-66, 0), (0, -40), (70, 0), (86, 88)], False), fill(h)); c.drawRRect(rr(-72, 20, 88, 92, 34), fill(h))
    c.save(); c.translate(-26, -64); c.rotate(5 * SIN(t * 2.1))
    for q in (-1, 1):
        c.drawPath(poly((q * 56, -20), (q * 50, -78), (q * 12, -48)), fill(h)); c.drawPath(poly((q * 46, -34), (q * 44, -62), (q * 24, -46)), fill('#FFC9C0'))
    c.drawOval(oval(0, 0, 64, 54), fill(h))
    for x in (-18, 0, 18):
        c.drawLine(x, -48, x * .8, -28, line(d, 8))
    for q in (-1, 1):
        c.drawPath(skia.Path().moveTo(q * 26 - 12, 0).quadTo(q * 26, -15, q * 26 + 12, 0), line('#3A2028', 6))
        for y in (12, 22):
            c.drawLine(q * 34, y, q * 74, y - 4 + (y - 12) * 1.2, line('#FFFFFF', 3))
    c.drawPath(poly((-7, 9), (7, 9), (0, 18)), fill('#E8576B')); c.drawPath(smooth([(-13, 22), (-6, 27), (0, 20), (6, 27), (13, 22)]), line('#3A2028', 4)); c.restore()


def stones(c, s, t, F):
    """一块一块叠稳的石头。"""
    for i, (w, h, y) in enumerate(((120, 44, 0), (92, 38, -76), (66, 32, -140), (40, 24, -192))):
        k = ease((s.u - i * .16) / .2)
        if k:
            c.save(); c.translate((3 + i) * SIN(t * 2.2 + i * .6), y - 160 * (1 - k)); c.drawOval(oval(0, 0, w, h), linear((0, -h), (0, h), [(0, light(('#8FA3BF', '#C9B79C', '#7FA8A0', '#D8A48F')[i], .25)), (1, ('#8FA3BF', '#C9B79C', '#7FA8A0', '#D8A48F')[i])])); c.drawOval(oval(0, 0, w, h), line('#FFFFFF', 5)); c.restore()


def cloud(c, s, t, F):
    """思考云，里面是棋盘上三步棋。"""
    k = pop(s.u / .3); c.scale(k, k); c.translate(0, 8 * SIN(t * 1.8))
    for x, y, r in ((-120, 170, 16), (-90, 130, 26)):
        c.drawCircle(x, y, r, fill('#FFFFFF'))
    for x, y, r in ((-150, 20, 76), (-80, -56, 86), (20, -84, 92), (120, -40, 86), (160, 30, 72), (60, 56, 84), (-60, 60, 80)):
        c.drawCircle(x, y, r, fill('#FFFFFF'))
    n = min(3, int(s.u / .42))
    pts = [(-120, 40), (-36, -20), (50, 22), (134, -46)]
    for i, (x, y) in enumerate(pts):
        c.drawRRect(rr(x - 34, y - 34, x + 34, y + 34, 9), fill('#E4DCFB' if i % 2 else '#8C76DC'))
    for i in range(n):
        c.drawPath(smooth([pts[i], ((pts[i][0] + pts[i + 1][0]) / 2, min(pts[i][1], pts[i + 1][1]) - 62), pts[i + 1]]), line('#F2705F', 9))
    x, y = pts[n]
    c.save(); c.translate(x, y - 6 * abs(SIN(t * 6))); c.drawPath(skia.Path().moveTo(-24, 26).lineTo(24, 26).lineTo(13, -6).lineTo(-13, -6).close(), fill('#22305C')); c.drawCircle(0, -20, 18, fill('#22305C')); c.restore()


def scales(c, s, t, F):
    """玻璃罐里收进两颗宝石；旁边的垃圾桶装着戏剧面具。"""
    c.save(); c.translate(-250, 0); c.drawRRect(rr(-150, -170, 150, 170, 50), fill('#FFFFFF', .22))
    for i, (h, x, y, at) in enumerate((('#5CC8FF', -52, 96, s.a), ('#7BE3A4', 56, 92, s.b))):
        u = t - at
        if u > 0:
            k = min(1, u / .38); yy = lerp(-520, y, k * k) - (18 * abs(SIN((u - .38) * 14)) * math.exp(-6 * (u - .38)) if u > .38 else 0)
            c.save(); c.translate(x, yy); c.rotate(16 * (i - .5)); g = poly((-62, -20), (-34, -58), (34, -58), (62, -20), (0, 60)); c.drawPath(g, fill(h)); c.drawPath(poly((-26, -20), (-34, -58), (34, -58), (26, -20)), fill('#FFFFFF', .5)); c.drawPath(g, line('#FFFFFF', 6)); c.restore()
    c.drawRRect(rr(-150, -170, 150, 170, 50), line('#FFFFFF', 8)); c.drawRRect(rr(-122, -204, 122, -164, 14), fill('#FFC83D')); c.drawLine(-112, -96, -112, 86, line('#FFFFFF', 13, .7)); c.restore()
    c.save(); c.translate(270, 0)
    u = t - s.c
    for i, (h, sad) in enumerate((('#F2705F', 1), ('#FFC83D', 0))):
        v = u - i * .22
        if v > 0:
            k = min(1, v / .5); c.save(); c.translate(lerp(-160, (i - .5) * 60, k), -480 * k * (1 - k) * 1.2 + lerp(-260, 0, k * k)); c.rotate(-200 * (1 - k) + (i - .5) * 30)
            m = skia.Path().moveTo(-66, -58).quadTo(0, -34, 66, -58).cubicTo(74, 40, 30, 82, 0, 86).cubicTo(-30, 82, -74, 40, -66, -58).close(); c.drawPath(m, fill(h)); c.drawPath(m, line('#FFFFFF', 6))
            for q in (-1, 1):
                c.drawOval(oval(q * 26, -8, 13, 8), fill('#3A2028'))
            c.drawPath(skia.Path().moveTo(-28, 44 if sad else 24).quadTo(0, 14 if sad else 56, 28, 44 if sad else 24), line('#3A2028', 9)); c.restore()
    b = poly((-128, -30), (128, -30), (100, 170), (-100, 170)); c.drawPath(b, linear((-128, 0), (128, 0), [(0, '#6F7A94'), (.5, '#AEB8CE'), (1, '#6F7A94')])); c.drawPath(b, line('#FFFFFF', 6))
    for x in (-56, 0, 56):
        c.drawLine(x, 0, x * .85, 140, line('#5A647C', 9))
    c.drawRRect(rr(-144, -54, 144, -14, 14), fill('#8792AC')); c.drawRRect(rr(-144, -54, 144, -14, 14), line('#FFFFFF', 6)); c.restore()


def speech(c, s, t, F):
    """说出来的话像丝带一样飘进耳朵。"""
    for i in range(3):
        pts = [(x, -40 + i * 54 + 26 * SIN(x / 60 - t * 5 + i * 1.6) * (1 - abs(x) / 330)) for x in range(-250, 251, 25)]
        p = smooth(pts); q = ease((s.u - i * .15) / .6)
        c.drawPath(trim(p, q), line(('#FFFFFF', '#FFC83D', '#7BC8FF')[i], 17))
        for k in range(2):
            v = (t * .8 + k * .5 + i * .3) % 1
            if v < q:
                x = lerp(-250, 250, v); y = -40 + i * 54 + 26 * SIN(x / 60 - t * 5 + i * 1.6) * (1 - abs(x) / 330)
                heart(c, x, y, .8, '#F2705F', SIN(v * math.pi))


def booth(c, s, t, F):
    """咨询小摊，挡住主角下半身。"""
    for x in (-250, 250):
        c.drawLine(x, -790, x, 230, line('#A8713F', 25))
    n = 7
    for i in range(n):
        x0 = -300 + i * 600 / n; c.drawPath(skia.Path().moveTo(x0, -870).lineTo(x0 + 600 / n, -870).lineTo(x0 + 600 / n, -750).arcTo(oval(x0 + 300 / n, -750, 300 / n, 34), 0, 180, False).close(), fill('#2F74E0' if i % 2 == 0 else '#FFFFFF'))
    c.drawRRect(rr(-310, -40, 310, 250, 14), linear((0, -40), (0, 250), [(0, '#E9B878'), (1, '#C98A4B')])); c.drawRRect(rr(-310, -40, 310, 250, 14), line('#FFFFFF', 6)); c.drawRRect(rr(-340, -76, 340, -26, 14), fill('#A8713F')); c.drawRRect(rr(-340, -76, 340, -26, 14), line('#FFFFFF', 5))
    c.save(); c.translate(0, 104); c.rotate(-2); c.drawRRect(rr(-230, -64, 230, 64, 18), fill(CREAM)); c.drawRRect(rr(-230, -64, 230, 64, 18), line('#1F5FC9', 8)); text(c, s.text, 0, 25, fit(BOLD, 74, s.text, 400), fill('#1F5FC9')); c.restore()


def plant(c, s, t, F):
    """慢慢长高的植物，k 0–1。"""
    k = s.k
    hh = 60 + 300 * k
    top = 16 * SIN(t * 1.6)
    stem = smooth([(0, -40), (-12, -40 - hh * .5), (top, -40 - hh)]); c.drawPath(stem, line('#2F9A5C', 17))
    for i in range(6):
        g = clamp((k * 7 - i) / 1.4)
        if g:
            y = -70 - i * 46; q = 1 if i % 2 else -1
            c.save(); c.translate(-6, y); c.rotate(q * (52 + 6 * SIN(t * 2 + i))); c.scale(g, g); c.drawPath(skia.Path().moveTo(0, 0).cubicTo(-34, -40, -26, -94, 0, -124).cubicTo(26, -94, 34, -40, 0, 0), fill('#45BF74' if i % 2 else '#37A864')); c.drawLine(0, -8, 0, -92, line('#2A8A50', 5)); c.restore()
    if k > .85:
        heart(c, top, -60 - hh, 1.7 * pop((k - .85) / .15), '#F2506A')
    c.drawPath(poly((-84, -46), (84, -46), (62, 90), (-62, 90)), linear((-84, 0), (84, 0), [(0, '#C95F3A'), (.5, '#F08A5C'), (1, '#C95F3A')])); c.drawRRect(rr(-98, -72, 98, -30, 10), fill('#E07A4E')); c.drawRRect(rr(-98, -72, 98, -30, 10), line('#FFFFFF', 5, .8))


def snail(c, s, t, F):
    x = 7 * SIN(t * 3)
    c.drawPath(smooth([(-110 - x, 40), (-40, 34), (60, 40), (104 + x, 8), (112 + x, -40)]), line('#F2C08A', 38)); c.drawCircle(114 + x, -46, 27, fill('#F2C08A'))
    for q in (0, 1):
        c.drawLine(110 + x + q * 16, -64, 116 + x + q * 26, -104, line('#F2C08A', 8)); c.drawCircle(116 + x + q * 26, -106, 9, fill('#3A2028'))
    c.drawCircle(-14, -24, 72, fill('#4C8FE8')); c.drawCircle(-14, -24, 72, line('#FFFFFF', 6)); c.drawPath(smooth([(-14 + math.cos(a * .7) * (60 - a * 5.2), -24 + math.sin(a * .7) * (60 - a * 5.2)) for a in range(11)]), line('#FFFFFF', 8)); c.drawPath(skia.Path().moveTo(104 + x, -36).quadTo(116 + x, -28, 126 + x, -38), line('#3A2028', 4))


def gate(c, s, t, F):
    """心形锁的双开门，open 0–1。"""
    o = s.open
    c.drawRect(box(-330, -760, 330, 200), linear((0, -760), (0, 200), [(0, '#FFF3B8'), (1, '#FFD98A')]))
    for q in (-1, 1):
        c.save(); c.translate(q * 330, 0); w = 330 * (1 - .82 * o); sk = 46 * o
        d = poly((0, -760), (-q * w, -760 + sk), (-q * w, 200 - sk * .4), (0, 200)); c.drawPath(d, linear((0, 0), (-q * max(20, w), 0), [(0, '#2B5FB8'), (1, '#4C8FE8')])); c.drawPath(d, line('#FFFFFF', 7))
        for y0, y1 in ((-690, -340), (-280, 130)):
            c.drawPath(poly((-q * w * .16, y0 + sk * .2), (-q * w * .84, y0 + sk * .8), (-q * w * .84, y1 - sk * .3), (-q * w * .16, y1)), line('#BFDBFF', 7, .8))
        c.restore()
    c.drawRect(box(-330, -760, 330, 200), line('#A8713F', 34)); c.drawRect(box(-330, -760, 330, 200), line('#D9A56A', 13))
    if o < .5:
        heart(c, 0, -300, 2.6 * (1 - o * 1.6), '#F2506A'); c.drawCircle(0, -306, 13 * (1 - o * 1.6), fill('#6E1026')); c.drawRect(box(-5, -300, 5, -276), fill('#6E1026', 1 - o))


def pages(c, s, t, F):
    """一页页翻过去的日历。"""
    k = pop(s.u / .25); c.scale(k, k); i = int(s.u * 5); v = (s.u * 5) % 1
    c.drawRRect(rr(-120, -110, 120, 130, 20), fill('#FFFFFF')); c.drawRRect(rr(-120, -110, 120, 130, 20), line('#B3202F', 8)); c.drawRRect(rr(-120, -110, 120, -46, 20), fill('#D32B3A'))
    text(c, str(2026 + min(i, 30)), 0, 64, font(BOLD, 92), fill('#2A2038'))
    if s.u < 6:
        c.save(); c.translate(0, -46); c.scale(1, 1 - 2 * v if v < .5 else 0.001); c.drawRect(box(-114, 0, 114, 170), fill('#EDE8F5')); c.restore()
    for x in (-60, 60):
        c.drawLine(x, -136, x, -88, line('#5A647C', 13))


def spot(c, s, t, F):
    """舞台灯，on 0–1，一拉绳子就灭。"""
    c.drawPath(poly((-60, -640), (60, -640), (330, 640), (-330, 640)), linear((0, -640), (0, 640), [(0, '#FFF3B8', .85 * s.on), (1, '#FFF3B8', .12 * s.on)])); c.drawOval(oval(0, 640, 330, 58), fill('#FFF3B8', .4 * s.on))
    c.drawPath(poly((-50, -730), (50, -730), (92, -620), (-92, -620)), fill('#33406B')); c.drawPath(poly((-50, -730), (50, -730), (92, -620), (-92, -620)), line('#FFFFFF', 6)); c.drawOval(oval(0, -620, 90, 22), fill(mix('#5A647C', '#FFF3B8', s.on)))


def cams(c, s, t, F):
    """四面八方对着人的手机，off 之后一起掉下去。"""
    for i, (x, y, a) in enumerate(((-400, -230, 16), (-430, 170, 8), (400, -230, -16), (430, 170, -8))):
        k = pop((s.u - i * .1) / .25); f = s.off * s.off
        c.save(); c.translate(x, y + 1300 * f); c.rotate(a + 80 * f * (1 if i % 2 else -1)); c.scale(k, k); c.drawRRect(rr(-68, -118, 68, 118, 24), fill('#22283F')); c.drawRRect(rr(-68, -118, 68, 118, 24), line('#FFFFFF', 7)); c.drawRRect(rr(-52, -88, 52, 88, 8), fill('#5CA0F2'))
        heart(c, 0, -10 + 9 * SIN(t * 7 + i), 1.2, '#F2506A'); text(c, str(9 + int(t * 9 + i * 7) % 90), 0, 70, font(BOLD, 40), fill('#FFFFFF')); c.restore()


def splitwall(c, s, t, F):
    c.drawRect(box(0, -1400, 1500, 1500), fill('#B9BEC8')); c.drawRect(box(0, 330, 1500, 1500), fill('#8F95A3')); c.drawLine(0, -1400, 0, 1500, line('#FFFFFF', 17))


def fire(c, s, t, F):
    for q in (-1, 1):
        c.save(); c.rotate(q * 14); c.drawRRect(rr(-130, 40, 130, 82, 20), fill('#8A5A34')); c.drawRRect(rr(-130, 40, 130, 82, 20), line('#5E3B22', 5)); c.restore()
    c.drawCircle(0, -10, 210, radial((0, -10), 210, [(0, '#FFC44D', .5), (1, '#FFC44D', 0)]))
    for h, k in (('#F2553D', 1), ('#FF9A3D', .72), ('#FFE27A', .42)):
        w = 9 * SIN(t * 9 + k * 5)
        c.drawPath(skia.Path().moveTo(-72 * k, 50).cubicTo(-96 * k, -40 * k, -30 * k, -70 * k, w, -170 * k - 14 * SIN(t * 11 + k)).cubicTo(34 * k, -80 * k, 100 * k, -40 * k, 72 * k, 50).close(), fill(h))


def steam(c, s, t, F):
    for i in range(3):
        v = (t * .35 + i / 3) % 1
        x = (i - 1) * 100
        c.drawPath(smooth([(x + 16 * SIN(k * 1.2 + t * 2), -k * 24 - 120 * v) for k in range(6)]), line('#FFFFFF', 12, .8 * SIN(v * math.pi)))


def chaos(c, s, t, F):
    """乱飞的提示图标、音符和喇叭。"""
    for i in range(16):
        a = i * 2.39996 + t * (1.5 if i % 2 else -1.2); r = 330 + 190 * noise(i, 2) + 40 * SIN(t * 7 + i)
        k = ease((s.u - i * .03) / .2) * (.8 + .5 * noise(i, 9))
        c.save(); c.translate(math.cos(a) * r, math.sin(a) * r * 1.05); c.rotate(40 * SIN(t * 6 + i)); c.scale(k, k); h = ('#FFC83D', '#5CC8FF', '#7BE3A4', '#FF8FB8')[i % 4]
        if i % 4 == 0:
            c.drawPath(poly((-50, -16), (-10, -16), (46, -52), (46, 52), (-10, 16), (-50, 16)), fill(h)); c.drawPath(poly((-50, -16), (-10, -16), (46, -52), (46, 52), (-10, 16), (-50, 16)), line('#FFFFFF', 5))
        elif i % 4 == 1:
            c.drawRRect(rr(-48, -36, 48, 36, 22), fill(h)); c.drawRRect(rr(-48, -36, 48, 36, 22), line('#FFFFFF', 5)); text(c, '!?', 0, 18, font(BOLD, 50), fill('#22305C'))
        elif i % 4 == 2:
            c.drawOval(oval(-14, 34, 21, 15), fill(h)); c.drawLine(4, 32, 4, -40, line(h, 9)); c.drawLine(4, -40, 36, -26, line(h, 13))
        else:
            c.drawCircle(0, 0, 40, fill(h)); c.drawCircle(0, 0, 40, line('#FFFFFF', 5)); text(c, str(1 + i * 7 % 99), 0, 15, font(BOLD, 42), fill('#7A1030'))
        c.restore()


def battery(c, s, t, F):
    c.drawRRect(rr(222, -38, 256, 38, 10), fill('#1D1A2E')); c.drawRRect(rr(-230, -82, 230, 82, 24), fill('#FFFFFF')); c.drawRRect(rr(-230, -82, 230, 82, 24), line('#1D1A2E', 15)); h = '#28B56A' if s.v > .5 else '#FFB52E' if s.v > .25 else '#E8323F'
    c.drawRRect(rr(-206, -58, -206 + 412 * max(.04, s.v), 58, 12), fill(h)); text(c, f'{round(s.v * 100)} %' if s.num else '', 0, 26, font(BOLD, 74), fill('#1D1A2E')); text(c, s.text, 0, -112, font(BOLD, 52), fill('#FFFFFF'))


def tangle(c, s, t, F):
    """头顶一团越缠越乱的线。"""
    pts = []
    for i in range(46):
        a = i * 1.27; r = 150 * (.35 + .65 * noise(i, 5)); pts.append((math.cos(a + t * .5) * r * 1.35, math.sin(a * 1.13 + t * .4) * r))
    p = smooth(pts); k = ease(s.u / 1.4); c.drawPath(trim(p, k), line('#0A1838', 19)); c.drawPath(trim(p, k), line('#7FB4FF', 10))
    for i in range(6):
        a = math.radians(-168 + i * 31.2); q = pop((s.u - .2 - i * .14) / .25)
        c.save(); c.translate(math.cos(a) * 400, 70 + math.sin(a) * 330 + 12 * SIN(t * 3 + i)); c.scale(q, q); c.drawCircle(0, 0, 52, fill('#EFE8FF')); c.drawCircle(0, 0, 52, line('#6A3BB0', 7)); text(c, '¿?!…?!'[i], 0, 23, font(BOLD, 66), fill('#6A3BB0')); c.restore()


def chest(c, s, t, F):
    """把心收进抽屉盒里；k 0–1 关上，外面贴着笑脸。"""
    k = s.k
    heart(c, 0, lerp(-250, -10, ease(k * 1.5)), 2.5 + .12 * SIN(t * 6), '#5CA0F2')
    if k < .7:
        for q in (-1, 1):
            c.drawLine(q * 22, lerp(-250, -10, k) + 66, q * 22, lerp(-250, -10, k) + 92, line('#BFE3FF', 9))
    c.drawRRect(rr(-210, -40, 210, 180, 22), linear((0, -40), (0, 180), [(0, '#F4B94F'), (1, '#CF8A2A')])); c.drawRRect(rr(-210, -40, 210, 180, 22), line('#FFFFFF', 7))
    c.save(); c.translate(-210, -44); c.rotate(-104 * (1 - ease((k - .45) / .55))); c.drawRRect(rr(0, -44, 420, 6, 18), fill('#E0A03A')); c.drawRRect(rr(0, -44, 420, 6, 18), line('#FFFFFF', 7)); c.restore()
    c.drawCircle(0, 84, 58, fill('#FFE27A')); c.drawCircle(0, 84, 58, line('#FFFFFF', 6))
    for q in (-1, 1):
        c.drawPath(skia.Path().moveTo(q * 21 - 10, 76).quadTo(q * 21, 62, q * 21 + 10, 76), line('#3A2028', 6))
    c.drawPath(skia.Path().moveTo(-25, 94).quadTo(0, 122, 25, 94), line('#3A2028', 7))


def quarrel(c, s, t, F):
    """两个对着喊的对话泡和闪电。"""
    for q in (-1, 1):
        k = 1 + .07 * SIN(t * 15 + q); c.save(); c.translate(q * 170, 12 * SIN(t * 11 + q)); c.scale(k * q, k); n = 11
        p = poly(*[(math.cos(i * math.pi / n) * (150 if i % 2 else 112), math.sin(i * math.pi / n) * (112 if i % 2 else 82)) for i in range(n * 2)]); c.drawPath(p, fill('#F2553D' if q < 0 else '#FF9A3D')); c.drawPath(p, line('#FFFFFF', 7)); c.scale(q, 1); text(c, '#!*' if q < 0 else '!?#', 0, 24, font(BOLD, 70), fill('#FFFFFF')); c.restore()
    b = poly((10, -150), (-44, 6), (-6, 6), (-26, 130), (44, -30), (6, -30), (40, -150)); c.drawPath(b, fill('#FFE27A', .6 + .4 * SIN(t * 19))); c.drawPath(b, line('#FFFFFF', 6))


def dove(c, s, t, F):
    f = SIN(t * 9)
    c.rotate(-6); c.drawPath(skia.Path().moveTo(-20, 0).quadTo(-70, -60 - 50 * f, -10, -120 * f - 20).quadTo(40, -50 * f, 50, 6).close(), fill('#E4EDFF')); c.drawPath(skia.Path().moveTo(-150, 24).cubicTo(-80, 10, -60, -26, 10, -22).cubicTo(40, -60, 96, -56, 100, -20).lineTo(130, -10).lineTo(100, 2).cubicTo(90, 60, -20, 74, -90, 40).close(), fill('#FFFFFF')); c.drawCircle(80, -22, 6, fill('#22305C')); c.drawPath(poly((102, -20), (134, -10), (102, -2)), fill('#FF9A3D'))
    c.drawPath(skia.Path().moveTo(-20, 20).quadTo(-60, -40 * f, 0, -100 * f).quadTo(50, -30 * f, 44, 20).close(), fill('#FFFFFF')); c.drawPath(skia.Path().moveTo(-20, 20).quadTo(-60, -40 * f, 0, -100 * f).quadTo(50, -30 * f, 44, 20), line('#B9CCF0', 5)); c.drawLine(130, -4, 176, 22, line('#37A864', 7)); c.drawOval(oval(160, 2, 15, 8), fill('#45BF74')); c.drawOval(oval(176, 34, 15, 8), fill('#45BF74'))


def window(c, s, t, F):
    c.drawRRect(rr(-160, -210, 160, 210, 16), linear((0, -210), (0, 210), [(0, '#1C2F78'), (1, '#4A4AA8')])); c.drawCircle(50, -90, 56, fill('#FFF0B8')); c.drawCircle(26, -104, 50, fill('#22357E'))
    for i in range(9):
        c.drawCircle(-130 + 260 * noise(i, 3), -180 + 340 * noise(i, 4), 5, fill('#FFFFFF', .4 + .6 * abs(SIN(t * 2 + i))))
    c.drawLine(0, -210, 0, 210, line('#7A76B8', 13)); c.drawLine(-160, 20, 160, 20, line('#7A76B8', 13)); c.drawRRect(rr(-160, -210, 160, 210, 16), line('#8F8BD0', 17))


def desk(c, s, t, F):
    c.drawRRect(rr(-560, 0, 560, 46, 10), fill('#8A5AA0')); c.drawRRect(rr(-560, 0, 560, 46, 10), line('#CDB4E6', 5)); c.drawRect(box(-500, 46, 500, 600), linear((0, 46), (0, 600), [(0, '#5A3F7A'), (1, '#33254E')])); c.drawRRect(rr(-440, 100, -60, 260, 14), line('#8A6AB0', 7)); c.drawRRect(rr(60, 100, 440, 260, 14), line('#8A6AB0', 7))
    for x in (-250, 250):
        c.drawCircle(x, 180, 15, fill('#FFC83D'))
    c.save(); c.translate(-400, 0); c.drawPath(poly((-60, -200), (60, -200), (110, -96), (-110, -96)), fill('#FFD98A')); c.drawLine(0, -96, 0, -6, line('#CDB4E6', 15)); c.drawOval(oval(0, -4, 62, 14), fill('#CDB4E6')); c.drawPath(poly((-110, -96), (110, -96), (230, 0), (-230, 0)), fill('#FFE9A8', .22)); c.restore()


def cassette(c, s, t, F):
    """倒带重放的录音带。"""
    k = pop(s.u / .3); c.scale(k, k); c.rotate(-3 + 2 * SIN(t * 2)); c.drawRRect(rr(-210, -130, 210, 130, 26), linear((0, -130), (0, 130), [(0, '#7A58C8'), (1, '#4B2F96')])); c.drawRRect(rr(-210, -130, 210, 130, 26), line('#FFFFFF', 8)); c.drawRRect(rr(-170, -98, 170, -40, 10), fill(CREAM)); text(c, s.text, 0, -53, fit(BOLD, 42, s.text, 300), fill('#4B2F96')); c.drawRRect(rr(-140, -20, 140, 72, 40), fill('#241A4A'))
    for q in (-1, 1):
        c.save(); c.translate(q * 82, 26); c.rotate(-t * 260); c.drawCircle(0, 0, 34, fill('#FFFFFF'))
        for i in range(6):
            c.save(); c.rotate(i * 60); c.drawRect(box(-5, -36, 5, -18), fill('#4B2F96')); c.restore()
        c.drawCircle(0, 0, 11, fill('#241A4A')); c.restore()


def clock(c, s, t, F):
    k = pop(s.u / .25); c.scale(k, k); c.drawCircle(0, 0, 108, fill(CREAM)); c.drawCircle(0, 0, 108, line('#8A5A34', 15))
    for i in range(12):
        a = i * math.tau / 12; c.drawLine(math.cos(a) * 82, math.sin(a) * 82, math.cos(a) * 92, math.sin(a) * 92, line('#3A2028', 7))
    for sp, r, w in ((3.2, 72, 9), (.27, 48, 12)):
        c.drawLine(0, 0, SIN(t * sp) * r, -math.cos(t * sp) * r, line('#3A2028', w))
    c.drawCircle(0, 0, 11, fill('#D32B3A'))


def orbit(c, s, t, F):
    """十件事绕着脑袋转。"""
    for i in range(10):
        q = pop((s.u - i * .12) / .25)
        if q <= 0:
            continue
        a = i / 10 * math.tau + t * .75; x, y = math.cos(a) * 390, math.sin(a) * 300
        h = ('#5CC8FF', '#FFC83D', '#7BE3A4', '#FF8FB8', '#B79BF2')[i % 5]
        c.save(); c.translate(x, y); c.scale(q, q); c.drawCircle(0, 0, 58, fill('#FFFFFF')); c.drawCircle(0, 0, 58, line(h, 9)); d = dark(h, .35)
        if i == 0:
            heart(c, 0, 4, 1.0, '#F2506A')
        elif i == 1:
            c.drawRRect(rr(-30, -21, 30, 21, 5), line(d, 7)); c.drawPath(poly((-28, -18), (0, 6), (28, -18), close=False), line(d, 7))
        elif i == 2:
            c.drawCircle(0, 0, 27, line(d, 7)); c.drawLine(0, 0, 0, -17, line(d, 6)); c.drawLine(0, 0, 12, 6, line(d, 6))
        elif i == 3:
            text(c, '?', 0, 25, font(BOLD, 72), fill(d))
        elif i == 4:
            c.drawOval(oval(-10, 20, 15, 11), fill(d)); c.drawLine(3, 18, 3, -28, line(d, 7)); c.drawLine(3, -28, 24, -18, line(d, 9))
        elif i == 5:
            c.drawPath(poly((-25, 2), (-7, 20), (26, -18), close=False), line(d, 11))
        elif i == 6:
            c.drawPath(poly((-30, 2), (0, -28), (30, 2), close=False), line(d, 8)); c.drawRect(box(-20, 0, 20, 27), line(d, 7))
        elif i == 7:
            text(c, '$', 0, 24, font(BOLD, 66), fill(d))
        elif i == 8:
            c.drawRRect(rr(-16, -30, 16, 30, 7), line(d, 7))
        else:
            text(c, '!', 0, 25, font(BOLD, 72), fill(d))
        c.restore()


def confetti(c, s, t, F):
    for i in range(46):
        x = (noise(i, 1) - .5) * 1080; y = -700 + (s.u * (420 + 260 * noise(i, 2)) + 300 * noise(i, 3)) % 1700
        c.save(); c.translate(x + 26 * SIN(t * 3 + i), y); c.rotate(t * 200 * (noise(i, 4) - .5) + i * 40); c.drawRect(box(-11, -7, 11, 7), fill(('#FFFFFF', '#8FE0FF', '#FFC83D', '#BFD6FF')[i % 4], .95)); c.restore()


def sign(c, s, t, F):
    """圆徽章图案：icon，hue 边框颜色，text 写在下面。"""
    k = pop(s.u / .28); c.scale(k, k); c.rotate(2.5 * SIN(t * 2 + s.seed)); c.drawCircle(6, 14, 116, fill('#0A0A20', .28)); c.drawCircle(0, 0, 112, radial((-30, -40), 190, [(0, '#FFFFFF'), (1, '#E6ECFA')])); c.drawCircle(0, 0, 112, line(HUES[s.hue], 11)); _sign(c, s.icon, t, 1.35)
    if s.text:
        f = fit(BOLD, 50, s.text, 360); w = f.measureText(s.text) / 2 + 28; r = rr(-w, 88, w, 158, 20); c.drawRRect(r, fill(HUES[s.hue])); c.drawRRect(r, line(CREAM, 6)); text(c, s.text, 0, 140, f, fill(CREAM))


def pump(c, s, t, F):
    """在泵血的心脏小人，work 0–1 越来越吃力。"""
    _pump(c, t, s.work, edge='#FFFFFF')


PROPS = {k: v for k, v in list(globals().items()) if callable(v) and getattr(v, '__module__', '') == __name__ and k not in ('heart', 'room', 'lake', 'iceberg', '_wing', '_pump', '_sign')}
DEFAULTS = dict(sign=dict(icon='heart', hue='blue', text=''), pump=dict(work=0.0), label=dict(text='', hue='blue', solid=0, tilt=-4), burst=dict(text='', hue='red'), bubble=dict(text='', tone='white', tail=-1), mark=dict(v='ok'), bar=dict(text='', v=0.0), buckets=dict(jump=0.0), butterflies=dict(k=0.0),
                scales=dict(a=0, b=0, c=0), booth=dict(text='CONSEJOS'), plant=dict(k=0.0), gate=dict(open=0.0), spot=dict(on=1.0), cams=dict(off=0.0), battery=dict(num=1, text='ENERGÍA', v=1.0), chest=dict(k=0.0), cassette=dict(text='REPLAY'))
