"""S18 的数据面板和线框道具。强调色 A 由 film 传入（F.accent），其余只用灰白。"""
import math

import skia

from ..scene_kit import box, clamp, ease, fill, font, heart_path, lerp, line, linear, mix, noise, oval, poly, pop, radial, ramp, rr, smooth, text, trim

SIN = math.sin
W1, W2, DIM = '#F2F3F0', '#A3A8B0', '#5B616B'
MONO, BIG = 'JetBrainsMono-Bold', 'Anton-Regular'


def mono(c, s, x, y, size=26, h=W2, a=1.0, align='center', track=3):
    text(c, s, x, y, font(MONO, size), fill(h, a), align, track)


def panel(c, x0, y0, x1, y1, k=1.0, r=14):
    c.drawRRect(rr(x0, y0, x1, y1, r), fill('#14171C', .86 * k)); c.drawRRect(rr(x0, y0, x1, y1, r), line(W1, 3.2, .85 * k))


def chart(c, s, F):
    """左边一格格点亮的频率点阵，右边跟着长高的柱子。a、b 0–1。"""
    A = F.accent
    panel(c, -450, -190, 450, 190, ease(s.u / .3)); c.drawLine(-10, -160, -10, 160, line(DIM, 2.5))
    mono(c, s.left, -230, -132); mono(c, s.right, 220, -132)
    for i in range(35):
        x, y = -386 + (i % 7) * 52, -84 + (i // 7) * 54
        k = clamp(s.a * 38 - i)
        c.drawCircle(x, y, 13, line(DIM, 3))
        if k:
            c.drawCircle(x, y, 14 * pop(k), fill(A if i % 3 != 1 else W1))
    c.drawLine(40, 154, 420, 154, line(W1, 3))
    pts = []
    for i in range(6):
        h = (40 + i * i * 6 + i * 14) * ease(s.b * 2.2 - i * .22)
        x = 72 + i * 58
        c.drawRect(box(x, 154 - h, x + 36, 154), fill(mix('#3A4049', A, clamp(i / 5 * 1.2)))); c.drawRect(box(x, 154 - h, x + 36, 154), line(W1, 2.5, .7)); pts.append((x + 18, 134 - h))
    p = smooth(pts); c.drawPath(trim(p, s.b), line(W1, 5))
    if s.b > .95:
        x, y = pts[-1]; c.drawPath(poly((x - 24, y - 2), (x + 8, y - 16), (x - 2, y + 18), close=False), line(W1, 5))


def radar(c, s, F):
    """三角雷达图：三个指标 v1 v2 v3 依次撑开。"""
    A = F.accent
    ang = [-90, 30, 150]
    pt = lambda i, r: (math.cos(math.radians(ang[i])) * r, math.sin(math.radians(ang[i])) * r)
    for r in (70, 140, 210):
        c.drawPath(poly(*[pt(i, r) for i in range(3)]), line(DIM if r < 210 else W1, 3, .9))
    for i in range(3):
        c.drawLine(0, 0, *pt(i, 210), line(DIM, 2.5))
    v = [max(.05, x) * (1 + .02 * SIN(s.t * 5 + i)) for i, x in enumerate((s.v1, s.v2, s.v3))]
    p = poly(*[pt(i, 210 * v[i]) for i in range(3)]); c.drawPath(p, fill(A, .26)); c.drawPath(p, line(A, 8))
    for i, n in enumerate(s.names):
        on = ease((v[i] - .1) / .3)
        x, y = pt(i, 210 * v[i]); c.drawCircle(x, y, 13, fill(A)); c.drawCircle(x, y, 13 + 22 * abs(SIN(s.t * 3 + i)), line(A, 3, .5 * on))
        lx, ly = ((0, -300), (292, 176), (-292, 176))[i]
        mono(c, n, lx, ly, 27, W1 if on > .5 else W2); text(c, f'{round(v[i] * 100 / 1.02)} %', lx, ly + 58, font(BIG, 50), fill(A if on > .5 else DIM))


def ecg_mark(c, s, F):
    """心电条左边：心率数字；num 为 false 时换成跳动的心。"""
    if s.num:
        return text(c, str(round(s.rate)), -330, 52, font(BIG, 82), fill(W1))
    c.save(); c.translate(-330, 24); b = .95 + .12 * max(0, SIN(s.t * 7)); c.scale(b, b); _heart(c, F.accent, 6, True); c.restore()


def ecg(c, s, F):
    """心电条：rate 96→62，波形跟着变慢变缓。"""
    A = F.accent
    panel(c, -430, -92, 430, 92, ease(s.u / .3))
    mono(c, 'POULS' if F.fr else 'PULSE', -330, -38, 25); ecg_mark(c, s, F)
    k = clamp((s.rate - 60) / 36)
    c.save(); c.clipRect(box(-230, -86, 416, 86)); pts = []
    per = lerp(250, 130, k)
    for i in range(0, 647, 6):
        q = ((i + s.t * 210) % per) / per
        y = -18 * math.exp(-((q - .2) / .05) ** 2) + 20 * math.exp(-((q - .36) / .018) ** 2) - lerp(44, 74, k) * math.exp(-((q - .42) / .022) ** 2) + 28 * math.exp(-((q - .48) / .02) ** 2) - 16 * math.exp(-((q - .7) / .07) ** 2)
        pts.append((-230 + i, 14 + y))
    c.drawPath(poly(*pts, close=False), line(mix(W1, A, 1 - k), 6)); c.restore()


def organs(k, t, F, calm=0.0):
    """画在身体里面：脊柱、肋骨、心和肺。k 0–1 是扫描线走到哪里。"""
    A = F.accent

    def paint(c, j, P, n):
        c.save(); c.clipRect(box(-300, -900, 300, lerp(-800, 60, k)))
        h = mix(A, W1, .15)
        c.drawLine(*P(0, -30), *P(0, n), line(h, 7))
        for i in range(8):
            c.drawCircle(*P(0, 6 + i * n / 8), 7, fill(h))
        for i in range(5):
            w = 46 + 12 * SIN(i / 4 * math.pi); y = 34 + i * 25; b = 1 + .05 * SIN(t * lerp(6, 1.8, calm))
            for q in (-1, 1):
                c.drawPath(skia.Path().moveTo(*P(0, y)).quadTo(*P(q * w * 1.25 * b, y - 8), *P(q * w * .8 * b, y + 32)), line(W1, 4, .75))
        bt = 1 + .16 * abs(SIN(t * lerp(5.6, 2.6, calm))) ** 4
        x, y = P(20, 78); c.save(); c.translate(x, y); c.scale(bt * .62, bt * .62); p = skia.Path().moveTo(0, 42).cubicTo(-20, 22, -50, 6, -48, -20).cubicTo(-46, -48, -12, -48, 0, -24).cubicTo(12, -48, 46, -48, 48, -20).cubicTo(50, 6, 20, 22, 0, 42).close(); c.drawPath(p, fill(A)); c.restore()
        for s in 'LR':
            pts = [P(0, n), j['kn' + s], j['ft' + s]]; c.drawPath(poly(*pts, close=False), line(h, 4, .8))
            a = [P(0, 20), j['sh' + s], j['el' + s], j['ha' + s]]; c.drawPath(poly(*a, close=False), line(h, 4, .8))
            for q in (*pts[1:], *a[1:]):
                c.drawCircle(*q, 8, fill(h))
        c.restore()
    return paint


def scan(c, s, F):
    """横着扫过身体的光线。"""
    A = F.accent
    c.drawRect(box(-330, -70, 330, 0), linear((0, -70), (0, 0), [(0, A, 0), (1, A, .30)])); c.drawLine(-330, 0, 330, 0, line(A, 6))
    for q in (-1, 1):
        c.drawPath(poly((q * 330, -26), (q * 356, 0), (q * 330, 26), close=False), line(A, 6))


def rings(c, s, F):
    """从胸口慢慢扩散的呼吸圆。"""
    for i in range(4):
        k = (s.t * .28 + i / 4) % 1
        c.drawCircle(0, 0, 90 + 390 * k, line(F.accent if i % 2 else W1, 4, .8 * SIN(k * math.pi) * ease(s.u / .5)))


def _heart(c, h, w=5, solid=False, a=1.0):
    p = skia.Path().moveTo(0, 26).cubicTo(-12, 14, -32, 4, -30, -12).cubicTo(-28, -30, -8, -30, 0, -14).cubicTo(8, -30, 28, -30, 30, -12).cubicTo(32, 4, 12, 14, 0, 26).close()
    c.drawPath(p, fill(h, a) if solid else line(h, w, a))


def node(c, s, F):
    """带图标的圆形节点；on 之后点亮。icon: heart ear link。"""
    A = F.accent
    k = ease((s.t - s.on) / .25) if s.on else 0
    h = mix(DIM, A, k); b = 1 + .12 * SIN(clamp((s.t - s.on) / .35) * math.pi) if s.on else 1
    c.scale(b, b); c.drawCircle(0, 0, 66, fill('#14171C')); c.drawCircle(0, 0, 66, fill(A, .22 * k)); c.drawCircle(0, 0, 66, line(mix(DIM, W1, k), 4))
    if s.icon == 'heart':
        _heart(c, h, 6, k > .5)
    elif s.icon == 'ear':
        c.drawPath(smooth([(-16, 6), (-22, -18), (-2, -36), (22, -20), (16, 6), (2, 18), (-2, 34), (-18, 34)]), line(h, 7)); c.drawPath(smooth([(-6, -8), (2, -20), (10, -8), (2, 4)]), line(h, 5))
    elif s.icon == 'drop':
        c.drawPath(skia.Path().moveTo(0, -38).cubicTo(8, -16, 28, -2, 28, 14).cubicTo(28, 42, -28, 42, -28, 14).cubicTo(-28, -2, -8, -16, 0, -38).close(), line(h, 6))
    elif s.icon == 'lock':
        c.drawRRect(rr(-26, -6, 26, 32, 8), line(h, 6)); c.drawPath(skia.Path().moveTo(-16, -6).lineTo(-16, -18).cubicTo(-16, -40, 16, -40, 16, -18).lineTo(16, -6), line(h, 6))
    elif s.icon == 'talk':
        c.drawPath(skia.Path().moveTo(-34, -28).lineTo(34, -28).lineTo(34, 14).lineTo(-6, 14).lineTo(-22, 34).lineTo(-22, 14).lineTo(-34, 14).close(), line(h, 6)); c.drawLine(-18, -7, 18, -7, line(h, 5))
    elif s.icon == 'question':
        text(c, '?', 0, 30, font(BIG, 78), fill(h))
    elif s.icon == 'alarm':
        c.drawPath(skia.Path().moveTo(-22, 20).lineTo(-22, 0).cubicTo(-22, -30, 22, -30, 22, 0).lineTo(22, 20).close(), line(h, 6)); c.drawLine(-34, 30, 34, 30, line(h, 6))
    else:
        for q in (-1, 1):
            c.save(); c.translate(q * 15, q * -9); c.rotate(-30); c.drawRRect(rr(-22, -12, 22, 12, 12), line(h, 6)); c.restore()
    mono(c, s.text, 0, 112, 27, W1 if k > .5 else DIM)


def thread(c, s, F):
    """两人之间的连线：k 画出来多少，上面有光点来回走。"""
    w = s.w / 2
    p = skia.Path().moveTo(-w, 0).quadTo(0, 70 + 10 * SIN(s.t * 2), w, 0)
    c.drawPath(trim(p, s.k), line(F.accent, 8))
    if s.k > .95:
        m = skia.PathMeasure(p, False)
        for i in range(3):
            q = (s.t * .4 + i / 3) % 1; pos, _ = m.getPosTan(m.getLength() * q); c.drawCircle(pos.x(), pos.y(), 10, fill(W1))


def weight(c, s, F):
    """压在肩上的砝码，v 是压力百分比。"""
    k = .55 + .45 * s.v
    c.save(); c.scale(k, k); c.translate(0, -90 + 6 * SIN(s.t * 3)); c.drawArc(oval(0, -100, 52, 52), 160, 220, False, line(W1, 17)); c.drawArc(oval(0, -100, 52, 52), 160, 220, False, line('#23272F', 10))
    b = poly((-120, -76), (120, -76), (178, 90), (-178, 90)); c.drawPath(b, linear((0, -76), (0, 90), [(0, '#454C59'), (1, '#1D2128')])); c.drawPath(b, line(W1, 5)); mono(c, s.text, 0, -22, 27); text(c, f'{round(s.v * 100)} %' if s.num else 'KG', 0, 62, font(BIG, 80), fill(mix(F.accent, W1, s.v))); c.restore()
    if s.v < .9:
        for q in (-1, 1):
            for i in range(3):
                v = (s.t * 1.1 + i / 3) % 1; c.drawPath(smooth([(q * (150 + 60 * v + 10 * SIN(m + s.t * 4)), -40 - v * 130 - m * 16) for m in range(4)]), line(W2, 5, .7 * SIN(v * math.pi)))


def headbox(c, s, F):
    """朝左的侧脸，里面一团乱线慢慢理顺；下面是压力条。calm 0–1。"""
    A = F.accent
    p = skia.Path().moveTo(150, 330).lineTo(168, 170).cubicTo(330, 90, 360, -90, 270, -230).cubicTo(170, -370, -60, -380, -180, -260).cubicTo(-250, -190, -262, -110, -250, -50).lineTo(-312, 52).cubicTo(-318, 74, -290, 84, -262, 84).lineTo(-262, 118).cubicTo(-280, 130, -276, 144, -258, 150).cubicTo(-268, 176, -262, 226, -190, 226).lineTo(-112, 220).lineTo(-92, 330)
    c.drawPath(p, linear((-300, -300), (300, 300), [(0, '#2B3039'), (1, '#15181D')])); c.drawPath(p, line(W1, 6))
    k = s.calm
    c.save(); c.translate(30, -110)
    if k > .1:
        c.drawCircle(0, 0, 210, radial((0, 0), 210, [(0, A, .42 * k), (1, A, 0)]))
    pts = []
    for i in range(70):
        a = i * 1.21 + s.t * .6; r = 60 + 120 * noise(i, 3)
        x0, y0 = math.cos(a) * r * 1.15, SIN(a * 1.13) * r * .95
        g = i * .30 + s.t * .5; q = 12 + i * 2.35; x1, y1 = math.cos(g) * q * 1.05, SIN(g) * q
        pts.append((lerp(x0, x1, ease(k)), lerp(y0, y1, ease(k))))
    c.drawPath(smooth(pts), line(mix(W2, A, k), lerp(4.5, 7, k))); c.restore()
    mono(c, s.label, -300, 440, 28, W2, align='left')
    if s.num:
        text(c, f'{round(s.stress * 100)} %', 300, 446, font(BIG, 60), fill(W1), 'right')
    c.drawRRect(rr(-300, 470, 300, 506, 18), fill('#1C2026')); c.drawRRect(rr(-300, 470, 300, 506, 18), line(W1, 3, .7)); c.drawRRect(rr(-294, 476, -294 + 588 * max(.03, s.stress), 500, 12), fill(A))


def gears(c, s, F):
    for x, y, r, n, d, h, at in ((-70, 20, 76, 10, 1, W1, 0), (62, -48, 56, 8, -1.36, F.accent, .15), (72, 74, 42, 7, -1.8, W2, .3)):
        k = pop((s.u - at) / .3)
        if k <= 0:
            continue
        c.save(); c.translate(x, y); c.scale(k, k); c.rotate(s.t * 70 * d); p = skia.Path()
        for i in range(n * 4):
            a = i / (n * 4) * math.tau; q = r * (1.18 if i % 4 in (1, 2) else .94); f = (math.cos(a) * q, SIN(a) * q); p.lineTo(*f) if i else p.moveTo(*f)
        p.close(); c.drawPath(p, fill('#1B1F25')); c.drawPath(p, line(h, 5)); c.drawCircle(0, 0, r * .38, line(h, 5)); c.restore()


def road(c, s, F):
    """往后退的地面虚线和路牌，speed 越大退得越快。"""
    d = s.dist
    for i in range(-1, 14):
        x = (i * 110 - d % 110) - 660; c.drawLine(x, 40, x + 60, 40, line(W2, 5, .8))
    for i in range(4):
        x = (i * 460 - d * 1.0) % 1840 - 860
        c.drawLine(x, 0, x, -150, line(W1, 5)); b = poly((x - 70, -230), (x + 60, -230), (x + 96, -190), (x + 60, -150), (x - 70, -150)); c.drawPath(b, fill('#14171C')); c.drawPath(b, line(W1, 4)); mono(c, f'{int((d + x) / 460) + 2} KM', x + 4, -180, 27, W1)
    for i in range(6):
        y = -560 + i * 84; x = (noise(i, 2) * 1400 - d * (1.5 + noise(i, 3))) % 1500 - 750; c.drawLine(x, y, x + 150, y, line(F.accent if i % 3 == 0 else W2, 4, .5 * s.wind))


def cables(c, s, F):
    """四个写着字的滑轮箱用绳子拽着人。items: 出现时刻；pull 0–1 拉力。"""
    spots = ((-345, -400), (345, -400), (-355, -60), (355, -60))
    ends = ((-70, -10), (70, -10), (-86, 120), (86, 120))
    for i, ((x, y), (ex, ey), n, at) in enumerate(zip(spots, ends, s.names, s.ats)):
        k = ease((s.t - at) / .25)
        if not k:
            continue
        x *= 1 + .5 * (1 - pop((s.t - at) / .3))
        v = 5 * SIN(s.t * 39 + i * 2)
        p = skia.Path().moveTo(x * .74, y + 30).quadTo((x * .74 + ex) / 2 + v, (y + 30 + ey) / 2 + v, ex, ey)
        c.drawPath(p, line(F.accent, 6, k)); c.drawCircle(ex, ey, 12, fill(F.accent, k))
        c.save(); c.translate(x + SIN(s.t * 31 + i) * 2, y); panel(c, -136, -46, 136, 46, k, 10); mono(c, n, 0, 11, 30, W1, k); c.restore()


def badge24(c, s, F):
    """24 小时的时钟圈，指针不停地转。"""
    c.drawCircle(0, 0, 84, fill('#14171C')); c.drawCircle(0, 0, 84, line(W1, 4))
    for i in range(24):
        a = i / 24 * math.tau; c.drawLine(math.cos(a) * 66, SIN(a) * 66, math.cos(a) * 75, SIN(a) * 75, line(W2, 4))
    c.drawArc(oval(0, 0, 84, 84), -90, (s.t * 150) % 360, False, line(F.accent, 9)); text(c, '24/7', 0, 18, font(BIG, 48), fill(W1))


def dome(c, s, F):
    """透明的玻璃穹顶，k 画出来多少；light 是里面的光。"""
    R = 450
    c.save(); c.clipRect(box(-R, -R * 1.8, R, 0))
    c.drawCircle(0, 0, R, radial((0, -90), R, [(0, '#FFFFFF', .30 * s.light), (.6, '#C9D2D6', .12 * s.light), (1, '#C9D2D6', 0)])); c.restore()
    p = skia.Path().moveTo(-R, 0).cubicTo(-R, -R * .92, -R * .56, -R * 1.72, 0, -R * 1.72).cubicTo(R * .56, -R * 1.72, R, -R * .92, R, 0); c.drawPath(trim(p, s.k), line(W1, 7))
    if s.k > .6:
        a = ease((s.k - .6) / .4)
        for q in (.36, .72):
            e = skia.Path().moveTo(-R * q, 0).cubicTo(-R * q, -R * 1.02, -R * q * .55, -R * 1.72, 0, -R * 1.72).cubicTo(R * q * .55, -R * 1.72, R * q, -R * 1.02, R * q, 0); c.drawPath(e, line(W2, 3, .42 * a))
        for y, w in ((-.52, .965), (-1.12, .735)):
            c.drawLine(-R * w, y * R, R * w, y * R, line(W2, 3, .42 * a))
    c.drawLine(-R - 40, 0, lerp(-R - 40, R + 40, s.k), 0, line(W1, 7))
    for x, h in ((-390, 92), (392, 120)):            # 两株线框小植物
        g = ease((s.k - .7) / .3) * (1 + .02 * SIN(s.t * 2))
        if g:
            c.drawLine(x, 0, x, -h * g, line(F.accent, 5))
            for i in range(3):
                for q in (-1, 1):
                    y = -h * g * (.4 + .28 * i); c.drawPath(skia.Path().moveTo(x, y).quadTo(x + q * 26, y - 30 * g, x + q * 34 * g, y - 8).quadTo(x + q * 14, y + 6, x, y), line(F.accent, 4))


def storm(c, s, F):
    """穹顶外面的闪电和雨，打在玻璃上弹开。"""
    k = ease(s.u / .15) * (1 - s.leave)
    for i in range(44):
        q = (s.t * 1.9 + noise(i, 1)) % 1; x = -620 + noise(i, 2) * 1240; y = -960 + 1060 * q
        r = 450 * math.sqrt(max(0, 1 - (y / 774) ** 2)) if -774 < y < 0 else 0
        if abs(x) > r + 12 and y < -4:
            c.drawLine(x, y, x - 8, y + 34, line(W2, 4, .7 * k))
        elif abs(abs(x) - r) < 40:
            c.drawCircle(x, y, 5, fill(W1, .6 * k))
    f = 1 if SIN(s.t * 23) + SIN(s.t * 37) > -.6 else .25
    for q in (-1, 1):
        b = poly((q * 430, -900), (q * 372, -740), (q * 432, -728), (q * 356, -540), close=False); c.drawPath(b, line(W1, 9, k * f)); c.drawPath(b, line(F.accent, 4, k * f))
    c.save(); c.translate(0, -880); c.rotate(-3 + 2 * SIN(s.t * 30) * (1 - ease(s.u / .6))); panel(c, -140, -46, 140, 46, k, 10); mono(c, s.text, 0, 12, 34, W1, k); c.restore()


def wave(c, s, F):
    """能量线：从乱抖变成平稳的正弦。calm 0–1。"""
    pts = []
    for i in range(0, 91):
        x = -450 + i * 10; e = SIN(i / 90 * math.pi) ** .6
        r = (SIN(i * 1.9 + s.t * 21) * .6 + SIN(i * .83 - s.t * 15) + SIN(i * 3.1 + s.t * 9) * .5) * 40
        pts.append((x, lerp(r, 44 * SIN(i / 7.2 - s.t * 4.4), ease(s.calm)) * e))
    c.drawPath(poly(*pts, close=False), line(mix(W1, F.accent, s.calm), 8)); mono(c, s.text, 0, 128, 28)


def climb(c, s, F):
    """线框山坡：走过的一段变成强调色，山顶插旗。k 0–1。"""
    pts = [(-560, 360), (-380, 300), (-250, 316), (-90, 170), (30, 184), (170, 30), (270, 44), (400, -130), (560, -130)]
    p = poly(*pts, close=False); g = skia.Path(p); g.lineTo(560, 900); g.lineTo(-560, 900); g.close()
    c.drawPath(g, linear((0, -130), (0, 700), [(0, '#2A2F38', .9), (1, '#0E1013', 0)])); c.drawPath(p, line(W1, 7)); c.drawPath(trim(p, .10 + .78 * s.k), line(F.accent, 12))
    for a, b in zip(pts, pts[2:]):
        c.drawLine(*a, (a[0] + b[0]) / 2 + 30, 700, line(DIM, 2.5, .5))
    c.drawLine(470, -130, 470, -330, line(W1, 7)); w = [(470 + i * 14, -328 + 7 * SIN(i * .8 - s.t * 7)) for i in range(9)]
    f = skia.Path().moveTo(*w[0])
    for q in w[1:]:
        f.lineTo(*q)
    for x, y in reversed(w):
        f.lineTo(x, y + 74)
    f.close(); c.drawPath(f, fill(F.accent, .25 + .75 * ease((s.k - .9) / .1))); c.drawPath(f, line(W1, 4))
    for i in range(7):
        x = -390 + i * 130; on = s.k * 7.4 > i + .4; c.drawRRect(rr(x - 44, 560, x + 44, 640, 10), fill(F.accent, .9) if on else fill('#14171C')); c.drawRRect(rr(x - 44, 560, x + 44, 640, 10), line(W1, 3, .8)); mono(c, f'J{i + 1}' if F.fr else f'D{i + 1}', x, 611, 30, '#0E1013' if on else W2, track=0)


def climber(k):
    """climb 上某个进度的位置（脚底）。"""
    pts = [(-560, 360), (-380, 300), (-250, 316), (-90, 170), (30, 184), (170, 30), (270, 44), (400, -130), (560, -130)]
    n = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])]; d = sum(n) * (.10 + .78 * k)
    for a, b, m in zip(pts, pts[1:], n):
        if d <= m:
            return a[0] + (b[0] - a[0]) * d / m, a[1] + (b[1] - a[1]) * d / m
        d -= m
    return pts[-1]


def venn(c, s, F):
    """两个相交的圆：k 0→1，重点从左圆移到右圆。"""
    a = ease(s.u / .4); k = s.k
    c.drawCircle(-125, 0, 205, fill(W1, .10 * (1 - k))); c.drawCircle(125, 0, 205, fill(F.accent, .32 * k)); c.drawCircle(-125, 0, 205 * a, line(mix(W1, DIM, k), 6)); c.drawCircle(125, 0, 205 * a, line(mix(DIM, F.accent, k), 6 + 4 * k))
    mono(c, s.left, -196, 10, 29, mix(W1, DIM, k), a); mono(c, s.right, 196, 10, 29, mix(DIM, W1, k), a)
    if k > .02:
        c.drawLine(-310, 0, -310 + 226 * clamp(k * 2), 0, line(F.accent, 8))


def hearts(c, s, F):
    """一圈圈扩散的线框心。"""
    for i in range(4):
        k = (s.t * .42 + i / 4) % 1; c.save(); q = 2 + 13 * k; c.scale(q, q); _heart(c, F.accent if i % 2 else W1, 5 / q, a=ease(k / .12) * ease((1 - k) / .3)); c.restore()


def armchair(c, s, F):
    """扶手椅和落地灯。"""
    c.drawPath(poly((250, -560), (150, -560), (60, 0), (440, 0), (350, -560)), linear((0, -560), (0, 0), [(0, '#FFFFFF', .26), (1, '#FFFFFF', .02)])); c.drawLine(300, 0, 300, -640, line(W1, 6)); q = poly((240, -640), (360, -640), (404, -540), (196, -540)); c.drawPath(q, fill('#2B3039')); c.drawPath(q, line(W1, 5)); c.drawOval(oval(300, 0, 66, 12), line(W1, 5))
    for r, h in ((rr(-190, -390, 40, -60, 40), '#2B3039'), (rr(-200, -190, 150, -40, 26), '#20242B'), (rr(90, -250, 168, -40, 30), '#2B3039')):
        c.drawRRect(r, fill(h)); c.drawRRect(r, line(W1, 5))
    for x in (-160, 130):
        c.drawLine(x, -40, x, 0, line(W1, 9))


def scatter(c, s, F):
    """四周的去处；光点从那边收回来。k 0–1：0 往外散，1 往回收。"""
    spots = ((-365, -400), (365, -400), (-375, -40), (375, -40))
    for (x, y), n in zip(spots, s.names):
        c.save(); c.translate(x * .96, y); q = 1 - .6 * s.k; panel(c, -118, -40, 118, 40, q, 10); mono(c, n, 0, 10, 26, W1, q); c.restore()
        for i in range(6):
            v = (s.t * .55 + i / 6) % 1; v = v if s.k < .5 else 1 - v
            c.drawCircle(lerp(0, x * .74, v), lerp(0, y * .9, v), 9, fill(F.accent, SIN(v * math.pi)))
    c.drawCircle(0, 0, 70 + 26 * s.k + 6 * SIN(s.t * 4), line(F.accent, 6, s.k)); c.drawCircle(0, 0, 190, radial((0, 0), 190, [(0, F.accent, .5 * s.k), (1, F.accent, 0)]))


def void(fillk, t, F):
    """胸口的空洞：虚线心形，像水一样被填满。"""
    def paint(c, j, P, n):
        x, y = P(0, 92); c.save(); c.translate(x, y); c.scale(1.75, 1.75)
        p = skia.Path().moveTo(0, 26).cubicTo(-12, 14, -32, 4, -30, -12).cubicTo(-28, -30, -8, -30, 0, -14).cubicTo(8, -30, 28, -30, 30, -12).cubicTo(32, 4, 12, 14, 0, 26).close()
        c.drawPath(p, fill('#07080A')); c.save(); c.clipPath(p, doAntiAlias=True); lv = lerp(30, -34, fillk); w = [(i * 6 - 36, lv + 2.4 * SIN(i * .9 + t * 6)) for i in range(13)]; q = skia.Path().moveTo(-40, 40)
        for a in w:
            q.lineTo(*a)
        q.lineTo(40, 40); q.close(); c.drawPath(q, fill(F.accent)); c.restore()
        d = line(W1, 2.6); d.setPathEffect(skia.DashPathEffect.Make([6, 5], t * 14)); c.drawPath(p, d); c.restore()
    return paint


def bench(c, s, F):
    for y0, y1 in ((-196, -166), (-240, -212), (-116, -86)):
        c.drawRRect(rr(-250, y0, 250, y1, 8), fill('#23272F')); c.drawRRect(rr(-250, y0, 250, y1, 8), line(W1, 4))
    for x in (-200, 200):
        c.drawLine(x, -86, x, 0, line(W1, 8))


def vessel(c, s, F):
    """一段横着的血管，k 0–1 越收越窄，血细胞挤过去。"""
    w = lerp(120, 46, ease(s.k)); up = [(x, -lerp(120, w, math.exp(-(x / 230) ** 2)) + 5 * SIN(x * .02 + s.t * 3)) for x in range(-540, 541, 30)]; dn = [(x, -y) for x, y in up]
    c.drawPath(poly(*up, *dn[::-1]), linear((0, -120), (0, 120), [(0, '#2B3039'), (.5, '#14171C'), (1, '#2B3039')])); c.drawPath(smooth(up), line(W1, 6)); c.drawPath(smooth(dn), line(W1, 6))
    for i in range(12):
        x = ((i * 95 + s.t * 190) % 1140) - 570; m = lerp(120, w, math.exp(-(x / 230) ** 2)); c.drawOval(oval(x, m * .55 * (noise(i, 2) * 2 - 1), 24, 24 * m / 130), fill(F.accent, .85)); c.drawOval(oval(x, m * .55 * (noise(i, 2) * 2 - 1), 24, 24 * m / 130), line(W1, 3, .6))
    for d in (-1, 1):
        c.drawPath(poly((-26, d * (w + 74)), (0, d * (w + 40)), (26, d * (w + 74)), close=False), line(F.accent, 8, ease(s.k)))
    mono(c, s.text, 0, 206, 30, W1)


def levers(c, s, F):
    """两根推杆：names 上下写名字，v1 v2 推到多高。"""
    panel(c, -330, -230, 330, 230, ease(s.u / .3))
    for x, v, n, h in ((-150, s.v1, s.names[0], F.accent), (150, s.v2, s.names[1], W1)):
        c.drawRRect(rr(x - 13, -150, x + 13, 130, 13), fill('#1C2026')); c.drawRRect(rr(x - 13, -150, x + 13, 130, 13), line(W2, 3)); y = lerp(112, -132, v) + 3 * v * SIN(s.t * 31)
        c.drawRRect(rr(x - 13, y, x + 13, 130, 13), fill(h, .8)); c.drawRRect(rr(x - 62, y - 24, x + 62, y + 24, 12), fill('#14171C')); c.drawRRect(rr(x - 62, y - 24, x + 62, y + 24, 12), line(h, 6)); mono(c, n, x, 192, 32, W1)


PROPS = {f.__name__: f for f in (vessel, levers, chart, radar, ecg, scan, rings, node, thread, weight, headbox, gears, road, cables, badge24, dome, storm, wave, climb, venn, hearts, armchair, scatter, bench)}
DEFAULTS = dict(chart=dict(a=0.0, b=0.0, left='INTIMITÉ', right='REVENUS'), radar=dict(v1=0.0, v2=0.0, v3=0.0, names=['A', 'B', 'C']), ecg=dict(num=True, rate=96.0), node=dict(on=0, icon='heart', text=''), thread=dict(k=0.0, w=300), weight=dict(num=True, v=.92, text='PRESSION'),
                headbox=dict(calm=0.0, stress=.9, label='STRESS', num=True), vessel=dict(k=0.0, text=''), levers=dict(v1=0.0, v2=0.0, names=['', '']), road=dict(dist=0.0, wind=0.0), cables=dict(names=['', '', '', ''], ats=[0, 0, 0, 0]), dome=dict(k=0.0, light=0.0), storm=dict(text='CONFLIT'), wave=dict(calm=0.0, text='ÉNERGIE'), climb=dict(k=0.0), venn=dict(k=0.0, left='', right=''),
                scatter=dict(k=0.0, names=['', '', '', '']))
