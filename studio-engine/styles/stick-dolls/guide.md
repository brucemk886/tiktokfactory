Glowing figurines on black: a round head on a rounded body without legs, one flat bright colour each, simple faces, icons that shine like signs, and the words in large lit letters on top.

How this differs from other films:

- **The background is always black with one coloured glow** (`space`). This replaces the rule about bright backgrounds. The brightness comes from the figures, the props and the glow: use them large, so that at least half of the picture shines. Change the colour of the glow in every scene.
- **The main person is white with a tuft of hair**, the second one is SKY with a yellow cap. They may lead the whole film; everybody else is one of the other colours without anything on the head. A colour means the same thing in the whole film: if somebody is GREY because they are empty, only empty people are grey.
- **One idea, one image, at once clear**: two dolls on a seesaw, one that is squeezed, a heart that is handed over, a battery in the belly, a crowd that turns away, a glass bell. Symbols are fine here, but somebody always does something with them.
- **They have no legs, so the whole body plays**: it leans, hops, slides, tips over like a tumbler, is stretched, squashed, thrown, stacked, swallowed. They can fill up, turn grey, crack or wear stripes with `body`.
- Props are flat bright shapes without outlines (`lit`), screens and boards are dark with a shining edge (`panel`). Few colours in a scene: the glow, the two people, one more.
- **The captions stand on top, between y 200 and 540**, in large letters. Nothing important and nothing bright may be above y 560, also not in a close-up or when somebody jumps, because light letters on a white doll cannot be read (a program measures it), and never draw words there yourself. In return the picture reaches down to y 1480.
- **One action per scene.** This is what makes a film feel calm, clear and on the beat, and it replaces the rules above that something large moves in every half second and something new happens every second:
  - Decide on the one movement that carries the sentence, of one person or of one prop. Everything else stands still: the camera, the background, the light, the other props. A second person watches and changes the face once, or both do the same action together.
  - No decoration that moves: no `shake` (in one scene of the film at most), no camera push during an action, no flashes, rings, sparks, confetti, rain, turning wheels, no bounce of things that have arrived, no background that changes its colour. If you ask yourself whether something should move as well, it should not.
  - Things that come one after the other, such as items of a list, come one at a time; the next one starts when the last one has landed.
  - **In a scene longer than a second the one action goes on in steps, and every step lands on a strong word.** He pours, pours more, and the glass runs over; she pulls, pulls harder, and it gives way. Between the steps only the one who acts goes on living, slowly and softly: `lean=3 * math.sin(t * 2.5)`. Nothing is frozen for longer than half a second and no step is further than a second from the next: a picture that waits for the last word is dead, and a program measures it. The first step comes within the first half second, the last one is the largest and carries the point of the sentence.
  - Then comes rest. In up to a quarter of the scenes the main person may stay in place while a prop acts.
- **The action lands on the voice**, and a program measures it in every scene:
  - `moment = beat('word')` for the strongest word, then `k = hit(t, moment)` for the body or the prop: a wind-up, a strike of 0.14 seconds that the eye can follow, full force exactly at `moment`, rest. Never add seconds to it, never time an action with a number such as `t / 0.4`.
  - **The cut is a beat of its own.** A scene begins with the word, so the first picture shows the starting pose, complete and clear, and holds it for a moment. If the pose or the face changes at once, it looks like two cuts. The action follows and lands later; `beat` sees to that. In a scene of one short word there is the cut, then the action, then the result.
  - The pose and the face change with a step of the action, never in between: `[(0, 'back back strain'), (moment - .1, 'press press joy')]`. What appears because of the action, such as a bubble, starts at `moment`.
  - For the steps: `a, b, c = beat('pours'), beat('more'), beat('over')`, then add them up: `level = .3 * hit(t, a) + .3 * hit(t, b) + .4 * hit(t, c)`.
- **Every scene is a small event, also the last ones.** One does something to the other: gives, takes, squeezes, drops, carries, turns away. A doll that cheers in the middle with icons around it is a wasted scene; do it at most once in a film, for less than 1.5 seconds. Change the distance too: close-ups in which one head fills the picture, crowds, somebody high up or far below.
- **Draw light and everything half transparent before the people**: lamps, beams, empty frames, shadows. Drawn later they make white legs and faces grey. Only solid props that somebody holds come after the people.
- Cuts are hard. Short scenes at the opening are right, and the first frame of each is already complete.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      BLACK, NIGHT (dark blue for screens), WHITE, YELLOW, SKY, MINT, ROSE, RED, VIOLET, ORANGE, GREY
                       No other names for colours exist. Write any other colour as '#RRGGBB'.
FLOOR = 1430           y of the floor, where people stand

cue('word', nth=1)     seconds after the start of the scene at which this word is spoken in this scene
lerp(a, b, u)  lerp2((x, y), (x, y), u)  mix('#hex', '#hex', u)  ease(u)
seg(t, a, b)           0 before a, eased to 1 at b          grow(t, start, duration)   the same without easing
pop(t, start, d=.26)   0 -> a bit over 1 -> 1, as a scale   bump(t, start, d=.3)       0 -> 1 -> 0
beat('word', nth=1)    seconds after the start of the scene at which the big action of this word lands; use it for actions and `cue` for things that only appear
hit(t, moment, wind=.3)               for the one big action: 0, a wind-up to -0.14, a strike, 1 exactly at `moment`, a little too far, then rest at 1. For example x = lerp(300, 620, hit(t, moment))
hop(t, phase=0, height=26, speed=8)   an offset for y: bounces on the spot
shake(t, start, d=.35, amount=16)     once in a film at most: (x, y) of a hit that fades: dx, dy = shake(…); cv.translate(dx, dy)

with at(cv, x, y, angle, sx, sy):          draw around a new origin, rotated and scaled
with camera(cv, zoom, x, y, angle):        zoom and pan: looks at the point (x, y)
with clip(cv, path):                       draw only inside a path

space(cv, light='#1E3FD0', strength=.5, y=960)   always first: black, one large glow and the dark hill people stand on
beam(cv, x, top=60, bottom=300, y0=-20, y1=FLOOR, fill=YELLOW, alpha=.35)   a beam of light from above
rays(cv, x, y, inner, outer, fill, turn=0, n=14)   short strokes of light around a point; fill: a colour or a list
lit(cv, path, fill, alpha=1, line=0)       a prop: a flat shape that shines; line: only its outline, that wide
panel(cv, x, y, w, h, fill=VIOLET, r=34)   a dark screen with a shining edge
cross(cv, x, y, r, u, w=36)                a red cross, drawn while u goes from 0 to 1
icon(cv, name, x, y, r, angle=0, scale=1, fill=None, flat=False)   flat: without light, for icons on a body

halo(cv, x, y, r, fill, alpha=.5)          a soft round light
cone(cv, x, top, bottom, y0, y1, fill, alpha, shift=0)   a beam of light; top and bottom are its half widths
linear((x, y), (x, y), [fills], [alphas])  a gradient for paint(…, shader=…)
poly(points, close=True)  smooth(points, close=False)  rrect(x, y, w, h, r)  oval(x, y, rx, ry)  heart(x, y, r)  star(r)   paths; x, y of rrect is the corner, of oval the centre
brain(s=1)                                 (outline, [folds]) as paths, 300 wide
paint(fill, alpha=1, stroke=0, blur=0, shader=None)   for cv.drawPath, cv.drawLine, cv.drawCircle, cv.drawRect, cv.drawArc …
text(cv, 'TEXT', x, y, size, fill, alpha=1, align='center', glow=0)   Bebas, y is the middle of the letters      width('TEXT', size)
skia                                       Path, Rect, RRect, GradientShader, BlendMode, PathOp, Op … (drawing only, skia-python)
```

`cv` is a skia canvas. Loops are `for` loops, `while` is not allowed.

## The dolls

```
j = doll(cv, t, x, y, size, fill, keys, yaw=0, lean=0, squash=0, top='', body=None)
keys: [(0, 'hips upR smug'), (cue('falls') - .1, 'cheer cheer shock')]      (x, y) in the middle of its base, size from there to the top of the head
top: 'tuft', 'cap' or ''        body(cv) paints on the front of the doll in its own coordinates, 630 high: the base is y 0, the shoulders y -350, x from -150 to 150
```

- A key is (second, 'left right face'): one word for the arm on the left of the picture, one for the arm on the right, one for the face. It is held until the next key and the change takes 0.2 seconds. The poster shows every pose, face with its exact name.
- Arms, mirrored for the two sides: down up cheer out hips chest head carry press back shrug hold low. Arms that point to one side of the picture, whichever arm it is: toR toL upR upL lowR lowL pushR pushL.
- Put things into hands: `j = doll(…)`, then draw at `j['handR']`. `j['head']` is the middle of the face; the head is about 0.39 × size wide.
- `lean` in degrees, `squash` presses the body (0.08 for a hit, negative stretches), `walk=12` moves the legs. `yaw` -1 to 1 turns the face to the left or right.
- The whole person can be thrown, spun or dropped: change x and y, or draw inside `with at(cv, x, y, angle, scale):` with the feet at (0, 0).

## An example of the expected quality

For another video, the sentence "You give and give, until nothing is left." The picture: One doll throws its own light to the other in hearts. With every throw it gets emptier, greyer and smaller, while the other one swells, until the first one tips over like an empty bottle.

```python
def scene_01(cv, t, d):
    throws = [cue('give'), cue('and'), cue('give', 2), cue('until'), cue('nothing') - .1]
    left = beat('left')
    level = 1 - sum(seg(t, a, a + .3) for a in throws) / len(throws)
    space(cv, mix('#3A3F70', '#C2367A', level), .6)
    halo(cv, 800, 1000, 620, SKY, .25 + .35 * (1 - level))
    size = lerp(520, 800, level)
    tip = 82 * hit(t, left)             # the empty one slips and falls over
    throw = sum(bump(t, a, .3) for a in throws)

    def light(cv):                                                                    # what is still inside
        cv.drawRect(skia.Rect.MakeLTRB(-170, -390, 170, 10), paint('#3A4060'))
        wave = [(x, -390 * level) for x in range(-170, 171, 34)]
        cv.drawPath(poly([(-170, 20), *wave, (170, 20)]), paint(ROSE))
        cv.drawPath(smooth(wave), paint('#FFD3DE', 1, 12))
    keys = [(0, 'carry carry joy')]
    for a in throws:
        keys += [(a - .02, 'upR upR joy' if level > .5 else 'toR toR strain'), (a + .2, 'carry carry calm' if level > .5 else 'low low sad')]
    with at(cv, lerp(280 - 30 * throw, 610, hit(t, left)), FLOOR, -tip):
        doll(cv, t, 0, 0, size, mix(GREY, WHITE, level), keys + [(left - .12, 'press press shock')], .8 if t < left else 0, 10 * throw, .05 * throw, 'tuft', light)
    full = 1 - level
    other = doll(cv, t, 800, FLOOR, lerp(620, 860, full), SKY, [(0, 'cheer cheer joy'), (cue('until'), 'hips hips smug'), (left + .15, 'chest down shock')], -.8, 0, 0, 'cap')
    for n, a in enumerate(throws):                                                    # the hearts fly over
        u = grow(t, a + .05, .34)
        if 0 < u < 1:
            x, y = lerp(500, 670, u), lerp(1010, 1180, u) - 250 * math.sin(math.pi * u)
            icon(cv, 'heart', x, y, 84 * (.8 + .4 * math.sin(math.pi * u)), 0, fill=ROSE)
```
