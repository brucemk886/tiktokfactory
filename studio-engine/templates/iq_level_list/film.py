"""S22 等级榜：上面固定两行大标题，中间横的动画窗口，上下是它的虚化延伸，窗口下面写第几集和字幕。
内容一级一级往上走：等级卡 → 几个场景 → 软木板上钉一个徽章。"""
import math

import skia

from .. import scene_kit as K
from ..scene_kit import clamp, ease, fill, fit, font, lerp, light, line, linear, mix, noise, pop, rr, text
from ..scene_kit.casts import pack, recast
from .people import MOODS, POSES, head, heads, person
from .props import FAT, PROPS, Kit
from .worlds import ABOUT, FLOOR, LEVELS, SCENES, VH, VW, WORLDS, level

TOP = 500                                                        # 窗口上边
R = skia.Rect.MakeLTRB


class Film(K.Film):
    LIMIT, CHARS, FADE = 3, 18, .0

    def __init__(self, script, *args, **kw):
        look = pack(__file__, script); self.world = WORLDS[look['world']]; self.order = look.get('order', 0); used = {p.get('id', 'hero') for s in script['shots'] for p in s.get('people', [])}
        self.cast = recast(look, script, used, ('glasses',)); super().__init__(script, *args, **kw)

    def setup(self):
        now = None; self.levels = []
        for s in self.shots:
            if getattr(s, 'scene', 'stage') not in ABOUT: raise ValueError(f'{s.where}: unknown scene {s.scene}')
            s.scene = getattr(s, 'scene', 'stage'); s.set = getattr(s, 'set', {}) or {}; new = getattr(s, 'level', None)
            if new:
                now = new
                if new not in self.levels: self.levels.append(new)
            s.now, s.done = now, list(self.levels); s.items, s.crew = [], []
            if s.scene in ('level', 'board') and not now: raise ValueError(f'{s.where}: {s.scene} needs a level')
            for p in getattr(s, 'props', []):
                if p.get('kind') not in PROPS: raise ValueError(f'{s.where}: unknown prop {p.get("kind")}')
                s.items.append((p['kind'], K.Track(p, s.start, **{'x': 540, 'y': 330, 'size': 1.0, 'tilt': 0.0, 'alpha': 1.0, **PROPS[p['kind']][1]})))
            for a in getattr(s, 'people', []):
                who = a.get('id', 'hero')
                for d in [a, *a.get('do', [])]:
                    if d.get('pose', 'stand') not in POSES: raise ValueError(f'{s.where}: unknown pose {d["pose"]}')
                    if d.get('mood', 'calm') not in MOODS: raise ValueError(f'{s.where}: unknown mood {d["mood"]}')
                s.crew.append((who, K.Track({**a, 'id': who}, s.start, x=540, y=FLOOR + 30, size=1.35, pose='stand', mood='calm', turn=1, alpha=1.0, tilt=0.0, sit=0, lie=0)))
            s.lens = K.Track({'at': s.start, **getattr(s, 'camera', {})}, s.start, x=VW / 2, y=VH / 2, zoom=1.0)
        self.total = self.script.get('levels') or max([q['n'] for q in self.levels], default=0)

    # ---------- 窗口里的画面 ----------
    def still(self, shot):
        s = shot.scene; return self.cached(('set', s), VW, VH, lambda c: SCENES[s](c, self.world, 0, shot.set, 'static'))

    def window(self, c, shot, t):
        W = self.world; u = t - shot.start; L = shot.lens.state(t); z = L.zoom * (1 + .05 * u / max(1.5, shot.end - shot.start)) * (1 + .09 * (1 - ease(u / .22)))
        c.save(); c.translate(VW / 2, VH / 2); c.scale(z, z); c.translate(-L.x, -L.y); c.translate(0, 0); sc = shot.scene
        if sc == 'level': level(c, W, shot.now['n'], shot.now.get('name', ''), t, u, None, self.order); self.card(c, shot, t, u)
        elif sc == 'board': self.board(c, shot, t, u)
        else: c.drawImage(self.still(shot), 0, 0); SCENES[sc](c, W, t, shot.set, 'live')
        kit = Kit(c, W); back = [q for q in shot.items if q[1].data.get('back')]; front = [q for q in shot.items if not q[1].data.get('back')]; far = [q for q in shot.crew if q[1].data.get('back')]
        for q in back: self.prop(kit, *q, t)
        for q in far: self.figure(c, *q, shot, t)
        late = [q for q in shot.crew if not q[1].data.get('back')]; above = [q for q in late if q[1].data.get('front')]
        for q in late:
            if q not in above: self.figure(c, *q, shot, t)
        if sc in SCENES: SCENES[sc](c, W, t, shot.set, 'front')
        for q in above: self.figure(c, *q, shot, t)
        for q in front: self.prop(kit, *q, t)
        c.restore()

    def prop(self, kit, kind, T, t):
        s = T.state(t, .28, .14)
        if not s: return
        c = kit.c; late = T.data.get('at') is not None; s.u += 0 if late else .22; a = (clamp(s.enter * 2) if late else 1) * (1 - s.leave) * s.alpha; g = (.6 + .4 * pop(s.enter)) if late else 1
        if a <= 0: return
        c.save(); c.translate(s.x, s.y + 5 * math.sin(t * 1.7 + T.seed)); c.rotate(s.tilt); c.scale(s.size * g, s.size * g)
        if a < 1: c.saveLayerAlpha(None, round(255 * a))
        PROPS[kind][0](kit, s, t)
        if a < 1: c.restore()
        c.restore()

    def figure(self, c, who, T, shot, t):
        s = T.state(t, .28, .2)
        if not s: return
        now, k, before = T.base['pose'], 1, None
        for d in T.steps:
            if t >= d['at'] and 'pose' in d: before, now, k = now, d['pose'], ease((t - d['at']) / min(.28, d.get('for', .28)))
        late = T.data.get('at') is not None; a = (clamp(s.enter * 1.8) if late else 1) * (1 - s.leave) * s.alpha; d = self.cast[who]; m = s.size * d.get('size', 1)
        c.save(); c.translate(s.x, s.y + (36 * (1 - ease(s.enter)) if late else 0)); c.rotate(s.tilt); c.scale(m, m)
        if a < 1: c.saveLayerAlpha(None, round(255 * a))
        if s.lie:                                                # 躺着：枕头上一个歪着的头，身体在被子里
            c.save(); c.rotate(-24); c.drawRRect(rr(20, 20, 150, 110, 40), line(self.world['rim'], 6)); c.drawRRect(rr(20, 20, 150, 110, 40), fill(d['shirt'])); head(c, d, d.get('rim', self.world['rim']), s.mood, t, s.turn, T.seed, False); c.restore()
        else: person(c, d, self.world, now, before if k < 1 else None, k, s.mood, t, s.turn, T.seed, bool(s.sit))
        if a < 1: c.restore()
        c.restore()

    def card(self, c, shot, t, u):
        n = shot.now; gold = self.world['gold']; k = .5 + .5 * pop(u / .3); c.save(); c.translate(540, 330); c.scale(k, k); f = font(FAT, 190); s = f"LEVEL {n['n']}"; p = line(gold, 34, .55); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 22))
        text(c, s, 0, 68, f, p); text(c, s, 0, 76, f, line('#1A1230', 26)); text(c, s, 0, 68, f, line('#1A1230', 20)); text(c, s, 0, 68, f, fill(gold)); c.restore()
        a = ease((u - .22) / .22); f = fit(FAT, 92, n.get('name', '').upper(), 900); text(c, n.get('name', '').upper(), 540, 520 + 24 * (1 - a), f, line('#1A1230', 18, a)); text(c, n.get('name', '').upper(), 540, 520 + 24 * (1 - a), f, fill('#FFFFFF', a))

    def board(self, c, shot, t, u):
        """软木板：讲过的等级一个个钉在上面，最新的一个刚贴上去。"""
        W = self.world

        def cork(b):
            b.drawRect(R(0, 0, VW, VH), fill(W['cork'])); [b.drawCircle(VW * noise(i, 1), VH * noise(i, 2), 2 + 4 * noise(i, 3), fill('#000000' if noise(i, 4) > .5 else '#FFFFFF', .10)) for i in range(700)]; b.drawRect(R(0, 0, VW, VH), linear((0, 0), (0, VH), [(0, '#FFFFFF', .12), (1, '#000000', .25)])); b.drawRect(R(12, 12, VW - 12, VH - 12), line(W['wood2'], 34, 1, skia.Paint.kButt_Cap))
        c.drawImage(self.cached('cork', VW, VH, cork), 0, 0); done = shot.done; total = max(self.total, len(done)); per = min(5, total) if total <= 5 else -(-total // 2); rows = -(-total // per); w = min(190, 940 / per - 18); kit = Kit(c, W)
        for i in range(total):
            x = 540 + (i % per - (per - 1) / 2) * (w + 18); y = 330 if rows == 1 else 210 + (i // per) * 270; tilt = 5 * (noise(i, 5) - .5); on = i < len(done); new = i == len(done) - 1
            c.save(); c.translate(x, y); c.rotate(tilt)
            if not on: c.drawRRect(rr(-w / 2, -w * .6, w / 2, w * .6, 14), line('#000000', 5, .18)); kit.say('?', 0, 0, 90, '#000000', a=.2); c.restore(); continue
            q = pop((u - .05) / .28) if new else 1; z = 2.1 - 1.1 * q
            if new and u < .05: c.restore(); continue
            c.scale(z, z); h = LEVELS[(done[i]['n'] - 1 + self.order) % len(LEVELS)]; c.drawRRect(rr(-w / 2 + 7, -w * .6 + 10, w / 2 + 7, w * .6 + 10, 14), fill('#000000', .28)); c.drawRRect(rr(-w / 2, -w * .6, w / 2, w * .6, 14), linear((0, -w * .6), (0, w * .6), [(0, light(h, .16)), (1, mix(h, '#0C0A1C', .45))])); c.drawRRect(rr(-w / 2, -w * .6, w / 2, w * .6, 14), line('#FFFFFF', 5, .9)); kit.icon(done[i].get('icon', 'star'), 0, -w * .06, w * .58, W['gold'], t if new else 0, w=7); kit.say(str(done[i]['n']), 0, w * .43, 40); c.drawCircle(0, -w * .6 + 4, 12, fill('#F0364E')); c.drawCircle(-3, -w * .6, 4, fill('#FFFFFF', .8)); c.restore()
        a = ease((u - .3) / .2); s = shot.set.get('text', done[-1].get('name', '')).upper(); f = fit(FAT, 76, s, 860); w = f.measureText(s) + 70; c.save(); c.translate(540, 660 + 40 * (1 - a)); c.drawRRect(rr(-w / 2, -54, w / 2, 54, 20), fill('#1A1230', a)); text(c, s, 0, 27, f, fill(W['gold'], a)); c.restore()

    # ---------- 整个画面 ----------
    def draw(self, c, shot, t):
        if 'win' not in self.__dict__: self.win = skia.Surface.MakeRasterN32Premul(VW, VH); self.dim = skia.Surface.MakeRasterN32Premul(VW // 9, VH // 9)
        w = self.win.getCanvas(); w.clear(skia.ColorBLACK); w.save(); self.window(w, shot, t); w.restore(); self.corner(w, shot, t); pic = self.win.makeImageSnapshot()
        d = self.dim.getCanvas(); d.clear(skia.ColorBLACK); d.drawImageRect(pic, R(0, 0, VW // 9, VH // 9), skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear), skia.Paint(ImageFilter=skia.ImageFilters.Blur(4, 4, skia.TileMode.kClamp))); soft = self.dim.makeImageSnapshot()
        c.clear(skia.ColorBLACK); H = self.H; g = H / VH; c.drawImageRect(soft, R(VW / 2 - VW * g / 2, 0, VW / 2 + VW * g / 2, H), K.LINEAR, skia.Paint(Alphaf=.85))
        c.drawRect(R(0, 0, self.W, H), linear((0, 0), (0, H), [(0, '#000000', .92), (.10, '#000000', .5), (TOP / H - .015, '#000000', .22), (TOP / H, '#000000', .62), ((TOP + VH) / H, '#000000', .62), ((TOP + VH) / H + .015, '#000000', .25), (.86, '#000000', .72), (1, '#000000', .96)])); c.drawImage(pic, 0, TOP)
        lines = self.script.get('headline') or []; f = [fit(FAT, 92, s.upper(), 1000) for s in lines]; y = TOP - 62 - (len(lines) - 1) * 100
        for i, s in enumerate(lines): text(c, s.upper(), 540, y + i * 100 + 8, f[i], line('#000000', 26, .55)); text(c, s.upper(), 540, y + i * 100, f[i], line('#000000', 22)); text(c, s.upper(), 540, y + i * 100, f[i], fill('#FFFFFF'))
        part = self.script.get('part')
        if part: f = font(FAT, 74); text(c, f'PART {part}', 540, 1366, f, line('#000000', 20)); text(c, f'PART {part}', 540, 1366, f, fill('#FFFFFF'))

    def corner(self, c, shot, t):
        if shot.now and shot.scene not in ('level', 'board') and self.total: f = font(FAT, 40); s = f"LEVEL {shot.now['n']}/{self.total}"; c.drawRRect(rr(VW - 54 - f.measureText(s), 14, VW - 14, 74, 14), fill('#1A1230', .82)); text(c, s, VW - 34, 58, f, line('#1A1230', 11), 'right'); text(c, s, VW - 34, 58, f, fill(self.world['gold']), 'right')

    def overlay(self, c, t):
        if 'cap' not in self.__dict__: self.cap = K.Caption(self.groups, self.W, 1490 if self.script.get('part') else 1420, 84, FAT, width=.9, lines=2, mode='word', ink=self.world['gold'], stroke='#000000', stroke_w=20)
        if self.script.get('captions', True): self.cap.draw(c, t)
        if 'grain' not in self.__dict__: self.grain = K.grain_image(self.W, self.H, 5)
        c.drawImage(self.grain, 0, 0, K.LINEAR, skia.Paint(BlendMode=skia.BlendMode.kOverlay))
