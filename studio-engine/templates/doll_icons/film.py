"""S02 纸艺双人小剧场：两个剪纸角色站在纸山后面，每说到一个关键词就从上方垂下一张图标卡片，字幕写在前景的纸山上。"""
import math
from types import SimpleNamespace

import numpy as np
import skia

from core import timing

from .icons import ICONS, WIDE, cross, rr
from .kit import clamp, col, draw_text, ease, fill, font, line, parse_marked, pop, text_width, wrap

SIZES = {'9:16': (1080, 1920), '16:9': (1920, 1080)}
# 每种比例一套构图。ground 是角色被前景纸山挡住的高度；cards 是 1–5 张卡片各自的高度。
LAYOUT = {
    '16:9': dict(ground=.735, actor=1.0, card=112, cap_y=.878, cap=122, cap_w=.84, cap_lines=1,
                 heights={1: (.29,), 2: (.25, .33), 3: (.23, .36, .23), 4: (.22, .37, .22, .37), 5: (.2, .37, .2, .37, .2)},
                 places={'left': .15, 'right': .85, 'nearleft': .27, 'nearright': .73, 'farleft': .09, 'farright': .91,
                         'pairleft': .13, 'pairright': .285, 'solo': .17, 'expert': .15}),
    '9:16': dict(ground=.635, actor=1.12, card=112, cap_y=.745, cap=142, cap_w=.86, cap_lines=2,
                 heights={1: (.225,), 2: (.19, .25), 3: (.165, .275, .165), 4: (.155, .29, .155, .29), 5: (.15, .29, .15, .29, .15)},
                 places={'left': .21, 'right': .78, 'nearleft': .29, 'nearright': .7, 'farleft': .13, 'farright': .86,
                         'pairleft': .29, 'pairright': .7, 'solo': .5, 'expert': .5}),
}
# 天空、圆盘、远山、前山、字幕重点色
SETS = {
    'dawn': ('#FFDDB8', '#FFB07C', '#F08A72', '#2C4A73', '#FFD25E'),
    'mint': ('#CDEBDD', '#FFF1BE', '#74C2A9', '#1D5A5C', '#FFD25E'),
    'lilac': ('#E3D8F8', '#FFD3DE', '#AE95E0', '#46367C', '#FFD25E'),
    'sunny': ('#FFEDB0', '#FFFBEA', '#FFBE4D', '#A63F2C', '#FFE07A'),
    'rain': ('#C9D1DD', '#E8ECF2', '#97A4BA', '#434D63', '#B8D8F2'),
}
EYES = ('open', 'closed', 'happy', 'sad')
# 手的位置：离身体边缘的横向距离、高度占身高的比例。in 是朝向另一个人的手。
ARMS = {
    'down': dict(inn=(20, .10), out=(20, .10)),
    'up': dict(inn=(62, 1.02), out=(62, 1.02)),
    'wave': dict(inn=(66, .98), out=(20, .10)),
    'reach': dict(inn=(92, .50), out=(20, .12)),
    'hold': dict(inn=(66, .36), out=(20, .10)),
    'think': dict(inn=(-46, .50), out=(20, .12)),
    'hug': dict(inn=(-70, .30), out=(-70, .34)),
    'shrug': dict(inn=(72, .44), out=(72, .44)),
}
CAST = {
    'a': dict(shape='tall', color='#4B8DF0', top='tuft', knit='#FFD25E'),
    'b': dict(shape='round', color='#FF7A5C', top='leaf', knit='#FFE9D2'),
}


def shade(h, k):
    """k<1 变暗，k>1 向白色靠。"""
    v = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    v = [x * k if k <= 1 else x + (255 - x) * (k - 1) for x in v]
    return '#' + ''.join(f'{round(x):02X}' for x in v)


def hill(W, H, y, amp, seed):
    """手撕纸山的上边缘。"""
    p = skia.Path().moveTo(-20, H + 20)
    for i in range(0, 121):
        x = W * i / 120
        n = math.sin(i * .058 + seed) * amp + math.sin(i * .9 + seed * 3) * 1.6 + math.sin(i * 2.3 + seed) * 1.3
        p.lineTo(x * 1.02 - W * .01, H * y + n)
    p.lineTo(W + 20, H + 20)
    p.close()
    return p


def paper(sigma=9, dy=7, a=.30):
    return skia.Paint(ImageFilter=skia.ImageFilters.DropShadow(0, dy, sigma, sigma, col('#1B1530', a)))


def layers(W, H, L, name, fibre):
    """一套场景的三层纸：天空、远山、前山。只画一次。"""
    sky, disc, far, front, _ = SETS[name]
    out = []
    for part in range(3):
        s = skia.Surface(W, H)
        with s as c:
            if part == 0:
                c.clear(col(sky))
                R = min(W, H) * (.40 if W > H else .46)
                cx, cy = W * .5, H * (.50 if W > H else .40)
                for r, h in ((1.42, shade(sky, 1.35)), (1.2, shade(disc, 1.45)), (1, disc)):
                    c.saveLayer(None, paper(14, 5, .13)); c.drawCircle(cx, cy, R * r, fill(h)); c.restore()
            else:
                y, amp, seed, h = (L['ground'] - .055, H * .022, 1.1, far) if part == 1 else (L['ground'] + .012, H * .010, 3.6, front)
                p = hill(W, H, y, amp, seed)
                c.saveLayer(None, paper(16, -5, .28))
                c.save(); c.translate(0, -9); c.drawPath(p, fill(shade(h, 1.55))); c.restore()
                c.drawPath(p, fill(h))
                c.restore()
            c.drawImage(fibre, 0, 0, skia.SamplingOptions(), skia.Paint(BlendMode=skia.BlendMode.kSrcATop))
        out.append(s.makeImageSnapshot())
    return out


def fibre_image(W, H):
    """纸纹：固定的细颗粒，叠在每层纸上。"""
    rng = np.random.default_rng(5)
    n = rng.normal(0, 1, (H, W)) + np.repeat(np.repeat(rng.normal(0, 1, (H // 3 + 1, W // 3 + 1)), 3, 0), 3, 1)[:H, :W]
    a = np.clip(np.abs(n) * 7, 0, 26).astype(np.uint8)
    img = np.zeros((H, W, 4), np.uint8)
    img[..., :3] = np.where(n > 0, a, 0)[..., None]      # 预乘：亮纤维是白色，暗纤维是黑色
    img[..., 3] = a
    return skia.Image.fromarray(img.copy(), colorType=skia.kRGBA_8888_ColorType)


def body_size(who):
    return (188, 450) if who['shape'] == 'tall' else (262, 316)


def hands(who, arms, side):
    """两只手的位置（内侧、外侧）。side=1 表示另一个人在右边。"""
    w, h = body_size(who)
    (ix, iy), (ox, oy) = arms
    return (side * (w / 2 + ix), -h * iy), (-side * (w / 2 + ox), -h * oy)


def buddy(c, who, eyes, gaze, t, seed, arms, side):
    """原点在纸山边缘；身体往下多画一截，被前景挡住。"""
    w, h = body_size(who)
    body, dark = who['color'], shade(who['color'], .82)
    ink = '#1C1B2B'
    if who['shape'] == 'tall':
        b = skia.Path().addRRect(rr(-w / 2, -h, w / 2, 190, w / 2))
        fy, knit_y = -h + 118, -h * .47
    else:
        b = skia.Path().moveTo(-w / 2, 190)
        b.lineTo(-w / 2 - 6, -h * .42)
        b.cubicTo(-w / 2, -h * .86, -w * .30, -h, 0, -h)
        b.cubicTo(w * .30, -h, w / 2, -h * .86, w / 2 + 6, -h * .42)
        b.lineTo(w / 2, 190); b.close()
        fy, knit_y = -h + 122, -h * .36
    top = who.get('top')
    if top == 'tuft':
        for a, r in ((-34, 48), (0, 60), (34, 48)):
            c.save(); c.translate(0, -h + 26); c.rotate(a)
            c.drawRRect(rr(-15, -r - 14, 15, 10, 15), fill(shade(body, .55))); c.restore()
    elif top == 'leaf':
        c.drawLine(0, -h + 8, 0, -h - 26, line('#2E7D5B', 9))
        for s in (-1, 1):
            c.save(); c.translate(0, -h - 24); c.rotate(s * (38 + 5 * math.sin(t * 2.2 + seed)))
            c.drawOval(skia.Rect.MakeLTRB(-15, -52, 15, 2), fill('#4DBB85' if s < 0 else '#3BA474')); c.restore()
    elif top == 'cap':
        c.drawPath(skia.Path().moveTo(-w * .42, -h + 52).cubicTo(-w * .4, -h - 34, w * .4, -h - 34, w * .42, -h + 52), fill(shade(body, .6)))
    elif top == 'grey':
        for s in (-1, 1):
            for dx, dy, r in ((w * .47, 74, 24), (w * .43, 42, 24), (w * .30, 18, 22)):
                c.drawCircle(s * dx, -h + dy, r, fill('#EDEAF4'))
    c.drawPath(b, fill(body))
    c.save(); c.clipPath(b, doAntiAlias=True)
    knit = who.get('knit')
    if knit:
        c.drawRect(skia.Rect.MakeLTRB(-w, knit_y, w, 200), fill(knit))
        if who['shape'] == 'tall':
            for i in range(6):
                c.drawRect(skia.Rect.MakeLTRB(-w, knit_y + 26 + i * 48, w, knit_y + 46 + i * 48), fill(shade(body, .62)))
        else:
            for i in range(4):
                for j in range(-3, 4):
                    c.drawCircle(j * 46 + (i % 2) * 23, knit_y + 34 + i * 36, 8, fill(body))
        c.drawRect(skia.Rect.MakeLTRB(-w, knit_y - 9, w, knit_y + 9), fill(shade(knit, .88)))
    c.drawRect(skia.Rect.MakeLTRB(w / 2 - 22, -h, w / 2 + 20, 200), fill('#1B1530', .07))
    c.restore()
    if who.get('outfit') == 'coat':
        for s in (-1, 1):
            c.drawPath(skia.Path().moveTo(0, knit_y + 20).lineTo(s * 32, knit_y + 2).lineTo(s * 32, knit_y + 40).close(), fill('#E8413C'))
        c.drawCircle(0, knit_y + 21, 8, fill('#B92E2B'))
    # 手臂
    for hand, s in zip(hands(who, arms, side), (side, -side)):
        sh = (s * (w / 2 - 12), -h * (.40 if who['shape'] == 'tall' else .34))
        dist = math.hypot(hand[0] - sh[0], hand[1] - sh[1])
        bend = max(0, 150 - dist) * .55 + 12
        mid = ((sh[0] + hand[0]) / 2 + s * bend, (sh[1] + hand[1]) / 2 + bend * .5)
        c.drawPath(skia.Path().moveTo(*sh).quadTo(*mid, *hand), line(dark, 34))
        c.drawCircle(*hand, 22, fill(shade(body, 1.18)))
    # 脸
    gx, gy = gaze
    blink = (t + seed * 1.37) % 3.9
    lid = 1 - math.sin(clamp(blink / .16) * math.pi) * .94 if blink < .16 else 1
    for s in (-1, 1):
        x = s * 35 + gx * .35
        if eyes in ('closed', 'happy'):
            d = 13 if eyes == 'closed' else -15
            c.drawPath(skia.Path().moveTo(x - 17, fy - d * .3).quadTo(x, fy + d, x + 17, fy - d * .3), line(ink, 7))
        else:
            c.drawOval(skia.Rect.MakeLTRB(x - 24, fy - 29 * lid, x + 24, fy + 29 * lid), fill('#FFFFFF'))
            if lid > .5:
                c.drawCircle(x + gx, fy + gy, 13, fill(ink))
                c.drawCircle(x + gx + 4, fy + gy - 5, 4, fill('#FFFFFF'))
            if eyes == 'sad':
                c.drawLine(x - 18, fy - (50 if s > 0 else 36), x + 18, fy - (36 if s > 0 else 50), line(ink, 7))
        if who.get('outfit') == 'coat':
            c.drawCircle(x, fy, 33, line(ink, 6))
        c.drawOval(skia.Rect.MakeXYWH(s * 66 - 15 if who['shape'] == 'tall' else s * 84 - 17, fy + 26, 32, 19), fill('#FF4F4A', .28))
    mx, my = gx * .4, fy + 48
    if eyes == 'happy':
        m = skia.Path().moveTo(mx - 20, my - 4).quadTo(mx, my + 2, mx + 20, my - 4).cubicTo(mx + 18, my + 26, mx - 18, my + 26, mx - 20, my - 4)
        c.drawPath(m, fill('#7A2230')); c.drawPath(m, line('#7A2230', 4))
    elif eyes == 'sad':
        c.drawPath(skia.Path().moveTo(mx - 15, my + 9).quadTo(mx, my - 7, mx + 15, my + 9), line(ink, 6.5))
    else:
        c.drawPath(skia.Path().moveTo(mx - 14, my - 2).quadTo(mx, my + 11, mx + 14, my - 2), line(ink, 6.5))


def build(script, words, duration):
    """分镜 → 带秒数的场景和字幕。"""
    shots = script['shots']
    scenes, captions = [], []
    for i, (data, (spoken, start, end)) in enumerate(zip(shots, timing.split(shots, words, duration)), 1):
        where = f'shot {i}'
        body = {k: v for k, v in data.items() if k not in ('say', 'phrases', 'lead')}
        sc = dict(timing.resolve(body, spoken, start, end, where), start=start, end=end)
        for a in sc.get('actors', []):
            a.setdefault('at', start)
            if a.get('place') not in LAYOUT['9:16']['places']:
                raise ValueError(f'{where}: unknown place {a.get("place")}')
            for d in a.get('do', []):
                if d.get('eyes', 'open') not in EYES or d.get('arms', 'down') not in ARMS or d.get('go', 'left') not in LAYOUT['9:16']['places']:
                    raise ValueError(f'{where}: unknown action {d}')
        for it in sc.get('items', []):
            if it['icon'] != 'yarn' and it['icon'] not in ICONS:
                raise ValueError(f'{where}: unknown icon {it["icon"]}')
        sc.setdefault('set', list(SETS)[(i - 1) % len(SETS)])
        if sc['set'] not in SETS:
            raise ValueError(f'{where}: unknown set {sc["set"]}')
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
        self.accent = script.get('accent')
        self.cast = {**CAST, **{k: {**CAST.get(k, CAST['a']), **v} for k, v in script.get('cast', {}).items()}}
        self.scenes, self.caps = build(script, words, duration)
        fibre = fibre_image(self.W, self.H)
        self.sets = {n: layers(self.W, self.H, self.L, n, fibre) for n in {s['set'] for s in self.scenes}}
        self.cache = {}
        for sc in self.scenes:
            self.arrange(sc)

    # ----- 排版 -----
    def arrange(self, sc):
        """卡片在角色之间的空处自动排开，高低错落；yarn 不占位置。"""
        cards = [i for i in sc.get('items', []) if i['icon'] != 'yarn']
        wide = self.W > self.H
        lo, hi = .06, .94
        if wide:
            xs = [self.L['places'][a['place']] for a in sc.get('actors', [])]
            xs += [self.L['places'][d['go']] for a in sc.get('actors', []) for d in a.get('do', []) if d.get('go')]
            lo = max([x for x in xs if x < .5], default=.0) + .085
            hi = min([x for x in xs if x > .5], default=1.0) - .085
        size = self.L['card'] * sc.get('card', 1)
        want = [2 * size * WIDE.get(i['icon'], 1) + 44 for i in cards]
        room, need = (hi - lo) * self.W, sum(want) + 12 * (len(want) - 1)
        if wide and room < need < .9 * self.W:      # 两人靠得近时，卡片可以越到头顶上方
            mid = clamp((lo + hi) / 2, .05 + need / self.W / 2, .95 - need / self.W / 2)
            lo, room = mid - need / self.W / 2, need
        gap = min(70 if wide else 60, max(0, (room - sum(want)) / max(1, len(cards))))
        # 竖版放不下一排时，靠高低两层错开，允许左右间距小于卡宽
        squeeze = min(1, room / sum(want)) if cards else 1
        x = lo * self.W + (room - sum(want) * squeeze - gap * (len(cards) - 1)) / 2
        hs = self.L['heights'].get(len(cards), self.L['heights'][5])
        sc['_cards'] = []
        for n, (it, w) in enumerate(zip(cards, want)):
            x += w * squeeze / 2
            sc['_cards'].append((it, x, self.H * hs[n % len(hs)], size))
            x += w * squeeze / 2 + gap

    # ----- 角色 -----
    def pose(self, sc, a, t):
        """角色此刻的位置、手势、表情。"""
        L = self.L
        x, arms, eyes = L['places'][a['place']], ARMS[a.get('arms', 'down')], a.get('eyes', 'open')
        cur = [*arms['inn'], *arms['out']]
        steps = [d for d in a.get('do', []) if d['at'] <= t]
        yarn = next((i for i in sc.get('items', []) if i['icon'] == 'yarn'), None)
        if yarn and yarn['at'] - .12 <= t:
            steps = sorted(steps + [{'at': yarn['at'] - .12, 'arms': 'hold'}], key=lambda d: d['at'])
        step = 0
        for d in steps:
            eyes = d.get('eyes', eyes)
            if d.get('arms'):
                k = ease((t - d['at']) / .22)
                n = ARMS[d['arms']]
                cur = [p + (q - p) * k for p, q in zip(cur, [*n['inn'], *n['out']])]
            if d.get('go'):
                T = d.get('for', .5)
                k = ease((t - d['at']) / T)
                x += (L['places'][d['go']] - x) * k
                if 0 < k < 1:
                    step = abs(math.sin((t - d['at']) / T * math.pi * 3)) * 16
        return x, step, ((cur[0], cur[1]), (cur[2], cur[3])), eyes

    def stand(self, sc, a, t):
        """(角色, x, y, 缩放, 朝向, 手势, 表情)；还没出场或已离场返回 None。"""
        u = t - a['at']
        if u < 0 or (a.get('out') is not None and t > a['out'] + .5):
            return None
        who = self.cast[a['id']] if a['id'] in self.cast else CAST['a']
        x, step, arms, eyes = self.pose(sc, a, t)
        s = self.L['actor'] * who.get('scale', 1)
        rise = 1 - pop(u / .24)
        if a.get('out') is not None:
            rise = max(rise, ease((t - a['out']) / .45) * 1.25)
        h = body_size(who)[1]
        others = [self.L['places'][o['place']] for o in sc['actors'] if o is not a]
        side = 1 if (others and others[0] > self.L['places'][a['place']]) or (not others and self.L['places'][a['place']] < .55) else -1
        return who, x * self.W, self.H * self.L['ground'] + (rise * (h + 60) - step) * s, s, side, arms, eyes

    def actor(self, c, sc, a, t):
        st = self.stand(sc, a, t)
        if not st:
            return
        who, x, y, s, side, arms, eyes = st
        seed = sum(map(ord, a['id']))
        gx, gy = 6 * side, 0
        for it, ix, iy, _ in sc['_cards']:
            if t > it['at']:
                k = ease((t - it['at']) / .18)
                dx, dy = ix - x, iy - (y - body_size(who)[1] * .75 * s)
                n = math.hypot(dx, dy) or 1
                gx += (10 * dx / n - gx) * k
                gy += (12 * dy / n - gy) * k
        nod = sum(math.sin(clamp((t - e[0]['at']) / .3) * math.pi) for e in sc['_cards'])
        br = math.sin(t * 2.2 + seed)
        c.save()
        c.translate(x, y); c.rotate(1.3 * math.sin(t * 1.3 + seed)); c.scale(s, s)
        c.scale(1 + .008 * br + .02 * nod, 1 - .008 * br - .025 * nod)
        c.saveLayer(skia.Rect.MakeLTRB(-280, -600, 280, 220), paper())
        buddy(c, who, eyes, (gx, gy), t, seed, arms, side)
        c.restore(); c.restore()

    def yarn(self, c, sc, it, t):
        """两只手之间的红毛线：先抽出来，再随两人距离绷紧或下垂。"""
        ends = [self.stand(sc, a, t) for a in sc['actors'][:2]]
        if t < it['at'] or len(ends) < 2 or None in ends:
            return
        pts = []
        for who, x, y, s, side, arms, _ in ends:
            hx, hy = hands(who, arms, side)[0]
            pts.append((x + hx * s, y + hy * s))
        (x0, y0), (x1, y1) = pts
        k = ease((t - it['at']) / .35)
        d = abs(x1 - x0) / self.W
        sag = min(self.H * .07, abs(x1 - x0) * clamp(.42 - d * .5, .05, .3)) * (1 + .05 * math.sin(t * 2.4))
        p = skia.Path().moveTo(x0, y0)
        for i in range(1, 41):
            q = i / 40 * k
            p.lineTo(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q + sag * 4 * q * (1 - q) + 2.5 * math.sin(q * 60))
        c.saveLayer(None, paper(5, 6, .28)); c.drawPath(p, line('#E8322E', 11)); c.restore()
        if k >= 1 and it.get('text'):
            f = font('LilitaOne-Regular', 40)
            w = f.measureText(it['text'])
            c.save(); c.translate((x0 + x1) / 2, (y0 + y1) / 2 + sag); c.rotate(2 * math.sin(t * 2))
            c.drawRRect(rr(-w / 2 - 20, -4, w / 2 + 20, 58, 8), fill('#FFFDF6')); c.drawString(it['text'], -w / 2, 41, f, fill('#1C1B2B')); c.restore()

    # ----- 卡片 -----
    def card(self, c, n, entry, t):
        it, x, y, C = entry
        u = t - it['at']
        if u < 0:
            return
        fn, bg = ICONS[it['icon']]
        bg = it.get('color') or bg
        half = C * WIDE.get(it['icon'], 1)
        k = 1 - pop(u / .26)
        sign = 1 if n % 2 else -1
        swing = sign * (5 * math.exp(-3.2 * u) * math.cos(8 * u) + .5 * math.sin(t * 1.5 + n))
        off = it.get('cross')
        x_u = t - off if off is not None else -1
        tilt = 0
        if x_u > .12:                       # 打叉后一根线松掉，卡片歪着挂
            q = x_u - .12
            tilt = sign * 11 * (1 - math.exp(-5 * q) * math.cos(12 * q))
        c.save()
        c.translate(x, 0); c.rotate(swing); c.translate(0, y - k * (y + C * 1.4))
        hole = half * .62
        c.save(); c.translate(-sign * hole, -C * .84); c.rotate(tilt); c.translate(sign * hole, C * .84)
        for s in (-1, 1):
            if s == -sign or x_u <= .12:
                c.drawLine(s * hole, -C * .84, s * hole, -C * .84 - self.H, line('#FFFDF6', 4))
        c.saveLayer(skia.Rect.MakeLTRB(-half - 60, -C - 60, half + 60, C + 70), paper(10, 9, .32))
        c.drawRRect(rr(-half, -C, half, C, 20), fill('#FFFDF6'))
        c.drawRRect(rr(-half + 9, -C + 9, half - 9, C - 9, 13), fill(bg))
        c.save(); c.clipRRect(rr(-half + 9, -C + 9, half - 9, C - 9, 13), doAntiAlias=True)
        c.translate(0, C * .06 - (C * .11 if it.get('label') else 0))
        z = C / (68 if not it.get('label') else 78)
        c.scale(z, z)
        fn(c, {**it, 'u': u, 't': t}); c.restore()
        if it.get('label'):
            f = font('LilitaOne-Regular', C * .27)
            w = f.measureText(it['label'])
            if w > half * 1.75:
                f.setSize(f.getSize() * half * 1.75 / w); w = half * 1.75
            c.drawRect(skia.Rect.MakeLTRB(-half + 9, C * .60, half - 9, C - 9), fill('#FFFDF6'))
            c.drawString(it['label'], -w / 2, C * .84, f, fill('#1C1B2B'))
        c.restore()
        for s in (-1, 1):
            c.drawCircle(s * hole, -C * .84, 5, fill('#1C1B2B', .55))
        if x_u >= 0:
            c.save(); c.scale(C / 72, C / 72); cross(c, x_u); c.restore()
        c.restore(); c.restore()

    # ----- 字幕 -----
    def caption(self, c, t, accent):
        cur = next((q for q in self.caps if q['start'] <= t < q['end']), None)
        if not cur:
            return
        W, H, L = self.W, self.H, self.L
        key = (cur['start'], accent)
        h = int(L['cap'] * 1.7 * L['cap_lines']) + 60
        if key not in self.cache:
            words = parse_marked(cur['text'])
            size = L['cap']
            f = font('LilitaOne-Regular', size)
            lines, w = wrap(words, f, 0, W * L['cap_w'], L['cap_lines'])
            if w > W * L['cap_w']:
                size *= W * L['cap_w'] / w
                f.setSize(size)
            sp = f.measureText(' ') + size * .06
            sf = skia.Surface(W, h)
            with sf as q:
                q.translate(W / 2, h / 2)
                for i, ws in enumerate(lines):
                    x = -(sum(text_width(s, f) for s, _ in ws) + sp * (len(ws) - 1)) / 2
                    y = (i - (len(lines) - 1) / 2) * size * 1.18 + size * .34
                    for s, hot in ws:
                        sw = text_width(s, f)
                        if hot:                     # 重点词写在一条撕下来的彩纸上
                            q.save(); q.translate(x + sw / 2, y - size * .33); q.rotate(-1.6)
                            q.saveLayer(None, paper(6, 5, .35))
                            q.drawRRect(rr(-sw / 2 - size * .13, -size * .52, sw / 2 + size * .13, size * .52, 7), fill(accent)); q.restore()
                            draw_text(q, s, -sw / 2, size * .33, f, fill('#1C1B2B')); q.restore()
                        else:
                            draw_text(q, s, x, y, f, fill('#FFFDF6'))
                        x += sw + sp
            self.cache[key] = sf.makeImageSnapshot()
        k = ease((t - cur['start']) / .09)
        c.save(); c.translate(W / 2, H * L['cap_y'] + 10 * (1 - k)); c.scale(.96 + .04 * k, .96 + .04 * k)
        c.drawImage(self.cache[key], -W / 2, -h / 2, skia.SamplingOptions(skia.FilterMode.kLinear))
        c.restore()

    def at(self, t):
        t += 1e-4       # 帧时间和分镜时间相等时算作已开始
        n = max(i for i, s in enumerate(self.scenes) if s['start'] <= t)
        sc = self.scenes[n]
        surface = skia.Surface(self.W, self.H)
        c = surface.getCanvas()
        sky, far, front = self.sets[sc['set']]
        u = (t - sc['start']) / .3
        moving = n > 0 and u < 1 and self.scenes[n - 1]['set'] != sc['set']
        slide = [0, 0]
        if moving:                          # 换场：新的纸山从下面升起来
            old = self.sets[self.scenes[n - 1]['set']]
            for layer in old:
                c.drawImage(layer, 0, 0)
            c.drawImage(sky, 0, 0, skia.SamplingOptions(), skia.Paint(Alphaf=ease(u / .6)))
            slide = [(1 - ease(u / .8)) * self.H * .42, (1 - ease((u - .15) / .85)) * self.H * .34]
        else:
            c.drawImage(sky, 0, 0)
        for i, e in enumerate(sc['_cards']):
            self.card(c, i, e, t)
        c.drawImage(far, 0, slide[0])
        for a in sc.get('actors', []):
            self.actor(c, sc, a, t)
        for it in sc.get('items', []):
            if it['icon'] == 'yarn':
                self.yarn(c, sc, it, t)
        if moving:                          # 旧的前山先垫着，字幕始终有深色底
            c.drawImage(old[2], 0, 0)
        c.drawImage(front, 0, slide[1])
        self.caption(c, t, self.accent or SETS[sc['set']][4])
        return surface.makeImageSnapshot()
