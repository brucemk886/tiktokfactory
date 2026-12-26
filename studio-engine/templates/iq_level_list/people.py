"""S22 的角色。四种：human 黑皮肤小人，critter 小动物，bot 机器人，monster 小怪物。原点在脚下，高约 330。
身体结构一样（圆头、纯色上衣、细胳膊细腿、一圈很细的轮廓光），所以每个姿势四种都能用。"""
import math

import skia

from ..scene_kit import dark, ease, fill, lerp, light, line, mix, oval, poly, rr, smooth

SIN, COS = math.sin, math.cos
# 左上臂、左前臂、右上臂、右前臂：0 向下，正数往外抬，前臂叠加在上臂上
POSES = {
    'stand': (13, -8, 13, -8), 'hips': (48, -98, 48, -98), 'cross': (30, -122, 30, -122), 'up': (150, 10, 150, 10), 'cheer': (136, 26, 136, 26), 'shrug': (44, 70, 44, 70),
    'wave': (13, -8, 140, 24), 'point': (13, -8, 92, 4), 'hold': (26, -92, 26, -92), 'phone': (18, -104, 30, -112), 'think': (26, -110, 40, -172), 'heads': (112, 100, 112, 100),
    'slump': (5, -3, 5, -3), 'talk': (16, -12, 54, 48), 'write': (22, -88, 52, -80), 'type': (34, -76, 34, -76), 'reach': (20, -40, 74, 6), 'walk': (13, -8, 13, -8), 'stop': (13, -8, 84, 60), 'freeze': (62, 40, 62, 40),
}
WAVES = {'wave': 13, 'talk': 8, 'cheer': 9, 'write': 5, 'type': 6}
MOODS = ('calm', 'happy', 'sad', 'worried', 'wide', 'closed', 'half', 'angry', 'talk', 'smug', 'dizzy')


def face(c, d, x, y, z, mood, t, seed, talk, ink='#FFFFFF', cut='#14101E', pupil=False, lid=None):
    """白眼睛白嘴巴。z 是整体大小。"""
    c.save(); c.translate(x, y); c.scale(z, z); b = (t + seed * 1.7) % 3.3; blink = b < .12 and mood not in ('wide', 'dizzy'); p = line(ink, 6)
    n = 1 if d.get('eyes') == 1 else 2
    for s in ((0,) if n == 1 else (-1, 1)):
        ex = s * 23; r = (12, 17) if n == 2 else (22, 24)
        if mood == 'dizzy':
            q = smooth([(ex + k * 1.1 * SIN(k * .9 + t * 6), -6 + k * 1.1 * COS(k * .9 + t * 6)) for k in range(14)]); c.drawPath(q, line(ink, 4)); continue
        if mood in ('closed', 'happy') or blink:
            q = skia.Path().moveTo(ex - 12, -6).quadTo(ex, -20 if mood == 'happy' else 5, ex + 12, -6); c.drawPath(q, p); continue
        k = 1.28 if mood == 'wide' else 1; c.drawOval(oval(ex, -8, r[0] * k, r[1] * k), fill(ink))
        if pupil or mood == 'wide': c.drawCircle(ex + (3 * SIN(t * 1.1) if mood != 'wide' else 0), -7, 6 if mood != 'wide' else 5, fill(cut))
        if mood in ('half', 'smug'): c.drawRect(skia.Rect.MakeLTRB(ex - 26, -40, ex + 26, -10), fill(lid or cut)); c.drawLine(ex - 14, -10, ex + 14, -10, p)
        if mood in ('worried', 'sad', 'angry'):
            g = -1 if mood == 'angry' else 1; c.drawLine(ex - 13, -36 + (g * 8 if s <= 0 else 0) - 2, ex + 13, -36 + (g * 8 if s > 0 else 0) - 2, p)
    if talk or mood == 'talk':
        c.drawOval(oval(0, 27, 12, 4 + 9 * abs(SIN(t * 11 + seed))), fill(ink))
    elif mood == 'wide': c.drawOval(oval(0, 28, 9, 11), fill(ink))
    else:
        q = {'calm': (0, 0), 'happy': (15, -2), 'sad': (-12, 6), 'worried': (-6, 3), 'closed': (4, 0), 'half': (0, 0), 'angry': (-10, 4), 'smug': (9, -3), 'dizzy': (-8, 4)}[mood]
        c.drawPath(skia.Path().moveTo(-15, 24 + q[1]).quadTo(0, 24 + q[0], 15, 24 + q[1] - (6 if mood == 'smug' else 0)), p)
    c.restore()


def heads(d, turn, t, seed):
    """头的轮廓：一组形状，先统一描轮廓光再填色。原点在头中心，半径约 62。返回 [(路径, 颜色 None 表示皮肤)]。"""
    kind, top = d['kind'], d.get('top', ''); out = []; q = SIN(t * 2.1 + seed); P = skia.Path
    if kind == 'human':
        out.append((P().addOval(oval(0, 0, 60, 63)), None)); h = d.get('hair')
        if top == 'afro': out = [(P().addCircle(54 * SIN(math.radians(a)), -20 - 50 * COS(math.radians(a)), 32), h) for a in range(-110, 111, 32)] + [(P().addCircle(0, -34, 52), h)] + out
        elif top == 'bun': out = [(P().addCircle(-turn * 6, -78, 25), h), (P().moveTo(-61, 0).cubicTo(-66, -88, 66, -88, 61, 0).cubicTo(40, -44, -40, -44, -61, 0).close(), h)] + out + [(P().moveTo(-60, -10).cubicTo(-58, -80, 58, -80, 60, -10).cubicTo(30, -46, -30, -46, -60, -10).close(), h)]
        elif top == 'long': out = [(P().moveTo(-68, 86).cubicTo(-84, -30, -62, -80, 0, -80).cubicTo(62, -80, 84, -30, 68, 86).close(), h)] + out + [(P().moveTo(-60, 0).cubicTo(-60, -78, 60, -78, 60, 0).cubicTo(44, -40, 6, -46, -10, -48).cubicTo(-30, -40, -52, -26, -60, 0).close(), h)]
        elif top == 'spike': out = [(poly((-58, -18), (-70, -62), (-38, -54), (-26, -92), (2, -62), (30, -92), (40, -54), (70, -58), (58, -16)), h)] + out
        elif top == 'cap': out += [(P().moveTo(-62, -14).cubicTo(-62, -84, 62, -84, 62, -14).close(), d['shirt']), (P().addRRect(rr(0 if turn > 0 else -100, -26, 100 if turn > 0 else 0, -10, 7)), d['shirt'])]
    elif kind == 'critter':
        for s in (-1, 1):
            if top == 'cat': e = [poly((s * 14, -54), (s * 56 + q, -102), (s * 64, -22))]
            elif top == 'fox': e = [poly((s * 8, -52), (s * 60 + q, -122), (s * 68, -16))]
            elif top == 'dog': e = [P().moveTo(s * 34, -58).cubicTo(s * 78, -76, s * 98, -20, s * 84 + 2 * q, 34).cubicTo(s * 66, 38, s * 54, 0, s * 50, -26).close()]
            elif top == 'rabbit': e = [P().addOval(oval(s * 26 + s * q * 2, -106, 18, 58))]
            elif top == 'owl': e = [poly((s * 16, -56), (s * 58, -96), (s * 62, -20))]
            else: e = [P().addCircle(s * 48, -50, 24)]
            out += [(x, d.get('ear')) for x in e]
        out.append((P().addOval(oval(0, 0, 70, 62)), None))
    elif kind == 'bot':
        out = [(P().addRRect(rr(-4, -98, 4, -56, 3)), '#8FA3B0'), (P().addCircle(0, -104, 13), d['shirt']), *[(P().addRRect(rr(s * 66 - 11, -20, s * 66 + 11, 22, 7)), '#8FA3B0') for s in (-1, 1)], (P().addRRect(rr(-66, -58, 66, 58, 30 if top != 'box' else 10)), None)]
        if top == 'dome': out = out[2:-1] + [(P().moveTo(-66, 52).lineTo(-66, 0).cubicTo(-66, -88, 66, -88, 66, 0).lineTo(66, 52).close(), None)]
    else:                                                        # monster
        if top == 'horns': out += [(P().moveTo(s * 26, -50).cubicTo(s * 34, -80, s * 62, -76, s * 66, -106).cubicTo(s * 84, -70, s * 74, -40, s * 52, -28).close(), '#FFF0C9') for s in (-1, 1)]
        elif top == 'stalk': out += [(P().addRRect(rr(s * 34 + 5 * q - 4, -112, s * 34 + 5 * q + 4, -40, 4)), None) for s in (-1, 1)] + [(P().addCircle(s * 34 + 5 * q, -114, 15), d['shirt']) for s in (-1, 1)]
        elif top == 'fin': out += [(poly((-46, -36), (-30, -96), (-8, -62), (10, -112), (26, -62), (52, -88), (50, -30)), d.get('ear'))]
        elif top == 'fuzz': out += [(P().addCircle(58 * SIN(i * .52), -58 * COS(i * .52), 20 + 2 * SIN(t * 3 + i)), None) for i in range(12)]
        out.append((P().addRRect(rr(-68, -62, 68, 60, 56)), None))
    return out


def person(c, d, W, pose, before, k, mood, t, turn=1, seed=0.0, sit=False):
    """W 是场景配色。sit 只画腰以上（坐在桌后、被子里）。返回两手位置。"""
    a, b = POSES[before or pose], POSES[pose]; g = [lerp(p, q, k) for p, q in zip(a, b)]
    if pose in WAVES: g[3] += WAVES[pose] * SIN(t * 9 + seed); g[1] += WAVES[pose] * SIN(t * 8 + seed + 1) if pose != 'wave' else 0
    br = SIN(t * 2.2 + seed); kind = d['kind']; skin = d['skin']; shirt = d['shirt']; rim = d.get('rim', W['rim']); limb = skin if kind != 'bot' else '#6E8492'; step = SIN(t * 9 + seed) if pose == 'walk' else 0
    hop = 7 * abs(step) + (12 * abs(SIN(t * 6 + seed)) if pose in ('up', 'cheer') else 0); shake = 2.2 * SIN(t * 38) if pose == 'freeze' else 0
    if pose == 'walk': g[0] += 26 * step; g[2] -= 26 * step
    c.save(); c.translate(shake, -hop); c.scale(1 - .006 * br, 1 + .006 * br)
    if kind == 'critter' and d.get('top') in ('cat', 'fox', 'dog'):
        q = 5 * SIN(t * 2.4 + seed); tail = skia.Path().moveTo(-turn * 30, -96).cubicTo(-turn * 100, -80, -turn * 104, -150, -turn * 92 + q, -186); w = 32 if d['top'] == 'fox' else 17; c.drawPath(tail, line(rim, w + 6)); c.drawPath(tail, line(skin, w))
    if not sit:
        for s in (-1, 1):
            x = s * 20 + step * s * 16; leg = skia.Path().moveTo(s * 18, -96).lineTo(x, -10 - max(0, step * s) * 14); foot = rr(x - 13 + turn * 7, -16 - max(0, step * s) * 14, x + 15 + turn * 7, 2 - max(0, step * s) * 14, 8)
            c.drawPath(leg, line(rim, 25)); c.drawRRect(foot, line(rim, 5)); c.drawPath(leg, line(limb, 20)); c.drawRRect(foot, fill(limb if kind != 'human' else dark(skin, .1)))
    torso = skia.Path().moveTo(-34, -206).quadTo(0, -218, 34, -206).cubicTo(50, -196, 46, -120, 44, -84).lineTo(-44, -84).cubicTo(-46, -120, -50, -196, -34, -206).close()
    c.drawPath(torso, line(rim, 5)); c.drawPath(torso, fill(shirt)); c.save(); c.clipPath(torso, True); c.drawRect(skia.Rect.MakeLTRB(-50 if turn > 0 else 16, -230, -16 if turn > 0 else 50, -80), fill('#000000', .14))
    if d.get('coat'): c.drawRect(skia.Rect.MakeLTRB(-10, -230, 10, -80), fill('#5C7C9E'))
    if kind == 'bot': c.drawRRect(rr(-20, -170, 20, -140, 6), fill('#0E1B24')); [c.drawCircle(-10 + i * 10, -155, 3.4, fill('#7DF9C1' if (t * 2 + i) % 3 > 1 else '#2A5A50')) for i in range(3)]
    if kind == 'monster': c.drawOval(oval(turn * 5, -128, 26, 36), fill('#FFFFFF', .16))
    c.restore(); hands = []
    for s, u, l in ((-turn, g[0], g[1]), (turn, g[2], g[3])):
        A, B = math.radians(u), math.radians(u + l); x, y = s * 36, -190; ex, ey = x + s * SIN(A) * 58, y + COS(A) * 58; hx, hy = ex + s * SIN(B) * 54, ey + COS(B) * 54; p = skia.Path().moveTo(x, y).lineTo(ex, ey).lineTo(hx, hy)
        c.drawPath(p, line(rim, 24)); c.drawPath(p, line(limb, 18)); c.drawLine(x, y, lerp(x, ex, .8), lerp(y, ey, .8), line(dark(shirt, .10), 23)); c.drawCircle(hx, hy, 12, fill(limb)); hands.append((hx, hy))
    nod = {'slump': 14, 'phone': 9, 'write': 9, 'think': 4, 'heads': 7}.get(pose, 0) * k; c.save(); c.translate(0, -262); c.rotate(turn * nod + 1.8 * SIN(t * 1.4 + seed)); head(c, d, rim, mood, t, turn, seed, pose == 'talk'); c.restore(); c.restore()
    return hands


def head(c, d, rim, mood, t, turn, seed, talk=False):
    kind, skin = d['kind'], d['skin']; parts = heads(d, turn, t, seed); clear = 6 if kind != 'human' else 7
    for p, h in parts: c.drawPath(p, line(rim, clear))
    for p, h in parts: c.drawPath(p, fill(h or skin))
    x = turn * 9
    if kind == 'bot': c.drawRRect(rr(-50, -40, 50, 42, 20), fill('#0B1620')); face(c, d, turn * 4, 2, .95, mood, t, seed, talk, d['shirt'], '#0B1620')
    elif kind == 'critter':
        m = d.get('muzzle', light(skin, .5))
        if d.get('top') == 'owl': [c.drawCircle(x + s * 25, -8, 30, fill(m)) for s in (-1, 1)]; face(c, d, x, 0, 1.0, mood, t, seed, False, '#FFFFFF', '#17121C', True, m); c.drawPath(poly((x - 10, 14), (x + 10, 14), (x, 32)), fill('#F3A33B'))
        else: c.drawOval(oval(x, 25, 34, 24), fill(m)); face(c, d, x, 0, .96, mood, t, seed, talk, '#FFFFFF', '#17121C', True, skin); c.drawOval(oval(x, 12, 9, 7), fill('#17121C'))
    elif kind == 'monster': face(c, d, x, 0, 1.0, mood, t, seed, talk, '#FFFFFF', '#2A1030', True, skin); [c.drawCircle(-x * 4 + dx, dy, r, fill('#FFFFFF', .22)) for dx, dy, r in ((-6, -34, 8), (10, -46, 5))]
    else: face(c, d, x, 0, .98, mood, t, seed, talk, '#FFFFFF', skin)
    if d.get('glasses'): [c.drawCircle(x + s * 23, -8, 25, line('#FFD23F', 5)) for s in (-1, 1)]; c.drawLine(x - 3, -8, x + 3, -8, line('#FFD23F', 5))
