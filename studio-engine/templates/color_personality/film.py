"""S14 颜色性格：渐变上色的高个子卡通人物，纯色花纹房间，斜贴的大标签，镜头一直在推拉，上方逐词出现的字幕。"""
import math

import skia

from .. import scene_kit as K
from ..scene_kit import box, clamp, ease, fill, font, line, linear, noise, pop, pose_at
from ..scene_kit.casts import pack
from . import folk
from .persona import FACES, FIELDS, LOOKS, persona
from .props import DEFAULTS, PROPS, ROOMS, heart, iceberg, lake, room

SPECIAL = {'lake': lake, 'iceberg': iceberg}
HOLDS = ('mug', 'heart')
CAP_Y, CAP = 318, 74


def held(kind, t):
    def paint(c, j):
        x, y = j['haR']
        c.save(); c.translate(x, y)
        if kind == 'mug':
            c.drawArc(K.oval(56, -14, 24, 26), -90, 180, False, line('#2F74E0', 11)); c.drawRRect(K.rr(-46, -62, 52, 40, 14), fill('#2F74E0')); c.drawRRect(K.rr(-46, -62, 52, 40, 14), line('#FFFFFF', 5))
            for i in (-1, 1):
                v = (t * .6 + i * .25) % 1
                c.drawPath(K.smooth([(i * 16 + 9 * math.sin(k * 1.4 + t * 3), -76 - k * 16 - 26 * v) for k in range(5)]), line('#FFFFFF', 7, .8 * math.sin(v * math.pi)))
        elif kind == 'heart':
            heart(c, 14, -52, 1.7 + .12 * math.sin(t * 6), '#F2506A')
        c.restore()
    return paint


class Film(K.Film):
    LIMIT, CHARS, FADE = 4, 24, .24

    def setup(self):
        look = pack(__file__, self.script); self.world = look.get('world')
        self.folk = {k: {**look['cast'].get(k, {}), **(self.script.get('cast') or {}).get(k, {})} for k in LOOKS}
        self.looks = {k: tuple({**dict(zip(FIELDS, v)), **{q: n for q, n in self.folk[k].items() if q in FIELDS}}.values()) for k, v in LOOKS.items()}
        for i, s in enumerate(self.shots):
            s.world = getattr(s, 'world', None) or list(ROOMS)[i % len(ROOMS)]
            if s.world not in ROOMS and s.world not in SPECIAL:
                raise ValueError(f'{s.where}: unknown world {s.world}')
            s.lens = K.Track(getattr(s, 'camera', {}), s.start, x=540, y=960, zoom=1.0)
            s.things = []
            for p in getattr(s, 'show', []):
                if 'who' in p:
                    for d in [p, *p.get('do', [])]:
                        if d.get('who', 'vera') not in LOOKS or d.get('face', 'calm') not in FACES or not (d.get('pose', 'stand') in K.POSES or d['pose'] in K.WALKS) or d.get('hold', '') not in ('', *HOLDS):
                            raise ValueError(f'{s.where}: unknown who, face, pose or hold {d}')
                    s.things.append(K.Track({'id': p['who'], **p}, s.start, x=540, y=1560, size=1.0, pose='stand', face='calm', turn=1, gray=0.0, gx=0.0, gy=0.0, hold='', since=9, cut=0))
                elif p.get('kind') in PROPS:
                    s.things.append(K.Track(p, s.start, x=540, y=900, size=1.0, **DEFAULTS.get(p['kind'], {})))
                else:
                    raise ValueError(f'{s.where}: unknown kind {p}')
        f, g = font('Figtree-Regular', CAP), font('Figtree-ExtraBold', CAP)
        for q in self.groups:                        # 字幕按粗体宽度排好位置，高亮时不会挪动
            rows, w = [[]], 0
            for x in q.words:
                n = g.measureText(x['text'])
                if rows[-1] and w + n > self.W * .80:
                    rows.append([]); w = 0
                rows[-1].append((x, n)); w += n + 20
            q.spots = []
            for r, row in enumerate(rows):
                x = (self.W - sum(n for _, n in row) - 20 * (len(row) - 1)) / 2
                for word, n in row:
                    q.spots.append((word, x, CAP_Y + 27 + r * CAP * 1.16, n)); x += n + 20

    # ----- 画面 -----
    def draw(self, c, shot, t):
        L = shot.lens.state(t)
        life = (t - shot.start) / max(1, shot.end - shot.start)
        z = L.zoom * (1 + .05 * clamp(life))
        c.save(); c.translate(540, 960); c.scale(z, z); c.translate(-L.x, -L.y)
        if shot.world in SPECIAL:
            SPECIAL[shot.world](c, t, self.W, self.H)
        else:                                        # 房间比画面大一圈
            w, h = int(self.W * 1.3), int(self.H * 1.3)
            c.drawImage(self.cached(('room', shot.world), w, h, self.backdrop(shot.world, w, h)), 540 - w / 2, 1960 - h)
        for p in shot.things:
            s = p.state(t, .3, .22)
            if s:
                self.person(c, p, s, t) if 'who' in p.data else self.thing(c, p, s, t)
        c.restore()

    def backdrop(self, name, w, h):
        if not self.world:
            return room(name, w, h)
        a, b, _, floor, _ = ROOMS[name]
        return lambda c: folk.ROOMS[self.world](c, w, h, a, b, floor, name)

    def thing(self, c, p, s, t):
        c.save(); c.translate(s.x, s.y); c.scale(s.size, s.size)
        a = (clamp(s.enter * 2.4) if p.at_ > 0 and 'at' in p.data else 1) * (1 - s.leave)
        if a < 1:
            c.saveLayerAlpha(None, round(255 * a))
        PROPS[p.data['kind']](c, s, t, self)
        if a < 1:
            c.restore()
        c.restore()

    def person(self, c, p, s, t):
        now, k, before = p.base['pose'], 1, None
        for d in p.steps:
            if t >= d['at'] and 'pose' in d:
                before, now, k = now, d['pose'], pop((t - d['at']) / .34)
        q = pose_at(now, t, p.seed)
        if before and k != 1:
            q = K.blend(pose_at(before, t, p.seed), q, k)
        late = 'at' in p.data
        c.save()
        if s.cut:                                    # 站在船里、柜台后面时，下半身不画
            c.clipRect(box(-600, -600, 3000, s.cut))
        c.translate(s.x, s.y + (120 * (1 - pop(s.enter)) if late else 0)); c.scale(s.size, s.size)
        c.drawOval(K.oval(0, 14, 170, 20), fill('#0A0A20', .22 * (1 - s.leave)))
        a = (clamp(s.enter * 2.4) if late else 1) * (1 - s.leave)
        if a < 1:
            c.saveLayerAlpha(None, round(255 * a))
        if s.since < .3:                             # 换动作时轻轻压缩回弹
            b = math.sin(s.since / .3 * math.pi) * .022
            c.scale(1 - b, 1 + b)
        d = self.folk[p.data['who']]
        if d.get('kind'):
            folk.draw(c, d, q, s.face, t, 1 if s.turn >= 0 else -1, s.gray, p.blink(t), (s.gx, s.gy), held(s.hold, t) if s.hold else None)
        else:
            persona(c, q, self.looks, p.data['who'], s.face, t, 1 if s.turn >= 0 else -1, s.gray, p.blink(t), (s.gx, s.gy), held(s.hold, t) if s.hold else None)
        if a < 1:
            c.restore()
        c.restore()

    def transition(self, c, before, shot, t, k):
        """整屏快速滑走，带几条速度线。"""
        q = ease(k); d = -1 if shot.index % 2 else 1
        c.save(); c.translate(d * q * self.W, 0); c.clipRect(box(0, 0, self.W, self.H)); self.draw(c, before, t); c.restore()
        c.save(); c.translate(d * (q - 1) * self.W, 0); c.clipRect(box(0, 0, self.W, self.H)); self.draw(c, shot, t); c.restore()
        for i in range(12):
            y = noise(i, shot.index) * self.H; x = noise(i, 3) * self.W; n = 420 * math.sin(k * math.pi)
            c.drawLine(x - n / 2, y, x + n / 2, y, line('#FFFFFF', 4, .5 * math.sin(k * math.pi)))

    def overlay(self, c, t):
        g = next((g for g in self.groups if g.start - .05 <= t < g.end), None)
        c.drawRect(box(0, 130, self.W, 600), linear((0, 130), (0, 600), [(0, '#141433', 0), (.34, '#141433', .56), (.62, '#141433', .50), (1, '#141433', 0)]))
        if not g:
            return
        for w, x, y, n in g.spots:
            u = t - w['start']
            now = w is max((v for v in g.words if v['start'] <= t + .02), key=lambda v: v['start'], default=None)
            if u < -.22:
                continue
            k = ease((u + .22) / .24)                # 快说到时由模糊变清楚
            hot = w['hot'] and u > -.02
            f = font('Figtree-ExtraBold' if now or w['hot'] else 'Figtree-Regular', CAP)
            dx = (n - f.measureText(w['text'])) / 2
            if hot:
                b = box(x - 13, y - 67, x + n + 13, y + 21); e = ease(u / .15)
                c.drawRect(b, fill('#2F6BE0', .28 * e)); c.drawRect(b, line('#6FA2FF', 4, e, cap=skia.Paint.kButt_Cap))
                for px, py in ((b.left(), b.top()), (b.right(), b.top()), (b.left(), b.bottom()), (b.right(), b.bottom())):
                    c.drawCircle(px, py, 8 * e, fill('#FFFFFF')); c.drawCircle(px, py, 8 * e, line('#2F6BE0', 3))
            paint = fill('#FFFFFF', (1 if now or w['hot'] else .82) * k)
            if k < 1:
                paint.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9 * (1 - k) + .1))
            c.drawString(w['text'], x + dx, y, f, paint)
