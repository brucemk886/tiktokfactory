"""快速发光：小图放大后直接在像素数组上做饱和相加。结果和 skia 的 kPlus 一样，快很多。"""
import numpy as np
import skia

SMOOTH = skia.SamplingOptions(skia.FilterMode.kLinear)
_pool = {}


def canvas(W, H, use='main'):
    """(像素数组, 画布)。画布直接画在数组上；同一个 use 的数组每帧重复用，免得反复申请内存。"""
    if (W, H, use) not in _pool:
        a = np.zeros((H, W, 4), np.uint8)
        _pool[W, H, use] = a, skia.Surface(a, colorType=skia.kBGRA_8888_ColorType)
    return _pool[W, H, use]


def add(a, b):
    """a += b，超过 255 的停在 255。b 会被改写成 a 还剩的余量之内。"""
    room = canvas(a.shape[1], a.shape[0], 'room')[0]
    np.bitwise_not(a, out=room)
    np.minimum(room, b, out=room)
    np.add(a, room, out=a)


def lift(a, small):
    """把模糊好的小图放大到整幅，加到 a 上。"""
    H, W = a.shape[:2]
    up, s = canvas(W, H, 'up')
    c = s.getCanvas()
    c.clear(skia.ColorBLACK)
    c.drawImageRect(small, skia.Rect.MakeWH(W, H), SMOOTH)
    add(a, up)


def frame(a):
    return skia.Image.fromarray(a, colorType=skia.kBGRA_8888_ColorType, copy=True)
