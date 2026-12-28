# The style

Colourful rubber people with thick outlines on bright, warm backgrounds. The ground is usually at y 1400. People breathe by themselves.

- Draw from back to front: `wash`, `rays` or scenery, `floor`, `shadow`, objects, people, things in their hands, tags.
- Every object has the thick dark outline of the style: use `out`, `box`, `ball`, `shape`, `blob`, `tube`. Add a highlight and a darker side.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      INK (outline), WHITE, BLUE, PINK, YELLOW, ORANGE, PURPLE, GREEN, TEAL, RED, CREAM   any '#RRGGBB' works too
COLORS                 the seven bright ones as a list

cue('word', nth=1)     seconds after the start of the scene at which this word is spoken in this scene
lerp(a, b, u)  mix('#hex', '#hex', u)  shade('#hex', k)   k < 1 darker, k > 1 lighter
seg(t, a, b)           0 before a, eased to 1 at b          grow(t, start, duration)   the same without easing
pop(t, start, d=.26)   0 -> a bit over 1 -> 1, as a scale   bump(t, start, d=.3)       0 -> 1 -> 0

with at(cv, x, y, angle, sx, sy):          draw around a new origin, rotated and scaled
with camera(cv, zoom, x, y, angle):        zoom and pan: looks at the point (x, y)
with clip(cv, path):                       draw only inside a path

wash(cv, top, bottom)                      background gradient
rays(cv, x, y, fill, alpha, t, n=14, speed=12)   slowly turning sun rays
floor(cv, y, fill, edge=None, planks=True)
shadow(cv, x, y, r)                        on the floor under people and things
glow(cv, x, y, r, fill, alpha=.7)
box(cv, x, y, w, h, fill, r=16, line=9)    x, y is the top left corner; line=0 without outline
ball(cv, x, y, r, fill, line=8)
shape(cv, points, fill, w=9)               polygon                 blob(cv, points, fill, w=9)   rounded shape through the points
tube(cv, points, fill, width, line=9, smooth=True)   thick outlined line
out(cv, path, fill, w=9)                   any skia path with outline
label(cv, 'TEXT', x, y, size, fill=WHITE, scale=1, angle=0)      big outlined letters, x, y is the centre
tag(cv, 'TEXT', x, y, size, fill, ink=WHITE, scale=1, angle=0)   letters on a coloured plate, x, y is the centre
bubble(cv, x, y, w, h, fill=WHITE, side=1)      speech bubble, side 1 or -1: where the tail goes
icon(cv, name, x, y, r, angle=0, scale=1)
confetti(cv, t, seed=1, n=34)
burst(cv, x, y, u, r=120, fill=WHITE)      impact lines while u goes from 0 to 1, for example burst(cv, x, y, grow(t, hit, .25))

polyline(points, close=False)  curve(points, close=False)  rounded(x, y, w, h, r)   paths, the last one an RRect
paint(fill, alpha=1, stroke=0, blur=0)     for cv.drawPath, cv.drawLine, cv.drawCircle, cv.drawOval, cv.drawRRect, cv.drawArc …
text(cv, 'text', x, y, size, fill, alpha=1, weight='Black', outline=0, align='center')   y is the base line; weight 'Black' or 'Bold'
skia                                       Path, Rect, RRect, GradientShader, BlendMode, PathOp, Op, ClipOp … (drawing only, skia-python)
```

`cv` is a skia canvas. Text is about 0.68 × size wide per capital letter: check that it fits.

## People

```
g = Guy(BLUE, [(0, '^ stand smile'), (cue('falls') - .1, '> cheer shock', .15)], head='sprout', glasses=False, bow=False)
j = g.draw(cv, t, x, y, size)          feet at (x, y); size = pixels from the feet to the top of the head; returns joints in pixels:
                                       j['head'], j['handL'], j['handR'], j['hip'], j['shoulder'], j['footL'], … as (x, y)
```

- A key is (second, words[, seconds the change takes]). Words: one pose, one face, and `>` `<` `^` for looking right, left, to the viewer. Poses and faces are held until the next key.
- L and R are the left and right side of the picture. The poster shows all poses, faces, head decorations and icons, with their exact names.
- Put things into hands: draw them at `j['handR']` after `g.draw`. The head is about 0.27 × size wide and 0.27 × size high, the body about 0.27 × size wide.
- More in `draw`: `sx`, `sy` stretch and squash, `fill` recolours, `walk=12` moves legs and arms (change x at the same time), `arms=False` leaves the arms out so that you can draw your own.
- Any joint can be set directly, in degrees, 0 is straight down and positive turns to the right of the picture: `g.draw(…, shR=130, elR=20, lean=8, head=-5)`. shL shR shoulders, elL elR elbows (relative to the upper arm), hipL hipR kneeL kneeR, lean body, head. Face: `eye` 0 closed to 1.3 wide, `open` mouth 0 to 1, `brow` -1 angry to 1 sad, `mouth` -1 to 1.
- One person keeps the same colour in scenes that belong together. Give different people different colours and heads.

## An example of the expected quality

For another video, the sentence "You open your phone for one minute, and suddenly the whole evening is gone." The picture: the phone is a hungry machine. It opens a mouth, sucks in the clock, the lamp and finally the person, while the day outside turns into night.

```python
def scene_01(cv, t, d):
    opens, pull, gone = cue('minute'), cue('suddenly'), cue('gone')
    night = seg(t, pull, gone)
    suck = seg(t, pull + .15, gone)
    bite = bump(t, gone + .02, .3)
    wash(cv, mix('#FFC36B', '#39307A', night), mix('#FF8F7A', '#7A3E8E', night))
    box(cv, 70, 230, 330, 330, mix('#8FE0FF', '#141B4D', night), 18, 13)               # window: the sun sinks, the moon rises
    pane = skia.Path(); pane.addRRect(rounded(70, 230, 330, 330, 18))
    with clip(cv, pane):
        ball(cv, 170, 330 + 330 * night, 52, '#FFE14A', 0)
        ball(cv, 290, 700 - 390 * night, 44, '#F6F0E4', 0)
        cv.drawCircle(308, 696 - 390 * night, 38, paint('#141B4D', night))
        for n in range(6):
            cv.drawCircle(110 + n * 53, 270 + (n * 97) % 210, 5, paint(WHITE, night))
        cv.drawLine(235, 230, 235, 560, paint(INK, 1, 12)); cv.drawLine(70, 395, 400, 395, paint(INK, 1, 12))
    floor(cv, 1400, mix('#C96F4A', '#5A3A78', night))
    mx, my = 760, 880                                                                  # the middle of the mouth
    glow(cv, mx, my, 620, '#8DF1FF', .35 + .4 * suck)

    def pulled(x, y, late):                                                            # flies into the mouth in a curve and shrinks
        u = seg(t, pull + late, pull + late + .75)
        return lerp(x, mx, u), lerp(y, my, u) - 190 * math.sin(math.pi * u), 1 - .92 * u, 400 * u

    phone = 1 + .03 * math.sin(t * 5) + .10 * bite
    shadow(cv, mx, 1408, 300)
    with at(cv, mx, 1400, 3 * math.sin(t * 6) * suck, phone):                          # the phone, feet at the origin
        for q in (-1, 1):
            tube(cv, [(q * 120, -60), (q * 135, -20), (q * 190, -8)], '#2B2F45', 44)
        box(cv, -255, -960, 510, 910, '#2B2F45', 70, 14)
        box(cv, -218, -900, 436, 780, '#59D6FF', 34, 0)
        cv.drawRRect(rounded(-240, -900, 14, 700, 7), paint(WHITE, .25))
        cv.drawRRect(rounded(-60, -938, 120, 20, 10), paint('#11131F'))
        cv.drawCircle(0, -85, 24, paint('#59607A'))
        for q in (-1, 1):                                                              # eyes look at the prey
            ball(cv, q * 95, -745, 58, WHITE, 9)
            cv.drawCircle(q * 95 - 20, -738 + 10 * suck, 27, paint(INK)); cv.drawCircle(q * 95 - 12, -750 + 10 * suck, 9, paint(WHITE))
            cv.drawLine(q * 95 - 60, -835 - q * 22 * suck, q * 95 + 60, -835 + q * 22 * suck, paint(INK, 1, 20))
        gape = lerp(.12, 1, seg(t, opens, opens + .3)) * (1 - .9 * bump(t, gone + .02, .6))
        mouth = skia.Path(); mouth.addOval(skia.Rect.MakeLTRB(-165, -520 - 165 * gape, 165, -520 + 165 * gape))
        out(cv, mouth, '#7A1540', 12)
        with clip(cv, mouth):
            for n in range(5):                                                         # the whirl inside
                r = 150 - n * 30
                cv.drawArc(skia.Rect.MakeLTRB(-r, -520 - r, r, -520 + r), t * 420 + n * 70, 230, False, paint(mix('#FF5FA8', '#FFE14A', n / 4), .9, 15))
            for n in range(6):
                for q in (-1, 1):                                                      # teeth
                    y = -520 + q * 172 * gape
                    cv.drawPath(polyline([(-165 + n * 55, y), (-110 + n * 55, y), (-137 + n * 55, y - q * 62 * gape)], True), paint(WHITE))
    if t < pull + 1.0:                                                                 # clock, its hands race
        x, y, s, a = pulled(560, 330, .1)
        with at(cv, x, y, a, s):
            ball(cv, 0, 0, 105, WHITE, 13)
            for n in range(12):
                cv.drawCircle(82 * math.sin(n * math.pi / 6), 82 * math.cos(n * math.pi / 6), 6, paint(INK))
            for length, speed, w, c in ((72, 700, 12, RED), (50, 120, 15, INK)):
                r = math.radians(t * 40 + speed * max(0, t - pull))
                cv.drawLine(0, 0, length * math.sin(r), -length * math.cos(r), paint(c, 1, w))
    for n in range(9):                                                                 # streaks of air
        v = (t * 1.5 + n / 9) % 1
        y = 640 + n * 70
        cv.drawLine(lerp(40, mx - 190, v), lerp(y, my, v), lerp(110, mx - 170, v), lerp(y, my, min(1, v + .12)), paint(WHITE, .85 * suck * math.sin(math.pi * v), 13))
    u = seg(t, gone - .55, gone)                                                       # the person resists, then flies
    if t < gone + .04:
        slip = 60 * suck + 8 * math.sin(t * 20) * suck
        g = Guy(YELLOW, [(0, '> thinkR smile'), (opens, 'pointR happy'), (pull, '> swingbackL shock', .15)], head='spikes')
        shadow(cv, 250 + slip, 1408, 150 * (1 - u), .28 * (1 - u))
        with at(cv, lerp(250 + slip, mx, u), lerp(1400, my + 40, u) - 160 * math.sin(math.pi * u), 14 * suck + 75 * u, 1 - .85 * u):
            g.draw(cv, t, 0, 0, 640)
    burst(cv, mx, my, grow(t, gone + .05, .35), 230, '#FFE14A')
    if t > gone + .15:                                                                 # a satisfied burp
        tag(cv, 'BURP', 330, 800, 110, YELLOW, INK, pop(t, gone + .15, .2), -8)
```
