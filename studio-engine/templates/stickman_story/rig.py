"""Stick-figure skeleton. Joint angles in, joint positions out.

Units are metres and degrees. 0 degrees points straight down and positive angles turn towards the right of the picture.
"""
import math

from core.draw import ease

REST = dict(
    x=0.0, z=0.0, scale=1.0, opacity=1.0, yaw=0.0, lean=0.0, head=0.0,
    hipL=-6.0, kneeL=0.0, hipR=6.0, kneeR=0.0, shL=-16.0, elL=6.0, shR=16.0, elR=-6.0,
    brow=0.0, mouth=0.3, eye=1.0, happy=0.0, heart=0.0, blush=0.0, open=0.0,
)
FACE_KEYS = ('brow', 'mouth', 'eye', 'happy', 'heart', 'blush', 'open')
BODY_KEYS = ('lean', 'head', 'hipL', 'kneeL', 'hipR', 'kneeR', 'shL', 'elL', 'shR', 'elR')
THIGH, SHIN, TORSO, UPPER_ARM, FOREARM, HEAD_R = 0.36, 0.36, 0.50, 0.30, 0.29, 0.235
STEP = 0.42  # seconds per walking step

SIT = dict(hipL=80, kneeL=-80, hipR=88, kneeR=-84)
SIT_LEFT = dict(hipL=-88, kneeL=84, hipR=-80, kneeR=80)
BODIES = {
    'stand': {},
    'hips': dict(shL=-52, elL=100, shR=52, elR=-100),
    'cross': dict(shL=-24, elL=112, shR=24, elR=-112),
    'cheer': dict(shL=-150, elL=-15, shR=150, elR=15),
    'shrug': dict(shL=-42, elL=-58, shR=42, elR=58, head=5),
    'reachR': dict(shR=88, elR=4, lean=5),
    'reachL': dict(shL=-88, elL=-4, lean=-5),
    'holdR': dict(shR=52, elR=6),
    'holdL': dict(shL=-52, elL=-6),
    'stopR': dict(shR=78, elR=52, lean=-6),
    'stopL': dict(shL=-78, elL=-52, lean=6),
    'thinkR': dict(shR=30, elR=128, shL=-10, head=-4),
    'thinkL': dict(shL=-30, elL=-128, shR=10, head=4),
    'pleadR': dict(shR=38, elR=88, shL=14, elL=92, lean=4),
    'pleadL': dict(shL=-38, elL=-88, shR=-14, elR=-92, lean=-4),
    'pushR': dict(shR=84, elR=8, shL=72, elL=14, lean=14, hipL=-24, hipR=16),
    'pushL': dict(shL=-84, elL=-8, shR=-72, elR=-14, lean=-14, hipR=24, hipL=-16),
    'phoneR': dict(shR=34, elR=80, shL=8, elL=60, head=6),
    'phoneL': dict(shL=-34, elL=-80, shR=-8, elR=-60, head=-6),
    'pointR': dict(shR=96, elR=2, shL=-20),
    'pointL': dict(shL=-96, elL=-2, shR=20),
    'waveR': dict(shR=150, elR=10),
    'waveL': dict(shL=-150, elL=-10),
    'hugR': dict(shR=70, elR=22, shL=52, elL=26, lean=7),
    'hugL': dict(shL=-70, elL=-22, shR=-52, elR=-26, lean=-7),
    'tetherR': dict(shR=48, elR=40),
    'slump': dict(lean=5, head=9, shL=-6, elL=4, shR=8, elR=4),
    'headache': dict(shL=-118, elL=212, shR=118, elR=-212, head=6, lean=4),
    'sitR': dict(SIT, shR=42, elR=12, shL=34, elL=16, lean=6),
    'sitL': dict(SIT_LEFT, shL=-42, elL=-12, shR=-34, elR=-16, lean=-6),
    'sitreach': dict(SIT, shR=72, elR=14, shL=34, elL=16, lean=14),
    'sitback': dict(SIT, shR=30, elR=10, shL=24, elL=10, lean=-9),
    'sithigh': dict(SIT, shR=138, elR=8, shL=26, elL=10, lean=4),
    'sitphoneR': dict(SIT, shR=34, elR=72, shL=14, elL=40, head=5, lean=3),
    'sitphoneL': dict(SIT_LEFT, shL=-34, elL=-72, shR=-14, elR=-40, head=-5, lean=-3),
}
FACES = {
    'neutral': dict(mouth=0.15),
    'smile': dict(mouth=0.8),
    'happy': dict(happy=1, mouth=1, blush=0.8),
    'love': dict(heart=1, mouth=1, blush=1),
    'sad': dict(brow=0.9, mouth=-0.75),
    'worry': dict(brow=0.75, mouth=-0.3),
    'angry': dict(brow=-1, mouth=-0.55),
    'smug': dict(brow=-0.75, mouth=0.75),
    'shock': dict(brow=0.6, open=0.8, eye=1.15),
    'flat': dict(mouth=0, eye=0.6),
    'talk': dict(open=0.5, brow=0.3),
    'calm': dict(eye=0.75, mouth=0.55),
}
TURNS = {'>': 0.8, '<': -0.8, '^': 0.0}


def offset(origin, length, degrees):
    r = math.radians(degrees)
    return origin[0] + length * math.sin(r), origin[1] - length * math.cos(r)


class Actor:
    """A performer. Every parameter has its own track of (time, value) keys, eased between keys and held afterwards."""

    def __init__(self, name, look):
        self.name = name
        self.look = look
        self.tracks = {}
        self.walks = []
        self.phase = 1.3 if look.get('skirt') else 0.0

    def set(self, key, t, value, duration):
        track = self.tracks.setdefault(key, [])
        if not track:
            track.append((t, value))
            return
        # A new instruction may interrupt a transition that is still running: continue from the value on screen.
        current = self.value(key, t)
        while track and track[-1][0] >= t:
            track.pop()
        track.append((t, current))
        track.append((t + max(duration, 0.01), value))

    def value(self, key, t):
        track = self.tracks.get(key)
        if not track:
            return REST[key]
        if t <= track[0][0]:
            return track[0][1]
        for (t0, v0), (t1, v1) in zip(track, track[1:]):
            if t0 <= t < t1:
                return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
        return track[-1][1]

    def act(self, t, words, duration=0.28):
        for word in words.split():
            if word in TURNS:
                self.set('yaw', t, TURNS[word], 0.16)
            elif word in FACES:
                for key in FACE_KEYS:
                    self.set(key, t, FACES[word].get(key, REST[key]), 0.14)
            elif word in BODIES:
                for key in BODY_KEYS:
                    self.set(key, t, BODIES[word].get(key, REST[key]), duration)
            else:
                raise ValueError(f'unknown pose word "{word}"')

    def walk(self, t, to, duration):
        self.set('x', t, to, duration)
        self.walks.append((t, t + duration))

    def pose(self, t):
        p = {key: self.value(key, t) for key in REST}
        breath = math.sin(t * 2.6 + self.phase)
        p['lean'] += 0.5 * breath
        p['head'] += 1.2 * math.sin(t * 1.7 + self.phase)
        p['shL'] -= 1.4 * breath
        p['shR'] += 1.4 * breath
        if abs(t % 3.1 - (1.6 + self.phase * 0.5)) < 0.07:
            p['eye'] = min(p['eye'], 0.08)
        for start, end in self.walks:
            if start <= t <= end:
                self._stride(p, t, start, end)
        return p

    def _stride(self, p, t, start, end):
        weight = min(1, (t - start) / 0.2, (end - t) / 0.2)
        angle = (t - start) * math.pi / STEP
        swing, lift = math.sin(angle), math.cos(angle)
        way = 1 if self.value('x', t + 0.05) >= self.value('x', t - 0.05) else -1
        p['hipL'] = p['hipL'] * (1 - weight) + weight * 26 * swing
        p['hipR'] = p['hipR'] * (1 - weight) - weight * 26 * swing
        p['kneeL'] -= weight * way * max(0, lift * way) * 28.6
        p['kneeR'] -= weight * way * max(0, -lift * way) * 28.6
        p['shL'] -= weight * 20.8 * swing
        p['shR'] += weight * 20.8 * swing
        p['z'] += weight * 0.02 * abs(swing)


def solve(p, small=False):
    """Joint positions as (x, z). The hips are placed so that the lowest foot always rests on the ground."""
    s = p['scale'] * (0.92 if small else 1.0)
    knee_l = offset((0, 0), THIGH * s, p['hipL'])
    foot_l = offset(knee_l, SHIN * s, p['hipL'] + p['kneeL'])
    knee_r = offset((0, 0), THIGH * s, p['hipR'])
    foot_r = offset(knee_r, SHIN * s, p['hipR'] + p['kneeR'])
    hip_z = p['z'] - min(foot_l[1], foot_r[1], knee_l[1], knee_r[1], 0) + 0.062 * s
    place = lambda q: (q[0] + p['x'], q[1] + hip_z)
    lean = p['lean']
    hip = place((0, 0))
    neck = offset(hip, -TORSO * s, -lean)
    shoulder = offset(hip, -(TORSO - 0.07) * s, -lean)
    elbow_l = offset(shoulder, UPPER_ARM * s, p['shL'] + lean / 2)
    hand_l = offset(elbow_l, FOREARM * s, p['shL'] + p['elL'] + lean / 2)
    elbow_r = offset(shoulder, UPPER_ARM * s, p['shR'] + lean / 2)
    hand_r = offset(elbow_r, FOREARM * s, p['shR'] + p['elR'] + lean / 2)
    tilt = lean + p['head']
    return dict(
        s=s, tilt=tilt, hip=hip, neck=neck, shoulder=shoulder, head=offset(neck, -HEAD_R * 0.86 * s, -tilt),
        elbowL=elbow_l, handL=hand_l, elbowR=elbow_r, handR=hand_r,
        kneeL=place(knee_l), footL=place(foot_l), kneeR=place(knee_r), footR=place(foot_r),
    )
