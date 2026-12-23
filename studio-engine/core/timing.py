"""Places the shots of a script on the soundtrack.

Every moment in a script is written against the narration, not the clock: "@guy" is the start of the word "guy" in this
shot, "@guy#2" its second occurrence, "@guy+0.2" a little later, "@end" the end of the shot and "+1.2" seconds after the
shot starts. The same script therefore works with an original soundtrack and with any generated voice.
"""
import re
import unicodedata
from difflib import SequenceMatcher

ANCHOR = re.compile(r"^@(.+?)(?:#(\d+))?([+-]\d+(?:\.\d+)?)?$")
SHIFT = re.compile(r"^\+\d+(?:\.\d+)?$")
LITERAL_KEYS = {'text', 'name', 'sub', 'label', 'lines', 'sign', 'clock', 'time'}
DEFAULT_LEAD = 0.08


def plain(word):
    folded = unicodedata.normalize('NFKD', word.lower().replace('\u2019', "'"))
    return ''.join(c for c in folded if c.isalnum() or c == "'")


def align(shots, words):
    """Times for the written words of all shots, taken from what was heard.

    Speech recognition and voice engines write some words differently ("2" for "two", "every one" for "everyone"). Words that
    agree keep their times; a stretch that differs is shared out between its written words by length.
    """
    written = [w for shot in shots for w in shot['say'].split() if plain(w)]
    heard = [w for w in words if plain(w['text'])]
    a, b = [plain(w) for w in written], [plain(w['text']) for w in heard]
    if a == b:
        return heard
    matcher = SequenceMatcher(None, a, b, autojunk=False)
    if not b or matcher.ratio() < 0.6:
        raise ValueError(f'the narration is not what the soundtrack says ({round(matcher.ratio() * 100)}% of the words agree)')
    out = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == 'equal':
            out += heard[j1:j2]
            continue
        if i1 == i2:
            continue  # Heard but not written: nothing to time.
        start = heard[j1]['start'] if j1 < j2 else heard[j1 - 1]['end'] if j1 else 0.0
        end = heard[j2 - 1]['end'] if j1 < j2 else heard[j1]['start'] if j1 < len(heard) else heard[-1]['end']
        end = max(end, start + 0.05 * (i2 - i1))
        sizes = [len(w) for w in a[i1:i2]]
        at, step = start, (end - start) / sum(sizes)
        for text, size in zip(written[i1:i2], sizes):
            out.append({'text': text, 'start': round(at, 3), 'end': round(at + step * size, 3)})
            at += step * size
    return out


def resolve(value, words, start, end, where):
    if isinstance(value, dict):
        return {k: v if k in LITERAL_KEYS else resolve(v, words, start, end, where) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve(v, words, start, end, where) for v in value]
    if not isinstance(value, str):
        return value
    if SHIFT.match(value):
        return start + float(value)
    match = ANCHOR.match(value)
    if not match:
        return value
    name, nth, shift = match.group(1), int(match.group(2) or 1), float(match.group(3) or 0)
    if name == 'end':
        return end + shift
    if name == 'start':
        return start + shift
    hits = [w for w in words if plain(w['text']) == plain(name)]
    if len(hits) < nth:
        raise ValueError(f'{where}: the narration of this shot has no word "{name}"' + (f' number {nth}' if nth > 1 else ''))
    return hits[nth - 1]['start'] + shift


def split(shots, words, duration):
    """Cuts the soundtrack into shots. Returns [(spoken words, start, end)], one entry per shot.

    `words`: [{text, start, end}] in seconds for the whole soundtrack, in order. A shot starts `lead` seconds before its first word.
    """
    spans, at = [], 0
    for index, data in enumerate(shots):
        written = [w for w in data['say'].split() if plain(w)]
        if not written:
            raise ValueError(f'shot {index + 1}: every shot needs narration')
        heard = words[at:at + len(written)]
        if [plain(w['text']) for w in heard] != [plain(w) for w in written]:
            raise ValueError(f'shot {index + 1}: narration does not match the soundtrack near "{" ".join(w["text"] for w in heard[:6])}"')
        # The written narration supplies the punctuation that speech recognition leaves out.
        spans.append([dict(w, stop=text[-1] in '.,?!;:') for w, text in zip(heard, written)])
        at += len(written)
    if at != len(words):
        raise ValueError(f'the soundtrack has {len(words) - at} words after the last shot')
    starts = [0.0] + [max(0.0, spans[i][0]['start'] - shots[i].get('lead', DEFAULT_LEAD)) for i in range(1, len(shots))]
    ends = starts[1:] + [duration]
    for index, (start, end) in enumerate(zip(starts, ends)):
        if end - start < 0.3:
            raise ValueError(f'shot {index + 1} is shorter than 0.3 seconds')
    return list(zip(spans, starts, ends))
