"""通用场景：家、卧室、教室、办公室、街上、球场，还有身体里面和脑袋里的控制室。
原点在地面中央（x=540, y=1300），人物站在 y=0 这条线上。颜色压得比人物暗，人物和字幕才跳得出来。"""
import math

import skia

from ..scene_kit import box, clamp, dark, ease, fill, fit, font, heart_path, lerp, light, line, linear, mix, noise, oval, poly, pose_at, radial, rr, smooth, text
from .icons import ICONS
from . import styles
from .kid import INK, NAMES, head, kid, sticker

HAND = 'GochiHand-Regular'
SIN = math.sin


def wall(c, r, paint):
    """整面的墙、天、地。白底版不铺。"""
    if not styles.bare():
        c.drawRect(r, paint)


def glow(c, x, y, r, h, a=.5):
    if styles.bare():                                            # 白底上不打光
        return
    c.drawCircle(x, y, r, radial((x, y), r, [(0, h, a), (.45, h, a * .38), (1, h, 0)]))


def ob(c, x, y, x2, y2, r, h, w=6):
    c.drawRRect(rr(x, y, x2, y2, r), fill(h)); c.drawRRect(rr(x, y, x2, y2, r), line(INK, w))


def shell(c, wall, floor):
    """墙和地面，四角压暗。白底版只留一条地面线。"""
    if styles.bare():
        c.drawLine(-760, 0, 760, 0, line(INK, 8))
        return
    wall(c, box(-760, -1400, 760, 0), radial((0, -560), 1000, [(0, wall), (.55, dark(wall, .28)), (1, dark(wall, .68))])); c.drawRect(box(-760, 0, 760, 800), linear((0, 0), (0, 560), [(0, floor), (1, dark(floor, .72))])); c.drawLine(-760, 0, 760, 0, line(INK, 7))


def pane(c, x, y, w, h, t, rain=False):
    ob(c, x - 12, y - 12, x + w + 12, y + h + 12, 12, '#D9CDBB'); r = box(x, y, x + w, y + h); c.save(); c.clipRect(r); c.drawRect(r, linear((0, y), (0, y + h), [(0, '#1B2450'), (1, '#4A4487')]))
    if rain:
        for i in range(22):
            k = (t * 1.4 + noise(i, 1)) % 1; a = x + w * noise(i, 2); c.drawLine(a, y + h * k, a - 5, y + h * k + 30, line('#A9C4F2', 4, .7))
    else:
        c.drawCircle(x + w * .66, y + h * .32, 32, fill('#FFE9A8'))
        for i in range(9):
            c.drawCircle(x + w * noise(i, 5), y + h * noise(i, 6) * .8, 2.6, fill('#FFFFFF', .5 + .5 * SIN(t * 2 + i)))
    c.restore(); c.drawLine(x + w / 2, y, x + w / 2, y + h, line(INK, 6)); c.drawLine(x, y + h / 2, x + w, y + h / 2, line(INK, 6))


def lamp(c, x, t, h=430):
    glow(c, x, -h, 360, '#FFD98A', .55); c.drawLine(x, 0, x, -h, line(INK, 16)); c.drawLine(x, 0, x, -h, line('#B98A5E', 7)); ob(c, x - 46, -12, x + 46, 4, 6, '#B98A5E', 5); p = poly((x - 74, -h + 40), (x - 44, -h - 66), (x + 44, -h - 66), (x + 74, -h + 40)); c.drawPath(p, fill('#FFE0A0')); c.drawPath(p, line(INK, 6))


def home(c, s, t):
    """客厅：沙发、落地灯、全家福、夜窗。"""
    shell(c, '#6B4A6E', '#6A4636')
    for i in range(-7, 8):
        c.drawRect(box(i * 104, -1400, i * 104 + 40, 0), fill('#FFFFFF', .035))
    pane(c, 210, -900, 230, 280, t); ob(c, -430, -880, -190, -690, 8, '#E9B872'); c.drawRect(box(-414, -864, -206, -706), fill('#3A4A78'))
    for i, n in enumerate(('gus', 'rosa', 'finn')):
        c.save(); c.translate(-364 + i * 54, -770 + (26 if i == 2 else 0)); c.scale(.24, .24); head(c, n, 'happy', t); c.restore()
    lamp(c, 420, t); ob(c, -450, -300, 250, -60, 46, '#3F7F86'); ob(c, -480, -200, -390, -20, 34, '#4C949B'); ob(c, 190, -200, 280, -20, 34, '#4C949B'); ob(c, -400, -130, 200, -24, 26, '#5AA7AE')
    for x in (-420, 220):
        c.drawLine(x, -20, x, 0, line(INK, 18))


def bedroom(c, s, t):
    """夜里的卧室：床、下雨的窗、床头钟。"""
    shell(c, '#3D4A86', '#4A3B5C'); pane(c, -420, -960, 280, 330, t, True); ob(c, -470, -400, -430, 10, 14, '#8A5A44'); ob(c, -450, -190, 330, -10, 24, '#5C6FB8'); ob(c, -450, -120, 330, 4, 20, '#7488D6'); ob(c, -430, -250, -250, -150, 36, '#F4F1EA')
    for i in range(6):
        c.drawCircle(-190 + i * 96, -58, 13, fill('#A9B8F0', .8))
    ob(c, 380, -190, 500, 0, 10, '#8A5A44'); ob(c, 396, -260, 484, -192, 14, '#1B1622'); f = font(HAND, 44); text(c, '3:00' if SIN(t * 5) > -.6 else '3 00', 440, -212, f, fill('#FF7A6B')); glow(c, 440, -225, 150, '#FF7A6B', .3)


def classroom(c, s, t):
    """教室：黑板（board 写字）、挂钟、课桌。"""
    shell(c, '#4F6B5C', '#7A5638'); ob(c, -400, -960, 330, -560, 12, '#B98A5E', 8); ob(c, -378, -938, 308, -582, 6, '#1F3D36', 4)
    for i, a in enumerate((s.board or 'feelings|101').split('|')):
        text(c, a, -35, -836 + i * 98, fit(HAND, 104, a, 600), fill('#F4F1EA', .92))
    c.drawLine(-330, -600, -200, -600, line('#F4F1EA', 8, .7)); c.drawCircle(440, -860, 66, fill('#F4F1EA')); c.drawCircle(440, -860, 66, line(INK, 7)); a = t * .7
    c.drawLine(440, -860, 440 + 42 * SIN(a), -860 - 42 * math.cos(a), line(INK, 6)); c.drawLine(440, -860, 466, -844, line(INK, 7))
    for x in (-430, 430):
        ob(c, x - 105, -190, x + 105, -160, 8, '#D9A15E'); c.drawLine(x - 80, -160, x - 80, 0, line(INK, 14)); c.drawLine(x + 80, -160, x + 80, 0, line(INK, 14)); ob(c, x - 50, -222, x + 40, -192, 6, '#E4576B' if x < 0 else '#4E9FE0', 5)


def office(c, s, t):
    """办公室：落地窗外的城市、电脑桌、便签板、绿植。"""
    shell(c, '#45557E', '#3C4258'); ob(c, -450, -980, 160, -470, 10, '#C9CDD6'); c.save(); c.clipRect(box(-434, -964, 144, -486)); c.drawRect(box(-434, -964, 144, -486), linear((0, -964), (0, -486), [(0, '#2A2C66'), (1, '#B0637C')]))
    for i in range(8):
        h = 130 + 260 * noise(i, 3); x = -440 + i * 76; c.drawRect(box(x, -486 - h, x + 68, -486), fill('#221C3E'))
        for r in range(int(h // 44)):
            for q in range(2):
                if noise(i * 9 + r, q) > .45:
                    c.drawRect(box(x + 12 + q * 26, -472 - h + r * 44, x + 26 + q * 26, -450 - h + r * 44), fill('#F2C879', .6 + .4 * SIN(t * .8 + i + r)))
    c.restore(); c.drawLine(-145, -970, -145, -480, line(INK, 7)); ob(c, 230, -920, 470, -620, 8, '#C98F5E')
    for i in range(6):
        c.save(); c.translate(290 + (i % 2) * 118, -860 + (i // 2) * 88); c.rotate(-6 + 5 * (i % 3)); c.drawRect(box(-36, -32, 36, 32), fill(('#FFD35C', '#FF9EB5', '#8FD3FF')[i % 3])); c.drawLine(-22, -8, 20, -8, line(INK, 4, .5)); c.drawLine(-22, 8, 10, 8, line(INK, 4, .5)); c.restore()
    ob(c, 170, -270, 540, -240, 8, '#B98A5E'); c.drawLine(210, -240, 210, 0, line(INK, 16)); c.drawLine(500, -240, 500, 0, line(INK, 16)); glow(c, 350, -350, 190, '#8FD3FF', .35); ob(c, 266, -410, 434, -290, 10, '#2B3040'); c.drawRect(box(278, -398, 422, -302), fill('#8FD3FF', .85)); c.drawLine(350, -290, 350, -270, line(INK, 18))
    for i in range(3):
        c.drawLine(292, -380 + i * 26, 292 + 110 * (.4 + .6 * noise(i, int(t * 2))), -380 + i * 26, line('#2B3040', 7))
    ob(c, -500, -120, -400, 0, 12, '#E9E2D2')
    for a in (-46, -16, 14, 44):
        c.save(); c.translate(-450, -120); c.rotate(a + 2 * SIN(t + a)); c.drawOval(oval(0, -96, 26, 98), fill('#4C9A6B')); c.drawOval(oval(0, -96, 26, 98), line(INK, 5)); c.restore()


def street(c, s, t):
    """傍晚的街：小店、路灯、来往的人。"""
    wall(c, box(-760, -1400, 760, 0), linear((0, -1200), (0, 0), [(0, '#1E1B48'), (.7, '#6A4480'), (1, '#C7707A')]))
    for i, (x, w, h, k, n) in enumerate(((-620, 330, 760, '#5A3A5E', 'BAKERY'), (-290, 300, 620, '#3A5570', 'BOOKS'), (10, 340, 820, '#6B4034', 'CAFE'), (350, 330, 660, '#3F5F52', 'FLOWERS'))):
        ob(c, x, -h, x + w, 0, 4, k)
        for r in range(int((h - 330) // 130)):
            for q in range(2):
                ob(c, x + 44 + q * (w / 2 - 6), -h + 44 + r * 130, x + 112 + q * (w / 2 - 6), -h + 130 + r * 130, 6, '#FFD98A' if noise(i * 5 + r, q) > .35 else '#2C2850', 5)
        glow(c, x + w / 2, -130, 210, '#FFD98A', .35); ob(c, x + 30, -210, x + w - 30, -16, 6, '#FFE0A0'); m = (w - 20) / 5
        for q in range(5):
            p = skia.Path().addRRect(rr(x + 10 + q * m, -290, x + 10 + (q + 1) * m, -214, 18)); c.drawPath(p, fill('#F1E4C6' if q % 2 else ('#E4576B', '#4E9FE0', '#F6B93B', '#EF6F8E')[i])); c.drawPath(p, line(INK, 5))
        text(c, n, x + w / 2, -302, font(HAND, 46), fill('#F4F1EA'))
    wall(c, box(-760, 0, 760, 800), linear((0, 0), (0, 520), [(0, '#5C5674'), (1, '#1A1626')])); c.drawLine(-760, 0, 760, 0, line(INK, 7))
    if s.people:
        for i in range(4):
            v = 52 if i % 2 else -46; x = ((i * 370 + t * v) % 1480) - 740; c.save(); c.translate(x, -4); c.scale(.44, .44); kid(c, pose_at('walk', t + i * .4), NAMES[(i * 2 + 1) % 8], 'calm', t, 1 if v > 0 else -1); c.restore()
        wall(c, box(-760, -300, 760, 6), fill('#1E1B48', .28))
    glow(c, -470, -640, 330, '#FFE0A0', .55); c.drawLine(-470, 0, -470, -620, line(INK, 20)); c.drawLine(-470, 0, -470, -620, line('#7B7392', 9)); ob(c, -508, -690, -432, -612, 20, '#FFF1C4')


def stadium(c, s, t):
    """球场看台：灯光、起伏的人浪、草地。"""
    wall(c, box(-760, -1400, 760, 0), linear((0, -1300), (0, 0), [(0, '#0F1A3A'), (1, '#28477A')]))
    for x in (-400, 400):
        c.drawPath(poly((x - 60, -960), (x + 60, -960), (x * .1 + 300, 0), (x * .1 - 300, 0)), linear((0, -960), (0, 0), [(0, '#FFF6D0', .34), (1, '#FFF6D0', 0)])); c.drawLine(x, -960, x, -500, line(INK, 18)); ob(c, x - 100, -1030, x + 100, -940, 10, '#D9DEE8')
        for i in range(4):
            c.drawCircle(x - 66 + i * 44, -985, 16, fill('#FFFBE4'))
    hue = ('#E4576B', '#4E9FE0', '#F6B93B', '#5AC8B0', '#9B6BE0')
    for r in range(5):
        y = -560 + r * 84; c.drawRect(box(-760, y + 12, 760, y + 110), fill(mix('#2A3358', '#1B2240', r / 5)))
        for i in range(17):
            x = -740 + i * 92 + 46 * (r % 2); up = 26 * max(0, SIN(t * 4 - i * .5 + r * .4)); k = hue[(i * 3 + r) % 5]; c.drawRRect(rr(x - 30, y - 16 - up, x + 30, y + 60, 22), fill(dark(k, .22))); c.drawCircle(x, y - 38 - up, 25, fill(('#FFD3B0', '#C98A5E', '#8F5B3C')[(i + r) % 3]))
            if up > 10:
                c.drawLine(x - 26, y - 6 - up, x - 40, y - 74 - up, line(dark(k, .22), 13)); c.drawLine(x + 26, y - 6 - up, x + 40, y - 74 - up, line(dark(k, .22), 13))
    ob(c, -780, -150, 780, 4, 0, '#33426E')
    wall(c, box(-760, 0, 760, 800), linear((0, 0), (0, 560), [(0, '#3F8F56'), (1, '#122A1C')])); c.drawLine(-760, 60, 760, 60, line('#F4F1EA', 9, .7))


def body(c, s, t):
    """身体里面：巨大的心脏在用力泵血，血管从两边穿过。work 0–1 有多吃力。"""
    shell(c, '#8E2F48', '#6A2036')
    for i in range(7):
        c.drawPath(smooth([(-760 + k * 170, -1300 + i * 190 + 24 * SIN(k + i + t * .8)) for k in range(10)]), line('#FF9FB2', 9, .10))
    b = max(0, SIN(t * 6)) ** 2 * lerp(.55, 1.25, s.work); q = 1 - .24 * s.work
    for x0, x1 in ((-760, -150), (150, 760)):
        for w, h in ((112 * q, INK), (98 * q, '#D6455E'), (62 * q, '#F28B9A')):
            c.drawLine(x0, -760, x1, -700, line(h, w))
        for i in range(4):
            k = (t * .5 + i / 4) % 1; x = lerp(x0, x1, k); c.drawOval(oval(x, -760 + 60 * k, 27 * q, 20 * q), fill('#B0263F'))
    def big(c):
        c.save(); c.translate(0, -720); c.scale(4.5 + .34 * b, 4.5 + .16 * b); c.drawPath(heart_path(1), fill('#F0525F')); c.drawPath(heart_path(1), line(INK, 1.7)); c.drawPath(skia.Path().moveTo(-36, -14).cubicTo(-35, -25, -27, -30, -20, -29), line('#FFB9C2', 6)); c.restore()
        for e in (-1, 1):
            c.drawPath(smooth([(e * 86 - 26, -758), (e * 86, -778), (e * 86 + 26, -758)] if s.work < .5 else [(e * 86 - 26, -776 + 14 * (e > 0)), (e * 86, -764), (e * 86 + 26, -776 + 14 * (e < 0))]), line(INK, 11))
        c.drawPath(smooth([(-34, -690), (0, -674), (34, -690)] if s.work < .5 else [(-40, -676), (-14, -690), (12, -676), (40, -690)]), line(INK, 10))
    sticker(c, skia.Rect(-290, -990, 290, -440), big, 0, 5)
    if s.work > .3:
        for i in range(4):
            k = (t * 1.1 + i / 4) % 1; e = 1 if i % 2 else -1; c.save(); c.translate(e * (230 + 90 * k), -900 + 180 * k * k); c.scale(.42, .42); c.saveLayerAlpha(None, round(255 * SIN(k * math.pi) * s.work)); ICONS['tear'](c, t, ''); c.restore(); c.restore()


def control(c, s, t):
    """脑袋里的控制室：大屏幕（board 写字）、拉杆、警报灯。alert 1 红灯乱闪，0 安静变绿。"""
    a = s.alert; shell(c, mix('#2C4A6E', '#6E2A40', a), '#2A2C48'); f = .5 + .5 * SIN(t * 9)
    for i in range(-3, 4):
        c.drawLine(i * 210, -1400, i * 210, 0, line('#FFFFFF', 5, .05))
    h = mix('#5FD08F', '#FF4A55', a)
    for x in (-430, 430):
        glow(c, x, -960, 330, h, .28 + .5 * a * (f if x > 0 else 1 - f)); c.drawPath(skia.Path().moveTo(x - 52, -920).cubicTo(x - 52, -1030, x + 52, -1030, x + 52, -920).close(), fill(h)); c.drawPath(skia.Path().moveTo(x - 52, -920).cubicTo(x - 52, -1030, x + 52, -1030, x + 52, -920).close(), line(INK, 7)); ob(c, x - 70, -922, x + 70, -890, 8, '#C9CDD6')
    ob(c, -320, -980, 320, -560, 30, '#C9CDD6', 8); ob(c, -296, -956, 296, -584, 18, '#14283A', 5); c.save(); c.clipRRect(rr(-292, -952, 292, -588, 16))
    if s.board:
        n = s.board.split('|')
        for i, x in enumerate(n):
            text(c, x, 0, -812 + (i - (len(n) - 1) / 2) * 92, fit(HAND, 98, x, 520), fill(mix('#8FF0B8', '#FF9A9A', a)))
    pts = [(x, -640 - (56 * a + 10) * SIN(x * .05 + t * 9) * math.exp(-((x - 120 * SIN(t * 2)) / 190) ** 2)) for x in range(-300, 301, 12)]; c.drawPath(smooth(pts), line(h, 8)); c.restore()
    p = poly((-560, -210), (560, -210), (620, 4), (-620, 4)); c.drawPath(p, fill('#4A5578')); c.drawPath(p, line(INK, 8))
    for i in range(9):
        x = -470 + i * 118
        if i % 3 == 1:
            g = lerp(20 * SIN(t * 1.2 + i), 28 * SIN(t * 6.2 + i), a); c.drawLine(x, -190, x + g, -300, line(INK, 18)); c.drawLine(x, -190, x + g, -300, line('#C9CDD6', 9)); c.drawCircle(x + g, -304, 23, fill('#E4576B')); c.drawCircle(x + g, -304, 23, line(INK, 5))
        else:
            on = lerp(SIN(t * 2 + i * 2), SIN(t * 7 + i * 2), a) > 0; c.drawCircle(x, -140, 24, fill(('#FFD35C', '#8FD3FF')[i % 2] if on else '#2B3040')); c.drawCircle(x, -140, 24, line(INK, 5)); c.drawRRect(rr(x - 30, -92, x + 30, -66, 8), fill('#2B3040')); c.drawRRect(rr(x - 26, -88, x - 26 + 52 * (.5 + .5 * SIN(t * 3 + i)), -70, 6), fill(h))


SCENES = {f.__name__: f for f in (home, bedroom, classroom, office, street, stadium, body, control)}


def place(c, s, t, film):
    """通用场景，scene 选一个，放在 props 第一个，y 不用写。"""
    styles.wash(lambda c: SCENES[s.scene](c, s, t), c)
