"""S08 的画笔：调色板、发光线条、全画面辉光。画的时候只画清楚的线，光晕最后一次性加上。"""
import math

import numpy as np
import skia

from ..scene_kit import glow as light_up
from ..scene_kit import LINEAR, box, col, dark, fill, light, line, noise, oval, poly, rr, smooth

SIN, COS = math.sin, math.cos
# tear 眼泪；main 主色，alt 第二色，warn 警示，good 点睛，dim 退后的线；bg 底色，wash 中间的一点环境光
LOOKS = {
    'flow': dict(main='#2C9BFF', alt='#8FE4FF', warn='#FF8A2A', good='#FFC93C', dim='#1F5FB8', bg='#01040C', wash='#06224A', tear='#8FE0FF', key='#FFC531', font='AlfaSlabOne-Regular', size=104),
    'signal': dict(main='#17C6FF', alt='#FFA31A', warn='#FF2B3F', good='#FFD84A', dim='#7F848F', bg='#040409', wash='#0C1030', tear='#8FE0FF', key='#FFB020', font='Montserrat-ExtraBold', size=108),
    'mesh': dict(main='#B77BFF', alt='#FF63C6', warn='#FF7A45', good='#62F2DC', dim='#6D50C4', bg='#07031A', wash='#2A0F5C', tear='#8FE0FF', key='#FF7FD0', font='BebasNeue-Regular', size=150),
    'circuit': dict(main='#FF3A3A', alt='#F4F6FF', warn='#FFC21A', good='#3BE3FF', dim='#9A2530', bg='#080103', wash='#3A060C', tear='#8FE0FF', key='#3BE3FF', font='Anton-Regular', size=126),
}
ME = {'style': 'flow'}


def style():
    return ME['style']


def ink(role):
    return role if role.startswith('#') else LOOKS[ME['style']][role]


def glow_line(c, path, role, w=6, a=1.0, core=.6):
    """一根霓虹管：外面是颜色，中间是发白的芯。"""
    h = ink(role)
    c.drawPath(path, line(h, w, a))
    if core:
        c.drawPath(path, line(light(h, .72), max(1.2, w * .38), a * core))


def seg(c, x0, y0, x1, y1, role, w=5, a=1.0, core=.6):
    glow_line(c, skia.Path().moveTo(x0, y0).lineTo(x1, y1), role, w, a, core)


def ring(c, x, y, r, role, w=5, a=1.0, core=.6, ry=None):
    glow_line(c, skia.Path().addOval(oval(x, y, r, ry or r)), role, w, a, core)


def dot(c, x, y, r, role, a=1.0):
    h = ink(role)
    c.drawCircle(x, y, r * 2.4, fill(h, a * .28)); c.drawCircle(x, y, r, fill(light(h, .55), a))


def spot(path, u):
    """路径上走到 u（0–1）处的点。"""
    m = skia.PathMeasure(path, False)
    q = m.getPosTan(m.getLength() * (u % 1))
    p = q[0] if isinstance(q, tuple) else q
    return p.x(), p.y()


# 只有亮的线发光，底色不参加，黑底才能一直是黑的
CUT = skia.ColorFilters.Matrix([1.25, 0, 0, 0, -.22, 0, 1.25, 0, 0, -.22, 0, 0, 1.25, 0, -.30, 0, 0, 0, 1, 0])


def bloom(px, img, W, H, k=1.0):
    """把亮的线糊开再加回像素数组 px，得到发光。窄的一层贴着线，宽的一层铺开。"""
    for q, sigma, a in ((3, 5, .75), (8, 9, .62)):
        w, h = W // q, H // q
        small = skia.Surface(w, h); d = small.getCanvas(); d.clear(skia.ColorBLACK)
        d.drawImageRect(img, skia.Rect(w, h), LINEAR, skia.Paint(ImageFilter=skia.ImageFilters.Blur(sigma, sigma), ColorFilter=CUT, Alphaf=min(1.0, a * k)))
        light_up.lift(px, small.makeImageSnapshot())


def folds(w=900, h=720, wave=46, seed=4):
    """脑回的纹路：把噪声滤成一个波长，等高线自然弯成大脑的沟。只有透明度，颜色用的时候再上。"""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.normal(0, 1, (h, w)))
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    r = np.hypot(fx, fy) * wave
    v = np.fft.ifft2(f * np.exp(-((r - 1) / .16) ** 2)).real
    v /= v.std()
    gy, gx = np.gradient(v)
    d = np.abs(v) / (np.hypot(gx, gy) + 1e-3)                    # 到等高线的距离，单位像素
    a = np.clip(3.4 - d, 0, 1)
    img = np.zeros((h, w, 4), np.uint8); img[..., 3] = (a * 255).astype(np.uint8); img[..., :3] = img[..., 3:]
    return skia.Image.fromarray(img.copy(), colorType=skia.kRGBA_8888_ColorType)


_folds = {}


def fold_image(wave=46):
    if wave not in _folds:
        _folds[wave] = folds(wave=wave)
    return _folds[wave]


def stamp(c, img, dst, role, a=1.0):
    p = skia.Paint(Alphaf=a, ColorFilter=skia.ColorFilters.Blend(col(ink(role)), skia.BlendMode.kSrcIn))
    c.drawImageRect(img, dst, LINEAR, p)
