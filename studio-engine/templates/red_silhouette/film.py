"""S03 单色剪影：纯黑底，前面是亮色发光的剪影小人，身后是同色的暗图标，上方小字逐词变色，镜头之间淡入淡出。"""
import skia

from .. import scene_kit as K
from ..scene_kit import box, clamp, ease, fill, line, linear, mix, pop, radial
from .figure import EFFECTS, MOVES, effect, figure, pose
from .symbols import SYMBOLS
from .props import BEHIND, GROUNDS, HANDS

GROUND = 1400
PLACES = {'left': 330, 'center': 540, 'right': 750, 'midleft': 430, 'midright': 650}
BLACK = '#000000'


class Film(K.Film):
    LIMIT, CHARS, FADE = 3, 18, .34

    def setup(self):
        self.ink = self.script.get('ink', '#FF8A1F')
        self.shade = mix(BLACK, self.ink, self.script.get('shade', .36))
        self.captions = K.Caption(self.groups, self.W, 420, 92, 'Outfit-SemiBold', color='#FFFFFF', ink=self.ink, width=.86, upper=False, gap=1.12)
        for s in self.shots:
            for y in getattr(s, 'symbols', []):
                if y['icon'] not in SYMBOLS:
                    raise ValueError(f'{s.where}: unknown symbol {y["icon"]}')
            for y in getattr(s, 'props', []):
                if y['kind'] not in GROUNDS:
                    raise ValueError(f'{s.where}: unknown prop {y["kind"]}')
            s.people = []
            for a in getattr(s, 'actors', []):
                for d in [a, *a.get('do', [])]:
                    if d.get('move', 'stand') not in MOVES or d.get('tool') and d['tool'] not in HANDS or d.get('fx') and d['fx'] not in EFFECTS:
                        raise ValueError(f'{s.where}: unknown move, tool or fx in {d}')
                if a.get('place', 'center') not in PLACES:
                    raise ValueError(f'{s.where}: unknown place {a["place"]}')
                s.people.append(K.Track({**a, 'x': a.get('x', PLACES[a.get('place', 'center')])}, s.start, move='stand', turn=1, size=1.0, look='', face='', tool='', fx=''))

    def draw(self, c, shot, t):
        c.clear(K.col(BLACK))
        self.content(c, shot, t)

    def content(self, c, shot, t):
        k = clamp((t - shot.start) / max(1, shot.end - shot.start))
        c.save()
        c.saveLayer(None, None)
        for y in getattr(shot, 'symbols', []):
            a, out = y.get('start', shot.start), y.get('end')
            if t < a or (out and t > out + .3):
                continue
            al = ease((t - a) / .45 if a > shot.start else 1) * (1 - ease((t - out) / .3) if out else 1)
            c.save()
            c.translate(y.get('x', 540), y.get('y', 800) - 14 * k)
            z = y.get('size', 1.0) * (1 + .05 * k)
            c.scale(z, z)
            if al < 1:
                c.saveLayerAlpha(None, round(255 * al))
            SYMBOLS[y['icon']](c, dict(u=t - a, t=t, at=y.get('at'), ink=self.shade, hot=self.ink))
            if al < 1:
                c.restore()
            c.restore()
        fade = linear((0, 1010), (0, 1240), [(0, BLACK, 0), (1, BLACK, 1)])       # 图标下半截淡进黑里
        fade.setBlendMode(skia.BlendMode.kDstOut)
        c.drawRect(box(0, 1010, self.W, self.H), fade)
        c.restore()
        people = [(a, a.state(t)) for a in shot.people]
        people = [(a, s) for a, s in people if s]
        for a, s in people:
            c.drawCircle(s.x, GROUND - 240, 420, radial((s.x, GROUND - 240), 420, [(0, self.ink, .13), (1, self.ink, 0)]))
        self.props(c, shot, t, True)
        for a, s in people:
            now, before, since = a.base['move'], None, a.at_
            for d in a.steps:
                if t >= d['at'] and 'move' in d:
                    before, now, since, turn_for = now, d['move'], d['at'], d.get('for', .4)
            view, p = pose(now, t + a.seed, t - since, before, ease((t - since) / turn_for) if before else 1)
            late = a.data.get('at') is not None
            al = (s.enter if late else 1) * (1 - s.leave)
            c.save()
            c.translate(s.x, GROUND); c.scale(s.size, s.size)
            if al < 1:
                c.saveLayerAlpha(None, round(255 * al))
            f = HANDS.get(s.tool)
            c.save(); c.scale(s.turn, 1)
            j = figure(c, view, p, self.ink, s.look, s.face, t, (lambda c, j: f(c, j, self.ink, t)) if f else None); c.restore()
            if s.fx:
                c.save(); c.translate(j['head'][0] * s.turn, j['head'][1]); effect(c, s.fx, self.ink, t); c.restore()
            if al < 1:
                c.restore()
            c.restore()
        self.props(c, shot, t, False)
        c.restore()

    def props(self, c, shot, t, behind):
        for y in getattr(shot, 'props', []):
            a, out = y.get('start', shot.start), y.get('end')
            if (y['kind'] in BEHIND) != behind or t < a or (out and t > out + .3):
                continue
            al = (ease((t - a) / .3) if a > shot.start else 1) * (1 - ease((t - out) / .3) if out else 1)
            c.save(); c.translate(y.get('x', 540), GROUND); z = y.get('size', 1.0); c.scale(z, z)
            if al < 1:
                c.saveLayerAlpha(None, round(255 * al))
            front = y['kind'] in ('cube', 'stool') and any(m.startswith('stool') for p in shot.people for m in [p.base['move'], *(d.get('move', '') for d in p.steps)])
            GROUNDS[y['kind']](c, mix(BLACK, self.ink, .42) if front else self.ink, t, t - a)      # 正面坐着时凳子暗一档，和腿分开
            if al < 1:
                c.restore()
            c.restore()

    def transition(self, c, before, shot, t, k):
        """淡出再淡入，中间短暂叠在一起。"""
        c.clear(K.col(BLACK))
        for s, a in ((before, 1 - ease(k * 1.5)), (shot, ease(k * 1.5 - .5))):
            if a > 0:
                c.saveLayerAlpha(None, round(255 * a))
                self.content(c, s, t)
                c.restore()

    def overlay(self, c, t):
        c.drawRect(box(0, GROUND - 1, self.W, GROUND + 4), linear((0, 0), (self.W, 0), [(0, '#FFFFFF', .12), (.5, '#FFFFFF', .75), (1, '#FFFFFF', .12)]))
        name = self.script.get('watermark', '')
        if name:
            K.text(c, name, 54, GROUND + 52, K.font('Outfit-SemiBold', 34), fill('#FFFFFF', .55), 'left')
        if t < .3:
            c.drawRect(box(0, 0, self.W, self.H), fill(BLACK, .55 * (1 - t / .3)))
        self.captions.draw(c, t)
