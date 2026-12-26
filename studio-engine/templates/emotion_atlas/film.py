"""S04 情绪图鉴：深色晕影背景，大头描边的火柴小人，手写体标签，下方两行粗体白字。"""
import math
from pathlib import Path

import skia

from .. import scene_kit as K
from . import styles
from ..scene_kit import box, clamp, dark, ease, fill, line, noise, pop, pose_at, radial
from ..scene_kit.casts import pack
from .icons import ICONS
from .kid import INK, LOOKS, kid
from .places import SCENES
from .props import DEFAULTS, HAND, PROPS, label

WORLDS = {'navy': '#24407E', 'plum': '#553066', 'teal': '#1E6470', 'brown': '#6B4630', 'violet': '#47309A', 'green': '#2C6347', 'wine': '#7A2E50', 'slate': '#5B6B90'}


class Film(K.Film):
    LIMIT, CHARS, FADE = 2, 16, .28

    def __init__(self, script, *args, **kw):
        self.pack = pack(__file__, script)
        super().__init__(script, *args, **kw)

    def setup(self):
        styles.STYLE.update(cast=self.pack['cast'], world=self.pack.get('world'))
        bare = styles.bare()
        self.captions = K.Caption(self.groups, self.W, 1470, 104, 'TitanOne-Regular', color=INK if bare else '#FFFFFF', ink=INK if bare else '#FFFFFF', width=.5, dim=0.0, gap=.98, lines=2, stroke='#FFFFFF' if bare else '#120E1A', stroke_w=20)
        if bare:
            self.faces()
        self.grain = K.grain_image(self.W, self.H, 9)
        for s in self.shots:
            if getattr(s, 'world', 'navy') not in WORLDS:
                raise ValueError(f'{s.where}: unknown world {s.world}')
            if getattr(s, 'picture', ''):
                self.photo(s)
            s.people = [K.Track(a, s.start, x=540, y=1290, size=1.0, look='you', pose='stand', face='calm', gray=0.0, turn=1, gx=0.0, gy=0.0) for a in getattr(s, 'actors', [])]
            for a in getattr(s, 'actors', []):
                if a.get('look', 'you') not in LOOKS:
                    raise ValueError(f'{s.where}: unknown look {a["look"]}')
                for d in [a, *a.get('do', [])]:
                    if d.get('pose', 'stand') not in K.POSES and d['pose'] not in K.WALKS:
                        raise ValueError(f'{s.where}: unknown pose {d["pose"]}')
            s.things = []
            for p in getattr(s, 'props', []):
                if p['kind'] not in PROPS or (p.get('icon') and p['icon'] not in ICONS):
                    raise ValueError(f'{s.where}: unknown prop or icon {p}')
                if p['kind'] == 'place' and p.get('scene', 'home') not in SCENES:
                    raise ValueError(f'{s.where}: unknown scene {p}')
                s.things.append(K.Track(p, s.start, **{'x': 540, 'y': 760, 'size': 1.0, 'alpha': 1.0, **DEFAULTS.get(p['kind'], {})}))
            s.lens = K.Track({'at': s.start, **getattr(s, 'camera', {})}, s.start, x=540, y=800, zoom=1.0)

    def faces(self):
        """白底四宫格里每格换一张脸：没写 look 的格子按名字轮流分人，放大的那一格和原来的格子是同一个人。"""
        order = list(LOOKS)
        cells = [p for s in self.shots for p in getattr(s, 'props', []) if p['kind'] == 'panel']
        free = [k for k in order if k not in {q for p in cells for q in (p.get('look'), p.get('pal'))}]
        seen = {}
        for p in cells:
            if not p.get('look'):
                p['look'] = seen.setdefault(p.get('label', ''), free[len(seen) % len(free)])
        for s in self.shots:                                     # 白底上叠化会看出重影，换成很快的一下
            s.fade = min(getattr(s, 'fade', self.FADE), .1)

    @staticmethod
    def blink(t, seed):
        u = (t + seed * 1.7) % 3.4
        return 1 - math.sin(u / .16 * math.pi) * .95 if u < .16 else 1.0

    def back(self, name):
        if styles.bare():
            return self.cached(('back', name), self.W, self.H, lambda c: styles.back(c, self.W, self.H, name))
        h = WORLDS[name]

        def paint(c):
            c.drawRect(box(0, 0, self.W, self.H), radial((540, 860), 1150, [(0, h, 1), (.5, dark(h, .42), 1), (1, dark(h, .80), 1)]))
            for i in range(60):
                c.drawCircle(noise(i, 12) * self.W, noise(i, 11) * self.H, 1.4 + 2.2 * noise(i, 13), fill('#FFFFFF', .30 * noise(i, 14)))
        return self.cached(('back', name), self.W, self.H, paint)

    def photo(self, shot):
        """生成的背景图，铺满画面。四周和字幕后面压暗，人物和字幕才跳得出来。"""
        folder = self.script.get('imageFolder')
        file = Path(folder or '.') / Path(shot.picture).name
        if not folder or not file.is_file():
            raise ValueError(f'{shot.where}: picture {shot.picture} is missing')

        def paint(c):
            pic = skia.Image.open(str(file))
            k = max(self.W / pic.width(), self.H / pic.height())
            w, h = pic.width() * k, pic.height() * k
            c.drawImageRect(pic, skia.Rect.MakeXYWH((self.W - w) / 2, (self.H - h) / 2, w, h), skia.SamplingOptions(skia.CubicResampler.Mitchell()))
            c.drawRect(box(0, 0, self.W, self.H), radial((540, 860), 1250, [(0, '#0A0814', .06), (.6, '#0A0814', .22), (1, '#0A0814', .66)]))
            c.drawRect(box(0, 1300, self.W, self.H), K.linear((0, 1300), (0, 1560), [(0, '#0A0814', 0), (1, '#0A0814', .5)]))
        return self.cached(('photo', file.name), self.W, self.H, paint)

    def draw(self, c, shot, t):
        if getattr(shot, 'picture', '') and not styles.bare():
            u = clamp((t - shot.start) / max(1, shot.end - shot.start))
            z = 1.02 + .06 * u                                   # 背景推得比人物快一点，画面有前后层次
            c.save(); c.translate(540, 860); c.scale(z, z); c.translate(-540, -860)
            c.drawImage(self.photo(shot), 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear)); c.restore()
        else:
            c.drawImage(self.back(getattr(shot, 'world', 'navy')), 0, 0)
        if getattr(shot, 'dim', 0):
            c.drawColor(K.col('#FFFFFF' if styles.bare() else '#050710', shot.dim))
        L = shot.lens.state(t)
        z = L.zoom * (1 + .035 * clamp((t - shot.start) / max(1, shot.end - shot.start)))
        c.save()
        c.translate(540, 800); c.scale(z, z); c.translate(-L.x, -L.y)
        for p in shot.things:
            if not p.data.get('front'):
                self.thing(c, p, t)
        for a in shot.people:
            s = a.state(t)
            if s:
                self.person(c, a, s, t)
        for p in shot.things:
            if p.data.get('front'):
                self.thing(c, p, t)
        c.restore()
        if getattr(shot, 'shade', 0) and not styles.bare():
            c.drawRect(box(0, 1250, self.W, self.H), K.linear((0, 1250), (0, 1420), [(0, '#0C0912', 0), (1, '#0C0912', shot.shade)]))
        note = getattr(shot, 'note', '')
        if note:
            at = getattr(shot, 'noteAt', shot.start + .15)
            k = pop((t - at) / .25)
            if t > at:
                c.save(); c.translate(540, 292); c.scale(.7 + .3 * k, .7 + .3 * k); label(c, note, 0, 62, styles.SOFT.get(getattr(shot, 'world', 'navy'), '#FFE27A') if styles.bare() else '#FFFFFF', width=860); c.restore()

    def thing(self, c, p, t):
        s = p.state(t)
        if not s:
            return
        c.save()
        c.translate(s.x, s.y); c.scale(s.size, s.size)
        a = clamp(s.enter * 2.5) * (1 - s.leave) if p.data.get('at') is not None or p.out else 1
        if s.__dict__.get('burst'):
            a = 1
        a *= s.alpha
        if a < 1:
            c.saveLayerAlpha(None, round(255 * a))
        PROPS[p.data['kind']](c, s, t, self)
        if a < 1:
            c.restore()
        c.restore()

    def person(self, c, a, s, t):
        now, k, before = a.base['pose'], 1, None
        for d in a.steps:
            if t >= d['at'] and 'pose' in d:
                before, now, k = now, d['pose'], ease((t - d['at']) / .28)
        p = pose_at(now, t, a.seed)
        if before and k < 1:
            p = K.blend(pose_at(before, t, a.seed), p, k)
        late = a.data.get('at') is not None
        c.save()
        c.translate(s.x, s.y + (40 * (1 - ease(s.enter)) if late else 0)); c.scale(s.size, s.size)
        al = (clamp(s.enter * 2) if late else 1) * (1 - s.leave) * s.__dict__.get('alpha', 1)
        c.drawOval(K.oval(0, 6, 130, 18), fill('#000000', (.12 if styles.bare() else .28) * al))
        if al < 1:
            c.saveLayerAlpha(None, round(255 * al))
        if s.__dict__.get('since', 9) < .28:
            b = math.sin(s.since / .28 * math.pi) * .035
            c.scale(1 - b, 1 + b)
        kid(c, p, s.look, s.face, t, s.turn, s.gray, a.blink(t), (s.gx, s.gy))
        if al < 1:
            c.restore()
        c.restore()

    def overlay(self, c, t):
        n = max(i for i, s in enumerate(self.shots) if s.start <= t)
        if getattr(self.shots[n], 'caption', True):
            self.captions.draw(c, t)
        c.drawImage(self.grain, 0, 0)
