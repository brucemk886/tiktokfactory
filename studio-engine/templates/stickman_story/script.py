"""Compiles the shots of a stick-figure script: who stands where and does what, when."""
from core.timing import resolve, split

from ..scene_kit.casts import pick
from .rig import Actor


class Shot:
    def __init__(self, index, data, words, start, end):
        self.index, self.words, self.start, self.end = index, words, start, end
        where = f'shot {index + 1}'
        moment = lambda value: resolve(value, words, start, end, where)
        self.set = moment(data.get('set') or {'name': 'void'})
        self.zoom = data.get('zoom', 1.0)
        self.push = data.get('push', 0.03)
        self.pan = data.get('pan', 0.0)
        self.drop = data.get('drop', 0)
        self.light = data.get('light', 0.0)
        self.lit = data.get('lit', 1.0)
        self.fade = data.get('fade', 0.18)
        self.panel_side = data.get('panel')
        self.props = moment(data.get('props', []))
        self.cast = []
        for member in data.get('cast', []):
            self.cast.append(self._member(member, moment, where))
        shadow = data.get('shadow')
        self.shadow = moment(shadow) if shadow else None
        if self.shadow:
            self.shadow_actor = Actor('shadow', {})
            self.shadow_actor.act(start - 1, '> reachR')
            self.shadow_actor.tracks.update(x=[(0, shadow['x'])], shR=[(0, 62)], scale=[(0, 1.72)])

    def _member(self, member, moment, where):
        actor = Actor(member['who'], member['look'])
        actor.inside = member.get('in')
        actor.orbit = moment(member['orbit']) if 'orbit' in member else None
        actor.tracks.update(x=[(0, member.get('x', 0.0))], z=[(0, member.get('z', 0.0))], scale=[(0, member.get('scale', 1.0))])
        for step in member.get('do', []):
            t, pose = moment(step[0]), step[1]
            options = dict(step[2]) if len(step) > 2 else {}
            duration = options.pop('for', None)
            target = options.pop('to', None)
            try:
                actor.act(t, pose, 0.28 if duration is None else duration)
            except ValueError as error:
                raise ValueError(f'{where}: {error}') from None
            if target is not None:
                distance = abs(target - actor.value('x', t))
                actor.walk(t, target, duration or max(0.45, distance / 1.25))
            for key, value in options.items():
                actor.set(key, t, value, 0.28 if duration is None else duration)
        if 'enter' in member:
            t = moment(member['enter'])
            actor.tracks['opacity'] = [(t, 0.0), (t + 0.25, 1.0)]
        return actor


def build(script, words, duration):
    chosen, built = pick(__file__, script), []
    looks = {who: script.get('cast', {}).get(who) or chosen.get(who, {}) for who in {*chosen, *script.get('cast', {})}}
    for small, who in (('mini', 'boy'), ('mgirl', 'girl')):              # 手机里的小人和本人一样
        looks[small] = looks.get(small) or looks.get(who, {})
    for index, (data, (spoken, start, end)) in enumerate(zip(script['shots'], split(script['shots'], words, duration))):
        cast = [dict(m, look={**looks[m['who']], **m.get('look', {})}) for m in data.get('cast', [])]
        built.append(Shot(index, dict(data, cast=cast), spoken, start, end))
    return built
