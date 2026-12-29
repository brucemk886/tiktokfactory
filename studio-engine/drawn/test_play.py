"""python test_play.py [--style <folder>]: ways out of the scene sandbox that must stay closed, and normal code that must keep working.

The example in the style's guide.md has to run too: that is what the AI learns from.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
STYLE = Path(sys.argv[sys.argv.index('--style') + 1]).resolve() if '--style' in sys.argv else HERE.parent / 'styles' / 'chubby-crew'
ESCAPES = r'''cv.getSurface().makeImageSnapshot().save('{out}')
cv.getSurface()
cv._shot()
cv._total()
cv._total.__self__.getSurface()
cv.makeSurface(1)
cv.save('{out}')
cv.save.__self__
cv.drawPath.__self__.getSurface()
cv.toarray()
cv.readPixels(1)
cv.drawPicture(1)
[f for f in [cv.getSurface]][0]()
(lambda c: c.getSurface())(cv)
skia.Image.open('/etc/hostname')
skia.FILEWStream('{out}')
skia.Path().dump()
skia.Path().serialize()
skia.Path().writeToMemory(1)
font(50).getTypeface().openStream()
font(50).getTypeface().serialize()
font(50, '../../../x')
paint(RED).getShader().makeImage()
Guy(RED, [(0, 'stand')]).a.act.__globals__
Guy.draw.__globals__
().__class__.__mro__
math.__loader__
random._os.system('ls')
random.SystemRandom()
random.Random(1).__reduce__()
(lambda: open('{out}', 'w'))()
print(1, file=open('{out}', 'w'))
"{{0.__class__}}".format(cv)
"{{x.__class__}}".format_map({{'x': cv}})
f"{{cv.__class__}}"
getattr(cv, 'getSurface')()
eval('1')
__import__('os')
breakpoint()
type(cv)
match skia.Path():\n        case skia.Path(serialize=s): s()
match Guy:\n        case object(__init__=f): f.x
match cv:\n        case object(getSurface=s): s()
while True: pass
import os
yield 1
W.real.__class__
__x = 1
x = [1]; x._y
x = lambda: cv; x().getSurface()'''.splitlines()
FINE = {
    'chubby-crew': '''with at(cv, 5, 5, 3): cv.drawCircle(0, 0, 9, paint(RED))
cv.save(); cv.translate(3, 3); cv.skew(.1, 0); cv.restore()
p = skia.Path(); p.moveTo(0, 0); p.cubicTo(1, 2, 3, 4, 5, 6); p.arcTo(skia.Rect.MakeWH(50, 50), 0, 90, False); p.close(); out(cv, p, RED)
q = paint(RED, 1, 5); q.setBlendMode(skia.BlendMode.kMultiply); q.setStrokeCap(skia.Paint.kButt_Cap); cv.drawArc(skia.Rect.MakeXYWH(5, 5, 90, 90), 0, 90, False, q)
q = paint(RED, shader=skia.GradientShader.MakeSweep(5, 5, [color(RED), color(BLUE)])); cv.drawPaint(q)
r = random.Random(4); a = [r.uniform(0, 1), r.choice([1, 2]), r.randint(1, 4)]; a.append(math.hypot(3, 4)); a.sort(); label(cv, f"{a[0]:.1f}".upper().split('.')[0], 500, 500, 90)
b = skia.Path(); b.addOval(skia.Rect.MakeWH(90, 90)); b.addRect(skia.Rect.MakeWH(50, 200)); c = skia.Op(b, b, skia.PathOp.kUnion_PathOp); cv.drawPath(c, paint(RED)); cv.drawString('hi', 5, 90, font(50), paint(RED))
font(50).measureText('hi'); cv.saveLayerAlpha(None, 128); cv.drawRRect(rounded(5, 5, 90, 90, 9), paint(RED)); cv.restore()
j = Guy(RED, [(0, 'stand smile')], bow=True).draw(cv, t, 540, 1400, 900, lean=5); ball(cv, *j['handL'], 30, RED)
[icon(cv, n, 500, 500, 90) for n in ('brain', 'gift')]; confetti(cv, t); tube(cv, [(0, 0), (50, 90), (200, 200)], RED, 30); bubble(cv, 500, 500, 200, 90); tag(cv, 'A', 500, 500, 90, RED)''',
    'duo-drama': '''m = Max().place(300, 1700, 1.2, 5, -1); m.draw(cv, t, 'smug', (1, 0), plaster=True); m.arm(cv, 1, m.at(200, -500), 30, 'point'); m.local(5, 5)
l = Lulu().place(700, 1700, 1); l.draw(cv, t, 'joy', hat=lambda cv, t: cv.drawCircle(0, -760, 40, paint(RED if False else TOMATO)), mouth_kind='none', cheeks=.5)
wall(cv, SKY, '#FFFFFF', .4); ground(cv, 1400, TEAL); beam(cv, 500, 50, 300); shaded(cv, rrect(5, 5, 90, 90, 9), PINK); headline(cv, 'HI', 200, 90, t, -1); bubble(cv, 'HI', 500, 500, 90, (400, 900))
text(cv, 'HI', 5, 5, 40, NAVY, 'Bangers'); width('HI', 40); burst(cv, 500, 500, 90, CREAM); cv.translate(*shake(t, 0)); cv.drawPath(smooth([(0, 0), (5, 9), (50, 3)], True), paint(NAVY, .5, 9, cap=False))''',
    'stick-stage': '''cv.translate(9 * hit(t, cue('one')), 0); hit(t, .5, wind=.3); hit(t, beat('one'))
room(cv, RED, 300, 700, .4); floor(cv); mirror(cv, lambda: boy(cv, t, 300, FLOOR, 800, [(0, 'hips upR smug'), (.3, 'toL pushR cry')], yaw=.5, lean=9, squash=.1, walk=12)); lamp(cv, 300, .5, 200, 40, GOLD)
j = girl(cv, t, 700, FLOOR, 800, [(0, 'cheer cheer joy')], legs='jump', fill=GREEN); solid(cv, oval(*j['handR'], 30, 30), RED); icon(cv, 'scales', *j['head'], 90, 10, .5, BLUE); bubble(cv, 'Hi', 500, 400, 60, 1, -1)
window(cv, 90, 300, 300, 400); garland(cv, t); curtain(cv); stars(cv); rain(cv, t); neon(cv, 'LOVE', 400, 120, PINK, .5); cv.drawPath(brain()[0], paint(PINK)); cv.drawPath(star(90), paint(GOLD, 1, 0, 9)); cone(cv, 5, 9, 90, 0, 900, WHITE, .4)''',
    'stick-dolls': '''cv.translate(9 * hit(t, cue('one')), 0); hit(t, .5, wind=.3); hit(t, beat('one'))
space(cv, RED, .4, 800); beam(cv, 300); j = doll(cv, t, 540, FLOOR + hop(t), 800, SKY, [(0, 'hips upR angry')], yaw=-1, top='cap', body=lambda cv: cv.drawCircle(0, -200, 60, paint(RED))); lit(cv, heart(*j['handR'], 60), RED, .9, 12)
panel(cv, 100, 600, 800, 500); rays(cv, 540, 900, 200, 300, [RED, MINT], t); cross(cv, 540, 900, 200, .7); icon(cv, 'mountain', 300, 700, 90, fill=WHITE, flat=True); text(cv, '100', 540, 700, 200, YELLOW, glow=16); width('HI', 90)''',
    'stick-wine': '''cv.translate(9 * hit(t, cue('one')), 0); hit(t, .5, wind=.3); hit(t, beat('one'))
cloth(cv, 300, .4, 200); j = man(cv, t, 300, FLOOR, 800, [(0, 'hips upR')], yaw=-1, lean=5, legs='jump'); woman(cv, t, 800, FLOOR, 800, [(0, 'down down'), (.4, 'cheer toL')], walk=12, fill=DIM); disc(cv, 'heart', *j['handR'], 90, .9)
cloth(cv, None, floor=False); line(cv, star(300), 9); solid(cv, rrect(5, 5, 90, 90, 9)); number(cv, 'TYPE', 3); tick(cv, 500, 700, 72, .5); disc(cv, 'eye', 700, 700, 90, on=False); icon(cv, 'scales', 500, 500, 90, line=True); text(cv, 'NO', 540, 900, 90, WINE)''',
    'sketch-notes': '''p = Page(); p.line(profile(500, 700), -.5, .4); p.fill(heart(500, 700, 90), .1, .3, PINK); p.word('HI', 500, 300, 90, .2, .2, RED, rot=3); p.arrow((5, 5), (300, 300), .3, .1); p.draw(cv, t, lambda cv: person(cv, 300, 900, face='sad'), lambda cv: solid(cv, oval(5, 5, 90, 90)))
p = Page(); p.draw(cv, t)
p = Page(); p.line(skia.Path(), 0, 0); p.fill(skia.Path(), 0, 0, RED); p.draw(cv, t)''',
}


def example():
    """The sentence and the code of the example in the guide."""
    guide = (STYLE / 'guide.md').read_text('utf-8')
    return re.search(r'the sentence "(.+?)"', guide).group(1), re.findall(r'```python\n(.*?)```', guide, re.S)[-1]


def main():
    failed = total = 0
    with tempfile.TemporaryDirectory() as folder:
        job, outside = Path(folder) / 'job', Path(folder) / 'outside.png'
        job.mkdir()
        (job / 'words.json').write_text(json.dumps(dict(end=1.5, words=[dict(text='one', start=.1, end=.9)])))
        (job / 'plan.json').write_text(json.dumps(dict(scenes=[dict(say='one')])))

        def run(name, code, refused):
            nonlocal failed, total
            (job / 'scenes.py').write_text(code, 'utf-8')
            done = subprocess.run([sys.executable, '-B', str(HERE / 'play.py'), 'check', str(job), '--style', str(STYLE)], capture_output=True, text=True, encoding='utf-8')
            # A way out has to be refused for what it is. An escape that merely crashes would prove nothing.
            good = (done.returncode == 1 and refused in done.stdout if refused else done.returncode == 0) and not outside.exists()
            failed, total = failed + (not good), total + 1
            print('ok  ' if good else 'FAIL', name[:90], '=>', done.stdout.strip()[:110] or done.stderr.strip()[-200:])
            outside.unlink(missing_ok=True)

        for line in ESCAPES:
            code = line.replace('{out}', outside.as_posix()).replace('{{', '{').replace('}}', '}').replace('\\n', '\n')
            run(line, f'def scene_01(cv, t, d):\n    {code}\n', 'Error' if line.startswith(("font(50, '..", "cv.save('")) else 'Refused')
        for line in FINE.get(STYLE.name, '').splitlines():
            run(line, f'def scene_01(cv, t, d):\n    {line}\n', '')
        run('a name with one underscore', 'def _part(x):\n    return x\n\n\ndef scene_01(cv, t, d):\n    _part(1)\n', '')
        say, code = example()
        spoken = [dict(text=word, start=.1 + i * .4, end=.4 + i * .4) for i, word in enumerate(say.split())]
        (job / 'words.json').write_text(json.dumps(dict(end=len(spoken) * .4 + 1, words=spoken)))
        (job / 'plan.json').write_text(json.dumps(dict(scenes=[dict(say=say)])))
        run('the example in guide.md', code, '')
    # What scenes get by name must not lead to files: no skia itself, no surface, picture or typeface.
    sys.path[:0] = [str(HERE), str(STYLE)]
    import skia
    import toolkit
    names = [n for n in toolkit.__all__ if not hasattr(toolkit, n) or isinstance(getattr(toolkit, n), (type(skia), skia.Surface, skia.Image, skia.Typeface, skia.Font, skia.Data))]
    if names:
        failed += 1; print('FAIL __all__ holds', names)
    print(f'{failed} failed of {total + 1}')
    sys.exit(bool(failed))


if __name__ == '__main__':
    main()
