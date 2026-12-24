"""心理学模板 S03 以后共用的底层：缓动、画笔、字体、字幕、骨架和镜头时间。这里没有 film.py，所以不是一套模板。"""
import math
from functools import lru_cache
import re
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import skia

from core import timing

SIZES = {'9:16': (1080, 1920), '16:9': (1920, 1080)}
ROOT = Path(__file__).resolve().parents[2]
_faces, _paints = {}, {}
LINEAR = skia.SamplingOptions(skia.FilterMode.kLinear)
RND = skia.Paint.kRound_Cap


# ---------- 数值 ----------
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def pop(u):
    """0→1，中途略超过 1。"""
    u = clamp(u)
    return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2


def lerp(a, b, k):
    return a + (b - a) * k


def ramp(t, at, dur=.25):
    """t 从 at 开始、用 dur 秒走完的缓动值。"""
    return ease((t - at) / dur) if at is not None else 0.0


def noise(i, seed=0):
    """固定的伪随机数 0–1。"""
    x = math.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return x - math.floor(x)


# ---------- 颜色和画笔 ----------
@lru_cache(4096)
def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def hexa(v):
    return '#' + ''.join(f'{max(0, min(255, round(x))):02X}' for x in v)


def mix(a, b, k):
    return hexa(p + (q - p) * k for p, q in zip(rgb(a), rgb(b)))


def dark(h, k):
    return mix(h, '#000000', k)


def light(h, k):
    return mix(h, '#FFFFFF', k)


@lru_cache(8192)
def col(h, a=1.0):
    r, g, b = rgb(h)
    return skia.Color(r, g, b, round(255 * clamp(a)))


def fill(h, a=1.0):
    return skia.Paint(AntiAlias=True, Color=col(h, a))


def line(h, w, a=1.0, cap=RND):
    return skia.Paint(AntiAlias=True, Color=col(h, a), Style=skia.Paint.kStroke_Style, StrokeWidth=w, StrokeCap=cap,
                      StrokeJoin=skia.Paint.kRound_Join)


def linear(p0, p1, stops):
    """stops: [(位置, 颜色, 透明度)]"""
    return skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear(
        [skia.Point(*p0), skia.Point(*p1)], [col(s[1], s[2] if len(s) > 2 else 1) for s in stops], [s[0] for s in stops]))


def radial(p, r, stops):
    return skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeRadial(
        skia.Point(*p), r, [col(s[1], s[2] if len(s) > 2 else 1) for s in stops], [s[0] for s in stops]))


def shadow(h='#000000', a=.3, dy=8, sigma=9, dx=0):
    return skia.Paint(ImageFilter=skia.ImageFilters.DropShadow(dx, dy, sigma, sigma, col(h, a)))


# ---------- 形状 ----------
def box(x0, y0, x1, y1):
    return skia.Rect.MakeLTRB(x0, y0, x1, y1)


def rr(x0, y0, x1, y1, r):
    return skia.RRect.MakeRectXY(box(x0, y0, x1, y1), r, r)


def oval(cx, cy, rx, ry):
    return box(cx - rx, cy - ry, cx + rx, cy + ry)


def poly(*pts, close=True):
    p = skia.Path().moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if close:
        p.close()
    return p


def smooth(pts, close=False):
    """穿过各点的圆滑曲线。"""
    n = len(pts)
    p = skia.Path().moveTo(*pts[0])
    for i in range(n if close else n - 1):
        a, b, c, d = (pts[(i + k) % n] if close else pts[max(0, min(n - 1, i + k))] for k in (-1, 0, 1, 2))
        p.cubicTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, *c)
    if close:
        p.close()
    return p


def trim(path, k, start=0.0):
    """只取路径的 start–k 段，用来做“画出来”的效果。"""
    out = skia.Path()
    m = skia.PathMeasure(path, False)
    m.getSegment(m.getLength() * start, m.getLength() * clamp(k), out, True)
    return out


def heart_path(s=1.0):
    h = skia.Path().moveTo(0, 46 * s)
    h.cubicTo(-22 * s, 26 * s, -52 * s, 8 * s, -50 * s, -16 * s).cubicTo(-48 * s, -42 * s, -14 * s, -46 * s, 0, -20 * s)
    h.cubicTo(14 * s, -46 * s, 48 * s, -42 * s, 50 * s, -16 * s).cubicTo(52 * s, 8 * s, 22 * s, 26 * s, 0, 46 * s)
    h.close()
    return h


# ---------- 文字 ----------
def face(name, folder=None):
    """字体按文件名找：先找模板自己的 fonts/，再找公共 fonts/。"""
    if name not in _faces:
        places = [folder] if folder else []
        places += [ROOT / 'fonts', *sorted((ROOT / 'templates').glob('*/fonts'))]
        found = next((f for d in places for f in Path(d).glob(name + '.[ot]tf')), None)
        if not found:
            raise ValueError(f'font {name} is missing')
        _faces[name] = skia.Typeface.MakeFromFile(str(found))
    return _faces[name]


def font(name, size):
    f = skia.Font(face(name), size)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    f.setSubpixel(True)
    return f


MIRROR = [False]


def text(c, s, x, y, f, paint, align='center', track=0.0):
    """画一行字，返回宽度。y 是基线。"""
    w = f.measureText(s) + track * max(0, len(s) - 1)
    x -= {'left': 0, 'center': w / 2, 'right': w}[align]
    if MIRROR[0]:                                    # 画面左右对调时，字原地翻回来
        c.save(); c.translate(2 * x + w, 0); c.scale(-1, 1)
    if track:
        for ch in s:
            c.drawString(ch, x, y, f, paint)
            x += f.measureText(ch) + track
    else:
        c.drawString(s, x, y, f, paint)
    if MIRROR[0]:
        c.restore()
    return w


def fit(name, size, s, width):
    f = font(name, size)
    w = f.measureText(s)
    if w > width:
        f.setSize(size * width / w)
    return f


# ---------- 镜头 ----------
def phrases_of(spoken, stress, limit, chars):
    """字幕短句：遇到标点、停顿、词数或长度上限就断开。"""
    left = [timing.plain(s) for s in stress]
    out, cur = [], []
    for w in spoken:
        if cur and (len(cur) >= limit or sum(len(x['text']) + 1 for x in cur) + len(w['text']) > chars or w['start'] - cur[-1]['end'] > .45):
            out.append(cur)
            cur = []
        cur.append(dict(w, hot=timing.plain(w['text']) in left))
        if w['stop']:
            out.append(cur)
            cur = []
    return out + ([cur] if cur else [])


def load(script, words, duration, limit=3, chars=18):
    """分镜 → 镜头列表和字幕列表，所有时刻都已换成秒。"""
    shots, captions = [], []
    data = script['shots']
    for i, (d, (spoken, start, end)) in enumerate(zip(data, timing.split(data, words, duration)), 1):
        body = {k: v for k, v in d.items() if k not in ('say', 'lead', 'stress')}
        written = [w for w in d['say'].split() if timing.plain(w)]
        spoken = [dict(w, text=x) for w, x in zip(spoken, written)]
        s = SimpleNamespace(**timing.resolve(body, spoken, start, end, f'shot {i}'))
        s.index, s.start, s.end, s.spoken, s.where = i - 1, start, end, spoken, f'shot {i}'
        shots.append(s)
        captions += phrases_of(spoken, d.get('stress', []), script.get('captionWords', limit), chars)
    groups = [SimpleNamespace(start=g[0]['start'], words=g) for g in captions]
    for a, b in zip(groups, groups[1:]):
        a.end = min(b.start, a.words[-1]['end'] + .9)
    if groups:
        groups[-1].end = duration + 1
    return shots, groups


class Caption:
    """短句字幕。mode: 'word' 正在说的词高亮；'hot' 重点词高亮。
    plate 整条底板色，mark 高亮词的底色，ink 高亮词的字色。"""

    def __init__(self, groups, W, y, size, name, color='#FFFFFF', width=.86, lines=2, upper=True, mode='word', ink='#FFD23F', mark=None,
                 plate=None, stroke=None, stroke_w=0, dim=1.0, gap=1.16, radius=14, drop=None, tilt=0, align='center', x=.5):
        self.__dict__.update(locals())
        del self.__dict__['self']
        self.cache = {}

    def _layout(self, g):
        key = g.start
        if key in self.cache:
            return self.cache[key]
        size = self.size
        ws = [re.sub(r'[.,;:]+$', '', w['text']) for w in g.words]
        ws = [w.upper() if self.upper else w for w in ws]
        f = font(self.name, size)
        limit = self.W * self.width

        def width(a):
            return sum(f.measureText(w) for w in a) + f.measureText(' ') * 1.15 * (len(a) - 1)
        rows = [list(range(len(ws)))]
        if self.lines > 1 and len(ws) > 1 and width(ws) > limit:
            cut = min(range(1, len(ws)), key=lambda i: max(width(ws[:i]), width(ws[i:])))
            rows = [list(range(cut)), list(range(cut, len(ws)))]
        widest = max(width([ws[i] for i in r]) for r in rows)
        if widest > limit:
            size *= limit / widest
            f.setSize(size)
        out, plates = [], []
        for n, r in enumerate(rows):
            total = width([ws[i] for i in r])
            x = self.W * self.x - {'center': total / 2, 'left': 0}[self.align]
            y = self.y + (n - (len(rows) - 1) / 2) * size * self.gap + size * .35
            plates.append((x, y, total))
            for i in r:
                w = f.measureText(ws[i])
                out.append((ws[i], x, y, w, i))
                x += w + f.measureText(' ') * 1.15
        self.cache[key] = (f, size, out, plates)
        return self.cache[key]

    def draw(self, c, t):
        g = next((g for g in self.groups if g.start <= t < g.end), None)
        if not g:
            return
        f, size, items, plates = self._layout(g)
        k = ease((t - g.start) / .1)
        cx, cy = self.W * self.x, self.y
        c.save()
        c.translate(cx, cy)
        c.scale(.94 + .06 * k, .94 + .06 * k)
        c.rotate(self.tilt)
        c.translate(-cx, -cy)
        if self.plate:
            for x, y, w in plates:
                c.drawRRect(rr(x - size * .32, y - size * .92, x + w + size * .32, y + size * .30, self.radius), fill(self.plate))
        now = max((i for i, w in enumerate(g.words) if w['start'] <= t), default=0)
        if self.drop:
            c.saveLayer(None, self.drop)
        for s, x, y, w, i in items:
            on = i == now if self.mode == 'word' else g.words[i]['hot']
            a = 1.0 if g.words[i]['start'] <= t + .02 else self.dim
            if on and self.mark:
                c.drawRRect(rr(x - size * .14, y - size * .86, x + w + size * .14, y + size * .20, self.radius * .7), fill(self.mark, a))
            if self.stroke:
                c.drawString(s, x, y, f, line(self.stroke, self.stroke_w, a))
            c.drawString(s, x, y, f, fill(self.ink if on else self.color, a))
        if self.drop:
            c.restore()
        c.restore()


# ---------- 骨架 ----------
# 角度：0 竖直向下，正数朝画面右侧；肘和膝叠加在上一段上。
# ikL/ikR 是 1 时，手直接伸到头部附近的 (tx, ty)（单位是头的半径），不看肩肘角度。
REST = dict(lean=0, head=0, shL=-12, elL=5, shR=12, elR=-5, hipL=-5, knL=0, hipR=5, knR=0, lift=0, roll=0, ikL=0, ikR=0, txL=0, tyL=0, txR=0, tyR=0)
POSES = {
    'stand': {}, 'hips': dict(shL=-52, elL=100, shR=52, elR=-100), 'cross': dict(shL=-20, elL=105, shR=20, elR=-105),
    'up': dict(shL=-152, elL=-12, shR=152, elR=12), 'cheer': dict(shL=-140, elL=-30, shR=140, elR=30, hipL=-10, hipR=10, lift=.03),
    'shrug': dict(shL=-40, elL=-62, shR=40, elR=62, head=5), 'reach': dict(shR=86, elR=4, lean=5, shL=-20),
    'point': dict(shR=95, elR=2, shL=-14), 'stop': dict(shR=78, elR=40, shL=-10, lean=-4),
    'wave': dict(shR=140, elR=28), 'think': dict(ikR=1, txR=.7, tyR=1.25, shL=30, elL=70, head=-5),
    'heads': dict(ikL=1, ikR=1, txL=-1.15, tyL=.1, txR=1.15, tyR=.1, head=6, lean=3), 'facepalm': dict(ikR=1, txR=.7, tyR=.1, head=16, lean=6),
    'slump': dict(lean=13, head=26, shL=-6, elL=6, shR=2, elR=6, hipL=-3, knL=-6, hipR=8, knR=-10),
    'bow': dict(lean=48, head=30, shL=42, elL=-4, shR=52, elR=-4, hipL=-2, knL=-8, hipR=12, knR=-14),
    'sit': dict(hipL=80, knL=-82, hipR=90, knR=-88, shL=30, elL=30, shR=42, elR=26, lean=2),
    'sitslump': dict(hipL=80, knL=-82, hipR=92, knR=-90, shL=-2, elL=14, shR=6, elR=16, lean=30, head=34),
    'sitheads': dict(hipL=80, knL=-82, hipR=92, knR=-90, ikL=1, ikR=1, txL=-.5, tyL=-.5, txR=1.0, tyR=.3, lean=36, head=22),
    'sitback': dict(hipL=80, knL=-82, hipR=90, knR=-88, shL=22, elL=20, shR=34, elR=16, lean=-12, head=-6),
    'sitfront': dict(hipL=-34, knL=30, hipR=34, knR=-30, shL=-30, elL=44, shR=30, elR=-44),
    'kneel': dict(hipL=78, knL=-80, hipR=-4, knR=-88, shL=-20, elL=8, shR=24, elR=-4, lean=4),
    'shield': dict(hipL=80, knL=-84, hipR=-2, knR=-86, shL=-138, elL=-24, shR=142, elR=24, lean=6, head=12),
    'lotus': dict(hipL=-72, knL=132, hipR=72, knR=-132, shL=-34, elL=22, shR=34, elR=-22),
    'hug': dict(shR=62, elR=34, shL=46, elL=42, lean=7, head=6), 'selfhug': dict(ikL=1, ikR=1, txL=1.5, tyL=2.7, txR=-1.5, tyR=3.0, head=10, lean=3), 'hold': dict(shR=44, elR=52, shL=10, elL=70),
    'phone': dict(shR=26, elR=92, shL=10, elL=70, head=16), 'give': dict(shR=62, elR=18, shL=24, elL=50, lean=4),
    'carry': dict(shL=-150, elL=34, shR=150, elR=-34, hipL=-9, knL=6, hipR=9, knR=-6, head=8),
    'push': dict(shR=82, elR=12, shL=70, elL=16, lean=18, hipL=-24, knL=-4, hipR=20, knR=-14),
    'lie': dict(roll=-90, hipL=0, hipR=4, shL=6, elL=4, shR=14, elR=6), 'fall': dict(roll=-28, shL=-120, elL=-20, shR=110, elR=30, hipL=20, knL=-40, hipR=50, knR=-60),
    'hooray': dict(shL=-116, elL=-24, shR=116, elR=24), 'hello': dict(shR=108, elR=38), 'oh': dict(ikL=1, ikR=1, txL=-1.12, tyL=.45, txR=1.12, tyR=.45, head=3),
    'kneel_up': dict(hipL=78, knL=-80, hipR=-4, knR=-88, shL=-14, elL=20, shR=150, elR=10, lean=2, head=6),
    'sitfront2': dict(hipL=80, knL=-82, hipR=90, knR=-88, shL=26, elL=52, shR=38, elR=48, lean=20, head=22), 'think2': dict(hipL=-72, knL=132, hipR=72, knR=-132, ikR=1, txR=.7, tyR=1.25, shL=-20, elL=60, head=8, lean=4),
    'shield2': dict(shL=70, elL=60, shR=84, elR=56, lean=4, hipL=-12, hipR=14, knR=-8), 'cradle': dict(shL=14, elL=84, shR=-14, elR=-84, head=12, lean=2),
    'haul': dict(lean=36, head=12, shL=58, elL=70, shR=70, elR=66, hipL=-18, knL=-10, hipR=34, knR=-42), 'aim': dict(ikR=1, ikL=1, txR=3.0, tyR=.35, txL=1.9, tyL=.45, head=-20, lean=-4),
    'point_up': dict(shR=165, elR=6, shL=-14), 'ear': dict(ikR=1, txR=1.1, tyR=.1, lean=8, head=8), 'arms_out': dict(shL=-82, elL=-6, shR=82, elR=6),
}
WALKS = {'walk': (26, 20, .50), 'run': (40, 48, .34), 'trudge': (15, 8, .74)}


def pose_at(name, t, seed=0.0):
    """一个姿势此刻的角度；走路是循环，其余只有轻微呼吸。"""
    p = dict(REST)
    if name in WALKS:
        leg, arm, beat = WALKS[name]
        s = math.sin(t / beat * math.pi)
        q = math.cos(t / beat * math.pi)
        p.update(hipL=leg * s, hipR=-leg * s, knL=-max(0, q) * leg * 1.5 - 4, knR=-max(0, -q) * leg * 1.5 - 4,
                 shL=-arm * s, shR=arm * s, elL=14 if name != 'run' else 80, elR=14 if name != 'run' else 80,
                 lean=5 if name == 'walk' else 14 if name == 'run' else 12, head=0 if name != 'trudge' else 22)
        return p
    if name not in POSES:
        raise ValueError(f'unknown pose {name}')
    p.update(POSES[name])
    b = math.sin(t * 2 + seed * 5)
    p['lean'] += .7 * b
    p['head'] += 1.2 * math.sin(t * 1.4 + seed * 3)
    for k in ('shL', 'shR'):
        p[k] += 1.4 * b
    if name in ('wave', 'hello'):
        p['elR'] += 15 * math.sin(t * 9 + seed)
    if name in ('hooray', 'cheer'):
        k = abs(math.sin(t * 5.2 + seed))
        p['lift'] += .022 * k
        p['shL'] -= 9 * k
        p['shR'] += 9 * k
    return p


def blend(a, b, k):
    return {n: lerp(a[n], b[n], k) for n in a}


def solve(p, B):
    """骨架 → 关节坐标。B 是身体尺寸：torso neck headr uarm farm thigh shin shw hipw。原点在两脚之间的地面。"""
    def seg(o, ang, n):
        r = math.radians(ang)
        return o[0] + math.sin(r) * n, o[1] + math.cos(r) * n
    hip = (0.0, 0.0)
    up = 180 - p['lean']
    chest = seg(hip, up, B['torso'])
    nx, ny = math.cos(math.radians(p['lean'])), math.sin(math.radians(p['lean']))
    j = dict(hip=hip, chest=chest)
    j['neck'] = seg(chest, up - p['head'] * .4, B['neck'])
    j['head'] = seg(j['neck'], up - p['head'], B['headr'])
    for s, side in ((-1, 'L'), (1, 'R')):
        j['sh' + side] = (chest[0] + s * B['shw'] * nx, chest[1] + s * B['shw'] * ny + B['torso'] * .06)
        a = p['sh' + side] + p['lean'] * .35
        j['el' + side] = seg(j['sh' + side], a, B['uarm'])
        j['ha' + side] = seg(j['el' + side], a + p['el' + side], B['farm'])
        w = p['ik' + side]
        if w > 0:
            q, o, u, f = math.radians(p['lean'] + p['head']), j['sh' + side], B['uarm'], B['farm']
            tx, ty = p['tx' + side] * B['headr'], p['ty' + side] * B['headr']
            hx, hy = j['head'][0] + tx * math.cos(q) - ty * math.sin(q) - o[0], j['head'][1] + tx * math.sin(q) + ty * math.cos(q) - o[1]
            d = clamp(math.hypot(hx, hy), abs(u - f) + 1, u + f - 1)
            base, bend = math.atan2(hy, hx), math.acos(clamp((u * u + d * d - f * f) / (2 * u * d), -1, 1))
            elbow = max(((o[0] + math.cos(base + b) * u, o[1] + math.sin(base + b) * u) for b in (bend, -bend)), key=lambda e: e[1] + s * e[0] * .6)
            hand = (o[0] + math.cos(base) * d, o[1] + math.sin(base) * d)
            j['el' + side] = tuple(lerp(m, n, w) for m, n in zip(j['el' + side], elbow))
            j['ha' + side] = tuple(lerp(m, n, w) for m, n in zip(j['ha' + side], hand))
        j['hp' + side] = (hip[0] + s * B['hipw'], hip[1])
        j['kn' + side] = seg(j['hp' + side], p['hip' + side], B['thigh'])
        j['ft' + side] = seg(j['kn' + side], p['hip' + side] + p['kn' + side], B['shin'])
    j['tilt'] = p['lean'] + p['head']
    roll = p['roll']
    if roll:
        r = math.radians(roll)
        cs, sn = math.cos(r), math.sin(r)
        j = {k: ((v[0] * cs - v[1] * sn, v[0] * sn + v[1] * cs) if isinstance(v, tuple) else v) for k, v in j.items()}
        j['tilt'] += roll
    low = max(v[1] for k, v in j.items() if k in ('ftL', 'ftR', 'knL', 'knR', 'hip')) + B.get('foot', 0)
    if abs(roll) > 60:
        low = max(v[1] for v in j.values() if isinstance(v, tuple)) + B['headr'] * .9
    low += p['lift'] * B['torso'] * 4
    return {k: ((v[0], v[1] - low) if isinstance(v, tuple) else v) for k, v in j.items()}


class Actor:
    """分镜里的一个人物：place/x 位置，at 出场，out 离场，pose 姿势，face 表情，turn 朝向（1 右，-1 左），
    do:[{at, pose, face, turn, go 走到, for 用时}]。"""

    def __init__(self, data, places, start, index=0):
        self.data, self.id = data, data.get('id', 'a')
        self.seed = sum(map(ord, self.id)) % 97 / 9.7 + index
        self.at, self.out = data.get('at', start), data.get('out')
        self.places = places
        self.steps = [dict(at=-9, pose=data.get('pose', 'stand'), face=data.get('face', 'calm'), turn=data.get('turn', 1))]
        self.moves = []
        x = self.x_of(data)
        self.x0 = x
        for d in sorted(data.get('do', []), key=lambda d: d['at']):
            self.steps.append({**self.steps[-1], **{k: v for k, v in d.items() if k in ('at', 'pose', 'face', 'turn')}, 'for': d.get('for', .26)})
            if 'go' in d:
                self.moves.append((d['at'], d.get('for', .8), self.x_of({'place': d['go']} if isinstance(d['go'], str) else {'x': d['go']}), d.get('gait', 'walk')))
        for s in self.steps:
            if s['pose'] not in POSES and s['pose'] not in WALKS:
                raise ValueError(f'unknown pose {s["pose"]}')

    def x_of(self, d):
        if 'x' in d:
            return d['x']
        if d.get('place', 'center') not in self.places:
            raise ValueError(f'unknown place {d.get("place")}')
        return self.places[d.get('place', 'center')]

    def state(self, t):
        """(姿势, x, 表情, 朝向, 出场进度 0–1, 离场进度 0–1)；没出场返回 None。"""
        if t < self.at or (self.out is not None and t > self.out + .4):
            return None
        i = max(n for n, s in enumerate(self.steps) if s['at'] <= t)
        s = self.steps[i]
        p = pose_at(s['pose'], t, self.seed)
        if i:
            k = ease((t - s['at']) / s['for'] if 'go' not in s else 1)
            if k < 1:
                p = blend(pose_at(self.steps[i - 1]['pose'], t, self.seed), p, k)
        x = self.x0
        for at, dur, to, gait in self.moves:
            u = (t - at) / dur
            if 0 < u < 1 and gait:
                w = clamp(min(u, 1 - u) * dur / .15)
                p = blend(p, pose_at(gait, t - at, self.seed), w)
            x = lerp(x, to, ease(u))
        return SimpleNamespace(p=p, x=x, face=s['face'], turn=s['turn'], enter=clamp((t - self.at) / .22), leave=ramp(t, self.out, .35), t=t)

    def blink(self, t):
        u = (t + self.seed * 1.7) % 3.6
        return 1 - math.sin(u / .15 * math.pi) * .95 if u < .15 else 1.0


# ---------- 影片 ----------
class Film:
    """模板继承它，实现 setup()、draw(c, shot, t)，需要时改 transition()。"""
    LIMIT, CHARS, FADE = 3, 18, .18

    def __init__(self, script, words, duration, ratio):
        self.W, self.H = SIZES[ratio]
        self.layout = SimpleNamespace(width=self.W, height=self.H)
        self.wide = self.W > self.H
        self.script, self.duration = script, duration
        self.shots, self.groups = load(script, words, duration, self.LIMIT, self.CHARS)
        self.cache = {}
        self.setup()

    def cached(self, key, w, h, paint):
        """静止的层只画一次。"""
        if key not in self.cache:
            s = skia.Surface(int(w), int(h))
            with s as c:
                paint(c)
            self.cache[key] = s.makeImageSnapshot()
        return self.cache[key]

    def actors(self, shot, places, key='actors'):
        if not hasattr(shot, '_' + key):
            try:
                setattr(shot, '_' + key, [Actor(a, places, shot.start, i) for i, a in enumerate(getattr(shot, key, []))])
            except ValueError as e:
                raise ValueError(f'{shot.where}: {e}') from None
        return getattr(shot, '_' + key)

    def transition(self, c, before, shot, t, k):
        """默认叠化。k 从 0 到 1。"""
        self.draw(c, before, t)
        c.saveLayerAlpha(None, round(255 * ease(k)))
        self.draw(c, shot, t)
        c.restore()

    def overlay(self, c, t):
        pass

    def at(self, t):
        t += 1e-4
        n = max(i for i, s in enumerate(self.shots) if s.start <= t)
        shot = self.shots[n]
        fade = getattr(shot, 'fade', self.FADE)
        surface = skia.Surface(self.W, self.H)
        c = surface.getCanvas()
        if n and t < shot.start + fade:
            self.transition(c, self.shots[n - 1], shot, t, (t - shot.start) / fade)
        else:
            self.draw(c, shot, t)
        self.overlay(c, t)
        return surface.makeImageSnapshot()


def grain_image(W, H, amount=16, seed=3):
    """固定的颗粒纹理，叠在画面上显得像印刷品，也避免色带。"""
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, (H, W))
    a = np.clip(np.abs(n) * amount * .5, 0, amount * 2).astype(np.uint8)
    img = np.zeros((H, W, 4), np.uint8)
    img[..., :3] = np.where(n > 0, a, 0)[..., None]
    img[..., 3] = a
    return skia.Image.fromarray(img.copy(), colorType=skia.kRGBA_8888_ColorType)


class Track:
    """任意属性的关键帧。data 里的初始值加上 do:[{at, for, 属性…}]：数字平滑过渡，其他值到点切换。"""

    def __init__(self, data, start, **defaults):
        self.data = data
        self.at_, self.out = data.get('at', start), data.get('out')
        self.base = {**defaults, **{k: v for k, v in data.items() if k not in ('do', 'at', 'out')}}
        self.steps = sorted(data.get('do', []), key=lambda d: d['at'])
        self.seed = sum(map(ord, str(data.get('id', data.get('icon', data.get('kind', 'a')))))) % 97 / 9.7

    def state(self, t, enter=.3, leave=.3):
        """没出场返回 None；否则返回各属性，另有 enter、leave（0–1）、u（出现后的秒数）、t。"""
        if t < self.at_ or (self.out is not None and t > self.out + leave):
            return None
        s = dict(self.base)
        for d in self.steps:
            if t < d['at']:
                break
            k = ease((t - d['at']) / d.get('for', .45))
            for n, v in d.items():
                if n in ('at', 'for'):
                    continue
                s[n] = lerp(s[n], v, k) if isinstance(v, (int, float)) and isinstance(s.get(n), (int, float)) else v
            s['since'] = t - d['at']
        s.update(enter=clamp((t - self.at_) / enter), leave=ramp(t, self.out, leave), u=t - self.at_, t=t, seed=self.seed)
        return SimpleNamespace(**s)

    def blink(self, t):
        u = (t + self.seed * 1.7) % 3.4
        return 1 - math.sin(u / .16 * math.pi) * .95 if u < .16 else 1.0
