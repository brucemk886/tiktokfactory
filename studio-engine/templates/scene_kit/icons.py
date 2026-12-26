"""细线小图标，画在 100×100 的格子里，原点在中心。S21 和 S22 共用。p 是画笔，f 是实心画笔。"""
import math

import skia

from . import heart_path, line, oval, poly, rr, smooth

SIN = math.sin
ICONS = {}


def icon(f):
    ICONS[f.__name__] = f
    return f


def P(*pts):
    q = skia.Path().moveTo(*pts[0]); [q.lineTo(*v) for v in pts[1:]]; return q


@icon
def heart(c, p, f, t): c.drawPath(heart_path(.86), p)
@icon
def star(c, p, f, t): c.drawPath(poly(*[((42 if i % 2 == 0 else 18) * SIN(i * math.pi / 5), -(42 if i % 2 == 0 else 18) * math.cos(i * math.pi / 5)) for i in range(10)]), p)
@icon
def camera(c, p, f, t): c.drawRRect(rr(-42, -24, 42, 34, 9), p); c.drawCircle(0, 5, 16, p); c.drawPath(P((-18, -24), (-10, -37), (10, -37), (18, -24)), p)
@icon
def music(c, p, f, t): c.drawPath(P((-20, 28), (-20, -30), (30, -38), (30, 20)), p); c.drawCircle(-31, 28, 11, p); c.drawCircle(19, 20, 11, p)
@icon
def eye(c, p, f, t): c.drawPath(skia.Path().moveTo(-44, 0).quadTo(0, -50, 44, 0).quadTo(0, 50, -44, 0).close(), p); c.drawCircle(0, 0, 14, p)
@icon
def gift(c, p, f, t): c.drawRect(skia.Rect.MakeLTRB(-32, -6, 32, 38), p); c.drawRect(skia.Rect.MakeLTRB(-40, -22, 40, -6), p); c.drawLine(0, -22, 0, 38, p); c.drawOval(oval(-13, -32, 13, 9), p); c.drawOval(oval(13, -32, 13, 9), p)
@icon
def globe(c, p, f, t): c.drawCircle(0, 0, 40, p); c.drawOval(oval(0, 0, 17, 40), p); c.drawLine(-40, 0, 40, 0, p)
@icon
def book(c, p, f, t): c.drawPath(skia.Path().moveTo(0, -26).quadTo(-22, -40, -44, -30).lineTo(-44, 30).quadTo(-22, 20, 0, 34).quadTo(22, 20, 44, 30).lineTo(44, -30).quadTo(22, -40, 0, -26).lineTo(0, 34), p)
@icon
def phone(c, p, f, t): c.drawRRect(rr(-25, -44, 25, 44, 10), p); c.drawLine(-7, 32, 7, 32, p)
@icon
def clock(c, p, f, t): c.drawCircle(0, 0, 42, p); a = t * 2.2; c.drawLine(0, 0, 26 * SIN(a), -26 * math.cos(a), p); c.drawLine(0, 0, 17 * SIN(a / 6), -17 * math.cos(a / 6), p)
@icon
def brain(c, p, f, t): 
    for s in (-1, 1): c.drawPath(smooth([(s * 4, -36), (s * 24, -38), (s * 38, -20), (s * 42, 2), (s * 34, 24), (s * 18, 36), (s * 4, 32)]), p); c.drawPath(smooth([(s * 12, -14), (s * 24, -8), (s * 20, 8), (s * 30, 12)]), p)
    c.drawLine(0, -36, 0, 34, p)
@icon
def bolt(c, p, f, t): c.drawPath(poly((8, -44), (-26, 8), (-2, 8), (-10, 44), (26, -10), (2, -10)), p)
@icon
def lock(c, p, f, t): c.drawRRect(rr(-30, -8, 30, 40, 8), p); c.drawPath(skia.Path().moveTo(-19, -8).lineTo(-19, -22).cubicTo(-19, -50, 19, -50, 19, -22).lineTo(19, -8), p); c.drawCircle(0, 14, 5, f)
@icon
def key(c, p, f, t): c.drawCircle(-22, 0, 18, p); c.drawPath(P((-4, 0), (42, 0), (42, 16)), p); c.drawLine(26, 0, 26, 13, p)
@icon
def chat(c, p, f, t): c.drawPath(skia.Path().addRRect(rr(-42, -36, 42, 22, 16)), p); c.drawPath(P((-18, 22), (-24, 42), (2, 22)), p)
@icon
def cup(c, p, f, t):
    c.drawPath(skia.Path().moveTo(-30, -12).lineTo(-26, 34).lineTo(18, 34).lineTo(22, -12).close(), p); c.drawArc(oval(24, 8, 15, 14), -80, 160, False, p)
    for x in (-14, 4): c.drawPath(smooth([(x + 5 * SIN(t * 4 + i * 1.6 + x), -22 - i * 8) for i in range(4)]), p)
@icon
def bowl(c, p, f, t):
    c.drawPath(skia.Path().moveTo(-42, -4).lineTo(42, -4).cubicTo(40, 48, -40, 48, -42, -4).close(), p); c.drawLine(-6, -6, 26, -44, p); c.drawLine(6, -6, 38, -40, p)
@icon
def moon(c, p, f, t): c.drawPath(skia.Path().moveTo(14, -40).cubicTo(-34, -36, -40, 34, 16, 40).cubicTo(-10, 18, -12, -16, 14, -40).close(), p); c.drawLine(30, -20, 30, -8, p); c.drawLine(24, -14, 36, -14, p)
@icon
def sun(c, p, f, t):
    c.drawCircle(0, 0, 18, p)
    for i in range(8): a = i * math.pi / 4 + t * .4; c.drawLine(28 * SIN(a), 28 * math.cos(a), 42 * SIN(a), 42 * math.cos(a), p)
@icon
def cloud(c, p, f, t):
    c.drawPath(skia.Path().moveTo(-28, 12).cubicTo(-52, 10, -48, -22, -24, -18).cubicTo(-18, -46, 22, -44, 24, -16).cubicTo(50, -18, 48, 12, 28, 12).close(), p)
    for i in range(3): y = 22 + (t * 30 + i * 9) % 22; c.drawLine(-20 + i * 20, y, -23 + i * 20, y + 9, p)
@icon
def cross(c, p, f, t): c.drawLine(-30, -30, 30, 30, p); c.drawLine(30, -30, -30, 30, p)
@icon
def check(c, p, f, t): c.drawPath(P((-34, 2), (-10, 28), (36, -26)), p)
@icon
def question(c, p, f, t): c.drawPath(skia.Path().moveTo(-18, -20).cubicTo(-18, -50, 24, -48, 22, -18).cubicTo(20, 2, 0, 0, 0, 18), p); c.drawCircle(0, 36, 6, f)
@icon
def flame(c, p, f, t): c.drawPath(skia.Path().moveTo(2, -44 + 3 * SIN(t * 9)).cubicTo(8, -16, 36, -6, 30, 18).cubicTo(26, 44, -26, 44, -30, 18).cubicTo(-32, 0, -16, -4, -14, -18).cubicTo(-2, -12, 6, -26, 2, -44).close(), p)
@icon
def cat(c, p, f, t):
    c.drawPath(skia.Path().moveTo(-34, -10).lineTo(-32, -42).lineTo(-12, -28).lineTo(12, -28).lineTo(32, -42).lineTo(34, -10).cubicTo(40, 40, -40, 40, -34, -10).close(), p)
    for s in (-1, 1): c.drawCircle(s * 13, -2, 4, f); c.drawLine(s * 20, 12, s * 48, 8 + 3 * SIN(t * 5), p)
    c.drawPath(P((-5, 9), (0, 14), (5, 9)), p)
@icon
def dream(c, p, f, t): cloudy = skia.Path().moveTo(-28, 8).cubicTo(-52, 6, -48, -26, -24, -22).cubicTo(-18, -50, 22, -48, 24, -20).cubicTo(50, -22, 48, 8, 28, 8).close(); c.drawPath(cloudy, p); c.drawCircle(-10, 24, 7, p); c.drawCircle(-24, 39, 4, p); c.save(); c.translate(0, -16); c.scale(.3, .3); star(c, line_like(p, 3), f, t); c.restore()
@icon
def plane(c, p, f, t): c.drawPath(poly((-42, -4), (42, -36), (14, 38), (-4, 8)), p); c.drawLine(-4, 8, 42, -36, p)
@icon
def bell(c, p, f, t): c.save(); c.rotate(9 * SIN(t * 16)); c.drawPath(skia.Path().moveTo(-34, 24).cubicTo(-22, 10, -28, -36, 0, -36).cubicTo(28, -36, 22, 10, 34, 24).close(), p); c.drawArc(oval(0, 28, 9, 9), 0, 180, False, p); c.restore()
@icon
def house(c, p, f, t): c.drawPath(P((-42, -2), (0, -38), (42, -2)), p); c.drawPath(P((-30, -10), (-30, 38), (30, 38), (30, -10)), p); c.drawRect(skia.Rect.MakeLTRB(-9, 10, 9, 38), p)
@icon
def person(c, p, f, t): c.drawCircle(0, -18, 17, p); c.drawPath(skia.Path().moveTo(-32, 38).cubicTo(-32, 0, 32, 0, 32, 38), p)
@icon
def gear(c, p, f, t):
    c.save(); c.rotate(t * 40); q = skia.Path()
    for i in range(32): a = i * math.tau / 32; r = 40 if i % 4 < 2 else 30; (q.lineTo if i else q.moveTo)(r * SIN(a), r * math.cos(a))
    q.close(); c.drawPath(q, p); c.drawCircle(0, 0, 12, p); c.restore()
@icon
def bandage(c, p, f, t): c.save(); c.rotate(-38); c.drawRRect(rr(-44, -16, 44, 16, 16), p); c.drawLine(-14, -16, -14, 16, p); c.drawLine(14, -16, 14, 16, p); c.drawCircle(0, 0, 3, f); c.restore()


def line_like(p, k):
    q = skia.Paint(p); q.setStrokeWidth(p.getStrokeWidth() * k); return q
