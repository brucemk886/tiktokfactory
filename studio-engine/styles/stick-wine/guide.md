White pictogram people on wine red, like signs that have come to life: round heads without a face, stocky bodies, a cone of light from above, a dashed floor. Everything is explained with lines, scales, rulers, numbers, check lists.

How this differs from other films:

- **Only white on wine red.** This replaces the rules about bright and changing backgrounds. DIM is for people who are not meant, RED for one single mark in the whole film, a line that strikes something out. No other colours. Neighbouring scenes differ in the composition, in the place of the light and in the size of the people instead.
- **At least a third of the picture is white**: large people, solid white shapes, only a few thin lines. A small white figure in much red is too empty.
- **Nobody has a face, so the body says everything**: the head sinks, the back bends, somebody jumps, hides, pushes, is crushed, turns away. The nose shows where somebody looks (`yaw` 1 or -1). He wears a cap, she has a ponytail and a dress; they lead the scenes in turn.
- **Think like a sign or an infographic that moves**: a ruler that somebody grows along, a scale that tips, a stair, a maze, a wall between two people, a phone as large as a door, one lit figure in a grey row. The size or the number says how much. Each only once in a film.
- In a list, give every item its number with `number(cv, 'TYPE', 3)`, always in the same place.
- **The captions are on a white strip on top, y 224 to 336.** Nothing else belongs above y 370, also not a head in a close-up or a jump: a white strip on a white head cannot be read, and a program measures it; `number` stands under it on the left, x 110 to 330, y 400 to 570. In return the picture reaches down to y 1450.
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
- **Every scene is a small event, also the last ones.** The scale tips and throws somebody off, the ruler breaks, the list falls on a head. A person who stands and points at a chart, or cheers with a ring of icons around, is a wasted scene; do it at most once in a film, for less than 1.5 seconds. Change the distance and the place of the light: not every cone in the middle.
- **Draw light and everything half transparent before the people**: lamps, beams, empty frames, shadows. Drawn later they make white legs and faces grey. Only solid props that somebody holds come after the people.
- Cuts are hard. Short scenes at the opening are right, and the first frame of each is already complete.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      WINE (the background), DEEP (darker), WHITE, DIM (people who are not meant), RED
                       No other names for colours exist. Write any other colour as '#RRGGBB'.
FLOOR = 1392           y of the floor, where people stand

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

cloth(cv, light=540, alpha=.42, width=330, floor=True)   always first: the red, the cone of light at x=light (or None), the dashed floor
line(cv, path, w=8, alpha=1, glow=True)    a white line that shines: frames, ropes, arrows
solid(cv, path, fill=WHITE)                a white shape that shines: every prop
number(cv, 'TYPE', 3, alpha=1)             a large number at the top left with a small word over it
tick(cv, x, y, size, u)                    a box of a check list, ticked while u goes from 0 to 1
icon(cv, name, x, y, r, angle=0, scale=1, line=False, fill=WHITE)   line: only the outline; fill=WINE on something white
disc(cv, name, x, y, r, scale=1, on=True)  an icon on a white disc, or in a thin ring while not on

halo(cv, x, y, r, fill, alpha=.5)          a soft round light
cone(cv, x, top, bottom, y0, y1, fill, alpha, shift=0)   a beam of light; top and bottom are its half widths
linear((x, y), (x, y), [fills], [alphas])  a gradient for paint(…, shader=…)
poly(points, close=True)  smooth(points, close=False)  rrect(x, y, w, h, r)  oval(x, y, rx, ry)  heart(x, y, r)  star(r)   paths; x, y of rrect is the corner, of oval the centre
brain(s=1)                                 (outline, [folds]) as paths, 300 wide
paint(fill, alpha=1, stroke=0, blur=0, shader=None)   for cv.drawPath, cv.drawLine, cv.drawCircle, cv.drawRect, cv.drawArc …
text(cv, 'TEXT', x, y, size, fill, alpha=1, align='center', glow=0)   Montserrat, y is the middle of the letters      width('TEXT', size)
skia                                       Path, Rect, RRect, GradientShader, BlendMode, PathOp, Op … (drawing only, skia-python)
```

`cv` is a skia canvas. Loops are `for` loops, `while` is not allowed.

## The people

```
j = man(cv, t, x, y, size, keys, yaw=1, lean=0, squash=0, walk=0, legs='stand', fill=WHITE, cap=True)
j = woman(cv, t, x, y, size, keys, yaw=1, lean=0, squash=0, walk=0, legs='stand', fill=WHITE)
keys: [(0, 'hips upR'), (cue('falls') - .1, 'cheer cheer')]      (x, y) between the feet, size from the feet to the top of the head
```

- A key is (second, 'left right face'): one word for the arm on the left of the picture, one for the arm on the right; there is no face. It is held until the next key and the change takes 0.2 seconds. The poster shows every pose with its exact name.
- Arms, mirrored for the two sides: down up cheer out hips chest head carry press back shrug hold low. Arms that point to one side of the picture, whichever arm it is: toR toL upR upL lowR lowL pushR pushL.
- Put things into hands: `j = man(…)`, then draw at `j['handR']`. `j['head']` is the middle of the face; the head is about 0.32 × size wide.
- `lean` in degrees, `squash` presses the body (0.08 for a hit, negative stretches), `walk=12` moves the legs (change x at the same time), `legs`: stand wide jump. `yaw` -1 to 1 turns the face to the left or right.
- The whole person can be thrown, spun or dropped: change x and y, or draw inside `with at(cv, x, y, angle, scale):` with the feet at (0, 0).

## An example of the expected quality

For another video, the sentence "They see your smile, not the weight you carry." The picture: Two people applaud a man who waves. The picture opens, and on his back is a rock larger than himself; it presses him to the ground while they still clap and see nothing.

```python
def scene_01(cv, t, d):
    smile, weight, carry = cue('smile'), beat('weight'), cue('carry')
    out = seg(t, cue('not'), weight + .1)
    crush = hit(t, weight)
    cloth(cv, None, floor=False)
    zoom = lerp(1.35, 1, out)
    with camera(cv, zoom, lerp(640, 540, out), lerp(985, 960, out)):
        cone(cv, 620, 130, 380, -400, FLOOR, '#F3E6D8', .45)
        cv.drawPath(oval(620, FLOOR, 390, 30), paint('#FFE9DC', .5, 0, 18))
        for i in range(-2, 32):
            cv.drawLine(i * 37, FLOOR + 2, i * 37 + 20, FLOOR + 2, paint(WHITE, .75, 5))
        for n, x in enumerate((70, 235)):                                             # they clap and see nothing
            (woman if n else man)(cv, t, x, FLOOR, 500 + 40 * n, [(0, 'hold hold')], 1, 4, fill=DIM)
        step = 60 * seg(t, 0, smile) - 50 * crush
        bend = 26 * crush + 12 * seg(t, carry, carry + .6)                              # and sinks lower
        size = 800
        x, y = 590 + step, FLOOR
        with at(cv, x, y, -bend):                                                      # the rock on his back
            rock = smooth([(150, -640), (170, -850), (290, -930), (420, -860), (480, -650), (440, -440), (320, -350), (190, -430)], True, .1)
            grown = pop(t, cue('not') - .05, .3)
            if grown > .05:
                with at(cv, 150, -560 + 60 * crush, 0, grown * (1 + .12 * crush)):
                    cv.translate(-150, 560)
                    solid(cv, rock)
                    for crack in ([(230, -890), (260, -800), (220, -740)], [(440, -760), (400, -700), (430, -630)], [(250, -390), (290, -460), (270, -510)]):
                        cv.drawPath(poly(crack, False), paint(WINE, 1, 12))
                    text(cv, '100', 315, -650, 104, WINE); text(cv, 'KG', 315, -560, 54, WINE)
        j = man(cv, t, x, y, size, [(0, 'hips upL'), (smile, 'cheer cheer'), (cue('not'), 'hips upL'), (weight - .05, 'back back'), (carry + .1, 'low low')], -1, -bend, .24 * max(0, crush), walk=9 if t < smile else 0, legs='wide' if crush > .5 else 'stand')
        u = pop(t, smile - .05, .2) * (1 - seg(t, cue('not') - .1, cue('not') + .1))
        if u > .05:                                                                   # the smile that they see, held up like a sign
            with at(cv, j['handL'][0] - 20, j['handL'][1] - 110, 0, u):
                solid(cv, oval(0, 0, 105, 105))
                for q in (-1, 1):
                    cv.drawCircle(q * 36, -22, 13, paint(WINE))
                cv.drawPath(smooth([(-52, 18), (0, 58), (52, 18)]), paint(WINE, 1, 15))
```
