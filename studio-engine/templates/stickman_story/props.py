"""Everything a shot can show besides people: speech, phones, icons, effects.

`PROPS` maps the prop type used in scripts to a drawing function `fn(cv, ctx, prop, t)`. Adding a prop means adding
one function here and one line of documentation in template.json.
"""
import math

import skia

from core.draw import INK, RED, WHITE, ease, font, grow, heart, heart_path, neon, paint, polyline, rounded, text

from .sets import chess_piece

PROPS = {}
MUTED, PANEL = '#8E96AA', '#191C26'


def prop(name):
    def register(fn):
        PROPS[name] = fn
        return fn
    return register


def pop(t, start, end=1e9, duration=0.16):
    """Scale of something that springs in at `start` and shrinks away at `end`."""
    if t < start or t > end:
        return 0.0
    u = min(1.0, (t - start) / duration)
    return (1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2) * min(1.0, (end - t) / 0.12)


class Scaled:
    """Draw around a local origin with a scale."""

    def __init__(self, cv, x, y, scale):
        self.cv, self.args, self.scale = cv, (x, y), scale

    def __enter__(self):
        self.cv.save()
        self.cv.translate(*self.args)
        self.cv.scale(self.scale, self.scale)

    def __exit__(self, *_):
        self.cv.restore()


def card(cv, w, h, radius=30, alpha=0.95, fill=PANEL):
    """A panel centred on the local origin."""
    cv.drawRRect(rounded(-w / 2, -h / 2 + 8, w, h, radius), paint('#000000', 0.5, 0, 16))
    cv.drawRRect(rounded(-w / 2, -h / 2, w, h, radius), paint(fill, alpha))
    cv.drawRRect(rounded(-w / 2, -h / 2, w, h, radius), paint('#8C94AA', 0.45, 2.5))


def label(cv, content, x, y, size, fill=WHITE, alpha=1.0, weight='SemiBold'):
    return text(cv, content, x, y, size, fill, alpha, weight, align='left')


def avatar(cv, x, y, r, fill='#DADDE6'):
    cv.drawCircle(x, y, r, paint('#363B4A'))
    cv.save()
    clip = skia.Path()
    clip.addCircle(x, y, r)
    cv.clipPath(clip, True)
    cv.drawCircle(x, y - r * 0.18, r * 0.34, paint(fill))
    cv.drawCircle(x, y + r * 0.85, r * 0.58, paint(fill))
    cv.restore()


def cross(cv, half_w, half_h, u, width):
    a, b = min(1.0, u * 2), max(0.0, min(1.0, u * 2 - 1))
    for alpha, stroke, blur in ((0.6, width, width * 0.9), (1, width, 0)):
        brush = paint(RED, alpha, stroke, blur)
        cv.drawLine(-half_w, -half_h, -half_w + 2 * half_w * a, -half_h + 2 * half_h * a, brush)
        if b:
            cv.drawLine(half_w, -half_h, half_w - 2 * half_w * b, -half_h + 2 * half_h * b, brush)


# --- words ---------------------------------------------------------------------------------------------------------------

DAY = [False]    # 明亮的白天场景里，直接写在墙上的浅色字要换成深色


@prop('title')
def title(cv, ctx, p, t):
    alpha = grow(p['end'] - t, 0, 0.2)
    scale = pop(t, p['start'], duration=0.22)
    if scale <= 0 or alpha <= 0:
        return
    spot, lines = ctx.layout.title, p['lines']
    size = spot['size']
    widest = max(font(size, 'Black').measureText(line) for line in lines)
    room = ctx.layout.width * (0.40 if ctx.layout.wide else 0.88)
    fit = min(1.0, room / widest)
    with Scaled(cv, spot['x'], spot['y'], scale * fit * (1.06 - 0.06 * grow(t, p['start'] + 0.2, 0.2))):
        if p.get('label'):
            text(cv, p['label'], 0, -92, 30, '#2B2450' if DAY[0] else '#AAB0C0', alpha * 0.9, 'SemiBold', tracking=9)
        for i, line in enumerate(lines):
            last = i == len(lines) - 1
            text(cv, line, 0, i * 104, size, ctx.accent if last else WHITE, alpha, 'Black', outline=10, glow=16 if last else 0)
        y = (len(lines) - 1) * 104 + 36
        cv.drawLine(-70, y, 70, y, paint(ctx.accent, alpha, 6))


@prop('bubble')
def bubble(cv, ctx, p, t):
    """Speech, typed letter by letter. Above the head in 9:16, beside the head in 16:9."""
    scale = pop(t, p['start'], p['end'])
    if scale <= 0 or p['who'] not in ctx.heads:
        return
    face, ui = font(50, 'Bold'), ctx.layout.ui
    w, h = face.measureText(p['text']) + 84, 104
    hx, hy, r = ctx.heads[p['who']]
    x, y, beside = hx, hy, False
    if ctx.layout.wide:
        others = [q[0] for name, q in ctx.heads.items() if name != p['who']]
        side = 1 if others and hx > sum(others) / len(others) else -1
        x = hx + side * (r + 44 + w * ui / 2)
        beside = 30 < x - w * ui / 2 and x + w * ui / 2 < ctx.layout.width - 30
    if beside:
        y = hy - r * 0.35
    else:
        margin = w * ui / 2 + 34
        x = max(margin, min(ctx.layout.width - margin, hx + (30 if hx < ctx.layout.width / 2 else -30)))
        y = max(76, hy - r - 66 - h / 2)
    shown = len(p['text']) if t >= p['typed'] else int(len(p['text']) * grow(t, p['start'], p['typed'] - p['start']))
    with Scaled(cv, x, y, scale * ui):
        if beside:
            edge = -side * w / 2
            tail = polyline([(edge + side * 6, -20), (edge + side * 6, 20), (edge - side * 32, 14)], True)
        else:
            tip = max(-w / 2 + 50, min(w / 2 - 50, (hx - x) / ui))
            tail = polyline([(tip - 20, h / 2 - 4), (tip + 20, h / 2 - 4), (tip, h / 2 + 32)], True)
        shape = rounded(-w / 2, -h / 2, w, h, 36)
        cv.drawRRect(shape, paint('#000000', 0.45, 0, 14))
        cv.drawPath(tail, paint(INK, 1, 9))
        cv.drawRRect(shape, paint(INK, 1, 9))
        cv.drawRRect(shape, paint(WHITE))
        cv.drawPath(tail, paint(WHITE))
        cv.drawString(p['text'][:shown], -w / 2 + 42, 18, face, paint('#111318'))


@prop('bang')
def bang(cv, ctx, p, t):
    """A comic "!" or "?" behind the head."""
    scale = pop(t, p['start'], p['end'])
    if scale <= 0:
        return
    hx, hy, r = ctx.heads[p['who']]
    side = 1 if ctx.poses[p['who']]['yaw'] <= 0 else -1
    with Scaled(cv, hx + side * (r + 26), hy - r * 0.95, scale * ctx.layout.ui):
        text(cv, p.get('text', '!'), 0, 0, 96, '#FFE27A', outline=14, weight='Black')


@prop('term')
def term(cv, ctx, p, t):
    """Red label for the psychological term."""
    scale = pop(t, p['start'], p.get('end', 1e9), 0.25)
    if scale <= 0:
        return
    spot, face = ctx.layout.tag, font(58, 'Black')
    w = sum(face.measureText(c) + 5 for c in p['text']) + 90
    x, y = spot['x'], spot['y']
    if ctx.layout.wide and ctx.shot.panel_side:
        x = ctx.layout.panel(ctx.shot)[0]
    with Scaled(cv, x, y, scale * min(ctx.layout.ui, ctx.layout.width * 0.92 / w)):
        cv.drawRRect(rounded(-w / 2, -56, w, 112, 22), paint(RED, 0.6, 0, 30))
        cv.drawRRect(rounded(-w / 2, -56, w, 112, 22), paint('#E8274B'))
        cv.drawRRect(rounded(-w / 2 + 5, -51, w - 10, 46, 18), paint(WHITE, 0.13))
        text(cv, p['text'], 0, 21, 58, weight='Black', tracking=5)


# --- icons ---------------------------------------------------------------------------------------------------------------

def _ring(cv, r, t):
    cv.drawCircle(0, r * 0.18, r * 0.34, paint('#FFD27A', 1, r * 0.12))
    cv.drawPath(polyline([(-r * 0.2, -r * 0.42), (-r * 0.1, -r * 0.56), (r * 0.1, -r * 0.56), (r * 0.2, -r * 0.42), (0, -r * 0.17)], True), paint('#BDEBFF'))


def _gift(cv, r, t):
    for (x0, y0, x1, y1), fill in (((-0.42, -0.05, 0.42, 0.5), '#4FC3B5'), ((-0.5, -0.26, 0.5, -0.05), '#6EDCCD'), ((-0.08, -0.26, 0.08, 0.5), '#FFD27A')):
        cv.drawRect(skia.Rect.MakeLTRB(x0 * r, y0 * r, x1 * r, y1 * r), paint(fill))
    for sign in (-1, 1):
        cv.drawOval(skia.Rect.MakeXYWH(-r * 0.15 + sign * r * 0.17, -r * 0.5, r * 0.3, r * 0.22), paint('#FFD27A', 1, r * 0.085))


def _bulb(cv, r, t):
    cv.drawCircle(0, -r * 0.12, r * 0.36, paint('#FFE07A'))
    cv.drawRect(skia.Rect.MakeLTRB(-r * 0.17, r * 0.16, r * 0.17, r * 0.34), paint('#FFE07A'))
    for i in (0, 1):
        cv.drawLine(-r * 0.15, r * (0.42 + 0.12 * i), r * 0.15, r * (0.42 + 0.12 * i), paint(WHITE, 1, r * 0.085))


def _heart_icon(cv, r, t):
    heart(cv, 0, r * 0.05, r * 0.46)


def _flame(cv, r, t):
    path = skia.Path()
    path.moveTo(0, -r * 0.58)
    path.cubicTo(r * 0.12, -r * 0.25, r * 0.46, -r * 0.08, r * 0.4, r * 0.24)
    path.cubicTo(r * 0.35, r * 0.62, -r * 0.35, r * 0.62, -r * 0.4, r * 0.24)
    path.cubicTo(-r * 0.42, 0, -r * 0.22, -r * 0.05, -r * 0.2, -r * 0.25)
    path.cubicTo(-r * 0.08, -r * 0.2, -r * 0.04, -r * 0.4, 0, -r * 0.58)
    cv.drawPath(path, paint('#FF8A2B'))
    cv.drawOval(skia.Rect.MakeXYWH(-r * 0.18, r * 0.05, r * 0.36, r * 0.4), paint('#FFD873'))


def _eye_icon(cv, r, t):
    path = skia.Path()
    path.moveTo(-r * 0.55, 0)
    path.quadTo(0, -r * 0.55, r * 0.55, 0)
    path.quadTo(0, r * 0.55, -r * 0.55, 0)
    cv.drawPath(path, paint(WHITE, 1, r * 0.085))
    cv.drawCircle(0, 0, r * 0.17, paint('#6FC7FF'))


def _power(cv, r, t):
    cv.drawArc(skia.Rect.MakeXYWH(-r * 0.36, -r * 0.3, r * 0.72, r * 0.72), -55, 290, False, paint(RED, 1, r * 0.12))
    cv.drawLine(0, -r * 0.48, 0, -r * 0.05, paint(RED, 1, r * 0.12))


ICONS = {'ring': _ring, 'gift': _gift, 'bulb': _bulb, 'heart': _heart_icon, 'flame': _flame, 'eye': _eye_icon, 'power': _power}


@prop('icon')
def icon(cv, ctx, p, t):
    """Round icon at (x, z) metres; `cross` is the moment it gets crossed out."""
    already = p['start'] <= ctx.shot.start + 0.01
    scale = 1.0 if already else pop(t, p['start'], p.get('end', 1e9))
    if scale <= 0:
        return
    r, u = p.get('size', 58), grow(t, p['cross'], 0.22) if 'cross' in p else 0
    view = ctx.inner(p.get('in'))
    x, y = view((p['x'], p['z']))
    with Scaled(cv, x, max(72, y) + 4 * math.sin(t * 2 + p['x'] * 7), scale * ctx.layout.ui):
        glow = {'power': RED, 'flame': '#FF9A3C'}.get(p['icon'], WHITE)
        cv.drawCircle(0, 0, r * 1.25, paint(glow, 0.35 + 0.12 * math.sin(t * 5) if p['icon'] == 'power' else 0.22, 0, r * 0.4))
        cv.drawCircle(0, 0, r, paint('#14161D'))
        cv.drawCircle(0, 0, r, paint('#5C6376', 0.9, 3))
        ICONS[p['icon']](cv, r, t)
        if u:
            cross(cv, r * 0.72, r * 0.72, u, r * 0.15)
            cv.drawCircle(0, 0, r, paint(RED, u, r * 0.09))


# --- emotions ------------------------------------------------------------------------------------------------------------

@prop('hearts')
def hearts(cv, ctx, p, t):
    if t > p['end'] + 0.2:
        return
    hx, hy, r = ctx.heads[p['who']]
    for i in range(5):
        u = (t - p['start']) * 1.1 - i * 0.22
        if 0 < u < 1.2:
            heart(cv, hx + (i - 2) * 34 + 14 * math.sin(u * 6 + i), hy - r - 20 - u * 110, 18 + 5 * (i % 2), alpha=1 - u / 1.2, angle=12 * math.sin(i * 2))


@prop('heart')
def small_heart(cv, ctx, p, t):
    """One beating heart, in a thought (`in`) or beside a note."""
    scale = pop(t, p['start'], p.get('end', 1e9))
    if scale <= 0:
        return
    if p.get('on') == 'panel':
        x, y = ctx.panel_at
        x, y = x + 285 * ctx.layout.ui, y + 120
    else:
        x, y = ctx.inner(p.get('in'))((p['x'], p['z']))
    with Scaled(cv, x, y, scale * (1 + 0.08 * math.sin(t * 9))):
        cv.drawCircle(0, 0, 40, paint(RED, 0.35, 0, 20))
        heart(cv, 0, 0, 32)


@prop('brokenheart')
def broken_heart(cv, ctx, p, t):
    scale = pop(t, p['start']) * (1 - 0.35 * max(0, t - p['start'] - 0.4))
    if scale <= 0:
        return
    hx, hy, r = ctx.heads[p['who']]
    with Scaled(cv, hx, hy - r - 60, scale):
        heart(cv, 0, 0, 34, '#6E7484')
        cv.drawPath(polyline([(0, -14), (-9, 2), (8, 10), (-2, 30)]), paint(INK, 1, 7))


@prop('bigheart')
def big_heart(cv, ctx, p, t):
    """Neon heart that splits in two at `breaks`."""
    scale = pop(t, p['start'])
    if scale <= 0:
        return
    split, broken = grow(t, p['breaks'], 0.5), t > p['breaks']
    x, y = ctx.view((p['x'], p['z']))
    with Scaled(cv, x, max(100, y), scale * ctx.layout.ui * (1 if broken else 1 + 0.05 * math.sin(t * 8))):
        for sign in (-1, 1):
            cv.save()
            cv.rotate(sign * 9 * split)
            cv.translate(sign * 9 * split, split * 8)
            cv.clipPath(polyline([(0, -90), (-10 * split, -20), (12 * split, 5), (-6 * split, 25), (0, 90), (sign * 120, 90), (sign * 120, -90)], True), True)
            neon(cv, heart_path(58), '#7A8090' if broken else RED, 8, 1 - 0.3 * split)
            cv.restore()


@prop('sparkle')
def sparkle(cv, ctx, p, t):
    if t <= p['start']:
        return
    hx, hy, r = ctx.heads[p['who']]
    for i, (dx, dy, size) in enumerate(((-1.15, -0.95, 17), (-0.8, -1.35, 12), (-1.45, -0.55, 10))):
        z = size * max(0, 0.6 + 0.5 * math.sin(t * 7 + i * 2)) * min(1, (t - p['start']) * 5)
        star = [(0, -z), (z / 4, -z / 4), (z, 0), (z / 4, z / 4), (0, z), (-z / 4, z / 4), (-z, 0), (-z / 4, -z / 4)]
        cv.drawPath(polyline([(hx + dx * r + a, hy + dy * r + b) for a, b in star], True), paint('#FFE9B8'))


@prop('notes')
def notes(cv, ctx, p, t):
    hx, hy, r = ctx.heads[p['who']]
    for i in range(3):
        u = (t - p['start']) * 0.9 - i * 0.3
        if 0 < u < 1:
            x, y, alpha = hx + r + 16 + i * 30, hy - r * 0.6 - u * 90, 1 - u
            cv.drawOval(skia.Rect.MakeXYWH(x - 13, y - 8, 24, 17), paint('#FFE9B8', alpha))
            cv.drawLine(x + 9, y, x + 9, y - 42, paint('#FFE9B8', alpha, 5))
            cv.drawLine(x + 9, y - 42, x + 24, y - 30, paint('#FFE9B8', alpha, 6))


@prop('rage')
def rage(cv, ctx, p, t):
    alpha = grow(t, p['start'], 0.33) * (0.8 + 0.2 * math.sin(t * 14))
    if alpha <= 0:
        return
    hx, hy, r = ctx.heads[p['who']]
    for i in range(3):
        a = -2.3 + i * 0.35
        neon(cv, polyline([(hx + math.cos(a) * r * k, hy + math.sin(a) * r * k) for k in (1.2, 1.5)]), RED, 8, alpha)


@prop('crown')
def crown(cv, ctx, p, t):
    """Neon crown above the giant shadow."""
    scale = pop(t, p['start'])
    if scale <= 0 or not ctx.shadow_head:
        return
    x, y, r = ctx.shadow_head
    with Scaled(cv, x, y - r - 46, scale * ctx.layout.ui):
        neon(cv, polyline([(-78, 40), (-88, -34), (-42, 4), (0, -54), (42, 4), (88, -34), (78, 40)], True), RED, 9, 0.8 + 0.2 * math.sin(t * 6))


# --- bonds ---------------------------------------------------------------------------------------------------------------

def _wire(a, b, sag):
    path = skia.Path()
    path.moveTo(*a)
    path.quadTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag, *b)
    return path


@prop('lock')
def lock(cv, ctx, p, t):
    """Padlock on two joined hands: `between` names the left and the right person."""
    if t < p['start'] or t > p['end']:
        return
    left, right = (ctx.joints[name] for name in p['between'])
    x, y = ctx.view(((left['handR'][0] + right['handL'][0]) / 2, (left['handR'][1] + right['handL'][1]) / 2))
    age = t - p['start']
    scale = pop(t, p['start']) if p['start'] > ctx.shot.start + 0.01 else 1
    if age < 1.3:
        u = age % 0.65 / 0.65
        cv.drawCircle(x, y + 40, 60 + 60 * u, paint(RED, 0.8 * (1 - u), 6))
    with Scaled(cv, x, y, scale):
        cv.drawCircle(0, 30, 90, paint(RED, 0.3, 0, 30))
        for brush in (paint(INK, 1, 24), paint('#FFD27A', 1, 13)):
            cv.drawArc(skia.Rect.MakeXYWH(-28, -34, 56, 70), 180, 180, False, brush)
        body = rounded(-46, 2, 92, 76, 14)
        cv.drawRRect(body, paint(INK, 1, 11))
        cv.drawRRect(body, paint('#FFC24D'))
        cv.drawCircle(0, 32, 11, paint(INK))
        cv.drawLine(0, 36, 0, 56, paint(INK, 1, 9))


@prop('rope')
def rope(cv, ctx, p, t):
    """Glowing rope from off screen to someone's waist. Slack until `tight`; without `tight` use `slack` true or false."""
    hip = ctx.joints[p['who']]['hip']
    end = ctx.view((hip[0] - 0.1, hip[1] + 0.12))
    pulled = 'tight' in p and t > p['tight']
    sag = 6 if pulled or not p.get('slack', 'tight' in p) else 95 * grow(t, p.get('loosens', p['start']), 0.7)
    y0 = end[1] - 150 + sag * 0.9
    neon(cv, _wire((-20, y0), end, sag), '#FF4D67', 9)
    if pulled and t < p['tight'] + 0.5:
        u = (t - p['tight']) / 0.5
        cv.drawCircle(end[0] * u, y0 + (end[1] - y0) * u, 14, paint(WHITE, 1, 0, 4))


@prop('tether')
def tether(cv, ctx, p, t):
    """Rope from one person's right hand to the other's waist. It snaps at `cut`."""
    a = ctx.view(ctx.joints[p['from']]['handR'])
    hip = ctx.joints[p['to']]['hip']
    b = ctx.view((hip[0] - 0.1, hip[1] + 0.12))
    cut = p.get('cut', 1e9)
    if t < cut:
        neon(cv, _wire(a, b, 38 + 10 * math.sin(t * 3)), '#FF4D67', 9)
    elif t < cut + 0.4:
        u, mx, my = (t - cut) / 0.4, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        for end, sign in ((a, -1), (b, 1)):
            neon(cv, _wire(end, (mx + sign * (60 + u * 60), my + 60 + 190 * u), 20), '#FF4D67', 9, 1 - u)
        for i in range(7):
            cv.drawCircle(mx + math.cos(i * 0.9) * 130 * u, my + math.sin(i * 0.9) * 130 * u, 8 * (1 - u), paint('#FFD5DC'))


@prop('ripple')
def ripple(cv, ctx, p, t):
    u = (t - p['start']) / 0.6
    if 0 < u < 1.4:
        cv.drawCircle(*ctx.view((p['x'], p['z'])), 50 + 70 * min(1, u), paint(RED, max(0, 1 - u / 1.4), 8, 3))


# --- phones and panels ---------------------------------------------------------------------------------------------------

@prop('chat')
def chat(cv, ctx, p, t):
    """Chat window with one message: received on the left, or sent (`out`) on the right."""
    scale = 1.0 if p['start'] <= ctx.shot.start + 0.01 else pop(t, p['start'], duration=0.2)
    if scale <= 0:
        return
    face, out = font(40, 'SemiBold'), p.get('out')
    bubble_w = face.measureText(p['text']) + 56
    w, h = max(700, bubble_w + 60), 250
    with Scaled(cv, *ctx.panel_at, scale * ctx.layout.ui):
        card(cv, w, h)
        cv.translate(-w / 2, -h / 2)
        avatar(cv, 66, 66, 34)
        label(cv, p['name'], 118, 62, 40, weight='Bold')
        label(cv, p.get('sub', '').upper(), 118, 98, 22, MUTED)
        if out:
            u = grow(t, p.get('sent', p['start']), 0.2)
            cv.drawRRect(rounded(w - bubble_w - 28, 136 + (1 - u) * 60, bubble_w, 82, 34), paint('#F4F6FB', u))
            cv.drawString(p['text'], w - bubble_w, 190 + (1 - u) * 60, face, paint('#14161D', u))
        else:
            cv.drawRRect(rounded(28, 136, bubble_w, 82, 34), paint('#343A4B'))
            cv.drawString(p['text'], 56, 190, face, paint(WHITE))


@prop('note')
def notification(cv, ctx, p, t):
    scale = pop(t, p['start'], duration=0.2)
    if scale <= 0:
        return
    with Scaled(cv, *ctx.panel_at, scale * ctx.layout.ui * 1.08):
        card(cv, 640, 170)
        cv.translate(-320, -85)
        avatar(cv, 70, 84, 40)
        cv.drawCircle(100, 54, 12, paint(RED))
        label(cv, p['name'], 130, 74, 44, weight='Bold')
        label(cv, p.get('time', ''), 500, 68, 26, MUTED)
        label(cv, p['text'], 130, 128, 40)


@prop('clock')
def clock(cv, ctx, p, t):
    """Digital clock jumping forward: times = [[moment, "9:02"], ...]."""
    due = [item for item in p['times'] if t >= item['at']] or p['times'][:1]
    current = due[-1]
    kick = 1 + 0.12 * max(0, 1 - (t - current['at']) / 0.15) if len(due) > 1 else 1
    x, y = ctx.layout.panel(ctx.shot) if ctx.layout.wide else (ctx.layout.width * 0.77, 470)
    with Scaled(cv, x, y, kick * (1.5 if ctx.layout.wide else 1)):
        text(cv, current['text'], -30, 0, 84, '#2B2450' if DAY[0] else '#F4F6FB', weight='Bold', glow=0 if DAY[0] else 10)
        text(cv, p.get('sub', 'PM') if 'sub' not in current else current['sub'], 134, 0, 46, '#6A5F96' if DAY[0] else MUTED, weight='SemiBold')


@prop('comments')
def comments(cv, ctx, p, t):
    scale = pop(t, p['start'], duration=0.2)
    if scale <= 0:
        return
    message = p['text']
    shown, sent = int(len(message) * grow(t, p['start'] + 0.05, p['typed'] - p['start'])), t > p['sent']
    with Scaled(cv, *ctx.panel_at, scale * ctx.layout.ui):
        card(cv, 820, 240)
        label(cv, 'COMMENTS', -370, -62, 32, '#A9B0C2', weight='Bold')
        field = rounded(-374, -26, 620, 96, 46)
        cv.drawRRect(field, paint('#0E1016'))
        cv.drawRRect(field, paint('#4A5166', 1, 2))
        label(cv, message[:shown] + ('|' if not sent and int(t * 4) % 2 else ''), -340, 36, min(40, 40 * 550 / font(40, 'SemiBold').measureText(message)))
        if sent:
            label(cv, 'SENT', 288, -62, 28, RED, weight='Bold')
        kick = 1 + 0.2 * max(0, 1 - (t - p['sent']) / 0.2) if sent else 1
        with Scaled(cv, 320, 22, kick):
            cv.drawCircle(0, 0, 48, paint(RED if sent else '#343A4B'))
            cv.drawPath(polyline([(-18, -20), (26, 0), (-18, 20), (-9, 0)], True), paint(WHITE))


@prop('story')
def story(cv, ctx, p, t):
    """Frame of a social story; the person inside it is a cast member with "in": "story"."""
    w, h = 430, 600
    with Scaled(cv, *ctx.panel_at, ctx.layout.ui):
        track = w - 52
        progress = grow(t, ctx.shot.start, ctx.shot.end - ctx.shot.start) * 0.95 + 0.05
        cv.drawRRect(rounded(-w / 2 + 26, -h / 2 + 24, track, 7, 3), paint('#5A6070'))
        cv.drawRRect(rounded(-w / 2 + 26, -h / 2 + 24, track * progress, 7, 3), paint(WHITE))
        avatar(cv, -w / 2 + 52, -h / 2 + 72, 24)
        label(cv, p['name'], -w / 2 + 90, -h / 2 + 85, 36, weight='Bold')
        scale = pop(t, p['seen'])
        if scale > 0:
            with Scaled(cv, -w / 2 + 74, h / 2 - 48, scale):
                cv.drawCircle(0, 0, 44, paint(RED, 0.35, 0, 18))
                path = skia.Path()
                path.moveTo(-32, 0)
                path.quadTo(0, -32, 32, 0)
                path.quadTo(0, 32, -32, 0)
                cv.drawPath(path, paint(RED, 1, 6))
                cv.drawCircle(0, 0, 9, paint(RED))
                label(cv, '1', 42, 13, 38, RED, weight='Bold')


def story_backing(cv, ctx):
    with Scaled(cv, *ctx.panel_at, ctx.layout.ui):
        card(cv, 430, 600, 40, 1.0, '#1D2640')
        cv.save()
        cv.clipRRect(rounded(-212, -297, 424, 594, 38), True)
        cv.drawRect(skia.Rect.MakeLTRB(-215, 212, 215, 300), paint('#2C3858'))
        cv.restore()


@prop('reel')
def reel(cv, ctx, p, t):
    """Short-video app. `share` taps the arrow and slides the contact sheet up, `row` outlines the first row, `pick` the first name."""
    w, h = 420, 740
    zoom = p.get('zoom', 1.0)
    if ctx.layout.wide:
        zoom = min(zoom, 1.1)
    sheet = 1.0 if p.get('open') else ease(grow(t, p['share'] + 0.25, 0.25)) if 'share' in p else 0.0
    with Scaled(cv, *ctx.panel_at, zoom):
        card(cv, w, h, 44, 0.97)
        label(cv, 'REELS', -w / 2 + 30, -h / 2 + 50, 24, '#A9B0C2', weight='Bold')
        cv.save()
        cv.clipRRect(rounded(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 42), True)
        _dancer(cv, t, -120 - 60 * sheet)
        if sheet < 1:
            _share_button(cv, w, p, t)
        if sheet > 0:
            _contacts(cv, ctx, w, h / 2 - 430 * sheet, p, t)
        cv.restore()


def _dancer(cv, t, y):
    sway, brush = math.sin(t * 7), paint('#E6E8EE', 1, 16)
    cv.drawCircle(0, y - 60, 36, paint('#E6E8EE'))
    cv.drawLine(0, y - 20, 8 * sway, y + 70, brush)
    for sign in (-1, 1):
        cv.drawPath(polyline([(0, y), (sign * 46, y - sign * 18 * sway), (sign * 71, y - 32 + sign * 20 * sway)]), brush)
        cv.drawPath(polyline([(8 * sway, y + 70), (3 + sign * 33, y + 150)]), brush)


def _share_button(cv, w, p, t):
    tapped = 'share' in p and t > p['share']
    heart(cv, w / 2 - 44, 60, 17, WHITE)
    cv.drawRRect(rounded(w / 2 - 62, 104, 38, 30, 8), paint(WHITE, 1, 4))
    cv.drawPath(polyline([(w / 2 - 62, 190), (w / 2 - 24, 172), (w / 2 - 40, 212), (w / 2 - 46, 194)], True), paint(RED if tapped else WHITE, 1, 5))
    if tapped:
        cv.drawCircle(w / 2 - 43, 192, 34 + 40 * (t - p['share']), paint(RED, 0.8, 5))


def _contacts(cv, ctx, w, top, p, t):
    cv.drawRRect(rounded(-w / 2, top, w, 460, 30), paint('#232734'))
    cv.drawPath(polyline([(-w / 2 + 28, top + 44), (-w / 2 + 54, top + 32), (-w / 2 + 43, top + 58), (-w / 2 + 39, top + 47)], True), paint(RED))
    label(cv, 'SEND TO', -w / 2 + 66, top + 54, 28, weight='ExtraBold')
    cv.drawRRect(rounded(-w / 2 + 24, top + 76, w - 48, 48, 22), paint('#14161D'))
    label(cv, 'Search', -w / 2 + 48, top + 109, 24, MUTED)
    for i, name in enumerate(p['names'][:8]):
        x, y = -w / 2 + 62 + i % 4 * 99, top + 182 + i // 4 * 128
        picked = i == 0 and 'pick' in p and t > p['pick']
        avatar(cv, x, y, 38, RED if picked else '#DADDE6')
        text(cv, name, x, y + 68, 25, RED if picked else WHITE, weight='SemiBold')
        if picked:
            cv.drawCircle(x, y, 42 + 2 * math.sin(t * 9), paint(RED, 1, 6))
            cv.drawCircle(x, y, 44, paint(RED, 0.4, 8, 8))
    if 'row' in p and t > p['row']:
        cv.drawRRect(rounded(-w / 2 + 12, top + 134, (w - 24) * grow(t, p['row'], 0.4), 128, 20), paint(WHITE, 0.95, 5))


PANEL_HEIGHT = {'chat': 250, 'note': 184, 'comments': 240, 'story': 600, 'reel': 740}


# --- thoughts ------------------------------------------------------------------------------------------------------------

@prop('dots')
def dots(cv, ctx, p, t):
    if not p['start'] <= t < p['end']:
        return
    x, y = ctx.inner('thought')((ctx.thought['x'], ctx.thought['z']))
    for i in range(3):
        cv.drawCircle(x + (i - 1) * 52, y, 15, paint(WHITE, 0.4 + 0.6 * max(0, math.sin(t * 12 - i))))


@prop('bigcross')
def big_cross(cv, ctx, p, t):
    """Crosses out the whole thought."""
    if t <= p['start']:
        return
    x, y = ctx.inner('thought')((ctx.thought['x'], ctx.thought['z']))
    with Scaled(cv, x, y, ctx.view.ppm / 330):
        cross(cv, 215, 170, grow(t, p['start'], 0.3), 20)


def thought_backing(cv, ctx, t):
    """The bubble itself. It is painted behind the people; its contents are drawn with ctx.inner('thought')."""
    p, view = ctx.thought, ctx.view
    scale = 1.0 if p['start'] <= ctx.shot.start + 0.01 else pop(t, p['start'], duration=0.22)
    if scale <= 0:
        return
    x, y = ctx.inner('thought')((p['x'], p['z']))
    rx, ry = p.get('w', 1.11) * view.ppm, p.get('h', 0.73) * view.ppm
    with Scaled(cv, x, y, scale):
        oval = skia.Rect.MakeLTRB(-rx, -ry, rx, ry)
        cv.drawOval(oval, paint('#B9C4E6', 0.25, 0, 22))
        cv.drawOval(oval, paint('#1C2233'))
        cv.save()
        clip = skia.Path()
        clip.addOval(oval)
        cv.clipPath(clip, True)
        cv.drawRect(skia.Rect.MakeLTRB(-rx, ry * 0.62, rx, ry), paint('#2C3650'))
        cv.restore()
        cv.drawOval(oval, paint('#8C98BE', 0.9, 5))
    hx, hy, r = ctx.heads[p['who']]
    if ctx.layout.wide:
        side = 1 if x > hx else -1
        trail = [(hx + side * (r + 22), hy - r * 0.35, 9), (hx + side * (r + 56), hy - r * 0.5, 14)]
    else:
        trail = [(hx + 16, hy - r - 24, 10), (hx + 26, hy - r - 58, 17)]
    for cx, cy, radius in trail:
        cv.drawCircle(cx, cy, radius * scale, paint('#1C2233'))
        cv.drawCircle(cx, cy, radius * scale, paint('#8C98BE', 0.9, 4))


# --- held things ---------------------------------------------------------------------------------------------------------

def held_phone(cv, view, joints, side, size=1):
    hand, k = joints['hand' + side], view.ppm * size
    x, y = view((hand[0] + (0.03 if side == 'R' else -0.03) * size, hand[1] + 0.09 * size))
    cv.drawCircle(x, y, 0.3 * k, paint('#6FA0FF', 0.38, 0, 0.12 * k))
    cv.save()
    cv.translate(x, y)
    cv.rotate(8 if side == 'R' else -8)
    cv.drawRRect(rounded(-0.075 * k, -0.13 * k, 0.15 * k, 0.26 * k, 0.025 * k), paint(INK))
    cv.drawRRect(rounded(-0.058 * k, -0.112 * k, 0.116 * k, 0.21 * k, 0.012 * k), paint('#8FB8FF'))
    cv.restore()


def held_piece(cv, view, joints, start, t):
    x, y = view((joints['handR'][0] + 0.02, joints['handR'][1] + 0.02))
    u = grow(t, start, 0.3)
    cv.drawCircle(x, y - 50, 120 * u, paint(RED, 0.5 * u, 0, 45))
    chess_piece(cv, x, y, 0.34 * view.ppm, '#FF5C4D', True)


def orbit_ring(cv, view, x, squash, front):
    cx, cy = view((x, 0))
    arc = skia.Path()
    arc.addArc(skia.Rect.MakeXYWH(cx - 1.55 * view.ppm, cy - squash * view.ppm, 3.1 * view.ppm, 2 * squash * view.ppm), 0 if front else 180, 180)
    neon(cv, arc, '#FF4D67', 9)
