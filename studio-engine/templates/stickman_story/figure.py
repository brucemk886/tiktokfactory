"""Draws one stick figure in its current pose."""
import math

import skia

from core.draw import INK, WHITE, heart, paint, polyline, rounded

from .rig import HEAD_R, solve

BODY = '#F4F1EA'


def figure(cv, view, actor, t, silhouette=False):
    p = actor.pose(t)
    if p['opacity'] <= 0.01:
        return
    look = actor.look
    skirt, body, ink = look.get('skirt'), BODY, INK
    if silhouette:
        body = ink = '#030304'
    j = solve(p, bool(skirt))
    s, k = j['s'], view.ppm
    faded = p['opacity'] < 1
    if faded:
        cv.saveLayerAlpha(None, int(255 * p['opacity']))
    side = 1 if p['yaw'] >= 0 else -1
    far, near = ('L', 'R') if side > 0 else ('R', 'L')

    def limb(joints, width):
        path = polyline([view(j[name]) for name in joints])
        cv.drawPath(path, paint(ink, 1, (width * s + 0.034) * k))
        cv.drawPath(path, paint(body, 1, width * s * k))

    if skirt:
        head_x, head_z = j['head']
        r, a = HEAD_R * s, math.radians(-j['tilt'])
        bun = view((head_x - side * r * 0.72 * math.cos(a) - r * 0.72 * math.sin(a), head_z + r * 0.8))
        cv.drawCircle(*bun, (r * 0.42 + 0.017) * k, paint(ink))
        cv.drawCircle(*bun, r * 0.42 * k, paint(body))
    limb(('shoulder', 'elbow' + far, 'hand' + far), 0.098)
    limb(('hip', 'knee' + far, 'foot' + far), 0.112)
    limb(('hip', 'knee' + near, 'foot' + near), 0.112)
    limb(('hip', 'shoulder'), 0.17)
    if skirt:
        _skirt(cv, view, j, '#030304' if silhouette else skirt, ink)
    limb(('shoulder', 'elbow' + near, 'hand' + near), 0.098)
    if look.get('scarf'):
        _scarf(cv, view, j, '#030304' if silhouette else look['scarf'], ink, side)
    _head(cv, view, j, p, look, side, body, ink, silhouette)
    if faded:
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


def _scarf(cv, view, j, fill, ink, side):
    s, k = j['s'], view.ppm
    x, z = j['shoulder']
    tail = polyline([view(q) for q in ((x - side * 0.07 * s, z + 0.02 * s), (x - side * 0.11 * s, z - 0.23 * s))])
    band = polyline([view(q) for q in ((x - 0.075 * s, z + 0.035 * s), (x + 0.075 * s, z + 0.035 * s))])
    for path, width in ((tail, 0.085), (band, 0.10)):
        cv.drawPath(path, paint(ink, 1, (width * s + 0.034) * k))
        cv.drawPath(path, paint(fill, 1, width * s * k))


def _head(cv, view, j, p, look, side, body, ink, silhouette):
    k, r = view.ppm, HEAD_R * j['s'] * view.ppm
    cv.save()
    cv.translate(*view(j['head']))
    cv.rotate(j['tilt'])
    cv.drawCircle(0, 0, r + 0.017 * k, paint(ink))
    cv.drawCircle(0, 0, r, paint(body))
    if silhouette:
        cv.restore()
        return
    if look.get('skirt'):
        bow_x, bow_y = -side * r * 0.62, -r * 0.66
        for sign in (-1, 1):
            wing = polyline([(bow_x, bow_y), (bow_x + sign * r * 0.27, bow_y - r * 0.17), (bow_x + sign * r * 0.27, bow_y + r * 0.17)], True)
            cv.drawPath(wing, paint(look['skirt']))
            cv.drawPath(wing, paint(ink, 1, r * 0.05))
        cv.drawCircle(bow_x, bow_y, r * 0.09, paint(look['skirt']))
    turn, squeeze = p['yaw'] * r * 0.36, 1 - 0.25 * abs(p['yaw'])
    for sign in (-1, 1):
        _eye(cv, turn + sign * r * 0.36 * squeeze, sign, r, p, ink)
    mouth_y, mouth = r * 0.43, p['mouth']
    if p['open'] > 0.05:
        cv.drawOval(skia.Rect.MakeXYWH(turn - r * 0.13, mouth_y - r * 0.02, r * 0.26, r * 0.34 * p['open']), paint(ink))
    else:
        path = skia.Path()
        path.moveTo(turn - r * 0.2, mouth_y - mouth * r * 0.07)
        path.quadTo(turn, mouth_y + mouth * r * 0.25, turn + r * 0.2, mouth_y - mouth * r * 0.07)
        cv.drawPath(path, paint(ink, 1, r * 0.075))
    _headwear(cv, look, r, turn, squeeze, ink)
    cv.restore()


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


def _headwear(cv, look, r, turn, squeeze, ink):
    hat = look.get('hat')
    if hat == 'glasses':
        for sign in (-1, 1):
            cv.drawCircle(turn + sign * r * 0.36 * squeeze, -r * 0.02, r * 0.25, paint(ink, 1, r * 0.07))
    elif hat in ('beanie', 'cap'):
        fill = look.get('hatColor', '#8E7CC3')
        dome = skia.Path()
        dome.moveTo(-r * 0.93, -r * 0.42)
        dome.cubicTo(-r * 0.95, -r * 1.75, r * 0.95, -r * 1.75, r * 0.93, -r * 0.42)
        dome.close()
        cv.drawPath(dome, paint(fill))
        cv.drawPath(dome, paint(ink, 1, r * 0.09))
        if hat == 'beanie':
            band = rounded(-r * 1.02, -r * 0.66, r * 2.04, r * 0.30, r * 0.14)
            cv.drawRRect(band, paint(BODY))
            cv.drawRRect(band, paint(ink, 1, r * 0.08))
