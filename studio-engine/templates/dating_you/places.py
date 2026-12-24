"""S13 的场景：粉彩色、深色描边。每个函数画满 1080×1920，地面线在 floor。"""
import math

import skia

from ..scene_kit import box, clamp, dark, fill, font, light, line, linear, mix, noise, oval, poly, radial, rr, smooth, text
from .people import INK, ol

SIN = math.sin
FLOOR = 1560


def obox(c, x, y, x2, y2, r, h, w=8):
    c.drawRRect(rr(x, y, x2, y2, r), fill(h)); c.drawRRect(rr(x, y, x2, y2, r), line(INK, w))


def window(c, x, y, w, h, night=True):
    obox(c, x, y, x + w, y + h, 12, '#FFFFFF'); r = box(x + 18, y + 18, x + w - 18, y + h - 18); c.save(); c.clipRect(r); c.drawRect(r, linear((0, y), (0, y + h), [(0, '#232B5C' if night else '#A5DCF5'), (1, '#4B4B8E' if night else '#FFF0D0')]))
    if night:
        c.drawCircle(x + w * .66, y + h * .34, 40, fill('#FFF0B8'))
        for i in range(12):
            c.drawCircle(x + w * noise(i, 1), y + h * .8 * noise(i, 2), 3.5, fill('#FFFFFF', .8))
    else:
        for i, (a, b, k) in enumerate(((0, .52, '#F2A48E'), (.30, .36, '#B9A2DE'), (.62, .56, '#F6C77E'))):
            c.drawRect(box(x + w * a, y + h * b, x + w * (a + .36), y + h), fill(k)); c.drawRect(box(x + w * a, y + h * b, x + w * (a + .36), y + h), line(INK, 5))
            for m in range(2):
                for n in range(5):
                    c.drawRect(box(x + w * a + 24 + m * 48, y + h * b + 24 + n * 48, x + w * a + 48 + m * 48, y + h * b + 50 + n * 48), fill('#FFF3C4'))
    c.restore(); c.drawLine(x + w / 2, y + 10, x + w / 2, y + h - 10, line(INK, 7)); c.drawLine(x + 10, y + h / 2, x + w - 10, y + h / 2, line(INK, 7)); obox(c, x - 18, y + h - 6, x + w + 18, y + h + 22, 8, '#FFF6E4', 7)


def planks(c, h, y=FLOOR):
    c.drawRect(box(0, y, 1080, 1920), fill(h)); c.drawLine(0, y, 1080, y, line(INK, 8))
    for i in range(-6, 16):
        c.drawLine(540 + (i * 110 - 540) * 1.0, y + 4, 540 + (i * 110 - 540) * 1.5, 1920, line(dark(h, .16), 4))


def split(c, s):
    a, b = s.get('left', '#D9CBF7'), s.get('right', '#1F5560')
    c.clear(0); c.drawRect(box(0, 0, 1080, 1920), fill(a))
    for i in range(24):
        c.drawRect(box(i * 90, 0, i * 90 + 45, 1920), fill('#FFFFFF', .30)); c.drawRect(box(0, i * 90, 1080, i * 90 + 45), fill('#FFFFFF', .30))
    p = poly((600, -10), (1090, -10), (1090, 1930), (480, 1930)); c.drawPath(p, fill(b)); c.save(); c.clipPath(p, doAntiAlias=True)
    for i in range(12):
        for j in range(20):
            x, y = i * 100 + 50 * (j % 2), j * 100; c.drawPath(poly((x, y - 13), (x + 13, y), (x, y + 13), (x - 13, y)), fill(light(b, .14)))
    c.restore(); c.drawLine(600, -10, 480, 1930, line(INK, 26)); c.drawLine(600, -10, 480, 1930, line('#FFFFFF', 12))


def plain(c, s):
    a = s.get('color', '#CDEBDD'); k = s.get('pattern', 'rays'); c.drawRect(box(0, 0, 1080, 1920), fill(a))
    if k == 'rays':
        for i in range(18):
            t = i / 18 * math.tau; c.drawPath(poly((540, 900), (540 + 2000 * math.cos(t), 900 + 2000 * SIN(t)), (540 + 2000 * math.cos(t + .175), 900 + 2000 * SIN(t + .175))), fill('#FFFFFF', .34))
    else:
        for i in range(9):
            for j in range(17):
                x, y = i * 135 + 67 * (j % 2), j * 115
                if k == 'dots':
                    c.drawCircle(x, y, 17, fill('#FFFFFF', .55))
                else:
                    c.drawPath(skia.Path().moveTo(x, y + 20).cubicTo(x - 34, y - 6, x - 14, y - 30, x, y - 10).cubicTo(x + 14, y - 30, x + 34, y - 6, x, y + 20).close(), fill('#FFFFFF', .5))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill(dark(a, .10))); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))


def room(c, s):
    """家里：竖条壁纸、窗、画框。night 决定天色。"""
    w = s.get('color', '#54548F'); n = s.get('night', True); c.drawRect(box(0, 0, 1080, FLOOR), fill(w))
    for i in range(0, 14, 2):
        c.drawRect(box(i * 80, 0, i * 80 + 80, FLOOR), fill('#FFFFFF', .07 if n else .30))
    planks(c, s.get('floor', '#8A6656' if n else '#DDAE7C')); window(c, *s.get('window', (690, 330, 300, 360)), n)
    if 400 < s.get('window', (690,))[0] < 1080:      # 窗在右边时左边挂一幅画
        obox(c, 90, 380, 310, 600, 10, '#FFF6E4'); c.drawPath(smooth([(120, 560), (170, 480), (215, 530), (250, 470), (286, 560)]), line('#4C7A5E', 13)); c.drawCircle(240, 436, 20, fill('#F2B93B'))
    c.drawRect(box(0, FLOOR - 40, 1080, FLOOR), fill('#FFF6E4' if not n else '#7A78B4')); c.drawLine(0, FLOOR - 40, 1080, FLOOR - 40, line(INK, 6)); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))


def cafe(c, s):
    """露台咖啡馆：条纹雨棚、店招、吊灯。"""
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#F9DCC0')); obox(c, 60, 470, 560, 1180, 14, '#FFFFFF'); r = box(82, 492, 538, 1158); c.drawRect(r, linear((0, 490), (0, 1160), [(0, '#B9E4F0'), (1, '#FFF3DC')]))
    c.save(); c.clipRect(r)
    for x, y, h in ((130, 900, '#8FC79A'), (260, 960, '#A9D8A4'), (420, 880, '#7DBB92'), (520, 960, '#A9D8A4')):
        c.drawLine(x, y, x, 1200, line('#7A5A48', 22)); c.drawCircle(x, y, 90, fill(h)); c.drawCircle(x, y, 90, line(INK, 6))
    c.restore(); c.drawLine(310, 480, 310, 1170, line(INK, 8))
    obox(c, 650, 480, 1010, 850, 14, '#38504C')
    text(c, 'TODAY', 830, 556, font('Montserrat-ExtraBold', 44), fill('#FFE08A'))
    for i, a in enumerate(('flat white', 'oat mocha', 'cortado', 'chai')):
        text(c, a, 690, 624 + i * 56, font('Montserrat-ExtraBold', 33), fill('#FFFFFF'), 'left'); c.drawLine(930, 614 + i * 56, 970, 614 + i * 56, line('#FFE08A', 6))
    for i in range(-1, 10):                          # 雨棚
        x = i * 126; p = skia.Path().moveTo(x, 150).lineTo(x + 126, 150).lineTo(x + 126, 350).cubicTo(x + 126, 440, x, 440, x, 350).close(); ol(c, p, '#2FA39A' if i % 2 else '#FFF6E4', 7)
    c.drawRect(box(0, 0, 1080, 152), fill('#E8B48A')); c.drawLine(0, 152, 1080, 152, line(INK, 8))
    planks(c, '#C98F6B')
    obox(c, 930, 1290, 1060, FLOOR + 8, 14, '#E8705F')
    for a in (-52, -20, 12, 46):
        c.save(); c.translate(995, 1290); c.rotate(a); c.drawOval(oval(0, -86, 28, 88), fill('#5FAE7A')); c.drawOval(oval(0, -86, 28, 88), line(INK, 6)); c.restore()


def street(c, s):
    """黄昏的街：连排小楼和行道树。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 100), (0, 1300), [(0, '#8E7CC3'), (.5, '#F59A8B'), (1, '#FFD9A0')])); c.drawCircle(770, 900, 120, fill('#FFF0C0', .9))
    for i, (x, y, w, h) in enumerate(((-20, 820, 300, '#B5576A'), (280, 940, 240, '#E0A15E'), (520, 860, 280, '#7A6BB0'), (800, 960, 300, '#C9705C'))):
        obox(c, x, y, x + w, 1400, 6, h); c.drawRect(box(x - 10, y - 24, x + w + 10, y + 8), fill(light(h, .25))); c.drawRect(box(x - 10, y - 24, x + w + 10, y + 8), line(INK, 6))
        for a in range(2):
            for b in range(3):
                obox(c, x + 36 + a * (w - 130), y + 50 + b * 130, x + 94 + a * (w - 130), y + 134 + b * 130, 6, '#FFE9A8', 5)
    obox(c, 60, 1170, 200, 1400, 8, '#2FA39A'); c.drawCircle(176, 1290, 8, fill('#FFD25C'))
    for x in (500, 1010):
        c.drawLine(x, 1130, x, 1400, line(INK, 34)); c.drawLine(x, 1130, x, 1400, line('#7A5A48', 20)); c.drawCircle(x, 1070, 104, fill('#F2B93B')); c.drawCircle(x, 1070, 104, line(INK, 7)); c.drawCircle(x - 30, 1040, 32, fill('#FFDF8A'))
    c.drawRect(box(0, 1400, 1080, FLOOR), fill('#D8CBD8')); c.drawLine(0, 1400, 1080, 1400, line(INK, 7)); c.drawRect(box(0, FLOOR, 1080, 1920), fill('#5A5470')); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))
    for i in range(5):
        c.drawRRect(rr(i * 250 - 40, 1800, i * 250 + 100, 1818, 6), fill('#FFF3C4'))


def kitchen(c, s):
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#FFE9B8'))
    for i in range(12):
        for j in range(5):
            c.drawRRect(rr(i * 96 + 4, 780 + j * 80, i * 96 + 92, 852 + j * 80, 8), fill('#FFFFFF', .62))
    window(c, 390, 330, 300, 300, True)
    for y, xs in ((470, (60, 330)), (470, (750, 1030))):
        obox(c, xs[0], y, xs[1], y + 24, 6, '#C98F6B', 7)
        for i in range(3):
            obox(c, xs[0] + 18 + i * 84, y - 84, xs[0] + 78 + i * 84, y, 12, ('#E8705F', '#7FC7B4', '#F2B93B')[i], 6)
    for x in (120, 950):
        c.drawLine(x, 0, x, 250, line(INK, 6)); ol(c, poly((x - 66, 300), (x - 34, 240), (x + 34, 240), (x + 66, 300)), '#E8705F', 7); c.drawCircle(x, 306, 17, fill('#FFF3C4'))
    planks(c, '#D9C7E8')


def counter(c):
    obox(c, -20, 1200, 1100, 1244, 6, '#FFF6E4'); obox(c, -20, 1244, 1100, FLOOR + 20, 0, '#5E93A8')
    for i in range(4):
        obox(c, 24 + i * 266, 1276, 262 + i * 266, FLOOR - 16, 12, '#74A9BD', 6); c.drawCircle(222 + i * 266, 1326, 10, fill('#FFD25C'))


def road(c, s):
    """雨夜公路。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1300), [(0, '#101A38'), (1, '#2F3D6E')])); c.drawPath(smooth([(-60, 1240), (160, 1090), (380, 1180), (620, 1040), (860, 1160), (1140, 1060)]).lineTo(1140, 1500).lineTo(-60, 1500), fill('#1C2850'))
    for i in range(16):
        c.drawCircle(1080 * noise(i, 1), 1190 + 60 * noise(i, 2), 5, fill('#FFD98A', .8))
    for x in range(40, 1100, 250):
        obox(c, x, 1330, x + 30, 1480, 4, '#8E9BC0', 6)
    obox(c, -20, 1330, 1100, 1384, 10, '#B4BEDC', 7); c.drawRect(box(0, 1470, 1080, 1920), linear((0, 1470), (0, 1920), [(0, '#3C4468'), (1, '#1E2440')])); c.drawLine(0, 1470, 1080, 1470, line(INK, 7))
    for i in range(5):
        c.drawRRect(rr(i * 260 - 60, 1810, i * 260 + 90, 1830, 6), fill('#E9ECF8', .8))


def pier(c, s):
    """海边栈桥：月亮、海面倒影、灯串。"""
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1200), [(0, '#1E1A4A'), (.7, '#5B4A94'), (1, '#C77BA0')])); c.drawCircle(800, 420, 210, radial((800, 420), 210, [(0, '#FFF0B8', .5), (1, '#FFF0B8', 0)])); c.drawCircle(800, 420, 88, fill('#FFF0B8')); c.drawCircle(776, 400, 15, fill('#EAD494')); c.drawCircle(826, 446, 21, fill('#EAD494'))
    c.drawRect(box(0, 1130, 1080, 1500), linear((0, 1130), (0, 1500), [(0, '#4A3F88'), (1, '#28245A')])); c.drawLine(0, 1130, 1080, 1130, line(INK, 6))
    for i in range(18):
        w = 30 + 90 * noise(i, 3); x = 800 + (noise(i, 4) - .5) * 260; y = 1150 + i * 18; c.drawLine(x - w / 2, y, x + w / 2, y, line('#FFE9B0', 6, .55))
    p = poly((60, 1130), (60, 980), (90, 940), (120, 980), (120, 1130)); ol(c, p, '#F5E4DC', 6); c.drawRect(box(62, 1030, 118, 1066), fill('#E8705F'))
    for x in (30, 290, 550, 810, 1070):
        obox(c, x - 14, 1290, x + 14, FLOOR, 4, '#7A5A6E', 6)
    obox(c, -20, 1270, 1100, 1304, 10, '#9A7488', 7); planks(c, '#8A6078')


def sky(c, s):
    c.drawRect(box(0, 0, 1080, 1920), linear((0, 0), (0, 1920), [(0, '#5FB4E8'), (1, '#FFE3D0')])); c.drawCircle(200, 420, 96, fill('#FFF0B0')); c.drawPath(smooth([(-60, 1700), (200, 1560), (460, 1650), (740, 1530), (1140, 1660)]).lineTo(1140, 1960).lineTo(-60, 1960), fill('#8FC79A'))


def door(c, s):
    """家门口：蓝色砖墙、拱形门、台阶、花盆。open 0–1 开门。"""
    c.drawRect(box(0, 0, 1080, FLOOR), fill('#A9C9DD'))
    for j in range(20):
        for i in range(8):
            x = i * 160 - 80 * (j % 2); c.drawRRect(rr(x + 5, j * 80 + 5, x + 155, j * 80 + 75, 8), fill('#FFFFFF', .13 + .14 * noise(i, j)))
    c.drawRect(box(0, FLOOR, 1080, 1920), fill('#9FCB8E')); c.drawLine(0, FLOOR, 1080, FLOOR, line(INK, 8))
    p = skia.Path().moveTo(290, 1500).lineTo(290, 760).cubicTo(290, 520, 790, 520, 790, 760).lineTo(790, 1500).close(); ol(c, p, '#FFF6E4', 9)
    q = skia.Path().moveTo(330, 1500).lineTo(330, 780).cubicTo(330, 570, 750, 570, 750, 780).lineTo(750, 1500).close()
    if s.get('open'):
        ol(c, q, '#FFE7A6', 8); c.save(); c.clipPath(q, doAntiAlias=True); c.drawCircle(540, 900, 420, radial((540, 900), 420, [(0, '#FFFFFF', .8), (1, '#FFFFFF', 0)])); c.restore(); ol(c, poly((330, 1500), (330, 700), (236, 760), (236, 1540)), '#C9503E', 8); c.drawCircle(262, 1140, 13, fill('#FFD25C'))
    else:
        ol(c, q, '#D9604C', 8); c.drawLine(540, 620, 540, 1500, line(dark('#D9604C', .22), 6))
        for x in (376, 580):
            for y in (820, 1170):
                obox(c, x, y, x + 124, y + 280, 14, '#E57A64', 6)
        c.drawCircle(712, 1140, 17, fill('#FFD25C')); c.drawCircle(712, 1140, 17, line(INK, 6))
    obox(c, 240, 1490, 840, 1540, 8, '#E9DCE4'); obox(c, 180, 1536, 900, 1590, 8, '#D6C6D2'); obox(c, 460, 440, 620, 508, 12, '#2B4A5E'); text(c, '27', 540, 492, font('Montserrat-ExtraBold', 50), fill('#FFE08A'))
    for x in (110, 970):
        obox(c, x - 66, 1430, x + 66, 1560, 14, '#8E6BB0')
        for i in range(7):
            a = -1.2 + i * .4; c.drawLine(x, 1430, x + 100 * SIN(a), 1430 - 120 * math.cos(a), line('#4E9A68', 10)); c.drawCircle(x + 100 * SIN(a), 1430 - 120 * math.cos(a), 25, fill('#FFB3C1' if i % 2 else '#FFFFFF')); c.drawCircle(x + 100 * SIN(a), 1430 - 120 * math.cos(a), 25, line(INK, 5)); c.drawCircle(x + 100 * SIN(a), 1430 - 120 * math.cos(a), 8, fill('#FFD25C'))


PLACES = dict(split=split, plain=plain, room=room, cafe=cafe, street=street, kitchen=kitchen, road=road, pier=pier, sky=sky, door=door)
