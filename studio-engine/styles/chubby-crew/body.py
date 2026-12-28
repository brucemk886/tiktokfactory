"""Draws the rubber character: body, arms from the sides, face, head decoration."""
import math

import skia

from draw import WHITE, heart, paint, polyline
from rig import HEAD_R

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


def _order(p):
    return ('L', 'R', 1) if p['yaw'] >= 0 else ('R', 'L', -1)


def _eye(cv, x, sign, r, p, ink):
    y = -r * 0.02
    if p['heart'] > 0.02:
        heart(cv, x, y, r * 0.24 * p['heart'])
    elif p['happy'] > 0.5:
        path = skia.Path()
        path.moveTo(x - r * 0.15, y + r * 0.05)
        path.quadTo(x, y - r * 0.2, x + r * 0.15, y + r * 0.05)
        cv.drawPath(path, paint(ink, 1, r * 0.085))
    else:
        size = max(0.07, p['eye'])
        cv.drawOval(skia.Rect.MakeXYWH(x - r * 0.115, y - r * 0.155 * size, r * 0.23, r * 0.31 * size), paint(ink))
        if size > 0.5:
            cv.drawCircle(x + r * 0.035, y - r * 0.055, r * 0.045, paint(WHITE))
    # Positive brow values raise the inner ends (sad), negative ones lower them (angry).
    brow_y, slope = -r * 0.36 - max(0, p['brow']) * r * 0.03, sign * p['brow'] * r * 0.13
    cv.drawLine(x - r * 0.15, brow_y - slope, x + r * 0.15, brow_y + slope, paint(ink, 1, r * 0.07))
    if p['blush'] > 0.02:
        cv.drawOval(skia.Rect.MakeXYWH(x + sign * r * 0.12 - r * 0.12, y + r * 0.24, r * 0.24, r * 0.13), paint('#FF7A7A', 0.55 * p['blush']))


def _face(cv, p, r, ink, turn=None, size=1.0, lift=0.0, white=WHITE):
    """眼睛、眉毛、嘴、脸红。r 是脸的半径。"""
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


def _skirt(cv, view, j, fill, ink):
    s, k, hip, top = j['s'], view.ppm, j['hip'], j['shoulder']
    waist = (top[0] * 0.45 + hip[0] * 0.55, top[1] * 0.45 + hip[1] * 0.55)
    drift = ((j['kneeL'][0] + j['kneeR'][0]) / 2 - hip[0]) * 0.6
    path = polyline([view(q) for q in (
        (waist[0] - 0.09 * s, waist[1]), (waist[0] + 0.09 * s, waist[1]),
        (hip[0] + 0.21 * s + drift, hip[1] - 0.17 * s), (hip[0] - 0.21 * s + drift, hip[1] - 0.17 * s))], True)
    cv.drawPath(path, paint(ink, 1, 0.05 * k))
    cv.drawPath(path, paint(fill, 1, 0.016 * k))
    cv.drawPath(path, paint(fill))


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
    limb(('arm' + far, 'elbow' + far, 'hand' + far), .15, dim)
    limb(('hip', 'knee' + far, 'foot' + far), .185, dim)
    limb(('hip', 'knee' + near, 'foot' + near), .185, body)
    (hx, hy), (sx, sy) = view(j['hip']), view(j['shoulder'])
    path = polyline([(hx, hy), (sx, sy + .07 * k)])
    cv.drawPath(path, paint(INK, 1, (.40 * s + .036) * k))
    cv.drawPath(path, paint(body, 1, .40 * s * k))
    cv.drawOval(skia.Rect.MakeXYWH(hx - .13 * s * k + side * .03 * k, (hy + sy) / 2 - .12 * s * k, .26 * s * k, .30 * s * k), paint(look.get('belly', shade(body, 1.6))))
    if look.get('skirt'):
        cv.save()
        cv.translate(hx, hy)
        cv.scale(1.55, 1.05)
        cv.translate(-hx, -hy)
        _skirt(cv, view, j, look['skirt'], INK)
        cv.restore()
    limb(('arm' + near, 'elbow' + near, 'hand' + near), .15, body)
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
