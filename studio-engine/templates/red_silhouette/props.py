"""人物身边的亮色道具。hand 画在手上 (c, 关节, 颜色, 时间)；ground 画在地面 (c, 颜色, 时间, 出现后的秒数)。"""
import math

import skia

from ..scene_kit import box, clamp, ease, fill, lerp, line, noise, oval, poly, rr, smooth
from .figure import ARM, _tube, crown

K = '#000000'


def _cut(c, path, ink, w=0):
    c.drawPath(path, line(K, 15 + w)); c.drawPath(path, line(ink, w) if w else fill(ink))


# ---- 手上 ----
def lid(c, j, ink, t):
    """举在头顶的大锅盖，扎满了箭，每挨一下就往下一沉。"""
    x, y = (j['haN'][0] + j['haF'][0]) / 2, (j['haN'][1] + j['haF'][1]) / 2
    h = max(0, math.sin(t * 5.3)) ** 6
    c.save(); c.translate(x, y - 30 + 6 * h); c.rotate(9 + 4 * h)
    for i in range(5):
        a = -34 + 17 * i + 3 * math.sin(t * 5.3 + i)
        c.save(); c.translate(-96 + 48 * i, -26); c.rotate(a * .5); c.drawLine(0, 0, 0, -78, line(ink, 7))
        for d in (0, 14):
            c.drawPath(skia.Path().moveTo(-12, -92 + d).lineTo(0, -78 + d).lineTo(12, -92 + d), line(ink, 6))
        c.restore()
    _cut(c, skia.Path().addOval(oval(0, 0, 148, 42)), ink); c.drawOval(oval(0, -4, 104, 25), line(K, 7)); c.drawOval(oval(0, -10, 24, 11), fill(K)); c.restore()


def magnifier(c, j, ink, t):
    x, y = j['haN']
    c.save(); c.translate(x, y); c.rotate(64)
    c.drawLine(0, 0, 0, -58, line(ink, 12)); c.drawCircle(0, -92, 34, line(ink, 9)); c.drawPath(skia.Path().addArc(oval(0, -92, 21, 21), 200, 70), line(ink, 5)); c.restore()


def book(c, j, ink, t):
    x, y = j['ha1']
    c.save(); c.translate(x - 4, y - 8); c.rotate(-10); _cut(c, skia.Path().addRRect(rr(-34, -46, 34, 46, 6)), ink); c.drawLine(-20, -40, -20, 40, line(K, 5)); c.drawLine(-6, -16, 20, -16, line(K, 5)); c.restore()


def rock(c, j, ink, t):
    x, y = (j['haN'][0] + j['haF'][0]) / 2, (j['haN'][1] + j['haF'][1]) / 2
    c.save(); c.translate(x + 6, y - 44); c.rotate(5 * math.sin(t / .7 * math.pi))
    o = [(80 * math.cos(a) * (1 + .12 * math.sin(a * 3)), 70 * math.sin(a) * (1 + .1 * math.cos(a * 4))) for a in [i * math.tau / 8 for i in range(8)]]
    _cut(c, poly(*o), ink); c.drawPath(skia.Path().moveTo(-28, -44).lineTo(-6, -8).lineTo(-32, 24), line(K, 6)); c.drawLine(-6, -8, 44, -18, line(K, 6)); c.restore()


HANDS = {f.__name__: f for f in (lid, magnifier, book, rock)}


# ---- 地面 ----
def cube(c, ink, t, u):
    """方墩。"""
    c.drawRect(box(-64, -108, 64, 0), fill(ink))


def stool(c, ink, t, u):
    """梯形矮凳。"""
    c.drawPath(poly((-40, -98), (46, -98), (66, 0), (-60, 0)), fill(ink))


def chair(c, ink, t, u):
    """正面的高脚凳。"""
    c.drawRect(box(-62, -112, 62, -92), fill(ink))
    for d in (-1, 1):
        c.drawLine(d * 50, -96, d * 62, -5, line(ink, 10))


def flames(c, ink, t, u):
    """手绘的火苗把人围住。"""
    for i in range(11):
        a = (i - 5) / 5
        x = a * 235
        h = (500 - 270 * a * a - 90 * (i % 2)) * (.86 + .14 * math.sin(t * 7 + i * 2.3)) * ease(u / .5)
        w = 26 * math.sin(t * 5 + i * 1.7) - 30 * a
        c.drawPath(skia.Path().moveTo(x, -6 - 30 * abs(a)).cubicTo(x - 46, -h * .34, x + 34 + w, -h * .55, x - 12 + w, -h).cubicTo(x + 44 + w, -h * .6, x + 30, -h * .34, x + 40, -10 - 30 * abs(a)), line(ink, 5))
    for i in range(6):
        k = (t * .8 + noise(i, 2)) % 1
        x = -190 + 76 * i + 20 * math.sin(k * 7 + i)
        c.drawPath(skia.Path().moveTo(x, -150 - 260 * k).quadTo(x - 13, -128 - 260 * k, x, -118 - 260 * k).quadTo(x + 13, -128 - 260 * k, x, -150 - 260 * k).close(), fill(ink, math.sin(k * math.pi)))


def hatch(c, ink, t, u):
    """身后发抖的斜线。"""
    j = int(t * 9)
    for i in range(10):
        y = -470 + i * 24
        d = 12 * noise(i, j)
        c.drawLine(-112 + d, y + 26, 118 - d, y - 26, line(ink, 4, .9))


def clouds(c, ink, t, u):
    """一圈空白的念头云，慢慢变形。"""
    for i, (x, y, r) in enumerate(((-190, -450, 66), (-40, -560, 76), (120, -480, 68), (196, -350, 66))):
        k = ease(clamp(u / .4 - i * .45))
        if k <= 0:
            continue
        n = 9
        p = skia.Path()
        pts = [(x + r * 1.12 * k * math.cos(q * math.tau / n + i), y + 6 * math.sin(t * 2 + i) + r * .74 * k * math.sin(q * math.tau / n + i)) for q in range(n)]
        p.moveTo(*pts[0])
        for q in range(n):
            (a, b), (e, f) = pts[q], pts[(q + 1) % n]
            s = 1.34 + .07 * math.sin(t * 6 + q * 2 + i)
            cy = y + 6 * math.sin(t * 2 + i)
            p.quadTo(x + ((a + e) / 2 - x) * s, cy + ((b + f) / 2 - cy) * s, e, f)
        c.drawPath(p, line(ink, 5.5))
        if u > 1.2:
            from ..scene_kit import font, text
            c.save(); c.translate(x, y + 6 * math.sin(t * 2 + i)); c.rotate(8 * math.sin(t * 4 + i)); text(c, '?', 0, 22, font('Outfit-SemiBold', 62), fill(ink, clamp((u - 1.2) * 3 - i * .4))); c.restore()
    for i in range(3):
        c.drawCircle(56 + 26 * i, -410 - 24 * i, 5 + 3 * i, line(ink, 4))


def bed(c, ink, t, u, mode='toss'):
    """床上翻来覆去的人。toss 双手乱挥，still 枕着手冒念头。"""
    c.drawRect(box(-330, -196, -304, 0), fill(ink)); c.drawRect(box(300, -132, 326, 0), fill(ink)); c.drawRect(box(-320, -92, 316, -48), fill(ink))
    b = 5 * math.sin(t * 2.2)
    q = skia.Path().moveTo(-110, -108).cubicTo(-120, -190 + b, -60, -226 + b, 20, -218 + b).cubicTo(120, -212 + b, 190, -204, 232, -176).cubicTo(276, -146, 290, -116, 296, -106).close()
    c.drawPath(q, fill(K)); c.drawPath(q, line(ink, 5.5)); c.drawPath(skia.Path().moveTo(40, -196 + b).quadTo(90, -186, 130, -190 + b), line(ink, 4))
    c.drawPath(skia.Path().moveTo(-298, -112).cubicTo(-300, -150, -180, -150, -176, -112), line(ink, 5))
    hx, hy = -222, -152 + 2 * math.sin(t * 3)
    s = (-128, -156)
    _tube(c, ((-96, -124), (-128, -150)), 58, ink, True)
    if mode == 'toss':
        k = .5 + .5 * math.sin(t * 2.9)
        q = .5 + .5 * math.sin(t * 2.9 + 2.8)
        c.save(); c.translate(hx, hy); c.rotate(-80 + 9 * math.sin(t * 4)); c.drawCircle(0, 0, 50, fill(K)); crown(c, ink, t); c.drawCircle(0, 0, 43, fill(ink))
        for x in (-13, 13):
            c.drawLine(x - 7, -6, x + 7, -6, line(K, 5))
        c.drawPath(skia.Path().moveTo(-10, 18).quadTo(0, 8, 10, 18), line(K, 5)); c.restore()
        _tube(c, (s, (lerp(-150, -120, k), lerp(-232, -262, k)), (lerp(-232, -196, k), lerp(-222, -318, k))), ARM - 4, ink)
        _tube(c, (s, (lerp(-176, -146, q), lerp(-104, -238, q)), (lerp(-262, -224, q), lerp(-128, -262, q))), ARM - 4, ink)
        j = int(t * 9)
        for z in range(2):
            c.drawPath(smooth([(-246 + 58 * math.sin(i * 2.2 + z + noise(i, j + z)), -330 + 40 * math.cos(i * 1.7 + z) * (.5 + noise(i, z))) for i in range(15)]), line(ink, 3.6))
    else:
        c.drawCircle(hx, hy, 50, fill(K)); c.save(); c.translate(hx, hy); c.rotate(-80); crown(c, ink, t); c.restore(); c.drawCircle(hx, hy, 43, fill(ink))
        for y in (-12, 10):
            c.drawCircle(hx - 8, hy + y, 4.5, fill(K))
        c.drawPath(skia.Path().moveTo(hx + 16, hy - 8).quadTo(hx + 8, hy, hx + 16, hy + 9), line(K, 5))
        _tube(c, (s, (-96, -214 + 5 * math.sin(t * 2)), (-62, -146)), ARM - 4, ink)
        for i, (x, y, r) in enumerate(((-250, -350, 54), (-160, -400, 60), (-128, -304, 52), (40, -350, 40))):
            g = ease(clamp(u / .3 - i * .5)) * (1 + .05 * math.sin(t * 3 + i * 2))
            c.drawCircle(x + 5 * math.sin(t * 1.8 + i), y + 6 * math.sin(t * 2.1 + i), r * g, fill(K)); c.drawCircle(x + 5 * math.sin(t * 1.8 + i), y + 6 * math.sin(t * 2.1 + i), r * g, line(ink, 5))
        for i in range(3):
            c.drawCircle(-216 + 6 * i, -226 - 24 * i, 5 + 2.5 * i, line(ink, 4))


def bed_still(c, ink, t, u):
    """躺着想事情。"""
    bed(c, ink, t, u, 'still')


GROUNDS = {f.__name__: f for f in (cube, stool, chair, flames, hatch, clouds, bed, bed_still)}
BEHIND = ('hatch', 'flames', 'cube', 'stool', 'chair')
