"""S08 的画面元素。每个函数画一种：原点在中心，size 1 时大约 800 宽。role 是颜色角色，t 秒，s 是分镜里写的参数。"""
import math

import skia

from ..scene_kit import box, clamp, dark, ease, fill, fit, font, heart_path, lerp, light, line, noise, oval, pop, pose_at, poly, rr, smooth, text, trim
from .pen import COS, LOOKS, SIN, ME, dot, fold_image, glow_line, ink, ring, seg, spot, stamp, style
from .people import figure

TAU = math.tau
SIGNS = {}


def sign(**defaults):
    def add(f):
        SIGNS[f.__name__] = (f, defaults)
        return f
    return add


def path(*pts):
    p = skia.Path().moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    return p


def bolt(c, x0, y0, x1, y1, t, seed, role, w=5, a=1.0, amp=.12):
    """一道闪电，每秒换十次形状。"""
    n = 9; k = int(t * 10); d = math.hypot(x1 - x0, y1 - y0); u, v = -(y1 - y0) / (d or 1), (x1 - x0) / (d or 1)
    pts = [(x0, y0)] + [(lerp(x0, x1, i / n) + u * d * amp * (noise(i + k * 13, seed) - .5) * 2, lerp(y0, y1, i / n) + v * d * amp * (noise(i + k * 13, seed) - .5) * 2) for i in range(1, n)] + [(x1, y1)]
    glow_line(c, path(*pts), role, w, a, .9)
    i = 3 + k % 4; q = pts[i]; g = (noise(k, seed) - .5) * 2.4 + math.atan2(y1 - y0, x1 - x0)
    glow_line(c, path(q, (q[0] + COS(g) * d * .12, q[1] + SIN(g) * d * .12), (q[0] + COS(g + .5) * d * .22, q[1] + SIN(g + .5) * d * .22)), role, w * .6, a, .9)


# ---------------------------------------------------------------- 大脑和头
def brain_path():
    return smooth([(-330, 40), (-350, -60), (-300, -170), (-190, -250), (-50, -285), (110, -270), (240, -215), (330, -110), (350, 10), (300, 100), (190, 130), (60, 150), (-60, 190), (-190, 190), (-250, 130)], True)


def stem():
    return smooth([(100, 130), (150, 190), (160, 280), (190, 350), (120, 360), (70, 280), (30, 170)])


def brain_body(c, role, t, a, zap=0.0, seed=0):
    st, p = style(), brain_path(); h = ink(role); beat = 1 + .012 * SIN(t * 3)
    c.save(); c.scale(beat, beat)
    if st != 'mesh':
        s = stem(); c.drawPath(s, fill(dark(h, .82), a)); glow_line(c, s, role, 5, a)
        q = smooth([(150, 118), (300, 96), (330, 160), (270, 216), (170, 206), (120, 160)], True); c.drawPath(q, fill(dark(h, .80), a)); glow_line(c, q, role, 5, a)
        for i in range(4):
            glow_line(c, smooth([(160 + i * 10, 132 + i * 20), (240, 124 + i * 22), (312 - i * 8, 128 + i * 20)]), role, 2.4, a * .7)
    c.drawPath(p, fill(h if st == 'signal' else dark(h, .82), a * (.92 if st == 'signal' else 1)))
    c.save(); c.clipPath(p, doAntiAlias=True)
    if st in ('flow', 'signal'):
        stamp(c, fold_image(70 if st == 'signal' else 50), box(-450, -330, 450, 390), dark(h, .72) if st == 'signal' else role, a)
        if st == 'flow':                                         # 亮光一阵阵扫过沟回
            x = -500 + (t * 380 + seed * 90) % 1100
            c.saveLayer(None, None); stamp(c, fold_image(50), box(-450, -330, 450, 390), 'alt', a)
            c.drawRect(box(-600, -400, 600, 400), skia.Paint(BlendMode=skia.BlendMode.kDstIn, Shader=skia.GradientShader.MakeLinear([skia.Point(x - 170, 0), skia.Point(x + 170, 0)], [0, 0xFFFFFFFF, 0], [0, .5, 1]))); c.restore()
    elif st == 'mesh':
        pts = [(x, y) for i in range(90) for x, y in [((noise(i, 21) - .5) * 740, (noise(i, 22) - .56) * 540)] if p.contains(x, y)]
        for i, u in enumerate(pts):
            for v in sorted(pts, key=lambda q: math.hypot(q[0] - u[0], q[1] - u[1]))[1:5]:
                seg(c, *u, *v, role, 2, a * (.35 + .4 * abs(SIN(t * 1.6 + i))), 0)
        for i, u in enumerate(pts):
            dot(c, *u, 4 + 3 * abs(SIN(t * 2.3 + i * 1.9)), ('good', 'alt', role, role)[i % 4], a)
    else:                                                        # 电路板走线
        for i in range(26):
            x, y = (noise(i, 31) - .5) * 700, (noise(i, 32) - .56) * 480; k = 60 + 110 * noise(i, 33); d = 1 if noise(i, 34) > .5 else -1; e = 1 if noise(i, 35) > .5 else -1
            w = path((x, y), (x + d * k, y), (x + d * (k + 40), y + e * 40), (x + d * (k + 40), y + e * (40 + k * .6)))
            glow_line(c, w, role if i % 5 else 'alt', 4, a * .85, .3); ring(c, x, y, 8, role, 3.4, a, 0); dot(c, *spot(w, t * .9 + i * .37), 4, 'warn', a)
        glow_line(c, skia.Path().addRRect(rr(-80, -110, 80, 40, 12)), 'alt', 6, a); c.drawRRect(rr(-50, -80, 50, 10, 8), fill(ink('warn'), a * (.35 + .45 * abs(SIN(t * 4)))))
    c.restore()
    glow_line(c, p, role if st != 'signal' else light(h, .3), 8, a)
    if zap:
        for i in range(7):
            g = i * TAU / 7 + .3 + .2 * SIN(t + i); r = 1.05 + .08 * SIN(t * 5 + i)
            bolt(c, 330 * COS(g), 230 * SIN(g) - 40, 560 * COS(g) * r, 470 * SIN(g) * r - 40, t, i + 3, 'warn', 5, a * zap)
    c.restore()


@sign(role='main', zap=0.0, drain=0.0)
def brain(c, s, t):
    """大脑侧面，亮光沿着沟回走。zap 1 四周放电，drain 0–1 从上往下变暗。"""
    brain_body(c, s.role, t, 1, s.zap, s.seed)
    if s.drain:
        y = lerp(-320, 260, s.drain); c.save(); c.clipPath(brain_path(), doAntiAlias=True); c.drawRect(box(-400, -400, 400, y), fill(LOOKS[ME['style']]['bg'], .84))
        glow_line(c, smooth([(-400 + i * 80, y + 9 * SIN(t * 5 + i)) for i in range(11)]), 'warn', 6); c.restore(); glow_line(c, brain_path(), s.role, 5, .6)


def profile():
    p = skia.Path().moveTo(-190, 470).cubicTo(-190, 370, -200, 330, -260, 240).cubicTo(-350, 100, -350, -120, -240, -250).cubicTo(-120, -400, 130, -410, 230, -260).cubicTo(268, -200, 262, -150, 266, -110)
    return p.cubicTo(280, -70, 316, -20, 334, 24).cubicTo(340, 46, 310, 56, 290, 62).cubicTo(296, 84, 306, 96, 298, 112).cubicTo(288, 122, 292, 132, 300, 146).cubicTo(300, 168, 282, 172, 282, 196).cubicTo(284, 250, 240, 268, 190, 262).cubicTo(130, 252, 96, 290, 100, 350).cubicTo(104, 410, 130, 440, 150, 470)


@sign(role='main', inside='brain', hue='alt', tears=0.0, turn=1, level=1.0)
def head(c, s, t):
    """侧脸，脑袋里有东西。inside：brain | storm | lock | alarm | wave | spiral | gears | battery | calm；hue 里面的颜色；tears 1 流泪；turn 朝向。"""
    c.save(); c.scale(s.turn, 1); p = profile(); h = ink(s.role); st = style()
    c.saveLayer(None, None); shut = skia.Path(p).close(); c.drawPath(shut, fill(dark(h, .84)))
    if st == 'signal':
        c.drawPath(shut, fill(h, .20))
    glow_line(c, p, s.role, 10)
    if st == 'mesh':
        m = [spot(p, i / 26) for i in range(26)]; inn = [((noise(i, 3) - .58) * 520, (noise(i, 5) - .5) * 700) for i in range(40)]; inn = [q for q in inn if shut.contains(*q)]
        for i, q in enumerate(m):
            for v in sorted(inn, key=lambda w: math.hypot(w[0] - q[0], w[1] - q[1]))[:2]:
                seg(c, *q, *v, s.role, 1.8, .45, 0)
            dot(c, *q, 5, s.role)
    elif st == 'circuit':
        for i in range(9):
            y = 120 + i * 38; w = path((-180 + 9 * i, y + 30), (-60, y + 30), (-20, y - 10), (90 + 12 * (i % 3), y - 10)); glow_line(c, w, s.role, 3, .6, 0); dot(c, *spot(w, t * .8 + i * .3), 4, 'warn')
    else:
        for i in range(5):                                       # 颈部往上的神经
            glow_line(c, smooth([(-120 + i * 44, 470), (-96 + i * 34, 320), (-60 + i * 16, 180), (-40, 60)]), s.role, 2.6, .35 + .3 * SIN(t * 3 + i))
    c.drawRect(box(-600, 230, 600, 600), skia.Paint(BlendMode=skia.BlendMode.kDstIn, Shader=skia.GradientShader.MakeLinear([skia.Point(0, 230), skia.Point(0, 468)], [0xFFFFFFFF, 0])))      # 脖子往下淡出
    c.restore()
    c.save(); c.translate(-20, -90); k = s.inside
    if k in ('brain', 'storm', 'alarm', 'calm'):
        c.save(); c.scale(.62, .62); brain_body(c, s.hue, t, 1, 0); c.restore()
        if k == 'storm':
            for i in range(4):
                bolt(c, -180 + i * 110, -150, -130 + i * 90, 110, t, i, 'warn', 5)
        if k == 'alarm':
            for i in range(3):
                q = (t * 1.1 + i / 3) % 1; ring(c, -20, 40, 24 + 150 * q, 'warn', 7 * (1 - q) + 1, 1 - q)
            dot(c, -20, 40, 17, 'warn')
        if k == 'calm':
            for i in range(3):
                q = (t * .35 + i / 3) % 1; ring(c, 0, 0, 60 + 220 * q, 'good', 5 * (1 - q) + 1, .8 * (1 - q))
    elif k == 'lock':
        c.save(); c.scale(.62, .62); _lock(c, s.hue, t, 0); c.restore()
    elif k == 'wave':
        glow_line(c, smooth([(-200 + i * 14, 90 * SIN(i * .8 + t * 7) * SIN(i / 28 * math.pi)) for i in range(29)]), s.hue, 7)
    elif k == 'spiral':
        glow_line(c, smooth([((8 + i * 3.6) * COS(i * .42 + t * 2), (8 + i * 3.6) * SIN(i * .42 + t * 2)) for i in range(52)]), s.hue, 7)
    elif k == 'gears':
        for x, y, r, d in ((-70, 20, 96, 1), (84, -58, 68, -1.4), (70, 92, 52, -1.8)):
            _gear(c, x, y, r, t * 40 * d, s.hue)
    elif k == 'battery':
        c.save(); c.scale(.5, .5); _battery(c, s.level, t); c.restore()
    c.restore()
    if s.tears:
        for i in range(4):
            q = (t * .62 + i / 4) % 1; x, y = 226 + 26 * q, -40 + 430 * q * q; _drop(c, x, y, 17, 'tear', s.tears * min(1, q * 6) * (1 - q ** 3))
        dot(c, 222, -52, 9, 'alt', s.tears)
    c.restore()


def _drop(c, x, y, r, role, a=1.0):
    p = skia.Path().moveTo(x, y - r * 1.9).cubicTo(x + r * .5, y - r, x + r, y - r * .3, x + r, y + r * .15).cubicTo(x + r, y + r * 1.3, x - r, y + r * 1.3, x - r, y + r * .15).cubicTo(x - r, y - r * .3, x - r * .5, y - r, x, y - r * 1.9).close()
    c.drawPath(p, fill(ink(role), a * .45)); glow_line(c, p, role, 4, a)


# ---------------------------------------------------------------- 神经
def _tree(seed, n=7, reach=520):
    """一棵神经树的枝条：主枝弯着出去，路上分叉。"""
    out = []
    for i in range(n):
        g = i * TAU / n + noise(i, seed) * .6; x = y = 0; pts = [(0, 0)]
        for k in range(7):
            g += (noise(i * 11 + k, seed + 1) - .5) * .7; x += COS(g) * reach / 7; y += SIN(g) * reach / 7; pts.append((x, y))
            if k in (2, 3, 4, 5):
                b = g + (1 if noise(i * 7 + k, seed + 2) > .5 else -1) * (.5 + .4 * noise(k, seed)); q = [(x, y)]; u, v = x, y
                for m in range(3):
                    b += (noise(i * 5 + k * 3 + m, seed + 3) - .5) * .8; u += COS(b) * reach / 11; v += SIN(b) * reach / 11; q.append((u, v))
                out.append((smooth(q), .5, k))
        out.append((smooth(pts), 1, 0))
    return out


TREES = {}


def tree(seed, n=7, reach=520):
    key = seed, n, reach
    if key not in TREES:
        TREES[key] = _tree(*key)
    return TREES[key]


@sign(role='main', hot='alt', zap=0.0, grow=1.0)
def neuron(c, s, t):
    """一个神经元，亮点沿着枝条往外跑。zap 1 放电；grow 0–1 枝条长出来。"""
    for i, (p, w, late) in enumerate(tree(int(s.seed * 10) % 9 + 1)):
        q = trim(p, clamp(s.grow * 1.6 - late * .1)) if s.grow < 1 else p
        glow_line(c, q, s.role, 8 * w + 1, .55 + .35 * w); u = (t * .55 + i * .29) % 1
        if u < s.grow:
            dot(c, *spot(p, u), 7 * w + 2, s.hot, SIN(u * math.pi))
    b = 1 + .08 * SIN(t * 4); body = smooth([(74 * b * (1 + .22 * SIN(i * 2.6)) * COS(i * TAU / 9), 74 * b * (1 + .22 * SIN(i * 2.6)) * SIN(i * TAU / 9)) for i in range(9)], True)
    c.drawPath(body, fill(dark(ink(s.role), .6))); glow_line(c, body, s.role, 8); dot(c, 0, 0, 24, s.hot)
    if s.zap:
        for i in range(5):
            g = i * TAU / 5 + int(t * 3) * .7; bolt(c, 60 * COS(g), 60 * SIN(g), 520 * COS(g), 520 * SIN(g), t, i, 'warn', 6, s.zap)


@sign(role='main', hot='alt', speed=1.0)
def network(c, s, t):
    """一整片神经网络，满屏，镜头慢慢往里走，信号在节点之间跳。"""
    pts = [((i % 6 - 2.5) * 230 + 150 * (noise(i, 1) - .5), (i // 6 - 4) * 235 + 150 * (noise(i, 2) - .5)) for i in range(54)]
    for i, u in enumerate(pts):
        for k, j in enumerate((i + 1, i + 6, i + 7)):
            if j < len(pts) and not (k != 1 and i % 6 == 5) and noise(i * 3 + k, 6) > .22:
                v = pts[j]; m = ((u[0] + v[0]) / 2 + 60 * (noise(i, k + 7) - .5), (u[1] + v[1]) / 2 + 60 * (noise(i, k + 9) - .5)); p = skia.Path().moveTo(*u).quadTo(*m, *v)
                glow_line(c, p, s.role, 3.6, .55); q = (t * .7 * s.speed + noise(i, k + 11)) % 1
                if noise(i, k + 13) > .35:
                    dot(c, *spot(p, q), 5, s.hot, SIN(q * math.pi))
    for i, u in enumerate(pts):
        r = 9 + 11 * noise(i, 4); dot(c, *u, r * (.8 + .3 * abs(SIN(t * 2 + i * 1.3))), s.role if i % 4 else s.hot)


@sign(role='main', hot='alt', gap=1.0)
def synapse(c, s, t):
    """两个神经末梢之间放电。gap 变大表示断开。"""
    for d in (-1, 1):
        c.save(); c.scale(1, d); y = 60 + 90 * s.gap
        for i in range(7):
            glow_line(c, smooth([(-240 + i * 80 + 60 * (noise(i, d + 3) - .5), 900), (-150 + i * 50, 640), (-60 + i * 20, 420), (-50 + i * 17, y + 90)]), s.role, 6, .8)
        bulb = smooth([(-60, y + 160), (-150, y + 60), (-120, y), (0, y - 24), (120, y), (150, y + 60), (60, y + 160)], True); c.drawPath(bulb, fill(dark(ink(s.role), .7))); glow_line(c, bulb, s.role, 9)
        for i in range(8):
            dot(c, -96 + (i % 4) * 64, y + 40 + (i // 4) * 50 + 5 * SIN(t * 4 + i), 10, s.hot)
        c.restore()
    if s.gap < 1.4:
        for i in range(3):
            bolt(c, -70 + i * 70, -(50 + 90 * s.gap), -60 + i * 60, 50 + 90 * s.gap, t, i, s.hot, 7)


@sign(role='main', hot='alt')
def nerves(c, s, t):
    """从中心炸开的神经，一层层往外亮。"""
    for q in range(3):
        for i, (p, w, late) in enumerate(tree(q + 11, 9, 760)):
            u = (t * .5 + noise(i, q) * .4) % 1; glow_line(c, p, s.role, 6 * w + 1, .30 + .45 * abs(SIN(t * 1.8 + i))); dot(c, *spot(p, u), 6 * w + 1, s.hot, 1 - u)
    dot(c, 0, 0, 40 + 8 * SIN(t * 6), s.hot)


# ---------------------------------------------------------------- 波形、雷达
@sign(role='main', form='sine', amp=1.0, speed=1.0)
def wave(c, s, t):
    """横贯画面的波形。form：sine | jagged | voice | pulse 心电 | flat；amp 可以在 do 里变大变小。"""
    t = t * s.speed
    if s.form == 'voice':
        for i in range(41):
            x = -560 + i * 28; e = SIN(i / 40 * math.pi) ** .7; h = 14 + 230 * s.amp * e * abs(SIN(i * 1.31 + t * 6) * COS(i * .53 - t * 3.7)); seg(c, x, -h, x, h, s.role, 11, 1, .5)
        return
    for n, (a, w) in enumerate(((1, 9), (.45, 5), (.25, 4))):
        pts = []
        for i in range(141):
            x = -580 + i * 1160 / 140; e = 1
            if s.form == 'sine':
                y = 170 * SIN(x * .012 + t * 5 + n * .5) * (1 + .3 * SIN(t * 2 + x * .004))
            elif s.form == 'jagged':
                y = 210 * (noise(i // 2, int(t * 14) % 50 + n) - .5) * 2 * (.35 + .65 * abs(SIN(i * .09)))
            elif s.form == 'pulse':
                u = ((x + 580) / 380 - t * 1.25 - n * .02) % 1; y = -(26 * math.exp(-((u - .2) / .04) ** 2) - 40 * math.exp(-((u - .34) / .012) ** 2) + 270 * math.exp(-((u - .39) / .017) ** 2) - 90 * math.exp(-((u - .45) / .018) ** 2) + 44 * math.exp(-((u - .65) / .05) ** 2))
            else:
                y = 3 * SIN(x * .05 + t * 6)
            pts.append((x, y * s.amp * (1 - .28 * n)))
        glow_line(c, path(*pts), s.role, w, a)


@sign(role='main', hot='warn')
def radar(c, s, t):
    """雷达：扇形扫过，扫到的点亮起来。"""
    for r in (110, 220, 330, 430):
        ring(c, 0, 0, r, s.role, 5 if r < 430 else 9, .8)
    for i in range(36):
        g = i * TAU / 36; seg(c, 430 * COS(g), 430 * SIN(g), (400 if i % 3 else 380) * COS(g), (400 if i % 3 else 380) * SIN(g), s.role, 4, .7, 0)
    a = t * 110 % 360
    c.save(); c.rotate(a); m = skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeSweep(0, 0, [0, 0, skia.Color(*_rgb(s.hot), 190)], [0, .72, 1])); c.drawCircle(0, 0, 428, m); seg(c, 0, 0, 428, 0, s.hot, 8); c.restore()
    for i in range(5):
        g, r = noise(i, 8) * 360, 120 + 270 * noise(i, 9); k = ((a - g) % 360) / 360; dot(c, r * COS(math.radians(g)), r * SIN(math.radians(g)), 15, s.hot, 1 - k)


def _rgb(role):
    h = ink(role); return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


@sign(role='main', n=7, speed=1.0)
def rings(c, s, t):
    """一圈圈往外扩的波纹，满屏。"""
    for i in range(int(s.n)):
        k = (t * .3 * s.speed + i / s.n) % 1; ring(c, 0, 0, 40 + 760 * k, s.role, 16 * (1 - k) + 3, 1 - k ** 2)


# ---------------------------------------------------------------- 身体
@sign(role='warn', squeeze=0.0, rate=1.0, cage=0.0)
def heart(c, s, t):
    """大心脏，带血管，一下下跳。rate 心跳快慢，squeeze 0–1 血管被勒紧，cage 1 外面套上笼子。"""
    b = 1 + .085 * max(0, SIN(t * 6.5 * s.rate)) ** 4 + .04 * max(0, SIN(t * 6.5 * s.rate - .9)) ** 4; h = ink(s.role); k = 1 - .45 * s.squeeze
    c.save(); c.scale(b, b)
    tubes = (([(-30, -170), (-50, -300), (30, -380), (130, -330), (150, -250)], 74), ([(60, -170), (110, -290), (190, -350), (240, -430)], 50), ([(-130, -150), (-170, -260), (-150, -400)], 56))
    for pts, w in tubes:
        p = smooth(pts); c.drawPath(p, line(h, w * k + 12)); c.drawPath(p, line(light(h, .7), w * k + 6)); c.drawPath(p, line(dark(h, .80), w * k)); u = (t * .9 * s.rate + w) % 1; dot(c, *spot(p, u), 11, 'alt')
    p = smooth([(0, -190), (150, -210), (250, -90), (220, 90), (110, 240), (-20, 330), (-150, 210), (-240, 60), (-230, -100), (-130, -190)], True)
    c.drawPath(p, fill(h if style() == 'signal' else dark(h, .74))); glow_line(c, p, s.role, 11)
    for q in (((60, -190), (20, -60), (60, 90), (-10, 250)), ((40, 0), (120, 50), (150, 130)), ((30, 60), (-60, 100), (-110, 60)), ((-170, -110), (-120, -20), (-170, 80)), ((150, -130), (180, -40), (150, 20))):
        glow_line(c, smooth(q), dark(h, .6) if style() == 'signal' else s.role, 6, .85)
    c.restore()
    if s.cage:
        for i in range(7):
            x = -330 + i * 110; seg(c, x, -470, x, 440, 'main', 12, s.cage)
        for y in (-470, 0, 440):
            seg(c, -350, y, 350, y, 'main', 14, s.cage)


@sign(role='warn', tight=0.0, speed=1.0)
def vessel(c, s, t):
    """横着的血管，血细胞流过。tight 0–1 收紧。"""
    def wall(d):
        return [(-620 + i * 62, d * (190 - 128 * s.tight * math.exp(-((i - 10) / 4.4) ** 2) + 9 * SIN(t * 6 + i * .8))) for i in range(21)]
    u, v = wall(-1), wall(1); h = ink(s.role); body = smooth(u); q = smooth(v[::-1]); full = skia.Path(body); full.lineTo(*v[-1]); full.addPath(q, skia.Path.kExtend_AddPathMode); full.close()
    c.drawPath(full, fill(dark(h, .84)))
    for i in range(11):
        k = (i / 11 + t * .20 * s.speed) % 1; x = -620 + 1240 * k; room = 1 - .66 * s.tight * math.exp(-(x / 270) ** 2); y = (noise(i, 4) - .5) * 200 * room
        c.save(); c.translate(x, y); c.rotate(t * 60 + i * 50); z = 50 * (.55 + .45 * room); c.drawOval(oval(0, 0, z, z * .72), fill(dark(h, .4))); ring(c, 0, 0, z, s.role, 6, 1, .6, z * .72); ring(c, 0, 0, z * .4, s.role, 3, .7, 0, z * .26); c.restore()
    for w in (body, q):
        glow_line(c, w, s.role, 15)
    if s.tight > .25:
        for d in (-1, 1):
            for x in (-110, 0, 110):
                y = d * (300 - 60 * s.tight + 14 * SIN(t * 8)); glow_line(c, path((x - 34, y + d * 44), (x, y), (x + 34, y + d * 44)), 'alt', 10, s.tight); seg(c, x, y, x, y + d * 110, 'alt', 10, s.tight)


@sign(role='main', hot='alt', open=1.0, tears=0.0)
def eye(c, s, t):
    """一只大眼睛。open 0–1 睁开多少，tears 1 流泪。"""
    k = s.open * (1 - .92 * max(0, SIN(t * 1.1 + 1)) ** 60)
    lid = skia.Path().moveTo(-390, 10).cubicTo(-200, -250 * k, 200, -250 * k, 390, 10).cubicTo(200, 210 * k, -200, 210 * k, -390, 10).close()
    c.save(); c.clipPath(lid, doAntiAlias=True); c.drawPath(lid, fill(dark(ink(s.role), .86))); x = 22 * SIN(t * .9)
    for i in range(48):
        g = i * TAU / 48; seg(c, x + 62 * COS(g), -6 + 62 * SIN(g), x + (130 + 12 * SIN(i * 3 + t * 3)) * COS(g), -6 + (130 + 12 * SIN(i * 3 + t * 3)) * SIN(g), s.hot, 4, .75, .3)
    ring(c, x, -6, 150, s.role, 9); c.drawCircle(x, -6, 58, fill('#000000')); ring(c, x, -6, 58, s.hot, 6); c.drawCircle(x + 24, -34, 17, fill('#FFFFFF')); c.restore()
    glow_line(c, lid, s.role, 12)
    for i in range(9):
        g = -150 + i * 37.5; y = -188 * k * (1 - (g / 260) ** 2) - 6; seg(c, g * 1.5, y, g * 1.72, y - 62 * k - 12, s.role, 7)
    if s.tears:
        for i in range(5):
            q = (t * .5 + i / 5) % 1; _drop(c, (-230, 40, 200, -90, 120)[i], 150 + 560 * q * q, 30, 'tear', s.tears * min(1, q * 7) * (1 - q ** 4))


@sign(role='main', hot='warn', glow='chest')
def body(c, s, t):
    """正面人体，里面亮着一处器官。glow：chest | head | belly | throat；能看见肋骨、脊柱。"""
    p = pose_at('stand', t); p.update(shL=-16, shR=16, hipL=-6, hipR=6, lean=0, head=0)
    c.save(); c.translate(0, 560); c.scale(1.62, 1.62); j = figure(c, p, s.role, t, side=False, seed=s.seed)
    x, y = j['chest']
    for i in range(6):
        for d in (-1, 1):
            glow_line(c, skia.Path().moveTo(x, y + 14 + i * 17).quadTo(x + d * 58, y + 2 + i * 17, x + d * (50 - i * 4), y + 34 + i * 17), 'alt', 3.4, .75)
    seg(c, x, y - 20, x, y + 200, 'alt', 4, .7)
    q = dict(chest=(x - 12, y + 56), head=(j['head'][0], j['head'][1] - 10), belly=(x, y + 150), throat=(x, y - 24))[s.glow]
    for i in range(3):
        k = (t * 1.1 + i / 3) % 1; ring(c, *q, 12 + 74 * k, s.hot, 6 * (1 - k) + 1, 1 - k)
    dot(c, *q, 17 + 5 * max(0, SIN(t * 7)) ** 3, s.hot); c.restore()


# ---------------------------------------------------------------- 物件
def _gear(c, x, y, r, a, role, w=6):
    p = skia.Path(); n = max(8, int(r / 9))
    for i in range(n * 4):
        g = (i + .5 * (i % 2)) * TAU / (n * 4); q = r * (1.0 if i % 4 < 2 else .82); (p.lineTo if i else p.moveTo)(q * COS(g), q * SIN(g))
    p.close(); c.save(); c.translate(x, y); c.rotate(a); c.drawPath(p, fill(dark(ink(role), .72))); glow_line(c, p, role, w); ring(c, 0, 0, r * .34, role, w)
    for i in range(5):
        g = i * TAU / 5; seg(c, r * .38 * COS(g), r * .38 * SIN(g), r * .68 * COS(g), r * .68 * SIN(g), role, w * .8)
    c.restore()


@sign(role='main', hot='alt', jam=0.0)
def gears(c, s, t):
    """咬合的齿轮。jam 1 卡住发抖。"""
    k = t * 38 if s.jam < .5 else 20 + 3 * SIN(t * 40); c.save(); c.translate(3 * s.jam * SIN(t * 47), 0)
    for x, y, r, d, role in ((-150, 90, 250, 1, s.role), (190, -130, 170, -1.47, s.hot), (220, 230, 120, -2.08, s.role), (-190, -270, 120, -2.08, s.role)):
        _gear(c, x, y, r, k * d, role, 8)
    c.restore()


def _battery(c, level, t, role='main'):
    low = level < .35; h = 'warn' if low else 'good'; a = 1 if not low else .55 + .45 * (SIN(t * 9) > 0)
    glow_line(c, skia.Path().addRRect(rr(-360, -170, 330, 170, 34)), h, 16); glow_line(c, skia.Path().addRRect(rr(346, -66, 392, 66, 14)), h, 12); n = max(1, round(level * 5)) if level > .02 else 0
    for i in range(n):
        c.drawRRect(rr(-328 + i * 130, -136, -328 + i * 130 + 112, 136, 14), fill(ink(h), .85 * a))


@sign(level=1.0)
def battery(c, s, t):
    """电池。level 0–1，低了变红闪烁。"""
    _battery(c, s.level, t)


@sign(role='warn', level=.3, text='')
def gauge(c, s, t):
    """仪表盘，指针随 level 0–1 转。text 写在下面。"""
    n = 27
    for i in range(n):
        g = math.radians(150 + 240 * i / (n - 1)); on = i / (n - 1) <= s.level; r = 300 if i % 3 else 270; seg(c, r * COS(g), r * SIN(g), 350 * COS(g), 350 * SIN(g), (s.role if i > 17 else 'good') if on else 'dim', 13 if i % 3 else 18, 1 if on else .5)
    c.drawArc(oval(0, 0, 400, 400), 150, 240, False, line(ink('main'), 9)); g = math.radians(150 + 240 * s.level + 2.5 * SIN(t * 21) * s.level); seg(c, -40 * COS(g), -40 * SIN(g), 250 * COS(g), 250 * SIN(g), 'alt', 15); c.drawCircle(0, 0, 36, fill('#000000')); ring(c, 0, 0, 36, 'alt', 10)
    if s.text:
        text(c, s.text, 0, 250, fit(LOOKS[ME['style']]['font'], 110, s.text, 460), fill(ink(s.role)))


def _lock(c, role, t, open_):
    a = -34 * open_; c.save(); c.translate(-120, -70); c.rotate(a); p = skia.Path().moveTo(0, 20).lineTo(0, -110).cubicTo(0, -270, 240, -270, 240, -110).lineTo(240, 20 - 60 * open_); c.drawPath(p, line(ink(role), 52)); c.drawPath(p, line(dark(ink(role), .8), 34)); c.restore()
    r = rr(-210, -60, 210, 280, 44); c.drawRRect(r, fill(dark(ink(role), .74))); glow_line(c, skia.Path().addRRect(r), role, 12); ring(c, 0, 80, 36, 'alt', 9); seg(c, 0, 116, 0, 186, 'alt', 14)


@sign(role='good', open=0.0)
def lock(c, s, t):
    """挂锁。open 0–1 打开。"""
    _lock(c, s.role, t, s.open)


@sign(role='main', hot='warn')
def chip(c, s, t):
    """芯片，四周走线里有信号在跑。"""
    for d in range(4):
        c.save(); c.rotate(d * 90)
        for i in range(7):
            x = -168 + i * 56; e = (i - 3) * 46; p = path((x, -230), (x, -300), (x + e, -300 - abs(e)), (x + e, -760)); glow_line(c, p, s.role, 6, .8, .4); ring(c, x + e, -470 - (i % 3) * 70, 11, s.role, 5, .8, 0); dot(c, *spot(p, 1 - (t * .5 + i * .21) % 1), 9, s.hot)
        c.restore()
    c.drawRRect(rr(-230, -230, 230, 230, 26), fill(dark(ink(s.role), .84))); glow_line(c, skia.Path().addRRect(rr(-230, -230, 230, 230, 26)), s.role, 13); k = .5 + .5 * abs(SIN(t * 4))
    glow_line(c, skia.Path().addRRect(rr(-150, -150, 150, 150, 16)), 'alt', 8); c.save(); c.scale(.36, .36); brain_body(c, s.hot, t, 1, 0); c.restore()


@sign(role='main', kind2='gas', press=0.0)
def pedals(c, s, t):
    """油门和刹车。press：0 都松开，1 一起踩到底。"""
    for x, w, h, role in ((-190, 150, 250, 'good'), (190, 210, 170, 'warn')):
        k = s.press; c.save(); c.translate(x, 60 * k); c.scale(1, 1 - .22 * k); seg(c, 0, -h - 260, 0, -h, 'dim', 26); r = rr(-w, -h, w, h, 34); c.drawRRect(r, fill(dark(ink(role), .7 - .25 * k))); glow_line(c, skia.Path().addRRect(r), role, 12)
        for i in range(5):
            y = -h + h * 2 * (i + .7) / 5.4; seg(c, -w + 44, y, w - 44, y, role, 12, .8)
        c.restore(); f = font(LOOKS[ME['style']]['font'], 92); text(c, 'GAS' if x < 0 else 'BRAKE', x, 380 if x < 0 else 350, f, fill(light(ink(role), .4)))


@sign(role='warn', spin=0.0)
def football(c, s, t):
    """橄榄球，带飞行尾迹。"""
    c.save(); c.rotate(-24 + 5 * SIN(t * 2.4)); p = skia.Path().moveTo(-330, 0).cubicTo(-200, -230, 200, -230, 330, 0).cubicTo(200, 230, -200, 230, -330, 0).close(); c.drawPath(p, fill(dark(ink(s.role), .72))); glow_line(c, p, s.role, 12)
    for x in (-230, 230):
        glow_line(c, skia.Path().moveTo(x, -98).quadTo(x + (26 if x > 0 else -26), 0, x, 98), 'alt', 9)
    seg(c, -120, -40, 120, -40, 'alt', 9)
    for i in range(6):
        seg(c, -100 + i * 40, -72, -100 + i * 40, -8, 'alt', 9)
    for i in range(5):
        q = (t * 1.5 + i / 5) % 1; seg(c, -360 - 240 * q, -110 + i * 55, -420 - 330 * q, -110 + i * 55, s.role, 8, 1 - q)
    c.restore()


@sign(role='alt', text='', hot='warn', cross=0.0)
def bubble(c, s, t):
    """对话气泡，里面一行短字（最多两行，用 | 分开）；cross 1 打叉。"""
    r = skia.Path().addRRect(rr(-380, -190, 380, 170, 70)); tail = poly((-150, 150), (-60, 150), (-190, 290)); both = skia.Op(r, tail, skia.kUnion_PathOp); c.drawPath(both, fill(dark(ink(s.role), .84))); glow_line(c, both, s.role, 12)
    rows = s.text.split('|') if s.text else []
    if not rows:
        for i in range(3):
            c.drawCircle(-130 + i * 130, -10 + 16 * SIN(t * 6 - i), 26, fill(ink(s.role)))
    for i, w in enumerate(rows):
        f = fit(LOOKS[ME['style']]['font'], 150 if len(rows) < 2 else 122, w, 640); text(c, w, 0, 40 + (i - (len(rows) - 1) / 2) * 132, f, fill(light(ink(s.role), .5)))
    if s.cross:
        for d in (-1, 1):
            seg(c, -300, -d * 240, -300 + 600 * s.cross, d * (-240 + 480 * s.cross) * 1.0, s.hot, 30)


@sign(role='good', text='', sub='')
def neon(c, s, t):
    """霓虹灯牌，一行大字（| 换行），像灯管一样慢慢亮起来。"""
    k = .3 + .7 * ease(s.u / .34)
    for i, w in enumerate(s.text.split('|')):
        f = fit(LOOKS[ME['style']]['font'], 250, w, 900); y = i * 240; p = skia.Paint(line(ink(s.role), 12, k)); text(c, w, 0, y, f, p); text(c, w, 0, y, f, fill(light(ink(s.role), .82), k))


@sign(role='good', tick=1.0)
def check(c, s, t):
    """圆圈里的对勾；tick 0 时是叉。"""
    ring(c, 0, 0, 270, s.role if s.tick > .5 else 'warn', 22); u = clamp(s.u / .35)
    if s.tick > .5:
        glow_line(c, trim(path((-130, 10), (-30, 110), (150, -110)), u), s.role, 38)
    else:
        glow_line(c, trim(path((-110, -110), (110, 110)), u), 'warn', 38); glow_line(c, trim(path((110, -110), (-110, 110)), clamp(u * 2 - 1)), 'warn', 38)


@sign(role='main', hot='warn', n=6, spread=0.0)
def contagion(c, s, t):
    """中间一个人的情绪沿着线传给周围的人。spread 0–1 传到多少。"""
    pts = [(330 * COS(i * TAU / s.n - 1.57), 400 * SIN(i * TAU / s.n - 1.57)) for i in range(int(s.n))]
    for i, q in enumerate(pts):
        u = clamp(s.spread * 1.5 - i * .5 / s.n); seg(c, 0, 0, *q, 'dim', 7, .8, 0)
        if u:
            seg(c, 0, 0, q[0] * u, q[1] * u, s.hot, 11); dot(c, q[0] * ((t * .8 + i * .2) % 1) * u, q[1] * ((t * .8 + i * .2) % 1) * u, 13, s.hot)
    for i, q in enumerate([(0, 0)] + pts):
        hit = i == 0 or s.spread * 1.5 - (i - 1) * .5 / s.n >= 1; r = 104 if i == 0 else 84; h = s.hot if hit else s.role
        c.drawCircle(*q, r, fill(dark(ink(h), .82))); ring(c, *q, r + (5 * SIN(t * 8 + i) if hit else 0), h, 10); c.save(); c.clipPath(skia.Path().addCircle(*q, r - 4), doAntiAlias=True)
        c.drawCircle(q[0], q[1] - r * .18, r * .36, fill(ink(h), .9)); c.drawOval(oval(q[0], q[1] + r * .98, r * .72, r * .72), fill(ink(h), .9)); c.restore()


@sign(role='good', shut=0.0)
def door(c, s, t):
    """发光的门，后面透出光。shut 0–1 关上。"""
    g = rr(-230, -440, 230, 440, 10); k = 1 - s.shut; c.drawRRect(g, fill(ink(s.role), .16 + .5 * k)); glow_line(c, skia.Path().addRRect(g), s.role, 13); x = lerp(-90, 226, s.shut)
    p = poly((-226, -434), (x, -434 - 74 * k), (x, 434 + 74 * k), (-226, 434)); c.drawPath(p, fill(dark(ink('main'), .82))); glow_line(c, p, 'main', 11); dot(c, x - 34, 10, 14, 'alt')


@sign(role='main', hot='warn', on=1.0)
def siren(c, s, t):
    """警报灯，on 1 旋转发光，0 熄灭变安静。"""
    for i in range(12):
        g = i * TAU / 12 + t * 1.4; a = s.on * (.35 + .65 * (i % 2)); seg(c, 260 * COS(g), -60 + 260 * SIN(g), 470 * COS(g), -60 + 470 * SIN(g), s.hot, 17, a)
    p = skia.Path().moveTo(-170, 130).lineTo(-170, -40).cubicTo(-170, -260, 170, -260, 170, -40).lineTo(170, 130).close(); h = s.hot if s.on > .5 else s.role; c.drawPath(p, fill(dark(ink(h), .35 + .4 * (1 - s.on)))); glow_line(c, p, h, 13); b = rr(-240, 130, 240, 220, 22); c.drawRRect(b, fill('#0A0A12')); glow_line(c, skia.Path().addRRect(b), 'alt', 10)
    c.save(); c.translate(0, -30); c.scale(abs(COS(t * 4 * s.on)) * .9 + .1, 1); glow_line(c, poly((-60, 90), (-34, -80), (34, -80), (60, 90)), 'alt', 9); c.restore()


@sign(role='alt', speed=1.0)
def spiral(c, s, t):
    """转不出来的念头。"""
    glow_line(c, smooth([((10 + i * 5.2) * COS(i * .34 + t * 2 * s.speed), (10 + i * 5.2) * SIN(i * .34 + t * 2 * s.speed)) for i in range(84)]), s.role, 13)


@sign(role='main', hot='alt', way=1)
def tunnel(c, s, t):
    """往前冲的隧道，满屏。"""
    for i in range(9):
        k = ((i / 9 + t * .28 * s.way) % 1) ** 2.2; z = 60 + 1050 * k; c.save(); c.rotate(12 * SIN(t * .6) * (1 - k)); glow_line(c, skia.Path().addRRect(rr(-z * .62, -z, z * .62, z, 40 * (.2 + k))), s.role if i % 3 else s.hot, 3 + 12 * k, min(1, k * 5)); c.restore()
    for i in range(18):
        g = noise(i, 3) * TAU; k = ((noise(i, 5) + t * .5 * s.way) % 1) ** 2; seg(c, 900 * k * COS(g), 1300 * k * SIN(g), 900 * k * 1.12 * COS(g), 1300 * k * 1.12 * SIN(g), s.hot, 4, k, 0)


@sign(role='dim', hero='main', n=5, pose='walk', heropose='', gap=210, way=1, mine=-1)
def crowd(c, s, t):
    """一排人往前走。mine 是主角排第几（-1 没有），主角用亮色和 heropose；原点在脚下的地面。"""
    w = s.n * s.gap; order = sorted(range(int(s.n)), key=lambda i: i == s.mine)
    for i in order:
        x = (i * s.gap + (t * 60 * s.way if s.pose == 'walk' and s.mine < 0 else 0)) % w - w / 2 + s.gap / 2; me = i == s.mine; edge = clamp(min(w / 2 - abs(x), s.gap * .5) / (s.gap * .5)) if s.mine < 0 else 1
        c.save(); c.translate(x, 0); figure(c, pose_at((s.heropose or s.pose) if me else s.pose, t + i * .31, i), s.hero if me else s.role, t, edge, s.way, seed=i * .37); c.restore()
