"""S22 的道具，画在窗口坐标里。f(k, s, t)：k 是画笔盒，s 是当前属性，原点在道具中心。"""
import math

import skia

from ..scene_kit import clamp, dark, ease, fill, fit, font, light, line, linear, mix, noise, oval, poly, pop, radial, rr, smooth, text
from ..scene_kit.icons import ICONS

SIN, COS = math.sin, math.cos
FAT, SANS = 'LilitaOne-Regular', 'Montserrat-ExtraBold'


class Kit:
    def __init__(self, c, W): self.c, self.W = c, W

    def hue(self, h): return self.W.get(h, h) if h else self.W['gold']

    def say(self, s, x, y, size, h='#FFFFFF', name=FAT, width=0, edge=None, a=1.0, align='center'):
        f = fit(name, size, s, width) if width else font(name, size); y += f.getSize() * .36
        if edge: text(self.c, s, x, y, f, line(edge, f.getSize() * .2, a), align)
        text(self.c, s, x, y, f, fill(h, a), align)

    def icon(self, name, x, y, size, h, t=0.0, a=1.0, w=6, halo=0):
        if name not in ICONS: raise ValueError(f'unknown icon {name}')
        c = self.c; z = size / 100; c.save(); c.translate(x, y); c.scale(z, z)
        if halo: p = line(h, (w + 9) / z, .45 * halo); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9 / z)); ICONS[name](c, p, p, t)
        ICONS[name](c, line(h, w / z, a), fill(h, a), t); c.restore()


def shown(s, i, step=.13): return ease((s.u - .06 - i * step) / .2)


def icon(k, s, t):
    h = k.hue(s.hue)
    if s.plate: k.c.drawRRect(rr(-74, -74, 74, 74, 20), fill('#14122A', .92)); k.c.drawRRect(rr(-74, -74, 74, 74, 20), line(h, 5)); k.icon(s.name, 0, 0, 100, h, t, w=6)
    else: k.icon(s.name, 0, 0, 170, h, t, w=8, halo=1)
    if s.text: k.say(s.text, 0, 106, 38, '#FFFFFF', width=300, edge='#14122A')


def bubble(k, s, t):
    c = k.c; w = min(560, font(FAT, 58).measureText(s.text) + 76) if s.text else 140 * len(s.icons) + 40; h = 58 if s.text else 74; q = skia.Path().addRRect(rr(-w / 2, -h, w / 2, h, 44)); tail = poly((s.side * -w * .18, h - 8), (s.side * -w * .34, h + 48), (s.side * -w * .36, h - 10)); q = skia.Op(q, tail, skia.PathOp.kUnion_PathOp); c.drawPath(q, line('#14122A', 9)); c.drawPath(q, fill('#FFFFFF'))
    if s.text: k.say(s.text, 0, 0, 58, '#1B1636', width=w - 50)
    else: [k.icon(n, -(len(s.icons) - 1) * 70 + i * 140, 0, 92, '#1B1636', t, shown(s, i, .2)) for i, n in enumerate(s.icons)]


def phone(k, s, t):
    """手机聊天。> 开头的是自己发的；hot 圈出第几条，big 1 整屏特写。"""
    c = k.c; c.drawRRect(rr(-190, -330, 190, 330, 44), fill('#0E0C1C')); c.drawRRect(rr(-172, -308, 172, 308, 30), linear((0, -308), (0, 308), [(0, '#F4F2FF'), (1, '#DCE3FF')])); c.drawRRect(rr(-172, -308, 172, -232, 30), fill(k.W['cloth'])); c.drawCircle(-130, -270, 22, fill(k.W['accent'])); k.say(s.title, -96, -270, 36, align='left', width=240); y = -200
    for i, r in enumerate(s.rows):
        me = r.startswith('>'); r = r.lstrip('>').strip(); a = shown(s, i, .28); f = font(SANS, 40); w = min(300, f.measureText(r) + 52); x = 156 - w if me else -156; hot = round(s.hot) == i + 1; z = 1 + (.05 * SIN(t * 6) + .05 if hot else 0); c.save(); c.translate(x + w / 2, y + 36 + 24 * (1 - a)); c.scale(z, z); c.drawRRect(rr(-w / 2, -36, w / 2, 36, 28), fill(k.W['accent'] if me else '#FFFFFF', a))
        if hot: c.drawRRect(rr(-w / 2 - 6, -42, w / 2 + 6, 42, 32), line('#FF4D5E', 7))
        k.say(r, 0, 0, 40, '#1B1636', SANS, w - 34, a=a); c.restore(); y += 92
    if s.typing: c.drawRRect(rr(-156, y, -36, y + 62, 28), fill('#FFFFFF')); [c.drawCircle(-126 + i * 30, y + 31 - 8 * max(0, SIN(t * 7 - i)), 7, fill('#8A86A8')) for i in range(3)]


def words(k, s, t):
    """一圈浮着的词卡。"""
    n = len(s.rows)
    for i, r in enumerate(s.rows):
        a = shown(s, i, s.step); col, row = i % 2, i // 2; x = (col * 2 - 1) * s.spread + 24 * SIN(i * 2.1); y = (row - (n - 1) // 2 / 2) * 118 + 9 * SIN(t * 1.8 + i); f = font(FAT, 50); w = min(430, f.measureText(r) + 54); k.c.save(); k.c.translate(x, y); k.c.rotate(5 * SIN(i * 1.9 + .6)); z = .6 + .4 * pop(a); k.c.scale(z, z); k.c.drawRRect(rr(-w / 2, -43, w / 2, 43, 12), fill('#FFF6DC', a)); k.c.drawRRect(rr(-w / 2, 31, w / 2, 43, 6), fill(k.hue(s.hue), a)); k.say(r, 0, -3, 50, '#1B1636', width=w - 34, a=a); k.c.restore()


def todo(k, s, t):
    """清单，越写越长；grow 从 0 到 1 纸往下掉一长截。"""
    c = k.c; n = len(s.rows); h = 150 + n * 74 + 420 * s.grow; c.save(); c.translate(0, -170); c.drawRRect(rr(-180, 0, 180, h, 10), fill('#FFFBEF')); c.drawRect(skia.Rect.MakeLTRB(-180, 0, 180, 66), fill(k.hue(s.hue))); k.say(s.title, 0, 34, 42, '#1B1636', width=320)
    for i in range(n + int(6 * s.grow)):
        a = shown(s, i); y = 108 + i * 74; c.drawRRect(rr(-152, y - 20, -112, y + 20, 7), line('#1B1636', 5, a)); r = s.rows[i] if i < n else ''
        if r: k.say(r, -92, y, 38, '#1B1636', SANS, 250, a=a, align='left')
        else: c.drawRRect(rr(-92, y - 8, -92 + 150 + 80 * noise(i, 3), y + 8, 6), fill('#B9B3CC'))
        if i < round(s.done): k.icon('check', -132, y - 4, 56, '#2FAE66', t, w=9)
    c.restore()


def gauge(k, s, t):
    c = k.c; c.drawArc(oval(0, 0, 150, 150), 180, 180, False, line('#FFFFFF', 26, .22, skia.Paint.kButt_Cap)); v = clamp(s.value + .02 * SIN(t * 17) * (s.value > .8)); n = 20
    for i in range(n):
        if i / n < v: c.drawArc(oval(0, 0, 150, 150), 180 + i * 180 / n, 180 / n - 1.6, False, line(mix(k.W['accent'], '#FF3B4E', i / n), 26, 1, skia.Paint.kButt_Cap))
    a = math.pi * (1 - v); c.drawLine(0, 0, 118 * COS(a), -118 * SIN(a), line('#FFFFFF', 11)); c.drawCircle(0, 0, 18, fill('#FFFFFF')); k.say(s.text, 0, 62, 46, width=360, edge='#14122A')


def bars(k, s, t):
    n = len(s.rows)
    for i, r in enumerate(s.rows):
        v = s.values[i] if i < len(s.values) else .5; x = (i - (n - 1) / 2) * 200; h = 360 * v * ease((s.u - .1 - i * .2) / .45); q = k.hue(s.hue) if round(s.hot) == i + 1 else '#7D86B8'; k.c.drawRRect(rr(x - 58, 160 - h, x + 58, 160, 10), linear((x - 58, 0), (x + 58, 0), [(0, light(q, .25)), (1, q)])); k.say(r, x, 200, 38, width=190)
    k.c.drawLine(-n * 105, 164, n * 105, 164, line('#FFFFFF', 5, .6))


def dominos(k, s, t):
    """一块推倒一排，rows 是牌上的字。go 从 0 到 1 依次倒下。"""
    n = max(4, int(s.n)); c = k.c; step = 880 / n
    for i in range(n - 1, -1, -1):
        q = clamp(s.go * (n + 2) - i) ; a = 62 * ease(q); x = -440 + i * step + 20; h = 130 + 130 * i / n; w = 30 + 10 * i / n; c.save(); c.translate(x + w, 0); c.rotate(a); c.drawRRect(rr(-w, -h, 0, 0, 8), fill('#FFF6E4')); c.drawRRect(rr(-w, -h, 0, 0, 8), line('#1B1636', 5)); c.drawRRect(rr(-w + 7, -h + 10, -7, -h + 10 + h * .3, 5), fill(mix(k.W['accent'], '#FF3B4E', i / n))); c.restore()
    c.drawLine(-470, 4, 470, 4, line('#FFFFFF', 6, .7))


def loop(k, s, t):
    """两个箭头绕着转的循环，中间放图标。speed 转多快。"""
    c = k.c; h = k.hue(s.hue); a = t * 150 * s.speed
    if s.name: c.drawCircle(0, 0, 146, fill('#14122A', .82))
    for i in range(2):
        p = line(h, 17); c.drawArc(oval(0, 0, 150, 150), a + i * 180, 142, False, p); e = math.radians(a + i * 180 + 146); c.save(); c.translate(150 * COS(e), 150 * SIN(e)); c.rotate(math.degrees(e) + 90); c.drawPath(poly((-8, -34), (44, 0), (-8, 34)), fill(h)); c.restore()
    if s.name: k.icon(s.name, 0, 0, 130, '#FFFFFF', t, w=8, halo=.6)


def film(k, s, t):
    """横着走的胶片：同一段画面一遍一遍放，格子里的图标依次是 icons。"""
    c = k.c; n = len(s.icons); step = 250; off = (t * 170 * s.speed) % (step * n); c.save(); c.rotate(s.slant); c.drawRect(skia.Rect.MakeLTRB(-760, -130, 760, 130), fill('#0D0B18')); [c.drawRRect(rr(x, y, x + 26, y + 20, 5), fill('#FFFFFF', .85)) for x in [(-760 + i * 50 - (t * 170 * s.speed) % 50) for i in range(32)] for y in (-122, 102)]
    for i in range(-4, 5):
        q = int((i * step + off) // step) if False else i; j = int(math.floor((t * 170 * s.speed) / step)) + q; x = q * step - (t * 170 * s.speed) % step; c.drawRRect(rr(x - 112, -90, x + 112, 90, 8), fill(('#FFE1A6', '#BFE8FF', '#FFC6C9', '#D6F5C9')[j % n % 4])); k.icon(s.icons[j % n], x, 0, 124, '#1B1636', t, w=7)
    c.restore()


def photo(k, s, t):
    """一张记忆照片。extra 是后来画上去、并没有发生的东西，一件一件冒出来；fade 1 照片发虚。"""
    c = k.c; c.drawRRect(rr(-230, -190, 230, 220, 8), fill('#FFFDF6')); c.save(); c.clipRect(skia.Rect.MakeLTRB(-206, -166, 206, 146), True); c.drawRect(skia.Rect.MakeLTRB(-206, -166, 206, 146), linear((0, -166), (0, 146), [(0, '#8FD3F2'), (1, '#EAF7D8')])); c.drawCircle(-120, -90, 32, fill('#FFE07A')); c.drawPath(smooth([(x, 70 - 24 * SIN(x / 60)) for x in range(-260, 300, 30)]).lineTo(260, 200).lineTo(-260, 200).close(), fill('#7CC47A'))
    for x, h in ((-50, k.W['accent']), (40, '#FF7A59')): c.drawCircle(x, 12, 27, fill('#1B1636')); c.drawRRect(rr(x - 26, 40, x + 26, 120, 18), fill(h)); c.drawArc(oval(x, 16, 12, 9), 20, 140, False, line('#FFFFFF', 4))
    c.restore(); spots = [(140, -60, 1), (-140, 40, .9), (120, 70, .8), (0, -110, .8)]
    for i, n in enumerate(s.icons):
        a = shown(s, i, s.step); x, y, z = spots[i % 4]; g = 1.5 - .5 * pop(a); c.save(); c.translate(x, y); c.rotate(6 * SIN(t * 3 + i)); k.icon(n, 0, 0, 104 * z * g, '#E0264A', t, a, w=8); c.restore()
    k.say(s.text, 0, 183, 42, '#1B1636', width=400)


def paper(k, s, t):
    """一张纸，字一行行写出来，笔跟着走。"""
    c = k.c; n = len(s.rows); h = 90 * n + 70; c.drawRRect(rr(-280, -h / 2, 280, h / 2, 12), fill('#FFFBEF')); [c.drawLine(-250, -h / 2 + 100 + i * 90, 250, -h / 2 + 100 + i * 90, line('#BFD0E8', 4)) for i in range(n)]; c.drawLine(-232, -h / 2, -232, h / 2, line('#F08A94', 4, .7)); at = None
    for i, r in enumerate(s.rows):
        q = clamp((s.u - .1 - i * s.step) / max(.2, s.step - .1)); f = fit(SANS, 52, r, 450); w = f.measureText(r); y = -h / 2 + 84 + i * 90; c.save(); c.clipRect(skia.Rect.MakeLTRB(-215, y - 70, -210 + w * q, y + 30), True); text(c, r, -212, y, f, fill('#1B1636'), 'left'); c.restore()
        if 0 < q: at = (-208 + w * q, y - 10, q)
    if at and (at[2] < 1 or s.pen):
        c.save(); c.translate(at[0], at[1] + 5 * SIN(t * 22) * (at[2] < 1)); c.rotate(34); c.drawPath(poly((-9, -30), (0, 0), (9, -30)), fill('#FFE0B0')); c.drawRRect(rr(-10, -170, 10, -28, 3), fill(k.hue(s.hue))); c.drawRRect(rr(-10, -190, 10, -166, 5), fill('#FF8FA3')); c.restore()


def fork(k, s, t):
    """分岔路：左右两块牌子，hot 1 左边亮，2 右边亮。"""
    c = k.c; p = line('#FFFFFF', 13, .55); c.drawPath(skia.Path().moveTo(0, 170).lineTo(0, 90).cubicTo(0, 20, -210, 60, -230, -40), p); c.drawPath(skia.Path().moveTo(0, 90).cubicTo(0, 20, 210, 60, 230, -40), p)
    for i, r in enumerate(s.rows[:2]):
        x = (i * 2 - 1) * 240; on = round(s.hot) == i + 1; h = ('#35C275', '#F05B62')[i]; z = 1.13 + .03 * SIN(t * 6) if on else 1; c.save(); c.translate(x, -110); c.scale(z, z); c.drawRRect(rr(-170, -68, 170, 68, 24), fill(h if on or not s.hot else '#4B4F72')); c.drawRRect(rr(-170, -68, 170, 68, 24), line('#FFFFFF', 7, 1 if on else .35)); k.say(r, 0, 0, 62, width=300); c.restore()


def steps(k, s, t):
    """台阶，climb 0–1 亮点一级一级往上走。"""
    n = len(s.rows)
    for i, r in enumerate(s.rows):
        x = -430 + i * 860 / n; w = 860 / n - 12; h = 80 + i * 300 / n; on = s.climb * n >= i + .5; q = k.hue(s.hue) if on else '#4B5286'; a = shown(s, i, .08); k.c.drawRRect(rr(x, 200 - h * a, x + w, 200, 10), fill(q)); k.say(r, x + w / 2, 200 - h * a - 34, 44, '#FFFFFF' if on else '#A9AFD6', width=w)


def tag(k, s, t):
    f = fit(FAT, s.scale, s.text, 900); w = f.measureText(s.text) + 60; h = f.getSize() * .72; k.c.drawRRect(rr(-w / 2, -h, w / 2, h, 18), fill(k.hue(s.hue))); text(k.c, s.text, 0, f.getSize() * .36, f, fill('#1B1636'))


def big(k, s, t):
    """金色发光的大字。"""
    f = fit(FAT, s.scale, s.text, 960); h = k.hue(s.hue); p = line(h, 26, .5); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 18)); y = f.getSize() * .36; text(k.c, s.text, 0, y, f, p); text(k.c, s.text, 0, y, f, line('#14122A', f.getSize() * .16)); text(k.c, s.text, 0, y, f, fill(h))


def thought(k, s, t):
    """从头上飘出来的想法泡：一串小圈加一朵云，里面一个图标或字。"""
    c = k.c; p = skia.Path(); [p.addCircle(118 * COS(a) * 1.25, 74 * SIN(a), 58 + 3 * SIN(t * 2 + i)) for i, a in enumerate(i * math.tau / 9 for i in range(9))]; p.addRect(skia.Rect.MakeLTRB(-120, -70, 120, 70)); p.setFillType(skia.PathFillType.kWinding); u = skia.Simplify(p) or p
    for i, (x, y, r) in enumerate(((s.side * -130, 150, 24), (s.side * -176, 200, 15))): c.drawCircle(x, y + 4 * SIN(t * 3 + i), r, fill('#FFFFFF'))
    c.drawPath(u, line('#14122A', 9)); c.drawPath(u, fill('#FFFFFF'))
    if s.text: k.say(s.text, 0, 0, 58, '#1B1636', width=300)
    else: k.icon(s.name, 0, 0, 130, '#1B1636', t, w=8)


def eye(k, s, t):
    """占满窗口的大眼睛，look 看向哪边（-1 到 1）。"""
    c = k.c; b = (t % 2.6); o = .1 if b < .1 else 1; p = skia.Path().moveTo(-400, 0).cubicTo(-200, -300 * o, 200, -300 * o, 400, 0).cubicTo(200, 260 * o, -200, 260 * o, -400, 0).close(); c.drawPath(p, fill('#FFFDF4')); c.save(); c.clipPath(p, True); x = 110 * s.look + 10 * SIN(t * 3); h = k.hue(s.hue); c.drawCircle(x, 0, 165, radial((x, 0), 165, [(0, light(h, .3)), (.7, h), (1, dark(h, .5))])); [c.drawLine(x + 80 * COS(a), 80 * SIN(a), x + 150 * COS(a), 150 * SIN(a), line('#FFFFFF', 5, .25)) for a in [i * math.tau / 24 for i in range(24)]]; c.drawCircle(x, 0, 78, fill('#0B0914')); c.drawCircle(x + 48, -58, 27, fill('#FFFFFF')); c.restore(); c.drawPath(p, line('#14122A', 16))


D = dict
PROPS = {
    'icon': (icon, D(name='star', hue='', plate=0, text=''), '一个发光的线条图标；plate 1 放在深色方块里，text 下面的字'), 'bubble': (bubble, D(text='', icons=[], side=1), '白色对话框，放字或 1–3 个图标；side 1 尾巴在左，-1 在右'),
    'phone': (phone, D(rows=[], title='ALEX', hot=0, typing=0), '手机聊天，> 开头是自己发的，hot 圈出第几条，typing 1 对方在输入'), 'words': (words, D(rows=[], hue='', spread=250, step=.2), '左右两列浮着的词卡；step 每张隔几秒，spread 离中间多远'),
    'todo': (todo, D(rows=[], title='TO DO', done=0, grow=0.0, hue=''), '清单，grow 1 纸往下掉一长截'), 'gauge': (gauge, D(value=.3, text=''), '仪表盘，value 0–1'), 'bars': (bars, D(rows=[], values=[], hot=0, hue=''), '柱子对比'), 'dominos': (dominos, D(go=0.0, n=9), '多米诺，go 0–1 依次倒下，越来越大'),
    'loop': (loop, D(name='', speed=1.0, hue='accent'), '两个箭头转圈，中间一个图标'), 'film': (film, D(icons=['chat', 'person', 'eye'], speed=1.0, slant=-6), '走动的胶片'), 'photo': (photo, D(icons=[], text='', step=.35), '记忆照片，icons 是后来画上去的假东西'), 'paper': (paper, D(rows=[], step=.7, pen=1, hue=''), '写字的纸，rows 每行写 step 秒'),
    'fork': (fork, D(rows=['YES', 'NO'], hot=0), '分岔路的两块牌子'), 'steps': (steps, D(rows=['1', '2', '3', '4', '5'], climb=0.0, hue=''), '台阶'), 'tag': (tag, D(text='', hue='', scale=54), '一条色带加字'), 'big': (big, D(text='?', hue='', scale=200), '发光大字'), 'thought': (thought, D(name='', text='', side=1), '想法泡'), 'eye': (eye, D(look=0.0, hue='accent'), '占满窗口的大眼睛'),
}
