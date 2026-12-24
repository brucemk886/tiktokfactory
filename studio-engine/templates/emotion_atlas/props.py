"""布景和道具。每个函数 (c, s, t, film)，s 是关键帧算好的属性，原点已经移到 (x, y) 并缩放。"""
import math

import skia

from ..scene_kit import (box, clamp, dark, ease, fill, fit, font, heart_path, lerp, light, line, linear, mix, noise, oval, poly, pop, pose_at, radial, rr, smooth, text)
from .icons import ICONS, bust
from . import styles
from .kid import INK, LOOKS, NAMES, head, kid, sticker
from .places import SCENES, place

HAND, FAT = 'GochiHand-Regular', 'TitanOne-Regular'


def glow(c, x, y, r, h, a=.5):
    if styles.bare():
        return
    c.drawCircle(x, y, r, radial((x, y), r, [(0, h, a), (.45, h, a * .38), (1, h, 0)]))


def day(night, white):
    """同一处颜色：深色版用 night，白底版用 white。"""
    return white if styles.bare() else night


def frame_box(c, w, h, color, k=1.0):
    """双线边框的小画面。"""
    if styles.bare():
        c.drawRRect(rr(-w, -h, w, h, 22), fill(mix(color, '#FFFFFF', .80))); c.drawRRect(rr(-w, -h, w, h, 22), line(INK, 8))
        return
    c.drawRRect(rr(-w - 10, -h - 10, w + 10, h + 10, 20), fill('#FFFFFF')); c.drawRRect(rr(-w - 5, -h - 5, w + 5, h + 5, 17), fill(INK))
    c.drawRRect(rr(-w, -h, w, h, 13), fill('#FFFFFF')); c.drawRRect(rr(-w + 4, -h + 4, w - 4, h - 4, 10), radial((0, 0), max(w, h) * 1.35, [(0, color, 1), (1, dark(color, .62), 1)]))


def label(c, s, y, size=46, ink='#FFFFFF', plate=INK, edge='#FFFFFF', width=420):
    f = fit(HAND, size, s, width)
    w = f.measureText(s) / 2 + size * .42
    if styles.bare():
        if ink == '#FFFFFF':                                         # 白底上直接写黑字，外面留一圈白
            text(c, s, 0, y + size * .27, f, line('#FFFFFF', 14)); text(c, s, 0, y + size * .27, f, fill(INK))
            return
        ink, plate, edge = INK, ink if plate == INK else plate, INK
    c.drawRRect(rr(-w - 4, y - size * .62 - 4, w + 4, y + size * .62 + 4, size * .7), fill(edge)); c.drawRRect(rr(-w, y - size * .62, w, y + size * .62, size * .66), fill(plate))
    text(c, s, 0, y + size * .27, f, fill(ink))


def burst(s):
    """从一个点弹出来，先冲过头再收回。"""
    if not s.burst:
        return 1
    k = clamp(s.u / .36) - 1
    return max(.001, 1 + 2.2 * k ** 3 + 1.2 * k ** 2)


def title(c, s, t, film):
    k = burst(s); c.translate(0, 56); c.scale(k, k); c.translate(0, -56)
    for i, row in enumerate(s.lines):
        text(c, row, 0, i * 112, fit(HAND, 116, row, 960), fill(INK if styles.bare() else '#FFFFFF'))


def panel(c, s, t, film):
    """图鉴里的一格：小人加一个场景。scene 可写 window hall cactus map，或 places.py 里的任意通用场景；icon 是右上角的图案，look 是谁，pal 是右边的第二个人。
    burst 弹出，labelAt 名字单独弹出"""
    k = burst(s); c.scale(k, k)
    if styles.bare():
        styles.cell(c, s, t, film.blink(t, s.x), ICONS)
        name = pop((t - s.labelAt) / .3) if s.labelAt >= 0 else 1
        if name > 0:
            c.save(); c.translate(0, 236); c.scale(name, name); text(c, s.label, 0, 18, fit(HAND, 66, s.label, 440), fill(INK)); c.restore()
        return
    c.save()
    frame_box(c, 214, 190, s.hue)
    c.save(); c.clipRRect(rr(-210, -186, 210, 186, 10), doAntiAlias=True)
    if s.scene in SCENES:
        c.save(); c.translate(0, 150); c.scale(.34, .34); SCENES[s.scene](c, s, t); c.restore()
        if s.pal:
            c.save(); c.translate(104, 330); c.scale(.72, .72); kid(c, pose_at(s.palPose, t), s.pal, s.palFace, t, -1, blink=film.blink(t, s.x + 9), gaze=(.9, .1)); c.restore()
        if s.icon:
            c.save(); c.translate(134, -106 + 5 * math.sin(t * 2.4)); c.drawCircle(0, 0, 62, fill(INK, .78)); c.drawCircle(0, 0, 62, line('#FFFFFF', 5)); c.scale(.74, .74); ICONS[s.icon](c, t, ''); c.restore()
    elif s.scene == 'window':
        for i in range(6):
            x, y = 44 + (i % 2) * 78, -128 + (i // 2) * 92
            c.drawRRect(rr(x, y, x + 62, y + 74, 6), fill('#FFD98A' if math.sin(t * .8 + i * 2) > -.5 else '#4A4F86'))
            c.save(); c.translate(x + 31, y + 50); c.scale(.17, .17); head(c, NAMES[i + 1], 'happy', t); c.restore()
    elif s.scene == 'hall':
        for i, (x, y) in enumerate(((60, 60), (150, 60), (60, 140), (150, 140))):
            c.drawRRect(rr(x - 26, y - 66, x + 26, y - 14, 8), fill('#D98E4A')); c.drawRRect(rr(x - 32, y - 10, x + 32, y + 4, 4), fill('#F2B36B'))
            for d in (-24, 20):
                c.drawLine(x + d, y, x + d, y + 34, line('#F2B36B', 6))
        c.drawCircle(108, -110, 38, fill('#FFFFFF')); c.drawCircle(108, -110, 38, line(INK, 5)); c.drawLine(108, -110, 108, -134, line(INK, 5)); c.save(); c.translate(108, -110); c.rotate(t * 40); c.drawLine(0, 0, 0, -28, line('#E4576B', 4)); c.restore()
    elif s.scene == 'cactus':
        for x, y, h in ((42, 10, '#FF9EB5'), (178, 0, '#8FD3FF'), (110, -50, '#FFD35C')):
            b = 7 * math.sin(t * 2 + x)
            c.drawLine(x, y + b + 40, x - 4, 190, line('#FFFFFF', 3)); c.drawOval(oval(x, y + b, 34, 42), fill(h)); c.drawOval(oval(x - 10, y - 14 + b, 8, 11), fill('#FFFFFF', .7))
        c.drawPath(skia.Path().moveTo(110, 170).lineTo(110, 60), line('#3FA66B', 40)); c.drawPath(skia.Path().moveTo(110, 130).lineTo(152, 130).lineTo(152, 96), line('#3FA66B', 22)); c.drawRRect(rr(74, 146, 146, 200, 8), fill('#C96A4A'))
    else:
        c.save(); c.translate(112, -20); c.rotate(-6); c.drawRRect(rr(-88, -92, 88, 92, 8), fill('#F6E7C4'))
        for i in range(7):
            x, y = -64 + 128 * noise(i, 2), -66 + 128 * noise(i, 9)
            c.drawCircle(x, y, 9, fill('#E4576B')); c.drawPath(poly((x - 8, y + 4), (x + 8, y + 4), (x, y + 22)), fill('#E4576B'))
        c.drawPath(smooth([(-70, 60), (-20, 10), (20, 40), (66, -50)]), line('#4E9FE0', 6)); c.restore()
    c.save(); c.translate(-92, 330); c.scale(.80, .80)
    kid(c, pose_at(s.pose, t), s.look, s.face, t, blink=film.blink(t, s.x), gaze=(.9, .1)); c.restore()
    c.restore(); c.restore()
    k = pop((t - s.labelAt) / .3) if s.labelAt >= 0 else 1
    if k > 0:
        c.save(); c.translate(0, 244); c.scale(k, k); text(c, s.label, 0, 18, fit(HAND, 66, s.label, 420), fill('#FFFFFF')); c.restore()


def city(c, s, t, film):
    """远处的桥、山坡和亮着灯的楼。"""
    for layer, (h, base) in enumerate(((day('#3A2A5E', '#DDE4F1'), 0), (day('#291D48', '#C6D1E6'), 70))):
        x, i = -820, 0
        while x < 820:
            w, hh = 84 + 90 * noise(i, layer + 17), 170 + 300 * noise(i, layer + 29)
            c.drawRect(box(x, base - hh, x + w, 420), fill(h))
            if noise(i, 5) > .6:
                c.drawPath(poly((x, base - hh), (x + w / 2, base - hh - 50), (x + w, base - hh)), fill(h))
            for r in range(int(hh // 58)):
                for q in range(int(w // 40)):
                    if noise(i * 31 + r * 7 + q, layer) > .55:
                        c.drawRect(box(x + 14 + q * 38, base - hh + 24 + r * 56, x + 30 + q * 38, base - hh + 48 + r * 56), fill('#F2C879', .55 + .35 * math.sin(t * (.5 + noise(q + r, i)) + r * 3 + q)))
            x += w + 6; i += 1


def road(c, s, t, film):
    c.drawRect(box(-900, 0, 900, 1200), fill(day('#1C1626', '#ECEEF3'))); c.drawLine(-900, 0, 900, 0, line(day('#6B5F86', INK), 5))
    for i in range(12):
        c.drawRect(box(-900 + i * 170, 128, -800 + i * 170, 138), fill(day('#E9E2F2', '#AEB6C6'), .75))


def car(c, s, t, film):
    """车。shape: van taxi mini；rider 是车里的人。"""
    h = s.hue
    van = s.shape == 'van'

    def draw(c):
        c.save(); c.translate(0, 2.5 * math.sin(t * 17 + s.seed))
        body = skia.Path().moveTo(-250, 60).lineTo(-250, -150 if van else -30).quadTo(-250, -190 if van else -50, -210, -190 if van else -50)
        if van:
            body.lineTo(120, -190).quadTo(160, -186, 180, -150).lineTo(222, -50).quadTo(262, -40, 262, 10).lineTo(262, 60).close()
        else:
            body.lineTo(-160, -54).cubicTo(-120, -160, -90, -170, -40, -170).lineTo(60, -170).cubicTo(100, -170, 130, -110, 150, -54).lineTo(220, -44).quadTo(256, -36, 256, 10).lineTo(256, 60).close()
        c.drawPath(body, fill(h)); c.drawPath(body, line(INK, 7))
        c.drawRect(box(-250, 8, 258, 26), fill(light(h, .45)))
        wins = ([(-216, -156, -62, -56), (-40, -156, 128, -56)] if van else [(-124, -142, -14, -58), (4, -142, 112, -58)])
        for n, (a, b, x, y) in enumerate(wins):
            c.save(); r = rr(a, b, x, y, 14); c.clipRRect(r, doAntiAlias=True); c.drawRect(box(a, b, x, y), fill('#A9D8F2')); c.drawPath(poly((a, y), (a + 60, b), (a + 90, b), (a + 30, y)), fill('#FFFFFF', .35))
            if n == 1 and s.rider:
                c.save(); c.translate((a + x) / 2 + 2, y - 34 + 4 * math.sin(t * 6) * (s.face == 'sing')); c.rotate(5 * math.sin(t * 5) * (s.face == 'sing')); q = .54 if van else .44; c.scale(q, q); head(c, s.rider, s.face, t, gaze=(-.6, 0)); c.restore()
            c.restore(); c.drawRRect(r, line(INK, 6))
        if s.shape == 'taxi':
            c.drawRRect(rr(-44, -204, 58, -170, 8), fill('#FFF3C4')); c.drawRRect(rr(-44, -204, 58, -170, 8), line(INK, 5)); text(c, 'TAXI', 7, -177, font(FAT, 28), fill(INK))
            for i in range(12):
                c.drawRect(box(-240 + i * 40, 28 + (i % 2) * 0, -220 + i * 40, 44), fill(INK))
        c.drawOval(oval(250, 6, 11, 17), fill('#FFF3B0')); c.drawOval(oval(-246, 6, 9, 17), fill('#E4374F')); c.restore()
        for x in (-150, 156):
            c.drawCircle(x, 62, 50, fill(INK)); c.drawCircle(x, 62, 26, fill('#C9CDD6')); c.drawCircle(x, 62, 9, fill(INK))
    if s.far:                                        # 远处那排暗下去的车
        c.saveLayer(None, skia.Paint(ColorFilter=skia.ColorFilters.Blend(skia.ColorSetARGB(200, 74, 66, 96), skia.BlendMode.kSrcATop))); draw(c); c.restore()
    else:
        sticker(c, skia.Rect(-290, -230, 300, 130), draw, 0, 5)
    if s.brake:
        glow(c, -262, 6, 150, '#FF2F45', s.brake * (.75 + .25 * math.sin(t * 5 + s.seed)))
    if getattr(s, 'notes', 0) and s.face == 'sing':
        for i in range(4):
            k = (t * .55 + i / 4) % 1
            c.save(); c.translate(60 + 170 * k + 26 * math.sin(k * 9 + i), -210 - 230 * k); c.scale(.55, .55); c.rotate(12 * math.sin(k * 8 + i))
            c.saveLayerAlpha(None, round(255 * math.sin(k * math.pi))); ICONS['note'](c, 0, ''); c.restore(); c.restore()


def mirror(c, s, t, film):
    """后视镜里的你。"""
    def draw(c):
        c.drawPath(skia.Path().moveTo(0, -190).lineTo(0, -120), line('#7B7392', 20)); r = rr(-190, -124, 190, 100, 80)
        c.drawRRect(r, fill('#3C3A66'))
        c.save(); c.clipRRect(r, doAntiAlias=True); c.drawPath(poly((-190, 100), (-60, -124), (0, -124), (-130, 100)), fill('#FFFFFF', .12)); c.translate(0, 16); c.scale(.86, .86); head(c, 'you', s.face, t, blink=film.blink(t, 1), gaze=(s.look, .1)); c.restore()
        c.drawRRect(r, line(INK, 9))
    k = pop(s.enter); c.scale(k, k)
    sticker(c, skia.Rect(-220, -210, 220, 130), draw, 0, 5)
    label(c, 'you', 128, 44, '#FFD35C', INK, '#FFD35C')


def tagline(c, s, t, film):
    """指向某个东西的小标签。"""
    k = ease(s.enter)
    c.drawLine(0, 0, s.dx * k, s.dy * k, line('#FFD35C', 5)); label(c, s.text, 0, 46, '#FFD35C', INK, '#FFD35C')


def card(c, s, t, film):
    """挂着的小画面：图标加一行字。"""
    k = pop(s.enter)
    c.rotate((-3 if s.x < 540 else 3) + 1.5 * math.sin(t * 1.5 + s.seed)); c.scale(k, k)
    c.drawLine(0, -900, 0, -122, line(INK if styles.bare() else '#FFFFFF', 3, .8 if styles.bare() else .4)); frame_box(c, 128, 112, s.hue); c.drawRRect(rr(-16, -140, 16, -104, 5), fill('#E9B872')); c.drawRRect(rr(-16, -140, 16, -104, 5), line(INK, 4))
    def ic(c):
        c.save(); c.scale(1.35, 1.35); ICONS[s.icon](c, t, ''); c.restore()
    sticker(c, skia.Rect(-120, -110, 120, 110), ic, 3.2, 0)
    label(c, s.label, 134 if styles.bare() else 128, 56 if styles.bare() else 42, width=270 if styles.bare() else 250)


def ribbon(c, s, t, film):
    """双手举起的横幅，写着情绪的名字。"""
    k = pop(s.enter)
    c.scale(k, 1)
    def draw(c):
        for d in (-1, 1):
            p = poly((d * 330, -46), (d * 450, -20), (d * 410, 44), (d * 450, 112), (d * 330, 86)); c.drawPath(p, fill('#D9A441')); c.drawPath(p, line(INK, 6))
        r = rr(-370, -100, 370, 74, 14); c.drawRRect(r, fill('#FFF6DC')); c.drawRRect(r, line(INK, 7))
    sticker(c, skia.Rect(-480, -130, 480, 140), draw, 0, 6)
    text(c, s.text, 0, 10, fit(HAND, 150, s.text, 660), fill(INK)); text(c, s.sub, 0, 58, fit(HAND, 50, s.sub, 600), fill('#8A6D3B'))
    for i in range(7):
        a = i * .9 + .3; r = 440 + 20 * math.sin(t * 3 + i); q = 10 + 7 * math.sin(t * 5 + i * 2)
        x, y = math.cos(a) * r, -30 + math.sin(a) * 190
        c.drawPath(poly((x, y - q * 1.7), (x + q * .5, y - q * .5), (x + q * 1.7, y), (x + q * .5, y + q * .5), (x, y + q * 1.7), (x - q * .5, y + q * .5), (x - q * 1.7, y), (x - q * .5, y - q * .5)), fill('#FFD35C'))


def crossing(c, s, t, film):
    """斑马线上两排人相向而行，每个人头上都亮起自己的世界。"""
    for i in range(9):
        c.drawPath(poly((-520 + i * 130, 60), (-440 + i * 130, 60), (-470 + i * 140, 420), (-570 + i * 140, 420)), fill('#FFFFFF', .10))
    icons = ['book', 'cat', 'house', 'guitar', 'plane', 'heart', 'moon', 'tree', 'cup', 'star']
    for row, (y, q, v, n) in enumerate(((-90, .50, 60, 5), (330, .88, -96, 5))):
        gap = 330
        for i in range(n):
            x = (i * gap + 120 * row + t * v) % (n * gap) - n * gap / 2
            if abs(x) > 680:
                continue
            k = 0 if not row else pop(clamp((s.u - .8 - .28 * ((i * 2 + row) % 5)) / .35))
            c.save(); c.translate(x, y); c.scale(q, q)
            kid(c, pose_at('walk', t + i * .37), NAMES[(i + row * 4 + 1) % 8], ('calm', 'happy', 'flat', 'smug', 'worry')[(i + row) % 5], t, 1 if v > 0 else -1, blink=film.blink(t, i + row), gaze=(.6, 0))
            if k > 0:
                c.translate(0, -790); c.scale(k, k); c.translate(0, 6 * math.sin(t * 2 + i))
                glow(c, 0, 0, 190, '#FFD98A', .35); c.drawCircle(0, 0, 100, fill('#FFFFFF')); c.drawCircle(0, 0, 94, fill(INK)); c.drawCircle(0, 0, 88, fill('#FFF6DC')); c.drawCircle(-26, 122, 13, fill('#FFF6DC')); c.drawCircle(-14, 148, 7, fill('#FFF6DC'))
                sticker(c, skia.Rect(-90, -90, 90, 90), lambda c: ICONS[icons[(i * 3 + row) % 10]](c, t, ''), 2.6, 0)
            c.restore()


def typewriter(c, s, t, film):
    """打字机，纸一行行往上走。"""
    def draw(c):
        c.drawRect(box(-420, 116, 420, 150), fill('#8A5A3C')); c.drawRect(box(-420, 116, 420, 150), line(INK, 6))
        for x in (-380, 350):
            c.drawRect(box(x, 150, x + 30, 460), fill('#6E452E')); c.drawRect(box(x, 150, x + 30, 460), line(INK, 6))
        n = min(5, int(s.u * 2.2)); r = box(-104, -170 - n * 16, 104, 0); c.drawRect(r, fill('#FFF6DC')); c.drawRect(r, line(INK, 5))
        for i in range(n + 1):
            w = 150 if i < n else 150 * ((s.u * 2.2) % 1)
            c.drawLine(-76, -40 - (n - i) * 26, -76 + w, -40 - (n - i) * 26, line('#8A6D3B', 6))
        p = poly((-150, -20), (150, -20), (196, 116), (-196, 116)); c.drawPath(p, fill('#3E9C8F')); c.drawPath(p, line(INK, 7)); c.drawRRect(rr(-180, -34, 180, 4, 16), fill('#2C2A3E')); c.drawRRect(rr(-180, -34, 180, 4, 16), line(INK, 5))
        hit = int(t * 9) % 15
        for i in range(15):
            c.drawCircle(-112 + (i % 5) * 56, 34 + (i // 5) * 28 + (6 if i == hit else 0), 11, fill('#FFF6DC'))
    sticker(c, skia.Rect(-440, -300, 440, 480), draw, 0, 5)


def tome(c, s, t, film):
    """一本厚厚的词典。"""
    k = pop(s.enter)
    c.rotate(5 + 2 * math.sin(t * 1.4)); c.scale(k, k); glow(c, 0, 0, 420, '#B58BFF', .45)
    def draw(c):
        c.drawRRect(rr(-176, -232, 196, 246, 16), fill('#F1E4C6')); c.drawRRect(rr(-176, -232, 196, 246, 16), line(INK, 6))
        for i in range(5):
            c.drawLine(180 + i * 3, -210, 180 + i * 3, 228, line('#C9B68C', 1.5))
        c.drawRRect(rr(-190, -246, 176, 232, 16), fill('#7A3FB0')); c.drawRRect(rr(-190, -246, 176, 232, 16), line(INK, 7)); c.drawRect(box(-166, -240, -146, 226), fill('#5B2A8C')); c.drawRRect(rr(-128, -214, 152, 200, 10), line('#FFD35C', 5))
    sticker(c, skia.Rect(-220, -280, 230, 280), draw, 0, 6)
    for i, r in enumerate(s.lines):
        text(c, r, 12, -140 + i * 74, fit(HAND, 66, r, 250), fill('#FFD35C'))
    c.save(); c.translate(12, 140); c.scale(.55, .55); ICONS['moon'](c, t, ''); c.restore()


def campfire(c, s, t, film):
    glow(c, 0, -10, 520, '#FF9B4A', .55 + .06 * math.sin(t * 11))
    def draw(c):
        for a in (-14, 14):
            c.save(); c.translate(0, 74); c.rotate(a); c.drawRRect(rr(-120, -17, 120, 17, 16), fill('#8A5A3C')); c.drawRRect(rr(-120, -17, 120, 17, 16), line(INK, 6)); c.restore()
        c.save(); c.scale(2.1, 2.1); ICONS['flame'](c, t, ''); c.restore()
    sticker(c, skia.Rect(-170, -170, 170, 150), draw, 3.6, 0)
    for i in range(12):
        k = (t * .5 + noise(i, 2)) % 1
        c.drawCircle((noise(i, 3) - .5) * 170 + 30 * math.sin(k * 6 + i), -90 - 460 * k, 6 * (1 - k), fill('#FFD98A', 1 - k))


def stars_people(c, s, t, film):
    """星座连成手拉手的人。"""
    man = [(0, -122), (0, -40), (0, 50), (-46, 140), (46, 140), (-135, 10), (135, 10)]
    for i in range(3):
        x = (i - 1) * 270
        k = clamp(s.u / .35 - i * .35)
        c.drawCircle(x, -122, 38, line(day('#FFF3C4', '#D9982A'), 4, .7 * clamp(k * 2)))
        for n, (a, b) in enumerate((((0, -84), (0, 50)), ((0, 50), (-46, 140)), ((0, 50), (46, 140)), ((0, -40), (-135, 10)), ((0, -40), (135, 10)))):
            q = clamp(k * 3 - n * .4)
            if q > 0:
                c.drawLine(a[0] + x, a[1], lerp(a[0], b[0], q) + x, lerp(a[1], b[1], q), line(day('#FFF3C4', '#D9982A'), 4, .6))
        for n, (px, py) in enumerate(man):
            if k * 8 > n:
                glow(c, px + x, py, 40, day('#FFF3C4', '#D9982A'), .8 + .2 * math.sin(t * 3 + n)); c.drawCircle(px + x, py, 8, fill('#FFFFFF'))


def orbit(c, s, t, film, front):
    for r in (330, 470):
        p = line('#FFFFFF', 4, .30); p.setPathEffect(skia.DashPathEffect.Make([18, 16], t * 20))
        c.save(); c.clipRect(box(-700, 40, 700, 700) if front else box(-700, -700, 700, 40)); c.drawOval(oval(0, 40, r, r * .34), p); c.restore()
    for i in range(7):
        r = 330 if i % 2 else 470
        a = t * (.66 if i % 2 else .44) + i * math.tau / 7
        z = math.sin(a)
        if (z > 0) != front:
            continue
        q = (.58 + .12 * z) * pop(clamp(s.u / .3 - i * .2))
        c.save(); c.translate(r * math.cos(a), 40 + r * .34 * z); c.scale(q, q)
        if s.gray:
            c.saveLayerAlpha(skia.Rect(-190, -230, 190, 230), round(255 * (1 - .45 * s.gray)))
        sticker(c, skia.Rect(-180, -210, 180, 200), lambda c: head(c, NAMES[1 + i % 7], 'flat' if s.gray > .5 else 'happy', t, s.gray, film.blink(t, i)), 0, 5)
        if s.gray:
            c.restore()
        c.restore()


def orbit_front(c, s, t, film):
    """绕着你转的人，前半圈。gray 变成 1 就成了背景。"""
    orbit(c, s, t, film, True)


def orbit_back(c, s, t, film):
    """绕着你转的人，后半圈。"""
    orbit(c, s, t, film, False)


def frame(c, s, t, film):
    """取景框：你是主角，其他人是群演。"""
    k = ease(s.enter)
    w, h = lerp(620, 470, k), lerp(640, 470, k)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.drawPath(skia.Path().moveTo(sx * w, sy * (h - 110)).lineTo(sx * w, sy * h).lineTo(sx * (w - 110), sy * h), line('#FFFFFF', 12, k))
    if math.sin(t * 5) > -.3:
        c.drawCircle(-w + 58, -h + 64, 16, fill('#E4374F', k))
    text(c, s.text, -w + 92, -h + 84, font(HAND, 62), fill('#FFFFFF', k), 'left')


def camera(c, s, t, film):
    """老式摄影机，aim 从 -1 到 1 表示镜头朝向，光束照向那一边。"""
    a = s.aim if abs(s.aim) > .08 else .08
    c.save(); c.scale(a, 1)
    c.drawPath(poly((130, -20), (560, 300), (180, 740), (100, 40)), linear((120, 0), (330, 560), [(0, '#FFF0C8', .42), (1, '#FFF0C8', 0)])); c.restore()
    def draw(c):
        c.save(); c.scale(a, 1)
        for x, r in ((-62, 54), (46, 44)):
            c.save(); c.translate(x, -104); c.rotate(t * 120); c.drawCircle(0, 0, r, fill('#E9E2F2')); c.drawCircle(0, 0, r, line(INK, 6))
            for i in range(3):
                c.drawCircle(math.cos(i * 2.094) * r * .52, math.sin(i * 2.094) * r * .52, r * .2, fill(INK))
            c.restore()
        r = rr(-114, -64, 98, 76, 14); c.drawRRect(r, fill('#4E9FE0')); c.drawRRect(r, line(INK, 7)); p = poly((98, -18), (156, -54), (156, 62), (98, 30)); c.drawPath(p, fill('#F6B93B')); c.drawPath(p, line(INK, 6)); c.drawCircle(-66, 4, 14, fill('#E4374F' if math.sin(t * 6) > 0 else '#FFB3BF')); c.restore()
    sticker(c, skia.Rect(-200, -190, 200, 110), draw, 0, 5)


def tower(c, s, t, film):
    """夜里的公寓楼：每扇窗里都是别人的人生。zoom 控制远近，mine 是你那扇窗。"""
    W_, H_ = 250, 290
    for r in range(-6, 7):
        for q in range(-7, 8):
            x, y = q * W_, r * H_
            if abs(x * s.zoom + s.x - 540) > 640 + 130 * s.zoom or abs(y * s.zoom) > 1000:
                continue
            i = abs(q * 7 + r * 13)
            mine = q == 0 and r == 0 and not s.extra
            c.save(); c.scale(s.zoom, s.zoom); c.translate(x, y)
            c.drawRect(box(-W_ / 2, -H_ / 2, W_ / 2, H_ / 2), fill(day('#2A2140', '#F4EFE6') if (q + r) % 2 else day('#2E2447', '#ECE5D9')))
            lit = clamp((s.u - .1 - noise(i, 3) * .9) / .3) if not mine else 1
            hue = ('#5B4A8C', '#8C5A3C', '#3C7A6E', '#8C3F5C', '#3F5F9C')[i % 5]
            hue = day(hue, light(hue, .62))
            c.drawRRect(rr(-98, -112, 98, 106, 8), fill(day('#FFFFFF', INK) if mine else day('#B9AFCF', '#8D86A0'))); c.drawRRect(rr(-91, -105, 91, 99, 5), fill(mix(day('#15101F', '#D3DAE6'), '#D98A3C' if mine else hue, lit)))
            if lit > .3:
                c.save(); c.clipRRect(rr(-91, -105, 91, 99, 5), doAntiAlias=True); glow(c, 0, -90, 190, '#FFE3A8', .5 * lit)
                c.save(); c.translate(-34 if not mine and s.extra else 0, 160); c.scale(.42, .42)
                kid(c, pose_at(('hello', 'hooray', 'hips', 'think', 'hold', 'stand')[i % 6] if not mine else s.pose, t), 'you' if mine else NAMES[1 + i % 7], ('happy', 'calm', 'laugh', 'smug')[i % 4] if not mine else 'happy', t, outline=False)
                c.restore()
                if not mine:
                    c.save(); c.translate(58, 38); c.scale(.72, .72)
                    if s.extra:
                        head_ = .34; c.scale(head_ / .72, head_ / .72); head(c, 'you', 'flat', t, 1.0)
                    else:
                        ICONS[('cat', 'guitar', 'book', 'cup', 'heart', 'star', 'tree')[i % 7]](c, t, '')
                    c.restore()
                c.restore()
            c.drawLine(-91, 99, 91, 99, line(INK, 6)); c.drawRect(box(-108, 104, 108, 120), fill('#6F5F96')); c.restore()


def cafe(c, s, t, film):
    """咖啡车：遮阳棚、菜单灯串、冒热气的杯子。"""
    for i in range(12):
        x = -560 + i * 100
        c.drawCircle(x, -560 + 26 * math.sin(i * 1.1), 13, fill('#FFD98A', .7 + .3 * math.sin(t * 3 + i))); glow(c, x, -560 + 26 * math.sin(i * 1.1), 60, '#FFD98A', .5)
    c.drawPath(smooth([(-560 + i * 100, -574 + 26 * math.sin(i * 1.1)) for i in range(12)]), line('#8A7FA6', 4))
    def draw(c):
        r = rr(240, -10, 620, 320, 12); c.drawRRect(r, fill('#C4577A')); c.drawRRect(r, line(INK, 7)); c.drawRRect(rr(215, -40, 640, 0, 10), fill('#F1E4C6')); c.drawRRect(rr(215, -40, 640, 0, 10), line(INK, 6)); c.drawRect(box(262, -330, 278, -40), fill('#F1E4C6'))
        for i in range(5):
            p = skia.Path().moveTo(214 + i * 80, -400).lineTo(294 + i * 80, -400).lineTo(294 + i * 80, -330).arcTo(40, 40, 0, skia.Path.kSmall_ArcSize, skia.PathDirection.kCW, 214 + i * 80, -330).close(); c.drawPath(p, fill('#F6B93B' if i % 2 else '#FFF6DC')); c.drawPath(p, line(INK, 5))
        c.save(); c.translate(336, -100); c.scale(1.15, 1.15); ICONS['cup'](c, t, ''); c.restore()
    sticker(c, skia.Rect(190, -430, 700, 340), draw, 3.4, 0)


def selfie(c, s, t, film):
    """陌生人的旅行自拍（手机屏幕），背景里小小的人是你。"""
    k = pop(s.enter)
    c.rotate(-5 + 1.1 * math.sin(t * .9)); c.scale(k, k)
    c.drawRRect(rr(-356, -500, 356, 500, 66), fill('#FFFFFF')); c.drawRRect(rr(-347, -491, 347, 491, 60), fill(INK))
    c.save(); c.clipRRect(rr(-318, -440, 318, 440, 34), doAntiAlias=True)
    c.drawRect(box(-318, -440, 318, 440), linear((0, -440), (0, 200), [(0, '#5EB3EC', 1), (1, '#CDEBFA', 1)]))
    for x, y, w, h in ((-190, 130, 330, 420), (150, 130, 380, 500)):
        c.drawPath(poly((x - w / 2, y), (x, y - h), (x + w / 2, y)), fill('#7C8FC4')); c.drawPath(poly((x - w * .16, y - h * .68), (x, y - h), (x + w * .16, y - h * .68), (x + w * .05, y - h * .61), (x - w * .04, y - h * .7)), fill('#FFFFFF'))
    c.drawPath(skia.Path().moveTo(-318, 90).quadTo(-60, 20, 318, 130).lineTo(318, 440).lineTo(-318, 440).close(), fill('#F4FAFF'))
    for i in range(24):
        y = (noise(i, 2) * 880 + t * 60) % 880 - 440
        c.drawCircle(-318 + 636 * noise(i, 1) + 12 * math.sin(t + i), y, 5, fill('#FFFFFF', .9))
    c.save(); c.translate(232 - 10 * math.sin(t * 1.2), 216); c.scale(.21, .21); c.rotate(-8); kid(c, pose_at('arms_out', t), 'you', 'wow', t); c.restore()
    c.save(); c.translate(-130, 640); c.scale(1.06, 1.06); kid(c, pose_at('hooray', t), 'rosa', 'laugh', t); c.restore()
    c.save(); c.translate(96, 690); c.scale(1.0, 1.0); kid(c, pose_at('hello', t), 'omar', 'happy', t); c.restore(); c.restore()
    c.drawCircle(0, -466, 9, fill('#4A4458'))
    if getattr(s, 'mark', None) and t > s.mark:
        q = ease((t - s.mark) / .4)
        c.drawPath(skia.Path().addArc(oval(230, 150, 86, 100), -90, 359 * q), line('#E4374F', 12))
        if q > .9:
            c.save(); c.translate(230, 24); label(c, 'you', 0, 46, '#FFD35C', INK, '#FFD35C'); c.restore()


def thought(c, s, t, film):
    """记忆：气泡里装着你。"""
    k = pop(s.enter)
    for i, r in enumerate((13, 22)):
        c.drawCircle(-150 + i * 34, 206 - i * 44, r * k + 5, fill(INK)); c.drawCircle(-150 + i * 34, 206 - i * 44, r * k, fill('#FFFFFF'))
    c.scale(k, k)
    blobs = [(-120, 20, 84), (-50, -56, 98), (66, -52, 94), (134, 22, 82), (20, 56, 100), (-60, 60, 80)]
    for d, h in ((9, INK), (0, '#FFFFFF')):
        for x, y, r in blobs:
            c.drawCircle(x + 5 * math.sin(t * 1.5 + x), y, r + d, fill(h))
    c.save(); c.translate(-34, 6); c.scale(.72, .72); head(c, 'you', 'happy', t); c.restore()
    c.save(); c.translate(100, -34); s_ = 1 + .1 * math.sin(t * 5); c.scale(s_, s_); c.drawPath(heart_path(.9), fill('#E4576B')); c.drawPath(heart_path(.9), line(INK, 5)); c.restore()


def tag(c, s, t, film):
    """胸牌。"""
    k = pop(s.enter); c.scale(k, k); c.rotate(-4)
    c.drawRRect(rr(-158, -86, 158, 92, 24), fill('#FFFFFF')); c.drawRRect(rr(-152, -80, 152, 86, 20), fill(INK)); c.drawRRect(rr(-146, -74, 146, 80, 16), fill('#FFFFFF')); c.save(); c.clipRRect(rr(-146, -74, 146, 80, 16), doAntiAlias=True); c.drawRect(box(-146, -74, 146, -18), fill('#4E9FE0')); c.restore()
    text(c, s.sub, 0, -32, fit(HAND, 46, s.sub, 270), fill('#FFFFFF')); text(c, s.text, 0, 58, fit(HAND, 92, s.text, 270), fill(INK))


def shock(c, s, t, film):
    """惊叹号和放射线。"""
    k = pop(s.u / .25)
    for d in (-1, 1):
        c.save(); c.translate(d * 390, -150); c.rotate(d * 12 + 4 * math.sin(t * 16)); c.scale(k, k); p = poly((-20, -110), (20, -110), (10, 20), (-10, 20)); pen = line('#FFFFFF', 18); c.drawPath(p, pen); c.drawCircle(0, 56, 23, fill('#FFFFFF')); c.drawPath(p, fill('#FFD35C')); c.drawCircle(0, 56, 15, fill('#FFD35C')); c.restore()
    for i in range(16):
        a = i * math.tau / 16
        r = 400 + 22 * math.sin(t * 9 + i * 2)
        c.drawLine(math.cos(a) * r, math.sin(a) * r * 1.1, math.cos(a) * (r + 90 * k), math.sin(a) * (r + 90 * k) * 1.1, line('#FFFFFF', 6, .35))


def spot(c, s, t, film):
    """舞台灯带星星招牌。"""
    k = ease(s.enter)
    c.drawPath(poly((-46, -1500), (46, -1500), (230, 0), (-230, 0)), linear((0, -1000), (0, 0), [(0, '#FFF3D0', .06), (1, '#FFF3D0', .30 * k)])); c.drawOval(oval(0, 0, 250, 40), fill('#FFF3D0', .28 * k))


def badge(c, s, t, film):
    """头顶的主角星星。"""
    k = pop(s.enter); c.translate(0, 7 * math.sin(t * 3 + s.seed)); c.scale(k, k)
    sticker(c, skia.Rect(-90, -90, 90, 90), lambda c: ICONS['star'](c, t, ''), 3.4, 5)


PROPS = {f.__name__: f for f in (place, title, panel, city, road, car, mirror, tagline, card, ribbon, crossing, typewriter, tome, campfire, stars_people, orbit_back, orbit_front, frame, camera, tower,
                                 cafe, selfie, thought, tag, shock, spot, badge)}
DEFAULTS = {'place': dict(y=1300, scene='home', board='', people=True, work=0.0, alert=1.0), 'orbit_back': dict(gray=0.0), 'orbit_front': dict(gray=0.0), 'camera': dict(aim=1.0), 'tower': dict(zoom=1.0, extra=0, pose='hello'), 'title': dict(burst=False), 'car': dict(far=False, brake=0.0, hue='#E4576B', rider='', face='flat', shape='mini'),
            'mirror': dict(face='flat', look=0.0), 'tagline': dict(dx=0, dy=80, text=''), 'card': dict(hue='#2C3568', label=''), 'tag': dict(sub='hello, my name is', text='???'), 'ribbon': dict(sub=''),
            'panel': dict(look='you', pal='', palPose='hello', palFace='happy', icon='', board='', people=False, work=1.0, alert=1.0, burst=False, labelAt=-1, scene='window', pose='reach', face='wow', hue='#2F4FB0', label='')}
