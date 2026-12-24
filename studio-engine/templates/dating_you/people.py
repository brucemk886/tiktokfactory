"""S13 大头小人：深色描边、大眼睛、粉彩衣服。原点在脚下；女生高约 800，男生高约 950。"""
import math

import skia

from ..scene_kit import box, clamp, dark, fill, lerp, light, line, mix, oval, poly, rr, smooth

SIN = math.sin
INK = '#2B2438'
CAST = {                                             # 脚本里的 cast 可以改这些，也可以加新人
    'you': dict(tall=0, hair='bob', hairColor='#8A4B32', top='knit', color='#FFF3DC', bottom='skirt', under='#E8705F', band='#2FA39A', blush=1),
    'adrian': dict(tall=1, hair='swept', hairColor='#34303F', top='collar', color='#4C7A5E', bottom='pants', under='#C9AE86', silver=1, beard=1),
    'jay': dict(tall=1, hair='curly', hairColor='#E3B25A', top='varsity', color='#D9485B', bottom='pants', under='#4A5A86', blush=1),
    'mia': dict(tall=0, hair='bun', hairColor='#3A2A48', skin='#C98E66', top='tee', color='#F2B93B', bottom='skirt', under='#5B6BB5', blush=1),
    'leo': dict(tall=0, hair='spiky', hairColor='#C8613A', top='hoodie', color='#6FA8DC', bottom='pants', under='#4B4660', blush=1),
}
HAIR = ('bob', 'long', 'bun', 'pony', 'swept', 'curly', 'spiky', 'short', 'wavy', 'afro', 'braids', 'topknot', 'buzz', 'part', 'quiff', 'locs', 'bald')
TOPS = ('knit', 'collar', 'varsity', 'tee', 'hoodie', 'coat', 'turtle', 'vest', 'jacket')
EXTRAS = ('glasses', 'earrings', 'freckles', 'stache')
HATS = ('', 'cap', 'beanie')
MOODS = ('smile', 'happy', 'neutral', 'oh', 'sad', 'worry', 'smirk', 'laugh', 'sleep', 'shy')
# 手的位置：(向外, 向下)，以手臂长为 1，先左手后右手
POSES = {
    'stand': ((.12, .95), (.12, .95)), 'wave': ((.12, .95), (.62, -.62)), 'hold': ((-.34, .52), (-.34, .52)), 'cross': ((-.62, .46), (-.60, .56)),
    'point': ((.12, .95), (.98, -.05)), 'up': ((.5, -.82), (.5, -.82)), 'hips': ((.10, .56), (.10, .56)), 'shrug': ((.74, .22), (.74, .22)),
    'think': ((-.42, .52), (-.32, -.16)), 'give': ((.12, .92), (.84, .22)), 'iron': ((-.04, .66), (.18, .62)), 'stir': ((.08, .60), (.30, .52)),
    'giggle': ((-.30, .55), (-.40, -.24)), 'carry': ((.16, .52), (.16, .52)), 'run': ((.10, .55), (.10, .55)), 'phone': ((-.36, .52), (.06, -.30)), 'raise': ((.12, .95), (.30, -.88)), 'holdhand': ((.12, .95), (.52, .84)), 'holdhand_l': ((.52, .84), (.12, .95)),
}


def arm(c, S, H, L, w, sleeve, skin, out, short=0):
    dx, dy = H[0] - S[0], H[1] - S[1]; d = max(1, min(L * .995, math.hypot(dx, dy))); a = math.atan2(dy, dx); H = (S[0] + math.cos(a) * d, S[1] + SIN(a) * d)
    b = math.acos(min(1, d / L)) * out; E = (S[0] + math.cos(a + b) * L / 2, S[1] + SIN(a + b) * L / 2)
    p = skia.Path().moveTo(*S); p.quadTo(E[0] + (E[0] - (S[0] + H[0]) / 2) * .35, E[1] + (E[1] - (S[1] + H[1]) / 2) * .35, *H)
    c.drawCircle(*H, w * .60 + 5, fill(INK)); c.drawCircle(*H, w * .60 - 2, fill(skin))
    q = p
    if short:
        c.drawPath(p, line(INK, w + 8)); c.drawPath(p, line(skin, w - 6)); q = skia.Path(); skia.PathMeasure(p, False).getSegment(0, L * .42, q, True)
    else:
        m = skia.PathMeasure(p, False); q = skia.Path(); m.getSegment(0, max(1, m.getLength() - w * .42), q, True)
    c.drawPath(q, line(INK, w + 14, cap=skia.Paint.kButt_Cap)); c.drawCircle(*S, w / 2 + 7, fill(INK)); c.drawPath(q, line(sleeve, w, cap=skia.Paint.kButt_Cap)); c.drawCircle(*S, w / 2, fill(sleeve))
    return H


def ol(c, p, h, w=8):
    c.drawPath(p, fill(h)); c.drawPath(p, line(INK, w))


def hair_back(c, R, d, sway):
    h = dark(d['hairColor'], .18); k = d['hair']
    if k in ('bob', 'long'):
        b = R * (1.15 if k == 'bob' else 2.5); p = skia.Path().moveTo(-R * 1.02, -R * .3).cubicTo(-R * 1.32, b * .4, -R * 1.28 + sway, b * .9, -R * 1.02 + sway, b).quadTo(sway, b * 1.06, R * 1.02 + sway, b).cubicTo(R * 1.28 + sway, b * .9, R * 1.32, b * .4, R * 1.02, -R * .3).close(); ol(c, p, h)
    elif k == 'pony':
        p = skia.Path().moveTo(-R * .7, -R * .7).cubicTo(-R * 1.9, -R * .8, -R * 1.8 + sway, R * .9, -R * 1.35 + sway * 2, R * 1.4).cubicTo(-R * 1.2, R * .7, -R * 1.1, R * .2, -R * .6, 0).close(); ol(c, p, h)
    elif k == 'wavy':
        p = smooth([(-R * .9, -R * .8), (-R * 1.24, -R * .2), (-R * 1.14, R * .4), (-R * 1.42 + sway, R * .9), (-R * 1.2 + sway, R * 1.35), (-R * 1.36 + sway, R * 1.8), (-R * .6 + sway, R * 1.95), (sway, R * 1.8), (R * .6 + sway, R * 1.95), (R * 1.36 + sway, R * 1.8), (R * 1.2 + sway, R * 1.35), (R * 1.42 + sway, R * .9), (R * 1.14, R * .4), (R * 1.24, -R * .2), (R * .9, -R * .8)], True); ol(c, p, h)
    elif k == 'afro':
        lumps(c, R, h, [(math.cos(a) * 1.02, -.38 + SIN(a) * .98, .42) for a in (math.radians(20 - i * 24.5) for i in range(10))] + [(0, -.5, 1.0)])
    elif k == 'braids':
        for q in (-1, 1):
            pts = [(q * (1.02 + .05 * i), .30 + .30 * i, .22 - .014 * i) for i in range(5)]; lumps(c, R, h, [(x + sway / R * i * .3, y, r) for i, (x, y, r) in enumerate(pts)]); c.drawCircle(q * R * 1.26 + sway, R * 1.66, 17, fill(d.get('band') or '#F2607D')); c.drawCircle(q * R * 1.26 + sway, R * 1.66, 17, line(INK, 6))
    elif k == 'topknot':
        c.drawCircle(R * .06, -R * 1.36, R * .40, fill(h)); c.drawCircle(R * .06, -R * 1.36, R * .40, line(INK, 8)); c.drawArc(oval(R * .06, -R * 1.36, R * .2, R * .2), 180, 230, False, line(light(h, .3), 7))
    elif k == 'locs':
        for i in range(7):
            x = -1.08 + i * .36
            for w, m in ((46, INK), (32, h)):
                c.drawPath(smooth([(x * R * .8, -R * .7), (x * R * 1.08, R * .1), (x * R * 1.08 + sway, R * (1.0 if d['tall'] else 1.25))]), line(m, w))
    elif k == 'bun':
        c.drawCircle(-R * .5, -R * 1.02, R * .40, fill(h)); c.drawCircle(-R * .5, -R * 1.02, R * .40, line(INK, 8)); c.drawCircle(R * .5, -R * 1.02, R * .40, fill(h)); c.drawCircle(R * .5, -R * 1.02, R * .40, line(INK, 8))


def lumps(c, R, h, pts, hi=None):
    """一团团连在一起的卷发，只在外圈描边。pts: (x, y, 半径)，以头半径为 1。"""
    for x, y, r in pts:
        c.drawCircle(x * R, y * R, r * R + 7, fill(INK))
    for x, y, r in pts:
        c.drawCircle(x * R, y * R, r * R, fill(h))
    for x, y, r in pts[::3] if hi else ():
        c.drawArc(oval(x * R, y * R, r * R * .55, r * R * .55), 190, 130, False, line(hi, 6))


def hat(c, R, d):
    """棒球帽或毛线帽，压在头发上。"""
    h = d.get('hatColor', '#E5575B')
    if d['hat'] == 'cap':
        ol(c, skia.Path().moveTo(-R * 1.08, -R * .42).cubicTo(-R * 1.1, -R * 1.5, R * 1.1, -R * 1.5, R * 1.08, -R * .42).quadTo(0, -R * .62, -R * 1.08, -R * .42).close(), h); c.drawPath(smooth([(0, -R * 1.22), (R * .04, -R * .9), (0, -R * .56)]), line(dark(h, .2), 6))
        ol(c, skia.Path().moveTo(-R * .2, -R * .58).quadTo(R * .7, -R * .74, R * 1.46, -R * .34).quadTo(R * .7, -R * .30, -R * .2, -R * .42).close(), dark(h, .12)); c.drawCircle(0, -R * 1.24, 11, fill(INK))
    else:
        ol(c, skia.Path().moveTo(-R * 1.06, -R * .42).cubicTo(-R * 1.12, -R * 1.62, R * 1.12, -R * 1.62, R * 1.06, -R * .42).close(), h)
        for i in range(-3, 4):
            c.drawLine(i * R * .26, -R * .6, i * R * .18, -R * 1.22, line(dark(h, .15), 5))
        c.drawRRect(rr(-R * 1.14, -R * .70, R * 1.14, -R * .36, 22), fill(light(h, .22))); c.drawRRect(rr(-R * 1.14, -R * .70, R * 1.14, -R * .36, 22), line(INK, 8)); lumps(c, R, light(h, .45), [(0, -1.42, .19)])


def hair_front(c, R, d):
    h = d['hairColor']; k = d['hair']; hi = light(h, .28); P = lambda *q: skia.Path().moveTo(q[0] * R, q[1] * R)
    if k == 'bald':
        c.drawPath(smooth([(-R * .5, -R * .74), (-R * .2, -R * .86), (R * .1, -R * .88)]), line('#FFFFFF', 11, .55)); return
    if k in ('wavy', 'braids', 'part'):              # 中分
        q = .34 if k != 'part' else .10; p = skia.Path().moveTo(-R * 1.05, R * q).cubicTo(-R * 1.24, -R * .7, -R * .7, -R * 1.22, 0, -R * 1.14).cubicTo(R * .7, -R * 1.22, R * 1.24, -R * .7, R * 1.05, R * q).quadTo(R * .98, -R * .08, R * .74, -R * .26).quadTo(R * .30, -R * .42, 0, -R * .90).quadTo(-R * .30, -R * .42, -R * .74, -R * .26).quadTo(-R * .98, -R * .08, -R * 1.05, R * q).close(); ol(c, p, h)
        for q in (-1, 1):
            c.drawPath(smooth([(q * R * .16, -R * .98), (q * R * .52, -R * .82), (q * R * .82, -R * .52)]), line(hi, 9))
        return
    if k in ('buzz', 'topknot'):                     # 贴头皮的短发，或全部往后梳
        t = 1.08 if k == 'buzz' else 1.16; p = skia.Path().moveTo(-R * 1.02, R * .04).cubicTo(-R * 1.12, -R * .72, -R * .6, -R * t, 0, -R * t).cubicTo(R * .6, -R * t, R * 1.12, -R * .72, R * 1.02, R * .04).quadTo(R * .92, -R * .30, R * .70, -R * .56).quadTo(0, -R * .74, -R * .70, -R * .56).quadTo(-R * .92, -R * .30, -R * 1.02, R * .04).close(); ol(c, p, h)
        if k == 'topknot':
            for q in (-.5, -.1, .34):
                c.drawPath(smooth([(R * q, -R * .70), (R * q * .7, -R * .94), (R * q * .4, -R * 1.08)]), line(hi, 7, .8))
        return
    if k == 'quiff':
        p = skia.Path().moveTo(-R * 1.02, R * .06).cubicTo(-R * 1.10, -R * .5, -R * 1.0, -R * .8, -R * .84, -R * .92).cubicTo(-R * .9, -R * 1.46, R * .3, -R * 1.72, R * .92, -R * 1.34).cubicTo(R * 1.2, -R * 1.16, R * 1.10, -R * .72, R * 1.02, R * .06).quadTo(R * .94, -R * .30, R * .80, -R * .60).quadTo(0, -R * .70, -R * .78, -R * .56).quadTo(-R * .94, -R * .28, -R * 1.02, R * .06).close(); ol(c, p, h)
        for q in (0, .22, .44):
            c.drawPath(smooth([(-R * (.6 - q), -R * .82), (-R * (.3 - q), -R * 1.18), (R * (.3 + q * .7), -R * 1.34)]), line(hi, 7, .8))
        return
    if k == 'afro':
        lumps(c, R, h, [(-.92, -.30, .24), (-.74, -.62, .27), (-.40, -.82, .27), (0, -.90, .27), (.40, -.82, .27), (.74, -.62, .27), (.92, -.30, .24)]); return
    if k == 'locs':
        for i, (x, y) in enumerate(((-1.0, .16), (-.80, -.14), (-.52, -.30), (-.20, -.38), (.14, -.38), (.48, -.30), (.78, -.14), (1.0, .16))):
            for w, m in ((44, INK), (30, h if i % 2 else light(h, .10))):
                c.drawPath(smooth([(x * R * .30, -R * 1.06), (x * R * .86, -R * .82), (x * R * 1.04, y * R)]), line(m, w))
        return
    if k in ('bob', 'long', 'bun', 'pony'):          # 刘海
        p = skia.Path().moveTo(-R * 1.06, R * .34).cubicTo(-R * 1.22, -R * .7, -R * .7, -R * 1.18, 0, -R * 1.16).cubicTo(R * .7, -R * 1.18, R * 1.22, -R * .7, R * 1.06, R * .34).quadTo(R * .92, R * .1, R * .84, -R * .20).quadTo(R * .5, -R * .22, R * .18, -R * .58).quadTo(-R * .1, -R * .24, -R * .82, -R * .18).quadTo(-R * .92, R * .1, -R * 1.06, R * .34).close()
        ol(c, p, h); c.drawPath(smooth([(-R * .62, -R * .72), (-R * .3, -R * .92), (R * .08, -R * .95)]), line(hi, 11)); c.drawPath(smooth([(R * .46, -R * .84), (R * .66, -R * .68)]), line(hi, 9))
        if d.get('band'):
            c.drawPath(smooth([(-R * 1.02, -R * .44), (-R * .6, -R * .98), (0, -R * 1.18), (R * .6, -R * .98), (R * 1.02, -R * .44)]), line(INK, 32)); c.drawPath(smooth([(-R * 1.02, -R * .44), (-R * .6, -R * .98), (0, -R * 1.18), (R * .6, -R * .98), (R * 1.02, -R * .44)]), line(d['band'], 18))
    elif k in ('swept', 'short'):
        p = skia.Path().moveTo(-R * 1.03, R * .06).cubicTo(-R * 1.16, -R * .62, -R * .92, -R * 1.02, -R * .42, -R * 1.14).cubicTo(R * .1, -R * 1.42, R * .92, -R * 1.22, R * 1.06, -R * .66).quadTo(R * 1.13, -R * .3, R * 1.02, R * .06).quadTo(R * .92, -R * .12, R * .86, -R * .42).cubicTo(R * .5, -R * .40, 0, -R * .52, -R * .46, -R * .80).quadTo(-R * .66, -R * .46, -R * .86, -R * .34).quadTo(-R * .92, -R * .1, -R * 1.03, R * .06).close(); ol(c, p, h)
        for a, b in ((-.2, .6), (.05, .78)):
            c.drawPath(smooth([(R * a, -R * 1.04), (R * (a + .3), -R * .86), (R * b, -R * .66)]), line(hi, 6, .8))
        if d.get('silver'):
            for q in (-1, 1):
                p = poly((q * R * 1.03, R * .06), (q * R * 1.08, -R * .34), (q * R * .87, -R * .40), (q * R * .90, -R * .16)); c.drawPath(p, fill('#C9CCD6')); c.drawLine(q * R * .97, -R * .30, q * R * .98, -R * .05, line('#8E92A2', 5)); c.drawPath(p, line(INK, 5))
    elif k == 'curly':
        pts = [(-.98, -.12, .25), (-.94, -.5, .30), (-.66, -.86, .34), (-.24, -1.06, .36), (.24, -1.08, .36), (.66, -.88, .34), (.94, -.5, .30), (.98, -.12, .25), (-.5, -.56, .28), (0, -.66, .30), (.5, -.56, .28)]
        for x, y, r in pts:
            c.drawCircle(x * R, y * R, r * R + 7, fill(INK))
        for x, y, r in pts:
            c.drawCircle(x * R, y * R, r * R, fill(h))
        for x, y, r in pts[2:7:2] + pts[8:]:
            c.drawArc(oval(x * R, y * R, r * R * .55, r * R * .55), 190, 130, False, line(hi, 7))
    else:
        p = [(-1.02, .1)]
        for i in range(9):
            a = math.radians(188 + i * 20.5); q = 1.42 if i % 2 else 1.10; p.append((math.cos(a) * q, SIN(a) * q))
        p += [(1.02, .1), (.84, -.30), (.52, -.22), (.32, -.50), (.02, -.24), (-.24, -.52), (-.5, -.22), (-.84, -.30)]; ol(c, poly(*[(x * R, y * R) for x, y in p]), h)


def face(c, R, d, mood, lid, look, t, talk):
    man = d['tall']; ey = R * .16; ex = R * .42
    if d.get('beard'):
        b = skia.Path().moveTo(-R * .97, R * .10).cubicTo(-R * .94, R * .80, -R * .5, R * 1.0, 0, R * 1.0).cubicTo(R * .5, R * 1.0, R * .94, R * .80, R * .97, R * .10).cubicTo(R * .80, R * .46, R * .56, R * .47, R * .32, R * .50).quadTo(0, R * .40, -R * .32, R * .50).cubicTo(-R * .56, R * .47, -R * .80, R * .46, -R * .97, R * .10).close(); c.drawPath(b, fill(mix(d['hairColor'], '#A89C9C', .22), .88))
        c.drawOval(oval(0, R * .68, R * .24, R * .12), fill(d['skin']))
    if d.get('blush') or mood in ('shy', 'laugh'):
        for q in (-1, 1):
            c.drawOval(oval(q * R * .66, R * .48, R * .17, R * .10), fill('#FF7F8E', .55))
    for q in (-1, 1):
        x = q * ex + look * R * .08
        if mood in ('happy', 'laugh', 'sleep') or lid < .15:
            up = -1 if mood in ('happy', 'laugh') else 1
            c.drawPath(skia.Path().moveTo(x - R * .18, ey + (R * .05 if up < 0 else -R * .02)).quadTo(x, ey + up * R * .17, x + R * .18, ey + (R * .05 if up < 0 else -R * .02)), line(INK, 9))
        else:
            w, h = R * (.17 if man else .20), R * (.20 if man else .26) * (1.12 if mood == 'oh' else 1) * lid
            c.drawOval(oval(x, ey, w, h), fill('#FFFFFF')); c.save(); c.clipPath(skia.Path().addOval(oval(x, ey, w, h)), doAntiAlias=True)
            i = x + look * R * .07; c.drawOval(oval(i, ey + R * .02, w * .74, h * .82), fill(d.get('eyes', '#6B4326'))); c.drawOval(oval(i, ey + R * .03, w * .40, h * .48), fill('#1C1420')); c.drawCircle(i - w * .28, ey - h * .32, w * .27, fill('#FFFFFF')); c.drawCircle(i + w * .28, ey + h * .38, w * .13, fill('#FFFFFF', .8)); c.restore()
            c.drawArc(oval(x, ey, w, h), 188, 164, False, line(INK, 9 if man else 11))
            if not man:
                c.drawLine(x + q * w * .95, ey - h * .4, x + q * w * 1.32, ey - h * .66, line(INK, 7))
        by = ey - R * (.36 if man else .42) - (R * .06 if mood in ('oh', 'laugh') else 0); tilt = {'sad': -.09, 'worry': -.11, 'smirk': .05 * q}.get(mood, 0) * R
        c.drawPath(skia.Path().moveTo(x - q * R * .16, by + tilt).quadTo(x, by - R * .06, x + q * R * .17, by - tilt * .6 + R * .02), line(d['hairColor'] if not d.get('band') else dark(d['hairColor'], .2), 13 if man else 8))
    ex_ = d.get('extra', '')
    if 'freckles' in ex_:
        for q in (-1, 1):
            for dx, dy in ((-.10, .0), (.02, .06), (.13, -.01)):
                c.drawCircle(q * R * .62 + dx * R, R * (.44 + dy), 4.5, fill(dark(d['skin'], .38)))
    if 'glasses' in ex_:
        for q in (-1, 1):
            x = q * ex + look * R * .08; c.drawCircle(x, ey, R * .30, fill('#FFFFFF', .16)); c.drawCircle(x, ey, R * .30, line(d.get('frame', INK), 9))
        c.drawLine(-R * .13 + look * R * .08, ey - 3, R * .13 + look * R * .08, ey - 3, line(d.get('frame', INK), 9))
    if 'stache' in ex_:
        ol(c, skia.Path().moveTo(0, R * .50).cubicTo(R * .12, R * .44, R * .30, R * .50, R * .36, R * .62).cubicTo(R * .2, R * .62, R * .1, R * .62, 0, R * .57).cubicTo(-R * .1, R * .62, -R * .2, R * .62, -R * .36, R * .62).cubicTo(-R * .30, R * .50, -R * .12, R * .44, 0, R * .50).close(), d['hairColor'], 5)
    c.drawPath(skia.Path().moveTo(look * R * .1, R * .36).quadTo(R * .06 + look * R * .1, R * .43, -R * .01 + look * R * .1, R * .44), line(dark(d['skin'], .28), 6))
    y = R * .66; m = look * R * .06
    if talk:
        o = .35 + .65 * abs(SIN(t * 11)); c.drawOval(oval(m, y, R * .13, R * .11 * o), fill('#8E2233')); c.drawOval(oval(m, y, R * .13, R * .11 * o), line(INK, 6))
    elif mood in ('happy', 'laugh'):
        w = R * (.24 if mood == 'laugh' else .19); p = skia.Path().moveTo(m - w, y - R * .06).lineTo(m + w, y - R * .06).cubicTo(m + w, y + R * .2, m - w, y + R * .2, m - w, y - R * .06).close(); c.drawPath(p, fill('#8E2233')); c.save(); c.clipPath(p, doAntiAlias=True); c.drawOval(oval(m, y + R * .13, R * .13, R * .08), fill('#FF8E98')); c.restore(); c.drawPath(p, line(INK, 7))
    elif mood == 'oh':
        c.drawOval(oval(m, y, R * .075, R * .10), fill('#8E2233')); c.drawOval(oval(m, y, R * .075, R * .10), line(INK, 6))
    else:
        b = {'smile': .09, 'shy': .07, 'sad': -.08, 'worry': -.05, 'smirk': .07}.get(mood, 0) * R; s = R * .05 if mood == 'smirk' else 0
        c.drawPath(skia.Path().moveTo(m - R * .13, y + s * .4).quadTo(m, y + b * 1.6, m + R * .14, y - s), line(INK, 7))


def person(c, d, pose, before, k, t, seed, mood='smile', turn=1, look=0.0, lid=1.0, walk=0.0, talk=False, lean=0.0, held=None, apron=False):
    d = {'skin': '#FFE4D2', **d}
    if d.get('body'):
        from .bodies import BODIES
        return BODIES[d['body']](c, d, pose, before, k, t, seed, mood, turn, look, lid, walk, talk, lean, held, apron)
    man = d['tall']; R = 142 if man else 134
    leg, hip, sh, neck, sw, aw = (300, 74, 566, 600, 104, 50) if man else (180, 52, 424, 452, 72, 38)
    ph = t * 9 + seed; bob = 4 * SIN(t * 2.3 + seed) + walk * 10 * abs(SIN(ph))
    skin = d['skin']; top = d['color']; un = d['under']
    c.save(); c.scale(turn, 1); c.drawOval(oval(0, 6, 150 if man else 120, 16), fill('#1E1830', .16))
    fx = lambda q: walk * 62 * SIN(ph) * q + (1 - walk) * 0
    for q in (-1, 1):                                # 腿和鞋
        x, f, l = q * hip * .62, q * hip * .62 + fx(q), walk * 20 * max(0, math.cos(ph) * q)
        for w, h in ((58 if man else 38, INK), (43 if man else 24, un if d['bottom'] == 'pants' else skin)):
            c.drawLine(x, -leg - 20, f, -30 - l, line(h, w, cap=skia.Paint.kButt_Cap))
        c.drawRRect(rr(f - 36, -36 - l, f + 48, -l, 17), fill(d.get('shoes', '#6A3F2C'))); c.drawRRect(rr(f - 36, -36 - l, f + 48, -l, 17), line(INK, 7))
    c.translate(0, bob * .5); c.rotate(lean + .7 * SIN(t * 1.7 + seed))
    hy = -(neck + R * .92) - bob * .4
    c.save(); c.translate(0, hy); hair_back(c, R, d, 7 * SIN(t * 2 + seed)); c.restore()
    c.drawRect(box(-22, -neck - 26, 22, -sh + 10), fill(dark(skin, .10)))
    b = skia.Path().moveTo(-sw, -sh + 26).quadTo(-sw + 6, -sh - 18, -34, -sh - 26).lineTo(34, -sh - 26).quadTo(sw - 6, -sh - 18, sw, -sh + 26)
    if man:
        b.lineTo(sw * .92, -leg + 26).quadTo(0, -leg + 42, -sw * .92, -leg + 26).close()
    else:
        z = -leg - 112 if d['bottom'] == 'skirt' else -leg + 12
        b.lineTo(66, z).lineTo(-66, z).close()
    c.save(); ol(c, b, top); c.clipPath(b, doAntiAlias=True)
    k2 = d['top']
    if k2 in ('knit', 'collar'):
        for i in range(-5, 6):
            c.drawLine(i * 22, -sh, i * 22, 0, line(dark(top, .12), 4, .6))
    if k2 == 'varsity':
        c.drawRect(box(-30, -sh - 30, 30, 0), fill('#FFF6E4')); c.drawLine(-30, -sh - 30, -30, 0, line(INK, 6)); c.drawLine(30, -sh - 30, 30, 0, line(INK, 6)); c.drawCircle(64, -sh + 90, 21, fill('#FFD25C'))
    if k2 == 'tee':
        for i in range(6):
            c.drawRect(box(-200, -sh + 14 + i * 44, 200, -sh + 30 + i * 44), fill('#FFFFFF', .55))
    if k2 == 'coat':
        c.drawLine(0, -sh, 0, 0, line(INK, 7))
        for i in range(4):
            c.drawCircle(24, -sh + 70 + i * 62, 9, fill('#FFD25C'))
    if k2 == 'vest':
        c.drawPath(poly((-46, -sh - 40), (46, -sh - 40), (0, -sh + 96)), fill('#FFFFFF')); c.drawPath(poly((-46, -sh - 40), (0, -sh + 96), (46, -sh - 40), close=False), line(INK, 6))
        for i in range(12):
            c.drawPath(poly((-150 + i * 30, -sh + 190), (-135 + i * 30, -sh + 172), (-120 + i * 30, -sh + 190), close=False), line(light(top, .45), 7))
    if k2 == 'jacket':
        c.drawRect(box(-36, -sh - 30, 36, 0), fill(d.get('inner', '#FFFFFF')))
        for q in (-1, 1):
            c.drawLine(q * 38, -sh - 30, q * 38, 0, line(INK, 6)); c.drawPath(poly((q * 38, -sh - 30), (q * 80, -sh + 24), (q * 38, -sh + 80)), fill(light(top, .16))); c.drawPath(poly((q * 38, -sh - 30), (q * 80, -sh + 24), (q * 38, -sh + 80)), line(INK, 5))
    if man and k2 not in ('coat',):
        c.drawRect(box(-200, -leg - 4, 200, -leg + 60), fill(dark(top, .16)))
    if apron:
        c.drawRRect(rr(-70, -sh + 70, 70, 0, 18), fill('#FFF6E4')); c.drawRRect(rr(-70, -sh + 70, 70, 0, 18), line(INK, 6)); c.drawPath(smooth([(-40, -sh + 190), (0, -sh + 214), (40, -sh + 190)]), line('#E8705F', 8))
    c.restore()
    if k2 == 'collar' or k2 == 'varsity':
        for q in (-1, 1):
            ol(c, poly((0, -sh + 14), (q * 40, -sh - 34), (q * 60, -sh + 2), (q * 26, -sh + 32)), '#FFFFFF', 6)
    if k2 == 'turtle':
        c.drawRRect(rr(-34, -sh - 46, 34, -sh + 4, 14), fill(light(top, .10))); c.drawRRect(rr(-34, -sh - 46, 34, -sh + 4, 14), line(INK, 7))
    if k2 == 'hoodie':
        c.drawPath(smooth([(-54, -sh - 8), (0, -sh + 34), (54, -sh - 8)]), line(INK, 34)); c.drawPath(smooth([(-54, -sh - 8), (0, -sh + 34), (54, -sh - 8)]), line(light(top, .15), 20))
    if d['bottom'] == 'skirt':                       # 背带裙
        s = 9 * SIN(t * 2.6 + seed) + walk * 16 * SIN(ph); a, z = -leg - 130, -leg + 66
        p = skia.Path().moveTo(-62, a).lineTo(62, a).quadTo(112, (a + z) / 2, 134 + s, z).quadTo(0, z + 24, -134 + s, z).close(); ol(c, p, un)
        for i in (-2, -1, 0, 1, 2):
            c.drawLine(i * 22, a + 18, i * 46 + s, z, line(dark(un, .20), 5))
        for q in (-1, 1) if d.get('straps', 1) else ():
            c.drawLine(q * 36, a, q * 44, -sh - 14, line(INK, 26)); c.drawLine(q * 36, a, q * 44, -sh - 14, line(un, 14)); c.drawCircle(q * 36, a + 4, 8, fill('#FFD25C'))
    L = (236 if man else 172)
    A = POSES[pose]; B = POSES[before] if before else A
    sleeve = {'varsity': '#FFF6E4', 'vest': '#FFFFFF'}.get(k2, top)
    hands = []
    for i, q in ((0, -1), (1, 1)):
        o, dn = lerp(B[i][0], A[i][0], k), lerp(B[i][1], A[i][1], k)
        o += .025 * SIN(t * 2.1 + i + seed); dn += .02 * SIN(t * 1.9 + i)
        if pose == 'wave' and i:
            o += .16 * SIN(t * 10) * k
        elif pose == 'iron':
            o += .26 * SIN(t * 3.2) * q * (1 if i else .2)
        elif pose == 'stir' and i:
            o += .11 * math.cos(t * 6); dn += .06 * SIN(t * 6)
        elif pose == 'up':
            dn += .07 * SIN(t * 9 + i * 2)
        elif pose == 'giggle':
            dn += .02 * SIN(t * 16)
        elif pose == 'run':
            o += .42 * SIN(ph) * q * walk
        elif walk and pose == 'stand':
            o += .30 * SIN(ph) * q * walk * q
        hands.append((q, (q * (sw - 10), -sh + 18), (q * (sw - 10 + o * L), -sh + 18 + dn * L)))
    low = [h for h in hands if h[2][1] > -sh - 30]; high = [h for h in hands if h not in low]
    out = {}

    def draw(h):
        q, S, H = h; out[q] = arm(c, S, H, L, aw, sleeve, skin, q if pose not in ('up', 'wave', 'raise') or H[1] > S[1] else -q, k2 == 'tee')
    for h in low:
        draw(h)
    if held:
        c.save(); c.translate(*(out.get(1) or hands[1][2])); held(c, t); c.restore()
    # 头
    c.save(); c.translate(0, hy); c.rotate(2.2 * SIN(t * 1.4 + seed) + (5 * SIN(t * 15) * .4 if mood == 'laugh' else 0) + (14 if mood == 'sleep' else 0))
    for q in (-1, 1):
        if man:
            c.drawCircle(q * R * .99, R * .22, 25, fill(skin)); c.drawCircle(q * R * .99, R * .22, 25, line(INK, 7))
    h = skia.Path().moveTo(0, -R).cubicTo(R * .72, -R, R * 1.03, -R * .5, R, R * .12).cubicTo(R * .96, R * .74, R * .5, R, 0, R).cubicTo(-R * .5, R, -R * .96, R * .74, -R, R * .12).cubicTo(-R * 1.03, -R * .5, -R * .72, -R, 0, -R).close()
    c.drawPath(h, fill(skin)); c.save(); c.clipPath(h, doAntiAlias=True); face(c, R, d, mood, lid, look, t, talk); c.restore(); c.drawPath(h, line(INK, 8)); hair_front(c, R, d)
    if d.get('hat'):
        hat(c, R, d)
    if 'earrings' in d.get('extra', ''):
        for q in (-1, 1):
            c.drawCircle(q * R * 1.0, R * .52, 13, fill('#FFD25C')); c.drawCircle(q * R * 1.0, R * .52, 13, line(INK, 5))
    c.restore()
    for h in high:
        draw(h)
    c.restore()
