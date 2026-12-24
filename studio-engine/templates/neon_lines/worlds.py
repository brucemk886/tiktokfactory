"""S08 的四种背景，都在动，但都比主体暗：flow 流线，signal 走廊，mesh 星座，circuit 电路。"""
import math

import skia

from ..scene_kit import box, clamp, fill, line, noise, radial, rr, smooth
from .pen import COS, LOOKS, SIN, ME, dot, glow_line, ink, ring, seg, spot


def back(c, W, H, t, kind, seed):
    look = LOOKS[ME['style']]
    c.clear(skia.Color(*(int(look['bg'][i:i + 2], 16) for i in (1, 3, 5))))
    c.drawRect(box(0, 0, W, H), radial((W / 2, H * .44), H * .62, [(0, look['wash'], .62), (.6, look['wash'], .18), (1, look['wash'], 0)]))
    if kind == 'none':
        return
    if kind == 'floor':
        floor(c, W, H, t)
    else:
        FIELDS[ME['style']](c, W, H, t, seed)


def floor(c, W, H, t):
    """透视网格地面，往镜头方向流动。"""
    y0 = 1330
    for i in range(12):
        k = ((i + t * .8) % 12) / 12; y = y0 + (H - y0) * k ** 2.2; seg(c, 0, y, W, y, 'dim', 1.5 + 3 * k, .15 + .5 * k, 0)
    for i in range(-9, 10):
        seg(c, W / 2 + i * 60, y0, W / 2 + i * 330, H, 'dim', 3, .5, 0)
    seg(c, 0, y0, W, y0, 'dim', 4, .7)
    dust(c, W, y0, t, 26)


def dust(c, W, H, t, n=40):
    for i in range(n):
        x, y = noise(i, 41) * W, (noise(i, 42) * H - t * (14 + 30 * noise(i, 43))) % H; dot(c, x, y, 1.6 + 2.6 * noise(i, 44), 'dim' if i % 3 else 'alt', .25 + .45 * abs(SIN(t * 1.3 + i)))


def flow(c, W, H, t, seed):
    for q in range(2):                                           # 两束流线
        y = (430, 1420)[q]
        for i in range(9):
            p = smooth([(-60 + k * 100, y + (i - 4) * (12 + 16 * SIN(k * .5 + q)) + 120 * SIN(k * .52 + t * .8 + i * .06 + seed + q * 2)) for k in range(13)]); glow_line(c, p, 'dim', 2.6, .22 + .10 * SIN(i + t), 0); dot(c, *spot(p, t * .16 + i * .13), 3.4, 'alt', .7)
    dust(c, W, H, t)


def signal(c, W, H, t, seed):
    for i in range(7):                                           # 走廊的门框一层层迎面过来
        k = ((i / 7 + t * .055) % 1) ** 1.9; z = 130 + 900 * k; r = rr(W / 2 - z * .62, 860 - z, W / 2 + z * .62, 860 + z, 34); c.drawRRect(r, line(ink('main'), 2 + 5 * k, .10 + .22 * k * (1 - k) * 4 * .8))
        for d in (-1, 1):
            c.drawLine(W / 2 + d * z * .62, 860 - z * .5, W / 2 + d * z * .62, 860 - z * .15, line(ink('alt'), 4 + 8 * k, .5 * clamp(k * 4) * (1 - k)))
    dust(c, W, H, t, 16)


def mesh(c, W, H, t, seed):
    pts = [(noise(i, 51) * W + 22 * SIN(t * .5 + i), noise(i, 52) * H + 22 * COS(t * .4 + i * 2)) for i in range(46)]
    for i, u in enumerate(pts):
        for v in pts[i + 1:]:
            d = math.hypot(u[0] - v[0], u[1] - v[1])
            if d < 250:
                c.drawLine(*u, *v, line(ink('dim'), 2, .55 * (1 - d / 250)))
        dot(c, *u, 2.4 + 2.6 * noise(i, 53), 'dim' if i % 5 else 'good', .5)


def circuit(c, W, H, t, seed):
    for i in range(22):
        x = (i % 11) * 108 - 10; d = 1 if i < 11 else -1; y = -20 if d > 0 else H + 20; n = 260 + 420 * noise(i, 61); e = (noise(i, 62) - .5) * 240
        p = skia.Path().moveTo(x, y).lineTo(x, y + d * n * .5).lineTo(x + e, y + d * (n * .5 + abs(e))).lineTo(x + e, y + d * (n + abs(e))); c.drawPath(p, line(ink('dim'), 4, .42)); c.drawCircle(x + e, y + d * (n + abs(e)), 9, line(ink('dim'), 4, .6)); dot(c, *spot(p, t * .3 + noise(i, 63)), 4.4, 'warn' if i % 4 == 0 else 'main', .8)
    for i in range(9):
        a = .10 + .14 * (SIN(t * 2 + i * 1.7) > .5); x, y = noise(i, 64) * W, noise(i, 65) * H; c.drawRect(box(x - 60, y - 34, x + 60, y + 34), line(ink('dim'), 3, a * 2.4))


FIELDS = dict(flow=flow, signal=signal, mesh=mesh, circuit=circuit)
