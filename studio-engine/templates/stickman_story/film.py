"""Draws the frame at any moment of a compiled script."""
import math

import skia

from core.captions import Captions
from core.draw import View, compose, ease, grow, rounded, spotlight

from . import props as P
from .figure import figure
from .layout import LAYOUTS
from .rig import HEAD_R, solve
from .script import build
from . import worlds
from ..scene_kit.casts import pack
from .sets import SETS, chess_table, ground, lamp_shade


class Context:
    """What props need to know about the current moment: where everybody is and which view to draw with."""

    def __init__(self, film, shot, t):
        self.film, self.layout, self.shot, self.accent = film, film.layout, shot, film.accent
        self.view = film.layout.view(shot, t)
        self.poses, self.joints, self.heads = {}, {}, {}
        self.thought = next((p for p in shot.props if p['type'] == 'thought'), None)
        if self.thought:
            owner = next(a for a in shot.cast if a.name == self.thought['who'])
            self.thought['owner_x'] = owner.value('x', shot.start)
        for actor in shot.cast:
            if actor.inside in ('thought', 'story'):
                continue
            pose = actor.pose(t)
            joints = solve(pose, bool(actor.look.get('skirt')))
            self.poses[actor.name], self.joints[actor.name] = pose, joints
            self.heads[actor.name] = (*self.view(joints['head']), HEAD_R * joints['s'] * self.view.ppm)
        self.shadow_head = None
        self.panel_at = film.panel_position(shot)

    def inner(self, name):
        """View for things that live inside a thought, a story or a bus window."""
        if name == 'thought':
            x, z = self.layout.thought(self.thought)
            cx, cy = self.view((x, z))
            return View(self.view.width, self.view.height, cx, cy + self.thought['z'] * self.view.ppm, self.view.ppm, self.thought['x'])
        if name == 'story':
            ppm = 285 * self.layout.ui
            return View(self.view.width, self.view.height, self.panel_at[0], self.panel_at[1] + 2.57 * ppm, ppm, 0)
        return self.view


class Film:
    def __init__(self, script, words, duration, ratio):
        self.layout = LAYOUTS[ratio]()
        self.accent = script.get('accent', '#FF5C4D')
        self.shots = build(script, words, duration)
        self.captions = Captions(self.shots, duration, self.accent, **self.layout.caption)
        self._panels = {}
        chosen = pack(__file__, script)
        self.world = chosen.get('world')
        self.giant = chosen['cast'].get('boy') if self.world else None     # 身后的大影子用男主的外形
        P.DAY[0] = self.world == 'day'

    def panel_position(self, shot):
        """Panels hang just above the tallest head in 9:16 and take the free side of the frame in 16:9."""
        if shot.index not in self._panels:
            kinds = [p for p in shot.props if p['type'] in P.PANEL_HEIGHT]
            x, y = self.layout.panel(shot)
            if kinds and not self.layout.wide:
                height = max(P.PANEL_HEIGHT[p['type']] * p.get('zoom', 1) for p in kinds)
                view, tops = self.layout.view(shot, shot.end), []
                for actor in shot.cast:
                    if not actor.inside:
                        joints = solve(actor.pose(shot.start + 0.3), bool(actor.look.get('skirt')))
                        tops.append(view((0, joints['head'][1] + HEAD_R * joints['s']))[1])
                y = max(height / 2 + 90, min(tops) - height / 2 - (210 if any(p['type'] == 'bubble' for p in shot.props) else 56))
            self._panels[shot.index] = (x, y)
        return self._panels[shot.index]

    def at(self, t):
        index = max(i for i, shot in enumerate(self.shots) if shot.start <= t + 1e-6)
        shot = self.shots[index]
        image = self.draw(shot, t)
        if index and t < shot.start + shot.fade:
            before = self.shots[index - 1]
            surface = skia.Surface(self.layout.width, self.layout.height)
            cv = surface.getCanvas()
            cv.drawImage(self.draw(before, min(t, before.end + 0.2)), 0, 0)
            brush = skia.Paint()
            brush.setAlphaf(ease((t - shot.start) / shot.fade))
            cv.drawImage(image, 0, 0, skia.SamplingOptions(), brush)
            image = surface.makeImageSnapshot()
        return image

    def draw(self, shot, t):
        self._orbits(shot, t)
        ctx = Context(self, shot, t)
        view = ctx.view
        if self.world:
            feet = [(view((a.pose(t)['x'], 0))[0], view.floor, 0.34 * view.ppm) for a in shot.cast if not a.inside and a.pose(t)['opacity'] > 0.5]
            return worlds.compose(self.world, self.layout.width, self.layout.height, view.floor,
                                  lambda cv: self._background(cv, ctx, t), lambda cv: self._stage(cv, ctx, t), lambda cv: self._overlay(cv, ctx, t), feet)
        return compose(self.layout.width, self.layout.height, view.floor,
                       lambda cv: self._background(cv, ctx, t), lambda cv: self._stage(cv, ctx, t), lambda cv: self._overlay(cv, ctx, t))

    def _orbits(self, shot, t):
        for actor in shot.cast:
            if not actor.orbit:
                continue
            o = actor.orbit
            a = -0.5 + (t - shot.start) / (shot.end - shot.start) * 3.45
            depth = math.sin(a)
            actor.depth = depth
            actor.walks = [(shot.start - 1, shot.end + 1)]
            actor.tracks.update(
                x=[(0, o['x'] - 1.42 * math.cos(a)), (1e6, o['x'] - 1.42 * math.cos(a))],
                z=[(0, 0.34 * depth)], scale=[(0, 1 - 0.13 * depth)], yaw=[(0, 0.8 if depth > 0 else -0.8)])

    def _background(self, cv, ctx, t):
        shot, view = ctx.shot, ctx.view
        if self.world:
            worlds.back(cv, self.world, self.layout.width, self.layout.height, view.floor, shot.set['name'], shot.set.get('night'))
            with worlds.dressed(self.world):
                SETS[shot.set['name']](cv, worlds.tinted(view, self.world), shot, t)
        else:
            SETS[shot.set['name']](cv, view, shot, t)
        if shot.shadow:
            self._shadow(cv, ctx, t)
        if self.world:
            worlds.floor_of(cv, self.world, self.layout.width, self.layout.height, view.floor)
        else:
            ground(cv, view)
        if self.world in ('day', 'board'):
            pass
        elif shot.lit:
            spotlight(cv, view, shot.light, (0.52 if shot.set['name'] == 'street' else 0.46) * shot.lit, height=None if shot.set['name'] == 'void' else 3.05)
        else:
            spotlight(cv, view, shot.light, 0.10, '#7F92D8')
        if shot.set['name'] == 'chess':
            lamp_shade(cv, view, shot.light)
        riders = [a for a in shot.cast if a.inside == 'window']
        if riders:
            self._bus_window(cv, ctx, riders, t)
        if ctx.thought:
            P.thought_backing(cv, ctx, t)
        if any(p['type'] == 'story' for p in shot.props):
            P.story_backing(cv, ctx)
        phones = {p['who']: p['hand'] for p in shot.props if p['type'] == 'phone'}
        for actor in shot.cast:
            if actor.inside in ('thought', 'story'):
                figure(cv, ctx.inner(actor.inside), actor, t)
                pose = actor.pose(t)
                if actor.name in phones and pose['opacity'] > 0.5:
                    joints = solve(pose, bool(actor.look.get('skirt')))
                    P.held_phone(cv, ctx.inner(actor.inside), joints, phones[actor.name], joints['s'])

    def _shadow(self, cv, ctx, t):
        shadow, actor = ctx.shot.shadow, ctx.shot.shadow_actor
        if self.giant:
            actor.look = self.giant
        # The ceiling is lower in a wide frame.
        actor.tracks['scale'] = [(0, 1.28 if self.layout.wide else 1.72)]
        alpha = grow(t, shadow['start'], 0.5) if 'start' in shadow else 1.0
        if 'end' in shadow:
            alpha *= 1 - grow(t, shadow['end'], 0.3)
        if alpha > 0:
            cv.saveLayerAlpha(None, int(225 * alpha))
            figure(cv, ctx.view, actor, t, silhouette=True)
            cv.restore()
        joints = solve(actor.pose(t))
        ctx.shadow_head = (*ctx.view(joints['head']), HEAD_R * joints['s'] * ctx.view.ppm)

    def _bus_window(self, cv, ctx, riders, t):
        view = ctx.view
        left, top = view((-0.69, 2.36))
        right, bottom = view((0.69, 1.05))
        view.box(cv, -0.69, 1.05, 0.69, 2.36, '#C99545', 1, 20)
        cv.save()
        cv.clipRRect(rounded(left, top, right - left, bottom - top, 20), True)
        for actor in riders:
            figure(cv, view, actor, t)
        cv.restore()
        view.box(cv, -0.69, 1.05, 0.69, 2.36, '#0D2226', 1, 20, 12)

    def _stage(self, cv, ctx, t):
        shot, view = ctx.shot, ctx.view
        people = [a for a in shot.cast if not a.inside]
        orbiting = next((a for a in people if a.orbit), None)
        if orbiting:
            squash = 0.25 if self.layout.wide else 0.36
            P.orbit_ring(cv, view, orbiting.orbit['x'], squash, False)
            people.sort(key=lambda a: -(a.depth if a.orbit else 0))
            for actor in people:
                figure(cv, view, actor, t)
            P.orbit_ring(cv, view, orbiting.orbit['x'], squash, True)
            return
        for actor in people:
            figure(cv, view, actor, t)
        if shot.set['name'] == 'chess':
            piece = next((p for p in shot.props if p['type'] == 'piece'), None)
            chess_table(cv, view, shot.set['table'], shot.set.get('move'), t, hide_king=bool(piece))
            if piece:
                P.held_piece(cv, view, ctx.joints[piece['who']], piece['start'], t)
        for p in shot.props:
            if p['type'] == 'phone' and p['who'] in ctx.joints:         # 想法里的小人拿的手机和小人一起画
                P.held_phone(cv, view, ctx.joints[p['who']], p['hand'])

    def _overlay(self, cv, ctx, t):
        for p in ctx.shot.props:
            draw = P.PROPS.get(p['type'])
            if draw:
                draw(cv, ctx, p, t)
        self.captions.draw(cv, t)

STAGE_PROPS = {'phone', 'piece', 'thought'}
PROP_TYPES = sorted(set(P.PROPS) | STAGE_PROPS)
