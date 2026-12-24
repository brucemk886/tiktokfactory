"""几个模板共用的小图案，都画在约 ±60 的范围内。每个函数 (c, t)。
各模板自己决定外框，这里只管图案，所以加一个图案，用到 sign 的模板就都能用。"""
import math

import skia

from . import box, fill, heart_path, line, oval, poly, rr

INK, CREAM = '#1D1A2E', '#FFF6DC'
SIN = math.sin


def both(c, p, h, w=5):
    c.drawPath(p, fill(h)); c.drawPath(p, line(INK, w))


def tear(c, t):
    """眼泪。"""
    s = 1 + .04 * SIN(t * 4); c.scale(s, 2 - s); both(c, skia.Path().moveTo(0, -56).cubicTo(10, -24, 42, -4, 42, 22).cubicTo(42, 62, -42, 62, -42, 22).cubicTo(-42, -4, -10, -24, 0, -56).close(), '#7CC6FF')
    c.drawPath(skia.Path().moveTo(-22, 20).quadTo(-20, 38, -4, 42), line('#FFFFFF', 7))


def football(c, t):
    """橄榄球。"""
    c.rotate(-30 + 9 * SIN(t * 4)); both(c, skia.Path().moveTo(-58, 0).quadTo(0, -62, 58, 0).quadTo(0, 62, -58, 0).close(), '#B8623A'); c.drawLine(-22, 0, 22, 0, line('#FFFFFF', 5))
    for x in (-14, 0, 14):
        c.drawLine(x, -9, x, 9, line('#FFFFFF', 5))


def brain(c, t):
    """大脑。"""
    b = [(-24, -20, 26), (6, -28, 25), (32, -12, 23), (34, 14, 19), (-32, 8, 22), (-10, 18, 26), (16, 20, 22)]
    for d, h in ((5, INK), (0, '#FF9FB2')):
        for x, y, r in b:
            c.drawCircle(x, y, r + d, fill(h))
    for q in (((-44, -8), (-24, -24), (-32, 6)), ((-14, -44), (-4, -20), (16, -36)), ((2, -4), (22, -14), (44, 0)), ((-24, 28), (-6, 8), (14, 24))):
        c.drawPath(skia.Path().moveTo(*q[0]).quadTo(*q[1], *q[2]), line('#C95F7C', 5))


def alarm(c, t):
    """警报灯。"""
    both(c, skia.Path().moveTo(-32, 28).lineTo(-32, 0).cubicTo(-32, -42, 32, -42, 32, 0).lineTo(32, 28).close(), '#F0525F'); both(c, skia.Path().addRRect(rr(-44, 28, 44, 50, 6)), CREAM)
    for a in (-60, 0, 60):
        c.save(); c.rotate(a); c.drawLine(0, -46, 0, -56 - 6 * SIN(t * 13), line('#F2A93B', 8)); c.restore()


def pedals(c, t):
    """油门和刹车同时踩。"""
    for x, k, d in ((-28, '#F0525F', 8), (28, '#5FD08F', 4 + 5 * SIN(t * 7))):
        c.drawLine(x, -56, x, -20 + d, line(INK, 10)); both(c, skia.Path().addRRect(rr(x - 23, -26 + d, x + 23, 40 + d, 8)), k)
        for i in range(3):
            c.drawLine(x - 12, -8 + i * 16 + d, x + 12, -8 + i * 16 + d, line(INK, 4))


def gauge(c, t):
    """指针冲到红区的压力表。"""
    c.drawCircle(0, 0, 54, fill(CREAM)); c.drawCircle(0, 0, 54, line(INK, 6)); c.drawArc(oval(0, 0, 38, 38), 180, 110, False, line('#5FD08F', 10)); c.drawArc(oval(0, 0, 38, 38), 300, 60, False, line('#F0525F', 10))
    a = math.radians(52 + 8 * SIN(t * 15)); c.drawLine(0, 6, 36 * SIN(a), 6 - 36 * math.cos(a), line(INK, 8))


def lock(c, t):
    """锁：憋着、藏着。"""
    p = skia.Path().moveTo(-22, -4).lineTo(-22, -24).arcTo(22, 22, 0, skia.Path.kSmall_ArcSize, skia.PathDirection.kCW, 22, -24).lineTo(22, -4); c.drawPath(p, line(INK, 20)); c.drawPath(p, line('#D5DAE6', 10))
    both(c, skia.Path().addRRect(rr(-40, -10, 40, 50, 14)), '#FFC857'); c.drawCircle(0, 14, 9, fill(INK)); c.drawRRect(rr(-4, 14, 4, 34, 4), fill(INK))


def heart(c, t):
    """爱心。"""
    s = 1.05 + .06 * SIN(t * 5); c.scale(s, s); both(c, heart_path(1), '#FF5D7E'); c.drawOval(oval(-24, -20, 9, 7), fill('#FFFFFF', .7))


def talk(c, t):
    """说出口的话。"""
    both(c, skia.Op(skia.Path().addRRect(rr(-54, -44, 54, 26, 24)), poly((-26, 16), (6, 16), (-30, 54)), skia.PathOp.kUnion_PathOp), '#FFFFFF')
    for i in range(3):
        c.drawCircle(-26 + i * 26, -9 - 7 * max(0, SIN(t * 7 - i * .9)), 8, fill('#4C8FE8'))


def eye(c, t):
    """看着、有秘密。"""
    both(c, skia.Path().moveTo(-58, 0).quadTo(0, -62, 58, 0).quadTo(0, 62, -58, 0).close(), '#FFFFFF'); x = 9 * SIN(t * 2); c.drawCircle(x, 0, 21, fill('#4C8FE8')); c.drawCircle(x, 0, 10, fill(INK)); c.drawCircle(x + 6, -7, 5, fill('#FFFFFF'))


def bulb(c, t):
    """新知识。"""
    both(c, skia.Path().moveTo(-18, 22).cubicTo(-60, -10, -40, -58, 0, -58).cubicTo(40, -58, 60, -10, 18, 22).close(), '#FFD95A'); both(c, skia.Path().addRRect(rr(-19, 22, 19, 50, 8)), '#C9CDD6'); c.drawLine(-15, 36, 15, 36, line(INK, 4)); c.drawPath(poly((-14, -14), (-5, -2), (5, -14), (14, -2), close=False), line('#E08A1E', 6))


SIGNS = {f.__name__: f for f in (tear, football, brain, alarm, pedals, gauge, lock, heart, talk, eye, bulb)}


def sign(c, name, t, size=1.0):
    c.save(); c.scale(size, size); SIGNS[name](c, t); c.restore()


def pump(c, t, work=0.0, hue='#F0525F', edge=INK):
    """在泵血的心脏小人，左右各一条血管，约 ±330 宽。work 0–1：表情变吃力、出汗，血管收窄。"""
    b = max(0, SIN(t * 6)) ** 2 * (.5 + .7 * work); q = 1 - .45 * work
    for d in (-1, 1):
        for w, h in ((78 * q + 12, edge), (78 * q, '#D6455E'), (46 * q, '#F7A1AE')):
            c.drawLine(d * 90, -10, d * 330, 6, line(h, w))
        for i in range(3):
            k = (t * .5 + i / 3) % 1; x = -330 + 240 * k if d < 0 else 90 + 240 * k; c.drawOval(oval(x, 0, 18 * q, 14 * q), fill('#B0263F', SIN(k * math.pi)))
    c.save(); c.scale(3.1 + .26 * b, 3.1 + .12 * b); c.drawPath(heart_path(1), fill(hue)); c.drawPath(heart_path(1), line(edge, 2.6)); c.drawPath(skia.Path().moveTo(-36, -14).cubicTo(-35, -25, -27, -30, -20, -29), line('#FFB9C2', 6)); c.restore()
    for d in (-1, 1):
        c.drawPath(skia.Path().moveTo(d * 58 - 18, -30).quadTo(d * 58, -48 if work < .5 else -18, d * 58 + 18, -30), line(INK, 9))
    c.drawPath(skia.Path().moveTo(-24, 16).quadTo(0, 38 if work < .5 else -4, 24, 16), line(INK, 9))
    for i in range(4):
        k = (t * 1.1 + i / 4) % 1; d = 1 if i % 2 else -1; a = SIN(k * math.pi) * work
        c.save(); c.translate(d * (165 + 60 * k), -110 + 120 * k * k); c.scale(.3, .3); c.drawPath(skia.Path().moveTo(0, -56).cubicTo(10, -24, 42, -4, 42, 22).cubicTo(42, 62, -42, 62, -42, 22).cubicTo(-42, -4, -10, -24, 0, -56).close(), fill('#7CC6FF', a)); c.restore()
