"""S08 霓虹线条：近黑底，发光线条画成的人、大脑、神经、波形，一个词一个词的双色大字，画面一直在往前走。"""
import re

import skia

from .. import scene_kit as K
from ..scene_kit import glow
from ..scene_kit import clamp, ease, fill, fit, line, lerp, pop, pose_at, text
from ..scene_kit.casts import pack
from .pen import LOOKS, ME, bloom, ink
from .people import figure
from .signs import SIGNS
from .worlds import back

BACKS = ('field', 'floor', 'none')
CORES = ('', 'heart', 'knot', 'alarm')


class Film(K.Film):
    LIMIT, CHARS, FADE = 1, 18, .20

    def __init__(self, script, *args, **kw):
        self.look = pack(__file__, script)['cast'].get('me', {}).get('style', 'flow')
        super().__init__(script, *args, **kw)

    def setup(self):
        ME['style'] = self.look
        for s in self.shots:
            if getattr(s, 'back', 'field') not in BACKS:
                raise ValueError(f'{s.where}: unknown back {s.back}')
            s.items = []
            for p in getattr(s, 'signs', []):
                if p.get('kind') not in SIGNS:
                    raise ValueError(f'{s.where}: unknown sign {p.get("kind")}')
                for d in [p, *p.get('do', [])]:
                    self.roles(s, d)
                y = 1420 if p['kind'] == 'crowd' else 800
                s.items.append((p['kind'], K.Track(p, s.start, **{'x': 540, 'y': y, 'size': 1.0, 'tilt': 0.0, 'alpha': 1.0, **SIGNS[p['kind']][1]})))
            for a in getattr(s, 'people', []):
                for d in [a, *a.get('do', [])]:
                    self.roles(s, d)
                    if d.get('pose', 'stand') not in K.POSES and d['pose'] not in K.WALKS:
                        raise ValueError(f'{s.where}: unknown pose {d["pose"]}')
                    if d.get('core', '') not in CORES:
                        raise ValueError(f'{s.where}: unknown core {d["core"]}')
                s.items.append(('person', K.Track(a, s.start, x=540, y=1480, size=1.62, role='main', pose='stand', turn=1, core='', alpha=1.0, tilt=0.0, tears=0.0)))
            s.items.sort(key=lambda q: bool(q[1].data.get('front')))
            s.lens = K.Track({'at': s.start, **getattr(s, 'camera', {})}, s.start, x=540, y=800, zoom=1.0)

    @staticmethod
    def roles(s, d):
        for k in ('role', 'hot', 'hue', 'hero'):
            v = d.get(k, 'main')
            if v not in LOOKS['flow'] and not re.fullmatch('#[0-9A-Fa-f]{6}', str(v)):
                raise ValueError(f'{s.where}: unknown colour role {v}')

    def draw(self, c, shot, t):
        back(c, self.W, self.H, t, getattr(shot, 'back', 'field'), shot.index)
        L = shot.lens.state(t); u = (t - shot.start) / max(1, shot.end - shot.start)
        z = L.zoom * (1 + .10 * clamp(u))                        # 镜头一直慢慢往里推
        z *= 1 + .22 * (1 - ease((t - shot.start) / .24)) if shot.index else 1      # 切进来时冲一下
        c.save(); c.translate(540, 800); c.scale(z, z); c.translate(-L.x, -L.y)
        for kind, track in shot.items:
            s = track.state(t, .16, .08)
            if not s:
                continue
            late = track.data.get('at') is not None
            a = (clamp(s.enter * 2) if late else 1) * (1 - s.leave) * s.alpha; k = (.55 + .45 * pop(s.enter)) if late and kind != 'person' else 1
            c.save(); c.translate(s.x, s.y); c.rotate(s.tilt); c.scale(s.size * k, s.size * k)
            if a < 1:
                c.saveLayerAlpha(None, round(255 * a))
            if kind == 'person':
                self.person(c, track, s, t)
            else:
                SIGNS[kind][0](c, s, t)
            if a < 1:
                c.restore()
            c.restore()
        c.restore()

    def person(self, c, track, s, t):
        now, k, before = track.base['pose'], 1, None
        for d in track.steps:
            if t >= d['at'] and 'pose' in d:
                before, now, k = now, d['pose'], ease((t - d['at']) / d.get('for', .32))
        p = pose_at(now, t, track.seed)
        if before and k < 1:
            p = K.blend(pose_at(before, t, track.seed), p, k)
        j = figure(c, p, s.role, t, 1, s.turn, seed=track.seed, core=s.core)
        if s.tears:
            from .signs import _drop
            x, y = j['head']
            for i in range(4):
                q = (t * .8 + i / 4) % 1; _drop(c, s.turn * (x + 22 + 18 * q), y + 6 + 230 * q * q, 9, 'tear', s.tears * min(1, q * 6) * (1 - q ** 3))

    def transition(self, c, before, shot, t, k):
        self.draw(c, shot, t)                                    # 硬切加一下冲镜，不叠化

    def at(self, t):
        t += 1e-4
        shot = self.shots[max(i for i, s in enumerate(self.shots) if s.start <= t)]
        px, surface = glow.canvas(self.W, self.H); c = surface.getCanvas()
        self.draw(c, shot, t); bloom(px, glow.frame(px), self.W, self.H, .55 if self.look == 'signal' else 1.0)
        if getattr(shot, 'caption', True):
            self.word(c, t, getattr(shot, 'capY', 1240))
        return glow.frame(px)

    def word(self, c, t, y):
        """屏幕中间一次一个词，前半白、后半变色。"""
        g = next((g for g in self.groups if g.start <= t < g.end), None)
        if not g:
            return
        s = re.sub(r'^[^\w\']+|[^\w\'!?%]+$', '', g.words[0]['text']).upper()
        look = LOOKS[self.look]; f = fit(look['font'], look['size'], s, 900); w = f.measureText(s); n = len(s); cut = round(n * .5) if n > 3 else 0 if g.words[0]['hot'] or n == 3 else n
        k = .86 + .14 * pop((t - g.start) / .12); x = -w / 2; c.save(); c.translate(540, y); c.scale(k, k); up = look['size'] * .36
        halo = line(look['bg'], 26); halo.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9)); c.drawString(s, x, up, f, halo); c.drawString(s, x, up, f, line('#000000', 12))
        c.drawString(s[:cut], x, up, f, fill('#FFFFFF')); c.drawString(s[cut:], x + f.measureText(s[:cut]), up, f, fill(look['key'])); c.restore()
