"""Draws one stick figure in its current pose."""
import math

import skia

from core.draw import INK, WHITE, color, heart, paint, polyline, rounded

from . import folk
from .rig import HEAD_R, solve

BODY = '#F4F1EA'
HAIR = ('pony', 'long', 'bob', 'bun', 'braids', 'afro', 'curls', 'short', 'spiky', 'side', 'quiff')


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
    if look.get('kind') and silhouette:                          # 影子也用自己的外形，整个压成一个颜色
        tone = {'gummy': '#5B3A9A', 'chalk': '#0C2A22'}.get(look['kind'], '#0B0524')
        cv.saveLayer(None, skia.Paint(ColorFilter=skia.ColorFilters.Blend(color(tone), skia.BlendMode.kSrcIn)))
        folk.draw(cv, view, actor, p, j, t)
        cv.restore()
        return
    if look.get('kind'):
        if p['opacity'] < 1:
            cv.saveLayerAlpha(None, int(255 * p['opacity']))
        folk.draw(cv, view, actor, p, j, t)
        if p['opacity'] < 1:
            cv.restore()
        return
    faded = p['opacity'] < 1
    if faded:
        cv.saveLayerAlpha(None, int(255 * p['opacity']))
    side = 1 if p['yaw'] >= 0 else -1
    far, near = ('L', 'R') if side > 0 else ('R', 'L')

    pants = body if silhouette else look.get('pants', body)

    def limb(joints, width, fill=body):
        path = polyline([view(j[name]) for name in joints])
        cv.drawPath(path, paint(ink, 1, (width * s + 0.034) * k))
        cv.drawPath(path, paint(fill, 1, width * s * k))

    if look.get('hair'):
        cv.save(); cv.translate(*view(j['head'])); cv.rotate(j['tilt'])
        _hair_back(cv, look, HEAD_R * s * k, side, ink, silhouette, p['yaw'])
        cv.restore()
    elif skirt:
        head_x, head_z = j['head']
        r, a = HEAD_R * s, math.radians(-j['tilt'])
        bun = view((head_x - side * r * 0.72 * math.cos(a) - r * 0.72 * math.sin(a), head_z + r * 0.8))
        cv.drawCircle(*bun, (r * 0.42 + 0.017) * k, paint(ink))
        cv.drawCircle(*bun, r * 0.42 * k, paint(body))
    limb(('shoulder', 'elbow' + far, 'hand' + far), 0.098)
    limb(('hip', 'knee' + far, 'foot' + far), 0.112, pants)
    limb(('hip', 'knee' + near, 'foot' + near), 0.112, pants)
    limb(('hip', 'shoulder'), 0.17, pants if look.get('top') else body)
    if look.get('top'):
        _shirt(cv, view, j, look, '#030304' if silhouette else look['top'], ink)
    if look.get('top') and not silhouette:
        _sleeve(cv, view, j, far, look['top'], ink)
    if skirt:
        _skirt(cv, view, j, '#030304' if silhouette else skirt, ink)
    limb(('shoulder', 'elbow' + near, 'hand' + near), 0.098)
    if look.get('top') and not silhouette:
        _sleeve(cv, view, j, near, look['top'], ink)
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


def _shirt(cv, view, j, look, fill, ink):
    """上衣：盖住躯干上面大半截；stripes 是横条颜色。"""
    s, k, hip, top = j['s'], view.ppm, j['hip'], j['shoulder']
    n = math.hypot(top[0] - hip[0], top[1] - hip[1]) or 1
    ux, uz = (top[0] - hip[0]) / n, (top[1] - hip[1]) / n
    for color, width, below in ((ink, 0.20 * s + 0.034, 0.047), (fill, 0.20 * s, 0.03)):    # 下摆是平的
        pen = paint(color, 1, width * k)
        pen.setStrokeCap(skia.Paint.kButt_Cap)
        cv.drawPath(polyline([view((hip[0] - ux * below, hip[1] - uz * below)), view(top)]), pen)
        cv.drawCircle(*view(top), width * k / 2, paint(color))
    if look.get('stripes') and fill != '#030304':
        dx, dz = top[0] - hip[0], top[1] - hip[1]
        for q in (0.22, 0.50, 0.78):
            x, z = hip[0] + dx * q, hip[1] + dz * q
            side = polyline([view((x - dz / n * 0.085 * s, z + dx / n * 0.085 * s)), view((x + dz / n * 0.085 * s, z - dx / n * 0.085 * s))])
            pen = paint(look['stripes'], 1, 0.042 * s * k)
            pen.setStrokeCap(skia.Paint.kButt_Cap)
            cv.drawPath(side, pen)


def _sleeve(cv, view, j, name, fill, ink):
    s, k, a, b = j['s'], view.ppm, j['shoulder'], j['elbow' + name]
    path = polyline([view(a), view((a[0] + (b[0] - a[0]) * 0.72, a[1] + (b[1] - a[1]) * 0.72))])
    cv.drawPath(path, paint(ink, 1, (0.108 * s + 0.034) * k))
    cv.drawPath(path, paint(fill, 1, 0.108 * s * k))


def _puffs(cv, r, fill, ink, balls):
    for x, y, q in balls:
        cv.drawCircle(x * r, y * r, q * r + r * 0.07, paint(ink))
    for x, y, q in balls:
        cv.drawCircle(x * r, y * r, q * r, paint(fill))


def _lock(cv, r, fill, ink, points):
    """一片闭合的头发。points 是围着头中心的点，以头半径为 1。"""
    path = skia.Path()
    n = len(points)
    mid = [((points[i][0] + points[(i + 1) % n][0]) / 2 * r, (points[i][1] + points[(i + 1) % n][1]) / 2 * r) for i in range(n)]
    path.moveTo(*mid[-1])
    for (x, y), m in zip(points, mid):
        path.quadTo(x * r, y * r, *m)
    path.close()
    cv.drawPath(path, paint(ink, 1, r * 0.14))
    cv.drawPath(path, paint(fill))


def _hair_back(cv, look, r, side, ink, silhouette, yaw):
    kind, fill = look['hair'], ink if silhouette else look.get('hairColor', '#8A5A3A')
    b = -side                                            # 后脑勺在哪一边
    if kind == 'pony':
        _lock(cv, r, fill, ink, [(b * .5, -.95), (b * 1.35, -1.15), (b * 1.85, -.35), (b * 1.62, .55), (b * 1.95, 1.05), (b * 1.35, .95), (b * 1.12, .25), (b * .8, -.3)])
    elif kind == 'long':
        _lock(cv, r, fill, ink, [(0, -1.3), (1.25, -1.15), (1.28, .1), (1.38, 1.3), (1.0, 1.75), (0, 1.5), (-1.0, 1.75), (-1.38, 1.3), (-1.28, .1), (-1.25, -1.15)])
    elif kind == 'bob':
        _lock(cv, r, fill, ink, [(0, -1.32), (1.3, -1.15), (1.35, .2), (1.55, .95), (.9, 1.05), (0, .8), (-.9, 1.05), (-1.55, .95), (-1.35, .2), (-1.3, -1.15)])
    elif kind == 'bun':
        _puffs(cv, r, fill, ink, [(b * .25, -1.32, .46)])
    elif kind == 'braids':
        for q in (-1, 1):
            _puffs(cv, r, fill, ink, [(q * (.98 + .07 * i), .35 + .34 * i, .25 - .025 * i) for i in range(5)])
    elif kind == 'afro':
        _puffs(cv, r, fill, ink, [(math.cos(a) * .98, -.32 + math.sin(a) * .95, .46) for a in (math.radians(25 - i * 25.5) for i in range(10))])
        cv.drawCircle(0, -.4 * r, r, paint(fill))


def _hair_front(cv, look, r, turn, side, ink):
    """头顶的头发：贴着头的上半圈，发际线在眉毛上面。"""
    kind, fill = look['hair'], look.get('hairColor', '#8A5A3A')
    x = turn / r * 0.7
    if kind in ('curls', 'afro'):
        _puffs(cv, r, fill, ink, [(-.86, -.45, .24), (-.62, -.76, .28), (-.24, -.94, .30), (.2, -.94, .30), (.6, -.78, .28), (.86, -.45, .24)])
        return
    edge = [(-1.02, -.15), (-1.22, -.52), (-1.02, -.58), (-1.2, -1.0), (-.84, -.92), (-.82, -1.36), (-.46, -1.12), (-.26, -1.52), (.02, -1.16), (.34, -1.5), (.48, -1.1), (.86, -1.3), (.84, -.9), (1.2, -.94), (1.02, -.56), (1.22, -.48), (1.02, -.15)] if kind == 'spiky' else None
    path = skia.Path()
    if edge:
        path.moveTo(edge[0][0] * r, edge[0][1] * r)
        for q in edge[1:]:
            path.lineTo(q[0] * r, q[1] * r)
    elif kind == 'quiff':                                # 往上梳的飞机头，尖朝脸的方向
        a, b = (-1.03, 1.03) if side > 0 else (1.03, -1.03)
        path.moveTo(a * r, -.12 * r)
        path.cubicTo(a * 1.1 * r, -.95 * r, a * .7 * r, -1.35 * r, 0, -1.5 * r)
        path.cubicTo(b * .5 * r, -1.62 * r, b * 1.15 * r, -1.5 * r, b * 1.12 * r, -1.12 * r)
        path.quadTo(b * 1.1 * r, -.7 * r, b * r, -.12 * r)
        path.quadTo(b * .85 * r, -.66 * r, 0, -.70 * r)
        path.quadTo(a * .85 * r, -.66 * r, a * r, -.12 * r)
    else:
        path.moveTo(-1.03 * r, -.12 * r)
        path.cubicTo(-1.12 * r, -.9 * r, -.62 * r, -1.17 * r, 0, -1.17 * r)
        path.cubicTo(.62 * r, -1.17 * r, 1.12 * r, -.9 * r, 1.03 * r, -.12 * r)
    if edge or kind == 'quiff':
        if edge:
            path.quadTo(.85 * r, -.62 * r, .5 * r, -.62 * r)
            path.quadTo(0, -.72 * r, -.5 * r, -.62 * r)
            path.quadTo(-.85 * r, -.62 * r, -1.02 * r, -.15 * r)
    elif kind == 'bob':
        path.quadTo(.9 * r, -.5 * r, .62 * r, -.52 * r)
        path.lineTo(-.62 * r, -.52 * r)
        path.quadTo(-.9 * r, -.5 * r, -1.03 * r, -.12 * r)
    elif kind in ('long', 'braids'):                     # 中分
        path.quadTo(.82 * r, -.52 * r, x * r, -.98 * r)
        path.quadTo(-.82 * r, -.52 * r, -1.03 * r, -.12 * r)
    elif kind in ('side', 'pony'):                       # 偏分，刘海朝脸的方向扫
        path.quadTo((.9 if side > 0 else .7) * r, -.5 * r, -side * .35 * r, -.92 * r) if side < 0 else path.quadTo(.95 * r, -.42 * r, .45 * r, -.52 * r)
        path.quadTo(-side * .1 * r, -.55 * r, -.45 * r if side < 0 else -.35 * r, (-.52 if side < 0 else -.92) * r)
        path.quadTo(-.9 * r, -.5 * r, -1.03 * r, -.12 * r)
    else:
        path.quadTo(.85 * r, -.62 * r, .5 * r, -.62 * r)
        path.quadTo(0, -.72 * r, -.5 * r, -.62 * r)
        path.quadTo(-.85 * r, -.62 * r, -1.03 * r, -.12 * r)
    path.close()
    pen = paint(ink, 1, r * 0.09)
    pen.setStrokeJoin(skia.Paint.kRound_Join)
    cv.drawPath(path, paint(fill))
    cv.drawPath(path, pen)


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
    if look.get('hair'):
        _hair_front(cv, look, r, p['yaw'] * r * 0.36, side, ink)
    if look.get('skirt') and look.get('bow', not look.get('hair')):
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
    if look.get('beard'):
        beard = skia.Path()
        beard.moveTo(-r * 0.97, r * 0.22)
        beard.quadTo(-r * 0.80, r * 0.62, turn - r * 0.42, r * 0.42)
        beard.quadTo(turn - r * 0.2, r * 0.18, turn, r * 0.27)
        beard.quadTo(turn + r * 0.2, r * 0.18, turn + r * 0.42, r * 0.42)
        beard.quadTo(r * 0.80, r * 0.62, r * 0.97, r * 0.22)
        beard.cubicTo(r * 0.92, r * 1.32, -r * 0.92, r * 1.32, -r * 0.97, r * 0.22)
        beard.close()
        cv.save(); cv.clipRect(skia.Rect.MakeLTRB(-2 * r, 0, 2 * r, 2 * r))
        hole = skia.Path(); hole.addOval(skia.Rect.MakeXYWH(turn - r * 0.27, mouth_y - r * 0.13, r * 0.54, r * 0.36))
        cv.clipPath(hole, skia.ClipOp.kDifference, True)
        cv.drawPath(beard, paint(look.get('hairColor', '#8A5A3A'))); cv.drawPath(beard, paint(ink, 1, r * 0.07)); cv.restore()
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
    if hat == 'glasses' or look.get('glasses'):
        for sign in (-1, 1):
            cv.drawCircle(turn + sign * r * 0.36 * squeeze, -r * 0.02, r * 0.25, paint(ink, 1, r * 0.07))
    if hat in ('beanie', 'cap'):
        fill = look.get('hatColor', '#8E7CC3')
        dome = skia.Path()
        dome.moveTo(-r * 0.93, -r * 0.42)
        dome.cubicTo(-r * 0.95, -r * 1.75, r * 0.95, -r * 1.75, r * 0.93, -r * 0.42)
        dome.close()
        cv.drawPath(dome, paint(fill))
        cv.drawPath(dome, paint(ink, 1, r * 0.09))
        if hat == 'cap':
            q = 1 if turn >= 0 else -1
            brim = rounded(-r * 0.2 if q > 0 else -r * 1.6, -r * 0.56, r * 1.8, r * 0.2, r * 0.1)
            cv.drawRRect(brim, paint(fill))
            cv.drawRRect(brim, paint(ink, 1, r * 0.08))
        if hat == 'beanie':
            band = rounded(-r * 1.02, -r * 0.66, r * 2.04, r * 0.30, r * 0.14)
            cv.drawRRect(band, paint(BODY))
            cv.drawRRect(band, paint(ink, 1, r * 0.08))
