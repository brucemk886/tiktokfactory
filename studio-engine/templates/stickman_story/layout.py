"""How one shot is framed in each aspect ratio.

Scripts place people and props in metres, so both formats share the same action. The layout decides everything that must
differ: camera scale, where panels, titles and captions live, and on which side of a wide frame the people stand.
"""
from core.draw import View

SIDE = {'left': -1, 'right': 1}


class Portrait:
    ratio = '9:16'
    width, height = 1080, 1920
    wide = False
    floor, scale = 1385, 290
    caption = dict(x=540, y=1580, size=78, words=1)
    title = dict(x=540, y=310, size=102)
    tag = dict(x=540, y=500, size=58)
    ui = 1.0

    def view(self, shot, t):
        u = max(0.0, min(1.0, (t - shot.start) / (shot.end - shot.start)))
        ppm = self.scale * shot.zoom * (1 + shot.push * u)
        return View(self.width, self.height, self.width / 2, self.floor + shot.drop, ppm, shot.pan * u)

    def panel(self, shot):
        """Centre of the screen area reserved for phones, chats and notes."""
        return self.width / 2, 520

    def thought(self, prop):
        return prop['x'], prop['z']


class Landscape(Portrait):
    ratio = '16:9'
    width, height = 1920, 1080
    wide = True
    floor, scale = 890, 292
    caption = dict(x=960, y=1016, size=60, words=4)
    title = dict(x=440, y=230, size=104)
    tag = dict(x=960, y=150, size=54)
    ui = 0.92

    def view(self, shot, t):
        u = max(0.0, min(1.0, (t - shot.start) / (shot.end - shot.start)))
        ppm = self.scale * min(shot.zoom, 1.12) * (1 + shot.push * u)
        # A panel or a title takes one side of the frame, so the people move to the other side.
        mid = self.width * (0.5 - 0.15 * SIDE.get(shot.panel_side, 0))
        return View(self.width, self.height, mid, self.floor, ppm, shot.pan * u)

    def panel(self, shot):
        return self.width * (0.5 + 0.255 * SIDE.get(shot.panel_side, 1)), 430

    def thought(self, prop):
        # There is no room above the head in a wide frame: the bubble sits beside it.
        side = SIDE[prop.get('side', 'right')]
        return prop.get('owner_x', 0) + side * 1.72, 1.78


LAYOUTS = {'9:16': Portrait, '16:9': Landscape}
