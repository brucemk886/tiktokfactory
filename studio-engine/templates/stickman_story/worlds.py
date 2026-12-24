"""S01 的另外三种舞台：day 明亮白天，dusk 紫青色梦境，board 黑板粉笔画。场景的摆放不变，画法、颜色和光线一起换。"""
import colorsys
import contextlib
import math

import skia

from core.draw import View, color, paint, rounded

from . import sets
from .folk import rough

BOARD = '#1F4A3F'


def _hls(h):
    return colorsys.rgb_to_hls(*(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


def _hex(h, l, s):
    return '#' + ''.join(f'{round(255 * max(0, min(1, v))):02X}' for v in colorsys.hls_to_rgb(h % 1, max(0, min(1, l)), max(0, min(1, s))))


def day(h):
    """暗色翻成明亮的粉彩，本来就亮的保持亮。"""
    a, l, s = _hls(h)
    if l > .8:
        return h if s < .5 or l < .95 else '#FFF3B8'
    return _hex(a + (.06 if .5 < a < .75 else 0), .90 - l * .72, min(1, s * 1.1 + .22))


def dusk(h):
    """压进紫、品红、青三种色相。"""
    a, l, s = _hls(h)
    if l > .6:
        return _hex(a, l, s)
    hue = .80 + .13 * math.sin(a * 9 + l * 7) if a > .45 or s < .1 else .50 + .05 * math.sin(a * 12)
    return _hex(hue, .17 + l * .95, min(1, .42 + s * .5))


class Tinted(View):
    """View.box 也按这个世界的颜色画。"""
    kind = 'day'

    def box(self, cv, x0, z0, x1, z1, fill, alpha=1.0, radius=0, stroke=0, blur=0):
        if self.kind != 'board':
            return super().box(cv, x0, z0, x1, z1, MAPS[self.kind](fill), max(alpha, .95) if self.kind == 'day' and not blur and alpha > .5 else alpha, radius, stroke, blur)
        a, b = self((min(x0, x1), max(z0, z1))), self((max(x0, x1), min(z0, z1)))
        shape = rounded(a[0], a[1], b[0] - a[0], b[1] - a[1], radius)
        if b[0] - a[0] > self.width * 1.2 and not stroke:        # 整面墙不描边，只画一条线
            cv.drawLine(0, a[1], self.width, a[1], rough('#E9F2E4', 3, 2, .45))
            return
        path = skia.Path()
        path.addRRect(shape)
        if not stroke:
            cv.drawPath(path, paint(BOARD))
            if min(b[0] - a[0], b[1] - a[1]) > 26:               # 淡淡的斜线排线
                cv.save()
                cv.clipPath(path, True)
                tone = _soft(fill)
                x = a[0] - (b[1] - a[1])
                while x < b[0]:
                    cv.drawLine(x, b[1], x + (b[1] - a[1]), a[1], paint(tone, .22, 4))
                    x += 19
                cv.restore()
        cv.drawPath(path, rough(_soft(fill), 4 if not stroke else 5, round(abs(x1 - x0) * 37 + abs(z1 - z0) * 11) % 7, .85))


def _soft(h):
    a, l, s = _hls(h)
    return '#E9F2E4' if s < .22 else _hex(a, .80, .62)


def _chalk(value, alpha=1.0, stroke=0, blur=0, shader=None):
    if shader or blur:
        return paint(BOARD, 0)
    a, l, s = _hls(value)
    if not stroke and l > .8:
        return paint(value, alpha * .9)
    return rough(_soft(value), max(4, min(stroke, 9)) if stroke else 4, 3, .85)


MAPS = dict(day=day, dusk=dusk)


@contextlib.contextmanager
def dressed(world):
    """布景函数在这段时间里用另一套画笔。"""
    old, old_tint = sets.paint, sets.tint
    if world == 'board':
        sets.paint, sets.tint = _chalk, lambda *_: None
    else:
        # 白天不要原来压暗街景的那层黑纱
        sets.paint = lambda value, *a, **k: paint(MAPS[world](value), *a, **k) if world != 'day' or not k.get('shader') else paint(value, 0)
        if world == 'day':
            sets.tint = lambda *_: None
    try:
        yield
    finally:
        sets.paint, sets.tint = old, old_tint


def tinted(view, world):
    out = Tinted(view.width, view.height, view.mid, view.floor, view.ppm, view.cx)
    out.kind = world
    return out


def back(cv, world, w, h, floor, name, night):
    """最底下的一层颜色。"""
    if world == 'board':
        cv.clear(color(BOARD))
        for i in range(26):                                      # 没擦干净的粉笔灰
            x, y = (i * 397) % w, (i * 611) % h
            cv.save(); cv.translate(x, y); cv.rotate(i * 37)
            cv.drawOval(skia.Rect.MakeLTRB(-260, -46, 260, 46), paint('#FFFFFF', .035, 0, 26)); cv.restore()
        return
    a, b = {'day': dict(street=('#7CCBF2', '#FFF0CF'), void=('#FFD3E1', '#FFF4D6'), bedroom=('#B9D8FF', '#E9E2FF'), hall=('#FFE2B8', '#FFF6E2'), chess=('#C9F0D4', '#FFF8DC'), lounge=('#FFD9C2', '#FFF3E0')),
            'dusk': dict(street=('#2B1764', '#E0568F'), void=('#1C1250', '#7A2F9A'), bedroom=('#141A5C', '#5A3AA8'), hall=('#3A1560', '#C2487E'), chess=('#0F3A5C', '#6A3AA0'), lounge=('#241460', '#A03E9A'))}[world].get(name, ('#7CCBF2', '#FFF0CF'))
    if world == 'day' and night:
        a, b = '#FF9E7A', '#FFE3A8'
    cv.drawPaint(paint(a, 1, shader=skia.GradientShader.MakeLinear([(0, 0), (0, floor)], [color(a), color(b)])))
    if world == 'day' and name == 'void':
        cv.drawCircle(w * .82, h * .13, 86, paint('#FFE06B'))
        for i in range(12):
            q = i * math.pi / 6
            cv.drawLine(w * .82 + 108 * math.cos(q), h * .13 + 108 * math.sin(q), w * .82 + 142 * math.cos(q), h * .13 + 142 * math.sin(q), paint('#FFE06B', 1, 13))
    if world == 'dusk':
        cv.drawCircle(w * .5, floor - 330, 420, paint('#FFFFFF', 1, shader=skia.GradientShader.MakeRadial((w * .5, floor - 330), 420, [color('#FFB3E0', .55), color('#FFB3E0', 0)])))


def floor_of(cv, world, w, h, y):
    if world == 'board':
        cv.drawRect(skia.Rect.MakeLTRB(0, y, w, h), paint(BOARD))
        for i in range(3):
            cv.drawLine(0, y + i * 5, w, y + i * 4, rough('#F4F8F0', 5 - i, i, .9 - i * .25))
        for i in range(15):
            cv.drawLine(i * 90 - 40, y + 62, i * 90 - 84, y + 112, rough('#F4F8F0', 4, i, .30))
        return
    a, b = {'day': ('#FFD08A', '#F7A86B'), 'dusk': ('#3A1F86', '#150C44')}[world]
    cv.drawRect(skia.Rect.MakeLTRB(0, y, w, h), paint(a, 1, shader=skia.GradientShader.MakeLinear([(0, y), (0, h)], [color(a), color(b)])))
    cv.drawLine(0, y, w, y, paint({'day': '#17131F', 'dusk': '#FF9AD5'}[world], .9, 7 if world == 'day' else 5))


def compose(world, width, height, floor, background, stage, overlay, feet):
    surface = skia.Surface(width, height)
    cv = surface.getCanvas()
    background(cv)
    recorder = skia.PictureRecorder()
    stage(recorder.beginRecording(skia.Rect.MakeWH(width, height)))
    picture = recorder.finishRecordingAsPicture()
    if world == 'dusk':                                          # 倒影
        cv.save()
        cv.clipRect(skia.Rect.MakeLTRB(0, floor + 4, width, height))
        cv.saveLayer(None, skia.Paint(ImageFilter=skia.ImageFilters.Blur(2.5, 4)))
        cv.save()
        cv.translate(0, 2 * floor + 4)
        cv.scale(1, -1)
        cv.drawPicture(picture)
        cv.restore()
        fade = paint('#000000', 1, shader=skia.GradientShader.MakeLinear([(0, floor), (0, floor + 330)], [color('#FFFFFF', .30), color('#FFFFFF', 0)]))
        fade.setBlendMode(skia.BlendMode.kDstIn)
        cv.drawRect(skia.Rect.MakeLTRB(-60, floor - 60, width + 60, height + 80), fade)
        cv.restore()
        cv.restore()
    elif world == 'day':
        for x, y, r in feet:
            cv.drawOval(skia.Rect.MakeLTRB(x - r, y + 4, x + r, y + r * .30), paint('#7A3A1F', .28))
    cv.drawPicture(picture)
    overlay(cv)
    return surface.makeImageSnapshot()
