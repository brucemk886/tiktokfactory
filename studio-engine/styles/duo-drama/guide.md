# The style

A retro cartoon: flat shapes without outlines, print dots, few strong colours. The whole film is one running story of the same two people:

- **Max**: tall, thin, dark quiff, round red glasses, green jacket, red tie. Vain, sure of himself, and usually the one who gets it wrong.
- **Lulu**: small, big red curls, yellow band, striped shirt and dungarees. Clever, warm, not easily fooled.

How this differs from other films:

- **No narrator stands around and nobody illustrates a word.** Every sentence is the next event between Max and Lulu: he does something, she reacts. The text tells what happens inside people; you show what they do to each other. If the text speaks of "he" and "she", they are the two. If it explains something general, invent a contest, a trick, a prop they fight over, and let it run through the whole film.
- **The film has a beginning, a fight and a turn.** Plan the story over all scenes first. Something from the first scene comes back in the last one. What breaks stays broken, a plaster stays on his forehead.
- **Reactions are the joke.** Cut between big faces and full figures. In nearly every scene one of them does something and the other one's face changes on the word that matters.
- It is always these two, so the rule about changing the main person does not hold here: change who acts and who reacts, the place and the colour of the wall instead. All other rules hold.
- No outlines anywhere. Shapes are told apart by flat colours; give each a darker right side with `shaded` and one or two light details. Never thin lines.
- Backgrounds: one flat colour with print dots (`wall`), a floor or table (`ground`), and at most three large props that say where we are. Another colour for every scene, and never the colour of a sleeve or trousers in front of it: teal hides Max, mustard and cream hide Lulu.
- Lettering in the picture: `headline` or a speech `bubble` of one to three words. Not in every scene.
- The captions sit between y 1550 and 1750, a little lower than said above.
- Coloured bands sweep over every cut. That is done for you.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      NAVY (dark), CREAM (light), TOMATO, MUSTARD, TEAL, PINK, SKY   other '#RRGGBB' for props, in the same warm, slightly dusty range

cue('word', nth=1)     seconds after the start of the scene at which this word is spoken in this scene
lerp(a, b, u)  lerp2((x, y), (x, y), u)  mix('#hex', '#hex', u)  ease(u)
seg(t, a, b)           0 before a, eased to 1 at b          grow(t, start, duration)   the same without easing
pop(t, start, d=.26)   0 -> a bit over 1 -> 1, as a scale   bump(t, start, d=.3)       0 -> 1 -> 0
shake(t, start, d=.35, amount=16)   (x, y) of a hit that fades: dx, dy = shake(…); cv.translate(dx, dy)

with at(cv, x, y, angle, sx, sy):          draw around a new origin, rotated and scaled
with camera(cv, zoom, x, y, angle):        zoom and pan: looks at the point (x, y)
with clip(cv, path):                       draw only inside a path

wall(cv, fill, dot=NAVY, alpha=.12, fade=(200, 1900))   background with print dots of colour `dot`, small at y fade[0], large at y fade[1]
ground(cv, y, fill, edge=None)             floor or table top from y to the bottom of the picture
beam(cv, x, top, bottom, y=1400, fill, alpha)   spotlight from above
dots(cv, fill, alpha, gap=46, fade=(0, H))
shaded(cv, path, fill, side=.3, dark=None) a flat shape whose right part is darker
burst(cv, x, y, r, fill, n=12, k=.62, rot=0)    star shape behind something, k near 1: a badge
bubble(cv, 'TEXT', x, y, size, tail, scale=1, fill=CREAM, ink=NAVY)   speech bubble; tail = (x, y) beside the mouth or above the head, never across the face
headline(cv, 'TEXT', y, size, t, start, fill=CREAM, back=NAVY, rot=-3)   letters on a slanted band, appears at `start`

poly(points, close=True)  smooth(points, close=False)  rrect(x, y, w, h, r)  oval(x, y, rx, ry)   paths; x, y of rrect is the corner, of oval the centre
paint(fill, alpha=1, stroke=0, cap=True)   for cv.drawPath, cv.drawLine, cv.drawCircle, cv.drawRect, cv.drawArc …
text(cv, 'text', x, y, size, fill, name='LilitaOne', align='center')   (x, y) is the middle of the letters; the other font is 'Bangers'
width('text', size, name='LilitaOne')
skia                                       Path, Rect, RRect, GradientShader, BlendMode, PathOp, Op … (drawing only, skia-python)
```

`cv` is a skia canvas.

## Max and Lulu

```
m = Max().place(x, y, scale, lean=0, flip=1, squash=0)     (x, y) between the feet; lean in degrees; flip=-1 mirrors
m.draw(cv, t, face='smug', look=(0, 0), tilt=0, legs=True, plaster=False)          everything except the arms
m.arm(cv, side, (x, y), bend=40, kind='fist', turn=None)   side -1: arm on the left of the picture, 1: on the right; (x, y): where the hand goes, in the picture
l = Lulu().place(…)     l.draw(cv, t, face='happy', look=(0, 0), tilt=0, legs=True, cheeks=0, hat=None, mouth_kind=None)
m.at(x, y)              turns a point of the person's own coordinates into the picture's
```

- At scale 1 Max is 980 px high (eyes 770, mouth 644, shoulders 520 above the feet, body ±105 wide) and Lulu 800 px (eyes 520, mouth 424, shoulders 330 above the feet, hair ±250 wide). Together in one picture: scale about 1 to 1.2. For close-ups 1.5 to 2.2, with the feet far below the picture and `legs=False`.
- **Always draw both arms**, usually after what is on the table and before or after the prop, so that hands lie on top of things and arms behind them. An arm reaches about 330 px × scale from the shoulder; farther looks torn. `bend` curves it, positive and negative to the two sides. kind: 'open', 'fist' (holds things), 'point'. `turn` turns the hand, in degrees.
- `look` moves the eyes and nose: (-1, 0) left, (1, 0) right, (0, -1) up. They look at each other or at the thing that matters. `tilt` turns the head, `squash` presses the body (0.05 for a hop). `cheeks` 0 to 1 blows up Lulu's cheeks.
- `hat` is a function `hat(cv, t)` that draws something on Lulu's head in her own coordinates: the middle between the eyes is (0, -520), the top of the hair (0, -760).
- mouth_kind: 'none', 'oo', 'smirk', 'grin', 'gasp', 'flat', 'wavy', 'teeth'. The poster shows all faces.

## An example of the expected quality

For another video, the sentence "He answers three days later, as if nothing had happened." The picture: Lulu has waited so long that she is covered in cobwebs, the calendar loses its pages; then Max slides in with a cheerful "HEY".

```python
def spider(cv, x, y, s):
    cv.drawLine(x, -120, x, y, paint(CREAM, .9, 6))
    for q in (-1, 1):
        for n in range(4):
            cv.drawPath(smooth([(x + q * 20 * s, y), (x + q * 70 * s, y - 46 * s + n * 26 * s), (x + q * 88 * s, y + 10 * s + n * 26 * s)]), paint(NAVY, 1, 9 * s))
    cv.drawCircle(x, y, 40 * s, paint(NAVY))
    for q in (-1, 1):
        cv.drawCircle(x + q * 15 * s, y + 6 * s, 12 * s, paint('#FFFFFF')); cv.drawCircle(x + q * 13 * s, y + 9 * s, 6 * s, paint(NAVY))


def web(cv, x, y, r, a0, a1, u):
    rays = [math.radians(lerp(a0, a1, n / 4)) for n in range(5)]
    for a in rays:
        cv.drawLine(x, y, x + r * u * math.cos(a), y + r * u * math.sin(a), paint(CREAM, .9, 7))
    for k in (.35, .62, .9):
        for a, b in zip(rays, rays[1:]):
            m, q = (a + b) / 2, r * k * u
            p = skia.Path(); p.moveTo(x + q * math.cos(a), y + q * math.sin(a)); p.quadTo(x + q * .8 * math.cos(m), y + q * .8 * math.sin(m), x + q * math.cos(b), y + q * math.sin(b))
            cv.drawPath(p, paint(CREAM, .9, 6))


def scene_01(cv, t, d):
    days, late, if_ = cue('three'), cue('later'), cue('as')
    wall(cv, MUSTARD, '#E2711D', .5, (200, 1700))
    dx, dy = shake(t, if_ + .12, .3, 14)
    cv.translate(dx, dy)
    # the calendar loses its pages
    day = min(3, sum(t >= x for x in (days, days + .22, days + .44)))
    cv.drawPath(rrect(86, 236, 330, 380, 22), paint(NAVY, .3)); cv.drawPath(rrect(70, 220, 330, 380, 22), paint(CREAM))
    shaded(cv, rrect(70, 220, 330, 104, 22), TOMATO)
    for q in (150, 320):
        cv.drawPath(rrect(q - 12, 190, 24, 70, 12), paint(NAVY))
    text(cv, 'DAY', 235, 274, 66, CREAM)
    text(cv, str(max(1, day)), 235, 462, 230, NAVY)
    for n, start in enumerate((days, days + .22, days + .44)):
        u = grow(t, start, .8)
        if 0 < u < 1:
            with at(cv, 235 + (60 + 170 * n) * u, 460 + 1100 * u * u, 230 * u * (1 if n % 2 else -1)):
                cv.drawPath(poly([(-150, -130), (150, -130), (150, 90), (90, 130), (-150, 130)]), paint('#FFFFFF')); cv.drawPath(poly([(150, 90), (90, 130), (96, 84)]), paint('#D9C7A6'))
    # Lulu waits at the table
    shock = seg(t, if_ + .1, if_ + .25)
    l = Lulu().place(lerp(430, 380, shock), 1660, 1.32, lerp(5, -7, shock), squash=.03 * math.sin(t * 3) * (1 - shock) + .06 * bump(t, if_ + .1, .25))
    face = 'flat' if t < days else 'worry' if t < late else 'flat' if shock < .5 else 'angry'
    l.draw(cv, t, face, (0, .6) if shock < .5 else (1, -.2), tilt=lerp(7, -4, shock), legs=False)
    dust = seg(t, days, late + .2)
    if dust:
        x, y = l.at(-150, -700)
        web(cv, x, y, 260, 5, 95, dust); web(cv, *l.at(232, -560), 230, 95, 185, dust)
        spider(cv, 660, lerp(lerp(-200, 560, dust), -200, shock) + 14 * math.sin(t * 4), 1.1)
    ground(cv, 1270, '#A8452E', '#C95B3C')
    # the phone she stares at
    with at(cv, 520, 1330, 8):
        cv.drawPath(rrect(-96, -40, 216, 330, 30), paint(NAVY, .35)); cv.drawPath(rrect(-110, -56, 216, 330, 30), paint(NAVY)); cv.drawPath(rrect(-92, -36, 180, 290, 16), paint(mix('#33406E', SKY, .5 + .5 * shock)))
        if shock > .5:
            cv.drawPath(rrect(-74, -10, 144, 70, 24), paint(CREAM)); text(cv, 'hey', -2, 25, 50, NAVY)
        else:
            for n in range(3):
                cv.drawCircle(-46 + n * 44, 110 - 14 * max(0, math.sin(t * 7 - n)), 13, paint(CREAM))
    l.arm(cv, -1, (190, 1360), -46, 'fist', turn=60)
    l.arm(cv, 1, lerp2((560, 1300), (690, 1330), shock), 40, 'fist', turn=100)
    # Max slides in as if nothing had happened
    u = seg(t, if_ - .1, if_ + .15)
    if u:
        m = Max().place(lerp(1500, 880, u), 1850, 1.34, lerp(-24, -5, u) + 2 * math.sin(t * 5), squash=.05 * bump(t, if_ + .15, .25))
        m.draw(cv, t, 'joy' if t > if_ + .5 else 'happy', (-.8, 0), legs=False)
        m.arm(cv, 1, (1040, 1420), 30, 'fist')
        with at(cv, 0, 0):                                                             # a flower that has long died
            hx, hy = lerp(1300, 700, u), 1130
            cv.drawPath(smooth([(hx, hy + 90), (hx - 6, hy - 60), (hx - 40, hy - 170), (hx - 96, hy - 150)]), paint('#5C7A3A', 1, 16))
            for n in range(5):
                a = math.radians(60 + n * 36)
                cv.drawPath(oval(hx - 104 + 30 * math.cos(a), hy - 136 + 34 * math.sin(a), 20, 26), paint('#A8743F'))
            cv.drawCircle(hx - 104, hy - 136, 18, paint(NAVY))
            m.arm(cv, -1, (hx, hy), 34, 'fist', turn=200)
        bubble(cv, 'HEY!', 760, 330, 150, m.at(-30, -990), pop(t, if_ + .2, .2), CREAM, TOMATO)
```
