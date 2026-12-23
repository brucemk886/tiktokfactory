"""气泡和肚子里的小图标，都画在约 ±60 的范围内。每个函数 (c, t, hue)。"""
import math

import skia

from ..scene_kit import box, dark, fill, heart_path, light, line, oval, poly, rr
from .kid import INK, head

CREAM = '#FFF6DC'


def bust(c, x, y, s, look, t, face='happy'):
    c.save(); c.translate(x, y); c.scale(s, s); head(c, look, face, t); c.restore()


def family(c, t, h):
    """一家人。"""
    bust(c, -30, -8, .30, 'gus', t); bust(c, 32, -8, .30, 'rosa', t); bust(c, 2, 34, .22, 'finn', t)


def cat(c, t, h):
    """猫。"""
    p = poly((-40, 10), (-44, -44), (-18, -24), (18, -24), (44, -44), (40, 10), (24, 38), (-24, 38))
    c.drawPath(p, fill('#F2A65A')); c.drawPath(p, line(INK, 4))
    for s in (-1, 1):
        c.drawCircle(s * 17, -2, 5, fill(INK)); c.drawLine(s * 14, 16, s * 46, 10 + 3 * math.sin(t * 5), line(INK, 3)); c.drawLine(s * 14, 21, s * 44, 26, line(INK, 3))
    c.drawPath(poly((-5, 9), (5, 9), (0, 15)), fill('#E4576B'))


def guitar(c, t, h):
    """吉他。"""
    c.save(); c.rotate(36 + 4 * math.sin(t * 4))
    c.drawRRect(rr(-6, -62, 6, 0, 3), fill('#7A3B2E')); c.drawCircle(0, 30, 27, fill('#F28C38')); c.drawCircle(0, 0, 20, fill('#F28C38')); c.drawCircle(0, 18, 8, fill(INK)); c.drawRRect(rr(-10, -70, 10, -52, 4), fill(INK)); c.restore()


def record(c, t, h):
    c.save(); c.rotate(t * 90)
    c.drawCircle(0, 0, 54, fill('#33205E'))
    for r in (44, 35):
        c.drawCircle(0, 0, r, line('#6B4FB0', 2.5))
    c.drawCircle(0, 0, 22, fill('#FF7A59')); c.drawCircle(8, 8, 5, fill(CREAM)); c.drawCircle(0, 0, 5, fill('#33205E'))
    c.restore()


def lock(c, t, h):
    c.drawPath(skia.Path().moveTo(-22, -4).lineTo(-22, -24).arcTo(22, 22, 0, skia.Path.kSmall_ArcSize, skia.PathDirection.kCW, 22, -24).lineTo(22, -4), line(CREAM, 11))
    c.drawRRect(rr(-38, -8, 38, 48, 14), fill('#FFC857'))
    c.drawCircle(0, 14, 9, fill('#5B2A66')); c.drawRRect(rr(-4, 14, 4, 34, 4), fill('#5B2A66'))


def rain(c, t, h):
    for x, y, r in ((-26, -8, 24), (4, -22, 30), (32, -6, 21)):
        c.drawCircle(x, y, r, fill('#DCE6FF'))
    c.drawRRect(rr(-48, -10, 52, 16, 13), fill('#DCE6FF'))
    for i in range(4):
        k = (t * 1.3 + i * .27) % 1
        x = -32 + i * 22
        c.drawLine(x, 24 + 26 * k, x - 4, 38 + 26 * k, line('#8FD3FF', 6, 1 - k))


def heart(c, t, h):
    c.save(); s = 1.05 + .06 * math.sin(t * 5); c.scale(s, s)
    c.drawPath(heart_path(1), fill('#FF5D7E')); c.drawOval(oval(-24, -20, 9, 7), fill('#FFFFFF', .6))
    c.restore()


def house(c, t, h):
    c.drawRect(box(-34, -4, 34, 46), fill(CREAM)); c.drawPath(poly((-50, 0), (0, -48), (50, 0)), fill('#FF7A59'))
    c.drawRRect(rr(-10, 14, 12, 46, 8), fill('#8E3FA8')); c.drawRRect(rr(18, 8, 30, 22, 3), fill('#FFC857'))


def star(c, t, h):
    pts = [((54 if i % 2 == 0 else 25) * math.sin(i * math.pi / 5 + t * .4), -(54 if i % 2 == 0 else 25) * math.cos(i * math.pi / 5 + t * .4)) for i in range(10)]
    p = line('#FFD95A', 10); p.setStrokeJoin(skia.Paint.kRound_Join)
    c.drawPath(poly(*pts), fill('#FFD95A')); c.drawPath(poly(*pts), p)


def flame(c, t, h):
    w = 5 * math.sin(t * 7)
    c.drawPath(skia.Path().moveTo(0, 54).cubicTo(-52, 46, -34, -4, w, -56).cubicTo(12, -20, 48, 0, 34, 32).cubicTo(28, 48, 14, 54, 0, 54).close(), fill('#FF8A3D'))
    c.drawPath(skia.Path().moveTo(0, 54).cubicTo(-26, 46, -16, 16, w * .6, -10).cubicTo(8, 8, 26, 22, 16, 42).cubicTo(12, 50, 6, 54, 0, 54).close(), fill('#FFE27A'))


def plane(c, t, h):
    c.save(); c.rotate(-10 + 4 * math.sin(t * 2))
    c.drawPath(poly((-54, 4), (56, -34), (4, 44)), fill(CREAM)); c.drawPath(poly((56, -34), (-14, 16), (4, 44)), fill('#A9C7FF')); c.drawPath(poly((56, -34), (-14, 16), (-18, 46)), fill('#7FA3EE'))
    c.restore()


def note(c, t, h):
    y = 4 * math.sin(t * 5)
    c.drawPath(skia.Path().moveTo(-18, 32 + y).lineTo(-18, -38 + y).lineTo(32, -48 + y).lineTo(32, 20 + y), line(CREAM, 10))
    c.drawOval(oval(-31, 34 + y, 18, 14), fill(CREAM)); c.drawOval(oval(19, 22 + y, 18, 14), fill(CREAM))


def book(c, t, h):
    c.drawRRect(rr(-54, -36, 54, 42, 8), fill('#8E3FA8'))
    for d in (-1, 1):
        c.drawPath(skia.Path().moveTo(0, -30).quadTo(d * 26, -44, d * 48, -32).lineTo(d * 48, 32).quadTo(d * 26, 20, 0, 36).close(), fill(CREAM))
        for i in range(3):
            c.drawLine(d * 12, -14 + i * 14, d * 38, -19 + i * 14, line('#C9A7D8', 4))


def moon(c, t, h):
    p = skia.Op(skia.Path().addCircle(0, 0, 48), skia.Path().addCircle(22, -14, 42), skia.PathOp.kDifference_PathOp)
    c.drawPath(p, fill('#FFE9A8'))


def tree(c, t, h):
    c.drawRRect(rr(-7, 10, 7, 54, 5), fill('#8A4B3C'))
    for x, y, r in ((0, -26, 30), (-24, -2, 25), (24, -2, 25)):
        c.drawCircle(x, y, r, fill('#6FD39B'))


def cup(c, t, h):
    c.drawPath(skia.Path().moveTo(34, 0).cubicTo(66, -4, 62, 36, 28, 32), line(CREAM, 9))
    c.drawPath(skia.Path().moveTo(-40, -14).lineTo(40, -14).lineTo(30, 46).lineTo(-30, 46).close(), fill(CREAM))
    for i in (-1, 1):
        c.drawPath(skia.Path().moveTo(i * 14, -26).cubicTo(i * 14 - 12, -38, i * 14 + 12, -46, i * 14, -58), line('#FFFFFF', 5, .55 + .3 * math.sin(t * 3 + i)))


def globe(c, t, h):
    c.drawCircle(0, 0, 50, fill('#58B7F0'))
    c.save(); c.clipPath(skia.Path().addCircle(0, 0, 50), doAntiAlias=True)
    x = (t * 22) % 140
    for k in (-140, 0, 140):
        c.drawOval(oval(-30 + x + k, -14, 28, 18), fill('#7EDB9A')); c.drawOval(oval(10 + x + k, 20, 22, 15), fill('#7EDB9A'))
    c.restore()


def question(c, t, h):
    """问号。"""
    from ..scene_kit import font, text
    text(c, '?', 0, 38, font('TitanOne-Regular', 104), fill(CREAM))


def empty(c, t, h):
    """空荡荡的走廊。"""
    c.drawRect(box(-50, -44, 50, 44), fill('#3B7F86')); c.drawRect(box(-20, -16, 20, 20), fill('#12353F'))
    for a, b in (((-50, -44), (-20, -16)), ((50, -44), (20, -16)), ((-50, 44), (-20, 20)), ((50, 44), (20, 20))):
        c.drawLine(*a, *b, line('#B9F0E0', 4))


def tear(c, t, h):
    """眼泪。"""
    p = skia.Path().moveTo(0, -56).cubicTo(10, -24, 42, -4, 42, 22).cubicTo(42, 62, -42, 62, -42, 22).cubicTo(-42, -4, -10, -24, 0, -56).close(); s = 1 + .04 * math.sin(t * 4); c.scale(s, 2 - s); c.drawPath(p, fill('#7CC6FF')); c.drawPath(p, line(INK, 4)); c.drawPath(skia.Path().moveTo(-22, 20).quadTo(-20, 38, -4, 42), line('#FFFFFF', 7))


def football(c, t, h):
    """橄榄球。"""
    c.save(); c.rotate(-30 + 9 * math.sin(t * 4)); p = skia.Path().moveTo(-58, 0).quadTo(0, -62, 58, 0).quadTo(0, 62, -58, 0).close(); c.drawPath(p, fill('#B8623A')); c.drawPath(p, line(INK, 4)); c.drawLine(-22, 0, 22, 0, line('#FFFFFF', 5))
    for x in (-14, 0, 14):
        c.drawLine(x, -9, x, 9, line('#FFFFFF', 5))
    c.restore()


def brain(c, t, h):
    """大脑。"""
    b = [(-24, -20, 26), (6, -28, 25), (32, -12, 23), (34, 14, 19), (-32, 8, 22), (-10, 18, 26), (16, 20, 22)]
    for x, y, r in b:
        c.drawCircle(x, y, r + 4, fill(INK))
    for x, y, r in b:
        c.drawCircle(x, y, r, fill('#FF9FB2'))
    for q in (((-44, -8), (-24, -24), (-32, 6)), ((-14, -44), (-4, -20), (16, -36)), ((2, -4), (22, -14), (44, 0)), ((-24, 28), (-6, 8), (14, 24))):
        c.drawPath(skia.Path().moveTo(*q[0]).quadTo(*q[1], *q[2]), line('#C95F7C', 5))


def alarm(c, t, h):
    """警报灯。"""
    p = skia.Path().moveTo(-32, 24).lineTo(-32, -4).cubicTo(-32, -46, 32, -46, 32, -4).lineTo(32, 24).close(); c.drawPath(p, fill('#F0525F')); c.drawPath(p, line(INK, 4)); c.drawRRect(rr(-44, 24, 44, 44, 6), fill(CREAM)); c.drawRRect(rr(-44, 24, 44, 44, 6), line(INK, 4))
    for a in (-60, 0, 60):
        c.save(); c.rotate(a); c.drawLine(0, -48, 0, -58 - 6 * math.sin(t * 13), line('#FFD35C', 7)); c.restore()


def pedals(c, t, h):
    """油门和刹车。"""
    for x, k, d in ((-28, '#F0525F', 8), (28, '#5FD08F', 4 + 5 * math.sin(t * 7))):
        c.drawLine(x, -56, x, -20 + d, line(INK, 9)); c.drawRRect(rr(x - 23, -26 + d, x + 23, 40 + d, 8), fill(k)); c.drawRRect(rr(x - 23, -26 + d, x + 23, 40 + d, 8), line(INK, 4))
        for i in range(3):
            c.drawLine(x - 12, -8 + i * 16 + d, x + 12, -8 + i * 16 + d, line(INK, 4))


def gauge(c, t, h):
    """血压表。"""
    c.drawCircle(0, 0, 54, fill(CREAM)); c.drawCircle(0, 0, 54, line(INK, 5)); c.drawArc(oval(0, 0, 40, 40), 180, 110, False, line('#5FD08F', 9)); c.drawArc(oval(0, 0, 40, 40), 300, 60, False, line('#F0525F', 9)); a = math.radians(52 + 8 * math.sin(t * 15)); c.drawLine(0, 6, 36 * math.sin(a), 6 - 36 * math.cos(a), line(INK, 7)); c.drawCircle(0, 6, 8, fill(INK))


ICONS = {f.__name__: f for f in (family, cat, guitar, record, lock, rain, heart, house, star, flame, plane, note, book, moon, tree, cup, globe, question, empty, tear, football, brain, alarm, pedals, gauge)}
