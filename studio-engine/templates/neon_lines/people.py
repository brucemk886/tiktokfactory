"""S08 的人物。骨架和姿势用公共的，四种身体：flow 流光人形，signal 实心剪影，mesh 点线低多边形人，circuit 电路机器人。
原点是两脚之间的地面，身高约 700。"""
import math

import skia

from ..scene_kit import clamp, dark, fill, light, line, linear, noise, oval, poly, rr, smooth, solve
from .pen import COS, SIN, dot, glow_line, ink, ring, seg, spot, style

BODY = dict(torso=196, neck=34, headr=50, uarm=116, farm=108, thigh=172, shin=166, shw=60, hipw=28, foot=12)
BOT = dict(torso=176, neck=30, headr=66, uarm=106, farm=104, thigh=150, shin=150, shw=84, hipw=42, foot=16)


def taper(a, b, r0, r1):
    """两头粗细不同的一段肢体。"""
    x, y = b[0] - a[0], b[1] - a[1]
    n = math.hypot(x, y) or 1
    u, v = -y / n, x / n
    p = skia.Path().moveTo(a[0] + u * r0, a[1] + v * r0).lineTo(b[0] + u * r1, b[1] + v * r1).lineTo(b[0] - u * r1, b[1] - v * r1).lineTo(a[0] - u * r0, a[1] - v * r0).close()
    p.addCircle(*a, r0, skia.PathDirection.kCCW); p.addCircle(*b, r1, skia.PathDirection.kCCW)
    p.setFillType(skia.PathFillType.kWinding)
    return p


def frame(j):
    """躯干自己的坐标：原点在胸口，y 轴指向胯。"""
    (hx, hy), (x, y) = j['hip'], j['chest']
    return x, y, math.degrees(math.atan2(x - hx, hy - y)), math.hypot(x - hx, y - hy)


def place(path, x, y, a):
    path.transform(skia.Matrix().setRotate(a).postTranslate(x, y))
    return path


def torso(j):
    x, y, a, n = frame(j)
    p = smooth([(-22, -22), (-64, 0), (-60, n * .42), (-42, n * .70), (-52, n + 14), (0, n + 30), (52, n + 14), (42, n * .70), (60, n * .42), (64, 0), (22, -22)], True)
    return place(p, x, y, a)


def skull(j, side):
    """头：side 为真时是侧脸，带鼻子和下巴。"""
    if side:
        p = skia.Path().moveTo(-20, 50).cubicTo(-22, 30, -46, 24, -48, -8).cubicTo(-50, -48, -20, -64, 8, -62).cubicTo(34, -60, 46, -40, 44, -18).lineTo(56, 4).lineTo(46, 10).lineTo(47, 24).cubicTo(48, 38, 30, 42, 18, 40).lineTo(16, 54).close()
    else:
        p = skia.Path().moveTo(0, -62).cubicTo(36, -62, 46, -34, 44, -6).cubicTo(42, 26, 22, 50, 0, 50).cubicTo(-22, 50, -42, 26, -44, -6).cubicTo(-46, -34, -36, -62, 0, -62).close()
    return place(p, *j['head'], j['tilt'])


def hand(j, s):
    e, h = j['el' + s], j['ha' + s]
    n = math.hypot(h[0] - e[0], h[1] - e[1]) or 1
    return h[0] + (h[0] - e[0]) / n * 24, h[1] + (h[1] - e[1]) / n * 24


def parts(j, side):
    """分成三组：远侧肢体、躯干和头、近侧手臂。后画的盖住先画的。"""
    def arm(s):
        return [taper(j['sh' + s], j['el' + s], 24, 17), taper(j['el' + s], j['ha' + s], 18, 11), taper(j['ha' + s], hand(j, s), 12, 8)]

    def leg(s):
        f = j['ft' + s]
        return [taper(j['hp' + s], j['kn' + s], 36, 23), taper(j['kn' + s], f, 25, 13), taper((f[0] - 6, f[1]), (f[0] + (44 if side else (16 if s == 'R' else -16)), f[1] + 4), 14, 9)]
    neck = taper(j['chest'], j['neck'], 26, 19); x, y, a, n = frame(j); r = math.radians(a)

    def over(s):                                                 # 小臂横在身前或脸前，要再描一遍才看得见
        u, v = j['ha' + s][0] - x, j['ha' + s][1] - y; p, q = u * COS(r) + v * SIN(r), -u * SIN(r) + v * COS(r)
        return [[taper(j['el' + s], j['ha' + s], 18, 11), taper(j['ha' + s], hand(j, s), 12, 8)]] if abs(p) < 70 and -150 < q < n + 20 else []
    whole = [torso(j), neck, skull(j, side)]
    if side:
        return [arm('L') + leg('L'), leg('R') + whole + arm('R'), *over('R')]
    return [leg('L') + leg('R') + whole + arm('L') + arm('R'), *over('L'), *over('R')]


def outline(c, group, role, w, a, inside):
    """一组形体合起来的外轮廓：先描边，再把里面挖掉。"""
    c.saveLayer(None, None)
    for p in group:
        c.drawPath(p, line(ink(role), w * 2, a))
    for p in group:
        c.drawPath(p, line(light(ink(role), .7), w * .8, a * .8))
    clear = skia.Paint(AntiAlias=True, BlendMode=skia.BlendMode.kClear)
    for p in group:
        c.drawPath(p, clear)
    for p in group:
        c.drawPath(p, inside)
    c.restore()


def flow(c, j, side, role, t, a, seed):
    bg = dark(ink(role), .86)
    for g in parts(j, side):
        outline(c, g, role, 4.5, a, fill(bg, a))
    x, y, r, n = frame(j)
    c.save(); c.translate(x, y); c.rotate(r)                     # 身体里顺着肌肉走的细线
    for i in range(-3, 4):
        p = smooth([(i * 5, -10), (i * 17, 24), (i * 14, n * .5), (i * 9, n * .74), (i * 12, n + 10)])
        glow_line(c, p, role, 2, a * (.30 + .30 * abs(SIN(t * 2.2 + i))), .5)
    c.restore()
    for s in 'LR':
        for u, v in (('sh', 'el'), ('el', 'ha'), ('hp', 'kn'), ('kn', 'ft')):
            p, q = j[u + s], j[v + s]
            seg(c, *p, *q, role, 2, a * .42, .4)
            k = (t * 1.1 + seed + ('sh', 'el', 'hp', 'kn').index(u) * .5) % 2
            if k < 1:
                dot(c, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 3.4, 'alt', a * SIN(k * math.pi))


def signal(c, j, side, role, t, a, seed):
    h = ink(role); gray = role == 'dim'
    for g in parts(j, side):
        outline(c, g, light(h, .35), 3.4, a, fill(dark(h, .46) if gray else dark(h, .10), a))
    x, y, r, n = frame(j)
    c.save(); c.translate(x, y); c.rotate(r)                     # 衣服的几道深色褶
    k = line(dark(h, .55), 4, a)
    for p in (((-34, 10), (-10, 30), (4, 26)), ((40, n * .5), (12, n * .58), (-8, n * .52)), ((-44, n * .84), (0, n * .9), (44, n * .84))):
        c.drawPath(smooth(p), k)
    c.restore()


def mesh(c, j, side, role, t, a, seed):
    def strut(p, q, r0, r1, n, w):
        x, y = q[0] - p[0], q[1] - p[1]; d = math.hypot(x, y) or 1; u, v = -y / d, x / d
        rows = []
        for i in range(n + 1):
            k = i / n; r = (r0 + (r1 - r0) * k) * (1 + .16 * SIN(k * 3.1)); m = (p[0] + x * k, p[1] + y * k)
            rows.append(((m[0] + u * r, m[1] + v * r), (m[0] - u * r, m[1] - v * r)))
        for i, (l, r) in enumerate(rows):
            seg(c, *l, *r, role, 1.8, a * .5 * w, 0)
            if i:
                pl, pr = rows[i - 1]
                seg(c, *pl, *l, role, 3.4, a * w, .5); seg(c, *pr, *r, role, 3.4, a * w, .5); seg(c, *(pl if i % 2 else pr), *(r if i % 2 else l), role, 1.6, a * .5 * w, 0)
            for q_ in (l, r):
                dot(c, *q_, 3.2, 'good' if noise(i, len(rows) + seed) > .8 else role, a * w * (.7 + .3 * SIN(t * 3 + i * 2 + seed)))
    for s, w in (('L', .55 if side else 1), ('R', 1)):
        strut(j['hp' + s], j['kn' + s], 34, 22, 3, w); strut(j['kn' + s], j['ft' + s], 23, 11, 3, w)
        f = j['ft' + s]; seg(c, *f, f[0] + (42 if side or s == 'R' else -42), f[1] + 6, role, 4, a * w)
    strut(j['shL'], j['elL'], 22, 16, 2, .55 if side else 1); strut(j['elL'], j['haL'], 16, 9, 2, .55 if side else 1)
    x, y, r, n = frame(j)
    pts = [[(-62, 0), (0, -14), (62, 0)], [(-58, n * .34), (0, n * .3), (58, n * .34)], [(-42, n * .68), (0, n * .64), (42, n * .68)], [(-52, n + 10), (0, n + 22), (52, n + 10)]]
    c.save(); c.translate(x, y); c.rotate(r)
    edge = [p[0] for p in pts] + [p[2] for p in pts[::-1]]
    c.drawPath(poly(*edge), fill(dark(ink(role), .75), a)); glow_line(c, poly(*edge), role, 3.4, a)
    for i, row in enumerate(pts):
        seg(c, *row[0], *row[1], role, 1.8, a * .6, 0); seg(c, *row[1], *row[2], role, 1.8, a * .6, 0)
        if i:
            up = pts[i - 1]; seg(c, *up[1], *row[1], role, 1.8, a * .6, 0); seg(c, *up[0], *row[1], role, 1.6, a * .5, 0); seg(c, *up[2], *row[1], role, 1.6, a * .5, 0); seg(c, *up[1], *row[0], role, 1.6, a * .4, 0)
        for q in row:
            dot(c, *q, 3.4, role, a)
    c.restore()
    seg(c, *j['chest'], *j['neck'], role, 5, a)
    c.save(); c.translate(*j['head']); c.rotate(j['tilt'])       # 多面体的头
    rim = [(52 * SIN(i * math.tau / 9) * (1.0 if not side or i < 5 else .92), -8 - 60 * COS(i * math.tau / 9)) for i in range(9)]
    core = [(20 * SIN(i * math.tau / 5 + .4) + (12 if side else 0), -8 - 26 * COS(i * math.tau / 5 + .4)) for i in range(5)]
    c.drawPath(poly(*rim), fill(dark(ink(role), .75), a)); glow_line(c, poly(*rim), role, 3.6, a)
    for i, q in enumerate(rim):
        k = core[int(i * 5 / 9)]; seg(c, *q, *k, role, 1.6, a * .55, 0); seg(c, *q, *core[(int(i * 5 / 9) + 1) % 5], role, 1.4, a * .4, 0); dot(c, *q, 3.4, role, a)
    glow_line(c, poly(*core), role, 2, a * .8)
    c.restore()
    strut(j['shR'], j['elR'], 22, 16, 2, 1); strut(j['elR'], j['haR'], 16, 9, 2, 1)
    for s in 'LR':
        dot(c, *j['ha' + s], 6, 'alt', a)


def circuit(c, j, side, role, t, a, seed):
    h = ink(role); bg = fill(dark(h, .85), a)

    def limb(p, q, w):
        path = taper(p, q, w, w * .8); outline(c, [path], role, 3.6, a, bg)
        seg(c, *p, *q, role, 2, a * .6, 0); k = (t * 1.4 + seed + w) % 1; dot(c, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 3.4, 'warn', a)

    def joint(p, r=13):
        c.drawCircle(*p, r + 3, bg); ring(c, *p, r, role, 4, a); c.drawCircle(*p, 4, fill(ink('alt'), a))

    def arm(s):
        limb(j['sh' + s], j['el' + s], 15); limb(j['el' + s], j['ha' + s], 13); joint(j['el' + s])
        e, q = j['el' + s], j['ha' + s]; d = math.degrees(math.atan2(q[1] - e[1], q[0] - e[0]))
        c.save(); c.translate(*q); c.rotate(d)                   # 夹子手
        for k in (-1, 1):
            glow_line(c, skia.Path().moveTo(0, k * 9).lineTo(16, k * 20).lineTo(34, k * 10), role, 6, a)
        c.restore()
    if side:
        arm('L')
    for s in 'LR':
        limb(j['hp' + s], j['kn' + s], 21); limb(j['kn' + s], j['ft' + s], 18); joint(j['kn' + s], 15)
        f = j['ft' + s]; o = 14 if side else (8 if s == 'R' else -8); p = skia.Path().addRRect(rr(f[0] - 32 + o, f[1] - 14, f[0] + 32 + o, f[1] + 14, 6)); outline(c, [p], role, 3.6, a, bg)
    x, y, r, n = frame(j)
    c.save(); c.translate(x, y); c.rotate(r)                     # 身体是一块芯片
    for i in range(5):
        for k in (-1, 1):
            seg(c, k * 74, 14 + i * (n - 10) / 4.6, k * 94, 14 + i * (n - 10) / 4.6, role, 5, a * .8, 0)
    outline(c, [skia.Path().addRRect(rr(-74, -14, 74, n + 22, 14))], role, 4.5, a, bg)
    glow_line(c, skia.Path().addRRect(rr(-40, 30, 40, 110, 8)), 'alt', 3.4, a)
    for i in range(3):
        v = .3 + .7 * abs(SIN(t * 5 + i * 1.7 + seed)); c.drawRect(skia.Rect.MakeLTRB(-26 + i * 20, 98 - 54 * v, -14 + i * 20, 98), fill(ink('warn'), a))
    for q in ((-40, 50, -74, 50), (40, 90, 74, 90), (-20, 110, -20, n + 22), (20, 110, 20, n + 22)):
        seg(c, *q, role, 2.6, a * .7, 0)
    c.restore()
    joint(j['neck'], 10)
    c.save(); c.translate(*j['head']); c.rotate(j['tilt'])       # 方头、天线、一条灯做的眼睛
    seg(c, 0, -62, 0, -100, role, 4, a); dot(c, 0, -106, 7, 'warn', a * (.4 + .6 * (SIN(t * 6 + seed) > 0)))
    outline(c, [skia.Path().addRRect(rr(-68, -62, 68, 44, 20))], role, 5, a, bg)
    q = 14 if side else 0
    c.drawRRect(rr(-46 + q, -34, 46 + q, 10, 16), fill('#000000', a)); glow_line(c, skia.Path().addRRect(rr(-46 + q, -34, 46 + q, 10, 16)), 'alt', 3, a)
    b = 1 if (t + seed) % 3.1 > .14 else .15
    for k in (-1, 1):
        c.drawOval(oval(q + k * 20, -12, 9, 11 * b), fill(ink('good' if role != 'dim' else 'dim'), a))
    c.restore()
    if not side:
        arm('L')
    arm('R')


BODIES = dict(flow=flow, signal=signal, mesh=mesh, circuit=circuit)


def figure(c, pose, role, t, a=1.0, turn=1, side=None, seed=0.0, core='', fade=1):
    """画一个人。side 侧身；core 胸口里亮着的东西 heart / knot / alarm。返回关节，给别的效果用。"""
    if side is None:
        side = abs(pose['lean']) > 3.5 or abs(pose['hipL'] - pose['hipR']) > 26
    j = solve(pose, BOT if style() == 'circuit' else BODY)
    c.save(); c.scale(turn, 1)
    BODIES[style()](c, j, side, role, t, a, seed)
    x, y, r, n = frame(j)
    if core:
        c.save(); c.translate(x, y + 0); c.rotate(r); c.translate(0, 62)
        b = 1 + .16 * max(0, SIN(t * 7.5)) ** 3
        if core == 'heart':
            c.drawCircle(0, 0, 46, fill('#000000', .55 * a)); c.scale(b * .74, b * .74); from ..scene_kit import heart_path; p = heart_path(1.0); c.drawPath(p, fill(ink('warn'), .8 * a)); glow_line(c, p, 'warn', 6, a)
        elif core == 'knot':
            c.drawCircle(0, 0, 50, fill('#000000', .55 * a))
            p = smooth([(30 * COS(i * 2.4 + t * .8) * (1 - .2 * SIN(i)), 34 * SIN(i * 1.7 + t * .5)) for i in range(16)]); glow_line(c, p, 'warn', 4.4, a)
        else:
            for i in range(3):
                k = (t * 1.2 + i / 3) % 1; ring(c, 0, 0, 14 + 62 * k, 'warn', 5 * (1 - k) + 1, a * (1 - k))
            dot(c, 0, 0, 12, 'warn', a)
        c.restore()
    c.restore()
    return j
