A dark theatre: white stick people with big round heads, short thick limbs and black outlines, lit from above, with their reflection on a shiny floor. Everything that is not a person is a coloured prop, and one warm glow fills the room.

How this differs from other films:

- **The picture is dark at its edges and bright in the middle.** This replaces the rule about bright backgrounds. Every scene has one large glow (`room`), mostly warm: orange, red, gold; blue or grey only where the text is cold or sad. Neighbouring scenes have glows of clearly different colours. Never plain black: something lit fills at least half of the picture.
- **The people are white and always the same two**: he has round glasses and a swoosh of hair, she has a knot of hair with a red ribbon and a dress. So the rule about changing the main person means here: change who acts, the place and the light. Extra people are the same two again; `fill` makes somebody grey who is left out or a shadow.
- **Every scene is a place on this stage**, made of two to four props: a night window, a curtain with a neon sign, a street in the rain, a hill under stars, a couch in front of a screen, a door, a scale. Not a person on an empty floor.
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
- **Every scene is a small event, also the last ones.** Somebody wants something, something happens to them, they end up somewhere else. A sum such as "all seven of these in one person" needs an event as well: somebody carries them, loses them, swallows them, breaks under them. A person who poses in the spotlight with a ring, an arc or columns of icons around is a wasted scene; do it at most once in a film, for less than 1.5 seconds.
- **In at least half of the scenes both people appear and one does something to the other**: pushes, pulls, robs, saves, laughs at, leaves.
- **Do not build every scene in the same way.** `lamp` in the middle of the picture in at most a third of the scenes. Otherwise the light comes through a window, a door, from a fire, a screen, the moon, or `lamp` stands far to one side. Change the distance too: at least two close-ups in which a face fills the picture (size 1500 to 2200, feet far below the picture, without `mirror`), and one or two wide pictures with a hill, a street or a stair.
- **A neon sign in two scenes at most**, and never with the word that the caption shows at that moment.
- **The props carry the colour**: strong, flat, with the black outline of the people (`solid`). At most three colours besides white in a scene.
- The people act like in a silent film: large, clear, a little too much. They run, fall, push, get pushed, jump, kneel: one of these in a scene, with the whole body.
- The captions are white capital letters at y 1580, one word at a time. Keep y 1500 to 1660 free of props, and of white in general: white letters on a white body cannot be read, and a program measures it. In a close-up the light ends above the captions: the factory lets the picture fade to black from y 1400 down, so the face, the hands and what they hold belong above that line.
- **Draw light and everything half transparent before the people**: lamps, beams, empty frames, shadows. Drawn later they make white legs and faces grey. Only solid props that somebody holds come after the people.
- **What stands behind a frame, a window or a counter ends there**: draw the person inside `with clip(cv, path):`, so that no arm and no body looks out below it.
- **The prop has to say the word by itself.** Cover the caption: would a stranger still name it? A list of qualities needs for each one the most typical thing that people know, not a scene that could mean anything.
- Cuts are hard. Short scenes at the opening are right, and the first frame of each is already complete.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      BLACK, WHITE, RED, PINK, ORANGE, GOLD, GREEN, BLUE, PURPLE, WOOD, STEEL
                       No other names for colours exist. Write any other colour as '#RRGGBB'.
FLOOR = 1338           y of the floor, where people stand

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

room(cv, light='#6A4420', x=540, y=800, strength=.55, wall='#1B1720', top='#0B0A10')   always first: dark walls and one large glow at (x, y)
floor(cv, fill='#2A2018', edge='#8A6238')  the floor. Leave it out for a hill, a slope or a close-up
mirror(cv, people)                         calls people() twice: as a reflection in the floor and standing on it. people is a function you define in the scene
lamp(cv, x, strength=.6, width=330, shift=0, fill='#FFDCA0')   a spotlight with its pool of light; width is half of the pool
window(cv, x, y, w, h)  garland(cv, t, y=330)  curtain(cv, fill)  stars(cv, seed)  rain(cv, t)    things for the background
neon(cv, 'TEXT', y, size, fill=RED, on=1)  a neon sign of one to three words; on fades it
bubble(cv, 'text', x, y, size=60, scale=1, side=1)   white speech bubble; side 1 or -1: where the tail goes. Above the head, never on the face
solid(cv, path, fill, line=14)             a prop: a coloured shape with the black outline
icon(cv, name, x, y, r, angle=0, scale=1, fill=None)

halo(cv, x, y, r, fill, alpha=.5)          a soft round light
cone(cv, x, top, bottom, y0, y1, fill, alpha, shift=0)   a beam of light; top and bottom are its half widths
linear((x, y), (x, y), [fills], [alphas])  a gradient for paint(…, shader=…)
poly(points, close=True)  smooth(points, close=False)  rrect(x, y, w, h, r)  oval(x, y, rx, ry)  heart(x, y, r)  star(r)   paths; x, y of rrect is the corner, of oval the centre
brain(s=1)                                 (outline, [folds]) as paths, 300 wide
paint(fill, alpha=1, stroke=0, blur=0, shader=None)   for cv.drawPath, cv.drawLine, cv.drawCircle, cv.drawRect, cv.drawArc …
text(cv, 'text', x, y, size, fill, alpha=1, weight='Black', outline=0, align='center')   y is the base line; weight 'Black' or 'Bold'
skia                                       Path, Rect, RRect, GradientShader, BlendMode, PathOp, Op … (drawing only, skia-python)
```

`cv` is a skia canvas. Loops are `for` loops, `while` is not allowed.

## The two people

```
j = boy(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', fill=WHITE, glasses=True)
j = girl(cv, t, x, y, size, keys, yaw=0, lean=0, squash=0, walk=0, legs='stand', fill=WHITE)
keys: [(0, 'hips upR smug'), (cue('falls') - .1, 'cheer cheer shock')]      (x, y) between the feet, size from the feet to the top of the head, without the hair
```

- A key is (second, 'left right face'): one word for the arm on the left of the picture, one for the arm on the right, one for the face. It is held until the next key and the change takes 0.2 seconds. The poster shows every pose, face with its exact name.
- Arms, mirrored for the two sides: down up cheer out hips chest head carry press back shrug hold low. Arms that point to one side of the picture, whichever arm it is: toR toL upR upL lowR lowL pushR pushL.
- Put things into hands: `j = boy(…)`, then draw at `j['handR']`. `j['head']` is the middle of the face; the head is about 0.35 × size wide.
- `lean` in degrees, `squash` presses the body (0.08 for a hit, negative stretches), `walk=12` moves the legs (change x at the same time), `legs`: stand wide push sit kneel jump tuck kick. `yaw` -1 to 1 turns the face to the left or right.
- The whole person can be thrown, spun or dropped: change x and y, or draw inside `with at(cv, x, y, angle, scale):` with the feet at (0, 0).

## An example of the expected quality

For another video, the sentence "He says he is fine, then he disappears." The picture: He stands in the light and waves everything away; then the floor opens under him and she is alone. Only he moves; at the end his glasses come down.

```python
def scene_01(cv, t, d):
    fine, then, gone = cue('fine'), cue('then'), beat('disappears')
    fall = grow(t, gone - .1, .34)
    room(cv, '#B0562A', 720, 760, .62, '#2A1712')
    window(cv, 90, 300, 300, 400)
    solid(cv, rrect(800, 560, 230, FLOOR - 560, 10), '#7A4326')                       # the door that he does not use
    solid(cv, rrect(836, 610, 158, 270, 8), '#5E3119', 8); solid(cv, rrect(836, 930, 158, 320, 8), '#5E3119', 8)
    cv.drawCircle(830, 960, 15, paint(GOLD))
    floor(cv, '#33200F', '#C27A3E')
    lamp(cv, 690, .5, 330, 0, '#FFD79A')
    opens = pop(t, gone - .16, .16)
    if opens > .05:                                                                   # the hole in the floor
        cv.drawPath(oval(690, FLOOR + 30, 215 * opens, 50 * opens), paint('#000000')); cv.drawPath(oval(690, FLOOR + 30, 215 * opens, 50 * opens), paint(ORANGE, 1, 9))
        for q in (-1, 1):                                                             # its two flaps
            with at(cv, 690 + q * 220, FLOOR + 24, q * 62 * opens):
                solid(cv, rrect(min(0, q * 150), -12, 150, 24, 5), WOOD)

    def people():
        lean = 4 * math.sin(t * 3) - 6 * seg(t, then, gone)                              # he alone goes on living
        girl(cv, t, 230, FLOOR, 760, [(0, 'hips toR calm'), (gone + .1, 'head head shock')], yaw=.8, lean=3)      # she only watches
        if not fall:
            boy(cv, t, 690, FLOOR, 830, [(0, 'hips upL joy'), (fine, 'shrug shrug smug'), (then, 'down upR smug')], yaw=-.5, lean=lean)
    mirror(cv, people)
    if fall and fall < 1:
        hole = skia.Path(); hole.addRect(skia.Rect.MakeLTRB(350, -200, 1030, FLOOR + 34)); hole.addOval(skia.Rect.MakeLTRB(475, FLOOR - 20, 905, FLOOR + 80))
        with clip(cv, hole):                                                          # he falls through it
            boy(cv, t, 690, FLOOR + 1150 * fall * fall, 830 * (1 + .08 * fall), [(0, 'press press shock')], legs='jump', lean=8 * fall, squash=-.1 * fall)
    if fall > .4:                                                                     # his glasses come down last, beside the hole
        u = grow(t, gone + .3, .4)
        with at(cv, lerp(720, 975, u), lerp(480, FLOOR + 34, u * u) - 50 * bump(t, gone + .7, .25), 360 * grow(t, gone + .3, .4)):
            for q in (-1, 1):
                cv.drawCircle(q * 36, 0, 28, paint(WHITE, 1, 9))
            cv.drawLine(-9, 0, 9, 0, paint(WHITE, 1, 9))
    bubble(cv, "I'm fine.", 700, 345, 74, pop(t, cue('says'), .2) * (1 - seg(t, gone - .1, gone)), -1)
```
