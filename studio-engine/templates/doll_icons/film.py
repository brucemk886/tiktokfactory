"""S02 发光人偶：黑底上的发光木偶小人，每说到一个关键词就在头顶弹出一个发光图标，字幕在最上方。"""
import math
from types import SimpleNamespace

import numpy as np
import skia

from core import timing

from ..scene_kit import glow as light
from ..scene_kit.casts import pack, recast
from . import species
from .icons import ICONS, WIDE, cross, rr
from .kit import clamp, col, draw_text, ease, fill, font, line, parse_marked, pop, text_width, wrap

SIZES = {'9:16': (1080, 1920)}
# ground 是地面高度；rows 是 1–5 个图标各自的中心位置（占画面宽、高的比例）和半径。
LAYOUT = {
    '9:16': dict(ground=1520, actor=1.2, cap_y=330, cap=168, cap_w=.86,
                 rows={1: ((.5, .385),), 2: ((.28, .385), (.72, .385)), 3: ((.2, .385), (.5, .385), (.8, .385)),
                       4: ((.27, .33), (.73, .33), (.27, .462), (.73, .462)),
                       5: ((.2, .33), (.5, .33), (.8, .33), (.33, .462), (.67, .462))},
                 size={1: 170, 2: 150, 3: 122, 4: 114, 5: 106},
                 places={'left': .20, 'right': .785, 'nearleft': .31, 'nearright': .69, 'farleft': .15, 'farright': .835,
                         'pairleft': .365, 'pairright': .635, 'solo': .5, 'expert': .5}),
}
EYES = ('open', 'closed', 'happy', 'sad')
MOVES = ('idle', 'bounce', 'shiver', 'nod', 'shake', 'slump', 'lean')
# 手的位置：离身体边缘的横向距离、高度占身高的比例。inn 是朝向另一个人的手。
ARMS = {
    'down': dict(inn=(16, .22), out=(16, .22)),
    'up': dict(inn=(56, .98), out=(56, .98)),
    'wave': dict(inn=(64, .92), out=(16, .22)),
    'reach': dict(inn=(92, .50), out=(16, .24)),
    'hold': dict(inn=(62, .38), out=(16, .22)),
    'point': dict(inn=(66, .86), out=(16, .22)),
    'think': dict(inn=(-52, .60), out=(16, .24)),
    'hug': dict(inn=(-78, .34), out=(-70, .42)),
    'shrug': dict(inn=(62, .52), out=(62, .52)),
}
CAST = {
    'a': dict(shape='tall', color='#8FF0D2', top='tuft'),
    'b': dict(shape='round', color='#FFA58F', top='leaf'),
}


def shade(h, k):
    """k<1 变暗，k>1 向白色靠。"""
    v = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    v = [x * k if k <= 1 else x + (255 - x) * (k - 1) for x in v]
    return '#' + ''.join(f'{round(x):02X}' for x in v)


def body_size(who):
    """(身体宽, 总高, 头半径横, 头半径竖)"""
    if who.get('kind'):
        return species.SIZES[who['kind']]
    return (166, 452, 58, 66) if who['shape'] == 'tall' else (226, 356, 74, 64)


def hands(who, arms, side):
    """两只手的位置（内侧、外侧）。side=1 表示另一个人在右边。"""
    w, h = body_size(who)[:2]
    (ix, iy), (ox, oy) = arms
    return (side * (w / 2 + ix), -h * iy), (-side * (w / 2 + ox), -h * oy)


def wear(c, kind, w, neck, body, trim):
    """身上的图案，已经裁在身体里面。"""
    if kind == 'stripes':
        for y in range(int(neck) + 70, 0, 58):
            c.drawLine(-w, y, w, y, line(trim, 24))
    elif kind == 'dots':
        for i, y in enumerate(range(int(neck) + 72, 0, 50)):
            for x in range(-3, 4):
                c.drawCircle(x * 56 + 28 * (i % 2), y, 11, fill(trim))
    elif kind == 'overall':
        c.drawRect(skia.Rect.MakeLTRB(-w, neck + 150, w, 0), fill(trim)); c.drawRRect(rr(-w * .26, neck + 92, w * .26, neck + 170, 12), fill(trim))
        for s in (-1, 1):
            c.drawLine(s * w * .20, neck + 100, s * w * .32, neck - 10, line(trim, 15)); c.drawCircle(s * w * .20, neck + 106, 7, fill(shade(body, 1.7)))
    elif kind == 'vest':
        for s in (-1, 1):
            c.drawPath(skia.Path().moveTo(s * w, neck - 10).lineTo(s * 14, neck - 10).lineTo(s * 40, neck + 90).lineTo(s * 30, 0).lineTo(s * w, 0).close(), fill(trim))
        for y in (112, 158):
            c.drawCircle(0, neck + y, 7, fill(trim))
    elif kind == 'tie':
        c.drawPath(skia.Path().moveTo(-14, neck + 4).lineTo(14, neck + 4).lineTo(8, neck + 32).lineTo(24, neck + 132).lineTo(0, neck + 160).lineTo(-24, neck + 132).lineTo(-8, neck + 32).close(), fill(trim))
    elif kind == 'heart':
        y = neck + 128
        c.drawPath(skia.Path().moveTo(0, y + 36).cubicTo(-62, y - 6, -34, y - 46, 0, y - 16).cubicTo(34, y - 46, 62, y - 6, 0, y + 36).close(), fill(trim))
    elif kind == 'zigzag':
        for y in (104, 146):
            p = skia.Path().moveTo(-w * .7, neck + y)
            for i in range(1, 12):
                p.lineTo(-w * .7 + i * 26, neck + y + (24 if i % 2 else 0))
            c.drawPath(p, line(trim, 12))


FRONTS = ('beanie', 'cap', 'bow', 'band', 'fringe', 'flower')


def crest(c, kind, hx, hy, body, trim, t, seed, front=False):
    """头顶的造型：耳朵、触角、发型这类画在头后面，帽子、蝴蝶结这类画在头前面。"""
    sway = math.sin(t * 2.5 + seed)
    if front:
        if kind == 'beanie':
            c.drawPath(skia.Path().moveTo(-hx * .98, -hy * .36).cubicTo(-hx, -hy * 1.62, hx, -hy * 1.62, hx * .98, -hy * .36).close(), fill(trim)); c.drawRRect(rr(-hx * 1.06, -hy * .62, hx * 1.06, -hy * .30, 11), fill(shade(trim, 1.4))); c.drawCircle(0, -hy * 1.38, 16, fill(shade(trim, 1.4)))
        elif kind == 'cap':
            c.drawPath(skia.Path().moveTo(-hx * .98, -hy * .40).cubicTo(-hx, -hy * 1.5, hx, -hy * 1.5, hx * .98, -hy * .40).close(), fill(trim)); c.drawRRect(rr(-hx * .2, -hy * .54, hx * 1.62, -hy * .34, 9), fill(shade(trim, .78))); c.drawCircle(0, -hy * 1.2, 8, fill(shade(trim, 1.4)))
        elif kind == 'bow':
            c.save(); c.translate(hx * .46, -hy * .86); c.rotate(22 + 4 * sway)
            for s in (-1, 1):
                c.drawPath(skia.Path().moveTo(0, 0).lineTo(s * 40, -24).quadTo(s * 50, 0, s * 40, 24).close(), fill(trim))
            c.drawCircle(0, 0, 11, fill(shade(trim, 1.4))); c.restore()
        elif kind == 'band':
            c.save(); p = skia.Path(); p.addOval(skia.Rect.MakeLTRB(-hx, -hy, hx, hy)); c.clipPath(p, doAntiAlias=True); c.drawLine(-hx, -hy * .52, hx, -hy * .52, line(trim, 17)); c.restore()
        elif kind == 'fringe':
            c.drawPath(skia.Path().moveTo(-hx * 1.03, hy * .02).cubicTo(-hx * 1.12, -hy * 1.42, hx * 1.12, -hy * 1.42, hx * 1.03, hy * .02).quadTo(hx * .8, -hy * .44, hx * .3, -hy * .50).quadTo(-hx * .5, -hy * .52, -hx * 1.03, hy * .02).close(), fill(trim))
        elif kind == 'flower':
            c.save(); c.translate(-hx * .5, -hy * .84); c.rotate(10 * sway)
            for i in range(5):
                c.save(); c.rotate(i * 72); c.drawCircle(0, -15, 12, fill(trim)); c.restore()
            c.drawCircle(0, 0, 9, fill('#FFE27A')); c.restore()
        return
    if kind == 'bunny':
        for s in (-1, 1):
            c.save(); c.translate(s * hx * .42, -hy * .78); c.rotate(s * (10 + 5 * sway)); c.drawOval(skia.Rect.MakeLTRB(-18, -92, 18, 14), fill(body)); c.drawOval(skia.Rect.MakeLTRB(-8, -76, 8, -6), fill(trim)); c.restore()
    elif kind == 'cat':
        for s in (-1, 1):
            c.save(); c.scale(s, 1)
            for q, h in ((1, body), (.52, trim)):
                p = skia.Path().moveTo(hx * .56 - 28 * q, -hy * .72 + 6 * q).lineTo(hx * .72 + 2 * sway, -hy * .92 - 44 * q).lineTo(hx * .56 + 30 * q, -hy * .52 + 6 * q).close(); pen = line(h, 12 * q); pen.setStyle(skia.Paint.kStrokeAndFill_Style); c.drawPath(p, pen)
            c.restore()
    elif kind == 'bear':
        for s in (-1, 1):
            c.drawCircle(s * hx * .74, -hy * .78, 25, fill(body)); c.drawCircle(s * hx * .74, -hy * .78, 13, fill(trim))
    elif kind == 'antenna':
        for s in (-1, 1):
            x = s * (30 + 4 * sway); c.drawPath(skia.Path().moveTo(s * 14, -hy + 8).quadTo(s * 14, -hy - 26, x, -hy - 44), line(body, 8)); c.drawCircle(x, -hy - 46, 12, fill(trim))
    elif kind == 'bun':
        c.drawCircle(2 * sway, -hy - 16, 30, fill(trim))
    elif kind == 'puffs':
        for s in (-1, 1):
            c.drawCircle(s * hx * .86, -hy * .80, 32 + sway, fill(trim))
    elif kind == 'curls':
        for a in range(-100, 101, 25):
            r = math.radians(a); c.drawCircle(math.sin(r) * hx * .92, -math.cos(r) * hy * .92, 25, fill(trim))
    elif kind == 'mohawk':
        for i, a in enumerate((-34, -17, 0, 17, 34)):
            c.save(); c.rotate(a + 2 * sway); c.drawLine(0, -hy + 8, 0, -hy - (22 if i in (0, 4) else 34 if i != 2 else 42), line(trim, 21)); c.restore()
    elif kind == 'pony':
        c.drawPath(skia.Path().moveTo(-hx * .2, -hy * .98).cubicTo(-hx * 1.5, -hy * 1.5, -hx * 1.9 + 5 * sway, -hy * .2, -hx * 1.6 + 7 * sway, hy * .5).cubicTo(-hx * 1.3, hy * .1, -hx * 1.2, -hy * .3, -hx * .7, -hy * .5).close(), fill(trim))


def buddy(c, who, eyes, gaze, t, seed, arms, side, tilt=0, slump=0):
    """木偶小人：悬空的圆头、圆顶身体、两只小圆手。原点在脚底。"""
    if who.get('kind'):
        return species.creature(c, who, eyes, gaze, t, seed, hands(who, arms, side), tilt, slump)
    w, h, hx, hy = body_size(who)
    body, ink = who['color'], '#14151F'
    neck = -h + hy * 2 + 12                         # 身体顶端
    coat = who.get('outfit') == 'coat'
    torso = '#F4F5FA' if coat else body
    top = 60 if who['shape'] == 'tall' else 96
    b = skia.Path().moveTo(-w / 2, 0).lineTo(-w / 2, neck + top)
    b.cubicTo(-w / 2, neck + top * .2, -w * .30, neck, 0, neck)
    b.cubicTo(w * .30, neck, w / 2, neck + top * .2, w / 2, neck + top)
    b.lineTo(w / 2, 0); b.close()
    c.drawPath(b, fill(torso))
    c.save(); c.clipPath(b, doAntiAlias=True)
    if coat:
        c.drawPath(skia.Path().moveTo(-34, neck - 4).lineTo(0, neck + 92).lineTo(34, neck - 4).close(), fill(shade(body, .55)))
        c.drawLine(0, neck + 92, 0, 0, line('#A9ADC2', 5))
        c.drawRRect(rr(26, neck + 120, 62, neck + 128, 4), fill('#A9ADC2'))
        c.drawLine(38, neck + 104, 38, neck + 122, line('#FF8E9C', 6))
        for y in (0, 48):
            c.drawCircle(-16, neck + 128 + y, 6, fill('#A9ADC2'))
    elif who.get('wear'):
        wear(c, who['wear'], w, neck, body, who.get('trim') or shade(body, .62))
    elif who['shape'] == 'tall':                    # 高个子胸前一条斜挎带，矮个子一个肚兜圆
        c.drawLine(-w * .5, neck + 30, w * .5, neck + 190, line(shade(body, .62), 15))
        c.drawCircle(w * .10, neck + 126, 15, fill(shade(body, 1.65)))
    else:
        c.drawOval(skia.Rect.MakeLTRB(-w * .30, neck + 82, w * .30, neck + 82 + 128), fill(shade(body, 1.55)))
    c.restore()
    for hand, s in zip(hands(who, arms, side), (side, -side)):
        sx, sy = s * (w / 2 - 14), neck + top * .72 + 14
        reach = math.hypot(hand[0] - sx, hand[1] - sy)
        out = s * max(0, 150 - reach) * .30
        arm = skia.Path().moveTo(sx, sy).quadTo((sx + hand[0]) / 2 + out, (sy + hand[1]) / 2 + max(0, 130 - reach) * .3, *hand)
        c.drawPath(arm, line('#0A0B10', 36)); c.drawPath(arm, line(torso, 25))
        c.drawCircle(*hand, 20, fill(shade(body, 1.4)))
    if who.get('wear') == 'scarf':
        tail = who.get('trim') or shade(body, .62); c.drawLine(-side * 30, neck + 22, -side * 40, neck + 92, line(shade(tail, .82), 26)); c.drawRRect(rr(-w * .36, neck + 2, w * .36, neck + 38, 18), fill(tail))
    # 头
    c.save(); c.translate(0, -h + hy + slump * 16); c.rotate(tilt)
    kind = who.get('top')
    crest(c, kind, hx, hy, body, who.get('trim') or shade(body, .62), t, seed)
    if kind == 'tuft':
        for a, r in ((-30, 26), (2, 36), (34, 24)):
            c.save(); c.rotate(a + 5 * math.sin(t * 2.6 + seed)); c.drawLine(0, -hy + 6, 0, -hy - r, line(body, 15)); c.restore()
    elif kind == 'leaf':
        c.drawLine(0, -hy + 4, 0, -hy - 22, line('#7BE39A', 8))
        for s in (-1, 1):
            c.save(); c.translate(0, -hy - 20); c.rotate(s * (48 + 9 * math.sin(t * 2.4 + seed)))
            c.drawOval(skia.Rect.MakeLTRB(-12, -42, 12, 2), fill('#7BE39A')); c.restore()
    elif kind == 'grey':
        for s in (-1, 1):
            for dx, dy, r in ((.94, .02, 17), (.86, -.36, 17), (.62, -.68, 16)):
                c.drawCircle(s * hx * dx, hy * dy, r, fill('#E9EAF4'))
    if who.get('head') == 'square':
        c.drawRRect(rr(-hx, -hy, hx, hy, 34), fill(body))
    else:
        c.drawOval(skia.Rect.MakeLTRB(-hx, -hy, hx, hy), fill(body))
    if kind in FRONTS:
        crest(c, kind, hx, hy, body, who.get('trim') or shade(body, .62), t, seed, True)
    if who.get('blush'):
        for s in (-1, 1):
            c.drawOval(skia.Rect.MakeLTRB(s * hx * .66 + gaze[0] * .6 - 11, 13, s * hx * .66 + gaze[0] * .6 + 11, 26), fill(who['blush']))
    gx, gy = gaze
    blink = (t + seed * 1.37) % 3.1
    lid = 1 - math.sin(clamp(blink / .17) * math.pi) * .92 if blink < .17 else 1
    gap = 23 if who['shape'] == 'tall' else 29
    for s in (-1, 1):
        x, y = s * gap + gx, gy - 2
        if eyes == 'closed':
            c.drawLine(x - 12, y, x + 12, y, line(ink, 6))
        elif eyes == 'happy':
            c.drawPath(skia.Path().moveTo(x - 13, y + 6).quadTo(x, y - 14, x + 13, y + 6), line(ink, 6.5))
        else:
            c.drawOval(skia.Rect.MakeLTRB(x - 9.5, y - 14 * lid, x + 9.5, y + 14 * lid), fill(ink))
            if eyes == 'sad':
                c.drawLine(x - 12 * s - 3 * s, y - 27, x + 12 * s, y - 19, line(ink, 5.5))
        if coat:
            c.drawCircle(x, y, 20, line(ink, 5))
    if coat:
        c.drawLine(gx - 4, gy - 2, gx + 4, gy - 2, line(ink, 5))
    c.restore()


def build(script, words, duration):
    """分镜 → 带秒数的场景和字幕。"""
    shots = script['shots']
    scenes, captions = [], []
    places = LAYOUT['9:16']['places']
    for i, (data, (spoken, start, end)) in enumerate(zip(shots, timing.split(shots, words, duration)), 1):
        where = f'shot {i}'
        body = {k: v for k, v in data.items() if k not in ('say', 'phrases', 'lead', 'set')}
        sc = dict(timing.resolve(body, spoken, start, end, where), start=start, end=end)
        for a in sc.get('actors', []):
            a.setdefault('at', start)
            if a.get('place') not in places:
                raise ValueError(f'{where}: unknown place {a.get("place")}')
            for d in a.get('do', []):
                if (d.get('eyes', 'open') not in EYES or d.get('arms', 'down') not in ARMS
                        or d.get('go', 'left') not in places or d.get('move', 'idle') not in MOVES):
                    raise ValueError(f'{where}: unknown action {d}')
        for it in sc.get('items', []):
            if it['icon'] != 'yarn' and it['icon'] not in ICONS:
                raise ValueError(f'{where}: unknown icon {it["icon"]}')
        scenes.append(sc)
        captions += phrase_captions(data.get('phrases') or auto_phrases(spoken), spoken, where)
    for a, b in zip(captions, captions[1:] + [{'start': duration + 1}]):
        a['end'] = b['start']
    return scenes, captions


def auto_phrases(spoken, limit=3, chars=20):
    """没写 phrases 时：按标点断开，每句最多 3 个词。"""
    out, cur = [], []
    for w in spoken:
        if cur and len(' '.join(cur)) + 1 + len(w['text']) > chars:
            out.append(' '.join(cur))
            cur = []
        cur.append(w['text'].strip('.,?!;:'))
        if w['stop'] or len(cur) == limit:
            out.append(' '.join(cur))
            cur = []
    return out + ([' '.join(cur)] if cur else [])


def phrase_captions(phrases, spoken, where):
    out, at = [], 0
    for p in phrases:
        written = [timing.plain(w) for w in p.split() if timing.plain(w)]
        if [timing.plain(w['text']) for w in spoken[at:at + len(written)]] != written:
            raise ValueError(f'{where}: caption "{p}" does not match the narration')
        out.append({'start': spoken[at]['start'], 'text': p})
        at += len(written)
    if at != len(spoken):
        raise ValueError(f'{where}: captions stop before the end of the narration')
    return out


class Film:
    def __init__(self, script, words, duration, ratio):
        self.W, self.H = SIZES[ratio]
        self.layout = SimpleNamespace(width=self.W, height=self.H)
        self.L = LAYOUT[ratio]
        self.accent = script.get('accent') or '#FFFFFF'
        chosen = pack(__file__, script); self.world = chosen.get('world')
        base = {**CAST, **chosen['cast']}
        self.L = {**self.L, **{k: v for k, v in chosen.get('layout', {}).items() if k != 'places'}}
        self.L['places'] = {**self.L['places'], **chosen.get('layout', {}).get('places', {})}
        if chosen.get('mirror'):
            self.L['places'] = {k: 1 - v for k, v in self.L['places'].items()}
        up = chosen.get('layout', {}).get('icons_up', 0); self.L['rows'] = {n: [(x, y - up) for x, y in r] for n, r in self.L['rows'].items()}
        self.cast = {**base, **{k: {**base.get(k, base['a']), **v} for k, v in script.get('cast', {}).items()}}
        if chosen.get('world'):
            used = {a['id'] for s in script['shots'] for a in s.get('actors', [])}
            self.cast = recast(chosen, script, used | {'a', 'b', 'g1', 'g2'}, ('color', 'scale', 'glasses'))
        if self.world:
            self.cast = {k: {**v, 'scale': min(v.get('scale', 1), 1.1)} for k, v in self.cast.items()}      # 再高就碰到字幕了
        two = [self.cast[k]['color'] for k in 'ab']                         # 合照图标里的两个人跟着角色换颜色
        self.pair = {} if two == [CAST[k]['color'] for k in 'ab'] else {'pair': [shade(v, .86) for v in two]}
        self.scenes, self.caps = build(script, words, duration)
        self.cache = {}
        self.stage = self.backdrop()
        n = np.random.default_rng(3).integers(0, 5, (self.H, self.W), np.uint8)
        self.grain = np.dstack([n, n, n, np.zeros_like(n)])
        for i, sc in enumerate(self.scenes):
            self.arrange(sc)
            prev = {a['id']: a for a in self.scenes[i - 1].get('actors', [])} if i else {}
            for a in sc.get('actors', []):           # 上个镜头还在场的人不重新出场，从原地走到新位置
                p = prev.get(a['id'])
                a['_from'] = p if p and p.get('out') is None and a['at'] < sc['start'] + .3 else None
            now = {a['id'] for a in sc.get('actors', []) if a['_from']}
            if i:
                self.scenes[i - 1]['_stay'] = now
        self.scenes[-1]['_stay'] = set()
        for sc in self.scenes:
            for a in sc.get('actors', []):
                a['_sc'] = sc

    def backdrop(self):
        """近黑的背景和一块灰色椭圆地面。"""
        if self.world:
            return species.stage(self.world, self.W, self.H, self.L['ground'])
        s = skia.Surface(self.W, self.H)
        with s as c:
            c.clear(col('#030305'))
            c.drawRect(skia.Rect.MakeWH(self.W, self.H), skia.Paint(Dither=True, Shader=skia.GradientShader.MakeRadial(
                (self.W / 2, self.H * .5), self.H * .52, [col('#0E1017'), col('#030305')])))
            g = self.L['ground']
            c.drawOval(skia.Rect.MakeLTRB(-90, g - 62, self.W + 90, g + 62), fill('#26262B'))
        return s.makeImageSnapshot()

    def arrange(self, sc):
        """图标按出现顺序放进固定的格子，格子数看这个镜头一共有几个图标。"""
        icons = [i for i in sc.get('items', []) if i['icon'] != 'yarn']
        n = min(5, len(icons))
        sc['_icons'] = []
        for k, it in enumerate(icons):
            x, y = self.L['rows'][n][k % n]
            if n > 3 and y > .4 and len(sc.get('actors', [])) > 1:      # 两边都站人时，下面一排往中间收，不碰到头
                x = .5 + (.115 if x > .5 else -.115)
            sc['_icons'].append((it, it.get('x', x) * self.W, it.get('y', y) * self.H, self.L['size'][n] * it.get('size', 1)))

    # ----- 角色 -----
    def pose(self, sc, a, t):
        """角色此刻的位置、手势、表情和身体动作。"""
        L = self.L
        x, arms, eyes = L['places'][a['place']], ARMS[a.get('arms', 'down')], a.get('eyes', 'open')
        cur, name, move, since = [*arms['inn'], *arms['out']], a.get('arms', 'down'), a.get('move', 'idle'), sc['start']
        step = lean = 0

        def walk(x0, x1, at, T):
            nonlocal step, lean
            k = ease((t - at) / T)
            if 0 < k < 1:
                n = max(2, round(abs(x1 - x0) * 14))
                step = abs(math.sin((t - at) / T * math.pi * n)) * 22
                lean = (1 if x1 > x0 else -1) * 5 * math.sin(k * math.pi)
            return x0 + (x1 - x0) * k
        if a.get('_from'):
            x0, _, arms0, eyes0, *_ = self.pose(a['_from']['_sc'], a['_from'], sc['start'])
            if abs(x0 - x) > .01:
                x = walk(x0, x, sc['start'], .45)
            k = ease((t - sc['start']) / .25)
            cur = [p + (q - p) * k for p, q in zip([*arms0[0], *arms0[1]], cur)]
        steps = [d for d in a.get('do', []) if d['at'] <= t]
        yarn = next((i for i in sc.get('items', []) if i['icon'] == 'yarn'), None)
        if yarn and yarn['at'] - .12 <= t:
            steps = sorted(steps + [{'at': yarn['at'] - .12, 'arms': 'hold'}], key=lambda d: d['at'])
        for d in steps:
            eyes = d.get('eyes', eyes)
            if d.get('move'):
                move, since = d['move'], d['at']
            if d.get('arms'):
                k = pop((t - d['at']) / .3)
                n = ARMS[d['arms']]
                cur = [p + (q - p) * k for p, q in zip(cur, [*n['inn'], *n['out']])]
                name, since = d['arms'], d['at']
            if d.get('go'):
                x = walk(x, L['places'][d['go']], d['at'], d.get('for', .5))
        # 手势自己会动
        s = math.sin
        u = t - since
        if name == 'wave':
            cur[0] += 24 * s(u * 13)
        elif name == 'up':
            cur[1] += .05 * s(u * 11); cur[3] += .05 * s(u * 11 + .6)
        elif name == 'point':
            cur[0] += 9 * s(u * 7); cur[1] += .02 * s(u * 7)
        elif name == 'think':
            cur[1] += .018 * s(u * 6)
        elif name == 'shrug':
            cur[1] += .035 * s(u * 5); cur[3] += .035 * s(u * 5)
        elif name == 'hug':
            cur[1] += .012 * s(u * 3); cur[3] += .012 * s(u * 3)
        elif name == 'hold':
            cur[1] += .02 * s(t * 2.4)
        else:
            cur[1] += .014 * s(t * 2.1); cur[3] += .014 * s(t * 2.1 + 1)
        return x, step, ((cur[0], cur[1]), (cur[2], cur[3])), eyes, move, u, lean

    def stand(self, sc, a, t):
        """这个角色此刻怎么站；还没出场或已离场返回 None。"""
        u = 9 if a.get('_from') else t - a['at']
        if u < 0 or (a.get('out') is not None and t > a['out'] + .7):
            return None
        who = self.cast.get(a['id'], CAST['a'])
        x, step, arms, eyes, move, mu, lean = self.pose(sc, a, t)
        others = [self.L['places'][o['place']] for o in sc['actors'] if o is not a]
        me = self.L['places'][a['place']]
        side = 1 if (others and others[0] > me) or (not others and me < .55) else -1
        alpha = ease(u / .2)
        if a.get('out') is not None:                 # 离场：转身越走越淡
            k = clamp((t - a['out']) / .7)
            alpha *= 1 - ease(k)
            x += (.16 if me > .5 else -.16) * ease(k)
            step = max(step, abs(math.sin(k * math.pi * 3)) * 20 if 0 < k < 1 else 0)
        jump = math.sin(mu * 6.2) ** 2 * 46 if move == 'bounce' else 0
        if self.world and a.get('out') is None:      # 新造型比木偶宽，尾巴、菌盖和外侧的手也要留在画面里
            tail, k = {'puffer': 92, 'shroom': 100}.get(who.get('kind'), 30), self.L['actor'] * who.get('scale', 1)
            inn, out = ((body_size(who)[0] / 2 + max(tail, hand[0] + 30) + (34 if move == 'lean' else 8)) * k / self.W for hand in arms)
            left, right = (out, inn) if side > 0 else (inn, out)
            x = clamp(x, left + .012, 1 - right - .012)
        return SimpleNamespace(who=who, x=x * self.W, y=self.L['ground'] + 8 - (step + jump), s=self.L['actor'] * who.get('scale', 1),
                               grow=pop(u / .28), side=side, arms=arms, eyes=eyes, move=move, mu=mu, lean=lean, alpha=alpha, jump=jump)

    def actor(self, c, sc, a, t):
        p = self.stand(sc, a, t)
        if not p:
            return
        seed = sum(map(ord, a['id']))
        h = body_size(p.who)[1] * p.s
        gx, gy = 7 * p.side, 0
        nod = 0
        for it, ix, iy, _ in sc['_icons']:           # 眼睛跟着新出现的图标
            if t > it['at']:
                k = ease((t - it['at']) / .18)
                dx, dy = ix - p.x, iy - (p.y - h * .85)
                n = math.hypot(dx, dy) or 1
                gx += (13 * dx / n - gx) * k
                gy += (11 * dy / n - gy) * k
                nod += math.sin(clamp((t - it['at']) / .3) * math.pi)
        s = math.sin
        rot, dx, sq, tilt, slump = 1.6 * s(t * 1.5 + seed) + p.lean, 0, 0, 3.2 * s(t * 1.1 + seed * 2), 0
        if p.move == 'shiver':
            dx = 4 * s(t * 47)
        elif p.move == 'nod':
            tilt += p.side * 7 * abs(s(p.mu * 5)); slump = .5 * abs(s(p.mu * 5))
        elif p.move == 'shake':
            gx += 12 * s(p.mu * 9); tilt += 5 * s(p.mu * 9)
        elif p.move == 'slump':
            slump = ease(p.mu / .4) * 1.1; tilt += p.side * 9 * ease(p.mu / .4); sq = .05 * ease(p.mu / .4)
        elif p.move == 'lean':
            rot += p.side * (6 + 2 * s(p.mu * 3)) * ease(p.mu / .4)
        elif p.move == 'bounce':
            sq = .06 * (1 - ease(p.jump / 24)) * ease(p.mu / .2)
        br = s(t * 2.4 + seed)
        # 脚下一小片同色的光
        r = 190 * p.s
        c.save(); c.translate(p.x, self.L['ground'] + 6); c.scale(1, .2)
        c.drawCircle(0, 0, r, skia.Paint(Shader=skia.GradientShader.MakeRadial((0, 0), r, [col(p.who['color'], .34 * p.alpha), col(p.who['color'], 0)])))
        c.restore()
        c.save()
        c.translate(p.x + dx, p.y); c.rotate(rot); c.scale(p.s, p.s * p.grow)
        c.scale(1 + .010 * br + .03 * nod + sq, 1 - .010 * br - .035 * nod - sq)
        if p.alpha < 1:
            c.saveLayerAlpha(None, round(255 * p.alpha))
        buddy(c, p.who, p.eyes, (gx, gy), t, seed, p.arms, p.side, tilt, slump)
        if p.alpha < 1:
            c.restore()
        c.restore()

    def yarn(self, c, sc, it, t):
        """两只手之间的发光红线：先抽出来，再随两人距离绷紧或下垂。"""
        ends = [self.stand(sc, a, t) for a in sc['actors'][:2]]
        if t < it['at'] or len(ends) < 2 or None in ends:
            return
        pts = []
        for p in ends:
            hx, hy = hands(p.who, p.arms, p.side)[0]
            pts.append((p.x + hx * p.s, p.y + hy * p.s))
        (x0, y0), (x1, y1) = pts
        k = ease((t - it['at']) / .35)
        d = abs(x1 - x0) / self.W
        sag = min(130, abs(x1 - x0) * clamp(.42 - d * .5, .05, .3)) * (1 + .08 * math.sin(t * 2.4))
        wob = 9 * math.exp(-1.6 * max(0, t - it['at'] - .3)) + 2
        q = lambda v: (x0 + (x1 - x0) * v, y0 + (y1 - y0) * v + sag * 4 * v * (1 - v) + wob * math.sin(v * math.pi * 3) * math.sin(t * 14))
        p = skia.Path().moveTo(x0, y0)
        for i in range(1, 41):
            p.lineTo(*q(i / 40 * k))
        c.drawPath(p, line('#FF6B78', 10))
        if k >= 1:                                  # 一个光点沿着线来回跑
            c.drawCircle(*q(.5 - .5 * math.cos(t * 3)), 13, fill('#FFE1E4'))

    # ----- 图标 -----
    def icon(self, c, n, entry, t):
        it, x, y, R = entry
        u = t - it['at']
        if u < 0:
            return
        if it.get('out') is not None and t > it['out']:
            k = 1 - ease((t - it['out']) / .2)
        else:
            k = pop(u / .3)
        if k <= 0:
            return
        fn = ICONS[it['icon']][0]
        x_u = t - it['cross'] if it.get('cross') is not None else -1
        dim = 1 - .45 * ease(x_u / .2)
        z = R / 60 / max(1, WIDE.get(it['icon'], 1) * .72) * (.80 if self.world else 1)      # 有底托时整体收小，上下两排不碰到
        c.save()
        c.translate(x + (7 * math.sin(x_u * 60) * (1 - x_u / .25) if 0 < x_u < .25 else 0), y + 9 * math.sin(t * 1.9 + n * 1.7))
        c.rotate(2.2 * math.sin(t * 1.4 + n * 2) + 10 * math.exp(-5 * u) * math.sin(u * 16)); c.scale(z * k, z * k)
        if self.world:
            species.frame(c, self.world, 60 * max(1, WIDE.get(it['icon'], 1) * .72), t)
        c.save()
        if self.world and it.get('label'):
            c.translate(0, 6)
        if dim < 1:
            c.saveLayerAlpha(None, round(255 * dim))
        if it.get('label'):
            c.translate(0, -12)
        fn(c, {**it, **self.pair, 'u': u, 't': t})
        if it.get('label') and not self.world:
            f = font('BebasNeue-Regular', 30)
            f_w = f.measureText(it['label'])
            c.drawString(it['label'], -f_w / 2, 78, f, fill('#FFFFFF'))
        if dim < 1:
            c.restore()
        c.restore()
        if self.world and it.get('label'):                       # 有底托时标签做成小牌子，压在底托下沿
            f = font('BebasNeue-Regular', 34); w = f.measureText(it['label']) / 2 + 13
            y = 60 * max(1, WIDE.get(it['icon'], 1) * .72) * 1.16
            c.drawRRect(rr(-w, y - 20, w, y + 22, 12), fill('#FFFFFF')); c.drawString(it['label'], 13 - w, y + 13, f, fill('#1B1440'))
        if x_u >= 0:
            cross(c, x_u, 54)
        c.restore()

    # ----- 字幕 -----
    def caption(self, c, t):
        cur = next((q for q in self.caps if q['start'] <= t < q['end']), None)
        if not cur:
            return
        W, L, key = self.W, self.L, cur['start']
        h = 560
        if key not in self.cache:
            words, size = parse_marked(cur['text']), L['cap']
            f = font('BebasNeue-Regular', size)
            lines, w = wrap(words, f, 3, W * L['cap_w'], 2)
            if w > W * L['cap_w']:
                size *= W * L['cap_w'] / w
                f.setSize(size)
            sp = f.measureText(' ') + 6
            sf = skia.Surface(W, h)
            with sf as q:
                def text(paint):
                    for i, ws in enumerate(lines):
                        x = W / 2 - (sum(text_width(s, f, 3) for s, _ in ws) + sp * (len(ws) - 1)) / 2
                        y = h / 2 + (i - (len(lines) - 1) / 2) * size * .92 + size * .35
                        for s, hot in ws:
                            draw_text(q, s, x, y, f, paint(self.accent if hot else '#FFFFFF'), 3)
                            x += text_width(s, f, 3) + sp
                for sigma, a in ((42, .42), (13, .5)):
                    q.saveLayer(None, skia.Paint(ImageFilter=skia.ImageFilters.Blur(sigma, sigma), Alphaf=a))
                    text(fill); q.restore()
                text(fill)
            self.cache[key] = sf.makeImageSnapshot()
        k = ease((t - cur['start']) / .12)
        c.save(); c.translate(W / 2, L['cap_y']); c.scale(.93 + .07 * k, .93 + .07 * k)
        c.drawImage(self.cache[key], -W / 2, -h / 2, skia.SamplingOptions(skia.FilterMode.kLinear), skia.Paint(Alphaf=.35 + .65 * k))
        c.restore()

    def content(self, c, sc, t, stay=()):
        for i, e in enumerate(sc['_icons']):
            self.icon(c, i, e, t)
        for a in sc.get('actors', []):
            if a['id'] not in stay:
                self.actor(c, sc, a, t)
        if not stay:
            for it in sc.get('items', []):
                if it['icon'] == 'yarn':
                    self.yarn(c, sc, it, t)

    def at(self, t):
        t += 1e-4       # 帧时间和分镜时间相等时算作已开始
        n = max(i for i, s in enumerate(self.scenes) if s['start'] <= t)
        sc = self.scenes[n]
        W, H = self.W, self.H
        rec = skia.PictureRecorder()
        r = rec.beginRecording(skia.Rect.MakeWH(W, H))
        u = (t - sc['start']) / .2
        if n and u < 1:                              # 上个镜头里不留下的东西淡出
            old = self.scenes[n - 1]
            r.saveLayerAlpha(None, round(255 * (1 - ease(u))))
            self.content(r, old, t, old['_stay'])
            r.restore()
        self.content(r, sc, t)
        pic = rec.finishRecordingAsPicture()
        small = skia.Surface(W // 4, H // 4)         # 发光：整层缩小、模糊，再加亮叠回去
        with small as q:
            q.scale(.25, .25); q.drawPicture(pic)
        glow = small.makeImageSnapshot()
        px, surface = light.canvas(W, H)
        c = surface.getCanvas()
        c.clear(skia.ColorBLACK)
        c.drawImage(self.stage, 0, 0)
        if self.world:
            species.drift(c, self.world, W, H, t)
        lin = skia.SamplingOptions(skia.FilterMode.kLinear)
        soft = skia.Surface(W // 4, H // 4)          # 在小图上模糊，再放大，比在全尺寸上模糊快很多
        wide = skia.Surface(W // 8, H // 8)          # 铺得宽的那层再缩一半，看不出差别
        with wide as q:
            q.clear(skia.ColorBLACK); q.drawImageRect(glow, skia.Rect.MakeWH(W // 8, H // 8), lin, skia.Paint(ImageFilter=skia.ImageFilters.Blur(7, 7)))
        with soft as q:
            q.drawImageRect(wide.makeImageSnapshot(), skia.Rect.MakeWH(W // 4, H // 4), lin, skia.Paint(Alphaf=.40, BlendMode=skia.BlendMode.kPlus))
            q.drawImage(glow, 0, 0, lin, skia.Paint(ImageFilter=skia.ImageFilters.Blur(4, 4), Alphaf=.34, BlendMode=skia.BlendMode.kPlus))
        light.lift(px, soft.makeImageSnapshot())
        c.drawPicture(pic)
        self.caption(c, t)
        light.add(px, self.grain)
        return light.frame(px)
