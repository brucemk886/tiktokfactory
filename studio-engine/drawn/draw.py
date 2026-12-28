"""Drawing primitives plus the light, floor reflection and vignette that templates can share."""
import math
from pathlib import Path

import skia

FONTS = Path(__file__).resolve().parent / 'fonts'
INK, RED, WARM, WHITE = '#0B0B0D', '#FF3B5C', '#E8B873', '#FFFFFF'
_fonts = {}


def ease(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def grow(t, start, duration):
    """0 before `start`, rising to 1 over `duration`."""
    return max(0.0, min(1.0, (t - start) / duration))


def color(value, alpha=1.0):
    r, g, b = (int(value[i:i + 2], 16) for i in (1, 3, 5))
    return skia.Color(r, g, b, int(max(0.0, min(1.0, alpha)) * 255))


def font(size, weight='Black'):
    key = (size, weight)
    if key not in _fonts:
        # Loaded from bytes so that non-ASCII install folders work on Windows.
        data = skia.Data.MakeWithCopy((FONTS / f'Inter-{weight}.otf').read_bytes())
        _fonts[key] = skia.Font(skia.Typeface.MakeFromData(data), size)
    return _fonts[key]


def paint(value, alpha=1.0, stroke=0, blur=0, shader=None):
    p = skia.Paint(AntiAlias=True, Color=color(value, alpha))
    if stroke:
        p.setStyle(skia.Paint.kStroke_Style)
        p.setStrokeWidth(stroke)
        p.setStrokeCap(skia.Paint.kRound_Cap)
        p.setStrokeJoin(skia.Paint.kRound_Join)
    if blur:
        p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    if shader:
        p.setShader(shader)
    return p


def polyline(points, close=False):
    path = skia.Path()
    path.moveTo(*points[0])
    for point in points[1:]:
        path.lineTo(*point)
    if close:
        path.close()
    return path


def rounded(x, y, w, h, r):
    return skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, w, h), r, r)


def heart_path(size):
    path = skia.Path()
    path.moveTo(0, 0.95 * size)
    path.cubicTo(-1.5 * size, -0.1 * size, -0.85 * size, -1.15 * size, 0, -0.4 * size)
    path.cubicTo(0.85 * size, -1.15 * size, 1.5 * size, -0.1 * size, 0, 0.95 * size)
    return path


def heart(cv, x, y, size, fill=RED, alpha=1.0, angle=0.0):
    cv.save()
    cv.translate(x, y)
    cv.rotate(angle)
    cv.drawPath(heart_path(size), paint(fill, alpha))
    cv.restore()


def text(cv, content, x, y, size, fill=WHITE, alpha=1.0, weight='Black', outline=0, tracking=0, glow=0, align='center'):
    face = font(size, weight)
    width = face.measureText(content) + tracking * max(0, len(content) - 1)
    left = x - width / 2 if align == 'center' else x

    def stamp(brush):
        if not tracking:
            cv.drawString(content, left, y, face, brush)
            return
        at = left
        for char in content:
            cv.drawString(char, at, y, face, brush)
            at += face.measureText(char) + tracking

    if glow:
        stamp(paint(fill, alpha * 0.6, 0, glow))
    if outline:
        stamp(paint('#000000', alpha, outline))
    stamp(paint(fill, alpha))
    return width


def neon(cv, path, fill=RED, width=8, alpha=1.0):
    cv.drawPath(path, paint(fill, 0.55 * alpha, width * 2.6, width * 1.6))
    cv.drawPath(path, paint(fill, alpha, width))
    cv.drawPath(path, paint('#FFD5DC', 0.75 * alpha, width * 0.35))


class View:
    """Maps metres to pixels. The camera looks at x=cx, which is shown at screen position `mid`."""

    def __init__(self, width, height, mid, floor, ppm, cx=0.0):
        self.width, self.height, self.mid, self.floor, self.ppm, self.cx = width, height, mid, floor, ppm, cx

    def __call__(self, point):
        return self.mid + (point[0] - self.cx) * self.ppm, self.floor - point[1] * self.ppm

    def box(self, cv, x0, z0, x1, z1, fill, alpha=1.0, radius=0, stroke=0, blur=0):
        left, top = self((min(x0, x1), max(z0, z1)))
        right, bottom = self((max(x0, x1), min(z0, z1)))
        cv.drawRRect(rounded(left, top, right - left, bottom - top, radius), paint(fill, alpha, stroke, blur))
