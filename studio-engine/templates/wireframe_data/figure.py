"""S18 的线框假人：深灰填充、白色细线，没有五官。him 和 her 两种体型。"""
import math

import skia

from ..scene_kit import box, clamp, fill, line, linear, oval, smooth, solve

BODY = dict(torso=230, neck=34, headr=74, uarm=126, farm=118, thigh=168, shin=168, shw=88, hipw=36, foot=10)
EDGE = '#E9ECEF'
WHO = {'him': dict(w=92, waist=70, k=1.0), 'her': dict(w=74, waist=52, k=.93)}


def torso(j, who):
    """躯干轮廓，以及“沿身体坐标取点”的函数。"""
    ch, hp = j['chest'], j['hip']
    dx, dy = hp[0] - ch[0], hp[1] - ch[1]
    n = math.hypot(dx, dy) or 1
    ux, uy = dx / n, dy / n
    P = lambda a, b: (ch[0] + uy * a + ux * b, ch[1] - ux * a + uy * b)
    w, v = WHO[who]['w'], WHO[who]['waist']
    b = skia.Path().moveTo(*P(-24, -2)); b.lineTo(*P(24, -2)); b.quadTo(*P(w, 2), *P(w + 2, 40))
    if who == 'her':
        b.quadTo(*P(v + 6, n * .45), *P(v, n * .62)); b.lineTo(*P(v + 58, n + 118)); b.quadTo(*P(0, n + 134), *P(-v - 58, n + 118)); b.lineTo(*P(-v, n * .62)); b.quadTo(*P(-v - 6, n * .45), *P(-w - 2, 40))
    else:
        b.lineTo(*P(v, n + 16)); b.quadTo(*P(0, n + 26), *P(-v, n + 16)); b.lineTo(*P(-w - 2, 40))
    b.quadTo(*P(-w, 2), *P(-24, -2)); b.close()
    return b, P, n


def figure(c, pose, who='him', turn=1, a=1.0, inside=None, w=3.6, clear=0.0):
    """原点在脚下，高约 760。clear 0–1 让身体变透明，inside(c, j, P, n) 画身体里面的东西。返回关节。"""
    j = solve(pose, BODY)
    k = WHO[who]['k']
    skin = '#23272F'
    c.save(); c.scale(turn * k, k)

    def limb(pts, d):
        p = skia.Path().moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        c.drawPath(p, line(EDGE, d + w * 2, a)); c.drawPath(p, line(skin, d))

    def arm(s):
        q = -1 if s == 'L' else 1
        o = j['sh' + s]
        limb([(o[0] - q * (4 if who == 'him' else 18), o[1] + 14), j['el' + s], j['ha' + s]], 30 if who == 'him' else 25)
    for s in 'LR':
        limb([j['hp' + s], j['kn' + s], j['ft' + s]], 42 if who == 'him' else 32)
    front = {s: abs(j['ha' + s][0] - j['hip'][0]) < 86 or j['ha' + s][1] < j['chest'][1] for s in 'LR'}
    for s in 'LR':
        if not front[s]:
            arm(s)
    b, P, n = torso(j, who)
    hx, hy = j['head']
    c.drawLine(*P(0, 10), hx, hy, line(EDGE, 30 + w * 2, a, cap=skia.Paint.kButt_Cap)); c.drawLine(*P(0, 10), hx, hy, line(skin, 30))
    if who == 'her':                                 # 长发在身后
        c.save(); c.translate(hx, hy); c.rotate(j['tilt']); h = smooth([(-58, -40), (-72, 30), (-66, 104), (-30, 122), (30, 122), (66, 104), (72, 30), (58, -40), (0, -80)], True)
        c.drawPath(h, fill('#3A404B')); c.drawPath(h, line(EDGE, w, a * .7)); c.restore()
    c.drawPath(b, linear(P(-90, 0), P(90, n), [(0, '#3B4250'), (1, '#20242C')])); c.drawPath(b, line(EDGE, w, a))
    if clear:
        c.drawPath(b, fill('#0E1116', clear * .92))
        c.drawPath(b, line(EDGE, w, a))
    if inside:
        inside(c, j, P, n)
    c.save(); c.translate(hx, hy); c.rotate(j['tilt'])
    f = oval(0, 0, 55, 68)
    c.drawOval(f, fill('#2B3039')); c.save(); c.clipPath(skia.Path().addOval(f), doAntiAlias=True)
    if who == 'her':
        c.drawPath(smooth([(-80, 26), (-46, -22), (6, -40), (52, -12), (80, 30), (70, -90), (-70, -90)], True), fill('#444B58'))
    else:
        c.drawRect(box(-70, -80, 70, -24), fill('#4A5160'))
    c.restore(); c.drawOval(f, line(EDGE, w, a)); c.restore()
    for s in 'LR':
        if front[s]:
            arm(s)
    c.restore()
    return j
