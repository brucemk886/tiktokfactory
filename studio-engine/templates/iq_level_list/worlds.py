"""S22 的场景，画在 1080×760 的窗口里，地面 y=655。scene(c, W, name, t, s)：W 是配色，s 是镜头的 scene 参数。
每个场景分两层：back 在人后面（静止的部分只画一次），front 在人前面（书桌、被子、观众席）。"""
import math

import skia

from ..scene_kit import dark, fill, font, light, line, linear, mix, noise, oval, poly, radial, rr, smooth, text

VW, VH, FLOOR = 1080, 760, 655
SIN, COS = math.sin, math.cos
R = skia.Rect.MakeLTRB
WORLDS = {
    'city': dict(wall='#4A3784', wall2='#2C2058', floor='#231848', wood='#7A4A2C', wood2='#54301C', sky=('#152060', '#5B6BD0'), glow='#FFD37A', gold='#FFC83D', rim='#F2C9A0', accent='#3FE0C5', cloth='#8E4BD0', cork='#C98544', view='city', wallkind='plain'),
    'cabin': dict(wall='#8A5532', wall2='#5C341E', floor='#4A2A18', wood='#C27B3E', wood2='#8A5228', sky=('#1F5C7A', '#A9DCE4'), glow='#FFE0A0', gold='#FFD24A', rim='#FFE7C2', accent='#FF7A4D', cloth='#2F8F6E', cork='#D9A45E', view='snow', wallkind='planks'),
    'station': dict(wall='#27586B', wall2='#143340', floor='#0F2731', wood='#7F98A6', wood2='#4F6A78', sky=('#080B22', '#2A2E6E'), glow='#8CF4FF', gold='#FFD84D', rim='#BFEFFF', accent='#FF6B8A', cloth='#4C7DFF', cork='#4E7C8A', view='space', wallkind='panels'),
    'dusk': dict(wall='#C14F7C', wall2='#7E2C63', floor='#5C2050', wood='#F0A04B', wood2='#B9642E', sky=('#FF8A5C', '#FFE08A'), glow='#FFF0B0', gold='#FFE14D', rim='#FFE3EE', accent='#42E0D0', cloth='#5B4BD8', cork='#E8A45C', view='hills', wallkind='dots'),
}
LEVELS = ('#1573C8', '#4E9A1E', '#D9861A', '#8A3FC4', '#C93240', '#158F8A', '#C2408E', '#3F58D6', '#A8761C', '#2C8C55')


def view(c, W, x0, y0, x1, y1, t, seed=0):
    """窗外。"""
    c.save(); c.clipRect(R(x0, y0, x1, y1), True); w, h = x1 - x0, y1 - y0; p = linear((0, y0), (0, y1), [(0, W['sky'][0]), (1, W['sky'][1])]); c.drawRect(R(x0, y0, x1, y1), p); v = W['view']
    if v == 'city':
        c.drawCircle(x0 + w * .78, y0 + h * .24, h * .10, fill('#FFF3D0'))
        for i in range(24): c.drawCircle(x0 + w * noise(i, 3), y0 + h * .5 * noise(i, 5), 1.6, fill('#FFFFFF', .35 + .5 * abs(SIN(t * 1.3 + i))))
        for i in range(int(w / 38) + 1):
            bh = h * (.24 + .38 * noise(i, 7 + seed)); bx = x0 + i * 38; c.drawRect(R(bx, y1 - bh, bx + 36, y1), fill('#16194A'))
            for a in range(2):
                for b in range(int(bh / 22)):
                    if noise(i * 9 + a, b + 2) > .45: c.drawRect(R(bx + 7 + a * 14, y1 - bh + 8 + b * 22, bx + 15 + a * 14, y1 - bh + 19 + b * 22), fill('#FFD37A', .9 if noise(i + a, b) > .2 else .4))
    elif v == 'snow':
        for i in range(int(w / 52) + 2):
            x = x0 + i * 52 - 16; hh = h * (.36 + .22 * noise(i, 2))
            for j in range(3): c.drawPath(poly((x, y1 - hh + j * hh * .22), (x - 20 - j * 9, y1 - hh * .62 + j * hh * .26), (x + 20 + j * 9, y1 - hh * .62 + j * hh * .26)), fill('#1F5A54' if i % 2 else '#2A6E62'))
        c.drawOval(oval(x0 + w / 2, y1 + 4, w * .7, h * .16), fill('#F4FBFF'))
        for i in range(int(w / 9)): c.drawCircle(x0 + (w * noise(i, 4) + 14 * SIN(t + i)) % w, y0 + (h * noise(i, 6) + t * (26 + 30 * noise(i, 8))) % h, 2.4 + 2 * noise(i, 9), fill('#FFFFFF', .9))
    elif v == 'space':
        for i in range(int(w / 6)): c.drawCircle(x0 + (w * noise(i, 3) - t * (3 + 5 * noise(i, 4))) % w, y0 + h * noise(i, 5), 1 + 2 * noise(i, 6) ** 2, fill('#FFFFFF', .5 + .5 * noise(i, 7)))
        x, y, r = x0 + w * .66, y0 + h * .62, min(w, h) * .30; c.drawCircle(x, y, r, linear((x - r, y - r), (x + r, y + r), [(0, '#FFB36B'), (1, '#B1407E')])); c.save(); c.translate(x, y); c.rotate(-18); c.drawOval(oval(0, 0, r * 1.7, r * .32), line('#FFE3B8', 7, .85)); c.clipRect(R(-r * 2, -r * 2, r * 2, 0), True); c.drawCircle(0, 0, r - 3, fill('#EE8A6C')); c.restore()
    else:
        c.drawCircle(x0 + w * .5, y0 + h * .56, min(w, h) * .26, fill('#FFFBE0'))
        for j, h_ in enumerate(('#E8637A', '#B0416F', '#6E2A5E')): c.drawPath(smooth([(x, y1 - h * (.42 - j * .12) - 22 * SIN(x / 70 + j * 2)) for x in range(int(x0) - 40, int(x1) + 80, 30)]).lineTo(x1 + 60, y1 + 5).lineTo(x0 - 60, y1 + 5).close(), fill(h_))
        for i in range(3): bx = x0 + (w * (.2 + .3 * i) + t * 16) % (w + 40) - 20; by = y0 + h * (.16 + .1 * i); q = 7 * SIN(t * 7 + i); c.drawPath(skia.Path().moveTo(bx - 14, by - q).lineTo(bx, by).lineTo(bx + 14, by - q), line('#7E2C63', 4))
    c.restore()


def window(c, W, x, y, w, h, t, seed=0, panes=2):
    if W['view'] == 'space':
        c.save(); q = skia.Path().addRRect(rr(x - w / 2, y - h / 2, x + w / 2, y + h / 2, min(w, h) * .42)); c.drawPath(q, line(W['wood2'], 30)); c.clipPath(q, True); view(c, W, x - w / 2, y - h / 2, x + w / 2, y + h / 2, t, seed); c.restore(); c.drawPath(q, line(W['wood'], 14)); return
    view(c, W, x - w / 2, y - h / 2, x + w / 2, y + h / 2, t, seed); f = line(W['wood'], 13); c.drawRect(R(x - w / 2, y - h / 2, x + w / 2, y + h / 2), f); g = line(W['wood'], 8)
    for i in range(1, panes): c.drawLine(x - w / 2 + w * i / panes, y - h / 2, x - w / 2 + w * i / panes, y + h / 2, g)
    c.drawLine(x - w / 2, y, x + w / 2, y, g); c.drawRRect(rr(x - w / 2 - 22, y + h / 2 + 4, x + w / 2 + 22, y + h / 2 + 24, 6), fill(W['wood']))


def walls(c, W, floor=True):
    c.drawRect(R(0, 0, VW, VH), radial((VW / 2, 300), 780, [(0, light(W['wall'], .06)), (1, W['wall2'])])); k = W['wallkind']
    if k == 'planks':
        for i in range(9): c.drawLine(0, 40 + i * 76, VW, 40 + i * 76, line(W['wall2'], 5, .7)); [c.drawLine(x, 40 + i * 76, x, 116 + i * 76, line(W['wall2'], 4, .5)) for x in (180 + 300 * (i % 2), 700 + 170 * (i % 3))]
    elif k == 'panels':
        for i in range(6): c.drawRRect(rr(i * 184 - 6, 24, i * 184 + 168, 560, 18), line(light(W['wall'], .10), 4, .6)); [c.drawCircle(i * 184 + q, v, 4, fill(light(W['wall'], .3), .7)) for q in (12, 150) for v in (44, 540)]
    elif k == 'dots':
        for i in range(14):
            for j in range(9): c.drawCircle(i * 84 + 42 * (j % 2), 30 + j * 72, 8, fill('#FFFFFF', .09))
    if floor:
        c.drawRect(R(0, FLOOR - 24, VW, VH), linear((0, FLOOR - 24), (0, VH), [(0, light(W['floor'], .12)), (1, W['floor'])])); c.drawRect(R(0, FLOOR - 40, VW, FLOOR - 24), fill(dark(W['wall2'], .12)))


def pool(c, h, x, y, r, a): c.drawCircle(x, y, r, radial((x, y), r, [(0, h, a), (.5, h, a * .35), (1, h, 0)]))


def lamp(c, W, x, y, t, tall=0):
    """台灯；tall 是落地灯杆的长度。"""
    pool(c, W['glow'], x, y - 60, 300, .42 + .02 * SIN(t * 3)); c.drawLine(x, y - 50, x, y + tall, line(W['wood2'], 9)); c.drawRRect(rr(x - 34, y + tall - 8, x + 34, y + tall, 4), fill(W['wood2'])); c.drawPath(poly((x - 28, y - 110), (x + 28, y - 110), (x + 50, y - 46), (x - 50, y - 46)), fill(W['glow']))


def clock(c, W, x, y, t, r=44):
    c.drawCircle(x, y, r, fill('#FFF8EA')); c.drawCircle(x, y, r, line(W['wood2'], 8)); [c.drawLine(x, y, x + n * SIN(a), y - n * COS(a), line('#2A2138', 5)) for n, a in ((r * .62, t * 1.7), (r * .42, 2 + t * .14))]


def shelf(c, W, x, y, w, rows=4):
    h = rows * 112; c.drawRect(R(x, y, x + w, y + h), fill(dark(W['wood2'], .35))); cols = (W['accent'], '#F2C14E', '#E4572E', '#4C8DD9', '#F4EAD5', '#7BC47F', '#B074D6')
    for j in range(rows):
        q = x + 10; i = 0
        while q < x + w - 26:
            n = 15 + 13 * noise(i, j + 3); hh = 66 + 28 * noise(i, j + 11)
            if noise(i, j + 20) > .12: c.drawRRect(rr(q, y + (j + 1) * 112 - 10 - hh, q + n, y + (j + 1) * 112 - 10, 3), fill(cols[int(noise(i, j + 7) * 7) % 7])); c.drawRect(R(q + 2, y + (j + 1) * 112 - hh + 4, q + n - 2, y + (j + 1) * 112 - hh + 10), fill('#FFFFFF', .35))
            q += n + 3; i += 1
        c.drawRect(R(x - 6, y + (j + 1) * 112 - 10, x + w + 6, y + (j + 1) * 112 + 4), fill(W['wood']))
    c.drawRect(R(x - 6, y - 8, x + w + 6, y + h), line(W['wood'], 10))


def poster(c, W, x, y, w, h, seed):
    c.drawRect(R(x, y, x + w, y + h), fill(mix(W['cloth'], '#FFFFFF', .2))); c.drawRect(R(x, y, x + w, y + h), line(W['wood'], 7)); c.drawCircle(x + w * .6, y + h * .35, w * .17, fill(W['gold'])); c.drawPath(poly((x + 6, y + h - 6), (x + w * .4, y + h * .45), (x + w * .65, y + h * .75), (x + w * .8, y + h * .6), (x + w - 6, y + h - 6)), fill(dark(W['cloth'], .3)))


# ---------- 场景 ----------
def bedroom(c, W, t, s, layer):
    if layer == 'static': walls(c, W); poster(c, W, 690, 120, 120, 150, 1); poster(c, W, 840, 90, 150, 110, 2)
    elif layer == 'live': window(c, W, 380, 215, 330, 250, t); lamp(c, W, 985, 505, t); c.drawRRect(rr(920, 505, 1050, 655, 10), fill(W['wood'])); c.drawLine(935, 575, 1035, 575, line(W['wood2'], 6)); c.drawCircle(985, 595, 7, fill(W['gold'])); c.drawRRect(rr(40, 330, 92, 662, 18), fill(W['wood'])); c.drawRRect(rr(80, 500, 880, 640, 26), fill(W['wood2'])); c.drawRRect(rr(80, 460, 880, 560, 34), fill('#F6EEF8')); c.drawRRect(rr(104, 392, 330, 500, 44), fill('#FFFFFF')); c.drawRRect(rr(104, 392, 330, 500, 44), line('#D8CCE8', 5))
    else:                                                        # 被子盖在人身上
        q = 5 * SIN(t * 1.7); p = skia.Path().moveTo(262, 640).lineTo(256, 520).cubicTo(330, 440 - q, 520, 448 + q, 640, 470).cubicTo(760, 480, 880, 470, 892, 540).lineTo(892, 640).close(); c.drawPath(p, fill(W['cloth'])); c.save(); c.clipPath(p, True); [c.drawLine(x, 430, x - 90, 660, line(light(W['cloth'], .16), 20)) for x in range(320, 1080, 96)]; c.drawPath(skia.Path().moveTo(256, 520).cubicTo(330, 440 - q, 520, 448 + q, 640, 470), line('#FFFFFF', 34)); c.restore(); c.drawRRect(rr(866, 430, 906, 662, 16), fill(W['wood']))


def study(c, W, t, s, layer):
    if layer == 'static': walls(c, W); shelf(c, W, 800, 92, 236, 5); poster(c, W, 560, 110, 130, 100, 3)
    elif layer == 'live': window(c, W, 260, 230, 380, 280, t); clock(c, W, 740, 150, t, 38)
    else: desk(c, W, t, 250, 780, s.get('items', True))


def desk(c, W, t, x0, x1, items=True):
    y = 500; c.drawRRect(rr(x0, y, x1, y + 26, 8), fill(W['wood'])); c.drawRect(R(x0 + 24, y + 26, x1 - 24, y + 160), fill(W['wood2'])); c.drawRect(R(x0 + 24, y + 26, x1 - 24, y + 40), fill('#000000', .22)); c.drawRRect(rr(x1 - 170, y + 52, x1 - 46, y + 96, 6), line(W['wood'], 5)); c.drawCircle(x1 - 108, y + 74, 6, fill(W['gold']))
    if items: lamp(c, W, x1 - 66, y, t); [c.drawRRect(rr(x0 + 26 + i * 5, y - 22 - i * 20, x0 + 126 - i * 4, y - 4 - i * 20, 4), fill(h)) for i, h in enumerate((W['accent'], '#F4EAD5', W['cloth']))]


def canteen(c, W, t, s, layer):
    if layer == 'static': walls(c, W); [c.drawLine(x, 0, x, 90, line('#1A1226', 5)) for x in (250, 540, 830)]
    elif layer == 'live':
        window(c, W, 540, 235, 760, 230, t, 2, 4)
        for x in (250, 540, 830): pool(c, W['glow'], x, 130, 190, .40); c.drawPath(poly((x - 20, 86), (x + 20, 86), (x + 58, 130), (x - 58, 130)), fill(W['accent']))
    else:
        c.drawRRect(rr(130, 520, 950, 548, 12), fill(W['wood'])); [c.drawRect(R(x, 548, x + 26, 680), fill(W['wood2'])) for x in (220, 834)]
        for x in (330, 750): c.drawOval(oval(x, 516, 74, 12), fill('#FFFFFF')); c.drawPath(skia.Path().moveTo(x - 42, 512).cubicTo(x - 40, 470, x + 40, 470, x + 42, 512).close(), fill(W['gold'])); c.drawCircle(x - 12, 488, 10, fill('#E4572E')); c.drawCircle(x + 14, 492, 9, fill('#6BBF59'))
        c.drawRRect(rr(520, 450, 562, 520, 8), fill(W['accent'])); c.drawLine(548, 450, 560, 418, line('#FFFFFF', 6))


def street(c, W, t, s, layer):
    if layer == 'static':
        c.drawRect(R(0, 0, VW, VH), linear((0, 0), (0, 620), [(0, W['sky'][0]), (1, W['sky'][1])]))
    elif layer == 'live':
        view(c, W, 0, 0, VW, 560, t, 5)
        for i in range(5):
            x = -60 + i * 250; h = 250 + 110 * noise(i, 3); m = mix(W['wall'], W['wall2'], noise(i, 5)); c.drawRect(R(x, 610 - h, x + 220, 640), fill(m)); c.drawPath(poly((x - 14, 612 - h), (x + 110, 530 - h), (x + 234, 612 - h)) if W['view'] in ('snow', 'hills') else poly((x - 6, 616 - h), (x - 6, 596 - h), (x + 226, 596 - h), (x + 226, 616 - h)), fill(W['wood2']))
            for a in range(2):
                for b in range(2): on = noise(i * 3 + a, b + 9) > .3; c.drawRRect(rr(x + 36 + a * 92, 646 - h + b * 104, x + 92 + a * 92, 712 - h + b * 104, 6), fill(W['glow'] if on else dark(W['wall2'], .3)))
        c.drawRect(R(0, 612, VW, VH), linear((0, 612), (0, VH), [(0, light(W['floor'], .16)), (1, W['floor'])])); c.drawRect(R(0, 612, VW, 622), fill(light(W['floor'], .3)))
    else:
        for x in (110, 980): c.drawLine(x, 700, x, 300, line('#17112A', 13)); pool(c, W['glow'], x, 290, 230, .50); c.drawCircle(x, 286, 26, fill(W['glow']))


def stage(c, W, t, s, layer):
    if layer == 'static': walls(c, W)
    elif layer == 'live':
        x = s.get('x', 540); q = 8 * SIN(t * .8); p = linear((0, 0), (0, FLOOR), [(0, W['glow'], .60), (1, W['glow'], .10)]); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9)); c.drawPath(poly((x - 60 + q, -20), (x + 60 + q, -20), (x + 250, FLOOR + 20), (x - 250, FLOOR + 20)), p); c.drawOval(oval(x, FLOOR + 14, 260, 34), fill(W['glow'], .34))


def cinema(c, W, t, s, layer):
    if layer == 'static': c.drawRect(R(0, 0, VW, VH), linear((0, 0), (0, VH), [(0, dark(W['wall2'], .25)), (1, dark(W['floor'], .3))])); [c.drawPath(skia.Path().moveTo(x, 0).cubicTo(x + 16, 200, x - 10, 420, x + 6, 620).lineTo(x + 40, 620).lineTo(x + 40, 0).close(), fill(W['cloth'], .55)) for x in (0, 44, 88, 960, 1004, 1048)]
    elif layer == 'live': pool(c, '#FFFFFF', 540, 270, 620, .20 + .02 * SIN(t * 13)); c.drawRRect(rr(150, 44, 930, 490, 10), fill('#F7F2E6')); c.drawRRect(rr(150, 44, 930, 490, 10), line('#17112A', 12))
    else:
        for j in range(2):
            for i in range(8):
                x = 60 + i * 140 - 60 * j; y = 632 + j * 66; c.drawRRect(rr(x - 60, y - 10, x + 60, y + 120, 18), fill(mix(W['accent'], '#000000', .45 + .2 * j))); c.drawCircle(x, y - 26 + 2 * SIN(t * 2 + i * 3), 34, fill('#0E0A18')); c.drawArc(oval(x, y - 26 + 2 * SIN(t * 2 + i * 3), 34, 34), 200, 140, False, line(W['rim'], 3, .7))


def classroom(c, W, t, s, layer):
    if layer == 'static': walls(c, W)
    elif layer == 'live':
        for x in (140, 410): window(c, W, x, 210, 210, 290, t, x)
        c.drawRRect(rr(580, 80, 1010, 370, 10), fill(mix('#1F5C4A', W['wall2'], .2))); c.drawRRect(rr(580, 80, 1010, 370, 10), line(W['wood'], 14)); p = linear((0, 100), (0, 640), [(0, W['glow'], .30), (1, W['glow'], 0)]); [c.drawPath(poly((x - 90, 90), (x + 90, 90), (x + 330, 650), (x + 90, 650)), p) for x in (140, 410)]
    else:
        for x in (190, 540, 890): c.drawRRect(rr(x - 130, 560, x + 130, 582, 8), fill(W['wood'])); [c.drawLine(x + d, 582, x + d * 1.1, 740, line(W['wood2'], 12)) for d in (-104, 104)]


def office(c, W, t, s, layer):
    if layer == 'static': walls(c, W)
    elif layer == 'live': window(c, W, 540, 235, 860, 330, t, 8, 4)
    else: desk(c, W, t, 250, 830)


def grid(c, W, t, s, layer):
    """蓝图网格：讲道理的地方。"""
    if layer == 'static':
        b = mix(W['sky'][0] if W['view'] in ('city', 'space', 'snow') else W['cloth'], '#0A1230', .45); c.drawRect(R(0, 0, VW, VH), radial((540, 360), 700, [(0, light(b, .13)), (1, dark(b, .25))]))
        for i in range(0, VW, 54): c.drawLine(i, 0, i, VH, line('#FFFFFF', 2, .07))
        for i in range(0, VH, 54): c.drawLine(0, i, VW, i, line('#FFFFFF', 2, .07))
    elif layer == 'live': y = (t * 90) % 1000 - 100; c.drawRect(R(0, y - 60, VW, y), linear((0, y - 60), (0, y), [(0, W['glow'], 0), (1, W['glow'], .07)]))


def vortex(c, W, t, s, layer):
    if layer == 'static': c.drawRect(R(0, 0, VW, VH), radial((540, 380), 700, [(0, W['cloth']), (.6, dark(W['wall2'], .3)), (1, '#0A0716')]))
    elif layer == 'live':
        cols = (W['accent'], W['gold'], W['cloth'], '#FFFFFF', '#FF6B8A')
        for i in range(84):
            q = (i / 84 + t * .10) % 1; r = 30 + 720 * q ** 1.5; a = i * 2.39996 + t * .9 + 2.4 * (1 - q); w = 12 + 60 * q; c.save(); c.translate(540 + r * COS(a), 380 + r * .82 * SIN(a)); c.rotate(math.degrees(a) + 62); c.drawRRect(rr(-w, -w * .15, w, w * .15, w * .1), fill(cols[i % 5], .25 + .75 * min(1, q * 2.4))); c.restore()


def wall(c, W, t, s, layer):
    if layer == 'static': walls(c, W, False); poster(c, W, 850, 80, 160, 200, 4); window(c, W, 170, 220, 230, 270, 0)


SCENES = {'bedroom': bedroom, 'study': study, 'canteen': canteen, 'street': street, 'stage': stage, 'cinema': cinema, 'classroom': classroom, 'office': office, 'grid': grid, 'vortex': vortex, 'wall': wall}
ABOUT = {'bedroom': '夜里的卧室。躺着的人写 lie:1，x 210, y 470（头在枕头上），被子自动盖住', 'study': '夜里的书房，书桌挡住下半身：人写 sit:1, x 500, y 590', 'canteen': '餐厅长桌：人写 sit:1, y 610，x 330 和 750', 'street': '街上，人站 y 690', 'stage': '一束灯光的空房间，scene 里的 x 是灯照的位置', 'cinema': '电影院。银幕中心 (540, 267)，道具和人放在银幕上就是电影内容，写 back:1', 'classroom': '教室，黑板中心 (795, 225)；坐着的人 sit:1, y 645，x 190/540/890', 'office': '白天或傍晚的办公室，书桌同书房', 'grid': '蓝图网格，放图表和流程', 'vortex': '转圈的漩涡，表现想太多、失控', 'wall': '近景用的墙，放大脸 size 2.4–2.8，y 1300 左右', 'level': '等级卡，自动画“LEVEL n + 名字”，要写 level', 'board': '软木板，自动把讲过的等级一个个钉上去；下面的字默认是等级名，set 里写 text 可以换'}


def level(c, W, n, name, t, u, still, order=0):
    """等级卡：每级一个颜色，一圈圈往上飘的光环。"""
    h = LEVELS[(n - 1 + order) % len(LEVELS)]; c.drawRect(R(0, 0, VW, VH), radial((540, 420), 720, [(0, light(h, .20)), (.55, h), (1, dark(h, .62))])); lit = light(h, .72)
    for i in range(5):
        q = (i / 5 + t * .22) % 1; y = 640 - 560 * q; a = math.sin(q * math.pi); w = 330 - 70 * q; p = line(lit, 10, .30 * a); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9)); c.drawOval(oval(540, y, w, w * .17), p); c.drawOval(oval(540, y, w, w * .17), line(lit, 5, .85 * a))
    for i in range(26): q = (noise(i, 4) + t * (.10 + .1 * noise(i, 5))) % 1; c.drawCircle(540 + 420 * (noise(i, 6) - .5) * (1 + q), 700 - 700 * q, 3 + 4 * noise(i, 7), fill(lit, .8 * math.sin(q * math.pi)))
