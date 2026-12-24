"""S13 恋爱假设：粉彩大头小人演“如果你和某某谈恋爱”，开头像老虎机一样滚出对象；贴纸标签、对话框，字幕白字黑边逐词变黄。"""
import skia

from .. import scene_kit as K
from ..scene_kit import box, clamp, ease, fill, font, line, pop
from .people import CAST, HAIR, MOODS, POSES, TOPS, person
from .places import FLOOR, PLACES
from .props import DEFAULTS, HOLD, PROPS, STILL


class Film(K.Film):
    LIMIT, CHARS, FADE = 4, 20, 0

    def setup(self):
        self.cast = {k: dict(v) for k, v in CAST.items()}
        for k, v in (self.script.get('cast') or {}).items():
            self.cast[k] = {**CAST.get(k, CAST['you']), **v}
            if self.cast[k]['hair'] not in HAIR or self.cast[k]['top'] not in TOPS:
                raise ValueError(f'cast {k}: unknown hair or top')
        for s in self.shots:
            s.lens = K.Track(getattr(s, 'camera', {}), s.start, x=540, y=960, zoom=1.0)
            if s.set.get('name') not in PLACES:
                raise ValueError(f"{s.where}: unknown set {s.set.get('name')}")
            s.things = []
            for p in getattr(s, 'show', []):
                if 'who' in p and 'kind' not in p:
                    for d in [p, *p.get('do', [])]:
                        if p['who'] not in self.cast or d.get('pose', 'stand') not in POSES or d.get('mood', 'smile') not in MOODS or d.get('hold', '') not in ('', *HOLD):
                            raise ValueError(f'{s.where}: unknown who, pose, mood or hold {d}')
                    s.things.append(K.Track({'id': p['who'], 'pose': 'stand', **p}, s.start, x=540, y=FLOOR + 90, size=1.0, mood='smile', turn=1, look=0.0, walk=0.0, talk=False, lean=0.0, hold='', apron=False, hop=0.0))
                elif p.get('kind') in PROPS:
                    s.things.append(K.Track(p, s.start, x=0 if p['kind'] in STILL[:5] else 540, y=0 if p['kind'] in STILL[:5] else FLOOR, size=1.0, **DEFAULTS.get(p['kind'], {})))
                else:
                    raise ValueError(f'{s.where}: unknown kind {p}')

    def lid(self, t):
        b = (t + .6) % 3.1
        return abs(b - .09) / .09 if b < .18 else 1

    def draw(self, c, shot, t):
        L = shot.lens.state(t); life = clamp((t - shot.start) / max(1, shot.end - shot.start)); u = t - shot.start
        z = L.zoom * (1 + .025 * life) * (1 + .05 * (1 - ease(u / .3)) if shot.start else 1)
        c.save(); c.translate(540, 960); c.scale(z, z); c.translate(-L.x, -L.y)
        S = shot.set
        back = self.cached('set' + repr(sorted(S.items(), key=str)), self.W, self.H, lambda q: PLACES[S['name']](q, S))
        c.drawImageRect(back, box(0, 1916, 1080, 1920), box(0, 1915, 1080, 2500))    # 镜头往下移时接着铺地面
        c.drawImage(back, 0, 0)
        for p in shot.things:
            s = p.state(t, .32, .16)
            if not s:
                continue
            kind = p.data.get('kind')
            a = (clamp(s.enter * 2.5) if 'at' in p.data else 1) * (1 - s.leave); k = pop(s.enter) if 'at' in p.data and kind not in STILL and not p.data.get('slide') else 1
            c.save(); c.translate(s.x, s.y); c.scale(s.size * k, s.size * k)
            if a < 1:
                c.saveLayerAlpha(None, round(255 * a))
            if kind:
                PROPS[kind](c, s, self)
            else:
                now, m, before = p.base['pose'], 1, None
                for d in p.steps:
                    if t >= d['at'] and 'pose' in d:
                        before, now, m = now, d['pose'], pop((t - d['at']) / .32)
                c.translate(0, -34 * s.hop * abs(K.math.sin(t * 7 + p.seed)))
                person(c, self.cast[p.data['who']], now, before, m, t, p.seed, s.mood, 1 if s.turn >= 0 else -1, s.look, p.blink(t), s.walk, s.talk, s.lean, HOLD.get(s.hold), s.apron)
            if a < 1:
                c.restore()
            c.restore()
        c.restore()

    def overlay(self, c, t):
        g = next((g for g in self.groups if g.start - .04 <= t < g.end), None)
        if not g:
            return
        f = font('Montserrat-ExtraBold', 68); sp = 20; ws = [(w, f.measureText(w['text'])) for w in g.words]; total = sum(x for _, x in ws) + sp * (len(ws) - 1); q = min(1, 940 / total)
        k = .9 + .1 * pop((t - g.start + .04) / .18); c.save(); c.translate(540, 1452); c.scale(q * k, q * k); x = -total / 2
        for step in (0, 1):
            x = -total / 2
            for w, m in ws:
                on = w['start'] - .03 <= t < max(w['end'], w['start'] + .16) + .03
                if step:
                    c.drawString(w['text'], x, 24, f, fill('#FFD23F' if on or w['hot'] and t >= w['start'] else '#FFFFFF'))
                else:
                    c.drawString(w['text'], x, 24, f, line('#1E1830', 22)); c.drawString(w['text'], x, 31, f, line('#1E1830', 20))
                x += m + sp
        c.restore()
