# The style

One hand with a marker explains the text on a large sheet of dotted paper, like a brilliant teacher who can really draw. Dark ink lines, bright marker colours, a few words in capital letters. Scenes lie side by side on the sheet, and the camera moves on by itself.

How this differs from other films:

- **The main subject is the drawing with the hand that makes it, not a person.** It takes the place of the person in the rules above: it fills the picture, and the one big action of a scene is what happens to the drawn thing. Figures are welcome where they carry the meaning, at least 400 pixels tall (s=1 or more) and with a free face, also free of the drawing hand. The paper is always the same, so neighbouring scenes differ in the drawn thing, the composition and the marker colours.
- **Every scene is one diagram that explains the sentence**, not an illustration of a word: a cutaway, a curve, a map, a scale, a before and after, a machine with labels, a timeline that goes wrong, a body with arrows, a recipe, a floor plan. Somebody who sees the finished drawing without sound understands the claim.
- **The drawing thinks along.** It appears in the order of the words: first the thing, then what happens to it, then the point, in red. Time every stroke with `cue('word')`. The last stroke of a scene, a red ring, a crossed-out word, an arrow, a filled area, makes the point.
- **Drawn things may come alive** when they are finished: the curve collapses, the figure in the diagram falls off, a pointer turns. At least one such surprise in every scene. Use `under` and `over` for them.
- The background is always the paper, so bright colour has to come from large filled areas: at least one third of the drawing is coloured with the marker, with two to four colours in each scene. The composition must be large: from about x 80 to 1000 and y 200 to 1480; the captions sit between y 1550 and 1750.
- **In the first scene a part is already drawn in the first frame:** give those strokes a negative start, for example `page.line(path, -.6, .4)`. The hand is already at work.
- In later scenes the first 0.3 seconds are the camera's move. Let the main shape begin at 0 to .1 and be finished after about half a second.
- Draw quickly. A stroke takes .06 to .3 seconds, a filled area .1 to .35, a word .1 to .25. The pen works through most of the scene; strokes that overlap in time make the hand jump, so give small extras `hand=False`.
- Curved, sure lines with `smooth`, not stiff rectangles. Words: one to three, correctly spelled, with room around them, never across a line of the drawing or a face. Wavy handwriting and the uneven lines are done for you.

# The toolkit

Already there, no imports: `math`, `random` (only `random.Random(n)`), and these names:

```
W, H = 1080, 1920      INK (lines), RED (the point), PAPER, SKIN     marker: YELLOW, PINK, BLUE, GREEN, ORANGE, PURPLE, MINT, CORAL

cue('word', nth=1)     seconds after the start of the scene at which this word is spoken in this scene
lerp(a, b, u)  lerp2((x, y), (x, y), u)  mix('#hex', '#hex', u)  ease(u)
seg(t, a, b)           0 before a, eased to 1 at b          grow(t, start, duration)   the same without easing
pop(t, start, d=.26)   0 -> a bit over 1 -> 1, as a scale   bump(t, start, d=.3)       0 -> 1 -> 0
with at(cv, x, y, angle, sx, sy):   with clip(cv, path):    with camera(cv, zoom, x, y, angle):

poly(points, close=True)  smooth(points, close=False, k=.166)  rrect(x, y, w, h, r)  oval(x, y, rx, ry)   paths; x, y of rrect is the corner, of oval the centre
profile(x, y, s=1, crown=True)   head from the side, looking left; the brain is a circle of about 330 × s around (x, y); crown=False: open on top
heart(x, y, r)
skia                   Path, Rect, PathOp … skia.Op(a, b, skia.PathOp.kIntersect_PathOp) cuts areas (drawing only, skia-python)
```

## The page: what the hand draws

```
page = Page()
page.line(path, start, d, fill=INK, w=11, amount=3, hand=True, back=False)     one stroke along a path; amount: how unsteady; back=True: behind everything
page.fill(area, start, d, fill, w=46, angle=-35, hand=True)                    colours the inside of a closed path with the marker; w about 40 to 75
page.word('TEXT', x, y, size, start, d, fill=INK, rot=0, align='center', hand=True)    (x, y) is the middle; a capital letter is about .68 × size wide, see width('TEXT', size)
page.arrow((x, y), (x, y), start, d, bend=40, fill=INK, w=10)
page.draw(cv, t, under=None, over=None, hand=True)                             once, at the end: paper, back strokes, under(cv), colour, lines and words, over(cv), the hand
```

- `start` is a second of the scene, `d` how long the stroke takes. **Register every stroke in every frame, never inside `if t > …`**: the page itself knows what is already visible. A stroke with several lines is drawn one after the other, so one path can hold a whole object.
- Main lines w 14 to 18, details 8 to 11. Fill first and then draw the outline over it, or the other way round; colour always lies under the lines.
- What moves cannot be a stroke. Draw it in `under(cv)` or `over(cv)`, functions that you define inside the scene:

```
solid(cv, path, fill=PAPER, w=12, scale=1)            a finished object with outline
person(cv, x, y, s=1, fill=YELLOW, face='calm', arms=(-40, 40), look=0, lean=0)    small figure, feet at (x, y), 400 high at s=1; arms in degrees: 0 hangs down, -90 and 90 point outwards, 180 up; faces on the poster
text(cv, 'text', x, y, size, fill)                    letters that are simply there; (x, y) is the middle
paint(fill, alpha=1, stroke=0)                        for cv.drawPath, cv.drawLine, cv.drawCircle …
```

## An example of the expected quality

For another video, the sentence "It throws away what is finished, but keeps every question." The picture: a head with a waste chute. Ticked notes fall out of the back of the head, and the one with the question mark sits on a hook, circled in red.

```python
def note(cv, x, y, s, angle, fill, mark):
    with at(cv, x, y, angle, s):
        solid(cv, poly([(-74, -84), (74, -84), (74, 50), (44, 84), (-74, 84)]), fill, 11)
        cv.drawPath(poly([(74, 50), (40, 46), (44, 84)], False), paint(INK, 1, 8))
        if mark == 'tick':
            cv.drawPath(poly([(-42, -4), (-12, 32), (44, -42)], False), paint(INK, 1, 17))
        else:
            text(cv, '?', 0, -4, 128, INK)


def scene_01(cv, t, d):
    away, done, keeps, question = cue('throws'), cue('finished'), cue('keeps'), cue('question')
    page = Page()
    hx, hy = 500, 760
    skull = smooth([(hx + x, hy + y) for x, y in [(-330, 0), (-310, -160), (-230, -262), (-100, -318), (60, -322), (206, -262), (300, -150), (330, 0), (296, 140), (210, 206), (50, 226), (-160, 216), (-290, 160)]], True)
    page.line(profile(hx, hy), -.7, .5, w=17)
    page.line(skull, -.3, .16, w=9)
    page.fill(skull, -.12, .42, PINK, 72)
    page.word('BRAIN INBOX', 540, 262, 104, .32, .3, rot=-2)
    # the chute at the back of the head
    chute = smooth([(774, 772), (890, 800), (950, 900), (956, 1130), (836, 1130), (832, 950), (800, 900), (748, 890)], True, .12)
    page.fill(chute, away - .2, .16, BLUE, 50)
    page.line(chute, away - .06, .16, w=14)
    bin_ = poly([(806, 1190), (1042, 1190), (1012, 1430), (838, 1430)])
    page.line(bin_, away + .12, .12, w=15)
    page.fill(bin_, away + .25, .16, GREEN, 50)
    page.word('DONE', 926, 1318, 60, done - .1, .16)
    # the hook for the open question
    hook = smooth([(330, 452), (330, 540), (372, 584), (414, 546), (398, 512)])
    page.line(hook, keeps - .3, .12, w=17)
    page.line(oval(368, 690, 178, 176), question - .1, .22, RED, 19, 6)
    page.word('STILL', 656, 716, 64, question + .2, .14, RED, rot=-4)
    page.word('OPEN!', 650, 800, 64, question + .36, .14, RED, rot=-4)

    def over(cv):
        for n, (fill, x, y) in enumerate(((YELLOW, 560, 610), (MINT, 640, 800), (ORANGE, 470, 830), (CORAL, 700, 660))):   # ticked notes are sucked out
            shown, start = pop(t, -.3 + n * .1, .2), away + n * .24
            a, b = seg(t, start, start + .32), grow(t, start + .32, .3)
            px, py = lerp(lerp(x, 800, a), 910, seg(b, 0, .3)), lerp(lerp(y, 850, a), 1300, b * b)
            if b < 1:
                note(cv, px + 5 * math.sin(t * 5 + n), py, (1 - .55 * a) * shown, 200 * a + 6 * math.sin(t * 4 + n), fill, 'tick')
        drop = seg(t, keeps - .1, keeps + .12)                                                                             # the question swings on its hook
        swing = 16 * math.sin((t - keeps) * 8) * math.exp(-1.6 * max(0, t - keeps)) * (t > keeps)
        with at(cv, 372, 566, swing):
            note(cv, lerp(0, -4, drop), lerp(230, 112, drop), 1.12 + .1 * bump(t, question, .3), 0, YELLOW, 'ask')
        look = (hx - 250, hy + 296)
        cv.drawPath(oval(*look, 38, 34), paint('#FFFFFF')); cv.drawPath(oval(*look, 38, 34), paint(INK, 1, 11))
        a = lerp(-.4, -1.3, seg(t, keeps - .1, keeps + .1))
        cv.drawCircle(look[0] + 14 * math.cos(a), look[1] + 14 * math.sin(a), 16, paint(INK))
        cv.drawPath(smooth([(look[0] - 50, look[1] - 56), (look[0], look[1] - 78 - 18 * bump(t, question, .5)), (look[0] + 50, look[1] - 56)]), paint(INK, 1, 14))

    page.draw(cv, t, over=over)
```
