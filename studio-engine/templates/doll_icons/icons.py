"""图标库。每个图标画在 -50..50 的方框里，(0,0) 是中心。
p：u=出现后经过的秒数，t=全片时间，text=文字，at=画面里的附加时间点。"""
import math
import skia
from .kit import clamp, ease, fill, line, font, draw_text, text_width

WHITE, CORAL, MINT, GOLD, SKY, SLATE, WOOD = \
    '#FFF6E9', '#FF7D74', '#7BE8B4', '#FFC95E', '#8FD3FF', '#AEB4D0', '#E2A46B'
INK = '#12131C'


def P(*pts, close=False):
    p = skia.Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if close:
        p.close()
    return p


def rr(x0, y0, x1, y1, r):
    return skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x0, y0, x1, y1), r, r)


def heart(c, p):
    s = 1 + .05 * math.sin(p['t'] * 5.2)
    c.scale(s, s)
    h = skia.Path()
    h.moveTo(0, 46)
    h.cubicTo(-22, 26, -52, 8, -50, -16)
    h.cubicTo(-48, -42, -14, -46, 0, -20)
    h.cubicTo(14, -46, 48, -42, 50, -16)
    h.cubicTo(52, 8, 22, 26, 0, 46)
    c.drawPath(h, fill(CORAL))
    c.drawPath(skia.Path().moveTo(-36, -14).cubicTo(-35, -25, -27, -30, -20, -29), line('#FFD9D2', 6))


def hourglass(c, p):
    k = (p['u'] % 6) / 6
    c.drawLine(-30, -46, 30, -46, line(WHITE, 8))
    c.drawLine(-30, 46, 30, 46, line(WHITE, 8))
    g = skia.Path()
    g.moveTo(-23, -42); g.cubicTo(-23, -14, -4, -10, -4, 0); g.cubicTo(-4, 10, -23, 14, -23, 42)
    g.lineTo(23, 42); g.cubicTo(23, 14, 4, 10, 4, 0); g.cubicTo(4, -10, 23, -14, 23, -42); g.close()
    c.save()
    c.clipPath(g, doAntiAlias=True)
    c.drawRect(skia.Rect.MakeLTRB(-30, -30 + 26 * k, 30, 0), fill(GOLD))
    c.drawPath(P((-34, 46), (0, 36 - 24 * k), (34, 46), close=True), fill(GOLD))
    c.drawRect(skia.Rect.MakeLTRB(-1.6, 0, 1.6, 44), fill(GOLD))
    c.restore()
    c.drawPath(g, line(WHITE, 4.5))


def mute(c, p):
    c.drawPath(P((-46, -15), (-28, -15), (-2, -36), (-2, 36), (-28, 15), (-46, 15), close=True), fill(WHITE))
    k = ease((p['u'] - .12) / .16)
    pt = line(CORAL, 8)
    c.drawLine(16, -16, 16 + 32 * k, -16 + 32 * k, pt)
    if k > .5:
        c.drawLine(48, -16, 48 - 32 * (2 * k - 1), -16 + 32 * (2 * k - 1), pt)


def check(c, p):
    k = ease(p['u'] / .25)
    a, b, d = (-30, 2), (-8, 26), (34, -26)
    path = skia.Path().moveTo(*a)
    k1, k2 = clamp(k * 2.5), clamp((k - .4) / .6)
    path.lineTo(a[0] + (b[0] - a[0]) * k1, a[1] + (b[1] - a[1]) * k1)
    if k2:
        path.lineTo(b[0] + (d[0] - b[0]) * k2, b[1] + (d[1] - b[1]) * k2)
    c.drawPath(path, line(MINT, 11))


def eye(c, p):
    o = skia.Path().moveTo(-54, 0)
    o.quadTo(0, -52, 54, 0); o.quadTo(0, 52, -54, 0); o.close()
    c.drawPath(o, fill(WHITE))
    x = 9 * math.sin(p['u'] * 3)
    c.drawCircle(x, 0, 19, fill(SKY))
    c.drawCircle(x, 0, 9, fill(INK))
    c.drawCircle(x + 6, -7, 4.5, fill('#FFFFFF'))


def calendar(c, p):
    """fill=出现几秒后开始逐格打勾；不写就只显示格子。"""
    c.drawRRect(rr(-42, -36, 42, 46, 10), fill(WHITE))
    c.save()
    c.clipRRect(rr(-42, -36, 42, 46, 10), doAntiAlias=True)
    c.drawRect(skia.Rect.MakeLTRB(-42, -36, 42, -12), fill(CORAL))
    c.restore()
    for x in (-22, 22):
        c.drawLine(x, -46, x, -28, line(WHITE, 7))
    n = 0 if p.get('fill') is None else int(clamp((p['u'] - p['fill']) / .07 + 1, 0, 12))
    for i in range(12):
        x, y = -27 + (i % 4) * 18, 1 + (i // 4) * 15
        if i < n:
            c.drawPath(P((x - 6, y), (x - 1, y + 5), (x + 6, y - 5)), line('#2FB67C', 4))
        else:
            c.drawRRect(rr(x - 5, y - 4.5, x + 5, y + 4.5, 2.5), fill('#C9C4D2'))


def gem(c, p):
    a, b, t = (-46, -10), (46, -10), (0, 44)
    top = [(-26, -36), (26, -36)]
    c.drawPath(P(a, top[0], top[1], b, t, close=True), fill('#74E0F2'))
    c.drawPath(P((-18, -10), top[0], top[1], (18, -10), close=True), fill('#C9F7FF'))
    c.drawPath(P((-18, -10), (18, -10), t, close=True), fill('#9BEBF8'))
    c.drawPath(P(a, top[0], (-18, -10), close=True), fill('#9BEBF8'))
    k = abs(math.sin(p['u'] * 2.6))
    for x, y, r in ((46, -40, 13), (-50, -34, 8)):
        q = r * (.45 + .55 * k)
        c.drawLine(x - q, y, x + q, y, line('#FFFFFF', 3.5))
        c.drawLine(x, y - q, x, y + q, line('#FFFFFF', 3.5))


def rulebook(c, p):
    c.drawRRect(rr(-54, -34, 54, 40, 8), fill('#6C7BE8'))
    for s in (-1, 1):
        pg = skia.Path().moveTo(0, -30)
        pg.quadTo(s * 22, -44, s * 48, -34); pg.lineTo(s * 48, 30); pg.quadTo(s * 22, 20, 0, 34); pg.close()
        c.drawPath(pg, fill(WHITE if s < 0 else '#F2E6D3'))
    for i in range(4):
        k = ease((p['u'] - .1 - i * .06) / .2)
        y = -20 + i * 12
        if k:
            c.drawLine(-39, y, -39 + 28 * k, y + 2 * k, line('#9A93A8', 3.6))
            c.drawLine(11, y + 2, 11 + 28 * k, y, line(CORAL if i == 1 else '#9A93A8', 3.6))


def _phone(c):
    c.drawRRect(rr(-28, -48, 28, 48, 10), fill(INK))
    c.drawRRect(rr(-28, -48, 28, 48, 10), line(WHITE, 5))
    c.drawLine(-7, -39, 7, -39, line(WHITE, 4))


def phone(c, p):
    _phone(c)
    for i in range(3):
        c.drawCircle(-12 + i * 12, 2, 3.6, fill(SLATE))


def phone_msg(c, p):
    """两条消息先后出现，下面只有“已读”的灰点。"""
    _phone(c)
    for i, y in enumerate((-24, -4)):
        k = ease((p['u'] - .25 - .5 * i) / .18)
        if k:
            c.drawRRect(rr(18 - 34 * k, y, 18, y + 14, 6), fill(SKY))
    if p['u'] > 1.1:
        for i in range(3):
            a = .35 + .5 * max(0, math.sin(p['t'] * 6 - i))
            c.drawCircle(-14 + i * 9, 28, 3.2, fill(SLATE, a))


def phone_missed(c, p):
    c.save()
    if p['u'] < .7:
        c.rotate(6 * math.sin(p['u'] * 55) * (1 - p['u'] / .7))
    _phone(c)
    h = skia.Path().moveTo(-13, 0)
    h.quadTo(0, -13, 13, 0)
    c.drawPath(h, line(CORAL, 7))
    c.drawLine(-13, 0, -13, 5, line(CORAL, 9)); c.drawLine(13, 0, 13, 5, line(CORAL, 9))
    c.restore()
    k = clamp((p['u'] - .33) / .14)
    if k:
        c.drawCircle(27, -45, 14 * k, fill('#FF5A54'))
        f = font('Inter-Black', 19 * k)
        c.drawString('1', 27 - f.measureText('1') / 2, -45 + 7 * k, f, fill('#FFFFFF'))


def house(c, p):
    c.drawRect(skia.Rect.MakeLTRB(-34, -8, 34, 46), fill('#F6E3C8'))
    c.drawRect(skia.Rect.MakeLTRB(16, -44, 27, -16), fill('#C96A5F'))
    c.drawPath(P((-50, -4), (0, -46), (50, -4), close=True), fill(CORAL))
    c.drawPath(P((-50, -4), (0, -46), (50, -4), close=True), line(CORAL, 6))
    c.drawRRect(rr(-24, 14, -2, 46, 4), fill('#8A5A44'))
    c.drawRRect(rr(8, 8, 26, 26, 3), fill(GOLD))
    c.drawLine(17, 8, 17, 26, line('#F6E3C8', 2.5)); c.drawLine(8, 17, 26, 17, line('#F6E3C8', 2.5))


def plug_join(c, p):
    """插头先出现，join 秒后插座滑过来接上，接通时亮起。"""
    j = p['u'] - p.get('join', 1.0)
    k = ease(j / .22)
    a = clamp(j / .12)
    gap = 46 * (1 - k)
    on = j > .2
    c.drawPath(skia.Path().moveTo(-100, 14).cubicTo(-84, 14, -80, 0, -58, 0), line(SKY, 8))
    c.drawRRect(rr(-60, -23, -12, 23, 12), fill(SKY))
    for y in (-10, 10):
        c.drawLine(-12, y, 8, y, line(WHITE, 6))
    if a:
        c.save(); c.translate(gap, 0)
        c.drawPath(skia.Path().moveTo(100, 14).cubicTo(84, 14, 80, 0, 58, 0), line(GOLD, 8, a))
        c.drawRRect(rr(-8, -25, 60, 25, 13), fill(GOLD, a))
        c.drawCircle(36, 0, 6, fill('#FFFFFF' if on else '#B98A33', a))
        c.restore()
    if on:
        q = clamp((j - .2) / .35)
        for ang in (-130, -100, -70, -40):
            r = math.radians(ang)
            c.drawLine(-8 + math.cos(r) * (32 + 10 * q), math.sin(r) * (32 + 10 * q),
                       -8 + math.cos(r) * (38 + 26 * q), math.sin(r) * (38 + 26 * q),
                       line('#FFFFFF', 5, 1 - max(0, q - .6) * 1.2))


def bubble(c, p):
    s = -1 if p.get('flip') else 1
    tail = P((-24 * s, 22), (-38 * s, 48), (-2 * s, 28), close=True)
    c.drawPath(tail, fill(WHITE))
    c.drawRRect(rr(-54, -34, 54, 30, 30), fill(WHITE))
    if p.get('text'):
        f = font('Inter-Black', 27)
        w = f.measureText(p['text'])
        if w > 88:
            f.setSize(27 * 88 / w); w = 88
        c.drawString(p['text'], -w / 2, 8, f, fill(INK))
    else:
        for i in range(3):
            y = -2 - 7 * max(0, math.sin(p['t'] * 7 - i * .9))
            c.drawCircle(-22 + i * 22, y, 7, fill('#5B5F78'))


def drop(c, p):
    d = skia.Path().moveTo(0, -46)
    d.cubicTo(8, -22, 32, -4, 32, 16); d.cubicTo(32, 36, 17, 46, 0, 46)
    d.cubicTo(-17, 46, -32, 36, -32, 16); d.cubicTo(-32, -4, -8, -22, 0, -46)
    c.drawPath(d, fill(SKY))
    c.drawPath(skia.Path().moveTo(-18, 16).cubicTo(-17, 26, -11, 32, -4, 33), line('#E6F7FF', 5))


def weight(c, p):
    c.drawCircle(0, -30, 13, line(SLATE, 8))
    c.drawPath(P((-26, -18), (26, -18), (42, 46), (-42, 46), close=True), fill(SLATE))
    c.drawPath(P((-26, -18), (26, -18), (42, 46), (-42, 46), close=True), line(SLATE, 8))
    f = font('Inter-Black', 21)
    s = p.get('text') or 'GUILT'
    w = f.measureText(s)
    c.drawString(s, -w / 2, 26, f, fill(INK))


def chain(c, p):
    k = 1 - ease(p['u'] / .3)
    for s, h in ((-1, WHITE), (1, GOLD)):
        c.save(); c.translate(s * (20 + 26 * k), 0); c.rotate(-18)
        c.drawRRect(rr(-31, -17, 31, 17, 17), line(h, 10))
        c.restore()
    c.save()
    c.translate(-20 - 26 * k, 0); c.rotate(-18)
    c.clipRect(skia.Rect.MakeLTRB(0, -30, 40, -6), doAntiAlias=True)
    c.drawRRect(rr(-31, -17, 31, 17, 17), line(WHITE, 10))
    c.restore()


def shield(c, p):
    s = skia.Path().moveTo(0, -48)
    s.quadTo(20, -34, 42, -34); s.cubicTo(44, 8, 28, 34, 0, 48)
    s.cubicTo(-28, 34, -44, 8, -42, -34); s.quadTo(-20, -34, 0, -48); s.close()
    c.drawPath(s, fill('#1D4A3B')); c.drawPath(s, line(MINT, 7))
    k = clamp((p['u'] - .12) / .16)
    if k:
        c.save(); c.translate(0, -2); c.scale(.42 * k, .42 * k)
        heart(c, dict(p, t=0)); c.restore()


def gear(c, p):
    c.save(); c.rotate(p['u'] * 70)
    for i in range(8):
        c.save(); c.rotate(i * 45)
        c.drawRRect(rr(-9, -48, 9, -26, 4), fill(SLATE)); c.restore()
    c.drawCircle(0, 0, 34, fill(SLATE)); c.drawCircle(0, 0, 14, fill(INK))
    c.restore()


def question(c, p):
    f = font('Inter-Black', 104)
    c.drawString('?', -f.measureText('?') / 2, 38, f, fill(GOLD))


def storm(c, p):
    for i in range(4):
        k = (p['t'] * 1.7 + i * .29) % 1
        x, y = -30 + i * 20 - 6 * k, 20 + 26 * k
        c.drawLine(x, y, x - 4, y + 12, line(SKY, 4.5, math.sin(k * math.pi)))
    pt = fill(SLATE)
    c.drawCircle(-26, -4, 20, pt); c.drawCircle(2, -20, 27, pt); c.drawCircle(30, -4, 19, pt)
    c.drawRRect(rr(-46, -8, 49, 16, 12), pt)


def trophy(c, p):
    for s in (-1, 1):
        c.drawPath(skia.Path().moveTo(s * 26, -30).cubicTo(s * 56, -34, s * 50, 2, s * 20, 4), line(GOLD, 7))
    b = skia.Path().moveTo(-30, -42)
    b.lineTo(30, -42); b.cubicTo(30, -4, 18, 14, 0, 14); b.cubicTo(-18, 14, -30, -4, -30, -42); b.close()
    c.drawPath(b, fill(GOLD))
    c.drawRect(skia.Rect.MakeLTRB(-5, 10, 5, 32), fill('#E5A93A'))
    c.drawRRect(rr(-24, 30, 24, 44, 5), fill(WOOD))
    q = clamp(p['u'] / .6)
    if q < 1:
        for i, h in enumerate((CORAL, MINT, SKY, WHITE, CORAL, SKY)):
            a = math.radians(-165 + i * 30); r = 34 + 46 * ease(q)
            c.drawCircle(math.cos(a) * r, -20 + math.sin(a) * r + 20 * q * q, 5, fill(h, 1 - q))


def key(c, p):
    c.save(); c.rotate(-35 + 10 * math.sin(p['u'] * 2.4))
    c.drawCircle(-26, 0, 17, line(MINT, 10))
    c.drawLine(-8, 0, 48, 0, line(MINT, 10))
    c.drawLine(44, 0, 44, 17, line(MINT, 9)); c.drawLine(26, 0, 26, 13, line(MINT, 9))
    c.restore()


def pop_soft(u):
    u = clamp(u)
    return max(0, 1 + 1.9 * (u - 1) ** 3 + .9 * (u - 1) ** 2)


def photo(c, p):
    """两个角色的合照。"""
    c.drawRect(skia.Rect.MakeLTRB(-50, -46, 50, 50), fill('#FFFDF6'))
    c.drawRect(skia.Rect.MakeLTRB(-42, -38, 42, 28), fill('#2B3560'))
    c.save(); c.clipRect(skia.Rect.MakeLTRB(-42, -38, 42, 28), doAntiAlias=True)
    c.drawRRect(rr(-31, -22, -3, 60, 14), fill(p.get('pair', ('#3FCFA8',))[0]))
    c.drawOval(skia.Rect.MakeLTRB(-3, -6, 35, 60), fill(p.get('pair', ('', '#FF7A5C'))[1]))
    for x, y in ((-22, -6), (-12, -6), (10, 9), (21, 9)):
        c.drawCircle(x, y, 2.4, fill(INK))
    for x, y in ((-17, 1), (15.5, 16)):
        c.drawPath(skia.Path().moveTo(x - 5, y).quadTo(x, y + 6, x + 5, y), line(INK, 2.4))
    c.restore()
    if p.get('love'):
        c.save(); c.translate(36, -36); c.scale(.42, .42); heart(c, p); c.restore()


def dice(c, p):
    a = 14 * math.exp(-3 * p['u']) * math.sin(p['u'] * 22)
    c.rotate(-10 + a)
    c.drawRRect(rr(-38, -38, 38, 38, 13), fill('#FFFDF6'))
    for x, y in ((-18, -18), (18, -18), (0, 0), (-18, 18), (18, 18)):
        c.drawCircle(x, y, 7, fill(CORAL))


def mug(c, p):
    for s in (-1, 1):
        c.save(); c.translate(s * 24, 12)
        h = WHITE if s < 0 else GOLD
        c.drawOval(skia.Rect.MakeLTRB(*((-31, -10, -13, 14) if s < 0 else (13, -10, 31, 14))), line(h, 6))
        c.drawRRect(rr(-19, -20, 19, 28, 8), fill(h))
        for i in (-7, 7):
            y = -28 - 3 * math.sin(p['t'] * 3 + i)
            c.drawPath(skia.Path().moveTo(i, y).cubicTo(i + 6, y - 7, i - 6, y - 11, i, y - 18), line('#FFFFFF', 3.5, .7))
        c.restore()


def sun(c, p):
    c.save(); c.rotate(p['u'] * 25)
    for i in range(8):
        c.save(); c.rotate(i * 45); c.drawLine(0, -34, 0, -45, line(GOLD, 8)); c.restore()
    c.restore()
    c.drawCircle(0, 0, 25, fill(GOLD))


def moons(c, p):
    """月相依次亮起：过了好几个月。"""
    for i, x in enumerate((-36, 0, 36)):
        k = pop_soft((p['u'] - i * .13) / .18)
        if not k:
            continue
        c.save(); c.translate(x, 0); c.scale(k, k)
        c.drawCircle(0, 0, 15, fill('#FFFDF6', .25))
        c.clipPath(skia.Path().addCircle(0, 0, 15), doAntiAlias=True)
        c.drawCircle((-9, 0, 9)[i], 0, 15, fill('#FFF0B8'))
        c.restore()
    for x, y in ((-20, -32), (22, -34), (-34, 32), (14, 34)):
        c.drawCircle(x, y, 2.6, fill('#FFF0B8', .5 + .5 * math.sin(p['t'] * 4 + x)))


def awkward(c, p):
    c.drawCircle(0, 2, 39, fill(GOLD))
    for x in (-14, 14):
        c.drawCircle(x, -6, 5, fill(INK))
    w = skia.Path().moveTo(-18, 18)
    for i in range(6):
        w.lineTo(-18 + 6 * (i + 1), 18 + (4 if i % 2 else -4))
    c.drawPath(w, line(INK, 4.5))
    y = -30 + 8 * ((p['u'] * 1.2) % 1)
    d = skia.Path().moveTo(33, y - 12); d.cubicTo(36, y - 4, 43, y, 43, y + 6)
    d.cubicTo(43, y + 18, 23, y + 18, 23, y + 6); d.cubicTo(23, y, 30, y - 4, 33, y - 12)
    c.drawPath(d, fill(SKY))


def anchor(c, p):
    pt = line(WHITE, 8)
    c.drawCircle(0, -34, 9, line(WHITE, 6)); c.drawLine(0, -25, 0, 40, pt); c.drawLine(-18, -12, 18, -12, pt)
    c.drawPath(skia.Path().moveTo(-38, 10).cubicTo(-34, 34, -14, 41, 0, 42).cubicTo(14, 41, 34, 34, 38, 10), pt)
    for s in (-1, 1):
        c.drawPath(P((s * 47, 20), (s * 38, 5), (s * 27, 18), close=True), fill(WHITE))


def umbrella(c, p):
    for i in range(5):
        k = (p['t'] * 1.5 + i * .37) % 1
        x = -44 + i * 22
        c.drawLine(x, -52 + 16 * k, x - 2, -44 + 16 * k, line(SKY, 4, math.sin(k * math.pi)))
    c.drawPath(skia.Path().moveTo(0, -20).lineTo(0, 34).cubicTo(0, 48, 20, 48, 20, 34), line(WHITE, 6))
    u = skia.Path().moveTo(-46, 8); u.cubicTo(-42, -46, 42, -46, 46, 8)
    u.quadTo(31, -4, 15.5, 8); u.quadTo(0, -4, -15.5, 8); u.quadTo(-31, -4, -46, 8); u.close()
    c.drawPath(u, fill(CORAL))
    m = skia.Path().moveTo(-15.5, 8); m.quadTo(-14, -26, 0, -33); m.quadTo(14, -26, 15.5, 8); m.quadTo(0, -4, -15.5, 8)
    c.drawPath(m, fill('#FFB3A3'))


def compass(c, p):
    c.drawCircle(0, 0, 44, fill('#FFFDF6')); c.drawCircle(0, 0, 44, line(GOLD, 7))
    for i in range(4):
        c.save(); c.rotate(i * 90); c.drawLine(0, -33, 0, -27, line('#9A93A8', 5)); c.restore()
    c.rotate(120 * math.sin(p['u'] * 3.1) * math.cos(p['u'] * 1.7))
    c.drawPath(P((0, -28), (8, 0), (-8, 0), close=True), fill('#FF5A54'))
    c.drawPath(P((0, 28), (8, 0), (-8, 0), close=True), fill('#4A5468'))


def bell(c, p):
    """每天的提醒：数字不断往上跳。"""
    c.save(); c.rotate(9 * math.sin(p['u'] * 22) * math.exp(-1.2 * (p['u'] % 1.2)))
    b = skia.Path().moveTo(-36, 26); b.cubicTo(-22, 14, -30, -36, 0, -36); b.cubicTo(30, -36, 22, 14, 36, 26); b.close()
    c.drawPath(b, fill(GOLD)); c.drawPath(b, line(GOLD, 6)); c.drawCircle(0, 37, 8, fill('#E5A93A')); c.drawCircle(0, -42, 5, fill(GOLD))
    c.restore()
    n = str(min(9, 1 + int(p['u'] / .11)))
    c.drawCircle(30, -28, 18, fill('#FF5A54'))
    f = font('Inter-Black', 24)
    c.drawString(n, 30 - f.measureText(n) / 2, -19.5, f, fill('#FFFFFF'))


def roots(c, p):
    """剖面里的树：地上长叶，地下扎根。"""
    soil = skia.Path().moveTo(-60, 6).lineTo(60, 6).cubicTo(60, 44, 34, 62, 0, 62).cubicTo(-34, 62, -60, 44, -60, 6)
    c.drawPath(soil, fill('#7A4E3B'))
    k, g = pop_soft(p['u'] / .3), ease((p['u'] - .2) / .5)
    c.drawLine(0, 8, 0, 8 - 26 * k, line('#5E3B2C', 9))
    for x, y, r, h in ((-20, -26, 17, '#3FAF7F'), (20, -26, 17, '#3FAF7F'), (0, -36, 23, '#63CF9B')):
        c.drawCircle(x * k, 8 + (y - 8) * k, r * k, fill(h))
    if g:
        for x, y in ((-46, 24), (-26, 44), (0, 50), (26, 44), (46, 24)):
            c.drawPath(skia.Path().moveTo(0, 8).quadTo(x * .3 * g, 8 + y * .7 * g, x * g, 8 + y * g), line('#FFD9A8', 5))


def brain(c, p):
    """大脑，轻轻鼓动。"""
    s = 1 + .04 * math.sin(p['t'] * 5); c.scale(s, s)
    for x, y, r in ((-22, -20, 24), (4, -28, 23), (28, -12, 21), (30, 12, 18), (-30, 6, 21), (-10, 16, 24), (14, 18, 20)):
        c.drawCircle(x, y, r, fill('#FF9FB2'))
    c.drawPath(skia.Path().moveTo(6, 30).quadTo(16, 38, 14, 50), line('#FF9FB2', 13))
    for q in (((-40, -8), (-22, -22), (-30, 6)), ((-12, -42), (-4, -20), (14, -34)), ((2, -4), (20, -14), (40, 0)), ((-22, 26), (-6, 8), (12, 22))):
        c.drawPath(skia.Path().moveTo(*q[0]).quadTo(*q[1], *q[2]), line('#C95F7C', 5))


def football(c, p):
    """橄榄球：看比赛。"""
    c.rotate(-32 + 10 * math.sin(p['t'] * 4)); b = skia.Path().moveTo(-50, 0).quadTo(0, -54, 50, 0).quadTo(0, 54, -50, 0).close()
    c.drawPath(b, fill('#C26B3C')); c.drawLine(-20, 0, 20, 0, line(WHITE, 5))
    for x in (-14, -5, 5, 14):
        c.drawLine(x, -8, x, 8, line(WHITE, 5))
    for x in (-34, 34):
        c.drawLine(x, -15, x, 15, line(WHITE, 5))


def pedals(c, p):
    """油门和刹车：刹车被死死踩住。"""
    k = .5 + .5 * math.sin(p['t'] * 7)
    for x, h, n, d in ((-26, CORAL, 'BRAKE', 8), (26, MINT, 'GAS', 8 * k)):
        c.drawLine(x, -48, x, -20 + d, line(SLATE, 8)); c.drawRRect(rr(x - 21, -24 + d, x + 21, 30 + d, 8), fill(h)); f = font('Inter-Black', 11 if n == 'BRAKE' else 15); w = f.measureText(n); c.drawString(n, x - w / 2, 8 + d, f, fill(INK))


def alarm(c, p):
    """警报灯；at 之后安静下来。"""
    on = not p.get('at') or p['t'] < p['at']; h = CORAL if on else MINT
    if on:
        for a in (-60, -30, 0, 30, 60):
            c.save(); c.rotate(a); c.drawLine(0, -44, 0, -44 - 9 * (.5 + .5 * math.sin(p['t'] * 14)) - 2, line(h, 6)); c.restore()
    c.drawPath(skia.Path().moveTo(-27, 24).lineTo(-27, -6).cubicTo(-27, -42, 27, -42, 27, -6).lineTo(27, 24).close(), fill(h)); c.drawRRect(rr(-38, 24, 38, 42, 7), fill(SLATE)); c.drawPath(skia.Path().moveTo(-14, 8).lineTo(-14, -4).quadTo(-13, -18, -2, -20), line(WHITE, 5))


def gauge(c, p):
    """血压表：指针往红区顶。"""
    c.drawArc(skia.Rect.MakeLTRB(-46, -36, 46, 56), 180, 110, False, line(MINT, 11)); c.drawArc(skia.Rect.MakeLTRB(-46, -36, 46, 56), 296, 64, False, line(CORAL, 11))
    a = math.radians(-70 + 130 * ease(p['u'] / .7) + 5 * math.sin(p['t'] * 16)); c.drawLine(0, 10, 36 * math.sin(a), 10 - 36 * math.cos(a), line(WHITE, 7)); c.drawCircle(0, 10, 9, fill(WHITE)); c.drawPath(skia.Path().moveTo(-34, 38).lineTo(-14, 38).lineTo(-6, 26).lineTo(6, 48).lineTo(12, 38).lineTo(34, 38), line(CORAL, 5))


def tag(c, p):
    """名牌：上面小字，下面大字。"""
    c.drawRRect(rr(-104, -50, 104, 50, 10), fill('#FFFDF6'))
    c.drawRect(skia.Rect.MakeLTRB(-104, -40, 104, -14), fill(CORAL))
    f = font('Inter-Bold', 15); s = p.get('sub') or "IT'S CALLED"
    draw_text(c, s, -text_width(s, f, 2) / 2, -21.5, f, fill('#FFFFFF'), 2)
    words = p['text'].split()
    lines = [p['text']] if len(words) == 1 else [' '.join(words[:len(words) // 2]), ' '.join(words[len(words) // 2:])]
    f = font('LilitaOne-Regular', 34 if len(lines) == 1 else 28)
    w = max(f.measureText(x) for x in lines)
    if w > 184:
        f.setSize(f.getSize() * 184 / w)
    for i, x in enumerate(lines):
        c.drawString(x, -f.measureText(x) / 2, (27 if len(lines) == 1 else 13 + i * 27), f, fill(INK))


def cross(c, u, size=50):
    k1, k2 = ease(u / .1), ease((u - .08) / .1)
    for k, s in ((k1, 1), (k2, -1)):
        if k:
            x = skia.Path().moveTo(-size * s, -size)
            x.quadTo(-size * s * .1 + 5, -size * .1 - 5, (-size + 2 * size * k) * s, -size + 2 * size * k)
            c.drawPath(x, line('#FF5F74', 9))


# 图标 → 卡片底色
ICONS = {photo: '#FFF1D6', hourglass: '#2F7F86', mute: '#5B4B8A', dice: '#2F4B6E', mug: '#A9503C', sun: '#4D86C6', gem: '#4A4FA3',
         rulebook: '#F2A65A', moons: '#2B3566', phone: '#2F7F86', house: '#9FD3E6', plug_join: '#33406B', bubble: '#E8745F',
         awkward: '#5B4B8A', weight: '#8E3F4A', tag: '#FFFDF6', chain: '#2E6B57', anchor: '#2C5F8A', gear: '#5B4B8A', umbrella: '#33507A',
         phone_msg: '#2F7F86', phone_missed: '#8E3F4A', compass: '#2E6B57', bell: '#5B4B8A', heart: '#FFF1D6', storm: '#3C4F78',
         trophy: '#7A3E63', key: '#24584A', roots: '#BFE6F2', calendar: '#4A4FA3', eye: '#2F4B6E', question: '#2F4B6E',
         brain: '#5B4B8A', football: '#24584A', pedals: '#33406B', alarm: '#5B4B8A', gauge: '#2F4B6E',
         shield: '#24584A', drop: '#33406B', check: '#24584A'}
ICONS = {f.__name__: (f, h) for f, h in ICONS.items()}
WIDE = {'plug_join': 2.0, 'tag': 1.75}       # 比方卡更宽的卡片
