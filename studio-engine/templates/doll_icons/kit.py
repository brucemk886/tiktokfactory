"""这套模板自己的绘图小工具：缓动、画笔、字体、分行、背景颗粒。"""
from pathlib import Path

import numpy as np
import skia

FONTS = (Path(__file__).parent / 'fonts', Path(__file__).parents[2] / 'fonts')
_faces = {}


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def pop(u):
    """0→1 弹出，中途略超过 1。"""
    u = clamp(u)
    return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2


def col(h, a=1.0):
    h = h.lstrip('#')
    return skia.Color(int(h[:2], 16), int(h[2:4], 16), int(h[4:6], 16), round(255 * clamp(a)))


def fill(h, a=1.0):
    return skia.Paint(AntiAlias=True, Color=col(h, a))


def line(h, w, a=1.0, cap=skia.Paint.kRound_Cap):
    return skia.Paint(AntiAlias=True, Color=col(h, a), Style=skia.Paint.kStroke_Style,
                      StrokeWidth=w, StrokeCap=cap, StrokeJoin=skia.Paint.kRound_Join)


def font(name, size):
    if name not in _faces:
        _faces[name] = skia.Typeface.MakeFromFile(str(next(f for d in FONTS for f in d.glob(name + '.[ot]tf'))))
    f = skia.Font(_faces[name], size)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    f.setSubpixel(True)
    return f


def text_width(s, f, track=0.0):
    return sum(f.measureText(ch) + track for ch in s) - track if s else 0


def draw_text(c, s, x, y, f, paint, track=0.0):
    """从 x 开始画一行字，track 是字距（像素）。"""
    for ch in s:
        c.drawString(ch, x, y, f, paint)
        x += f.measureText(ch) + track
    return x


def parse_marked(text):
    """'IF A *FRIENDSHIP*' → [('IF', False), ('A', False), ('FRIENDSHIP', True)]"""
    out, on = [], False
    for tok in text.split():
        start = tok.startswith('*')
        end = tok.endswith('*')
        on = on or start
        out.append((tok.strip('*'), on))
        if end:
            on = False
    return out


def wrap(words, f, track, max_w, max_lines):
    """尽量均匀地分行；返回最窄的一种分法。"""
    sp = f.measureText(' ') + track

    def width(ws):
        return sum(text_width(w, f, track) for w, _ in ws) + sp * (len(ws) - 1)
    if max_lines == 1 or len(words) == 1 or width(words) <= max_w:
        return [words], width(words)
    cuts = [(max(width(words[:i]), width(words[i:])), i) for i in range(1, len(words))]
    w, i = min(cuts)
    return [words[:i], words[i:]], w


def grain(img, seed=7, amp=1.3):
    """暗部渐变加固定颗粒，防止出现色带。"""
    noise = np.random.default_rng(seed).normal(0, amp, img.shape[:2])[..., None]
    return np.clip(img + noise, 0, 255).astype(np.uint8)
