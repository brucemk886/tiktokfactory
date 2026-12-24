"""S18 线框+数据：近黑背景、一束灰光、白色细线假人和数据面板，只有一个强调色；字幕是一行等宽小字加一行粗大字。"""
from types import SimpleNamespace

import skia

from core import timing

from .. import scene_kit as K
from ..scene_kit import box, clamp, ease, fill, font, line, linear, noise, oval, pop, pose_at, radial
from .figure import WHO, figure
from .props import DEFAULTS, PROPS, climber, organs, void


class Film(K.Film):
    FADE = .22

    def setup(self):
        self.accent = self.script.get('accent') or '#2FE0C4'
        self.fr = self.script.get('language') == 'fr'
        self.grain = K.grain_image(self.W, self.H, 10)
        self.titles = []
        for s in self.shots:
            s.lens = K.Track(getattr(s, 'camera', {}), s.start, x=540, y=1000, zoom=1.0)
            s.lamp = K.Track(getattr(s, 'light', {}), s.start, x=540, y=980, power=1.0)
            s.things = []
            for p in getattr(s, 'show', []):
                if 'who' in p:
                    for d in [p, *p.get('do', [])]:
                        if d.get('who', 'him') not in WHO or not (d.get('pose', 'stand') in K.POSES or d['pose'] in K.WALKS):
                            raise ValueError(f'{s.where}: unknown who or pose {d}')
                    s.things.append(K.Track({'id': p['who'], **p}, s.start, x=540, y=1500, size=1.0, pose='stand', turn=1, organs=0.0, calm=0.0, void=-1.0, climb=-1.0, a=1.0, since=9))
                elif p.get('kind') in PROPS:
                    s.things.append(K.Track(p, s.start, x=540, y=860, size=1.0, **DEFAULTS.get(p['kind'], {})))
                else:
                    raise ValueError(f'{s.where}: unknown kind {p}')
            self.titles += self.lines(s)
        for a, b in zip(self.titles, self.titles[1:]):
            a.end = min(b.start, a.words[-1]['end'] + 1.1)

    def lines(self, s):
        """字幕：lines 写成 "小字 | 大字"，按顺序对应旁白的词；不写就按标点断句，最后三个词做大字。"""
        rows, words = getattr(s, 'lines', None), list(s.spoken)
        if not rows:
            rows, cur = [], []
            for w in words:
                cur.append(w['text'])
                if w['stop'] or len(cur) == 7:
                    n = min(3, len(cur)); rows.append(' '.join(cur[:-n]) + ' | ' + ' '.join(cur[-n:])); cur = []
            if cur:
                rows.append('| ' + ' '.join(cur))
        out = []
        for r in rows:
            small, big = ([w for w in p.split() if timing.plain(w)] for p in r.split('|'))
            n = len(small) + len(big)
            part, words = words[:n], words[n:]
            if [timing.plain(w['text']) for w in part] != [timing.plain(w) for w in small + big]:
                raise ValueError(f'{s.where}: caption "{r}" does not match the narration')
            part = [dict(w, text=x) for w, x in zip(part, small + big)]
            out.append(SimpleNamespace(start=part[0]['start'], end=part[-1]['end'] + 1, words=part, small=part[:len(small)], big=part[len(small):]))
        if words:
            raise ValueError(f'{s.where}: captions stop before the end of the narration')
        return out

    def back(self, c):
        c.clear(K.col('#08090B'))
        for i in range(9):
            c.drawLine(0, 420 + i * 130, self.W, 420 + i * 130, line('#FFFFFF', 2, .022))
        for i in range(8):
            c.drawLine(70 + i * 134, 0, 70 + i * 134, self.H, line('#FFFFFF', 2, .018))

    def draw(self, c, shot, t):
        c.drawImage(self.cached('back', self.W, self.H, self.back), 0, 0)
        g = shot.lamp.state(t)
        c.drawRect(box(0, 0, self.W, self.H), radial((g.x, g.y), 860, [(0, '#8B9094', .46 * g.power), (.45, '#5A5F64', .24 * g.power), (1, '#0B0C0F', 0)]))
        L = shot.lens.state(t)
        life = clamp((t - shot.start) / max(1, shot.end - shot.start))
        z = L.zoom * (1 + .055 * life)
        c.save(); c.translate(540, 1000); c.scale(z, z); c.translate(-L.x, -L.y)
        if getattr(shot, 'floor', True):
            y = getattr(shot, 'floorY', 1500)
            c.drawRect(box(-400, y, 1500, y + 900), linear((0, y), (0, y + 420), [(0, '#050607', .80), (1, '#050607', .35)])); c.drawLine(-400, y, 1500, y, line('#E9ECEF', 3, .45))
        for p in shot.things:
            s = p.state(t, .3, .22)
            if not s:
                continue
            late = 'at' in p.data
            a = (clamp(s.enter * 1.6) if late else 1) * (1 - s.leave)
            c.save(); c.translate(s.x, s.y)
            if getattr(s, 'climb', -1) >= 0:         # 沿着山坡走
                c.translate(*climber(s.climb))
            c.scale(s.size, s.size)
            if a < 1:
                c.saveLayerAlpha(None, round(255 * a))
            if 'who' in p.data:
                self.person(c, p, s, t)
            else:
                if late and p.data['kind'] in ('node', 'badge24', 'gears', 'wave', 'venn'):
                    k = .8 + .2 * pop(s.enter); c.scale(k, k)
                PROPS[p.data['kind']](c, s, self)
            if a < 1:
                c.restore()
            c.restore()
        c.restore()
        for i in range(22):                          # 光里的浮尘
            x = (noise(i, 1) * self.W + 26 * noise(i, 5) * t) % self.W; y = (noise(i, 2) * self.H - 16 * t * (.4 + noise(i, 3))) % self.H
            c.drawCircle(x, y, 2 + 2 * noise(i, 4), fill('#FFFFFF', .10 + .14 * noise(i, 6)))

    def person(self, c, p, s, t):
        now, k, before = p.base['pose'], 1, None
        for d in p.steps:
            if t >= d['at'] and 'pose' in d:
                before, now, k = now, d['pose'], ease((t - d['at']) / .34)
        q = pose_at(now, t, p.seed)
        if before and k < 1:
            q = K.blend(pose_at(before, t, p.seed), q, k)
        inside = organs(s.organs, t, self, s.calm) if s.organs else void(s.void, t, self) if s.void >= 0 else None
        c.drawOval(oval(0, 6, 120, 13), fill('#000000', .5))
        figure(c, q, p.data['who'], 1 if s.turn >= 0 else -1, s.a, inside, clear=ease(s.organs * 4) if s.organs else 0)

    def overlay(self, c, t):
        c.drawRect(box(0, 0, self.W, 560), linear((0, 0), (0, 560), [(0, '#08090B', .96), (.62, '#08090B', .72), (1, '#08090B', 0)]))
        g = next((g for g in self.titles if g.start - .05 <= t < g.end), None)
        if g:
            out = 1 - ease((t - g.end + .14) / .14)
            if g.small:                              # 小字像打字机一样出现
                s = ' '.join(w['text'] for w in g.small).upper()
                n = sum(len(w['text']) * clamp((t - w['start'] + .03) / .12) + (t >= w['start']) for w in g.small)
                f = font('JetBrainsMono-Bold', 36); track = 3.5
                w = sum(f.measureText(x) + track for x in s) - track
                if w > 920:
                    f.setSize(36 * 920 / w); w = 920; track *= 920 / w
                x = (self.W - w) / 2
                for i, ch in enumerate(s):
                    if i < n:
                        c.drawString(ch, x, 262, f, fill('#A9AEB6', out))
                    x += f.measureText(ch) + track
            if g.big:
                ws = [w['text'].upper() for w in g.big]
                f = font('Anton-Regular', 132); gap = 26
                w = sum(f.measureText(x) for x in ws) + gap * (len(ws) - 1)
                k = min(1, 930 / w); f.setSize(132 * k); w *= k; gap *= k
                x = (self.W - w) / 2
                y = 340 + 74 * k
                for word, tx in zip(g.big, ws):
                    u = ease((t - word['start'] + .04) / .16); n = f.measureText(tx)
                    if u:
                        c.drawString(tx, x, y + 26 * (1 - u), f, linear((0, y - 110 * k), (0, y), [(0, '#FFFFFF', u * out), (1, '#CFCBC0', u * out)]))
                    x += n + gap
        c.drawImage(self.grain, 0, 0)
