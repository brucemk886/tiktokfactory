"""S01 的另外三种小人：gummy 胖橡皮人，object 物件脑袋，chalk 粉笔线条人。骨架、动作、表情都用原来的，手和头的位置不变。"""
import math

import skia

from core.draw import WHITE, heart_path, paint, polyline

from .rig import HEAD_R

INK = '#17131F'


def shade(h, k):
    v = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    v = [x * k if k <= 1 else x + (255 - x) * (k - 1) for x in v]
    return '#' + ''.join(f'{round(x):02X}' for x in v)


def _curve(points, close=False):
    """经过各段中点的圆滑曲线。"""
    path, n = skia.Path(), len(points)
    if close:
        mid = [((points[i][0] + points[(i + 1) % n][0]) / 2, (points[i][1] + points[(i + 1) % n][1]) / 2) for i in range(n)]
        path.moveTo(*mid[-1])
        for q, m in zip(points, mid):
            path.quadTo(*q, *m)
        path.close()
        return path
    path.moveTo(*points[0])
    path.quadTo(*points[1], *points[2])
    return path


def draw(cv, view, actor, p, j, t):
    kind = actor.look['kind']
    KINDS[kind](cv, view, actor.look, p, j, t)


def _face(cv, p, r, ink, turn=None, size=1.0, lift=0.0, white=WHITE):
    """眼睛、眉毛、嘴、脸红。r 是脸的半径。"""
    from .figure import _eye
    turn = p['yaw'] * r * 0.36 if turn is None else turn
    squeeze = 1 - 0.25 * abs(p['yaw'])
    cv.save()
    cv.translate(0, lift)
    for sign in (-1, 1):
        _eye(cv, turn + sign * r * 0.36 * squeeze * size, sign, r * size, p, ink)
    y, mouth = r * 0.43 * size, p['mouth']
    if p['open'] > 0.05:
        cv.drawOval(skia.Rect.MakeXYWH(turn - r * 0.13, y - r * 0.02, r * 0.26, r * 0.34 * p['open']), paint(ink))
    else:
        path = skia.Path()
        path.moveTo(turn - r * 0.2, y - mouth * r * 0.07)
        path.quadTo(turn, y + mouth * r * 0.25, turn + r * 0.2, y - mouth * r * 0.07)
        cv.drawPath(path, paint(ink, 1, r * 0.075))
    cv.restore()


def _order(p):
    return ('L', 'R', 1) if p['yaw'] >= 0 else ('R', 'L', -1)


# ---------------------------------------------------------------- 胖橡皮人
def gummy(cv, view, look, p, j, t):
    s, k, body = j['s'], view.ppm, look['color']
    far, near, side = _order(p)

    def limb(names, width, fill):
        a, b, c = (view(j[n]) for n in names)
        path = _curve([a, (b[0] * 1.5 - (a[0] + c[0]) * .25, b[1] * 1.5 - (a[1] + c[1]) * .25), c])
        cv.drawPath(path, paint(INK, 1, (width * s + .036) * k))
        cv.drawPath(path, paint(fill, 1, width * s * k))
        cv.save()
        cv.translate(-width * s * k * .20, -width * s * k * .12)
        cv.drawPath(path, paint(shade(fill, 1.45), .75, width * s * k * .18))
        cv.restore()

    dim = shade(body, .84)
    limb(('shoulder', 'elbow' + far, 'hand' + far), .15, dim)
    limb(('hip', 'knee' + far, 'foot' + far), .185, dim)
    limb(('hip', 'knee' + near, 'foot' + near), .185, body)
    (hx, hy), (sx, sy) = view(j['hip']), view(j['shoulder'])
    path = polyline([(hx, hy), (sx, sy + .07 * k)])
    cv.drawPath(path, paint(INK, 1, (.40 * s + .036) * k))
    cv.drawPath(path, paint(body, 1, .40 * s * k))
    cv.drawOval(skia.Rect.MakeXYWH(hx - .13 * s * k + side * .03 * k, (hy + sy) / 2 - .12 * s * k, .26 * s * k, .30 * s * k), paint(look.get('belly', shade(body, 1.6))))
    if look.get('skirt'):
        from .figure import _skirt
        cv.save()
        cv.translate(hx, hy)
        cv.scale(1.55, 1.05)
        cv.translate(-hx, -hy)
        _skirt(cv, view, j, look['skirt'], INK)
        cv.restore()
    limb(('shoulder', 'elbow' + near, 'hand' + near), .15, body)
    r = HEAD_R * s * k * 1.08
    cv.save()
    cv.translate(*view(j['head']))
    cv.rotate(j['tilt'])
    top, tip = look.get('head', 'sprout'), look.get('tip', shade(body, .7))
    sway = r * .06 * math.sin(t * 2.6)

    def part(path):
        cv.drawPath(path, paint(INK, 1, r * .15))
        cv.drawPath(path, paint(tip))
    if top == 'sprout':
        cv.drawLine(0, -r * .9, sway, -r * 1.35, paint(INK, 1, r * .2))
        for q in (-1, 1):
            part(_curve([(sway, -r * 1.3), (sway + q * r * .3, -r * 1.75), (sway + q * r * .85, -r * 1.6), (sway + q * r * .5, -r * 1.2)], True))
    elif top == 'ears':
        for q in (-1, 1):
            cv.drawCircle(q * r * .78, -r * .78, r * .42, paint(INK))
            cv.drawCircle(q * r * .78, -r * .78, r * .35, paint(body))
            cv.drawCircle(q * r * .78, -r * .78, r * .18, paint(tip))
    elif top == 'horn':
        part(polyline([(-r * .30, -r * .85), (sway, -r * 1.7), (r * .30, -r * .85)], True))
    elif top == 'curl':
        cv.drawPath(_spiral(r, sway), paint(INK, 1, r * .26))
        cv.drawPath(_spiral(r, sway), paint(tip, 1, r * .14))
    elif top == 'spikes':
        for a in (-44, -15, 15, 44):
            cv.save()
            cv.rotate(a)
            part(polyline([(-r * .2, -r * .88), (0, -r * 1.42), (r * .2, -r * .88)], True))
            cv.restore()
    egg = skia.Rect.MakeLTRB(-r * 1.1, -r, r * 1.1, r)
    cv.drawOval(egg.makeOutset(.018 * k, .018 * k), paint(INK))
    cv.drawOval(egg, paint(body))
    cv.drawOval(skia.Rect.MakeXYWH(-r * .72, -r * .80, r * .52, r * .26), paint(WHITE, .5))
    if look.get('bow'):
        for q in (-1, 1):
            part(polyline([(-side * r * .6, -r * .84), (-side * r * .6 + q * r * .42, -r * 1.1), (-side * r * .6 + q * r * .42, -r * .58)], True))
    for q in (-1, 1):
        cv.drawOval(skia.Rect.MakeXYWH(p['yaw'] * r * .3 + q * r * .62 - r * .14, r * .22, r * .28, r * .17), paint('#FF5A7A', .45))
    _face(cv, p, r, INK, size=1.12)
    if look.get('glasses'):
        for q in (-1, 1):
            cv.drawCircle(p['yaw'] * r * .36 + q * r * .40, 0, r * .30, paint(INK, 1, r * .08))
    cv.restore()


def _spiral(r, sway):
    path = skia.Path()
    path.moveTo(0, -r * .9)
    path.cubicTo(-r * .3, -r * 1.7 + sway, r * .7, -r * 1.8, r * .5 + sway, -r * 1.3)
    path.cubicTo(r * .4, -r * 1.1, r * .1, -r * 1.25, r * .25, -r * 1.42)
    return path


# ---------------------------------------------------------------- 物件脑袋
def thing(cv, view, look, p, j, t):
    s, k, top, legs = j['s'], view.ppm, look['top'], look['pants']
    far, near, side = _order(p)

    def limb(names, width, fill, end=None):
        path = polyline([view(j[n]) for n in names])
        cv.drawPath(path, paint(INK, 1, (width * s + .034) * k))
        cv.drawPath(path, paint(fill, 1, width * s * k))
        if end:
            cv.drawCircle(*view(j[names[-1]]), .068 * s * k, paint(INK))
            cv.drawCircle(*view(j[names[-1]]), .052 * s * k, paint(end))

    def shoe(name):
        x, y = view(j[name])
        path = _curve([(x - side * .07 * k, y - .07 * k), (x + side * .06 * k, y - .08 * k), (x + side * .17 * k, y + .01 * k), (x + side * .14 * k, y + .06 * k), (x - side * .08 * k, y + .06 * k)], True)
        cv.drawPath(path, paint(INK, 1, .03 * k))
        cv.drawPath(path, paint(look.get('shoes', '#F4F1EA')))
    skin = look.get('hand', '#F4F1EA')
    limb(('shoulder', 'elbow' + far, 'hand' + far), .085, shade(top, .8), skin)
    for q in (far, near):
        limb(('hip', 'knee' + q, 'foot' + q), .105, skin if look.get('skirt') else legs)
        shoe('foot' + q)
    limb(('hip', 'shoulder'), .20, top)
    if look.get('skirt'):
        from .figure import _skirt
        _skirt(cv, view, j, look['skirt'], INK)
    limb(('shoulder', 'elbow' + near, 'hand' + near), .085, top, skin)
    r = HEAD_R * s * k
    cv.save()
    cv.translate(*view(j['head']))
    cv.rotate(j['tilt'])
    kind, c = look['head'], look['color']
    beat = 1 + .02 * math.sin(t * 3)

    def out(path, fill, w=.09):
        cv.drawPath(path, paint(INK, 1, r * w * 2))
        cv.drawPath(path, paint(fill))
    if kind == 'bulb':
        cv.drawCircle(0, -r * .25, r * 2.0 * beat, paint(c, .38, 0, r * .5))
        cv.drawRect(skia.Rect.MakeLTRB(-r * .42, r * .72, r * .42, r * 1.12), paint(INK))
        for y in (.80, .97):
            cv.drawLine(-r * .32, r * y, r * .32, r * y, paint('#AEB6C8', 1, r * .1))
        out(_curve([(-r * .5, r * .86), (-r * .62, r * .45), (-r * 1.3, r * .1), (-r * 1.2, -r * 1.2), (0, -r * 1.75), (r * 1.2, -r * 1.2), (r * 1.3, r * .1), (r * .62, r * .45), (r * .5, r * .86)], True), c)
        cv.drawPath(_curve([(-r * .78, -r * .45), (-r * .76, -r * 1.0), (-r * .3, -r * 1.2)]), paint(WHITE, .85, r * .13))
        cv.drawPath(polyline([(-r * .28, -r * .86), (-r * .14, -r * 1.12), (0, -r * .86), (r * .14, -r * 1.12), (r * .28, -r * .86)]), paint('#E07A1F', .9, r * .07))
        lift = -r * .22
    elif kind == 'flower':
        cv.save()
        cv.rotate(4 * math.sin(t * 1.6))
        for i in range(9):
            cv.save()
            cv.rotate(i * 40)
            petal = skia.Path()
            petal.addOval(skia.Rect.MakeLTRB(-r * .42, -r * 1.75, r * .42, -r * .5))
            out(petal, c if i % 2 else shade(c, 1.25), .07)
            cv.restore()
        cv.restore()
        disc = skia.Path()
        disc.addCircle(0, 0, r * .90)
        out(disc, look.get('tip', '#FFD75E'))
        lift = 0
    elif kind == 'clock':
        for q in (-1, 1):
            bell = skia.Path()
            bell.addCircle(q * r * .68, -r * .92, r * .36)
            out(bell, look.get('tip', '#FFD75E'))
        cv.drawLine(0, -r, 0, -r * 1.36, paint(INK, 1, r * .16))
        disc = skia.Path()
        disc.addCircle(0, 0, r * 1.08)
        out(disc, c)
        cv.drawCircle(0, 0, r * .90, paint('#FFFDF4'))
        for i in range(12):
            a = i * math.pi / 6
            cv.drawLine(math.sin(a) * r * .76, -math.cos(a) * r * .76, math.sin(a) * r * .86, -math.cos(a) * r * .86, paint(INK, 1, r * .06))
        a = t * 1.2
        cv.drawLine(0, -r * .55, math.sin(a) * r * .22, -r * .55 - math.cos(a) * r * .22, paint(c, 1, r * .08))
        lift = r * .06
    elif kind == 'heart':
        cv.save()
        cv.scale(beat, beat)
        out(_curve([(0, r * 1.5), (-r * 1.45, r * .1), (-r * 1.35, -r * 1.25), (-r * .45, -r * 1.35), (0, -r * .55), (r * .45, -r * 1.35), (r * 1.35, -r * 1.25), (r * 1.45, r * .1)], True), c)
        cv.drawPath(_curve([(-r * .92, -r * .28), (-r * .92, -r * .74), (-r * .55, -r * .88)]), paint(WHITE, .7, r * .14))
        cv.restore()
        lift = -r * .06
    else:                                                # 云
        balls = [(-.85, .18, .52), (-.55, -.48, .58), (.12, -.72, .66), (.72, -.36, .56), (.92, .22, .48), (0, .2, .82)]
        for x, y, q in balls:
            cv.drawCircle(x * r, y * r, q * r + r * .09, paint(INK))
        for x, y, q in balls:
            cv.drawCircle(x * r, y * r, q * r, paint(c))
        for i in range(3):
            u = (t * .9 + i / 3) % 1
            cv.drawLine((i - 1) * r * .6, r * (1.05 + .5 * u), (i - 1) * r * .6 - r * .06, r * (1.22 + .5 * u), paint('#7BC8FF', 1 - u, r * .09))
        lift = 0
    _face(cv, p, r * .92, INK, lift=lift)
    if look.get('glasses'):
        for q in (-1, 1):
            cv.drawCircle(p['yaw'] * r * .33 + q * r * .33, lift, r * .25, paint(INK, 1, r * .07))
    cv.restore()


# ---------------------------------------------------------------- 粉笔线条人
def rough(h, w, seed=0, alpha=1.0):
    pen = paint(h, alpha, w)
    pen.setPathEffect(skia.PathEffect.MakeCompose(skia.DiscretePathEffect.Make(9, 1.6, seed), skia.CornerPathEffect.Make(6)))
    return pen


def chalk(cv, view, look, p, j, t):
    s, k, c = j['s'], view.ppm, look['color']
    far, near, side = _order(p)
    board = look.get('board', '#1F4A3F')

    def stroke(path, w=.036, h=c, seed=0):
        cv.drawPath(path, rough(h, w * k, seed))
        cv.drawPath(path, rough(h, w * k * .55, seed + 5, .55))

    def limb(names, seed, h=c):
        path = polyline([view(j[n]) for n in names])
        cv.drawPath(path, paint(board, 1, .085 * k))
        stroke(path, .042, h, seed)
    dim = shade(c, .72)
    limb(('shoulder', 'elbow' + far, 'hand' + far), 1, dim)
    limb(('hip', 'knee' + far, 'foot' + far), 2, dim)
    limb(('hip', 'knee' + near, 'foot' + near), 3)
    limb(('hip', 'neck'), 4)
    for q, h in ((far, dim), (near, c)):
        x, y = view(j['foot' + q])
        stroke(polyline([(x, y), (x + side * .10 * k, y)]), .042, h, 8)
    if look.get('skirt'):
        (hx, hz), (tx, tz) = j['hip'], j['shoulder']
        a = view((tx, tz - .02))
        drift = ((j['kneeL'][0] + j['kneeR'][0]) / 2 - hx) * .6
        l, r = view((hx - .24 * s + drift, hz - .17 * s)), view((hx + .24 * s + drift, hz - .17 * s))
        path = polyline([a, r, l], True)
        cv.drawPath(path, paint(board))
        cv.save()
        cv.clipPath(path, True)
        for i in range(-9, 16):
            cv.drawLine(l[0] + i * 17, l[1] + 10, l[0] + i * 17 + 150, l[1] - 190, paint(look['skirt'], .85, 5))
        cv.restore()
        stroke(path, .034, look['skirt'], 6)
    elif look.get('top'):
        a, b = view(j['shoulder']), view(j['hip'])
        path = polyline([a, b])
        cv.drawPath(path, paint(board, 1, .24 * s * k))
        for i in range(5):
            u = .06 + i * .22
            x, y = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
            stroke(polyline([(x - .10 * k, y - 5), (x + .10 * k, y + 5)]), .03, look['top'], i)
    limb(('shoulder', 'elbow' + near, 'hand' + near), 7)
    r = HEAD_R * s * k
    cv.save()
    cv.translate(*view(j['head']))
    cv.rotate(j['tilt'])
    ring = skia.Path()
    ring.addCircle(0, 0, r)
    hair, h2 = look.get('hair'), look.get('hairColor', c)
    b = -side
    if hair == 'long':
        for q in (-1, 1):
            for i in range(6):
                stroke(_curve([(q * r * .3, -r * .95), (q * r * (.98 + .09 * i), -r * .5), (q * r * (.78 + .12 * i), r * (1.45 + .12 * (i % 2)))]), .024, h2, i)
    elif hair == 'pony':
        for i in range(4):
            stroke(_curve([(b * r * .6, -r * .8), (b * r * (1.5 + .12 * i), -r * (1.0 - .18 * i)), (b * r * (1.4 + .1 * i), r * (.7 - .1 * i))]), .026, h2, i)
    cv.drawPath(ring, paint(board))
    if hair == 'scribble':
        path = skia.Path()
        path.moveTo(-r, -r * .3)
        for i in range(17):
            a = math.pi * (1.06 + i * .055)
            q = r * (1.34 if i % 2 else .84)
            path.lineTo(math.cos(a) * q, math.sin(a) * q)
        stroke(path, .028, h2, 3)
    elif hair == 'curls':
        for i in range(9):
            a = math.pi * (1.02 + i * .12)
            loop = skia.Path()
            loop.addCircle(math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, r * .25)
            stroke(loop, .022, h2, i)
    elif hair == 'bun':
        loop = skia.Path()
        loop.addCircle(0, -r * 1.3, r * .34)
        stroke(loop, .03, h2, 2)
    stroke(ring, .038, c, 9)
    if hair in ('long', 'pony', 'bun'):
        for i in range(4):
            stroke(_curve([(-r * .86, -r * (.40 + .04 * i)), (0, -r * (.72 + .16 * i)), (r * .86, -r * (.40 + .04 * i))]), .022, h2, i + 11)
    from .figure import _eye
    turn, squeeze = p['yaw'] * r * .36, 1 - .25 * abs(p['yaw'])
    for sign in (-1, 1):
        x, y = turn + sign * r * .36 * squeeze, -r * .02
        if p['happy'] > .5 or p['heart'] > .02:
            _eye(cv, x, sign, r, p, c)
        else:
            cv.drawOval(skia.Rect.MakeXYWH(x - r * .09, y - r * .13 * p['eye'], r * .18, r * .26 * max(.1, p['eye'])), paint(c))
            by, slope = -r * .34, sign * p['brow'] * r * .13
            cv.drawLine(x - r * .15, by - slope, x + r * .15, by + slope, paint(c, 1, r * .08))
    if look.get('glasses'):
        for q in (-1, 1):
            cv.drawCircle(turn + q * r * .36 * squeeze, 0, r * .27, rough(c, r * .07))
    y, m = r * .43, p['mouth']
    if p['open'] > .05:
        cv.drawOval(skia.Rect.MakeXYWH(turn - r * .13, y, r * .26, r * .34 * p['open']), paint(c, 1, r * .08))
    else:
        path = skia.Path()
        path.moveTo(turn - r * .22, y - m * r * .07)
        path.quadTo(turn, y + m * r * .27, turn + r * .22, y - m * r * .07)
        cv.drawPath(path, paint(c, 1, r * .085))
    cv.restore()


KINDS = dict(gummy=gummy, thing=thing, chalk=chalk)
