"""Captions in both formats: one word at a time in 9:16, a short phrase with the spoken word highlighted in 16:9."""
from .draw import WHITE, font, text


def phrases(shots, limit):
    """Caption groups for the wide format: up to `limit` words, never across a shot, a pause or punctuation."""
    groups = []
    for shot in shots:
        group = None
        for word in shot.words:
            room = group and len(group) < limit and sum(len(w['text']) for w in group) + len(word['text']) < 24
            if room and word['start'] - group[-1]['end'] < 0.22 and not group[-1]['stop']:
                group.append(word)
            else:
                group = [word]
                groups.append(group)
    return groups


class Captions:
    """`shots` need a `words` list: [{text, start, end, stop}]."""

    def __init__(self, shots, duration, accent, x, y, size, words):
        self.x, self.y, self.size, self.accent, self.duration = x, y, size, accent, duration
        self.single = words == 1
        self.groups = phrases(shots, words)

    def draw(self, cv, t):
        for i, group in enumerate(self.groups):
            until = group[-1]['end']
            if not self.single:
                until = min(until + 0.25, self.groups[i + 1][0]['start'] if i + 1 < len(self.groups) else self.duration)
            if group[0]['start'] <= t < until:
                self._word(cv, group[0], t) if self.single else self._phrase(cv, group, t)
                return

    def _word(self, cv, word, t):
        scale = 0.9 + 0.1 * min(1, (t - word['start']) / 0.07)
        cv.save()
        cv.translate(self.x, self.y)
        cv.scale(scale, scale)
        text(cv, word['text'], 0, 0, self.size, weight='Black', outline=17)
        cv.restore()

    def _phrase(self, cv, group, t):
        face, gap = font(self.size, 'Black'), self.size * 0.3
        widths = [face.measureText(w['text']) for w in group]
        x = self.x - (sum(widths) + gap * (len(group) - 1)) / 2
        current = max((i for i, w in enumerate(group) if w['start'] <= t), default=0)
        for i, (word, width) in enumerate(zip(group, widths)):
            spoken = i == current and t < word['end'] + 0.1
            text(cv, word['text'], x, self.y, self.size, self.accent if spoken else WHITE, weight='Black', outline=14, align='left')
            x += width + gap
