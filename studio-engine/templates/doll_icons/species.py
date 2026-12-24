"""S02 的另外三种形象：sea 海里的章鱼和刺豚，robot 机器人，garden 仙人掌和蘑菇；每种配一个自己的舞台。
形象和默认人偶用同一套动作：hands 给出两只手的位置，sizes 给出身体宽、总高。"""
import math

import numpy as np
import skia

from .kit import col, fill, line

SIN = math.sin
SIZES = {'octo': (190, 430, 100, 96), 'puffer': (270, 330, 135, 110), 'jelly': (200, 400, 100, 80),
         'tv': (190, 470, 96, 74), 'orb': (250, 340, 110, 80), 'cactus': (170, 460, 80, 80), 'shroom': (210, 370, 150, 90)}
Oval = skia.Rect.MakeLTRB


def rr(x, y, x2, y2, r):
    return skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x, y, x2, y2), r, r)


def shade(h, k):
    v = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    v = [x * k if k <= 1 else x + (255 - x) * (k - 1) for x in v]
    return '#' + ''.join(f'{round(x):02X}' for x in v)


def down(top, low, y0, y1):
    return skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear([(0, y0), (0, y1)], [col(top), col(low)]))


def eyes_of(c, eyes, gaze, t, seed, gap, y, size, ink='#14151F', white=False, light=None):
    """眼睛：open closed happy sad。white 为真时是大白眼珠，light 是屏幕上发光的眼睛颜色。"""
    gx, gy = gaze; b = (t + seed * 1.37) % 3.1; lid = 1 - SIN(min(1, b / .17) * math.pi) * .92 if b < .17 else 1; h = light or ink
    for s in (-1, 1):
        x = s * gap + gx * .7
        if eyes == 'closed':
            c.drawLine(x - size, y, x + size, y, line(h, size * .42))
        elif eyes == 'happy':
            c.drawPath(skia.Path().moveTo(x - size, y + size * .5).quadTo(x, y - size * 1.1, x + size, y + size * .5), line(h, size * .45))
        elif white:
            c.drawOval(Oval(x - size, y - size * 1.1 * lid, x + size, y + size * 1.1 * lid), fill('#FFFFFF')); c.drawOval(Oval(x + gx * .5 - size * .55, y + gy * .5 - size * .62 * lid, x + gx * .5 + size * .55, y + gy * .5 + size * .62 * lid), fill(ink)); c.drawCircle(x + gx * .5 + size * .18, y + gy * .5 - size * .25, size * .18 * lid, fill('#FFFFFF'))
        elif light:
            c.drawRRect(rr(x - size * .62, y + gy - size * lid, x + size * .62, y + gy + size * lid, size * .4), fill(h))
        else:
            c.drawOval(Oval(x - size * .7, y + gy - size * lid, x + size * .7, y + gy + size * lid), fill(h)); c.drawCircle(x + size * .2, y + gy - size * .4 * lid, size * .22, fill('#FFFFFF'))
        if eyes == 'sad':
            c.drawLine(x - s * size * 1.3, y - size * 1.7, x + s * size * 1.0, y - size * 1.25 - size * .8, line(h, size * .38)) if 0 else c.drawLine(x + s * size * 1.2, y - size * 1.25, x - s * size * .9, y - size * 1.95, line(h, size * .38))


def limb(c, S, H, w, h, tip, joint=0.0):
    """一条手臂，中间自然下垂。"""
    d = math.hypot(H[0] - S[0], H[1] - S[1]); out = (1 if S[0] > 0 else -1) * max(0, 160 - d) * .35
    m = ((S[0] + H[0]) / 2 + out, (S[1] + H[1]) / 2 + max(0, 150 - d) * .3); p = skia.Path().moveTo(*S)
    if joint:
        p.lineTo(*m).lineTo(*H)
    else:
        p.quadTo(*m, *H)
    c.drawPath(p, line(shade(h, .35), w + 9)); c.drawPath(p, line(h, w))
    if joint:
        c.drawCircle(*m, w * .72, fill(shade(h, .6)))
    tip(H)


def specs(c, gap, y, r, h='#FFE9A8'):
    for s in (-1, 1):
        c.drawCircle(s * gap, y, r, line(h, 7))
    c.drawLine(-gap + r, y, gap - r, y, line(h, 7))


def creature(c, who, eyes, gaze, t, seed, hands, tilt, slump):
    kind, body = who['kind'], who['color']; trim = who.get('trim') or shade(body, .6); w, h = SIZES[kind][:2]; hi, lo = shade(body, 1.25), shade(body, .78)
    drop = slump * 18; face = lambda: (c.translate(0, drop), c.rotate(tilt * .7)); glasses = who.get('glasses')
    if kind in ('octo', 'jelly', 'puffer'):
        c.translate(0, -26 + 13 * SIN(t * 1.8 + seed))          # 浮在水里
    if kind == 'octo':
        for i in range(6):                           # 触手一直在摆
            x = -78 + i * 31; p = skia.Path().moveTo(x * .8, -150)
            for q in range(1, 9):
                p.lineTo(x * (.8 + q * .06) + 5 * q * SIN(t * 3 - q * .7 + i) * .62, -150 + q * 18)
            c.drawPath(p, line(lo if i % 2 else body, 30))
        limb(c, (64, -178), hands[0] if hands[0][0] > 0 else hands[1], 27, body, lambda H: c.drawCircle(*H, 19, fill(trim))); limb(c, (-64, -178), hands[1] if hands[0][0] > 0 else hands[0], 27, body, lambda H: c.drawCircle(*H, 19, fill(trim)))
        c.save(); c.translate(0, -262); face(); p = skia.Path().moveTo(-74, 118).cubicTo(-84, 60, -122, 40, -122, -40).cubicTo(-122, -128, -66, -168, 0, -168).cubicTo(66, -168, 122, -128, 122, -40).cubicTo(122, 40, 84, 60, 74, 118).close(); c.drawPath(p, down(hi, body, -168, 110))
        for x, y, r in ((-62, -108, 17), (-26, -134, 11), (66, -98, 13), (84, -58, 8)):
            c.drawCircle(x, y, r, fill(trim, .8))
        eyes_of(c, eyes, gaze, t, seed, 42, 0, 27, white=True)
        c.drawPath(skia.Path().moveTo(-12, 50).quadTo(0, 62 if eyes != 'sad' else 42, 12, 50), line('#14151F', 6))
        if glasses:
            specs(c, 42, 0, 38)
        c.restore()
    elif kind == 'puffer':
        c.save(); c.translate(0, -170); face()
        for i in range(18):
            a = i / 18 * math.tau; r = 148 + 9 * SIN(t * 2.2 + i); c.drawPath(skia.Path().moveTo(math.cos(a - .09) * 122, SIN(a - .09) * 106).lineTo(math.cos(a) * r, SIN(a) * r * .87).lineTo(math.cos(a + .09) * 122, SIN(a + .09) * 106).close(), fill(trim))
        q = 1 if hands[0][0] > 0 else -1; k = 8 * SIN(t * 5); c.drawPath(skia.Path().moveTo(-q * 116, 0).lineTo(-q * 206, -58 + k).quadTo(-q * 176, 0, -q * 206, 58 - k).close(), fill(trim))
        c.drawOval(Oval(-132, -114, 132, 114), down(hi, body, -114, 114)); c.save(); o = skia.Path(); o.addOval(Oval(-132, -114, 132, 114)); c.clipPath(o, doAntiAlias=True); c.drawOval(Oval(-112, 34, 112, 190), fill('#FFFFFF', .72))
        for x, y in ((-70, -74), (-20, -92), (36, -84), (84, -58)):
            c.drawCircle(x, y, 9, fill(trim, .75))
        c.restore(); eyes_of(c, eyes, gaze, t, seed, 58, -12, 32, white=True)
        c.drawOval(Oval(-17, 34, 17, 56), fill('#8E2F4A')) if eyes != 'sad' else c.drawPath(skia.Path().moveTo(-16, 54).quadTo(0, 38, 16, 54), line('#8E2F4A', 7))
        for s in (-1, 1):
            c.drawOval(Oval(s * 96 - 17, 14, s * 96 + 17, 34), fill('#FF6F91', .5))
        c.restore()
        for H in hands:
            s = 1 if H[0] > 0 else -1; limb(c, (s * 116, -150), H, 23, trim, lambda H: c.drawOval(Oval(H[0] - 25, H[1] - 19, H[0] + 25, H[1] + 19), fill(shade(trim, 1.2))))
    elif kind == 'jelly':
        for i in range(5):
            p = skia.Path().moveTo(-64 + i * 32, -230)
            for q in range(1, 12):
                p.lineTo(-64 + i * 32 + 13 * SIN(t * 2.4 - q * .6 + i), -230 + q * 19)
            c.drawPath(p, line(trim, 11, .8))
        for H in hands:
            limb(c, ((60 if H[0] > 0 else -60), -236), H, 18, body, lambda H: c.drawCircle(*H, 15, fill(hi)))
        c.save(); c.translate(0, -280); face(); p = skia.Path().moveTo(-112, 50).cubicTo(-126, -150, 126, -150, 112, 50)
        for i in range(5):
            x = 112 - i * 44.8; p.quadTo(x - 22, 78, x - 44.8, 50)
        c.drawPath(p, down(hi, lo, -110, 60)); eyes_of(c, eyes, gaze, t, seed, 34, 0, 16); c.restore()
    elif kind == 'tv':
        for s in (-1, 1):
            c.drawLine(s * 40, -120, s * 40, -26, line(shade(body, .5), 24)); c.drawRRect(rr(s * 40 - 38, -34, s * 40 + 38, 0, 12), fill(trim))
            for y in (-96, -72, -48):
                c.drawLine(s * 40 - 14, y, s * 40 + 14, y, line(shade(body, .3), 5))
        c.drawRRect(rr(-88, -290, 88, -104, 26), down(hi, lo, -290, -104)); c.drawRRect(rr(-52, -254, 52, -176, 12), fill('#141A2E'))
        p = skia.Path().moveTo(-44, -214)
        for i in range(1, 23):
            p.lineTo(-44 + i * 4, -214 - 24 * math.exp(-((i - 11 + 7 * SIN(t * 2)) / 2) ** 2) * SIN(i * 2.2))
        c.drawPath(p, line('#7BFFB0', 5))
        for i, q in enumerate(('#FF6B78', '#FFD25C', '#7BE36A')):
            c.drawCircle(-34 + i * 34, -142, 10, fill(q, 1 if int(t * 2.5) % 3 == i else .4))
        for H in hands:
            s = 1 if H[0] > 0 else -1; c.drawCircle(s * 92, -256, 20, fill(trim)); limb(c, (s * 92, -256), H, 20, shade(body, .72), lambda H: (c.drawCircle(*H, 21, fill(trim)), c.drawCircle(*H, 9, fill('#141A2E'))), 1)
        c.save(); c.translate(0, -384); face(); c.drawLine(0, 60, 0, 104, line(shade(body, .5), 30))
        for s in (-1, 1):
            a = s * (46 + 5 * SIN(t * 3)); c.drawLine(s * 16, -70, a, -124, line(shade(body, .7), 8)); c.drawCircle(a, -126, 12, fill('#FF6B78' if int(t * 2 + s) % 2 else '#FFD25C')); c.drawRRect(rr(s * 116 - 13, -28, s * 116 + 13, 28, 8), fill(trim))
        c.drawRRect(rr(-112, -78, 112, 78, 28), down(hi, lo, -78, 78)); c.drawRRect(rr(-90, -56, 90, 56, 18), fill('#101629')); eyes_of(c, eyes, gaze, t, seed, 38, -8, 19, light=who.get('screen', '#7BF3FF'))
        c.drawPath(skia.Path().moveTo(-15, 30).quadTo(0, 42 if eyes != 'sad' else 20, 15, 30), line(who.get('screen', '#7BF3FF'), 6))
        if glasses:
            c.drawRRect(rr(-104, -98, 104, -70, 8), fill('#F4F5FA')); c.drawRRect(rr(-66, -128, 66, -90, 10), fill('#F4F5FA')); c.drawLine(-9, -108, 9, -108, line('#FF6B78', 8)); c.drawLine(0, -117, 0, -99, line('#FF6B78', 8))
        c.restore()
    elif kind == 'orb':
        c.drawCircle(0, -46, 46, fill('#20263D')); c.drawCircle(0, -46, 46, line(trim, 11))
        for i in range(3):
            a = t * 2 + i * 2.1; c.drawLine(0, -46, 34 * math.cos(a), -46 + 34 * SIN(a), line(trim, 7))
        for H in hands:
            s = 1 if H[0] > 0 else -1; c.drawCircle(s * 118, -190, 19, fill(trim)); limb(c, (s * 118, -190), H, 19, shade(body, .72), lambda H: (c.drawCircle(*H, 21, fill(trim)), c.drawCircle(*H, 9, fill('#141A2E'))), 1)
        c.save(); c.translate(0, -204); face(); o = Oval(-126, -124, 126, 124); c.drawOval(o, down(hi, lo, -124, 124)); c.save(); p = skia.Path(); p.addOval(o); c.clipPath(p, doAntiAlias=True); c.drawRect(skia.Rect.MakeLTRB(-140, 58, 140, 86), fill(trim)); c.restore()
        c.drawRRect(rr(-96, -56, 96, 32, 44), fill('#101629')); eyes_of(c, eyes, gaze, t, seed, 42, -12, 21, light=who.get('screen', '#FFD25C'))
        c.drawLine(0, -122, 0, -160, line(shade(body, .7), 8)); c.drawCircle(0, -164, 13, fill('#7BE36A' if int(t * 2) % 2 else '#FF6B78')); c.restore()
    elif kind == 'cactus':
        c.drawPath(skia.Path().moveTo(-86, -112).lineTo(86, -112).lineTo(66, 0).lineTo(-66, 0).close(), down(shade(trim, 1.15), trim, -112, 0)); c.drawRRect(rr(-98, -136, 98, -98, 8), fill(shade(trim, 1.2)))
        for x in (-44, 0, 44):
            c.drawPath(skia.Path().moveTo(x - 16, -40).lineTo(x, -72).lineTo(x + 16, -40).close(), fill('#FFF3DC', .85))
        for H in hands:
            s = 1 if H[0] > 0 else -1; limb(c, (s * 62, -238), H, 40, lo, lambda H: c.drawCircle(*H, 23, fill(hi)))
        c.save(); c.translate(0, -134); c.rotate(tilt * .5); c.translate(0, drop); c.drawRRect(rr(-80, -300, 80, 20, 80), down(hi, lo, -300, 0))
        for x in (-48, 0, 48):
            c.drawLine(x, -262 if x else -280, x, 0, line(shade(body, .66), 5))
        for i in range(12):
            x, y = (-64 + 42 * (i % 4), -60 - 70 * (i // 4)) if i < 8 else (-50 + 33 * (i - 8), -262); c.drawLine(x, y, x + 6, y - 12, line('#FFFFFF', 4))
        a = SIN(t * 1.8 + seed) * 8; c.save(); c.translate(26, -296); c.rotate(a)
        for i in range(6):
            c.save(); c.rotate(i * 60); c.drawOval(Oval(-13, -42, 13, -4), fill(who.get('flower', '#FF6FA3'))); c.restore()
        c.drawCircle(0, 0, 13, fill('#FFD25C')); c.restore(); eyes_of(c, eyes, gaze, t, seed, 32, -186, 17)
        for s in (-1, 1):
            c.drawOval(Oval(s * 56 - 14, -164, s * 56 + 14, -148), fill('#FF7F8E', .6))
        c.drawPath(skia.Path().moveTo(-11, -156).quadTo(0, -142 if eyes != 'sad' else -166, 11, -156), line('#14151F', 6))
        if glasses:
            specs(c, 32, -186, 27, '#FFF3DC')
        c.restore()
    elif kind == 'shroom':
        for H in hands:
            s = 1 if H[0] > 0 else -1; limb(c, (s * 70, -112), H, 24, '#F6E3CC', lambda H: c.drawCircle(*H, 19, fill('#FFF6E6')))
        c.drawPath(skia.Path().moveTo(-72, -220).cubicTo(-80, -120, -112, -30, -84, 0).lineTo(84, 0).cubicTo(112, -30, 80, -120, 72, -220).close(), down('#FFF6E6', '#E9CDB0', -220, 0)); eyes_of(c, eyes, gaze, t, seed, 32, -132, 17)
        for s in (-1, 1):
            c.drawOval(Oval(s * 58 - 15, -112, s * 58 + 15, -94), fill('#FF7F8E', .6))
        c.drawPath(skia.Path().moveTo(-11, -100).quadTo(0, -86 if eyes != 'sad' else -112, 11, -100), line('#14151F', 6))
        if glasses:
            specs(c, 32, -132, 27, '#7A4A35')
        c.save(); c.translate(0, -196 + drop); c.rotate(tilt); p = skia.Path().moveTo(-168, 20).cubicTo(-172, -190, 172, -190, 168, 20).quadTo(0, 58, -168, 20).close(); c.drawPath(p, down(hi, body, -140, 40)); c.save(); c.clipPath(p, doAntiAlias=True)
        for x, y, r in ((-92, -58, 27), (-18, -100, 21), (56, -48, 31), (124, -14, 20), (-140, 6, 17), (-30, -10, 15)):
            c.drawOval(Oval(x - r, y - r * .86, x + r, y + r * .86), fill('#FFFFFF', .92))
        c.restore(); c.restore()


# ---------------------------------------------------------------- 舞台
def grad(c, W, H, stops):
    c.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Dither=True, Shader=skia.GradientShader.MakeLinear([(0, 0), (0, H)], [col(h) for _, h in stops], [p for p, _ in stops])))


def glow(c, x, y, r, h, a):
    c.drawCircle(x, y, r, skia.Paint(Dither=True, Shader=skia.GradientShader.MakeRadial((x, y), r, [col(h, a), col(h, 0)])))


def hills(c, W, H, y, amp, h, seed):
    p = skia.Path().moveTo(-10, H)
    for i in range(61):
        x = W * i / 60; p.lineTo(x, y + amp * (SIN(x * .006 + seed) + .5 * SIN(x * .013 + seed * 2)))
    c.drawPath(p.lineTo(W + 10, H).close(), fill(h))


def sea(c, W, H, g, rnd):
    grad(c, W, H, [(0, '#0B6E8F'), (.45, '#0A4A78'), (1, '#071F45')])
    for i in range(6):                               # 水面照下来的光
        x = W * (.02 + .2 * i); c.drawPath(skia.Path().moveTo(x, -10).lineTo(x + 90, -10).lineTo(x + 40 + 60 * i, H * .7).lineTo(x - 190 + 60 * i, H * .7).close(), skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear([(0, 0), (0, H * .7)], [col('#8FF3FF', .20), col('#8FF3FF', 0)])))
    hills(c, W, H, g - 120, 26, '#0C3C66', 1.3); hills(c, W, H, g - 12, 15, '#D9B679', 2.4); hills(c, W, H, g + 90, 15, '#C49A5E', 4.1)
    for x, h, s in ((60, '#FF6F91', 1.2), (1010, '#FF9E5E', 1.35), (540, '#B07BE0', .62)):      # 珊瑚
        c.save(); c.translate(x, g + 14); c.scale(s, s)
        for a, l in ((-34, 120), (-12, 176), (12, 150), (36, 108)):
            c.save(); c.rotate(a); c.drawLine(0, 0, 0, -l, line(h, 25)); c.drawLine(0, -l * .55, 34, -l * .82, line(h, 18)); c.restore()
        c.restore()


def space(c, W, H, g, rnd):
    grad(c, W, H, [(0, '#1A0F45'), (.5, '#3B1C78'), (1, '#7A2E8E')]); glow(c, W * .2, H * .36, 620, '#FF5FC8', .30)
    for _ in range(150):
        c.drawCircle(W * rnd.random(), g * rnd.random(), 1.2 + 3 * rnd.random() ** 3, fill('#FFFFFF', .3 + .7 * rnd.random()))
    x, y, r = W * .5, H * .43, 300; c.drawCircle(x, y, r, down('#FFB36B', '#C2447E', y - r, y + r)); c.save(); p = skia.Path(); p.addCircle(x, y, r); c.clipPath(p, doAntiAlias=True)      # 带环的大行星
    for i, q in enumerate((-190, -90, 20, 120, 210)):
        c.drawOval(Oval(x - 420, y + q - 26, x + 420, y + q + 26), fill('#FFE0B0' if i % 2 else '#8E2F78', .22))
    c.restore(); c.save(); c.translate(x, y); c.rotate(-16); c.drawArc(Oval(-500, -96, 500, 96), -12, 204, False, line('#FFD9A0', 20, .8)); c.drawArc(Oval(-445, -76, 445, 76), -12, 204, False, line('#FF9EC4', 10, .7)); c.restore()
    hills(c, W, H, g - 36, 16, '#5A4A9A', .6); hills(c, W, H, g + 40, 10, '#7566BE', 3)
    for x, y, r in ((140, 1640, 110), (560, 1720, 150), (930, 1620, 90), (780, 1830, 120), (240, 1850, 100)):
        c.drawOval(Oval(x - r, y - r * .22, x + r, y + r * .22), fill('#4C3D88')); c.drawOval(Oval(x - r, y - r * .22 + 9, x + r, y + r * .22 + 7), fill('#6456AC'))


def garden(c, W, H, g, rnd):
    grad(c, W, H, [(0, '#5A2A6E'), (.35, '#D9527A'), (.62, '#FF9A5E'), (.8, '#FFD27A')]); glow(c, W * .5, g - 150, 620, '#FFF0B0', .75); c.drawCircle(W * .5, g - 150, 235, fill('#FFF3C4'))
    hills(c, W, H, g - 170, 52, '#B5486E', .4); hills(c, W, H, g - 70, 28, '#7E3A66', 2.2); hills(c, W, H, g - 6, 9, '#3F6B4A', 1); hills(c, W, H, g + 120, 14, '#2F5540', 3.3)
    for i in range(40):
        x, y = W * rnd.random(), g + 20 + 330 * rnd.random(); c.drawPath(skia.Path().moveTo(x - 10, y - 24).lineTo(x, y).lineTo(x + 12, y - 28), line('#5C9A5E', 6))
        if i % 4 == 0:
            c.drawCircle(x, y - 34, 11, fill(('#FFB3C4', '#FFF3C4', '#FF8E5E')[i % 3])); c.drawCircle(x, y - 34, 4, fill('#FFD25C'))


STAGES = dict(sea=sea, space=space, garden=garden)


def stage(name, W, H, ground):
    s = skia.Surface(W, H)
    with s as c:
        STAGES[name](c, W, H, ground, np.random.default_rng(5))
        # 压成夜里：这个画风的爆款都是黑底，角色自己发光才跳得出来。脚边留一小片光
        dark = {'sea': '#010816', 'space': '#05020F', 'garden': '#0B0518'}[name]
        c.drawPaint(skia.Paint(Shader=skia.GradientShader.MakeRadial((W / 2, ground - 120), H * .62, [col(dark, .42), col(dark, .70), col(dark, .88)], [0, .5, 1])))
    return s.makeImageSnapshot()


def drift(c, name, W, H, t):
    """舞台上一直在动的小东西：气泡、流星、花瓣。"""
    if name == 'sea':
        for i in range(16):
            k = (t * (.05 + .03 * (i % 3)) + i * .173) % 1; x = W * ((i * .377) % 1) + 16 * SIN(t * 1.6 + i); r = 6 + 5 * (i % 4); y = H * (.92 - k)
            c.drawCircle(x, y, r, line('#BFF6FF', 3, .55)); c.drawCircle(x - r * .3, y - r * .3, r * .2, fill('#FFFFFF', .7))
    elif name == 'space':
        for i in range(3):
            k = (t * .22 + i / 3) % 1; x, y = W * (1.1 - 1.3 * k), H * (.02 + .10 * i + .16 * k); c.drawLine(x, y, x + 100, y - 44, line('#FFFFFF', 5, .7 * SIN(k * math.pi)))
    else:
        for i in range(14):
            k = (t * .06 + i * .131) % 1; x = (W * ((i * .417) % 1) + 170 * k) % W; c.save(); c.translate(x + 26 * SIN(t + i), H * (.08 + .8 * k)); c.rotate(t * 60 + i * 50); c.drawOval(Oval(-6, -12, 6, 12), fill('#FFC4D6', .75 * SIN(k * math.pi))); c.restore()


def frame(c, name, r, t):
    """图标的底托：气泡、全息屏、木牌。原点在图标中心。"""
    if name == 'sea':
        c.drawCircle(0, 0, r * 1.22, fill('#BFF6FF', .16)); c.drawCircle(0, 0, r * 1.22, line('#D9FBFF', 5, .8)); c.drawArc(Oval(-r * .98, -r * .98, r * .98, r * .98), 200, 50, False, line('#FFFFFF', 9, .85))
    elif name == 'space':
        a = r * 1.16; c.drawRRect(rr(-a, -a, a, a, 26), fill('#120B33', .72)); c.drawRRect(rr(-a, -a, a, a, 26), line('#7BF3FF', 5))
        for s in (-1, 1):
            c.drawLine(s * a * .5, a, s * a * .5, a + 13, line('#7BF3FF', 8))
    else:
        a = r * 1.14; c.drawLine(-a * .6, -a, -a * .6, -a - 26, line("#FFF3DC", 5)); c.drawLine(a * .6, -a, a * .6, -a - 26, line("#FFF3DC", 5)); c.drawRRect(rr(-a, -a, a, a, 20), fill('#7A4A35')); c.drawRRect(rr(-a + 9, -a + 9, a - 9, a - 9, 14), fill('#5A3448'))
