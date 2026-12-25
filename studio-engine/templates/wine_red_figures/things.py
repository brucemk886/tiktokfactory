"""S21 的细线道具。每个函数 f(k, s, t)：k 是画笔盒（画布、颜色、字体），s 是当前属性。原点在道具中心，room 和 bars 的原点在地面。
没轮到的用 k.dim，正在说的用 k.fg；hot 是第几行、第几格亮起来（从 1 数，0 是都不亮）。"""
import math

import skia

from ..scene_kit import clamp, ease, fill, fit, font, heart_path, line, linear, oval, poly, rr, smooth, text
from ..scene_kit.icons import ICONS

SIN = math.sin


class Kit:
    def __init__(self, c, look, W=5):
        self.c, self.fg, self.dim, self.bg, self.W, self.panel = c, look['fg'], look['dim'], look['bg'], W, look['panel']

    def pen(self, h=None, a=1.0, w=None): return line(h or self.fg, w or self.W, a)

    def icon(self, name, x, y, size, h=None, t=0.0, a=1.0, w=None):
        c = self.c; z = size / 100; h = h or self.fg; c.save(); c.translate(x, y); c.scale(z, z); ICONS[name](c, line(h, (w or self.W) / z, a), fill(h, a), t); c.restore()

    def say(self, s, x, y, size, h=None, a=1.0, align='center', track=0.0, width=0):
        f = fit('Montserrat-ExtraBold', size, s, width) if width else font('Montserrat-ExtraBold', size); text(self.c, s, x, y + f.getSize() * .36, f, fill(h or self.fg, a), align, track)

    def panel_(self, x0, y0, x1, y1, r=26, h=None, solid=False):
        q = rr(x0, y0, x1, y1, r); self.c.drawRRect(q, fill(self.fg if solid else self.panel, 1 if solid else .92)); self.c.drawRRect(q, self.pen(h))


def shown(s, i, step=.13):
    """第 i 行出现了多少：道具里的内容一项一项冒出来。"""
    return ease((s.u - .08 - i * step) / .22)


def heart(k, s, t):
    c = k.c; z = 2.5 * (1 + .07 * max(0, SIN(t * 5.4)) ** 3); b = s.crack; c.scale(z, z)
    if b < .02:
        c.drawPath(heart_path(1.1), fill(k.fg)); return
    zig = [(2, -34), (-11, -14), (9, 4), (-6, 22), (0, 52)]
    for q in (-1, 1):
        c.save(); c.translate(q * 13 * b, 5 * b); c.rotate(q * 13 * b); side = skia.Path().moveTo(q * 80, -80).lineTo(2, -80)
        for p in zig: side.lineTo(*p)
        side.lineTo(q * 80, 80).close(); c.clipPath(side, True); c.drawPath(heart_path(1.1), fill(k.dim)); c.restore()


def icon(k, s, t):
    if s.name not in ICONS: raise ValueError(f'unknown icon {s.name}')
    if s.ring: k.c.drawCircle(0, 0, 120, fill(k.panel, .9)); k.c.drawCircle(0, 0, 120, k.pen())
    k.icon(s.name, 0, 0, 150 if s.ring else 230, t=t, w=s.bold)
    if s.label: k.say(s.label, 0, 170, 40, track=3)


def checklist(k, s, t):
    n = len(s.rows); h = 108 * n + (100 if s.title else 34); y = -h / 2; k.panel_(-290, y, 290, y + h); y += 17
    if s.title: k.say(s.title, 0, y + 44, 44, track=4, width=500); y += 74
    for i, r in enumerate(s.rows):
        a = shown(s, i); yy = y + 54 + i * 108; on = i + 1 <= round(s.done); hot = round(s.hot) == i + 1
        if hot: k.c.drawRRect(rr(-268, yy - 47, 268, yy + 47, 18), fill(k.fg, a))
        col = k.bg if hot else k.fg if on or not s.hot else k.dim; k.c.drawRRect(rr(-242, yy - 29, -184, yy + 29, 10), k.pen(col, a))
        if on: k.icon(s.mark, -213, yy, 46, col, a=a, w=7)
        k.say(r, -156, yy, 42, col, a, 'left', 1, 400)


def phone(k, s, t):
    c = k.c; c.drawRRect(rr(-235, -420, 235, 420, 54), fill(k.panel, .95)); c.drawRRect(rr(-235, -420, 235, 420, 54), k.pen(w=7)); c.drawRRect(rr(-50, -396, 50, -380, 8), fill(k.dim, .8)); v = s.view
    if v == 'grid':
        k.icon('person', -160, -310, 74); c.drawRRect(rr(-100, -330, 90, -312, 9), fill(k.fg)); c.drawRRect(rr(-100, -298, 20, -284, 7), fill(k.dim)); names = list(s.icons) or ['camera', 'music', 'heart', 'star', 'globe', 'house', 'gift', 'cat', 'eye']
        for i in range(9):
            x, y = -138 + i % 3 * 138, -160 + i // 3 * 180; a = shown(s, i, .05); hot = round(s.hot) == i + 1; q = rr(x - 62, y - 80, x + 62, y + 80, 12); c.drawRRect(q, fill(k.fg, a) if hot else k.pen(k.dim, a)); k.icon(names[i % len(names)], x, y, 76, k.bg if hot else k.fg, t, a)
    elif v in ('chat', 'typing'):
        k.say(s.title or 'YOU', 0, -328, 36, track=3); c.drawLine(-235, -290, 235, -290, k.pen(k.dim, w=3)); y = -230
        for i, r in enumerate(s.rows):
            me = r.startswith('>'); r = r.lstrip('>').strip(); a = shown(s, i, .24); w = min(360, font('Montserrat-ExtraBold', 42).measureText(r) + 56); x0 = 212 - w if me else -212
            c.save(); c.translate(0, 26 * (1 - a)); c.drawRRect(rr(x0, y, x0 + w, y + 78, 30), fill(k.fg, a) if me else fill(k.panel, a)); c.drawRRect(rr(x0, y, x0 + w, y + 78, 30), k.pen(a=a, w=4)); k.say(r, x0 + w / 2, y + 39, 42, k.bg if me else k.fg, a, width=w - 44); c.restore(); y += 104
        if v == 'typing':
            c.drawRRect(rr(-212, y, -70, y + 74, 32), k.pen())
            for i in range(3): c.drawCircle(-178 + i * 36, y + 37 - 9 * max(0, SIN(t * 7 - i)), 8, fill(k.fg))
    elif v == 'call':
        c.drawCircle(0, -130, 100, k.pen()); k.icon('person', 0, -136, 130)
        for i in range(2): q = (t * .8 + i / 2) % 1; c.drawCircle(0, -130, 100 + 90 * q, k.pen(a=.6 * (1 - q), w=4))
        k.say(s.title or 'CALLING', 0, 50, 44, track=3, width=400); c.drawCircle(-100, 270, 54, k.pen(k.dim)); k.icon('cross', -100, 270, 50, k.dim); c.drawCircle(100, 270, 54, fill(k.fg)); k.icon('phone', 100, 270, 56, k.bg)
    else:                                                        # post：一张照片加三个按钮
        k.icon(s.name, -20, -70, 270, t=t, w=8); [k.icon(n, 180, 40 + i * 84, 52, k.fg if round(s.hot) == i + 1 else k.dim, t) for i, n in enumerate(('heart', 'star', 'plane'))]
        c.drawRRect(rr(-200, 320, 40, 338, 9), fill(k.fg)); c.drawRRect(rr(-200, 354, -40, 368, 7), fill(k.dim))


def rows(k, s, t):
    """一列名字条，hot 那一条变成实心白。"""
    n = len(s.rows); y = -(n - 1) * 62
    for i, r in enumerate(s.rows):
        a = shown(s, i); hot = round(s.hot) == i + 1; g = 24 if hot else 0; yy = y + i * 124; q = rr(-270 - g, yy - 48, 270 + g, yy + 48, 20); k.c.drawRRect(q, fill(k.fg if hot else k.panel, a)); k.c.drawRRect(q, k.pen(k.fg if hot else k.dim, a)); h = k.bg if hot else k.fg
        k.icon(s.name, -210, yy, 54, h, t, a); k.say(r, -160, yy, 42, h, a, 'left', 1, 330)
        if hot and s.mark: k.icon(s.mark, 226, yy, 52, h, t, a)


def notes(k, s, t):
    """几张歪着的白纸条，一张一张贴上来。"""
    spots = [(-225, -110, -7), (215, -150, 4), (-205, 70, 5), (225, 40, -5), (0, -260, 2), (0, 190, -3)]
    for i, r in enumerate(s.rows[:6]):
        a = shown(s, i, .3); x, y, g = spots[i]; f = font('Montserrat-ExtraBold', 42); w = min(400, f.measureText(r) + 60); k.c.save(); k.c.translate(x, y + 5 * SIN(t * 1.7 + i)); k.c.rotate(g); z = 1.5 - .5 * a; k.c.scale(z, z); k.c.drawRRect(rr(-w / 2, -44, w / 2, 44, 8), fill(k.fg, a)); k.say(r, 0, 0, 42, k.bg, a, width=w - 40); k.c.restore()


def bubble(k, s, t):
    c = k.c; wide = 0
    if s.text: wide = min(560, font('Montserrat-ExtraBold', 50).measureText(s.text) + 90)
    else: wide = 150 * max(1, len(s.icons)) + 60
    h = 74 if s.text else 104; q = rr(-wide / 2, -h, wide / 2, h, 54); tail = poly((s.side * -20, h - 6), (s.side * -76, h + 62), (s.side * -84, h - 8))
    for p in (k.pen(w=11), ): c.drawRRect(q, p); c.drawPath(tail, p)
    c.drawPath(tail, fill(k.panel)); c.drawRRect(q, fill(k.panel))
    if s.solid: c.drawRRect(q, fill(k.fg)); c.drawPath(tail, fill(k.fg))
    h_ = k.bg if s.solid else k.fg
    if s.text: k.say(s.text, 0, 0, 50, h_, 1, width=wide - 70)
    for i, n in enumerate(s.icons if not s.text else []): a = shown(s, i, .22); k.icon(n, -(len(s.icons) - 1) * 75 + i * 150, 0, 116, h_, t, a, 6)


def card(k, s, t):
    k.panel_(-190, -210, 190, 210, 24); k.icon(s.name, 0, -34 if s.text else 0, 230, t=t, w=7)
    if s.text: k.say(s.text, 0, 154, 42, track=3, width=330)


def room(k, s, t):
    c = k.c; w = s.width / 2; c.drawPath(skia.Path().moveTo(-w, 0).lineTo(-w, -640).lineTo(w, -640).lineTo(w, 0), k.pen(k.dim, w=4)); x, y = s.windowX, -450; c.drawRect(skia.Rect.MakeLTRB(x - 90, y - 90, x + 90, y + 90), k.pen(k.dim, w=4)); c.drawLine(x, y - 90, x, y + 90, k.pen(k.dim, w=4)); c.drawLine(x - 90, y, x + 90, y, k.pen(k.dim, w=4))
    if s.night: k.icon('moon', x + 40, y - 42, 50, k.fg, t)
    if s.sofa: sofa(k, s, t)


def sofa(k, s, t):
    c = k.c; w = s.sofa * 170
    for q, p in ((rr(-w, -260, w, -40, 44), 1), (rr(-w - 46, -170, -w + 24, -14, 30), 1), (rr(w - 24, -170, w + 46, -14, 30), 1), (rr(-w + 24, -110, w - 24, -14, 20), 1)): c.drawRRect(q, fill(k.panel)); c.drawRRect(q, k.pen(k.dim, w=4))


def bench(k, s, t):
    c = k.c; w = s.width / 2; c.drawRRect(rr(-w, -104, w, -80, 10), fill(k.panel)); c.drawRRect(rr(-w, -104, w, -80, 10), k.pen())
    for x in (-w + 50, w - 50): c.drawLine(x, -80, x, 0, k.pen())


def screen(k, s, t):
    c = k.c; k.panel_(-230, -140, 230, 140, 20); k.icon(s.name, 0, 0, 170, t=t, w=7)
    if s.pole: c.drawLine(0, 140, 0, s.pole, k.pen(k.dim, w=4)); c.drawLine(-70, s.pole, 70, s.pole, k.pen(k.dim, w=4))


def dots(k, s, t):
    """两点之间一串虚线，慢慢往前跑：视线、联系。"""
    n = math.hypot(s.dx, s.dy); g = ease(s.enter) * n; p = k.pen(w=8); p.setPathEffect(skia.DashPathEffect.Make([1, 24], -t * 40)); m = g / max(1, n); k.c.drawLine(0, 0, s.dx * m, s.dy * m, p)
    if s.name: k.icon(s.name, s.dx * m, s.dy * m, 70, t=t)


def arrow(k, s, t):
    c = k.c; d = s.side; q = 8 * SIN(t * 5); c.drawLine(d * (-60 + q), 0, d * (60 + q), 0, k.pen(w=7)); c.drawPath(skia.Path().moveTo(d * (30 + q), -26).lineTo(d * (62 + q), 0).lineTo(d * (30 + q), 26), k.pen(w=7))
    if s.text: k.say(s.text, d * 100, 0, 42, align='left' if d > 0 else 'right', track=2)


def divider(k, s, t):
    p = k.pen(w=6); p.setPathEffect(skia.DashPathEffect.Make([22, 20], 0)); k.c.drawLine(0, 0, 0, -s.tall * ease(s.enter), p)


def laugh(k, s, t):
    for i, (x, y) in enumerate(((-70, 0), (20, -50), (96, 10))):
        q = max(0, SIN(t * 8 - i * 1.4)); k.say(s.text, x, y - 12 * q, 46, k.fg if q > .25 else k.dim)


def waves(k, s, t):
    """两条波浪线，sync 从 0 到 1 合成一条。"""
    for d in (0, 1):
        o = (1 - s.sync) * d; pts = [(x, (46 - 100 * 0) * SIN(x / 92 + t * 3 + o * 2.4) * (1 - .3 * o) + (d * 2 - 1) * 58 * (1 - s.sync)) for x in range(-430, 431, 18)]; k.c.drawPath(smooth(pts), k.pen(k.fg if s.sync > .6 or not d else k.dim, w=8))


def bars(k, s, t):
    n = len(s.rows); step = 230
    for i, r in enumerate(s.rows):
        v = s.values[i] if i < len(s.values) else .5; x = (i - (n - 1) / 2) * step; hot = round(s.hot) == i + 1; h = 560 * v * ease((s.u - .1 - i * .25) / .5); k.c.drawRRect(rr(x - 62, -h, x + 62, 0, 10), fill(k.fg if hot else k.dim)); k.say(r, x, 46, 36, k.fg if hot else k.dim, width=210)


def beam(k, s, t):
    """从手机射到画面上的光。"""
    n = max(1, math.hypot(s.dx, s.dy)); a, b = -s.dy / n * s.width / 2, s.dx / n * s.width / 2; p = linear((0, 0), (s.dx, s.dy), [(0, k.fg, .55), (1, k.fg, .05)]); k.c.drawPath(poly((0, 0), (s.dx * ease(s.enter) + a, s.dy * ease(s.enter) + b), (s.dx * ease(s.enter) - a, s.dy * ease(s.enter) - b)), p)


def sound(k, s, t):
    for i in range(3):
        q = max(.15, SIN(t * 6 - i * 1.1)); r = 40 + i * 44; k.c.drawArc(oval(0, 0, r, r), -38 if s.side > 0 else 142, 76, False, k.pen(a=q, w=9))


def silence(k, s, t):
    """三个点停在半空：没有话，也不用有。"""
    for i in range(3): k.c.drawCircle((i - 1) * 56, 7 * SIN(t * 2.2 - i * .7), 15, fill(k.fg, .55 + .45 * max(0, SIN(t * 2.2 - i * .7))))


def zzz(k, s, t):
    for i in range(3): q = (t * .45 + i / 3) % 1; k.say('Z', 70 * q + 12 * SIN(q * 6), -160 * q, 40 + 34 * q, a=min(1, q * 6) * (1 - q ** 3))


def shield(k, s, t):
    """盔甲，drop 0–1 掉下去。"""
    c = k.c; d = s.drop; c.save(); c.translate(92 * d, 82 * d * d); c.rotate(76 * d); p = skia.Path().moveTo(0, -120).lineTo(92, -86).lineTo(88, 20).quadTo(70, 92, 0, 128).quadTo(-70, 92, -88, 20).lineTo(-92, -86).close(); c.drawPath(p, fill(k.panel)); c.drawPath(p, k.pen(w=9)); c.drawLine(0, -116, 0, 122, k.pen(w=6)); c.drawLine(-88, -14, 88, -14, k.pen(w=6)); c.restore()


def battery(k, s, t):
    c = k.c; c.drawRRect(rr(-150, -70, 130, 70, 22), fill(k.panel)); c.drawRRect(rr(-150, -70, 130, 70, 22), k.pen(w=8)); c.drawRRect(rr(138, -28, 160, 28, 8), fill(k.fg)); a = 1 if s.level > .3 else .5 + .5 * abs(SIN(t * 4)); c.drawRRect(rr(-132, -52, -132 + 244 * max(.04, s.level), 52, 12), fill(k.fg if s.level > .3 else k.dim, a))


def number(k, s, t): k.say(s.text, 0, 0, 420 if len(s.text) < 3 else 240, width=900)


def title(k, s, t):
    """片头大字。lines 每行一条，hot 那一行反白。"""
    n = len(s.lines)
    for i, r in enumerate(s.lines):
        a = shown(s, i, .1); y = (i - (n - 1) / 2) * 118; f = fit('Montserrat-ExtraBold', 96, r, 900); w = f.measureText(r)
        if round(s.hot) == i + 1: k.c.drawRRect(rr(-w / 2 - 34, y - 58, w / 2 + 34, y + 58, 26), fill(k.fg, a))
        k.say(r, 0, y, 96, k.bg if round(s.hot) == i + 1 else k.fg, a, width=900)


def label(k, s, t): k.say(s.text, 0, 0, 48, track=4, width=900)


def crowd(k, s, t):
    """一排灰色的人影，hot 是第几个亮起来。"""
    n = int(s.n); step = 900 / n
    for i in range(n):
        x = (i - (n - 1) / 2) * step; on = round(s.hot) == i + 1; h = k.fg if on else k.dim; z = 1.16 if on else 1; k.c.save(); k.c.translate(x, 0); k.c.scale(z, z); y = -6 * abs(SIN(t * 3 + i)) if on else 0; k.c.drawCircle(0, -178 + y, 42, fill(h)); k.c.drawRRect(rr(-44, -128 + y, 44, 0, 40), fill(h)); k.c.drawRect(skia.Rect.MakeLTRB(-44, -40, 44, 0), fill(h)); k.c.restore()


D = dict  # 每个道具能调的属性和默认值
THINGS = {
    'heart': (heart, D(crack=0.0), '实心大爱心，会跳；crack 0–1 裂开'), 'icon': (icon, D(name='star', ring=0, label='', bold=7), '一个线条图标，ring 1 加圆圈，label 下面的小字，bold 线的粗细'),
    'checklist': (checklist, D(rows=[], title='', done=0, hot=0, mark='check'), '清单，done 勾到第几条，hot 高亮哪条，mark 勾的样子（check|cross|heart）'),
    'phone': (phone, D(y=880, view='grid', rows=[], icons=[], title='', hot=0, name='cat'), '手机。view：grid 主页九宫格 | chat 聊天（rows 里以 > 开头的是自己发的）| typing 对方正在输入 | call 来电 | post 一条帖子（name 图标）'),
    'rows': (rows, D(rows=[], hot=0, name='person', mark='eye'), '一列名字条，hot 那条变白'), 'notes': (notes, D(rows=[]), '歪着的白纸条，最多 6 张'),
    'bubble': (bubble, D(text='', icons=[], side=1, solid=0), '对话框，放文字或 1–3 个图标；side 1 尾巴在左下，-1 在右下；solid 1 实心白'), 'card': (card, D(name='person', text=''), '方框照片'),
    'room': (room, D(width=960, windowX=0, sofa=0, night=0), '房间轮廓，原点在地面；sofa 1–2 沙发大小，night 1 有月亮'), 'sofa': (sofa, D(sofa=1.4), '沙发，原点在地面'), 'bench': (bench, D(width=640), '长椅，原点在地面'),
    'screen': (screen, D(name='eye', pole=0), '屏幕，pole 是支架的长度'), 'dots': (dots, D(dx=300, dy=0, name=''), '跑动的虚线，从原点到 (dx, dy)'), 'arrow': (arrow, D(side=1, text=''), '箭头加字'),
    'divider': (divider, D(tall=560), '竖着的虚线隔断，原点在下端'), 'laugh': (laugh, D(text='HA'), '跳动的 HA HA'), 'waves': (waves, D(sync=0.0), '两条波浪，sync 1 合成一条'),
    'bars': (bars, D(rows=[], values=[], hot=0), '柱子对比，values 0–1，原点在地面'), 'beam': (beam, D(dx=300, dy=-260, width=260), '一束光'), 'sound': (sound, D(side=1), '说话的声波'), 'silence': (silence, D(), '安静的三个点'),
    'zzz': (zzz, D(), '困'), 'shield': (shield, D(drop=0.0), '盔甲，drop 1 掉下去'), 'battery': (battery, D(level=1.0), '电量'), 'number': (number, D(text='1'), '大数字'), 'title': (title, D(lines=[], hot=0), '片头大字'), 'label': (label, D(text=''), '一行字'), 'crowd': (crowd, D(n=7, hot=0), '一排人影，原点在地面'),
}
