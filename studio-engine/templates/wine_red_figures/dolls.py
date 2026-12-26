"""S21 的白色剪影小人。四种：doll 纸人，bear 动物，ghost 幽灵，bird 小鸟。原点在脚下，成年人高约 400。
没有五官的地方靠姿势、明暗和头顶的图案表达情绪；手臂四周留一圈底色，像剪纸的刀口。"""
import math

import skia

from ..scene_kit import box, clamp, ease, fill, lerp, line, mix, oval, poly, rr, smooth

SIN, COS = math.sin, math.cos
# 左上臂、左前臂、右上臂、右前臂：0 垂直向下，正数往外抬；前臂角度叠加在上臂上。head 点头，lean 身体倾斜
POSES = {
    'stand': (11, -6, 11, -6), 'open': (48, 62, 48, 62), 'hips': (46, -96, 46, -96), 'cross': (26, -118, 26, -118),
    'up': (152, 8, 152, 8), 'cheer': (138, 24, 138, 24), 'wave': (11, -6, 142, 22), 'point': (11, -6, 88, 4), 'hold': (24, -84, 24, -84),
    'phone': (14, -92, 30, -104), 'think': (22, -106, 36, -174), 'hug': (40, -96, 40, -96), 'reach': (20, -40, 72, 6), 'shy': (6, 8, 6, 8),
    'slump': (4, -2, 4, -2), 'heads': (115, 102, 115, 102), 'talk': (14, -10, 52, 46), 'stop': (11, -6, 84, 60), 'sit': (18, -40, 18, -40), 'walk': (11, -6, 11, -6), 'arms_out': (84, 2, 84, 2),
}
NOD = {'slump': 20, 'phone': 12, 'think': 5, 'shy': 10, 'heads': 9}
WAVES = {'wave': 13, 'talk': 8, 'cheer': 9, 'open': 3}


def arm(c, x, y, s, up, low, w, fg, cut, n=74, m=66):
    """一条手臂，两段圆头粗线，外面一圈底色。s 是左右。"""
    a = math.radians(up); b = math.radians(up + low)
    ex, ey = x + s * SIN(a) * n, y + COS(a) * n; hx, hy = ex + s * SIN(b) * m, ey + COS(b) * m
    p = skia.Path().moveTo(x, y).lineTo(ex, ey).lineTo(hx, hy)
    c.drawPath(p, line(cut, w + 13)); c.drawPath(p, line(fg, w))
    return hx, hy


def doll(c, d, fg, cut, turn, nod, arms, legs, t, seed):
    dress = d.get('body') == 'dress'; k = 1 if d.get('body') != 'kid' else .94
    for s, up in zip((-1, 1), legs):                             # 短腿和鞋
        c.drawRRect(rr(s * 24 - 17, -92 - up, s * 24 + 17, -8 - up, 8), fill(fg)); c.drawRRect(rr(s * 24 - 20 + 8 * turn, -22 - up, s * 24 + 24 + 8 * turn, 2 - up, 12), fill(fg))
    if dress:
        p = skia.Path().moveTo(-30, -262).quadTo(0, -276, 30, -262).lineTo(48, -160).lineTo(84, -70).quadTo(0, -52, -84, -70).lineTo(-48, -160).close()
    elif d.get('body') == 'coat':
        p = skia.Path().moveTo(-46, -258).quadTo(0, -278, 46, -258).lineTo(64, -60).lineTo(-64, -60).close()
    else:
        p = skia.Path().moveTo(-44, -256).quadTo(0, -276, 44, -256).lineTo(54, -132).lineTo(52, -74).lineTo(-52, -74).lineTo(-54, -132).close()
    c.drawPath(p, fill(fg)); c.drawPath(p, line(fg, 8))
    if d.get('body') == 'coat':
        c.drawLine(0, -262, 0, -60, line(cut, 6)); c.drawPath(poly((-20, -268), (0, -226), (20, -268)), fill(cut))
    hands = [arm(c, s * 40, -240, s, u, l, 30, fg, cut) for s, u, l in arms]
    c.save(); c.translate(0, -338); c.rotate(nod * turn); top = d.get('top')
    q = 3 * SIN(t * 2.3 + seed)
    if top == 'pony':
        p = skia.Path().moveTo(-turn * 26, -44).cubicTo(-turn * 78, -58, -turn * 98, -8 + q, -turn * 78 + q, 44).cubicTo(-turn * 62, 26, -turn * 66, -8, -turn * 34, -10).close(); c.drawPath(p, fill(fg)); c.drawPath(p, line(fg, 6))
    elif top == 'bun':
        c.drawCircle(-turn * 14, -66, 24, fill(fg))
    elif top == 'curl':
        for i in range(9):
            a = math.radians(-118 + i * 29.5); c.drawCircle(52 * SIN(a), -52 * COS(a), 21, fill(fg))
    elif top == 'bob':
        c.drawRRect(rr(-66, -56, 66, 46, 34), fill(fg)); c.drawPath(skia.Path().addOval(oval(turn * 10, 12, 42, 44)), line(cut, 7))
    elif top == 'spike':
        c.drawPath(poly((-54, -20), (-62, -66), (-30, -52), (-16, -86), (8, -56), (36, -82), (40, -48), (66, -56), (54, -14)), fill(fg))
    c.drawOval(oval(0, 0, 58, 58), fill(fg)); c.drawOval(oval(turn * 56, 8, 12, 9), fill(fg))
    if top == 'cap':
        c.drawPath(skia.Path().moveTo(-60, -14).cubicTo(-60, -84, 60, -84, 60, -14).close(), fill(fg)); c.drawLine(-62, -14, 62, -14, line(cut, 6)); c.drawRRect(rr(turn * 20 if turn > 0 else -104, -32, 104 if turn > 0 else -20, -18, 7), fill(fg))
    if d.get('glasses'):
        for s in (-1, 1):
            c.drawCircle(turn * 14 + s * 22, -4, 16, line(cut, 6))
    c.restore(); return hands


def bear(c, d, fg, cut, turn, nod, arms, legs, t, seed):
    """动物：耳朵不同就是不同的动物，圆肚子上一圈刀口。"""
    kind = d.get('top', 'bear'); q = 4 * SIN(t * 2.1 + seed)
    if kind in ('cat', 'fox'):
        p = skia.Path().moveTo(-turn * 40, -78).cubicTo(-turn * 130, -70, -turn * 140, -170 + q, -turn * 112 + q, -214); c.drawPath(p, line(fg, 34 if kind == 'fox' else 20))
    elif kind == 'rabbit':
        c.drawCircle(-turn * 66, -92, 22, fill(fg))
    for s, up in zip((-1, 1), legs):
        c.drawOval(oval(s * 32 + turn * 6, -18 - up, 34, 20), fill(fg)); c.drawLine(s * 32, -90, s * 32, -22 - up, line(fg, 36))
    p = skia.Path().addOval(oval(0, -156, 76, 110)); c.drawPath(p, fill(fg)); c.drawOval(oval(turn * 6, -138, 44, 62), line(cut, 6))
    hands = [arm(c, s * 48, -226, s, u, l, 34, fg, cut, 64, 56) for s, u, l in arms]
    c.save(); c.translate(0, -306); c.rotate(nod * turn)
    for s in (-1, 1):
        if kind == 'bear':
            c.drawCircle(s * 54, -52, 25, fill(fg)); c.drawCircle(s * 54, -52, 11, fill(cut))
        elif kind == 'rabbit':
            c.save(); c.translate(s * 24, -48); c.rotate(s * 9 + q); c.drawOval(oval(0, -56, 19, 66), fill(fg)); c.drawOval(oval(0, -54, 7, 44), fill(cut)); c.restore()
        else:
            n = 26 if kind == 'fox' else 0; e = poly((s * 16, -56), (s * 58 + q * .4, -108 - n), (s * 70, -28)); c.drawPath(e, fill(fg)); c.drawPath(e, line(fg, 8)); c.drawPath(poly((s * 36, -62), (s * 55, -90 - n), (s * 60, -46)), fill(cut))
    c.drawOval(oval(0, 0, 76, 66), fill(fg)); _dots(c, cut, turn * 14, -10, 25, t, seed); c.drawOval(oval(turn * 14, 13, 13, 9), fill(cut))
    c.restore(); return hands


def ghost(c, d, fg, cut, turn, nod, arms, legs, t, seed):
    y = -34 + 10 * SIN(t * 2 + seed); c.save(); c.translate(0, y); p = skia.Path().moveTo(-78, 10).lineTo(-78, -236).cubicTo(-78, -380, 78, -380, 78, -236).lineTo(78, 10)
    for i in range(6):                                           # 裙边飘动
        x = 78 - 156 * (i + 1) / 6; p.quadTo(x + 13, 10 + (26 if i % 2 else -26) + 7 * SIN(t * 4 + i), x, 10)
    p.close(); top = d.get('top')
    if top == 'hat':
        c.drawRRect(rr(-66, -352, 66, -334, 8), fill(fg)); c.drawRRect(rr(-42, -420, 42, -340, 10), fill(fg)); c.drawLine(-42, -358, 42, -358, line(cut, 7))
    elif top == 'curl':
        c.drawPath(skia.Path().moveTo(0, -336).cubicTo(-46, -398, 40, -418, 22, -366), line(fg, 14))
    c.drawPath(p, fill(fg))
    if top == 'bow':                                             # 头侧面一个大蝴蝶结
        c.save(); c.translate(-turn * 40, -326); c.rotate(-turn * 24); b = [skia.Path().moveTo(0, 0).cubicTo(s * 20, -34, s * 66, -48, s * 62, 0).cubicTo(s * 66, 48, s * 20, 34, 0, 0).close() for s in (-1, 1)]
        for q in b: c.drawPath(q, line(cut, 13))
        for q in b: c.drawPath(q, fill(fg))
        c.drawCircle(0, 0, 14, fill(cut)); c.restore()
    hands = [arm(c, s * 62, -190, s, u, l, 30, fg, cut, 50, 44) for s, u, l in arms]
    c.save(); c.translate(0, -258); c.rotate(nod * turn * .7); _dots(c, cut, turn * 16, -6, 26, t, seed, 12, 18); c.drawOval(oval(turn * 16, 34, 9, 10 + 4 * abs(SIN(t * 5)) if d.get('_talk') else 5), fill(cut)); c.restore(); c.restore()
    return [(x, v + y) for x, v in hands]


def bird(c, d, fg, cut, turn, nod, arms, legs, t, seed):
    for s, up in zip((-1, 1), legs):
        c.drawLine(s * 26, -70, s * 26, -8 - up, line(fg, 12))
        for k in (-20, 0, 20):
            c.drawLine(s * 26, -6 - up, s * 26 + k + turn * 6, 2 - up, line(fg, 9))
    c.drawPath(poly((-turn * 44, -110), (-turn * 122, -74 + 4 * SIN(t * 3)), (-turn * 116, -120), (-turn * 50, -160)), fill(fg)); p = skia.Path().addOval(oval(0, -166, 82, 112)); c.drawPath(p, fill(fg))
    hands = []
    for s, u, l in arms:                                         # 翅膀
        c.save(); c.translate(s * 62, -218); c.rotate(-s * (u + l * .18)); w = skia.Path().moveTo(-20, 0).cubicTo(-34, 60, -20, 110, s * 8, 132).cubicTo(34, 96, 36, 40, 22, 0).close(); c.drawPath(w, line(cut, 12)); c.drawPath(w, fill(fg)); c.restore(); a = math.radians(u + l * .18); hands.append((s * 62 + s * SIN(a) * 120, -218 + COS(a) * 120))
    c.save(); c.translate(0, -300); c.rotate(nod * turn); top = d.get('top')
    if top == 'tuft':
        for a in (-26, 0, 26):
            c.save(); c.rotate(a + 3 * SIN(t * 3)); c.drawLine(0, -50, 0, -96, line(fg, 13)); c.restore()
    elif top == 'crest':
        c.drawPath(poly((-46, -36), (-38, -98), (-8, -62), (12, -104), (30, -58)), fill(fg))
    elif top == 'cap':
        c.drawRRect(rr(-52, -84, 52, -44, 18), fill(fg)); c.drawLine(-62, -42, 62, -42, line(cut, 6))
    c.drawPath(poly((turn * 50, -14), (turn * 112, 6), (turn * 50, 24)), fill(fg)); c.drawCircle(0, 0, 66, fill(fg)); _dots(c, cut, turn * 16, -8, 24, t, seed); c.restore(); return hands


def _dots(c, cut, x, y, gap, t, seed, rx=9, ry=11):
    b = (t + seed * 1.7) % 3.6; k = .12 if b < .13 else 1
    for s in (-1, 1):
        c.drawOval(oval(x + s * gap, y, rx, ry * k), fill(cut))


KINDS = dict(doll=doll, bear=bear, ghost=ghost, bird=bird)


def figure(c, d, pose, before, k, fg, cut, t, turn=1, seed=0.0, chest=''):
    """画一个人。before、k 是换姿势的过渡。chest 胸口的图案：heart 心，crack 裂开的心。返回两只手的位置。"""
    a, b = POSES[before or pose], POSES[pose]; g = [lerp(p, q, k) for p, q in zip(a, b)]
    if pose in WAVES:
        g[3] += WAVES[pose] * SIN(t * 9 + seed)
        if pose != 'wave':
            g[1] += WAVES[pose] * SIN(t * 8 + seed + 1)
    br = SIN(t * 2.2 + seed); g = [v + 1.6 * br for v in g]; legs = (0, 0); hop = 0
    if pose == 'walk':
        s = SIN(t * 9 + seed); legs = (max(0, s) * 26, max(0, -s) * 26); hop = 7 * abs(s); g[0] += 24 * s; g[2] -= 24 * s
    if pose in ('up', 'cheer'):
        hop = 13 * abs(SIN(t * 6 + seed))
    nod = lerp(NOD.get(before or pose, 0), NOD.get(pose, 0), k) + 1.6 * SIN(t * 1.5 + seed); arms = ((-1, g[0], g[1]), (1, g[2], g[3])) if turn > 0 else ((1, g[0], g[1]), (-1, g[2], g[3]))
    c.save(); c.translate(0, -hop); c.scale(1 - .006 * br, 1 + .006 * br); hands = KINDS[d['kind']](c, {**d, '_talk': pose == 'talk'}, fg, cut, turn, nod, arms, legs, t, seed)
    if chest:
        from ..scene_kit import heart_path
        z = .62 * (1 + .10 * max(0, SIN(t * 6)) ** 3); c.translate(0, -186 if d['kind'] != 'ghost' else -150); c.scale(z, z); c.drawPath(heart_path(1), fill(cut))
        if chest == 'crack':
            c.drawPath(skia.Path().moveTo(2, -26).lineTo(-10, -4).lineTo(10, 10).lineTo(-2, 34), line(fg, 7))
    c.restore(); return hands
