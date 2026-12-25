"""S21 深色底白色小人：一整块深色底，一束光从上面照着正在说的人，近白色的剪影小人，细线道具，白色胶囊字幕。"""
import math
import re

import numpy as np
import skia

from .. import scene_kit as K
from ..scene_kit import clamp, ease, fill, fit, glow, hexa, lerp, line, linear, mix, noise, oval, poly, pop, rgb, rr
from ..scene_kit.casts import pack, recast
from .dolls import POSES, figure
from .things import THINGS, Kit

GROUND = 1420
LOOKS = {
    'wine': dict(bg='#560638', edge='#3A0327', fg='#FFFFFF', dim='#A89AA8', panel='#4A0530', beam='#CFE6B8', back='cloth'),
    'forest': dict(bg='#0F4034', edge='#07261F', fg='#FFF8E6', dim='#8FAE9E', panel='#0C362C', beam='#FFE9A8', back='pines'),
    'night': dict(bg='#1D2560', edge='#0E1236', fg='#F6F8FF', dim='#8C96C6', panel='#181F52', beam='#BFD4FF', back='stars'),
    'rust': dict(bg='#A63C14', edge='#7A2608', fg='#FFF6E8', dim='#E0A184', panel='#96340F', beam='#FFD98A', back='wires'),
}


class Film(K.Film):
    LIMIT, CHARS, FADE = 4, 20, .0

    def __init__(self, script, *args, **kw):
        look = pack(__file__, script); self.style = LOOKS[look['style']]
        used = {p.get('id', 'you') for s in script['shots'] for p in s.get('people', [])}
        self.cast = recast(look, script, used, ('body', 'glasses') if look['style'] == 'wine' else (), 'size'); super().__init__(script, *args, **kw)

    def setup(self):
        count = None; last = {}; self.groups = self.phrases()
        for s in self.shots:
            s.items, s.crew, now = [], [], {}
            for p in getattr(s, 'things', []):
                if p.get('kind') not in THINGS: raise ValueError(f'{s.where}: unknown thing {p.get("kind")}')
                s.items.append((p['kind'], K.Track(p, s.start, **{'x': 540, 'y': GROUND if p['kind'] in ('room', 'sofa', 'bench', 'bars', 'crowd', 'divider') else 760, 'size': 1.0, 'tilt': 0.0, 'alpha': 1.0, **THINGS[p['kind']][1]})))
            for i, a in enumerate(getattr(s, 'people', [])):
                who = a.get('id', 'you')
                for d in [a, *a.get('do', [])]:
                    if d.get('pose', 'stand') not in POSES: raise ValueError(f'{s.where}: unknown pose {d["pose"]}')
                T = K.Track({**a, 'id': who}, s.start, x=540, y=GROUND, size=1.3, pose='stand', turn=1, on=1.0, chest='', alpha=1.0, tilt=0.0); s.crew.append((who, T, last.get(who) if a.get('at') is None else None)); now[who] = T
            last = now; count = getattr(s, 'count', count); s.badge = count
            if s.badge and s.index and getattr(self.shots[s.index - 1], 'badge', None) == s.badge: s.since = self.shots[s.index - 1].since
            else: s.since = s.start

    def phrases(self):
        """字幕短句：一个分句平均分成几段，每段不超过 22 个字符，尽量不停在 the、to、of 这类词上，也不剩单个词。"""
        weak = {'the', 'a', 'an', 'to', 'of', 'and', 'or', 'in', 'on', 'at', 'you', 'they', 'them', 'your', 'their', 'my', 'is', 'are', 'was', 'that', 'with', 'for', 'but', 'so', 'if', 'i', 'we', "you're", "they're", 'it', 'not', 'one', 'no'}; out = []
        for s in self.shots:
            part = []
            for w in s.spoken:
                part.append(w)
                if not w['stop'] and w is not s.spoken[-1]: continue
                n = len(part); best = [0.0] + [None] * n; cut = [0] * (n + 1)
                for b in range(1, n + 1):
                    for a in range(b):
                        size = sum(len(q['text']) + 1 for q in part[a:b]) - 1
                        if best[a] is None or (size > 22 and b - a > 1): continue
                        cost = best[a] + 5 + ((22 - size) / 9) ** 2 + (4 if b < n and part[b - 1]['text'].lower() in weak else 0) + (5 if b - a == 1 and n > 1 else 0)
                        if best[b] is None or cost < best[b]: best[b], cut[b] = cost, a
                b, spans = n, []
                while b: spans.append(part[cut[b]:b]); b = cut[b]
                out += spans[::-1]; part = []
        groups = [K.SimpleNamespace(start=g[0]['start'], words=g) for g in out]
        for a, b in zip(groups, groups[1:]): a.end = min(b.start, a.words[-1]['end'] + .9)
        groups[-1].end = self.duration + 1; return groups

    # ---------- 底 ----------
    def ground(self):
        W, H, L = self.W, self.H, self.style
        if 'back' in self.__dict__: return self.back
        y, x = np.mgrid[0:H, 0:W].astype(np.float32); d = np.clip(np.hypot((x - W / 2) / (W * .95), (y - H * .46) / (H * .68)), 0, 1)[..., None] ** 1.6; a = np.array(rgb(L['bg']), np.float32) * (1 - d) + np.array(rgb(L['edge']), np.float32) * d
        r = np.random.default_rng(7); n = r.normal(0, 1, (H, W)).astype(np.float32); weave = (np.repeat(r.normal(0, 1, (H // 3 + 1, W)), 3, 0)[:H] + np.repeat(r.normal(0, 1, (H, W // 3 + 1)), 3, 1)[:, :W]) if L['back'] == 'cloth' else np.repeat(np.repeat(r.normal(0, 1, (H // 5 + 1, W // 5 + 1)), 5, 0), 5, 1)[:H, :W]
        a = np.clip(a * (1 + .035 * n + .04 * weave)[..., None], 0, 255).astype(np.uint8); im = skia.Image.fromarray(np.dstack([a[..., ::-1], np.full((H, W), 255, np.uint8)]).copy(), colorType=skia.kBGRA_8888_ColorType, copy=True)
        s = skia.Surface.MakeRasterN32Premul(W, H); c = s.getCanvas(); c.drawImage(im, 0, 0); f = L['fg']
        if L['back'] == 'pines':
            for row, (y0, a) in enumerate(((GROUND, .055), (GROUND, .075))):
                for i in range(9):
                    x = i * 140 - 40 + row * 70 + 40 * noise(i, row); h = 420 + 300 * noise(i, row + 4) - row * 160
                    c.drawPath(poly(*[q for j in range(4) for q in ((x - (24 + j * 24), y0 - h * (1 - (j + 1) * .23)), (x - (10 + j * 14), y0 - h * (1 - (j + 1) * .23)))], (x - 8, y0), (x + 8, y0), *[q for j in range(3, -1, -1) for q in ((x + (10 + j * 14), y0 - h * (1 - (j + 1) * .23)), (x + (24 + j * 24), y0 - h * (1 - (j + 1) * .23)))], (x, y0 - h)), fill(mix(L['bg'], f, a)))
        elif L['back'] == 'stars':
            for i in range(90): c.drawCircle(W * noise(i, 1), GROUND * noise(i, 2), 1.5 + 2.6 * noise(i, 3) ** 3, fill(f, .2 + .5 * noise(i, 4)))
            for j, a in ((0, .05), (1, .09)): c.drawPath(K.smooth([(x, GROUND - 130 + j * 70 - 70 * math.sin(x / (170 + 40 * j) + j * 2)) for x in range(-60, W + 120, 60)]).lineTo(W + 60, GROUND).lineTo(-60, GROUND).close(), fill(mix(L['bg'], f, a)))
        elif L['back'] == 'wires':
            c.drawCircle(540, 900, 430, fill(mix(L['bg'], '#FFB04A', .22)))
            for i in range(3): c.drawPath(skia.Path().moveTo(-20, 470 + i * 120).quadTo(540, 600 + i * 120, W + 20, 440 + i * 120), line(mix(L['bg'], L['edge'], .75), 5))
        self.back = s.makeImageSnapshot(); return self.back

    def light(self, c, x, a, t):
        """从上面照下来的一束光，和地上的光斑。"""
        L = self.style; sway = 14 * math.sin(t * .7); w = 330; p = linear((0, 0), (0, GROUND), [(0, L['beam'], .34 * a), (.6, L['beam'], .15 * a), (1, L['beam'], .07 * a)]); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 26))
        c.drawPath(poly((x - 100 + sway, -40), (x + 100 + sway, -40), (x + w, GROUND + 10), (x - w, GROUND + 10)), p); c.drawPath(poly((x - 40 + sway, -40), (x + 50 + sway, -40), (x + w * .55, GROUND), (x - w * .5, GROUND)), p)
        c.drawOval(oval(x, GROUND + 14, w * 1.25, 42), skia.Paint(AntiAlias=True, Color=K.col(L['beam'], .30 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 22)))

    def floor(self, c, t):
        L = self.style; f = L['fg']
        if L['back'] == 'pines':
            c.drawLine(0, GROUND + 4, self.W, GROUND + 4, line(f, 5, .75))
            for i in range(26):
                x = i * 43 + 20 * noise(i, 8); [c.drawLine(x, GROUND + 4, x + d + 3 * math.sin(t * 2 + i), GROUND - 12 - 12 * noise(i, 9), line(f, 4, .5)) for d in ((-9, 8) if noise(i, 5) > .45 else ())]
        elif L['back'] == 'stars':
            for j in range(2): c.drawPath(K.smooth([(x, GROUND + 14 + j * 30 + 9 * math.sin(x / 70 + t * (1.2 - .5 * j) + j)) for x in range(-40, self.W + 80, 40)]), line(f, 5 - 2 * j, .7 - .35 * j))
        elif L['back'] == 'wires':
            c.drawRRect(rr(-20, GROUND + 2, self.W + 20, GROUND + 12, 4), fill(f, .85)); [c.drawLine(x, GROUND + 12, x - 18, GROUND + 34, line(f, 4, .35)) for x in range(10, self.W, 54)]
        else:
            p = line(f, 5, .6); p.setPathEffect(skia.DashPathEffect.Make([24, 20], 0)); c.drawLine(0, GROUND + 6, self.W, GROUND + 6, p)

    # ---------- 镜头 ----------
    def folks(self, shot, t):
        out = []
        for who, T, old in shot.crew:
            s = T.state(t, .28, .2)
            if not s: continue
            now, k, before = T.base['pose'], 1, None
            for d in T.steps:
                if t >= d['at'] and 'pose' in d: before, now, k = now, d['pose'], ease((t - d['at']) / min(.3, d.get('for', .3)))
            m = ease((t - shot.start) / .42)
            if old and m < 1:                                    # 上个镜头里就在的人，从原来的位置走过来，姿势接着变
                e = old.state(min(shot.start, (old.out or 1e9)))
                if e:
                    for n in ('x', 'y', 'size', 'on', 'alpha', 'tilt'): setattr(s, n, lerp(getattr(e, n), getattr(s, n), m))
                    if not before: before, k = e.pose, m
            elif not old and m < 1 and shot.index:
                q = clamp(s.enter); s.y += 40 * (1 - ease(q)); s.alpha *= ease(q * 1.6)
            s.alpha *= 1 - s.leave; out.append((who, T, s, now, before if k < 1 else None, k))
        return out

    def draw(self, c, shot, t):
        px, folk = self.px, self.folks(shot, t); c.drawImage(self.ground(), 0, 0); w = sum(max(0, q[2].on) ** 2 * q[2].alpha for q in folk); lit = getattr(shot, 'light', None)
        aim = sum(q[2].x * max(0, q[2].on) ** 2 * q[2].alpha for q in folk) / w if w > .05 else 540
        if lit is not None: aim = lit
        prev = getattr(shot, 'aim0', None)
        if prev is None: prev = shot.aim0 = getattr(self.shots[shot.index - 1], 'aim1', aim) if shot.index else aim
        aim = lerp(prev, aim, ease((t - shot.start) / .5)); self.light(c, aim, 1 if folk or lit is not None else .75, t); self.floor(c, t)
        rec = skia.PictureRecorder(); p = rec.beginRecording(skia.Rect.MakeWH(self.W, self.H)); u = (t - shot.start) / max(1, shot.end - shot.start); z = 1 + .035 * u; p.save(); p.translate(540, GROUND); p.scale(z, z); p.translate(-540, -GROUND)
        kit = Kit(p, self.style); front = [q for q in shot.items if q[1].data.get('front')]
        for q in shot.items:
            if q not in front: self.thing(kit, *q, t, shot)
        for who, T, s, pose, before, k in folk:
            p.save(); p.translate(s.x, s.y); p.rotate(s.tilt); d = self.cast[who]; m = s.size * d.get('size', 1); p.scale(m, m)
            if s.alpha < 1: p.saveLayerAlpha(None, round(255 * clamp(s.alpha)))
            figure(p, d, pose, before, k, mix(self.style['dim'], self.style['fg'], clamp(s.on)), self.style['bg'], t, s.turn, T.seed, s.chest)
            if s.alpha < 1: p.restore()
            p.restore()
        for q in front: self.thing(kit, *q, t, shot)
        p.restore(); pic = rec.finishRecordingAsPicture(); self.shine(px, pic); c.drawPicture(pic); self.number(c, shot, t)

    def thing(self, kit, kind, T, t, shot):
        s = T.state(t, .3, .16)
        if not s: return
        if not shot.index and T.data.get('at') is None: s.enter, s.u = 1, s.u + 1      # 第一帧就是封面，不等道具慢慢出来
        c = kit.c; a = clamp(s.enter * 1.8) * (1 - s.leave) * s.alpha; grow = 1 if kind in ('room', 'sofa', 'bench', 'bars', 'dots', 'beam', 'divider', 'crowd', 'waves') else .72 + .28 * pop(s.enter)
        if s.u < 0 or a <= 0: return
        c.save(); c.translate(s.x, s.y + (0 if grow == 1 else 5 * math.sin(t * 1.6 + T.seed))); c.rotate(s.tilt); c.scale(s.size * grow, s.size * grow)
        if a < 1: c.saveLayerAlpha(None, round(255 * a))
        THINGS[kind][0](kit, s, t)
        if a < 1: c.restore()
        c.restore()

    def shine(self, px, pic):
        """亮的东西外面一圈柔光：小图上模糊再放大加回去。"""
        n = 6; s = self.__dict__.setdefault('tiny', skia.Surface.MakeRasterN32Premul(self.W // n, self.H // n)); c = s.getCanvas(); c.clear(skia.ColorBLACK); c.saveLayer(None, skia.Paint(ImageFilter=skia.ImageFilters.Blur(5, 5), ColorFilter=skia.ColorFilters.Matrix([.34, 0, 0, 0, 0, 0, .34, 0, 0, 0, 0, 0, .30, 0, 0, 0, 0, 0, 1, 0]))); c.scale(1 / n, 1 / n); c.drawPicture(pic); c.restore(); glow.lift(px, s.makeImageSnapshot())

    def number(self, c, shot, t):
        b = shot.badge
        if not b: return
        k = pop((t - shot.since) / .3); f = self.style['fg']; c.save(); c.translate(130, 440); c.scale(k, k); q = fit('Montserrat-ExtraBold', 38, b['label'], 190); K.text(c, b['label'], 0, -62, q, fill(f, .9), track=5); K.text(c, str(b['n']), 0, 62, K.font('Montserrat-ExtraBold', 140), fill(f)); c.restore()

    def at(self, t):
        t += 1e-4; shot = self.shots[max(i for i, s in enumerate(self.shots) if s.start <= t)]; self.px, surface = glow.canvas(self.W, self.H); c = surface.getCanvas()
        if shot.index and not hasattr(self.shots[shot.index - 1], 'aim1'):
            b = self.shots[shot.index - 1]; f = [q for q in self.folks(b, shot.start - .01)]; w = sum(q[2].on ** 2 for q in f); b.aim1 = getattr(b, 'light', sum(q[2].x * q[2].on ** 2 for q in f) / w if w > .05 else 540)
        self.draw(c, shot, t)
        if getattr(shot, 'caption', True): self.pill(c, t)
        return glow.frame(self.px)

    def pill(self, c, t):
        g = next((g for g in self.groups if g.start <= t < g.end), None)
        if not g: return
        s = re.sub(r'[.,;:]+$', '', ' '.join(w['text'] for w in g.words)).upper(); L = self.style; track = 4; f = fit('Montserrat-ExtraBold', 54, s, 860); w = f.measureText(s) + track * (len(s) - 1); u = t - g.start + (g is self.groups[0]); k = ease(u / .14); x = (w / 2 + 48) * (.55 + .45 * k)
        c.drawRRect(rr(540 - x, 232, 540 + x, 336, 52), fill(mix(L['dim'], L['fg'], ease((u - .04) / .1)))); K.text(c, s, 540, 284 + f.getSize() * .36, f, fill(L['edge'], ease((u - .06) / .08)), track=track)
