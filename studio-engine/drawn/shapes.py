"""Pens, paths, letters and caption lines for styles that bring their own fonts. `text` and `width` are made by `letters`."""
import math

import skia

from draw import color


def paint(value, alpha=1.0, stroke=0, cap=True, shader=None):
    p = skia.Paint(AntiAlias=True, Color=color(value, alpha))
    if stroke:
        p.setStyle(skia.Paint.kStroke_Style)
        p.setStrokeWidth(stroke)
        p.setStrokeCap(skia.Paint.kRound_Cap if cap else skia.Paint.kButt_Cap)
        p.setStrokeJoin(skia.Paint.kRound_Join)
    if shader:
        p.setShader(shader)
    return p


def poly(points, close=True):
    path = skia.Path()
    path.moveTo(*points[0])
    for q in points[1:]:
        path.lineTo(*q)
    if close:
        path.close()
    return path


def smooth(points, close=False, k=1 / 6):
    """A rounded line through every point. k: 0 has corners, .16 is round."""
    n = len(points)

    def at(i):
        return points[i % n] if close else points[max(0, min(n - 1, i))]
    path = skia.Path()
    path.moveTo(*points[0])
    for i in range(n if close else n - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        path.cubicTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, *c)
    if close:
        path.close()
    return path


def rrect(x, y, w, h, r):
    """x, y is the top left corner."""
    path = skia.Path()
    path.addRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, w, h), r, r))
    return path


def oval(x, y, rx, ry):
    """x, y is the centre."""
    path = skia.Path()
    path.addOval(skia.Rect.MakeLTRB(x - rx, y - ry, x + rx, y + ry))
    return path


def lerp2(a, b, u):
    return a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u


def shake(t, start, d=.35, amount=16):
    """(x, y) of a hit that fades out."""
    k = 1 - max(0.0, min(1.0, (t - start) / d))
    return (0, 0) if t < start or k <= 0 else (amount * k * math.sin(t * 95), amount * k * math.cos(t * 83))


def letters(folder, usual):
    """Returns (text, width) for the fonts <name>-Regular.ttf in `folder`."""
    fonts = {}
    # Loaded now, before the scenes run, and from bytes, so that non-ASCII install folders work on Windows.
    faces = {f.name.split('-')[0]: skia.Typeface.MakeFromData(skia.Data.MakeWithCopy(f.read_bytes())) for f in sorted(folder.glob('*.ttf'))}

    def font(name, size):
        if name not in faces:
            raise ValueError(f'font {name!r} does not exist. Use one of {sorted(faces)}')
        key = (name, round(size, 2))
        if key not in fonts:
            if len(fonts) > 500:
                fonts.clear()
            fonts[key] = skia.Font(faces[name], size)
            fonts[key].setSubpixel(True)
            fonts[key].setEdging(skia.Font.Edging.kAntiAlias)
        return fonts[key]

    def width(s, size, name=usual):
        return font(name, size).measureText(s)

    def text(cv, s, x, y, size, fill, name=usual, alpha=1.0, align='center', glow=0):
        """y is the middle of the capital letters. glow: how far the letters shine."""
        f = font(name, size)
        if align == 'center':
            x -= f.measureText(s) / 2
        y += (f.getMetrics().fCapHeight or size * .7) / 2
        if glow:
            light = paint(fill, alpha * .55)
            light.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, glow))
            cv.drawString(s, x, y, f, light)
        cv.drawString(s, x, y, f, paint(fill, alpha))
    return text, width


def chunks(words, most=17, count=4):
    """Cuts the words into caption lines: a new one after punctuation, at most `most` letters and `count` words."""
    out, line = [], []
    for w in words:
        if line and (len(line) == count or len(' '.join(x['text'] for x in line + [w])) > most):
            out.append(line); line = []
        line.append(w)
        if w['text'][-1:] in tuple(',.?!:;'):
            out.append(line); line = []
    return out + ([line] if line else [])


def current(words, t, most, count):
    """The caption line at second t and which of its words is spoken, or None."""
    lines = chunks(words, most, count)
    for i, line in enumerate(lines):
        after = lines[i + 1][0]['start'] if i + 1 < len(lines) else line[-1]['end'] + .3
        if line[0]['start'] <= t < min(after, line[-1]['end'] + .3):
            return line, max(k for k, w in enumerate(line) if w['start'] <= t)
