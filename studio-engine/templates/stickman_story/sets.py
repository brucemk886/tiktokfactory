"""Backdrops. Positions are in metres; parts beyond about 1.9 m from the centre only show in the wide format."""
import math
import random

import skia

from core.draw import INK, RED, color, ease, paint, polyline, text

from .rig import offset

_rng = random.Random(4)
STARS = [(_rng.random(), _rng.random(), _rng.random()) for _ in range(90)]
PANES = [(_rng.random(), _rng.random(), _rng.random()) for _ in range(80)]
SETS = {}


def backdrop(name):
    def register(fn):
        SETS[name] = fn
        return fn
    return register


def tint(cv, view, fill, alpha):
    centre = (view.width / 2, view.height * 0.44)
    shade = skia.GradientShader.MakeRadial(centre, max(view.width, view.height) * 0.6, [color(fill, alpha), color(fill, alpha * 0.5), color(fill, 0)], [0, 0.5, 1])
    cv.drawPaint(paint(fill, 1, shader=shade))


def ground(cv, view):
    cv.drawRect(skia.Rect.MakeLTRB(0, view.floor, view.width, view.height), paint('#07080B'))
    cv.drawLine(0, view.floor, view.width, view.floor, paint('#363B49', 0.9, 3))


def moon(cv, x, y, r, crescent=True):
    cv.drawCircle(x, y, r * 1.5, paint('#BFD0FF', 0.25, 0, r * 0.7))
    disc = skia.Path()
    disc.addCircle(x, y, r)
    if crescent:
        bite = skia.Path()
        bite.addCircle(x + r * 0.5, y - r * 0.22, r * 0.88)
        disc = skia.Op(disc, bite, skia.PathOp.kDifference_PathOp)
    cv.drawPath(disc, paint('#F2F4FF'))


def window(cv, view, x, z, w, h, city=False, moon_at=0.27):
    """`z` is the preferred sill height. The window slides down when the frame is not tall enough to show it."""
    z = min(z, view.floor / view.ppm - 0.18 - h)
    x1, z1 = x + w, z + h
    view.box(cv, x, z, x1, z1, '#141B33', 0.95)
    if city:
        for i, part in enumerate((0.42, 0.62, 0.35, 0.55, 0.48, 0.3)):
            a, b = x + w * i / 6, x + w * (i + 1) / 6 - 0.01
            view.box(cv, a, z, b, z + h * part, '#0A0E1C')
            for u, v, lit in PANES[i * 6:i * 6 + 6]:
                if lit > 0.35:
                    px, pz = a + 0.03 + (b - a - 0.1) * u, z + h * part * v * 0.85
                    view.box(cv, px, pz, px + 0.045, pz + 0.06, '#FFC76B', 0.85)
        moon(cv, *view((x + w * 0.36, z + h * 0.82)), 0.1 * view.ppm, False)
    else:
        moon(cv, *view((x + w * moon_at, z + h * 0.7)), 0.12 * view.ppm)
    view.box(cv, x, z, x1, z1, '#3A4460', stroke=8)
    view.box(cv, x + w / 2 - 0.012, z, x + w / 2 + 0.012, z1, '#3A4460')
    if city:
        view.box(cv, x, z + h / 2 - 0.012, x1, z + h / 2 + 0.012, '#3A4460')
    view.box(cv, x - 0.09, z - 0.08, x1 + 0.09, z, '#333C55')


def picture(cv, view, x, z, w, h, fill):
    view.box(cv, x, z, x + w, z + h, fill, 0.9, 6)
    view.box(cv, x, z, x + w, z + h, '#4B526A', 1, 6, 7)


def plant(cv, view, x):
    for i, angle in enumerate((-62, -38, -14, 12, 36, 60)):
        tip = offset((x, 0.34), -(0.62 + 0.12 * (i % 3)), -angle)
        bend = offset((x, 0.34), -0.4, -angle * 0.6)
        leaf = skia.Path()
        leaf.moveTo(*view((x, 0.3)))
        leaf.quadTo(*view(bend), *view(tip))
        cv.drawPath(leaf, paint('#3E7F6B', 1, 0.07 * view.ppm))
    view.box(cv, x - 0.17, 0, x + 0.17, 0.36, '#B7654A', 1, 8)


def bus_offset(bus, t):
    """Metres left until the bus stops, or None while it has not arrived yet."""
    if 'arrive' not in bus:
        return 0.0
    u = (t - bus['arrive']) / 0.85
    return None if u <= 0 else (1 - ease(u)) * 7.5


def door_amount(bus, t):
    if bus.get('door') == 'open':
        return 1.0
    return ease((t - bus['open']) / 0.4) if 'open' in bus else 0.0


@backdrop('street')
def street(cv, view, shot, t):
    night, bus = shot.set.get('night'), shot.set.get('bus')
    door_x = (bus or {}).get('doorX', 1.0)
    tint(cv, view, '#1E2A4A' if night else '#241C18', 0.75)
    view.box(cv, -8, 0, 8, 3.05, '#15171F', 0.9)
    for i in range(-18, 19):
        x, fill = i * 0.42, '#23323A' if i % 2 else '#2F434C'
        view.box(cv, x, 3.12, x + 0.40, 3.42, fill)
        cv.drawCircle(*view((x + 0.2, 3.12)), 0.2 * view.ppm, paint(fill))
    view.box(cv, -8, 3.42, 8, 3.5, '#3B4C55')
    if night:
        for x, y, glow in STARS:
            cv.drawCircle(x * view.width, y * view.height * 0.28, 1.5 + glow * 1.6, paint('#DCE6FF', 0.25 + 0.4 * glow))
    shift = bus_offset(bus, t) if bus else None
    if shift is None:
        view.box(cv, -8, 0.02, 8, 0.42, '#0E1015')
    else:
        _bus(cv, view, shift, door_x, door_amount(bus, t), bus.get('window'))
    top = view((0, 3.6))[1]
    haze = skia.GradientShader.MakeLinear([(0, top), (0, view.floor)], [color('#05060A', 0.62), color('#05060A', 0.38), color('#05060A', 0.5)], [0, 0.5, 1])
    cv.drawRect(skia.Rect.MakeLTRB(0, 0, view.width, view.floor), paint('#000000', 1, shader=haze))
    # The title needs this corner in a wide frame.
    if not any(p['type'] == 'title' for p in shot.props):
        _sign(cv, view, shot.set.get('sign', 'RIVERSIDE'))


def _bus(cv, view, shift, door_x, opened, clear_window):
    left, right = -5 + shift, 5 + shift
    view.box(cv, left, 0.28, right, 2.62, '#1E4A4F', 1, 22)
    view.box(cv, left, 0.28, right, 0.95, '#17393E', 1, 14)
    view.box(cv, left, 0.98, right, 1.04, '#FF8F5A', 0.75)
    view.box(cv, left, 2.5, right, 2.62, '#2C646A', 1, 14)
    for i in range(-7, 7):
        x = i * 0.78 + door_x + 0.41 + shift
        if abs(x - shift - door_x) < 0.5 or abs(x - shift) > 4.6 or (clear_window and abs(x) < 1.15):
            continue
        view.box(cv, x - 0.32, 1.22, x + 0.32, 2.2, '#B98A3E', 0.85, 16)
        view.box(cv, x - 0.32, 1.22, x + 0.32, 2.2, '#0D2226', 1, 16, 7)
        if i % 2 == 0:
            head = view((x, 1.6))
            cv.drawCircle(*head, 0.13 * view.ppm, paint('#6E5223'))
            view.box(cv, x - 0.17, 1.22, x + 0.17, 1.45, '#6E5223', 1, 18)
    x = door_x + shift
    view.box(cv, x - 0.38, 0.34, x + 0.38, 2.3, '#0F2A2E', 1, 10)
    view.box(cv, x - 0.34, 0.36, x + 0.34, 2.26, '#E2A94A', 0.35 + 0.6 * opened, 6)
    leaf = 0.33 * (1 - opened)
    if leaf > 0.02:
        for sign in (-1, 1):
            view.box(cv, x + sign * 0.34, 0.36, x + sign * (0.34 - leaf), 2.26, '#2A5E64', 0.95)
    cv.drawCircle(*view((x, 2.42)), 9, paint(RED if opened < 1 else '#6EE7A0'))
    for wheel in (-3.2, 2.9):
        centre = view((wheel + shift, 0.3))
        cv.drawCircle(*centre, 0.3 * view.ppm, paint('#08090C'))
        cv.drawCircle(*centre, 0.15 * view.ppm, paint('#3A4048'))


def _sign(cv, view, label):
    x = -1.95
    for hook in (0.15, 0.9):
        cv.drawLine(*view((x + hook, 3.05)), *view((x + hook, 2.78)), paint('#4A5160', 1, 4))
    view.box(cv, x, 2.5, x + 1.05, 2.78, '#1A2230', 1, 8)
    view.box(cv, x, 2.5, x + 1.05, 2.78, '#5A6580', 1, 8, 3)
    size = min(0.135, 0.92 / max(1, len(label))) * view.ppm
    text(cv, label, *view((x + 0.525, 2.585)), size, '#DCE3F2', 0.9, 'Bold', tracking=4)


@backdrop('hall')
def hall(cv, view, shot, t):
    tint(cv, view, '#3A2A1C', 0.6)
    view.box(cv, -8, 0.02, 8, 0.14, '#23201F')
    window(cv, view, 0.52, 2.35, 1.42, 1.27, city=True)
    picture(cv, view, 2.55, 1.35, 0.62, 0.8, '#4A3A3A')
    picture(cv, view, -3.35, 1.4, 0.5, 0.66, '#33464A')
    _hall_door(cv, view, shot.set.get('doorX', -2.75), 0 if 'open' not in shot.set else ease((t - shot.set['open']) / 0.35))
    plant(cv, view, 1.62)


def _hall_door(cv, view, x, opened):
    view.box(cv, x - 0.07, 0, x + 0.93, 2.17, '#3B4252')
    view.box(cv, x, 0, x + 0.86, 2.1, '#FFD58A' if opened else '#1B2030', 0.9 if opened else 1)
    w = 0.86 * (1 - 0.72 * opened)
    view.box(cv, x, 0, x + w, 2.1, '#2B3244')
    for z in (0.25, 1.15):
        view.box(cv, x + 0.12 * w, z, x + w * 0.88, z + 0.72, '#3A4358', 1, 6, 4)
    cv.drawCircle(*view((x + w * 0.88, 1.02)), 8, paint('#E6B866'))
    view.box(cv, x + 0.1, 2.3, x + 0.76, 2.55, '#2A0E14', 1, 8)
    text(cv, 'EXIT', *view((x + 0.43, 2.365)), 0.17 * view.ppm, '#FF5C6E', weight='Black', tracking=4, glow=9)


@backdrop('bedroom')
def bedroom(cv, view, shot, t):
    """`side` is where the headboard stands: 'right' has a warm lamp, 'left' a cold clock radio."""
    tint(cv, view, '#1B2750', 0.95)
    view.box(cv, -8, 0.02, 8, 0.12, '#1A1F30')
    if shot.set.get('side', 'right') == 'right':
        window(cv, view, -1.55, 2.6, 1.3, 1.3)
        if shot.panel_side != 'left':  # it would stick out from under the panel
            view.box(cv, -3.5, 0, -2.35, 0.9, '#2B2F4A', 1, 10)
            for z in (0.12, 0.5):
                view.box(cv, -3.4, z, -2.45, z + 0.3, '#3B4166', 1, 6, 4)
        head = 1.2
        view.box(cv, head, 0, head + 0.16, 1.3, '#4B3B4E', 1, 10)
        view.box(cv, -1.45, 0, head, 0.2, '#2F2638')
        view.box(cv, -1.47, 0.16, head + 0.02, 0.42, '#3B4A7A', 1, 18)
        view.box(cv, head - 0.66, 0.38, head - 0.06, 0.6, '#7F8DB8', 1, 22)
        lamp = head + 0.62
        view.box(cv, lamp - 0.32, 0, lamp + 0.32, 0.62, '#3C2F40', 1, 8)
        cv.drawLine(*view((lamp, 0.62)), *view((lamp, 1.0)), paint('#8C7B6A', 1, 9))
        cv.drawCircle(*view((lamp, 1.08)), 0.55 * view.ppm, paint('#FFB860', 0.30, 0, 60))
        cv.drawPath(polyline([view(q) for q in ((lamp - 0.13, 1.32), (lamp + 0.13, 1.32), (lamp + 0.24, 0.98), (lamp - 0.24, 0.98))], True), paint('#FFD9A0'))
        return
    window(cv, view, 0.23, 2.75, 1.4, 1.3, moon_at=0.72)
    if shot.panel_side != 'right':
        picture(cv, view, 2.4, 1.45, 0.8, 0.6, '#2A4450')
    head = -1.52
    view.box(cv, head - 0.16, 0, head, 1.3, '#38405A', 1, 10)
    view.box(cv, head, 0, 1.08, 0.2, '#262C40')
    view.box(cv, head - 0.02, 0.16, 1.08, 0.42, '#2E5560', 1, 18)
    view.box(cv, head + 0.06, 0.38, head + 0.66, 0.6, '#7FA0A8', 1, 22)
    stand = 1.49
    view.box(cv, stand - 0.32, 0, stand + 0.32, 0.55, '#2B3042', 1, 8)
    view.box(cv, stand - 0.24, 0.55, stand + 0.24, 0.8, '#0B0D14', 1, 8)
    text(cv, shot.set.get('clock', '2:13'), *view((stand, 0.62)), 0.17 * view.ppm, '#FF4D5E', weight='Black', glow=9)
    cv.drawCircle(*view((0.07, 1.0)), 180, paint('#5C86FF', 0.22, 0, 80))


@backdrop('chess')
def chess(cv, view, shot, t):
    tint(cv, view, '#2A2018', 0.6)
    window(cv, view, 0.72, 2.75, 1.35, 1.2, moon_at=0.72)
    picture(cv, view, 2.75, 1.5, 0.7, 0.9, '#3D3040')
    picture(cv, view, -3.1, 1.5, 0.8, 0.6, '#33402F')
    view.box(cv, -1.68, 0, -0.28, 0.42, '#4A3A5A', 1, 20)
    view.box(cv, -1.78, 0.1, -1.45, 1.02, '#5A4870', 1, 26)


def lamp_shade(cv, view, x):
    """Hanging lamp at the source of the light cone. It hangs lower in a wide frame."""
    height = min(3.12, view.floor / view.ppm - 0.2)
    cx, cy = view((x, height))
    w = 0.3 * view.ppm
    cv.drawLine(cx, 0, cx, cy, paint('#59606E', 1, 5))
    cv.drawPath(polyline([(cx - w * 0.35, cy - w * 0.45), (cx + w * 0.35, cy - w * 0.45), (cx + w, cy + w * 0.12), (cx - w, cy + w * 0.12)], True), paint('#C9503F'))
    cv.drawOval(skia.Rect.MakeXYWH(cx - w, cy + w * 0.02, 2 * w, w * 0.22), paint('#FFF0C8'))


def chess_piece(cv, x, y, size, fill, king=False):
    path = polyline([(x - size * 0.24, y), (x + size * 0.24, y), (x + size * 0.18, y - size * 0.14)])
    path.quadTo(x + size * 0.05, y - size * 0.3, x + size * 0.09, y - size * 0.62)
    path.lineTo(x - size * 0.09, y - size * 0.62)
    path.quadTo(x - size * 0.05, y - size * 0.3, x - size * 0.18, y - size * 0.14)
    path.close()
    for brush in (paint(INK, 1, size * 0.12), paint(fill)):
        cv.drawPath(path, brush)
        cv.drawCircle(x, y - size * 0.72, size * 0.15, brush)
    if king:
        for brush in (paint(INK, 1, size * 0.16), paint(fill, 1, size * 0.08)):
            cv.drawLine(x, y - size * 1.12, x, y - size * 0.85, brush)
            cv.drawLine(x - size * 0.1, y - size * 1.02, x + size * 0.1, y - size * 1.02, brush)


def chess_table(cv, view, x, move, t, hide_king=False):
    view.box(cv, x, 0, x + 0.08, 0.7, '#6B4A32')
    view.box(cv, x + 1.12, 0, x + 1.2, 0.7, '#6B4A32')
    view.box(cv, x - 0.08, 0.68, x + 1.3, 0.76, '#8A6040', 1, 8)
    for i in range(10):
        view.box(cv, x + 0.08 + i * 0.105, 0.76, x + 0.08 + (i + 1) * 0.105, 0.8, '#F2E3C4' if i % 2 else '#3A2A22')
    for spot in (0.62, 0.75, 0.88, 1.0):
        chess_piece(cv, *view((x + spot, 0.8)), 0.17 * view.ppm, '#FF5C4D')
    if not hide_king:
        u = ease((t - move) / 0.7) if move is not None else 0
        chess_piece(cv, *view((x + 0.2 + 0.26 * u, 0.8 + math.sin(u * math.pi) * 0.14)), 0.27 * view.ppm, '#F4F1EA', True)
    chess_piece(cv, *view((x + 0.1, 0.8)), 0.17 * view.ppm, '#F4F1EA')


@backdrop('lounge')
def lounge(cv, view, shot, t):
    tint(cv, view, '#1C2C5C', 1.0)
    window(cv, view, -1.95, 2.55, 1.85, 1.15, city=True)
    picture(cv, view, 1.9, 1.5, 0.9, 0.7, '#2E3C70')
    plant(cv, view, -2.6)
    view.box(cv, -1.5, 0.1, 1.5, 0.5, '#33406E', 1, 26)
    view.box(cv, -1.4, 0.4, 1.4, 1.02, '#3C4B80', 1, 34)
    for x in (-1.62, 1.3):
        view.box(cv, x, 0.08, x + 0.32, 0.72, '#465796', 1, 26)


@backdrop('void')
def void(cv, view, shot, t):
    tint(cv, view, '#2A2030', 0.5)
    for x, y, glow in STARS:
        cv.drawCircle((x * view.width + t * 9 * glow) % view.width, (y * view.height + t * 6) % (view.height * 0.8), 2 + glow * 2, paint('#FFE9C4', 0.10 + 0.16 * glow))
