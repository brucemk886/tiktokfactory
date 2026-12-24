"""S13 的另外三套世界：town 森林小镇，city 夜色都市，paper 复古剪纸。同名场景换一种画法，道具和文字的位置不变。"""
import math

import skia

from ..scene_kit import box, dark, fill, font, light, line, linear, noise, oval, poly, radial, rr, smooth, text
from .people import INK, ol
from .places import FLOOR, obox

SIN = math.sin


def grass(c, h='#8CC56B', y=FLOOR):
    c.drawRect(box(0, y, 1080, 1920), fill(h)); c.drawLine(0, y, 1080, y, line(INK, 8))
    for i in range(46):
        x, z = 1080 * noise(i, 1), y + 30 + 320 * noise(i, 2); c.drawPath(poly((x - 12, z - 22), (x, z), (x + 12, z - 26), close=False), line(dark(h, .2), 6))


def tree(c, x, y, s, h):
    c.save(); c.translate(x, y); c.scale(s, s); obox(c, -20, -130, 20, 10, 6, '#8A5A3C', 7); ol(c, smooth([(-130, -130), (-150, -240), (-70, -360), (30, -390), (120, -320), (150, -210), (110, -120), (0, -100)], True), h, 7)
    for a, b in ((-50, -260), (40, -310), (60, -190)):
        c.drawArc(oval(a, b, 28, 24), 190, 140, False, line(light(h, .35), 8))
    c.restore()


def town_split(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1500), [(0, '#8FD8F0'), (1, '#E9F7D8')]))
    for x, y in ((130, 420), (400, 250)):
        for a, b, r in ((-60, 0, 44), (0, -22, 62), (62, 0, 46)):
            c.drawCircle(x + a, y + b, r, fill('#FFFFFF'))
    tree(c, 60, 1300, 1.15, '#6DB56A'); tree(c, 470, 1250, .8, '#8CC56B'); c.drawPath(smooth([(-60, 1330), (200, 1240), (420, 1300), (640, 1240)]).lineTo(640, 1930).lineTo(-60, 1930), fill('#A8D67E')); grass(c)
    p = smooth([(590, -40), (560, 220), (610, 480), (545, 760), (600, 1040), (530, 1320), (570, 1620), (520, 1960)]); q = skia.Path(p).lineTo(1200, 1960).lineTo(1200, -40).close(); c.drawPath(q, fill('#F6A85B')); c.save(); c.clipPath(q, doAntiAlias=True)
    for i in range(34):
        x, y = 560 + 540 * noise(i, 5), 1920 * noise(i, 6); c.save(); c.translate(x, y); c.rotate(360 * noise(i, 7)); c.drawPath(smooth([(0, -34), (24, 0), (0, 34), (-24, 0)], True), fill(('#E8793E', '#FFC76B', '#D95F3B')[i % 3], .75)); c.restore()
    c.restore(); c.drawPath(p, line(INK, 30)); c.drawPath(p, line('#FFF6E4', 14))


def town_cafe(c, s):
    """森林里的面包摊：树屋、红白摊布、南瓜。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1500), [(0, '#FFC98A'), (1, '#FFF0C9')])); c.drawCircle(250, 520, 130, fill('#FFF6D6'))
    for x, y, z, h in ((40, 1330, 1.7, '#E88B4A'), (330, 1300, 1.2, '#F2B552'), (560, 1310, 1.5, '#D96F45')):
        tree(c, x, y, z, h)
    c.drawPath(smooth([(-60, 1360), (260, 1270), (560, 1330), (1140, 1240)]).lineTo(1140, 1930).lineTo(-60, 1930), fill('#C9D27A'))
    obox(c, 600, 560, 1130, FLOOR, 10, '#B9794E')
    for i in range(1, 8):
        c.drawLine(600, 560 + i * 126, 1130, 560 + i * 126, line(dark('#B9794E', .2), 6))
    ol(c, poly((540, 580), (640, 330), (1140, 330), (1140, 580)), '#7A9E5A')
    for i in range(6):
        ol(c, skia.Path().moveTo(540 + i * 104, 578).lineTo(644 + i * 104, 578).cubicTo(644 + i * 104, 650, 540 + i * 104, 650, 540 + i * 104, 578).close(), '#E5575B' if i % 2 else '#FFF6E4', 7)
    obox(c, 700, 720, 1010, 980, 130, '#FFE9A8'); obox(c, 690, 960, 1020, 990, 8, '#8A5A3C', 7)
    grass(c, '#A9BF5C')
    for x, y, r in ((120, 1610, 74), (1010, 1660, 60)):
        for a in (-.55, .55, 0):
            c.drawOval(oval(x + a * r, y, r * .72, r * .8), fill('#F08A3C')); c.drawOval(oval(x + a * r, y, r * .72, r * .8), line(INK, 7))
        c.drawLine(x, y - r * .8, x + 8, y - r * 1.2, line('#5E8A45', 16))


def town_plain(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1500), [(0, '#8FD8F0'), (1, '#F2FAD9')])); tree(c, 90, 1420, 1.5, '#6DB56A'); tree(c, 990, 1420, 1.7, '#8CC56B'); grass(c)


def skyline(c, base, hs, seed, win=.5, w=120):
    x = -40; i = 0
    while x < 1100:
        a = w * (.7 + .8 * noise(i, seed)); y = base - 700 * noise(i, seed + 1) - 160; h = hs[i % len(hs)]; c.drawRect(box(x, y, x + a, 1920), fill(h))
        for m in range(int(a // 30)):
            for n in range(int((base - y) // 44)):
                if noise(m + i * 9, n + seed) < win * .5:
                    c.drawRect(box(x + 10 + m * 30, y + 18 + n * 44, x + 24 + m * 30, y + 40 + n * 44), fill('#FFD98A', .85))
        x += a + 6; i += 1


def wet(c, y=FLOOR, h='#171233'):
    """湿漉漉的地面，拉长的霓虹倒影。"""
    c.drawRect(box(0, y, 1080, 1920), linear((0, y), (0, 1920), [(0, light(h, .12)), (1, h)]))
    for i in range(26):
        x = 1080 * noise(i, 11); z = y + 10 + 60 * noise(i, 13); c.drawLine(x, z, x, z + 60 + 220 * noise(i, 12), line(('#FF5FA2', '#49D6FF', '#FFC45E')[i % 3], 10 + 18 * noise(i, 14), .22))
    c.drawLine(0, y, 1080, y, line('#FF5FA2', 6, .8))


def city_split(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1600), [(0, '#140F33'), (.6, '#4A1F6B'), (1, '#C23A7E')])); skyline(c, 1500, ('#1E1744', '#271C52'), 21); wet(c)
    p = poly((620, -10), (1090, -10), (1090, 1930), (460, 1930)); c.drawPath(p, linear((0, 0), (0, 1920), [(0, '#0B2A4A'), (1, '#0E6C86')])); c.save(); c.clipPath(p, doAntiAlias=True)
    for i in range(9):
        c.drawLine(460, 150 + i * 230, 1100, 20 + i * 230, line('#49D6FF', 5, .35))
    c.restore()
    for w, a in ((44, .25), (22, .5), (8, 1)):
        c.drawLine(620, -10, 460, 1930, line('#FF5FA2' if w > 8 else '#FFE3F0', w, a))


def city_cafe(c, s):
    """高楼天台酒吧：落地窗外的夜景、吧台灯、霓虹招牌。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1500), [(0, '#100C2B'), (.55, '#33205E'), (1, '#8A3474')])); c.drawCircle(270, 430, 92, fill('#FFE9C0')); c.drawCircle(270, 430, 250, radial((270, 430), 250, [(0, '#FFE9C0', .35), (1, '#FFE9C0', 0)]))
    skyline(c, 1480, ('#2A1F58', '#33256A'), 31, .35, 90); skyline(c, 1700, ('#171238', '#1D1644'), 41, .6, 150)
    for x in (-10, 360, 730, 1090):
        c.drawLine(x, 0, x, FLOOR, line('#0C0920', 22))
    c.drawLine(0, 1240, 1080, 1240, line('#0C0920', 14)); c.drawRect(box(0, 1246, 1080, FLOOR), fill('#6FB6E8', .12))
    for x, y in ((180, 300), (545, 230), (910, 300)):
        c.drawLine(x, 0, x, y, line('#0C0920', 8)); c.drawPath(poly((x - 230, 1500), (x - 24, y), (x + 24, y), (x + 230, 1500)), linear((0, y), (0, 1400), [(0, '#FFC45E', .30), (1, '#FFC45E', 0)])); c.drawCircle(x, y + 12, 30, fill('#FFE0A0'))
    for w, a in ((24, .25), (9, 1)):
        c.drawRRect(rr(640, 440, 1000, 580, 30), line('#49D6FF', w, a))
    text(c, 'ROOFTOP', 820, 530, font('Montserrat-ExtraBold', 58), fill('#FF8CC0')); wet(c)


def city_plain(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1600), [(0, '#140F33'), (.6, '#4A1F6B'), (1, '#C23A7E')])); skyline(c, 1500, ('#1E1744', '#271C52'), 51); wet(c)


def grainy(c):
    for i in range(900):
        c.drawCircle(1080 * noise(i, 61), 1920 * noise(i, 62), 1 + 2.4 * noise(i, 63), fill('#2A2230' if i % 2 else '#FFFFFF', .16))


def paper_split(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#EFB43A'))
    for r, h in ((560, '#F6CC66'), (400, '#EFB43A'), (240, '#E4572E')):
        c.drawCircle(150, 640, r, fill(h))
    p = box(540, 0, 1080, 1920); c.drawRect(p, fill('#1F6F6B')); c.save(); c.clipRect(p)
    for i in range(9):
        for j in range(15):
            c.drawArc(oval(570 + i * 128 - 64 * (j % 2), j * 128 + 128, 58, 58), 180, 180, True, fill('#2E8C84' if (i + j) % 3 else '#174F52'))
    c.restore(); c.drawRect(box(0, FLOOR, 540, 1920), fill('#A93F24')); c.drawRect(box(524, 0, 556, 1920), fill('#FFF3DC')); grainy(c)


def paper_cafe(c, s):
    """剪纸小店：大色块、半圆太阳、几何桌椅。"""
    c.drawRect(box(0, 0, 1080, 1920), fill('#F2E3C6')); c.drawArc(oval(300, 1180, 430, 430), 180, 180, True, fill('#E4572E')); c.drawArc(oval(300, 1180, 300, 300), 180, 180, True, fill('#EFB43A'))
    c.drawRect(box(0, 1180, 1080, FLOOR), fill('#1F6F6B'))
    for i in range(12):
        c.drawRect(box(i * 90, 1180, i * 90 + 45, FLOOR), fill('#2E8C84'))
    c.drawRect(box(640, 420, 1080, FLOOR), fill('#C9482B')); c.drawRect(box(700, 700, 1020, 1180), fill('#F2E3C6')); c.drawRect(box(860 - 8, 700, 868, 1180), fill('#C9482B')); c.drawArc(oval(860, 700, 160, 160), 180, 180, True, fill('#EFB43A'))
    for i in range(9):
        c.drawPath(poly((600 + i * 60, 420), (660 + i * 60, 420), (630 + i * 60, 500)), fill('#FFF3DC' if i % 2 else '#2A2230'))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#2A2F4A'))
    for i in range(12):
        for j in range(4):
            if (i + j) % 2:
                c.drawRect(box(i * 92, FLOOR + j * 92, i * 92 + 92, FLOOR + j * 92 + 92), fill('#3B4266'))
    c.drawRect(box(60, 1330, 190, FLOOR + 10), fill('#EFB43A'))
    for i in range(4):
        c.drawArc(oval(125, 1340 - i * 74, 86 - i * 12, 86 - i * 12), 180, 180, True, fill('#174F52' if i % 2 else '#3FA08C'))
    grainy(c)


def paper_plain(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#E4572E'))
    for r, h in ((620, '#EA7A4A'), (440, '#EFB43A'), (270, '#F2E3C6')):
        c.drawCircle(540, 940, r, fill(h))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#1F6F6B')); grainy(c)


# ---------------------------------------------------------------- 森林小镇：其余场景
def pine(c, x, y, s, h):
    c.save(); c.translate(x, y); c.scale(s, s); c.drawRect(box(-14, -60, 14, 0), fill('#4A342E'))
    for i in range(4):
        w = 120 - i * 24; z = -40 - i * 78; c.drawPath(poly((-w, z), (0, z - 130), (w, z)), fill(h if i % 2 else dark(h, .1)))
    c.restore()


def town_room(c, s):
    """木屋：横木墙、圆窗、挂着的干花。"""
    n = s.get('night', True); w = '#8A5B46' if n else '#E3B27E'; c.drawRect(box(0, 0, 1080, FLOOR), fill(w))
    for i in range(12):
        c.drawLine(0, i * 134, 1080, i * 134, line(dark(w, .26), 7)); c.drawLine(0, i * 134 + 18, 1080, i * 134 + 18, line(light(w, .16), 6))
        x = 1080 * noise(i, 71); c.drawOval(oval(x, i * 134 + 72, 30, 13), line(dark(w, .18), 5))
    x, y, ww, h = s.get('window', (690, 330, 300, 360)); x, y, r = x + ww / 2, y + h / 2, 150
    c.drawCircle(x, y, r + 26, fill('#5E3B2E')); c.drawCircle(x, y, r + 26, line(INK, 8)); p = skia.Path().addCircle(x, y, r); c.save(); c.clipPath(p, doAntiAlias=True); c.drawRect(box(x - r, y - r, x + r, y + r), linear((0, y - r), (0, y + r), [(0, '#1E2A5E' if n else '#8FD8F0'), (1, '#4C5FA8' if n else '#F2FAD9')]))
    c.drawCircle(x + 46, y - 46, 34, fill('#FFF0B8')); pine(c, x - 80, y + r, 1, '#2F5A4E' if n else '#5EA36A'); pine(c, x + 74, y + r + 20, .8, '#3A6B5A' if n else '#7DBB6E'); c.restore()
    c.drawLine(x, y - r, x, y + r, line('#5E3B2E', 16)); c.drawLine(x - r, y, x + r, y, line('#5E3B2E', 16)); c.drawCircle(x, y, r, line(INK, 8))
    if 400 < s.get('window', (690,))[0] < 1080:
        for i, h in enumerate(('#F2607D', '#FFD25C', '#B9A2DE')):
            q = 120 + i * 80; c.drawLine(q, 300, q, 420, line('#5E7A45', 9)); c.drawCircle(q, 450, 32, fill(h)); c.drawCircle(q, 450, 32, line(INK, 6)); c.drawCircle(q, 450, 10, fill('#FFF6E4'))
        c.drawLine(70, 300, 330, 300, line(INK, 10))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#6B4436' if n else '#B97F56')); c.drawOval(oval(540, 1740, 470, 120), fill('#C9604A')); c.drawOval(oval(540, 1740, 380, 92), line('#FFE3B0', 12)); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))


def cottage(c, x, y, s, wall, roof):
    c.save(); c.translate(x, y); c.scale(s, s); obox(c, -120, -220, 120, 0, 16, wall); ol(c, skia.Path().moveTo(-180, -200).cubicTo(-150, -420, 150, -420, 180, -200).quadTo(0, -160, -180, -200).close(), roof)
    for a, b, r in ((-80, -270, 20), (10, -320, 26), (86, -262, 18)):
        c.drawCircle(a, b, r, fill('#FFFFFF', .85))
    c.drawPath(skia.Path().moveTo(-40, 0).lineTo(-40, -90).cubicTo(-40, -140, 40, -140, 40, -90).lineTo(40, 0).close(), fill('#7A4A35')); c.drawCircle(78, -110, 26, fill('#FFE9A8')); c.drawCircle(78, -110, 26, line(INK, 6)); c.restore()


def town_street(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1400), [(0, '#7FC4E8'), (.7, '#FFD9A8'), (1, '#FFE9C0')])); c.drawPath(smooth([(-60, 1180), (260, 1020), (620, 1120), (1140, 980)]).lineTo(1140, 1500).lineTo(-60, 1500), fill('#9CCB7C'))
    for x, y, k in ((330, 1250, .8), (900, 1230, .9)):
        tree(c, x, y, k, '#7DBB6E')
    cottage(c, 160, 1410, 1.15, '#FFF0D8', '#E5575B'); cottage(c, 620, 1400, .95, '#FFE3C4', '#5B8DEF'); cottage(c, 980, 1410, 1.1, '#FFF0D8', '#F0A03C')
    c.drawRect(box(0, 1400, 1080, FLOOR), fill('#8CC56B')); c.drawLine(0, 1400, 1080, 1400, line(INK, 7)); c.drawRect(box(0, FLOOR, 1080, 1920), fill('#D9B07A')); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))
    for i in range(26):
        c.drawOval(oval(1080 * noise(i, 3), FLOOR + 40 + 300 * noise(i, 4), 34, 15), fill('#C4965E'))


def town_kitchen(c, s):
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#CFE3B0'))
    for i in range(9):
        for j in range(14):
            c.drawPath(smooth([(i * 135 + 60 * (j % 2), j * 115 - 20), (i * 135 + 18 + 60 * (j % 2), j * 115), (i * 135 + 60 * (j % 2), j * 115 + 20), (i * 135 - 18 + 60 * (j % 2), j * 115)], True), fill('#B4D18E'))
    c.save(); c.translate(-140, 60); town_window(c, 680, 480, 150); c.restore()
    for y, a, b in ((620, 40, 320), (620, 770, 1040)):
        obox(c, a, y, b, y + 24, 6, '#8A5A3C', 7)
        for i in range(3):
            x = a + 52 + i * 86; obox(c, x - 32, y - 90, x + 32, y, 14, ('#F0A03C', '#E5575B', '#FFF0D8')[i], 6); obox(c, x - 36, y - 104, x + 36, y - 84, 6, '#7A4A35', 5)
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#C98F5E')); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))
    for i in range(1, 5):                                        # 木地板
        c.drawLine(0, FLOOR + i * 78, 1080, FLOOR + i * 78, line('#A8734A', 6))
        for x in (260 + 150 * (i % 2), 800 + 110 * (i % 2)):
            c.drawLine(x, FLOOR + (i - 1) * 78, x, FLOOR + i * 78, line('#A8734A', 6))


def town_window(c, x, y, r):
    c.drawCircle(x, y, r + 24, fill('#8A5A3C')); c.drawCircle(x, y, r + 24, line(INK, 8)); c.drawCircle(x, y, r, linear((0, y - r), (0, y + r), [(0, '#FFB072'), (1, '#FFE9B0')])); c.drawLine(x, y - r, x, y + r, line('#8A5A3C', 15)); c.drawLine(x - r, y, x + r, y, line('#8A5A3C', 15)); c.drawCircle(x, y, r, line(INK, 8))


def town_road(c, s):
    """下雨的夜里，林间土路。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1400), [(0, '#0F2A33'), (1, '#2F6660')]))
    for i in range(9):
        pine(c, 60 + i * 130, 1330, 1.7 + .8 * noise(i, 8), '#17414A')
    for i in range(7):
        pine(c, -20 + i * 190, 1480, 1.9 + .7 * noise(i, 9), '#1F5450')
    c.drawRect(box(0, 1470, 1080, 1920), linear((0, 1470), (0, 1920), [(0, '#5E4A3C'), (1, '#33271F')])); c.drawLine(0, 1470, 1080, 1470, line(INK, 7))
    for i in range(9):
        c.drawOval(oval(1080 * noise(i, 15), 1560 + 320 * noise(i, 16), 70, 15), fill('#7FA8A8', .5))


def town_pier(c, s):
    """林间湖边的木栈道，月亮和萤火虫。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1200), [(0, '#12324A'), (1, '#3E8A84')])); c.drawCircle(780, 430, 240, radial((780, 430), 240, [(0, '#FFF6D0', .5), (1, '#FFF6D0', 0)])); c.drawCircle(780, 430, 100, fill('#FFF6D0'))
    for i in range(11):
        pine(c, -20 + i * 112, 1150, 1.2 + .8 * noise(i, 18), '#1C4A50')
    c.drawRect(box(0, 1140, 1080, 1500), linear((0, 1140), (0, 1500), [(0, '#4FA39A'), (1, '#1F5560')]))
    for i in range(9):
        c.drawLine(700 + 90 * noise(i, 1), 1170 + i * 26, 840 + 90 * noise(i, 2), 1170 + i * 26, line('#FFF6D0', 7, .55))
    for x, y in ((120, 1330), (330, 1400), (960, 1360)):
        c.drawOval(oval(x, y, 80, 20), fill('#7DBB6E')); c.drawCircle(x + 20, y - 14, 18, fill('#FFB3C4'))
    for i in range(18):
        x, y = 1080 * noise(i, 21), 560 + 620 * noise(i, 22); c.drawCircle(x, y, 26, radial((x, y), 26, [(0, '#FFF08A', .7), (1, '#FFF08A', 0)])); c.drawCircle(x, y, 5, fill('#FFFBD0'))
    c.drawRect(box(0, FLOOR - 20, 1080, 1920), fill('#7A5240')); c.drawLine(0, FLOOR - 20, 1080, FLOOR - 20, line(INK, 8))
    for i in range(1, 5):
        c.drawLine(0, FLOOR - 20 + i * 84, 1080, FLOOR - 20 + i * 84, line('#5A3A2E', 7))


def town_sky(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1600), [(0, '#6FC8EE'), (1, '#FFF3D0')])); c.drawCircle(860, 380, 100, fill('#FFE58A'))
    for y, h, k in ((1480, '#A8D67E', 3), (1620, '#8CC56B', 5)):
        c.drawPath(smooth([(-60, y), (240, y - 110), (560, y + 10), (820, y - 90), (1140, y)]).lineTo(1140, 1960).lineTo(-60, 1960), fill(h))
        for i in range(k):
            tree(c, 100 + i * 960 / k, y + 60, .6, '#6DB56A')


def town_door(c, s):
    """小山坡里的圆门。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1000), [(0, '#8FD8F0'), (1, '#F2FAD9')])); ol(c, smooth([(-200, 1700), (-60, 700), (300, 330), (780, 330), (1140, 700), (1280, 1700)], True), '#8CC56B')
    for i in range(26):
        x, y = 1080 * noise(i, 31), 460 + 1000 * noise(i, 32); c.drawCircle(x, y, 13, fill(('#FFFFFF', '#FFD25C', '#FFB3C4')[i % 3])) if abs(x - 540) > 340 else None
    grass(c, '#A9D67E'); cx, cy, r = 540, 1060, 440; c.drawCircle(cx, cy, r + 30, fill('#C9A27A')); c.drawCircle(cx, cy, r + 30, line(INK, 9)); d = skia.Path().addCircle(cx, cy, r - 30)
    if s.get('open'):
        ol(c, d, '#FFE7A6'); c.drawCircle(cx, cy, r - 40, radial((cx, cy), r - 40, [(0, '#FFFFFF', .8), (1, '#FFFFFF', 0)])); ol(c, smooth([(140, 700), (60, 860), (50, 1260), (140, 1420)], True), '#3E8A6B')
    else:
        ol(c, d, '#3E8A6B'); c.save(); c.clipPath(d, doAntiAlias=True)
        for i in range(1, 8):
            c.drawLine(cx - r + i * 110, 0, cx - r + i * 110, 1920, line('#2F6B54', 7))
        c.restore(); c.drawCircle(cx + 210, cy + 20, 27, fill('#FFD25C')); c.drawCircle(cx + 210, cy + 20, 27, line(INK, 7))
    c.drawRect(box(0, FLOOR, 1080, FLOOR + 6), fill(INK))
    for i in range(3):
        c.drawOval(oval(540, 1580 + i * 110, 230 + i * 60, 38), fill('#D8CBB4')); c.drawOval(oval(540, 1580 + i * 110, 230 + i * 60, 38), line(INK, 7))


# ---------------------------------------------------------------- 夜色都市：其余场景
def city_room(c, s):
    """高层公寓：整面落地窗、沙发灯带。night 决定是夜景还是清晨。"""
    n = s.get('night', True); c.drawRect(box(0, 0, 1080, FLOOR), linear((0, 0), (0, FLOOR), [(0, '#120E30' if n else '#7F8FD0'), (.6, '#3A2266' if n else '#F2A7B4'), (1, '#8A3474' if n else '#FFD9B0')])); skyline(c, 1520, ('#2A1F58', '#33256A') if n else ('#9C86C4', '#B08FC0'), 33, .5 if n else .1, 110)
    for x in (0, 360, 720, 1080):
        c.drawLine(x, 0, x, FLOOR, line('#0C0920' if n else '#4A3F70', 20))
    c.drawRect(box(0, 0, 1080, 130), fill('#0C0920' if n else '#4A3F70')); c.drawLine(0, 136, 1080, 136, line('#49D6FF' if n else '#FFE3C4', 10)); c.drawRect(box(0, 1440, 1080, FLOOR), fill('#1B1440' if n else '#6A5A94')); c.drawLine(0, 1440, 1080, 1440, line('#FF5FA2' if n else '#FFE3C4', 6))
    c.drawRect(box(0, FLOOR, 1080, 1920), linear((0, FLOOR), (0, 1920), [(0, '#3A2A66' if n else '#A98FC0'), (1, '#1B1440' if n else '#7F6AA4')]))
    for i in range(5):
        c.drawPath(poly((i * 260 - 60, FLOOR), (i * 260 + 60, FLOOR), (i * 300 - 40, 1920), (i * 300 - 240, 1920)), fill('#FFB0D8' if n else '#FFFFFF', .10))


def city_street(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1400), [(0, '#140F33'), (.6, '#4A1F6B'), (1, '#D9527A')])); skyline(c, 1400, ('#1E1744', '#271C52'), 61, .7, 130)
    for x, w, h, t in ((40, 300, '#49D6FF', 'BAR'), (390, 300, '#FF5FA2', 'CINEMA'), (740, 300, '#FFC45E', 'JAZZ')):
        c.drawRect(box(x, 1010, x + w, 1410), fill('#120C2C')); c.drawRect(box(x + 26, 1150, x + w - 26, 1410), fill(h, .30))
        for lw, a in ((22, .22), (7, 1)):
            c.drawRRect(rr(x + 18, 1036, x + w - 18, 1122, 16), line(h, lw, a))
        text(c, t, x + w / 2, 1098, font('Montserrat-ExtraBold', 50), fill('#FFFFFF'))
    c.drawRect(box(0, 1400, 1080, FLOOR), fill('#3A2D66')); wet(c)


def city_kitchen(c, s):
    c.drawRect(box(0, 0, 1080, FLOOR), linear((0, 0), (0, FLOOR), [(0, '#1B1A3E'), (1, '#3A3570')])); c.drawRect(box(360, 300, 720, 760), linear((0, 300), (0, 760), [(0, '#33205E'), (1, '#C23A7E')])); c.save(); c.clipRect(box(360, 300, 720, 760)); skyline(c, 820, ('#1E1744', '#271C52'), 71, .7, 70); c.restore(); c.drawRect(box(360, 300, 720, 760), line('#0C0920', 14))
    for x in (30, 760):
        for j in range(2):
            c.drawRRect(rr(x, 330 + j * 230, x + 290, 540 + j * 230, 10), fill('#262452')); c.drawLine(x + 30, 520 + j * 230, x + 260, 520 + j * 230, line('#49D6FF', 6))
    c.drawLine(0, 830, 1080, 830, line('#FFC45E', 9)); c.drawRect(box(0, 830, 1080, 1220), linear((0, 830), (0, 1220), [(0, '#FFC45E', .35), (1, '#FFC45E', 0)])); wet(c)


def city_road(c, s):
    """雨夜跨江大桥。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1400), [(0, '#0E1236'), (1, '#4A2F7A')])); skyline(c, 1360, ('#1A1A48', '#23205A'), 81, .7, 100)
    for x in (200, 880):
        c.drawRect(box(x - 26, 420, x + 26, 1470), fill('#0C0C2A')); c.drawRect(box(x - 60, 520, x + 60, 548), fill('#0C0C2A'))
    for a, b in ((200, -400), (200, 540), (880, 540), (880, 1500)):
        for i in range(9):
            q = a + (b - a) * i / 9; c.drawLine(a, 450 + 0, q, 1330, line('#7F8FE0', 4, .5))
    c.drawRect(box(0, 1330, 1080, 1380), fill('#0C0C2A')); c.drawLine(0, 1330, 1080, 1330, line('#FFC45E', 6)); wet(c, 1470, '#15143A')
    for i in range(5):
        c.drawRRect(rr(i * 260 - 60, 1810, i * 260 + 90, 1830, 6), fill('#E9ECF8', .8))


def city_pier(c, s):
    """屋顶泳池边，对岸是城市灯火。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1200), [(0, '#100C2B'), (.6, '#3E1F6E'), (1, '#E0608A')])); c.drawCircle(800, 420, 100, fill('#FFE9C0')); c.drawCircle(800, 420, 260, radial((800, 420), 260, [(0, '#FFE9C0', .35), (1, '#FFE9C0', 0)])); skyline(c, 1180, ('#1E1744', '#2A1F5C'), 91, .75, 90)
    c.drawRect(box(0, 1180, 1080, 1510), linear((0, 1180), (0, 1510), [(0, '#1C8FB8'), (1, '#49D6FF')]))
    for i in range(16):
        x, y = 1080 * noise(i, 41), 1200 + 290 * noise(i, 42); c.drawLine(x, y, x + 90, y, line('#D9FBFF', 6, .6))
    c.drawRect(box(0, 1500, 1080, 1920), fill('#2A2152')); c.drawLine(0, 1504, 1080, 1504, line('#FFD9E8', 9))
    for i in range(1, 6):
        c.drawLine(0, 1504 + i * 80, 1080, 1504 + i * 80, line('#3A2F6A', 5))


def city_sky(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1800), [(0, '#3A2A7A'), (.5, '#E0608A'), (1, '#FFC98A')])); c.drawCircle(280, 1180, 190, fill('#FFE3A8')); skyline(c, 1900, ('#3A2266', '#4A2C78'), 95, .7, 110)


def city_door(c, s):
    """公寓走廊：灯带、深色大门、门牌。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, FLOOR), [(0, '#1B1A3E'), (1, '#4A3A80')]))
    for x in (120, 960):
        c.drawLine(x, 260, x, 1500, line('#49D6FF', 30, .18)); c.drawLine(x, 260, x, 1500, line('#BFF3FF', 8))
    c.drawRect(box(280, 520, 800, FLOOR), fill('#0C0920')); q = box(330, 570, 750, FLOOR)
    if s.get('open'):
        c.drawRect(q, linear((0, 570), (0, FLOOR), [(0, '#FFC98A'), (1, '#FFF0C9')])); c.drawPath(poly((330, 570), (230, 640), (230, 1640), (330, FLOOR)), fill('#C2447E'))
    else:
        c.drawRect(q, linear((330, 0), (750, 0), [(0, '#C2447E'), (1, '#8E2F78')])); c.drawRect(box(380, 640, 700, 1480), line('#FF8CC0', 6)); c.drawRRect(rr(690, 1010, 712, 1170, 10), fill('#FFD98A'))
    for w, a in ((22, .25), (7, 1)):
        c.drawRRect(rr(450, 400, 630, 484, 16), line('#FFC45E', w, a))
    text(c, '27', 540, 462, font('Montserrat-ExtraBold', 58), fill('#FFE9A8')); wet(c); c.drawRect(box(300, FLOOR + 30, 780, FLOOR + 130), fill('#C2447E', .55))


# ---------------------------------------------------------------- 复古剪纸：其余场景
def paper_room(c, s):
    n = s.get('night', True); a, b, d = ('#1D2F5A', '#27407A', '#EFB43A') if n else ('#EFB43A', '#F6CC66', '#E4572E'); c.drawRect(box(0, 0, 1080, FLOOR), fill(a))
    for i in range(7):
        c.drawRect(box(i * 180, 0, i * 180 + 90, FLOOR), fill(b))
    x, y, w, h = s.get('window', (690, 330, 300, 360)); c.drawRect(box(x - 24, y - 24, x + w + 24, y + h + 24), fill('#F2E3C6')); c.drawRect(box(x, y, x + w, y + h), fill('#174F52' if n else '#7FC4C0')); c.save(); c.clipRect(box(x, y, x + w, y + h)); c.drawCircle(x + w * .6, y + h * .45, 84, fill('#F2E3C6' if n else '#E4572E')); c.drawArc(oval(x + 40, y + h, 150, 120), 180, 180, True, fill('#2E8C84')); c.restore(); c.drawRect(box(x + w / 2 - 8, y, x + w / 2 + 8, y + h), fill('#F2E3C6'))
    if 400 < s.get('window', (690,))[0] < 1080:
        c.drawRect(box(80, 360, 330, 640), fill('#F2E3C6')); c.drawArc(oval(205, 600, 90, 90), 180, 180, True, fill('#E4572E')); c.drawArc(oval(205, 510, 60, 60), 180, 180, True, fill('#2E8C84')); c.drawCircle(205, 420, 28, fill(d if n else '#1D2F5A'))
    c.drawRect(box(0, FLOOR - 50, 1080, FLOOR), fill('#F2E3C6')); c.drawRect(box(0, FLOOR, 1080, 1920), fill('#A93F24' if n else '#1F6F6B')); c.drawOval(oval(540, 1750, 470, 110), fill('#C9482B' if n else '#2E8C84')); c.drawOval(oval(540, 1750, 330, 74), fill('#EFB43A')); grainy(c)


def paper_street(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#F2E3C6')); c.drawCircle(760, 760, 300, fill('#EFB43A')); c.drawCircle(760, 760, 190, fill('#E4572E'))
    for x, y, w, h, k in ((-20, 860, 250, '#1F6F6B', 0), (230, 1000, 210, '#C9482B', 1), (440, 820, 240, '#1D2F5A', 2), (680, 1010, 200, '#2E8C84', 1), (880, 900, 230, '#A93F24', 0)):
        c.drawRect(box(x, y, x + w, 1410), fill(h))
        if k == 1:
            c.drawPath(poly((x, y), (x + w / 2, y - 110), (x + w, y)), fill(dark(h, .2)))
        elif k == 2:
            c.drawArc(oval(x + w / 2, y, w / 2, w / 2), 180, 180, True, fill('#EFB43A'))
        for i in range(2):
            for j in range(3):
                c.drawRect(box(x + 40 + i * (w - 130), y + 60 + j * 120, x + 90 + i * (w - 130), y + 130 + j * 120), fill('#FFE3A0'))
    c.drawRect(box(0, 1400, 1080, FLOOR), fill('#D9C39A')); c.drawRect(box(0, FLOOR, 1080, 1920), fill('#2A2F4A'))
    for i in range(6):
        c.drawPath(poly((i * 220 - 20, 1800), (i * 220 + 110, 1800), (i * 220 + 90, 1828), (i * 220 - 40, 1828)), fill('#F2E3C6'))
    grainy(c)


def paper_kitchen(c, s):
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#2E8C84'))
    for i in range(12):
        for j in range(9):
            if (i + j) % 2:
                c.drawRect(box(i * 90, 760 + j * 90, i * 90 + 90, 850 + j * 90), fill('#F2E3C6'))
    c.drawRect(box(0, 740, 1080, 764), fill('#EFB43A'))
    for x, h in ((90, '#E4572E'), (310, '#EFB43A'), (700, '#1D2F5A'), (900, '#E4572E')):
        c.drawRect(box(x + 36, 560, x + 104, 600), fill('#F2E3C6')); c.drawArc(oval(x + 70, 600, 76, 130), 0, 180, True, fill(h))
    for x in (260, 820):
        c.drawRect(box(x - 5, 0, x + 5, 240), fill('#2A2230')); c.drawArc(oval(x, 320, 110, 110), 180, 180, True, fill('#E4572E'))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#A93F24')); grainy(c)


def paper_road(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#1D2F5A')); c.drawCircle(820, 460, 150, fill('#F2E3C6')); c.drawCircle(760, 430, 130, fill('#1D2F5A'))
    for x, w, y, h in ((120, 420, 760, '#27407A'), (800, 520, 820, '#2E4C8C'), (440, 460, 960, '#1F6F6B')):
        c.drawPath(poly((x - w, 1480), (x, y), (x + w, 1480)), fill(h)); c.drawPath(poly((x - w * .22, y + (1480 - y) * .22), (x, y), (x + w * .22, y + (1480 - y) * .22)), fill('#F2E3C6'))
    c.drawRect(box(0, 1400, 1080, 1470), fill('#EFB43A')); c.drawRect(box(0, 1470, 1080, 1920), fill('#2A2230'))
    for i in range(6):
        c.drawPath(poly((i * 220 - 20, 1800), (i * 220 + 110, 1800), (i * 220 + 90, 1828), (i * 220 - 40, 1828)), fill('#F2E3C6'))
    grainy(c)


def paper_pier(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#1D2F5A'))
    for r, h in ((470, '#27407A'), (340, '#E4572E'), (210, '#F2E3C6')):
        c.drawArc(oval(700, 1140, r, r), 180, 180, True, fill(h))
    for i in range(24):
        c.drawRect(box(1080 * noise(i, 51), 700 * noise(i, 52), 1080 * noise(i, 51) + 9, 700 * noise(i, 52) + 9), fill('#F2E3C6'))
    for j, h in enumerate(('#1F6F6B', '#2E8C84', '#174F52', '#1F6F6B')):
        c.drawRect(box(0, 1140 + j * 100, 1080, 1560), fill(h))
        for i in range(8):
            c.drawArc(oval(i * 160 + 80 * (j % 2), 1142 + j * 100, 80, 40), 0, 180, True, fill(dark(h, .12)))
    c.drawRect(box(0, FLOOR - 20, 1080, 1920), fill('#C9482B'))
    for i in range(7):
        c.drawRect(box(i * 170, FLOOR - 20, i * 170 + 12, 1920), fill('#A93F24'))
    grainy(c)


def paper_sky(c, s):
    c.drawRect(box(0, 0, 1080, 1920), fill('#2E8C84'))
    for i in range(24):
        a = i / 24 * math.tau; b = a + math.tau / 48; c.drawPath(poly((540, 1500), (540 + 2200 * math.cos(a), 1500 + 2200 * SIN(a)), (540 + 2200 * math.cos(b), 1500 + 2200 * SIN(b))), fill('#EFB43A'))
    c.drawCircle(540, 1500, 300, fill('#E4572E')); c.drawPath(poly((0, 1920), (0, 1620), (300, 1500), (560, 1660), (820, 1520), (1080, 1640), (1080, 1920)), fill('#1D2F5A')); grainy(c)


def paper_door(c, s):
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#EFB43A'))
    for i in range(8):
        for j in range(12):
            c.drawPath(poly((i * 150 + 75 * (j % 2), j * 135 - 50), (i * 150 + 50 + 75 * (j % 2), j * 135), (i * 150 + 75 * (j % 2), j * 135 + 50), (i * 150 - 50 + 75 * (j % 2), j * 135)), fill('#F6CC66'))
    for r, h in ((330, '#F2E3C6'), (270, '#1F6F6B')):
        c.drawArc(oval(540, 820, r, r), 180, 180, True, fill(h)); c.drawRect(box(540 - r, 819, 540 + r, FLOOR), fill(h))
    if s.get('open'):
        c.drawArc(oval(540, 820, 215, 215), 180, 180, True, fill('#FFE3A0')); c.drawRect(box(325, 819, 755, FLOOR), fill('#FFE3A0')); c.drawPath(poly((325, 740), (220, 800), (220, 1640), (325, FLOOR)), fill('#E4572E'))
    else:
        c.drawArc(oval(540, 820, 215, 215), 180, 180, True, fill('#F6CC66')); c.drawRect(box(325, 819, 755, FLOOR), fill('#E4572E')); c.drawRect(box(536, 819, 544, FLOOR), fill('#A93F24'))
        for x in (365, 580):
            for y in (890, 1210):
                c.drawRect(box(x, y, x + 135, y + 260), fill('#C9482B'))
        c.drawCircle(715, 1170, 19, fill('#F2E3C6'))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#1D2F5A')); c.drawRect(box(230, FLOOR - 40, 850, FLOOR + 20), fill('#F2E3C6'))
    for x in (110, 970):
        c.drawPath(poly((x - 70, 1420), (x + 70, 1420), (x + 48, FLOOR + 10), (x - 48, FLOOR + 10)), fill('#1D2F5A'))
        for i in range(4):
            c.drawArc(oval(x, 1424 - i * 80, 96 - i * 16, 96 - i * 16), 180, 180, True, fill('#174F52' if i % 2 else '#2E8C84'))
    grainy(c)


NAMES = ('split', 'cafe', 'plain', 'room', 'street', 'kitchen', 'road', 'pier', 'sky', 'door')
WORLDS = {w: {n: globals()[f'{w}_{n}'] for n in NAMES} for w in ('town', 'city', 'paper')}
