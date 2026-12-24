"""S03 的另外三种世界：dusk 夕阳皮影，neon 霓虹灯管，paper 彩色剪纸。
小人、图标、道具照旧画成“黑底白形”，再按亮度换成这个世界的颜色和质感，所以动作和图标不用重画。"""
import math

import skia

from ..scene_kit import box, col, fill, line, linear, mix, noise, oval, poly, radial, smooth

GROUND = 1400
F = skia.ImageFilters

WORLDS = {
    'dusk': dict(ink='#2A0B33', symbol='#D4472F', symbol_alpha=.72, hot='#2A0B33', fire='#D93A1E',
                 caption=dict(color='#2A0B33', ink='#FFE28A', mark='#2A0B33')),
    'neon': dict(ink='#35F0FF', symbol='#7A4DFF', symbol_alpha=.85, hot='#FFE14D', fire='#FF8A3D', base='#0B0726',
                 caption=dict(y=1590, color='#FFFFFF', ink='#FF5FD2', stroke='#0B0726', stroke_w=16)),
    'paper': dict(ink='#E5483B', symbol='#9CC9B8', symbol_alpha=1, hot='#1F3A5F', fire='#F08A24',
                  caption=dict(y=360, size=82, color='#1F2A44', ink='#E5483B', plate='#FFFDF6', radius=4, tilt=-2, gap=1.42)),
}


def _tables(stops):
    """亮度到颜色的对照表。stops 是 [(亮度, 颜色, 透明度)]。"""
    rgb = [(v, [int(h[i:i + 2], 16) for i in (1, 3, 5)], a) for v, h, a in stops]
    out = [[], [], [], []]
    for i in range(256):
        v = i / 255
        n = next((n for n in range(1, len(rgb)) if v <= rgb[n][0]), len(rgb) - 1)
        (v0, c0, a0), (v1, c1, a1) = rgb[n - 1], rgb[n]
        k = max(0, min(1, (v - v0) / (v1 - v0)))
        out[0].append(round(255 * (a0 + (a1 - a0) * k)))
        for q in range(3):
            out[q + 1].append(round(c0[q] + (c1[q] - c0[q]) * k))
    return out


# 亮度放进四个通道；本来就透明的地方（淡入淡出、下半截淡掉的图标）保持透明
LUMA = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, -1]
_cache = {}


def _map(*stops):
    if stops not in _cache:
        _cache[stops] = skia.ColorFilters.Compose(skia.TableColorFilter.MakeARGB(*_tables(stops)), skia.ColorFilters.Matrix(LUMA))
    return _cache[stops]


def _tint(h, a=1.0):
    return skia.ColorFilters.Blend(col(h, a), skia.BlendMode.kSrcIn)


_LIFT = skia.TableColorFilter.MakeARGB(list(range(256)), *[[min(255, round(max(0, v - 14) * 3.2)) for v in range(256)]] * 3)      # 暗图标和亮小人先提到同样亮


def _neon(ink, base, glow):
    """只留轮廓的灯管。整层先糊开一点，再按“离边多远”上色：外面是亮边，边上是白芯，里面是暗底，挡住身后的东西。"""
    dark, white = mix(base, ink, .13), mix(ink, '#FFFFFF', .6)
    tube = F.ColorFilter(_map((0, ink, 0), (.03, ink, .10), (.09, ink, .9), (.30, ink, 1), (.46, white, 1), (.64, ink, 1), (.80, dark, 1), (1, dark, 1)), F.Blur(3, 3, input=F.ColorFilter(_LIFT)))
    return F.Merge([F.ColorFilter(_tint(ink, .6), F.Blur(11, 11, input=tube)), tube]) if glow else tube


def coat(world, part, ink):
    """一层东西（symbol 图标，prop 道具，person 小人）换装用的画笔。"""
    w = WORLDS[world]
    if world == 'neon':
        return skia.Paint(ImageFilter=_neon(w['symbol'] if part == 'symbol' else ink, w['base'], part != 'symbol'))
    if part == 'symbol':
        s, a = w['symbol'], w['symbol_alpha']
        look = F.ColorFilter(_map((0, s, 0), (.36, s, a), (.42, s, a), (1, w['hot'], 1)))
        if world == 'paper':
            look = F.DropShadow(7, 9, 5, 5, col('#5A4630', .22), look)
        return skia.Paint(ImageFilter=look)
    dim = mix(ink, '#FF8A4F' if world == 'dusk' else '#FFFFFF', .28)
    look = F.ColorFilter(_map((0, dim, 0), (.38, dim, 1), (.46, dim, 1), (1, ink, 1)))
    if world == 'paper':                                         # 白色纸边加投影
        paper = '#FFFDF6'
        edge = F.ColorFilter(_map((0, paper, 0), (.03, paper, 0), (.10, paper, 1), (1, paper, 1)), F.Blur(4.5, 4.5, input=F.ColorFilter(_LIFT)))
        look = F.DropShadow(8, 11, 6, 6, col('#3A2A1A', .38), F.Merge([edge, look]))
    return skia.Paint(ImageFilter=look)


def back(c, world, W, H, t):
    if world == 'dusk':
        c.drawRect(box(0, 0, W, H), linear((0, 0), (0, GROUND), [(0, '#FFC768', 1), (.45, '#FF9A5A', 1), (.8, '#F4625F', 1), (1, '#E0507A', 1)]))
        c.drawCircle(W / 2, 880, 620, radial((W / 2, 880), 620, [(0, '#FFF3B8', .8), (1, '#FFF3B8', 0)]))
        c.drawCircle(W / 2, 880, 370, fill('#FFE7A0'))
        for n, (y, h, amp) in enumerate(((1210, '#E0705F', 60), (1300, '#C74468', 44))):
            hill = smooth([(-80 + i * 124, y + amp * (noise(i, n + 11) - .5) * 2) for i in range(11)])
            hill.lineTo(W + 80, H).lineTo(-80, H).close()
            c.drawPath(hill, fill(h, .55))
    elif world == 'neon':
        c.drawRect(box(0, 0, W, H), linear((0, 0), (0, GROUND), [(0, '#0B0726', 1), (.6, '#1A0D4A', 1), (1, '#4A1470', 1)]))
        for i in range(46):
            x, y = noise(i, 3) * W, noise(i, 7) * 1050
            c.drawCircle(x, y, 1.6 + 2 * noise(i, 9), fill('#FFFFFF', .30 + .25 * math.sin(t * 1.4 + i)))
        for w, a in ((26, .14), (12, .25), (4, .9)):             # 灯管月亮
            c.drawArc(oval(830, 330, 88, 88), 62, 236, False, line('#FFE14D', w, a))
            c.drawPath(skia.Path().moveTo(871, 252).quadTo(790, 330, 871, 408), line('#FFE14D', w, a))
        for i in range(12):                                      # 远处的楼
            x, h = i * 96 - 30, 130 + 250 * noise(i, 21)
            c.drawRect(box(x, GROUND - h, x + 88, GROUND), fill('#150A3A'))
            c.drawRect(box(x, GROUND - h, x + 88, GROUND), line('#5A2BB0', 3, .7))
    else:
        c.clear(col('#F6E9D2'))
        c.drawPath(smooth([(-60, 1010), (150, 760), (470, 700), (820, 560), (1150, 640)]).lineTo(1200, 1500).lineTo(-60, 1500).close(), fill('#F8D7A6'))
        c.drawCircle(905, 700, 175, fill('#F5B895'))
        for i in range(90):
            c.drawCircle(noise(i, 31) * W, noise(i, 37) * GROUND, 2.2, fill('#B99B6E', .35))


def floor(c, world, W, H, t):
    if world == 'dusk':
        c.drawRect(box(0, GROUND - 1, W, H), linear((0, GROUND), (0, H), [(0, '#2A0B33', 1), (1, '#16051F', 1)]))
        for i in range(54):
            x, h = i * 20.4, 14 + 26 * noise(i, 5)
            sway = 5 * math.sin(t * 1.6 + i * .5)
            c.drawPath(poly((x - 6, GROUND + 2), (x + sway, GROUND - h), (x + 6, GROUND + 2)), fill('#2A0B33'))
    elif world == 'neon':
        c.drawRect(box(0, GROUND, W, H), linear((0, GROUND), (0, H), [(0, '#2A0C5C', 1), (1, '#0B0726', 1)]))
        for i in range(-9, 10):
            c.drawLine(W / 2 + i * 74, GROUND, W / 2 + i * 330, H, line('#FF4FC8', 3, .42))
        for i in range(9):                                       # 地面网格慢慢朝镜头移动
            k = ((i + t * .35) % 9) / 9
            c.drawLine(0, GROUND + (H - GROUND) * k ** 2.1, W, GROUND + (H - GROUND) * k ** 2.1, line('#FF4FC8', 3, .42 * min(1, k * 5)))
        for w, a in ((22, .25), (6, 1)):
            c.drawLine(0, GROUND, W, GROUND, line('#FF4FC8', w, a))
    else:
        edge = [(i * 27, GROUND + 3 + 9 * (noise(i, 13) - .5)) for i in range(-1, 43)]
        c.drawPath(poly(*[(x, y - 9) for x, y in edge], (W + 60, H), (-60, H)), fill('#FFFDF6'))
        c.drawPath(poly(*edge, (W + 60, H), (-60, H)), fill('#2F7F7A'))
        for i in range(16):
            c.drawCircle(40 + (i % 8) * 144 + (i // 8) * 70, 1560 + (i // 8) * 170, 17, fill('#3F9890'))
