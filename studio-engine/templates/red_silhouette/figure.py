"""单色剪影火柴人：圆头和身体分开，四肢圆润，黑色细缝分出前后。动作都是连续的循环。
侧面 side：a1 a2 是背的下半段、上半段，a3 是头的方向（0 竖直向上，正数朝前）；s e 是肩、肘，l k 是髋、膝（0 竖直向下，正数朝前，肘和膝叠加）。N 近侧，F 远侧。
正面 front：lean 身体，head 头左右歪，drop 头往下低，w 肩宽；1 是画面左边，2 是右边。"""
import math

import skia

from ..scene_kit import box, clamp, ease, fill, lerp, line, noise, oval, poly, rr, smooth

K = '#000000'
R, ARM, LEG, GAP = 46, 42, 50, 8
SIN, PI = math.sin, math.pi

SIDE = dict(a1=4, a2=8, a3=6, sN=-6, eN=8, sF=6, eF=10, lN=-3, kN=0, lF=4, kF=-2, dy=0, neck=66)
FRONT = dict(lean=0, head=0, drop=0, w=56, s1=-9, e1=4, s2=9, e2=-4, l1=-2, k1=0, l2=2, k2=0, dy=0, dx=0, u1=76, f1=72, u2=76, f2=72)


def _walk(t, beat, leg, arm, lift):
    p = t / beat * PI
    s, q = SIN(p), math.cos(p)
    return dict(lN=leg * s, kN=-6 - lift * max(0, q), lF=-leg * s, kF=-6 - lift * max(0, -q), sN=-arm * s, sF=arm * s, eN=14 + 8 * max(0, -s), eF=14 + 8 * max(0, s), dy=-7 * abs(q))


# ---- 每个动作：(视角, 函数(全片时间, 动作开始后的秒数) → 角度) ----
def sit(t, u):
    b = SIN(t * 2.1)
    return dict(a1=10 + b, a2=26 + 1.6 * b, a3=34 + 2.5 * SIN(t * 1.5), sN=24 - b, eN=34, sF=30, eF=30, lN=82, kN=-90, lF=88, kF=-92)


def sit_droop(t, u):
    b = SIN(t * 2.1)
    return dict(a1=17 + b, a2=52 + 2 * b, a3=70 + 3 * SIN(t * 1.5), sN=14 - 2 * b, eN=44, sF=22, eF=42, lN=82, kN=-90, lF=90, kF=-93)


def head_hands(t, u):
    b = SIN(t * 2.4)
    return dict(a1=30 + b, a2=66 + 1.5 * b, a3=96 + 3 * SIN(t * 3.1), sN=4 + b, eN=118 + 2 * b, sF=14 + b, eF=112, lN=80, kN=-84, lF=88, kF=-90, neck=62)


def walk(t, u):
    return dict(a1=3, a2=11 + 2 * SIN(t * 6), a3=9, **_walk(t, .52, 27, 34, 46))


def trudge(t, u):
    s = SIN(t / .62 * PI)
    return {**dict(a1=36 + 2 * s, a2=66 + 3 * s, a3=84 + 5 * SIN(t / .31 * PI)), **_walk(t, .62, 24, 0, 40), 'sN': 4 + 9 * s, 'eN': 4, 'sF': 8 - 9 * s, 'eF': 4}


def fight(t, u):
    s = SIN(t * 4.2)
    return dict(a1=16 + 2 * s, a2=34 + 3 * s, a3=26 + 3 * s, sN=42 + 16 * s, eN=52 - 26 * s, sF=78 - 16 * s, eF=70 + 24 * s, lN=26, kN=-52, lF=40, kF=-46, dy=4 * abs(s))


def loom(t, u):
    s = SIN(t * 3.2)
    return dict(a1=30 + 2 * s, a2=72 + 3 * s, a3=88 + 4 * s, sN=68 + 5 * s, eN=34 + 6 * s, sF=80 - 5 * s, eF=30, lN=18, kN=-40, lF=30, kF=-36, dy=4 * s)


def brace(t, u):
    """半跪，双手把东西顶在头上，被砸得一下下发抖。"""
    h = max(0, SIN(t * 5.3)) ** 6
    return dict(a1=20 + 5 * h, a2=30 + 6 * h, a3=22 + 8 * h, sN=112 - 6 * h, eN=44 + 12 * h, sF=126 - 6 * h, eF=30 + 12 * h, lN=6, kN=-96, lF=78 - 4 * h, kF=-82, dy=0)


def lunge(t, u):
    h = max(0, SIN(t * 4.4)) ** 6
    return dict(a1=34 + 4 * h, a2=40 + 5 * h, a3=24 + 6 * h, sN=112 - 6 * h, eN=40 + 12 * h, sF=126 - 6 * h, eF=26 + 12 * h, lN=-40, kN=-46, lF=74 - 6 * h, kF=-62, dy=0)


def inspect(t, u):
    s = SIN(t * 2.6)
    return dict(a1=13 + 2 * s, a2=30 + 3 * s, a3=26 + 6 * SIN(t * 2.6 + .6), sN=26 + 5 * s, eN=54 + 7 * s, sF=40, eF=112, lN=-6, kN=-4, lF=14, kF=-14)


def haul(t, u):
    s = SIN(t / .7 * PI)
    return {**dict(a1=-12 + 2 * s, a2=-4 + 3 * s, a3=12 + 4 * s), **_walk(t, .7, 34, 0, 58), 'sN': 34, 'eN': 70, 'sF': 44, 'eF': 62}


def droop(t, u):
    s = SIN(t * 1.7)
    return dict(lean=1.2 * s, drop=34 + 3 * SIN(t * 2.2), head=2 * s, s1=-8 - s, e1=5, s2=8 - s, e2=-5)


def stand(t, u):
    s = SIN(t * 1.9)
    return dict(lean=.8 * s, head=2 * s, s1=-10 - s, s2=10 - s)


def think(t, u):
    s = SIN(t * 2)
    return dict(lean=1.6 * s, head=6 + 4 * SIN(t * 1.4), s1=-22, e1=112 + 3 * s, s2=42 + 3 * s, e2=-180 - 5 * s, u2=60, f2=112, w=54)


def cheek(t, u):
    s = SIN(t * 2.2)
    return dict(lean=2 * s, head=9 + 4 * s, drop=5, s1=-10 - 2 * s, e1=6, s2=44 + 3 * s, e2=-182 - 4 * s, u2=60, f2=116)


def shiver(t, u):
    j = SIN(t * 47)
    return dict(lean=.6 * SIN(t * 2), dx=2.6 * j, head=2 * SIN(t * 39), drop=16 + 2 * SIN(t * 2.4), s1=-7, e1=5, s2=22, e2=-112, w=52)


def cover(t, u):
    j = SIN(t * 47)
    return dict(dx=2.6 * j, drop=22, head=2 * SIN(t * 39), s1=-48, e1=184, s2=48, e2=-184, u1=56, u2=56, f1=104, f2=104, w=52)


def wave(t, u):
    s = SIN(t * 7.4)
    return dict(lean=2.4 * SIN(t * 3.7), head=8 * SIN(t * 3.7), s1=-104 - 5 * s, e1=-62 - 24 * s, s2=26, e2=-104 + 5 * s)


def hips(t, u):
    s = SIN(t * 2)
    return dict(lean=s, head=3 * s, s1=-52, e1=100, s2=52, e2=-100)


def guffaw(t, u):
    """叉腰大笑，笑到弯腰又直起来。"""
    k = .5 - .5 * math.cos(t * 3.1)
    q = SIN(t * 19) * 2.2
    return dict(lean=5 + 24 * k + q * .4, head=2 + 14 * k + q, drop=10 * k, s1=-56 - 6 * k, e1=96, s2=52 + 14 * k, e2=-100, l1=-12, k1=16 * k, l2=14 + 14 * k, k2=-34 * k, dy=0)


def giggle(t, u):
    q = SIN(t * 17)
    return dict(lean=1.6 * SIN(t * 2.6), head=5 * SIN(t * 2.6) + q, drop=4 + 2.4 * q, s1=-9, s2=9, l1=-4, l2=4)


def nudge(t, u):
    """一只手搭过去推旁边的人。"""
    s = SIN(t * 5.2)
    return dict(lean=4 + 3 * s, head=6 + 3 * s, drop=3 + 2 * SIN(t * 17), s1=-24 + 3 * s, e1=52, s2=88 + 5 * s, e2=26 + 8 * s, l1=-8, l2=8)


def pray(t, u):
    s = SIN(t * 1.8)
    return dict(dy=-3 * s, head=s, s1=-32 - s, e1=96, s2=32 + s, e2=-96, l1=-78, k1=146, l2=78, k2=-146, w=56)


def stool(t, u):
    s = SIN(t * 2)
    return dict(lean=s, drop=6 + 2 * s, head=2 * s, s1=-24, e1=42, s2=24, e2=-42, l1=-12, k1=8, l2=12, k2=-8, sit=1)


def stool_palm(t, u):
    s = SIN(t * 2)
    return dict(lean=-2 + s, drop=16 + 2 * s, head=-8 + 2 * s, s1=-50, e1=184 + 3 * s, u1=56, f1=106, s2=26, e2=-44, l1=-12, k1=8, l2=12, k2=-8, sit=1)


def stool_slump(t, u):
    s = SIN(t * 2)
    return dict(lean=s, drop=lerp(8, 54, ease((u - .4) / 2.2)) + 2 * s, head=2 * s, s1=-15, e1=30, s2=15, e2=-30, l1=-7, k1=6, l2=7, k2=-6, sit=1, w=50)


def sway_book(t, u):
    s = SIN(t * 2.6)
    return dict(lean=2.5 * s, head=5 * s, s1=-28, e1=118, s2=26 + 16 * s, e2=-8 - 14 * s)


MOVES = {f.__name__: ('side', f) for f in (sit, sit_droop, head_hands, walk, trudge, fight, loom, brace, lunge, inspect, haul)}
MOVES.update({f.__name__: ('front', f) for f in (droop, stand, think, cheek, shiver, cover, wave, hips, guffaw, giggle, nudge, pray, stool, stool_palm, stool_slump, sway_book)})


def pose(name, t, u, before=None, k=1.0):
    """某个动作此刻的角度；before 是同视角的上一个动作，k 从 0 到 1 过渡。"""
    view, f = MOVES[name]
    p = {**(SIDE if view == 'side' else FRONT), **f(t, u)}
    if before and k < 1 and MOVES[before][0] == view:
        q = {**(SIDE if view == 'side' else FRONT), **MOVES[before][1](t, u + 5)}
        p = {n: lerp(q.get(n, 0), p.get(n, 0), k) for n in {*p, *q}}
    return view, p


def dress(p, who):
    """把人物外形带进姿势里：build 胖瘦，hair 发型或帽子，wear 衣服。"""
    return {**p, 'build': who.get('build', 1), 'hair': who.get('hair', ''), 'wear': who.get('wear', ''), 'kind': who.get('kind', ''), 'big': who.get('big', 1), 'thin': who.get('thin', 1)}


ME = {}          # 主角的外形，躺在床上的人也用它
OTHERS = {}      # 图标里的大人影用的外形，由当前造型决定


def _go(o, a, n):
    r = math.radians(a)
    return o[0] + SIN(r) * n, o[1] + math.cos(r) * n


def _tube(c, pts, w, ink, cut=True, bend=26):
    p = skia.Path().moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    for h, n in ((K, w + GAP * 2), (ink, w)) if cut else ((ink, w),):
        pen = line(h, n)
        pen.setPathEffect(skia.CornerPathEffect.Make(bend))
        c.drawPath(p, pen)


def figure(c, view, p, ink, look='', face='', t=0.0, tool=None):
    """原点在脚下，高约 440，朝右。tool(c, 关节) 画在近侧手臂之前。返回关节坐标（以脚下为原点）。"""
    return (_side if view == 'side' else _front)(c, {**OTHERS, **p}, ink, look, face, t, tool)


def _side(c, p, ink, look, face, t, tool):
    b, wear = p.get('build', 1), '' if look else p.get('wear', '')
    thin, kind, joints = p.get('thin', 1), p.get('kind', ''), p.get('kind') in ANIMALS or p.get('kind') in ROBOTS
    ARM, LEG = globals()['ARM'] * b * thin, globals()['LEG'] * b * thin
    hip = (0, 0)
    mid = _go(hip, 180 - p['a1'], 78)
    neck = _go(mid, 180 - p['a2'], 74)
    head = _go(neck, 180 - p['a3'], p['neck'])
    j = dict(hip=hip, neck=neck, head=head)
    for s in 'NF':
        j['kn' + s] = _go(hip, p['l' + s], 88)
        j['ft' + s] = _go(j['kn' + s], p['l' + s] + p['k' + s], 84)
        j['el' + s] = _go(neck, p['s' + s], 74)
        j['ha' + s] = _go(j['el' + s], p['s' + s] + p['e' + s], 70)
    low = max(j[n][1] for n in ('ftN', 'ftF', 'knN', 'knF')) + LEG / 2 - p['dy']
    j = {n: (x, y - low) for n, (x, y) in j.items()}
    mid = (mid[0], mid[1] - low)
    _tube(c, (j['neck'], j['elF'], j['haF']), ARM, ink)
    _tube(c, (j['hip'], j['knF'], j['ftF']), LEG, ink)
    _tube(c, (j['hip'], j['knN'], j['ftN']), LEG, ink)
    if kind in ANIMALS:
        _tail(c, j['hip'], kind, ink, t, 1)
    back = skia.Path().moveTo(*j['hip']).quadTo(mid[0] - 10, mid[1], *j['neck'])
    if kind in ROBOTS:
        for a, z in ((j['hip'], mid), (mid, j['neck'])):
            c.drawLine(*a, *z, line(ink, 78, 1, skia.Paint.kButt_Cap))
        c.drawCircle(*mid, 39, fill(ink))
    else:
        c.drawPath(back, line(ink, 60 * b * (b if b > 1 else 1)))
    if wear == 'pack':
        x, y = (j['neck'][0] + mid[0]) / 2, (j['neck'][1] + mid[1]) / 2
        c.save(); c.translate(x, y); c.rotate(p['a2']); c.drawRRect(rr(-88 * b, -44, -34 * b, 62, 22), fill(ink)); c.restore()
    if look == 'dress' or wear == 'skirt':
        x, y = j['hip']
        c.save(); c.translate(x, y); c.rotate(-clamp((p['lN'] + p['lF']) / 160) * 78)     # 坐下时裙子跟着大腿抬起来
        c.drawPath(poly((-34, -40), (30, -44), (62, 58), (-58, 66)) if p['lN'] + p['lF'] < 60 else poly((-26, -14), (30, -20), (40, 66), (-34, 66)), _soft(ink, 16)); c.restore()
    if wear == 'scarf':
        _scarf(c, j['neck'], ink, t, -1)
    _head(c, j['head'], p['a3'] * .55, ink, look, face, t, p.get('hair', ''), 1, kind, p.get('big', 1))
    if tool:
        tool(c, j)
    _tube(c, (j['neck'], j['elN'], j['haN']), ARM, ink)
    if joints:
        _pins(c, [j[n] for n in ('elN', 'knN')] + [j['neck']])
    return j


def _soft(ink, w):
    q = line(ink, w)
    q.setStyle(skia.Paint.kStrokeAndFill_Style); q.setStrokeJoin(skia.Paint.kRound_Join)
    return q


def _front(c, p, ink, look, face, t, tool):
    """正面。sit 为 1 时坐着，大腿朝前变短。"""
    sit = p.get('sit', 0)
    b, wear = p.get('build', 1), '' if look else p.get('wear', '')
    thin, kind = p.get('thin', 1), p.get('kind', '')
    ARM, LEG = globals()['ARM'] * b * thin, globals()['LEG'] * b * thin
    p = {**p, 'w': p['w'] * b}
    hip = (0, 0)
    a = p['lean']
    ch = _go(hip, 180 - a, 128)
    nx, ny = math.cos(math.radians(a)), SIN(math.radians(a))
    up = _go((0, 0), 180 - a - p['head'], 74 - p['drop'])
    j = dict(hip=hip, neck=ch, head=(ch[0] + up[0], ch[1] + up[1]))
    for s, d in (('1', -1), ('2', 1)):
        sh = (ch[0] + d * p['w'] * nx, ch[1] + d * p['w'] * ny + 12)
        j['sh' + s] = sh
        j['el' + s] = _go(sh, p['s' + s] + a * .4, p['u' + s])
        j['ha' + s] = _go(j['el' + s], p['s' + s] + p['e' + s] + a * .4, p['f' + s])
        h = (hip[0] + d * lerp(29, 46, sit), hip[1] + 10)
        j['hp' + s] = h
        j['kn' + s] = _go(h, p['l' + s], lerp(78, 26, sit))
        j['ft' + s] = _go(j['kn' + s], p['l' + s] + p['k' + s], 82)
    low = max(j[n][1] for n in ('ft1', 'ft2', 'kn1', 'kn2')) + LEG / 2 - p['dy']
    j = {n: (x + p['dx'], y - low) for n, (x, y) in j.items()}
    if kind in ANIMALS:
        _tail(c, j['hip'], kind, ink, t, 0)
    for s in '12':
        _tube(c, (j['hp' + s], j['kn' + s], j['ft' + s]), LEG, ink)
    (x, y), (hx, hy) = j['neck'], j['hip']
    top = p['w'] - 4
    dress = look == 'dress' or wear == 'skirt'
    w = 60 if dress else 30 * b ** 2
    if p.get('big', 1) > 1.2 and not dress:                      # 大头小人：身体是上窄下宽的水滴
        top, w = p['w'] * .55, 44
    c.drawPath(poly((x - top * nx, y - top * ny + 8), (x + top * nx, y + top * ny + 8), (hx + w, hy + (46 if dress else 8)), (hx - w, hy + (46 if dress else 8))), _soft(ink, 14 if kind in ROBOTS else 44))
    if kind in ROBOTS:
        q = (x + (hx - x) * .42, y + (hy - y) * .42)
        c.drawRRect(rr(q[0] - 34, q[1] - 24, q[0] + 34, q[1] + 24, 8), line(K, 7))
        for i in (-1, 0, 1):
            c.drawCircle(q[0] + i * 19, q[1], 6, fill(K))
    if look == 'tie' or wear == 'tie':
        c.drawPath(poly((x - 9, y - 8), (x + 9, y - 8), (hx + 13, hy - 34), (hx, hy - 16), (hx - 13, hy - 34)), fill(K))
    if wear == 'stripes':
        for q in (.34, .60, .86):
            u = (x + (hx - x) * q, y + (hy - y) * q); n = p['w'] + 26 - 24 * q; c.drawLine(u[0] - n * nx, u[1] - n * ny, u[0] + n * nx, u[1] + n * ny, line(K, 9, 1, skia.Paint.kButt_Cap))
    elif wear == 'vest':
        c.drawLine(x, y + 4, hx, hy + 14, line(K, 7)); c.drawPath(poly((x - 26, y - 22), (x, y + 30), (x + 26, y - 22), close=False), line(K, 7))
    elif wear == 'pack':
        for d in (-1, 1):
            c.drawLine(x + d * 34 * nx, y - 18 + d * 34 * ny, hx + d * 30, hy - 22, line(K, 8))
    if not sit and not dress and abs(j['kn1'][0] - j['kn2'][0]) < 72:
        c.drawLine(hx, hy + 18, (j['ft1'][0] + j['ft2'][0]) / 2, 0, line(K, GAP, 1, skia.Paint.kButt_Cap))
    up = [s for s in '12' if j['ha' + s][1] < j['neck'][1] + 14]      # 抬到脸边的手盖住头，垂下的手在头后
    for s in '12':
        if s not in up:
            _tube(c, (j['sh' + s], j['el' + s], j['ha' + s]), ARM, ink)
    if wear == 'scarf':
        _scarf(c, j['neck'], ink, t, 1)
    _head(c, j['head'], a + p['head'] * .8, ink, look, face, t, p.get('hair', ''), 0, kind, p.get('big', 1))
    if tool:
        tool(c, j)
    for s in up:
        _tube(c, (j['sh' + s], j['el' + s], j['ha' + s]), ARM, ink)
    if kind in ANIMALS or kind in ROBOTS:
        _pins(c, [j[n + s] for n in ('sh', 'el', 'kn') for s in '12'])
    return j


ANIMALS = ('cat', 'fox', 'bear', 'rabbit', 'deer')
ROBOTS = ('box', 'dome', 'screen')


def _pins(c, pts):
    """皮影和机器人关节上的小圆孔。"""
    for x, y in pts:
        c.drawCircle(x, y, 7, fill(K))


def _tail(c, at, kind, ink, t, side):
    x, y = at; w = 12 * SIN(t * 2.6)
    if kind in ('bear', 'rabbit', 'deer'):
        if side:
            c.drawCircle(x - 38, y - 8, 20, fill(ink))
        return
    if side:
        p = skia.Path().moveTo(x - 10, y - 6).cubicTo(x - 90, y + 20, x - 110, y - 50 + w, x - 96 + w, y - 112)
    else:
        p = skia.Path().moveTo(x + 10, y - 6).cubicTo(x + 90, y + 30, x + 128, y - 10 + w, x + 112 + w, y - 84)
    c.drawPath(p, line(K, 60 if kind == 'fox' else 36)); c.drawPath(p, line(ink, 44 if kind == 'fox' else 20))


def _creature(c, kind, ink, t, side):
    """动物头和机器人头的剪影，侧面时脸朝右。原点在头中心，和圆头一样大。"""
    w = 3 * SIN(t * 3)
    d = 1 if side else 0
    if kind in ROBOTS:
        for i in ((0,) if kind != 'dome' else (-1, 1)):
            c.drawLine(i * 26, -40, i * 40 + w, -84, line(ink, 8)); c.drawCircle(i * 40 + w, -88, 12, fill(ink))
        if kind == 'dome':
            c.drawPath(skia.Path().moveTo(-50, 40).lineTo(-50, -4).cubicTo(-50, -72, 50, -72, 50, -4).lineTo(50, 40).close(), _soft(ink, 6))
        else:
            r = (-56, -46, 56, 44) if kind == 'screen' else (-48, -48, 48, 46)
            c.drawRRect(rr(*r, 14), fill(ink))
            for q in (-1, 1):
                c.drawRRect(rr(q * (r[2] + 7) - 9, -16, q * (r[2] + 7) + 9, 16, 5), fill(ink))
        return
    if kind in ('cat', 'fox'):
        h = 86 if kind == 'cat' else 100
        for q in (-1, 1):
            x = q * 28 - 8 * d
            c.drawPath(poly((x - 20, -26), (x + q * 9 + w, -h), (x + 20, -26)), _soft(ink, 6))
    elif kind == 'bear':
        for q in (-1, 1):
            c.drawCircle(q * 36 - 6 * d, -38, 20, fill(ink))
    elif kind == 'rabbit':
        for q in (-1, 1):
            c.save(); c.translate(q * 18 - 12 * d, -34); c.rotate(q * 9 - 14 * d + w); c.drawOval(oval(0, -44, 15, 52), fill(ink)); c.restore()
    elif kind == 'deer':
        for q in (-1, 1):
            c.save(); c.translate(q * 20 - 8 * d, -34); c.scale(q, 1)
            for a, b, e in (((0, 0), (10, -40), (34, -78)), ((10, -34), (30, -40), (46, -38)), ((16, -52), (8, -72), (4, -88))):
                c.drawPath(skia.Path().moveTo(*a).quadTo(*b, *e), line(ink, 11))
            c.restore()
    if side:
        n = dict(cat=(56, 14, 16, 13), fox=(74, 20, 0, 0), bear=(54, 16, 22, 18), rabbit=(48, 14, 18, 16), deer=(62, 18, 20, 16))[kind]
        if kind == 'fox':
            c.drawPath(poly((10, -26), (84, 18), (14, 38)), _soft(ink, 6))
        else:
            c.drawOval(oval(*n), fill(ink))
    elif kind in ('fox', 'deer'):
        c.drawPath(poly((-34, 10), (0, 58), (34, 10)), _soft(ink, 8))


def crown(c, ink, t):
    """主角头上的耳朵、天线或头发，给道具里单独画的头用。"""
    if ME.get('kind'):
        _creature(c, ME['kind'], ink, t, 0)
    elif ME.get('hair'):
        _hair(c, ME['hair'], ink, t, 0, False)


def _scarf(c, at, ink, t, front):
    """围巾：脖子上一圈，一条尾巴飘在身后（侧面）或垂在胸前（正面）。"""
    x, y = at; s = 9 * SIN(t * 3.4)
    tail = smooth([(x, y - 22), (x - 60, y - 14 + s * .4), (x - 118, y + 8 - s)]) if front < 0 else smooth([(x + 26, y - 14), (x + 34, y + 30), (x + 30 + s * .5, y + 78)])
    c.drawPath(tail, line(K, 40)); c.drawPath(tail, line(ink, 26))
    c.drawLine(x - 30, y - 22, x + 30, y - 22, line(K, 46)); c.drawLine(x - 30, y - 22, x + 30, y - 22, line(ink, 30))


HAIR = ('pony', 'long', 'bob', 'bun', 'buns', 'afro', 'curls', 'spiky', 'quiff', 'braid', 'beanie', 'cap', 'mohawk')


def _hair(c, kind, ink, t, side, front):
    """头发和帽子的剪影。front 为真时画盖在头上的黑色细缝，否则画头后面的外形。侧面时脸朝右。"""
    w = 7 * SIN(t * 3)
    if front:
        if kind in ('beanie', 'cap'):
            c.drawPath(smooth([(-R - 6, -14), (0, -22), (R + 6, -14)]) if kind == 'beanie' else smooth([(-R - 4, -12), (0, -20), (R + 4, -14)]), line(K, 8))
            if kind == 'cap':
                c.drawPath(skia.Path().moveTo(6, -26).lineTo(R + 40, -20).quadTo(R + 48, -12, R + 38, -8).lineTo(10, -12).close(), fill(ink))
        elif kind in ('bob', 'long'):                # 脸的轮廓：一圈黑缝，头顶留空和头发连成一片
            c.drawArc(oval(9 if side else 0, 4, 35, 37), -52 if side else -28, 262 if side else 236, False, line(K, 7))
        return
    if kind == 'pony':
        c.drawPath(skia.Path().moveTo(-20, -36).cubicTo(-84, -64, -100, 10 + w, -92, 62 + w).cubicTo(-66, 44 + w, -52, 10, -30, 4).close(), fill(ink))
    elif kind == 'braid':
        for i in range(5):
            c.drawCircle(-44 - i * 9, -4 + i * 27 + w * i / 4, 19 - i * 2, fill(ink))
    elif kind in ('long', 'bob'):
        low = 98 if kind == 'long' else 46
        q = ((-20, -56), (20, -56), (58, -22), (60, 20), (68, low), (34, low + 4), (22, 44), (-22, 44), (-34, low + 4), (-68, low), (-60, 20), (-58, -22)) if not side else ((-14, -56), (22, -54), (46, -28), (20, 20), (0, 40), (-14 + w, low), (-70 + w, low + 4), (-60, 20), (-56, -22))
        p = poly(*q); pen = _soft(K, 26); hair = _soft(ink, 12)
        for h in (pen, hair):
            h.setPathEffect(skia.CornerPathEffect.Make(26)); c.drawPath(p, h)
    elif kind == 'bun':
        c.drawCircle(-34 if side else 0, -R - (6 if side else 16), 24, fill(ink))
    elif kind == 'buns':
        for d in (-1, 1):
            c.drawCircle(d * 40 - (10 if side else 0), -R + 2, 25, fill(ink))
    elif kind in ('afro', 'curls'):
        a0, r, q = (118, 42, 34) if kind == 'afro' else (82, 40, 20)
        for i in range(9):
            a = math.radians(-a0 + i * a0 / 4 - (18 if side else 0)); c.drawCircle(SIN(a) * r * 1.12, -8 - math.cos(a) * r * 1.12, q, fill(ink))
    elif kind == 'spiky':
        for i, a in enumerate((-78, -46, -16, 16, 46)):
            c.save(); c.rotate(a - (14 if side else 0)); c.drawPath(poly((-20, -34), (2, -82 - 6 * (i % 2)), (20, -34)), _soft(ink, 6)); c.restore()
    elif kind == 'mohawk':
        for i in range(6):
            a = math.radians((-70 if side else -30) + i * (24 if side else 12)); c.drawLine(SIN(a) * 34, -math.cos(a) * 34, SIN(a) * 74, -math.cos(a) * 74, line(ink, 20))
    elif kind == 'quiff':
        c.drawPath(skia.Path().moveTo(-44, -20).cubicTo(-52, -78, 20, -96, 62, -72).cubicTo(58, -50, 50, -40, 40, -22).close(), _soft(ink, 6))
    elif kind == 'beanie':
        c.drawPath(skia.Path().moveTo(-R - 4, -16).cubicTo(-R - 6, -84, R + 6, -84, R + 4, -16).close(), _soft(ink, 4)); c.drawCircle(0, -76, 14, fill(ink))
    elif kind == 'cap':
        c.drawPath(skia.Path().moveTo(-R - 2, -14).cubicTo(-R - 2, -72, R + 2, -72, R + 2, -14).close(), _soft(ink, 4))


def _head(c, at, tilt, ink, look, face, t, hair='', side=0, kind='', big=1):
    c.save(); c.translate(*at); c.rotate(tilt)
    if big != 1:
        c.translate(0, -R * (big - 1) * .8); c.scale(big, big)
    if kind and look != 'smiley':
        c.drawCircle(0, 0, R + GAP, fill(K)); _creature(c, kind, ink, t, side)
        if kind in ANIMALS:
            c.drawCircle(0, 0, R, fill(ink))
        if look == 'hat':
            c.drawPath(poly((-26, -38), (-20, -76), (22, -76), (28, -38)), _soft(ink, 8)); c.drawLine(-58, -36, 62, -36, line(K, 20)); c.drawLine(-58, -38, 62, -38, line(ink, 12))
        elif look == 'dress':                                    # 头上的蝴蝶结
            for q in (-1, 1):
                p = poly((-4, -46), (-4 + q * 34, -64), (-4 + q * 34, -30)); c.drawPath(p, line(K, 12)); c.drawPath(p, _soft(ink, 4))
        blink = .12 if t % 3.7 < .12 else 1
        if face == 'laugh':
            c.drawPath(skia.Path().moveTo(-22, 8).quadTo(4, 22, 30, 4).quadTo(20, 34, 3, 33).quadTo(-16, 30, -22, 8).close(), fill(K))
        if kind == 'screen':
            c.drawRRect(rr(-42, -34, 42, 30, 8), fill(K))
        for x in ((16,) if side and kind in ANIMALS else (-6, 28) if side else (-17, 17)):
            if kind in ROBOTS:
                c.drawRRect(rr(x - 8, -10 - 12 * blink, x + 8, -10 + 12 * blink, 4), fill(ink if kind == 'screen' else K))
            else:
                c.drawOval(oval(x, -8, 6.5, 9 * blink), fill(K))
        c.restore()
        return
    hair = '' if look in ('hat', 'dress', 'smiley') else hair
    if hair not in ('', 'long', 'bob'):
        c.drawCircle(0, 0, R + GAP, fill(K))
    if hair:
        _hair(c, hair, ink, t, side, False)
    if look == 'dress':
        w = 7 * SIN(t * 3)
        c.drawPath(skia.Path().moveTo(-30, -20).cubicTo(-82, -26, -84, 26 + w, -112, 40 + w).cubicTo(-76, 60 + w, -44, 40, -28, 12).close(), fill(ink))
    if not hair:
        c.drawCircle(0, 0, R + GAP, fill(K))
    if look == 'smiley':
        c.drawCircle(0, 0, R - 3, line(ink, 7))
    else:
        c.drawCircle(0, 0, R, fill(ink))
    if look == 'hat':
        c.drawPath(poly((-34, -30), (-26, -74), (28, -74), (36, -30)), _soft(ink, 8)); c.drawLine(-66, -26, 72, -26, line(K, 20)); c.drawLine(-66, -28, 72, -28, line(ink, 12))
        w = 7 * SIN(t * 3)
        c.drawPath(skia.Path().moveTo(-36, -8).cubicTo(-76, -8, -72, 40 + w, -92, 58 + w).cubicTo(-56, 62 + w, -36, 40, -28, 20).close(), fill(ink))
    if hair:
        _hair(c, hair, ink, t, side, True)
    d = ink if look == 'smiley' else K
    if face == 'laugh':
        q = 4 * abs(SIN(t * 17))
        c.drawPath(skia.Path().moveTo(-28, 2).quadTo(2, 20, 34, -4).quadTo(26, 32 + q, 2, 30 + q).quadTo(-20, 26 + q, -28, 2).close(), fill(d))
        if look == 'smiley':
            for x in (-14, 16):
                c.drawCircle(x, -16, 6, fill(d))
    elif face:
        for x in (-10, 20):
            c.drawCircle(x, -7, 4.6, fill(d))
        c.drawPath(skia.Path().moveTo(-8, 20).quadTo(5, 8, 20, 20), line(d, 6))
    c.restore()


def effect(c, kind, ink, t):
    """头顶的手绘细线，一直在抖。原点在头中心。"""
    beat = int(t * 9)
    if kind == 'steam':
        k = (t * .9) % 1
        for i in (-1, 0, 1):
            y = -60 - 14 * k
            c.drawPath(smooth([(i * 18 + 6 * SIN(q * 1.9 + t * 5 + i), y - q * 10) for q in range(6)]), line(ink, 4.5, .95 * SIN(k * PI) ** .5 if 0 < k < 1 else 0))
    elif kind == 'scribble':
        for z in range(2):
            pts = [(SIN(q * 2.3 + z + noise(q, beat + z) * .7) * (26 + 28 * noise(q, z + 3)), -108 + math.cos(q * 1.8 + z) * (16 + 20 * noise(q, z + 5))) for q in range(20)]
            c.drawPath(smooth(pts), line(ink, 3.6))
    elif kind == 'question':
        from ..scene_kit import font, text
        for i, (x, y, s) in enumerate(((44, -62, 44), (78, -84, 56))):
            c.save(); c.translate(x, y + 5 * SIN(t * 5 + i)); c.rotate(12 + 9 * SIN(t * 6 + i * 2)); text(c, '?', 0, 14, font('Outfit-SemiBold', s), fill(ink)); c.restore()
    elif kind == 'ache':
        for i in range(3):
            a = -.5 + i * .45; r = 62 + 26 * ((t * 1.8 + i / 3) % 1)
            c.drawLine(SIN(a) * r, -math.cos(a) * r, SIN(a) * (r + 34), -math.cos(a) * (r + 34), line(ink, 6))
    elif kind == 'sweat':
        for i in range(3):
            k = (t * 1.1 + i / 3) % 1; a = -.9 + i * .55
            c.drawOval(oval(SIN(a) * (62 + 40 * k), -math.cos(a) * (62 + 34 * k), 5, 9 * (1 - k * .5)), fill(ink, 1 - k))


EFFECTS = ('steam', 'scribble', 'question', 'ache', 'sweat')
