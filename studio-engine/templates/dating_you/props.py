"""S13 的道具和贴纸。原点在道具的位置。"""
import math

import skia

from ..scene_kit import MIRROR, box, clamp, dark, ease, fill, fit, font, lerp, light, line, linear, noise, oval, poly, pop, radial, rr, smooth, text, trim
from ..scene_kit.signs import pump as _pump, sign as _sign
from .people import CAST, INK, ol, person
from .places import FLOOR, counter as counter_top, obox

SIN = math.sin
F = 'Montserrat-ExtraBold'


def tag(c, s, M):
    """贴纸标签：text, color, tilt, check。"""
    if MIRROR[0]:                                    # 画面左右对调时，标签整张翻回来，勾才是正的
        MIRROR[0] = False; c.save(); c.scale(-1, 1); tag(c, s, M); c.restore(); MIRROR[0] = True
        return
    f = font(F, s.fs); w = f.measureText(s.text) / 2 + 26 + (24 if s.check else 0); h = s.fs * .86; white = s.color.upper() == '#FFFFFF'
    c.rotate(s.tilt + 1.2 * SIN(s.t * 2 + s.seed)); c.drawRRect(rr(-w + 8, -h + 10, w + 8, h + 10, 14), fill(INK)); obox(c, -w, -h, w, h, 14, s.color, 6)
    text(c, s.text, -24 if s.check else 0, s.fs * .36, f, fill(INK if white or s.dark else '#FFFFFF'))
    if s.check:
        k = ease((s.u - .15) / .25); c.drawPath(trim(skia.Path().moveTo(w - 58, 0).lineTo(w - 44, 15).lineTo(w - 20, -17), k), line('#26A65B', 10))


def title(c, s, M):
    k = 1 + .025 * SIN(s.t * 5); c.scale(k, k); f = fit(F, 150, s.text, 900); text(c, s.text, 0, 0, f, line(INK, 34)); text(c, s.text, 0, 0, f, fill(s.color if s.color != '#FFFFFF' else '#FFD23F'))


def bubble(c, s, M):
    """对话框：lines，tail 尖角的方向（相对位置）。"""
    n = s.lines; f = font(F, 46); w = max(f.measureText(x) for x in n) / 2 + 40; h = len(n) * 30 + 26; c.translate(0, 5 * SIN(s.t * 2)); x, y = s.tail
    t = poly((x * .3 - 26, h - 6), (x * .3 + 26, h - 6), (x, y)); r = skia.Path().addRRect(rr(-w, -h, w, h, 28)); p = skia.Op(r, t, skia.kUnion_PathOp) or r; c.save(); c.translate(7, 9); c.drawPath(p, fill(INK, .9)); c.restore(); ol(c, p, '#FFFFFF', 7)
    for i, a in enumerate(n):
        text(c, a, 0, -h + 72 + i * 60 - 14, f, fill(INK))


def card(c, s, M):
    """信息卡：head, lines, foot, cross 打叉。"""
    w, h = 190, 60 + 62 * len(s.lines); c.rotate(s.tilt + SIN(s.t * 1.7)); c.drawRRect(rr(-w + 9, -h / 2 + 11, w + 9, h / 2 + 11, 20), fill(INK)); obox(c, -w, -h / 2, w, h / 2, 20, s.color, 7)
    if s.head:
        c.save(); c.clipRRect(rr(-w + 4, -h / 2 + 4, w - 4, h / 2 - 4, 16)); c.drawRect(box(-w, -h / 2, w, -h / 2 + 50), fill('#2FA39A')); c.restore(); text(c, s.head, 0, -h / 2 + 36, font(F, 28), fill('#FFFFFF'))
    for i, a in enumerate(s.lines):
        big = i == len(s.lines) - 1 if not s.head else i == 0; text(c, a, 0, -h / 2 + (90 if s.head else 60) + i * 58 + (8 if big else 0), fit(F, 62 if big else 34, a, 2 * w - 40), fill('#D9485B' if big else INK))
    if s.cross >= 0:
        k = ease((s.t - s.cross) / .3); p = skia.Path().moveTo(-w + 10, -h / 2 + 10).lineTo(w - 10, h / 2 - 10); q = skia.Path().moveTo(w - 10, -h / 2 + 10).lineTo(-w + 10, h / 2 - 10)
        if k > 0:
            c.drawPath(trim(p, clamp(k * 2)), line('#E5354B', 17))
        if k > .5:
            c.drawPath(trim(q, k * 2 - 1), line('#E5354B', 17))


def slot(c, s, M):
    """老虎机一样滚动的人：who 列表，从 spin 滚到 stop，滚 turns 格。"""
    c.save(); c.clipPath(poly((600, -10), (1090, -10), (1090, 1930), (480, 1930)), doAntiAlias=True)
    u = clamp((s.t - s.spin) / max(.1, s.stop - s.spin)); o = s.turns * (u * u * (3 - 2 * u) * .4 + (1 - (1 - u) ** 3) * .6); i = math.floor(o); fr = o - i; H = 1500
    v = 0 < u < 1
    if v:
        for n in range(9):
            x = 560 + n * 60; c.drawLine(x, 0, x, 1920, line('#FFFFFF', 5, .16 * SIN(u * math.pi)))
    for m in (i, i + 1):
        w = s.who[m % len(s.who)]; y = FLOOR + 60 + (o - m) * H
        if -100 < y < 1920 + 1000:
            c.save(); c.translate(800, y); c.scale(.98, .98); last = u >= 1 and m == round(o); a = ease((s.t - s.stop) / .3)
            person(c, M.cast[w], s.pose if last else 'stand', 'stand' if last else None, a if last else 1, s.t, m % 2, 'happy' if last and s.t - s.stop < 1.6 else 'smile', look=-.6 if last else 0, lid=M.lid(s.t)); c.restore()
    c.restore()
    w = s.who[round(o) % len(s.who)]; f = font(F, 46); n = s.names[round(o) % len(s.names)]; b = f.measureText(n) / 2 + 28
    c.save(); c.translate(810, 470); c.rotate(-2); c.drawRRect(rr(-b + 8, -30, b + 8, 52, 14), fill(INK)); obox(c, -b, -40, b, 42, 14, dark(M.cast[w]['color'], .08), 6); text(c, n, 0, 17, f, fill('#FFFFFF')); c.restore()
    if v:
        k = 1 + .05 * SIN(s.t * 14); c.save(); c.translate(810, 320); c.scale(k, k); f = font(F, 82); text(c, s.shout, 0, 0, f, line(INK, 26)); text(c, s.shout, 0, 0, f, fill('#FFFFFF')); c.restore()
    for q in (-1, 1):
        x = 798 + q * (238 + 7 * SIN(s.t * 5)); c.drawPath(poly((x, 1120 - 32), (x, 1120 + 32), (x - q * 36, 1120)), fill('#FFD23F')); c.drawPath(poly((x, 1120 - 32), (x, 1120 + 32), (x - q * 36, 1120)), line(INK, 6))


def heart(c, x, y, k, h='#F2607D', a=1.0):
    c.save(); c.translate(x, y); c.scale(k, k); p = skia.Path().moveTo(0, 26).cubicTo(-44, -4, -26, -36, 0, -14).cubicTo(26, -36, 44, -4, 0, 26).close(); c.drawPath(p, fill(h, a)); c.drawPath(p, line(INK, 5, a)); c.restore()


def hearts(c, s, M):
    for i in range(7):
        k = (s.t * .42 + i / 7) % 1; heart(c, 90 * SIN(i * 2.4 + s.t) * (.4 + k), -300 * k, .7 + .6 * noise(i, 3), '#F2607D' if i % 2 else '#FF9DB0', SIN(k * math.pi) ** .6)


def sparkle(c, s, M):
    for i in range(3):
        k = abs(SIN(s.t * 3 + i * 1.3)); c.save(); c.translate((0, 46, -30)[i], (0, -40, -52)[i]); r = (44, 26, 22)[i] * k; c.drawPath(skia.Path().moveTo(0, -r).quadTo(0, 0, r, 0).quadTo(0, 0, 0, r).quadTo(0, 0, -r, 0).quadTo(0, 0, 0, -r).close(), line(INK, 9)); c.drawPath(skia.Path().moveTo(0, -r).quadTo(0, 0, r, 0).quadTo(0, 0, 0, r).quadTo(0, 0, -r, 0).quadTo(0, 0, 0, -r).close(), fill('#FFFFFF')); c.restore()


def ironing(c, s, M):
    """熨衣板，上面铺着衬衫，熨斗来回走、冒蒸汽。"""
    for q in (-1, 1):
        c.drawLine(q * 190, 380, -q * 150, 20, line(INK, 26)); c.drawLine(q * 190, 380, -q * 150, 20, line('#B4BEDC', 13))
    p = skia.Path().moveTo(-330, 0).lineTo(250, 0).cubicTo(340, 0, 380, 26, 390, 44).lineTo(-330, 44).close(); ol(c, p, '#F7A6A0', 8)
    ol(c, smooth([(-240, 4), (-210, -26), (-60, -34), (120, -30), (190, 4)]).close(), '#FFFFFF', 6); c.drawPath(poly((-70, -30), (-30, -10), (10, -31)), line(INK, 5))
    x = 60 + 110 * SIN(s.t * 3.2); c.save(); c.translate(x, -34); ol(c, skia.Path().moveTo(-84, 0).lineTo(96, 0).cubicTo(74, -50, 20, -62, -84, -58).close(), '#2FA39A', 7); c.drawPath(skia.Path().moveTo(-66, -60).cubicTo(-66, -110, 30, -110, 30, -62), line(INK, 28)); c.drawPath(skia.Path().moveTo(-66, -60).cubicTo(-66, -110, 30, -110, 30, -62), line('#FFF6E4', 14)); c.restore()
    for i in range(4):
        k = (s.t * .7 + i / 4) % 1; c.drawCircle(x + 90 + 40 * i * k, -50 - 190 * k, 16 + 30 * k, fill('#FFFFFF', .55 * SIN(k * math.pi)))


def cup(c, t, h='#FFF6E4'):
    for i in range(2):
        c.drawPath(smooth([(-10 + i * 20 + 7 * SIN(t * 3 + y / 14 + i), -56 - y) for y in range(0, 62, 15)]), line('#FFFFFF', 7, .8))
    ol(c, poly((-30, -40), (30, -40), (22, 44), (-22, 44)), h, 6); c.drawRect(box(-27, -10, 27, 18), fill('#E8705F')); obox(c, -34, -54, 34, -38, 6, '#7A4A34', 5); heart(c, 0, 4, .32, '#FFFFFF')


def table(c, s, M):
    obox(c, -14, 0, 14, 400, 4, '#7A5A48', 7); obox(c, -110, 392, 110, 414, 10, '#7A5A48', 7); obox(c, -200, -14, 200, 18, 14, '#FFF6E4', 8); c.save(); c.translate(-96, -58); cup(c, s.t); c.restore()
    if s.cups > 1:
        c.save(); c.translate(100, -58); cup(c, s.t + 1, '#FFD98A'); c.restore()


def cloud(c, s, M):
    """回忆或念头云：show 里可以放小人 who，lines 放文字，clock 放跑表。"""
    w, h = s.w, s.h; n = 13; k = 1 + .02 * SIN(s.t * 2); c.scale(k, k); q = [(math.cos(i / n * math.tau) * w, SIN(i / n * math.tau) * h) for i in range(n)]
    for a, b in ((8, INK), (0, '#FFFFFF')):
        for x, y in q:
            c.drawCircle(x, y, 60 + 5 * SIN(s.t * 2 + x) + a, fill(b))
        c.drawOval(oval(0, 0, w + 20 + a, h + 20 + a), fill(b))
    for i, (x, y) in enumerate(() if s.who else ((.62, 1.42), (.74, 1.74))):
        c.drawCircle(x * w * s.side, y * h, 24 - i * 9, fill('#FFFFFF')); c.drawCircle(x * w * s.side, y * h, 24 - i * 9, line(INK, 7))
    if s.head:
        text(c, s.head, 0, -h + 66, font(F, 42), fill('#E8705F'))
    for i, a in enumerate(s.lines):
        text(c, a, 0, 24 + i * 66 - (len(s.lines) - 1) * 33, fit(F, 82, a, 2 * w - 60), fill(INK))
    c.save(); c.clipPath(skia.Path().addOval(oval(0, 0, w + 10, h + 10)), doAntiAlias=True)
    if s.who:
        c.drawRect(box(-w - 20, h * .62, w + 20, h + 40), fill('#F6D8B8'))
    for i, (who, x, pose, mood, walk) in enumerate(s.who):
        c.save(); c.translate(x, h * .80); q = .30 if M.cast[who]['tall'] else .34; c.scale(q, q); person(c, M.cast[who], pose, None, 1, s.t, i, mood, 1 if x < 0 or walk else -1, .3, M.lid(s.t), walk); c.restore()
    if s.clock:
        c.drawCircle(w * .5, -h * .2, 62, fill('#FFD98A')); c.drawCircle(w * .5, -h * .2, 62, line(INK, 8)); a = s.t * 12; c.drawLine(w * .5, -h * .2, w * .5 + 40 * SIN(a), -h * .2 - 40 * math.cos(a), line(INK, 8)); c.drawLine(w * .5, -h * .2, w * .5 + 26 * SIN(a / 9), -h * .2 - 26 * math.cos(a / 9), line('#D9485B', 9))
        for i in range(5):
            k = (s.t * 2.4 + i / 5) % 1; c.drawLine(-w + 60 + 80 * (1 - k), -60 + i * 44, -w + 160 + 80 * (1 - k), -60 + i * 44, line('#C9BEDC', 8, SIN(k * math.pi)))
    c.restore()


def bed(c, s, M):
    obox(c, -520, -330, -440, 20, 20, '#9A7488'); obox(c, -470, -190, 480, 0, 26, '#F2A7B8'); obox(c, -470, -100, 480, 10, 20, '#FFD3DC'); obox(c, -430, -250, -220, -150, 36, '#FFFFFF')
    for i in range(6):
        heart(c, -150 + i * 110, -44, .8, '#F2A7B8')


def phone(c, s, M):
    """大手机：msg 消息，stamp 盖章时刻，call 来电时刻。"""
    ring = s.call >= 0 and s.t > s.call
    if ring:
        c.rotate(2.2 * SIN(s.t * 38) * (SIN(s.t * 5) > 0))
        for i in range(3):
            k = (s.t * 1.1 + i / 3) % 1; c.drawRRect(rr(-180 - 90 * k, -330 - 90 * k, 180 + 90 * k, 330 + 90 * k, 70), line('#7FE0B4', 9, .7 * (1 - k)))
    obox(c, -180, -330, 180, 330, 46, INK, 8); r = rr(-160, -308, 160, 308, 32); c.save(); c.clipRRect(r, doAntiAlias=True); c.drawRect(box(-160, -308, 160, 308), fill('#235A52' if ring else '#FDF4FF'))
    if ring:
        k = 1 + .05 * SIN(s.t * 8); c.drawCircle(0, -120, 78 * k, fill('#FFE08A')); text(c, s.name[:1], 0, -92, font(F, 82), fill(INK)); text(c, s.name, 0, 36, fit(F, 54, s.name, 280), fill('#FFFFFF')); text(c, 'calling...', 0, 86, font(F, 30), fill('#BFE8D8'))
        for q, h in ((-1, '#E5354B'), (1, '#33C27A')):
            y = 214 - (12 * abs(SIN(s.t * 7)) if q > 0 else 0); c.drawCircle(q * 76, y, 44, fill(h)); c.save(); c.translate(q * 76, y); c.rotate(135 if q < 0 else 0); c.drawPath(skia.Path().moveTo(-15, -15).cubicTo(-15, 8, -6, 15, 15, 15), line('#FFFFFF', 13)); c.restore()
    else:
        c.drawRect(box(-160, -308, 160, -220), fill('#E6D6F5')); text(c, '12:00 AM', 0, -248, font(F, 38), fill(INK)); k = pop((s.u - .1) / .3); c.save(); c.translate(-20, -110); c.scale(k, k); c.drawRRect(rr(-120, -50, 120, 50, 34), fill('#D9CBF7')); text(c, s.msg, 0, 16, font(F, 50), fill(INK)); c.restore()
        for i in range(3):
            c.drawCircle(-90 + i * 34, 0 - 9 * max(0, SIN(s.t * 7 - i)), 11, fill('#B9A6D6'))
    c.restore()
    if s.stamp >= 0 and s.t > s.stamp and not ring:
        k = lerp(2.0, 1, ease((s.t - s.stamp) / .16)); c.save(); c.translate(0, -90); c.rotate(-13); c.scale(k, k); a = clamp((s.t - s.stamp) / .1); c.drawRRect(rr(-160, -58, 160, 58, 14), fill('#FFFFFF', .9 * a)); c.drawRRect(rr(-160, -58, 160, 58, 14), line('#E5354B', 12, a)); text(c, 'NOPE', 0, 32, font(F, 92), fill('#E5354B', a)); c.restore()


def car(c, s, M):
    """小汽车：color, roll 车轮转, blink 双闪, smoke 冒烟, light 车灯。"""
    c.translate(0, 3 * SIN(s.t * 16) * (1 if s.roll or s.smoke else 0)); c.drawOval(oval(0, 6, 300, 20), fill('#000000', .25))
    if s.light:
        c.drawPath(poly((280, -120), (820, -260), (820, 20), (280, -70)), linear((280, 0), (820, 0), [(0, '#FFF3B0', .7), (1, '#FFF3B0', 0)]))
    ol(c, skia.Path().moveTo(-150, -150).lineTo(-96, -262).quadTo(-88, -276, -60, -276).lineTo(72, -276).quadTo(98, -276, 112, -256).lineTo(170, -150).close(), light(s.color, .12)); ol(c, poly((-112, -156), (-74, -248), (0, -248), (0, -156)), '#CFEAF5', 6); ol(c, poly((22, -156), (22, -248), (76, -248), (128, -156)), '#CFEAF5', 6)
    ol(c, skia.Path().moveTo(-280, -50).lineTo(-280, -120).quadTo(-276, -158, -220, -160).lineTo(200, -160).quadTo(286, -150, 290, -100).lineTo(290, -50).close(), s.color); c.drawLine(10, -150, 10, -56, line(dark(s.color, .3), 6)); obox(c, 40, -128, 84, -114, 6, '#FFFFFF', 4)
    b = s.blink and SIN(s.t * 8) > 0
    for x, h in ((-268, '#FF9A2E' if b else '#D9485B'), (276, '#FFC44D' if b else '#FFF3B0')):
        if b:
            c.drawCircle(x, -108, 90, radial((x, -108), 90, [(0, '#FFAE3D', .8), (1, '#FFAE3D', 0)]))
        obox(c, x - 14, -128, x + 14, -88, 8, h, 5)
    for x in (-170, 176):
        c.drawCircle(x, -44, 58, fill(INK)); c.drawCircle(x, -44, 30, fill('#D6DAE8'))
        for i in range(3):
            a = s.roll * s.t * 9 + i * 2.09; c.drawLine(x, -44, x + 28 * math.cos(a), -44 + 28 * SIN(a), line(INK, 6))
    if s.smoke:
        for i in range(6):
            k = (s.t * .5 + i / 6) % 1; c.drawCircle(220 + 50 * SIN(i + s.t) * k, -170 - 330 * k, 30 + 62 * k, fill('#C9CEE0', .7 * SIN(k * math.pi)))


def rain(c, s, M):
    for i in range(110):
        k = (s.t * (1.5 + noise(i, 1)) + noise(i, 2)) % 1; x = noise(i, 3) * 1300 - 60 - 130 * k; y = k * 2000 - 60; c.drawLine(x, y, x - 9, y + 50, line('#BFD0F5', 5, .55))
    for i in range(8):
        k = (s.t * 1.3 + noise(i, 5)) % 1; c.drawOval(oval(noise(i + int(s.t * 1.3 + noise(i, 5)) * 9, 6) * 1080, 1620 + 240 * noise(i, 7), 60 * k, 13 * k), line('#BFD0F5', 5, 1 - k))


def umbrella(c, s, M):
    c.drawLine(0, 0, 0, 560, line(INK, 18)); c.drawLine(0, 0, 0, 560, line('#C98F6B', 8)); p = skia.Path().moveTo(-430, 40).cubicTo(-400, -240, 400, -240, 430, 40)
    for i in range(6):
        x = 430 - i * 143.4; p.quadTo(x - 72, -22, x - 143.4, 40)
    p.close(); ol(c, p, '#F2B93B', 9)
    for x in (-143, 0, 143):
        c.drawPath(skia.Path().moveTo(0, -172).quadTo(x * 1.05, -110, x, 38), line(dark('#F2B93B', .25), 6))
    c.drawLine(0, -172, 0, -204, line(INK, 13))
    for i in range(10):
        k = (s.t * 2.2 + i / 10) % 1; x = -400 + i * 88; c.drawCircle(x, -170 + (x / 430) ** 2 * 190 - 40 * SIN(k * math.pi), 6, fill('#DDE7FF', 1 - k))


def torch(c, t):
    c.drawPath(poly((30, -16), (560, -150), (560, 200), (30, 16)), linear((30, 0), (560, 0), [(0, '#FFF3B0', .75), (1, '#FFF3B0', 0)])); obox(c, -40, -17, 24, 17, 8, '#D9485B', 6); obox(c, 20, -24, 42, 24, 6, '#FFD98A', 6)


def flowers(c, t):
    ol(c, poly((-44, -56), (44, -56), (8, 70), (-8, 70)), '#FFF6E4', 6)
    for i, (x, y) in enumerate(((-34, -70), (0, -92), (34, -70), (-16, -54), (18, -52))):
        c.drawCircle(x, y, 23, fill(('#F2607D', '#FFD25C', '#FF9DB0')[i % 3])); c.drawCircle(x, y, 23, line(INK, 5)); c.drawCircle(x, y, 7, fill('#FFFFFF'))


def carton(c, t):
    obox(c, -170, -80, 60, 90, 8, '#D9A66E', 7); c.drawRect(box(-74, -78, -36, 88), fill('#EBC797')); heart(c, -120, 30, .9)


def spoon(c, t):
    c.drawLine(0, -30, 0, 120, line(INK, 22)); c.drawLine(0, -30, 0, 120, line('#C98F6B', 10))


HOLD = dict(cup=cup, torch=torch, flowers=flowers, carton=carton, spoon=spoon)


def stove(c, s, M):
    """料理台、冒热气的锅，意面被高高挑起。"""
    c.save(); c.translate(-540, -FLOOR); counter_top(c); c.restore(); y = 1200 - FLOOR
    obox(c, -210, y - 24, 210, y + 4, 8, '#5A5470', 7)
    for i in range(5):
        c.drawCircle(-90 + i * 45, y - 26, 13 + 3 * SIN(s.t * 14 + i), fill('#6FB8FF'))
    for i in range(6):
        x = -60 + i * 24; c.drawPath(smooth([(x + 9 * SIN(s.t * 4 + i + k), y - 170 - k * 26) for k in range(5)]), line(INK, 15)); c.drawPath(smooth([(x + 9 * SIN(s.t * 4 + i + k), y - 170 - k * 26) for k in range(5)]), line('#FFD98A', 8))
    obox(c, -150, y - 180, 150, y - 34, 26, '#E5354B'); obox(c, -168, y - 192, 168, y - 164, 12, '#F2607D', 7); obox(c, -206, y - 140, -150, y - 112, 10, INK, 4); obox(c, 150, y - 140, 206, y - 112, 10, INK, 4)
    for i in range(5):
        k = (s.t * .5 + i / 5) % 1; c.drawCircle(-90 + i * 45 + 22 * SIN(s.t * 2 + i), y - 300 - 250 * k, 26 + 34 * k, fill('#FFFFFF', .65 * SIN(k * math.pi)))
    for x, h in ((-430, '#E5354B'), (-370, '#E5354B'), (400, '#5FAE7A')):
        c.drawCircle(x, y - 36, 34, fill(h)); c.drawCircle(x, y - 36, 34, line(INK, 6)); c.drawLine(x, y - 68, x + 10, y - 84, line('#3E8A55', 9))


def sofa(c, s, M):
    """沙发靠背；前面的座位和毯子用 blanket。"""
    obox(c, -480, -560, 480, 0, 70, '#5FA8A0', 9); c.drawLine(0, -540, 0, -200, line(dark('#5FA8A0', .22), 7))


def blanket(c, s, M):
    obox(c, -540, -330, -410, 20, 50, '#74BDB4', 9); obox(c, 410, -330, 540, 20, 50, '#74BDB4', 9); b = 7 * SIN(s.t * 1.6); p = skia.Path().moveTo(-410, -250 - b).cubicTo(-200, -320 - b, 200, -320 - b, 410, -250 - b).lineTo(410, 24).lineTo(-410, 24).close(); ol(c, p, '#F7B267', 9); c.save(); c.clipPath(p, doAntiAlias=True)
    for i in range(12):
        for j in range(5):
            if (i + j) % 2:
                c.drawRect(box(-420 + i * 72, -330 + j * 72, -348 + i * 72, -258 + j * 72), fill('#FFF6E4', .55))
    c.restore(); c.drawPath(p, line(INK, 9)); ol(c, poly((-70, -330), (70, -330), (50, -230), (-50, -230)), '#E5354B', 7)
    for i in range(9):
        c.drawCircle(-56 + i * 14, -336 - 12 * (i % 3), 18, fill('#FFF3C4')); c.drawCircle(-56 + i * 14, -336 - 12 * (i % 3), 18, line(INK, 4))


def _match(c, s):
    """电视里的球赛：草地、跑动的队员和飞过去的球。"""
    c.drawLine(0, 160, 0, 200, line(INK, 26)); obox(c, -300, -180, 300, 170, 20, INK); r = box(-278, -158, 278, 148); c.save(); c.clipRect(r); c.drawRect(r, linear((0, -158), (0, 148), [(0, '#5DB56A'), (1, '#3E9150')]))
    for i in range(8):
        x = ((i * 90 - s.t * 60) % 720) - 360; c.drawLine(x, -158, x - 40, 148, line('#FFFFFF', 5, .6))
    for i in range(6):
        x = ((i * 118 + s.t * 95 * (1 + .2 * (i % 2))) % 680) - 340; y = -40 + (i * 53) % 150; k = '#E5354B' if i % 2 else '#FFD23F'; w = 16 * SIN(s.t * 11 + i)
        c.drawLine(x, y + 20, x - w, y + 48, line(INK, 9)); c.drawLine(x, y + 20, x + w, y + 48, line(INK, 9)); c.drawRRect(rr(x - 17, y - 22, x + 17, y + 24, 9), fill(k)); c.drawRRect(rr(x - 17, y - 22, x + 17, y + 24, 9), line(INK, 4)); c.drawCircle(x, y - 36, 15, fill(k)); c.drawCircle(x, y - 36, 15, line(INK, 4))
    k = (s.t * .45) % 1; c.translate(-300 + 600 * k, -60 - 70 * SIN(k * math.pi)); c.scale(.5, .5); _sign(c, 'football', s.t); c.restore(); c.drawRect(r, line('#FFFFFF', 4, .3))


def tv(c, s, M):
    """电视。show 选节目：documentary 企鹅纪录片，football 球赛。"""
    if s.show == 'football':
        return _match(c, s)
    c.drawLine(0, 160, 0, 200, line(INK, 26)); obox(c, -300, -180, 300, 170, 20, INK); r = box(-278, -158, 278, 148); c.save(); c.clipRect(r); c.drawRect(r, linear((0, -158), (0, 148), [(0, '#8FD0F0'), (1, '#E9F6FF')])); c.drawPath(poly((-278, 60), (-150, -70), (-40, 40), (90, -100), (278, 60), (278, 160), (-278, 160)), fill('#B4D6EC')); c.drawRect(box(-278, 60, 278, 160), fill('#FFFFFF'))
    for i in range(5):
        x = ((i * 130 + s.t * 40) % 650) - 325; w = 7 * SIN(s.t * 7 + i); c.save(); c.translate(x, 120); c.rotate(w); c.drawOval(oval(0, -36, 24, 40), fill(INK)); c.drawOval(oval(5, -28, 15, 28), fill('#FFFFFF')); c.drawPath(poly((14, -60), (34, -54), (14, -48)), fill('#F2B93B')); c.restore()
    c.restore(); c.drawRect(r, line('#FFFFFF', 4, .3))


def zzz(c, s, M):
    for i in range(3):
        k = (s.t * .45 + i / 3) % 1; text(c, 'Z', 26 * SIN(k * 6) + 70 * k, -210 * k, font(F, 40 + 40 * k), line(INK, 14, SIN(k * math.pi))); text(c, 'Z', 26 * SIN(k * 6) + 70 * k, -210 * k, font(F, 40 + 40 * k), fill('#FFFFFF', SIN(k * math.pi)))


def bulbs(c, s, M):
    """头顶的灯串。"""
    p = [(x, 200 + 70 * SIN(x / 1080 * math.pi * 2.5) ** 2) for x in range(-40, 1130, 45)]; c.drawPath(smooth(p), line(INK, 7))
    for i, (x, y) in enumerate(p[1::2]):
        k = .55 + .45 * SIN(s.t * 3 + i * 1.9); h = ('#FFD25C', '#FF9DB0', '#8FE0D0')[i % 3]; c.drawCircle(x, y + 30, 60, radial((x, y + 30), 60, [(0, h, .6 * k), (1, h, 0)])); c.drawCircle(x, y + 28, 19, fill(h)); c.drawCircle(x, y + 28, 19, line(INK, 5))


def boxes(c, s, M):
    for x, y, w, h, n in ((0, 0, 230, 160, 'BOOKS'), (30, -160, 180, 130, 'SHOES')):
        obox(c, x - w / 2, y - h, x + w / 2, y, 8, '#D9A66E'); c.drawRect(box(x - 20, y - h + 4, x + 20, y - 4), fill('#EBC797')); text(c, n, x, y - 24, font(F, 34), fill(INK))


def suitcase(c, s, M):
    c.drawPath(skia.Path().moveTo(-46, -300).lineTo(-46, -380).lineTo(46, -380).lineTo(46, -300), line(INK, 24)); c.drawPath(skia.Path().moveTo(-46, -300).lineTo(-46, -380).lineTo(46, -380).lineTo(46, -300), line('#B4BEDC', 11)); obox(c, -120, -310, 120, -14, 32, '#8E6BB0')
    for x in (-60, 0, 60):
        c.drawLine(x, -280, x, -46, line(dark('#8E6BB0', .2), 8))
    for x in (-80, 80):
        c.drawCircle(x, -8, 16, fill(INK))
    heart(c, 56, -230, 1.0, '#FFD25C')


def plane(c, s, M):
    """飞机拖着横幅 text。"""
    c.rotate(-6 + 3 * SIN(s.t * 1.6)); w = 190
    c.drawLine(-230, 10, -330, 16, line(INK, 6)); pts = [(-330 - i * w * 2 / 10, 16 + 15 * SIN(s.t * 6 - i * .7)) for i in range(11)]; p = smooth([(x, y - 58) for x, y in pts]); [p.lineTo(x, y + 58) for x, y in reversed(pts)]; p.close(); ol(c, p, '#FFF6E4', 7); text(c, s.text, -330 - w, 34 + 12 * SIN(s.t * 6 - 3.5), fit(F, 74, s.text, 330), fill('#D9485B'))
    ol(c, poly((-190, -10), (-250, -120), (-190, -120), (-120, -20)), '#E8705F'); ol(c, skia.Path().moveTo(-240, -10).cubicTo(-140, -84, 130, -84, 200, -30).cubicTo(260, 10, 200, 50, 120, 54).lineTo(-120, 54).cubicTo(-190, 50, -230, 24, -240, -10).close(), '#FFFFFF')
    for i in range(5):
        c.drawCircle(-90 + i * 48, -16, 15, fill('#8FD0F0')); c.drawCircle(-90 + i * 48, -16, 15, line(INK, 5))
    ol(c, poly((-20, 24), (70, 24), (-60, 170), (-120, 170)), '#E8705F')


def clouds(c, s, M):
    """往后飘的云。"""
    for i in range(6):
        k = .6 + .8 * noise(i, 1); x = 1400 - ((i * 330 + s.t * 190 * k) % 1800); y = 300 + 1150 * noise(i, 2); c.save(); c.translate(x, y); c.scale(k, k); q = ((-80, 0, 50), (-20, -36, 66), (56, -10, 54), (110, 8, 34))
        for a, h in ((8, INK), (0, '#FFFFFF')):
            for m, n, r in q:
                c.drawCircle(m, n, r + a, fill(h))
            c.drawRRect(rr(-126 - a, -4 - a, 140 + a, 46 + a, 24), fill(h))
        c.restore()


def gift(c, s, M):
    """门口的小盒子，跳一跳。"""
    b = abs(SIN(s.t * 5)) * 20 * (SIN(s.t * 1.2) > -.2); c.translate(0, -b); obox(c, -84, -110, 84, 0, 10, '#F2607D'); obox(c, -96, -140, 96, -100, 10, '#FF9DB0'); c.drawRect(box(-16, -136, 16, -4), fill('#FFF6E4'))
    for q in (-1, 1):
        ol(c, skia.Path().moveTo(0, -140).cubicTo(q * 20, -210, q * 90, -210, q * 70, -160).quadTo(q * 40, -140, 0, -140).close(), '#FFF6E4', 6)


def opened(c, s, M):
    """打开的盒子：key 和 note 两个时刻。"""
    obox(c, -400, -250, 400, 250, 30, '#F2607D', 9); obox(c, -364, -214, 364, 214, 20, '#FFF0F3', 7)
    for i in range(24):
        a = noise(i, 1) * 660 - 330; b = noise(i, 2) * 360 - 180; c.drawPath(smooth([(a, b), (a + 20, b - 14), (a + 40, b + 6)]), line('#FFC9D4', 9))
    k = pop((s.t - s.key) / .4)
    if k > 0:
        c.save(); c.translate(-190, 0); c.rotate(-30 + 5 * SIN(s.t * 3)); c.scale(k * 1.25, k * 1.25)
        for w, h in ((40, INK), (22, '#FFC93C')):
            c.drawCircle(0, -80, 46, line(h, w)); c.drawLine(0, -34, 0, 116, line(h, w)); c.drawLine(0, 104, 40, 104, line(h, w)); c.drawLine(0, 58, 32, 58, line(h, w))
        c.restore()
    k = pop((s.t - s.note) / .4)
    if k > 0:
        c.save(); c.translate(150, 0); c.rotate(6 + 1.5 * SIN(s.t * 2)); c.scale(k, k); c.drawRect(box(-160, -150, 176, 170), fill(INK, .3)); obox(c, -170, -160, 170, 160, 6, '#FFFDF0', 7); g = ease((s.t - s.note - .3) / 1.3)
        for i in range(4):
            y = -90 + i * 62; c.drawLine(-140, y + 16, 140, y + 16, line('#C9D8EC', 4)); p = smooth([(-134 + n * 11, y + (9 if n % 2 else -9) * (.5 + noise(n, i))) for n in range(24 - 7 * (i == 3))]); a = clamp(g * 4 - i)
            if a:
                c.drawPath(trim(p, a), line('#3C5A9A', 7))
        obox(c, -50, -184, 50, -140, 4, '#FFD98A', 5); c.restore()


def dim(c, s, M):
    c.drawRect(box(-200, -200, 1300, 2200), fill('#1E1830', .55 * s.k))


def light_beam(c, s, M):
    c.drawCircle(0, 0, 460, radial((0, 0), 460, [(0, '#FFF3B0', .55), (1, '#FFF3B0', 0)]))


def calendar(c, s, M):
    c.rotate(-3 + 2 * SIN(s.t * 1.5)); obox(c, -100, -100, 100, 100, 14, '#FFFFFF'); obox(c, -100, -100, 100, -46, 14, '#E5354B', 7); text(c, 'SUN', 0, -60, font(F, 38), fill('#FFFFFF')); text(c, s.text or '9PM', 0, 48, font(F, 66), fill(INK))


def laugh(c, s, M):
    """笑声的字。"""
    for i in range(2):
        k = (s.t * .7 + i / 2) % 1; c.save(); c.translate((-50, 50)[i], -120 * k); c.rotate((-12, 10, -4)[i]); f = font(F, 44); text(c, 'HAHA', 0, 0, f, line(INK, 14, SIN(k * math.pi))); text(c, 'HAHA', 0, 0, f, fill('#FFD23F', SIN(k * math.pi))); c.restore()


def sign(c, s, M):
    """圆贴纸图案：icon，下面可带一行 text。"""
    k = pop(s.u / .28); c.scale(k, k); c.rotate(2.5 * SIN(s.t * 2 + s.seed)); c.drawCircle(7, 10, 98, fill(INK)); c.drawCircle(0, 0, 98, fill(s.color)); c.drawCircle(0, 0, 98, line(INK, 7)); _sign(c, s.icon, s.t, 1.2)
    if s.text:
        f = fit(F, 40, s.text, 330); w = f.measureText(s.text) / 2 + 22; obox(c, -w, 84, w, 144, 14, '#FFFFFF', 6); text(c, s.text, 0, 128, f, fill(INK))


def pump(c, s, M):
    """在泵血的心脏小人，work 0–1 越来越吃力。"""
    _pump(c, s.t, s.work)


PROPS = {f.__name__: f for f in (tag, sign, pump, title, bubble, card, slot, hearts, sparkle, ironing, table, cloud, bed, phone, car, rain, umbrella, stove, sofa, blanket, tv, zzz, bulbs, boxes, suitcase, plane, clouds, gift, opened, dim, light_beam, calendar, laugh)}
DEFAULTS = dict(tv=dict(show='documentary'), sign=dict(icon='heart', text='', color='#FFF3D6'), pump=dict(work=0.0), tag=dict(text='', color='#FFFFFF', tilt=-3.0, fs=46, check=False, dark=False), title=dict(text='', color='#FFFFFF'), bubble=dict(lines=[], tail=[0, 130]), card=dict(head='', lines=[], color='#FFFFFF', tilt=-3.0, cross=-1), slot=dict(who=['jay', 'adrian'], names=['', ''], spin=0, stop=1, turns=5, pose='wave', shout='SPIN!'), table=dict(cups=2), cloud=dict(w=300, h=200, head='', lines=[], who=[], clock=False, side=1), phone=dict(msg='wyd?', stamp=-1, call=-1, name='Adrian'), car=dict(color='#E8705F', roll=0.0, blink=False, smoke=False, light=False), plane=dict(text=''), opened=dict(key=0, note=0), dim=dict(k=1.0), calendar=dict(text=''))
STILL = ('slot', 'rain', 'bulbs', 'clouds', 'dim', 'stove', 'light_beam', 'title')
