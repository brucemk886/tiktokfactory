"""S03 单色剪影：纯黑底，前面是亮色发光的剪影小人，身后是同色的暗图标，上方小字逐词变色，镜头之间淡入淡出。"""
import skia

from .. import scene_kit as K
from ..scene_kit import box, clamp, ease, fill, line, linear, mix, pop, radial
from ..scene_kit.casts import pack
from . import figure as body, worlds
from .figure import EFFECTS, MOVES, dress, effect, figure, pose
from .symbols import SYMBOLS
from .props import BEHIND, GROUNDS, HANDS

GROUND = 1400
PLACES = {'left': 330, 'center': 540, 'right': 750, 'midleft': 430, 'midright': 650}
BLACK = '#000000'


class Film(K.Film):
    LIMIT, CHARS, FADE = 3, 18, .34

    def setup(self):
        look = pack(__file__, self.script)
        base, self.world = look.get('cast', {}), look.get('world')
        body.OTHERS.clear()
        body.ME.clear()
        self.cast = {**base, **{k: {**base.get(k, {}), **v} for k, v in (self.script.get('cast') or {}).items()}}
        self.ink = (self.script.get('dress') or {}).get('me', {}).get('ink') or self.script.get('ink') or self.cast.get('me', {}).get('ink') or '#FF8A1F'
        self.shade = mix(BLACK, self.ink, self.script.get('shade', .36))
        self.captions = K.Caption(self.groups, self.W, 420, 92, 'Outfit-SemiBold', color='#FFFFFF', ink=self.ink, width=.86, upper=False, gap=1.12)
        if self.world:
            w = worlds.WORLDS[self.world]
            self.ink = '#FFFFFF'                                 # 先画成黑底白形，worlds.coat 再换颜色
            self.shade = '#666666'
            body.ME.update(self.cast.get('me', {}))
            body.OTHERS.update(dress({}, look.get('others', {})))
            cap = dict(y=420, size=92, width=.86, upper=False, gap=1.12)
            self.captions = K.Caption(self.groups, self.W, name='Outfit-SemiBold', **{**cap, **w['caption']})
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
        if self.world:
            worlds.back(c, self.world, self.W, self.H, t)
        else:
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
            al, q, done = self.coat(c, 'symbol', None, al)
            q.save()
            q.translate(y.get('x', 540), y.get('y', 800) - 14 * k)
            z = y.get('size', 1.0) * (1 + .05 * k)
            q.scale(z, z)
            if al < 1:
                q.saveLayerAlpha(None, round(255 * al))
            SYMBOLS[y['icon']](q, dict(u=t - a, t=t, at=y.get('at'), ink=self.shade, hot=self.ink))
            if al < 1:
                q.restore()
            q.restore()
            done()
        fade = linear((0, 1010), (0, 1240), [(0, BLACK, 0), (1, BLACK, 1)])       # 图标下半截淡进黑里
        fade.setBlendMode(skia.BlendMode.kDstOut)
        c.drawRect(box(0, 1010, self.W, self.H), fade)
        c.restore()
        people = [(a, a.state(t)) for a in shot.people]
        people = [(a, s) for a, s in people if s]
        for a, s in people:
            if not self.world:
                c.drawCircle(s.x, GROUND - 240, 420, radial((s.x, GROUND - 240), 420, [(0, self.ink, .13), (1, self.ink, 0)]))
        self.props(c, shot, t, True)
        for a, s in people:
            now, before, since = a.base['move'], None, a.at_
            for d in a.steps:
                if t >= d['at'] and 'move' in d:
                    before, now, since, turn_for = now, d['move'], d['at'], d.get('for', .4)
            view, p = pose(now, t + a.seed, t - since, before, ease((t - since) / turn_for) if before else 1)
            p = dress(p, self.look_of(a.data.get('id')))
            late = a.data.get('at') is not None
            al, q, done = self.coat(c, 'person', a.data.get('id'), (s.enter if late else 1) * (1 - s.leave))
            q.save()
            q.translate(s.x, GROUND); q.scale(s.size, s.size)
            if al < 1:
                q.saveLayerAlpha(None, round(255 * al))
            f = HANDS.get(s.tool)
            q.save(); q.scale(s.turn, 1)
            j = figure(q, view, p, self.ink, s.look, s.face, t, (lambda c, j: f(c, j, self.ink, t)) if f else None); q.restore()
            if s.fx:
                q.save(); q.translate(j['head'][0] * s.turn, j['head'][1]); effect(q, s.fx, self.ink, t); q.restore()
            if al < 1:
                q.restore()
            q.restore()
            done()
        self.props(c, shot, t, False)
        c.restore()

    def look_of(self, who):
        """没写过外形的人，换了世界时借用 b 的，免得画回普通火柴人。"""
        return self.cast.get(who) or (self.cast.get('b', {}) if self.world else {})

    def coat(self, c, part, who, al):
        """换了世界时开一层，收起来时整体换成那个世界的颜色。淡入淡出要放在换色之后，不然半透明会被当成暗色。
        返回（还要在里面画的透明度，往哪张画布上画，画完要调用的收尾）。"""
        if not self.world:
            return al, c, lambda: None
        w = worlds.WORLDS[self.world]
        ink = self.look_of(who).get('ink') or w['ink'] if part == 'person' else (w['fire'] if who == 'flames' else w['hot']) if part == 'prop' else w['ink']
        area = box(0, 60, self.W, 1300) if part == 'symbol' else box(0, 560, self.W, GROUND + 60)
        rec = skia.PictureRecorder()
        q = rec.beginRecording(box(0, 0, self.W, self.H))

        def done():
            """先画一张很小的看看东西占多大地方，再只在那一块上换色和描光，省掉空白处的计算。"""
            pic = rec.finishRecordingAsPicture()
            tiny = skia.Surface(self.W // 8, self.H // 8)
            with tiny as d:
                d.scale(.125, .125); d.drawPicture(pic)
            a = tiny.makeImageSnapshot().toarray()[..., 3]
            ys, xs = a.any(1).nonzero()[0], a.any(0).nonzero()[0]
            if not len(ys):
                return
            tight = box(xs[0] * 8 - 56, ys[0] * 8 - 56, xs[-1] * 8 + 64, ys[-1] * 8 + 64)
            if not tight.intersect(area):
                return
            c.save(); c.clipRect(tight)
            if al < 1:
                c.saveLayerAlpha(tight, round(255 * al))
            c.saveLayer(tight, worlds.coat(self.world, part, ink))
            c.clear(K.col(BLACK)); c.drawPicture(pic); c.restore()
            if al < 1:
                c.restore()
            c.restore()
        return 1, q, done

    def props(self, c, shot, t, behind):
        for y in getattr(shot, 'props', []):
            a, out = y.get('start', shot.start), y.get('end')
            if (y['kind'] in BEHIND) != behind or t < a or (out and t > out + .3):
                continue
            al = (ease((t - a) / .3) if a > shot.start else 1) * (1 - ease((t - out) / .3) if out else 1)
            al, q, done = self.coat(c, *(('person', 'me') if y['kind'].startswith('bed') else ('prop', y['kind'])), al)      # 床上躺着的是主角
            q.save(); q.translate(y.get('x', 540), GROUND); z = y.get('size', 1.0) * (1.28 if y['kind'] == 'clouds' and body.ME.get('big', 1) > 1.2 else 1); q.scale(z, z)      # 大头小人的念头离头远一点
            if al < 1:
                q.saveLayerAlpha(None, round(255 * al))
            front = y['kind'] in ('cube', 'stool') and any(m.startswith('stool') for p in shot.people for m in [p.base['move'], *(d.get('move', '') for d in p.steps)])
            GROUNDS[y['kind']](q, mix(BLACK, self.ink, .42) if front else self.ink, t, t - a)      # 正面坐着时凳子暗一档，和腿分开
            if al < 1:
                q.restore()
            q.restore()
            done()

    def transition(self, c, before, shot, t, k):
        """淡出再淡入，中间短暂叠在一起。"""
        worlds.back(c, self.world, self.W, self.H, t) if self.world else c.clear(K.col(BLACK))
        for s, a in ((before, 1 - ease(k * 1.5)), (shot, ease(k * 1.5 - .5))):
            if a > 0:
                c.saveLayerAlpha(None, round(255 * a))
                self.content(c, s, t)
                c.restore()

    def overlay(self, c, t):
        if self.world:
            worlds.floor(c, self.world, self.W, self.H, t)
        else:
            c.drawRect(box(0, GROUND - 1, self.W, GROUND + 4), linear((0, 0), (self.W, 0), [(0, '#FFFFFF', .12), (.5, '#FFFFFF', .75), (1, '#FFFFFF', .12)]))
        name = self.script.get('watermark', '')
        if name:
            K.text(c, name, 54, GROUND + 52, K.font('Outfit-SemiBold', 34), fill('#FFFFFF', .55), 'left')
        if t < .3:
            c.drawRect(box(0, 0, self.W, self.H), fill(BLACK, .55 * (1 - t / .3)))
        self.captions.draw(c, t)
