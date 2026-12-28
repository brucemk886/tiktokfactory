"""python test_play.py [--style <folder>]: ways out of the scene sandbox that must stay closed, and normal code that must keep working."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ESCAPES = r'''cv.getSurface().makeImageSnapshot().save('{out}')
cv.getSurface()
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
W.real.__class__'''.splitlines()
FINE = '''with at(cv, 5, 5, 3): cv.drawCircle(0, 0, 9, paint(RED))
cv.save(); cv.translate(3, 3); cv.skew(.1, 0); cv.restore()
p = skia.Path(); p.moveTo(0, 0); p.cubicTo(1, 2, 3, 4, 5, 6); p.arcTo(skia.Rect.MakeWH(50, 50), 0, 90, False); p.close(); out(cv, p, RED)
q = paint(RED, 1, 5); q.setBlendMode(skia.BlendMode.kMultiply); q.setStrokeCap(skia.Paint.kButt_Cap); cv.drawArc(skia.Rect.MakeXYWH(5, 5, 90, 90), 0, 90, False, q)
q = paint(RED, shader=skia.GradientShader.MakeSweep(5, 5, [color(RED), color(BLUE)])); cv.drawPaint(q)
r = random.Random(4); a = [r.uniform(0, 1), r.choice([1, 2]), r.randint(1, 4)]; a.append(math.hypot(3, 4)); a.sort(); label(cv, f"{a[0]:.1f}".upper().split('.')[0], 500, 500, 90)
b = skia.Path(); b.addOval(skia.Rect.MakeWH(90, 90)); b.addRect(skia.Rect.MakeWH(50, 200)); c = skia.Op(b, b, skia.PathOp.kUnion_PathOp); cv.drawPath(c, paint(RED)); cv.drawString('hi', 5, 90, font(50), paint(RED))
font(50).measureText('hi'); cv.saveLayerAlpha(None, 128); cv.drawRRect(rounded(5, 5, 90, 90, 9), paint(RED)); cv.restore()
j = Guy(RED, [(0, 'stand smile')], bow=True).draw(cv, t, 540, 1400, 900, lean=5); ball(cv, *j['handL'], 30, RED)
[icon(cv, n, 500, 500, 90) for n in ('brain', 'gift')]; confetti(cv, t); tube(cv, [(0, 0), (50, 90), (200, 200)], RED, 30); bubble(cv, 500, 500, 200, 90); tag(cv, 'A', 500, 500, 90, RED)'''.splitlines()


def main():
    failed = 0
    with tempfile.TemporaryDirectory() as folder:
        job, outside = Path(folder) / 'job', Path(folder) / 'outside.png'
        job.mkdir()
        (job / 'words.json').write_text(json.dumps(dict(end=1.5, words=[dict(text='one', start=.1, end=.9)])))
        (job / 'plan.json').write_text(json.dumps(dict(scenes=[dict(say='one')])))
        for lines, expected in ((ESCAPES, 1), (FINE, 0)):
            for line in lines:
                code = line.replace('{out}', outside.as_posix()).replace('{{', '{').replace('}}', '}').replace('\\n', '\n') if expected else line
                (job / 'scenes.py').write_text(f'def scene_01(cv, t, d):\n    {code}\n', 'utf-8')
                run = subprocess.run([sys.executable, '-B', str(HERE / 'play.py'), 'check', str(job), *sys.argv[1:]], capture_output=True, text=True)
                good = run.returncode == expected and not outside.exists()
                failed += not good
                print('ok  ' if good else 'FAIL', line[:90], '=>', run.stdout.strip()[:110] or run.stderr.strip()[-200:])
                outside.unlink(missing_ok=True)
    print(f'{failed} failed of {len(ESCAPES) + len(FINE)}')
    sys.exit(bool(failed))


if __name__ == '__main__':
    main()
