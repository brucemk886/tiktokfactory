"""S13 的另外三种体型：animal 圆滚滚的动物，tall 小头长腿，block 方块纸偶（没有描边）。动作、心情和默认的大头小人通用。"""
import math

import skia

from ..scene_kit import box, clamp, dark, fill, lerp, light, line, oval, poly, rr, smooth
from . import people as P

SIN, INK, BUTT = math.sin, P.INK, skia.Paint.kButt_Cap


def reach(pose, before, k, t, seed, walk, S, L):
    """两只手此刻的位置：[(左右, 肩, 手)]。S 是右肩，L 是手臂长。"""
    A, B, ph, out = P.POSES[pose], P.POSES[before] if before else P.POSES[pose], t * 9 + seed, []
    for i, q in ((0, -1), (1, 1)):
        o, dn = lerp(B[i][0], A[i][0], k) + .025 * SIN(t * 2.1 + i + seed), lerp(B[i][1], A[i][1], k) + .02 * SIN(t * 1.9 + i)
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
        elif walk and pose in ('run', 'stand'):
            o += .36 * SIN(ph) * walk
        out.append((q, (q * S[0], S[1]), (q * (S[0] + o * L), S[1] + dn * L)))
    return out


def bent(S, H, L, out):
    """肩、手之间弯着的手臂。返回路径和手的位置。"""
    dx, dy = H[0] - S[0], H[1] - S[1]; d = max(1, min(L * .995, math.hypot(dx, dy))); a = math.atan2(dy, dx)
    H = (S[0] + math.cos(a) * d, S[1] + SIN(a) * d); b = math.acos(min(1, d / L)) * out
    E = (S[0] + math.cos(a + b) * L / 2, S[1] + SIN(a + b) * L / 2)
    return E, H


def arms(c, hands, L, draw, pose, held, t, head, top):
    """先画垂着的手，再画手里的东西和头，最后画举到脸边的手。"""
    low = [h for h in hands if h[2][1] > top]; high = [h for h in hands if h not in low]; out = {}
    for group in (low, high):
        for q, S, H in group:
            E, H2 = bent(S, H, L, q if pose not in ('up', 'wave', 'raise') or H[1] > S[1] else -q); out[q] = H2; draw(q, S, E, H2)
        if group is low:
            if held:
                c.save(); c.translate(*(out.get(1) or hands[1][2])); held(c, t); c.restore()
            head()


def nod(c, t, seed, mood):
    c.rotate(2.2 * SIN(t * 1.4 + seed) + (2 * SIN(t * 15) if mood == 'laugh' else 0) + (14 if mood == 'sleep' else 0))


def mouth(c, mood, talk, t, x, y, w, ink, lw=7, lip='#8E2233'):
    if talk:
        c.drawOval(oval(x, y, w * .55, w * .5 * (.35 + .65 * abs(SIN(t * 11)))), fill(lip))
    elif mood in ('happy', 'laugh'):
        p = skia.Path().moveTo(x - w, y - w * .25).lineTo(x + w, y - w * .25).cubicTo(x + w, y + w, x - w, y + w, x - w, y - w * .25).close(); c.drawPath(p, fill(lip)); c.save(); c.clipPath(p, doAntiAlias=True); c.drawOval(oval(x, y + w * .7, w * .6, w * .35), fill('#FF8E9C')); c.restore()
    elif mood == 'oh':
        c.drawOval(oval(x, y, w * .34, w * .45), fill(lip))
    else:
        b = {'smile': .5, 'shy': .4, 'sad': -.45, 'worry': -.3, 'smirk': .4}.get(mood, 0) * w; s = w * .25 if mood == 'smirk' else 0
        c.drawPath(skia.Path().moveTo(x - w * .7, y + s * .3).quadTo(x, y + b * 1.6, x + w * .7, y - s), line(ink, lw))


# ---------------------------------------------------------------- 动物
def animal(c, d, pose, before, k, t, seed, mood, turn, look, lid, walk, talk, lean, held, apron):
    big = d['tall']; sp = d['species']; fur, belly = d['skin'], d.get('belly', '#FFF6E6'); top, un = d['color'], d.get('under', d['color'])
    leg, sh, R, bw, aw, L = (78, 486, 160, 168, 74, 238) if big else (58, 330, 146, 122, 58, 176)
    if sp in ('fox', 'dog') and big:
        bw, sh = 134, 500
    ph = t * 9 + seed; bob = 5 * SIN(t * 2.3 + seed) + walk * 14 * abs(SIN(ph)); o = P.ol
    c.save(); c.scale(turn * 1.08, 1.08); c.drawOval(oval(0, 6, bw * 1.25, 18), fill(INK, .16))
    wag = 14 * SIN(t * (7 if mood in ('happy', 'laugh') else 3) + seed)
    c.save(); c.translate(-bw * .72, -leg - 60); c.rotate(-18 + wag)      # 尾巴
    if sp == 'fox':
        o(c, smooth([(0, 30), (-90, 26), (-170, -40), (-196, -140), (-140, -120), (-80, -70), (0, -36)], True), fur); o(c, smooth([(-150, -50), (-196, -140), (-150, -126), (-112, -92)], True), belly, 6)
    elif sp in ('cat', 'dog'):
        q = smooth([(10, 0), (-70, 10), (-116, -50), (-96, -130)]); c.drawPath(q, line(INK, 50)); c.drawPath(q, line(fur, 35))
    else:
        c.drawCircle(-14, 10, 40, fill(belly if sp == 'rabbit' else fur)); c.drawCircle(-14, 10, 40, line(INK, 8))
    c.restore()
    for q in (-1, 1):                                # 短腿大脚
        f, l = q * bw * .50 + walk * 40 * SIN(ph) * q, walk * 22 * max(0, math.cos(ph) * q)
        o(c, skia.Path().addRRect(rr(f - 40, -leg - 46 - l, f + 40, -8 - l, 30)), un if not d.get('bare') else fur); o(c, skia.Path().addOval(oval(f + 10, -24 - l, 62 if big else 52, 28)), fur)
    c.translate(0, bob * .4); c.rotate(lean + .9 * SIN(t * 1.7 + seed))
    b = smooth([(-bw * .52, -sh), (-bw * .92, -sh * .72), (-bw * 1.06, -leg - 80), (-bw * .72, -leg + 16), (0, -leg + 26), (bw * .72, -leg + 16), (bw * 1.06, -leg - 80), (bw * .92, -sh * .72), (bw * .52, -sh), (0, -sh - 22)], True)
    o(c, b, top); c.save(); c.clipPath(b, doAntiAlias=True); w = d.get('wear', '')
    if w == 'stripes':
        for y in range(-sh, 0, 62):
            c.drawRect(box(-300, y, 300, y + 26), fill('#FFFFFF', .6))
    elif w == 'overall':
        z = -sh * .56; c.drawRect(box(-300, z, 300, 0), fill(un)); c.drawLine(-300, z, 300, z, line(INK, 7)); c.drawRRect(rr(-62, z - 74, 62, z + 20, 12), fill(un)); c.drawPath(skia.Path().moveTo(-62, z).lineTo(-62, z - 74).lineTo(62, z - 74).lineTo(62, z), line(INK, 7))
        for q in (-1, 1):
            c.drawLine(q * 50, z - 66, q * bw * .62, -sh - 20, line(INK, 26)); c.drawLine(q * 50, z - 66, q * bw * .62, -sh - 20, line(un, 13)); c.drawCircle(q * 48, z - 54, 9, fill('#FFD25C'))
    elif w == 'vest':
        c.drawPath(poly((-60, -sh - 40), (60, -sh - 40), (0, -sh * .42)), fill('#FFFFFF')); c.drawPath(poly((-60, -sh - 40), (0, -sh * .42), (60, -sh - 40), close=False), line(INK, 7)); c.drawLine(0, -sh * .42, 0, 0, line(INK, 7))
        for y in (.32, .20):
            c.drawCircle(18, -sh * y, 9, fill('#FFD25C'))
    elif w == 'dots':
        for i in range(8):
            for j in range(-4, 5):
                c.drawCircle(j * 60 + 30 * (i % 2), -sh + i * 52, 11, fill('#FFFFFF', .75))
    if apron:
        o(c, skia.Path().addRRect(rr(-bw * .6, -sh * .66, bw * .6, 0, 20)), '#FFF6E4', 6)
    c.restore(); c.drawPath(b, line(INK, 8))
    if d.get('scarf'):
        for h, q in ((INK, 62), (d['scarf'], 46)):
            c.drawLine(-bw * .42, -sh + 4, bw * .42, -sh + 4, line(h, q))
        o(c, poly((bw * .16, -sh + 20), (bw * .42, -sh + 20), (bw * .46, -sh + 116), (bw * .14, -sh + 116)), d['scarf'], 7)
    hands = reach(pose, before, k, t, seed, walk, (bw * .72, -sh * .80), L)

    def draw(q, S, E, H):
        p = skia.Path().moveTo(*S).quadTo(E[0] * 1.05, E[1], *H); m = skia.PathMeasure(p, False); s = skia.Path(); m.getSegment(0, max(1, m.getLength() - 26), s, True)
        c.drawPath(p, line(INK, aw + 15)); c.drawPath(p, line(fur, aw)); c.drawPath(s, line(top, aw, cap=BUTT)); c.drawCircle(*S, aw / 2, fill(top))

    def head():
        c.save(); c.translate(0, -sh - R * .66 - bob * .4); nod(c, t, seed, mood); hx, hy = R * 1.14, R * .92; tw = 5 * SIN(t * 2.2 + seed)
        for q in (-1, 1):                            # 耳朵
            c.save(); c.scale(q, 1)
            if sp in ('cat', 'fox'):
                e = 1.25 if sp == 'fox' else 1; o(c, poly((R * .28, -hy * .86), (R * .84 + tw, -hy * (1.28 + .32 * e)), (R * 1.06, -hy * .30)), dark(fur, .06)); c.drawPath(poly((R * .50, -hy * .86), (R * .82 + tw, -hy * (1.10 + .28 * e)), (R * .94, -hy * .50)), fill(d.get('inner', '#FFB7B2')))
            elif sp == 'bear':
                c.drawCircle(R * .84, -hy * .74, R * .33, fill(fur)); c.drawCircle(R * .84, -hy * .74, R * .33, line(INK, 8)); c.drawCircle(R * .84, -hy * .74, R * .17, fill(d.get('inner', '#D9A277')))
            elif sp == 'rabbit':
                c.save(); c.translate(R * .42, -hy * .8); c.rotate(12 + tw); o(c, skia.Path().addOval(oval(0, -R * .62, R * .23, R * .74)), fur); c.drawOval(oval(0, -R * .60, R * .11, R * .52), fill(d.get('inner', '#FFB7B2'))); c.restore()
            elif sp == 'frog':
                c.drawCircle(R * .58, -hy * .84, R * .34, fill(fur)); c.drawCircle(R * .58, -hy * .84, R * .34, line(INK, 8))
            c.restore()
        h = skia.Path().addOval(oval(0, 0, hx, hy)); o(c, h, fur); c.save(); c.clipPath(h, doAntiAlias=True); lx = look * R * .10
        if sp == 'fox':
            for q in (-1, 1):
                c.drawPath(smooth([(0, R * .10), (q * R * .5, R * .02), (q * R * 1.2, R * .12), (q * R * 1.1, R * 1.1), (0, R * 1.1)], True), fill(belly))
        elif sp == 'cat':
            for x in (-.26, 0, .26):
                c.drawLine(x * R, -hy, x * R * .8, -hy * .62, line(dark(fur, .28), 15))
        elif sp == 'dog':
            c.drawOval(oval(R * .52, -R * .06, R * .44, R * .46), fill(d.get('patch', dark(fur, .3))))
        if sp not in ('fox', 'frog'):
            c.drawOval(oval(lx, R * .42, R * .50, R * .36), fill(d.get('muzzle', belly)))
        if sp == 'frog':
            c.drawOval(oval(0, R * .62, R * .9, R * .5), fill(belly))
        c.restore(); c.drawPath(h, line(INK, 8))
        for q in (-1, 1):
            c.drawOval(oval(q * R * .78, R * .34, R * .16, R * .10), fill('#FF7F8E', .5))
            x, y = (q * R * .58 + lx, -hy * .86) if sp == 'frog' else (q * R * .46 + lx, -R * .06)
            if mood in ('happy', 'laugh', 'sleep') or lid < .15:
                up = -1 if mood in ('happy', 'laugh') else 1; c.drawPath(skia.Path().moveTo(x - R * .14, y + (8 if up < 0 else -4)).quadTo(x, y + up * R * .18, x + R * .14, y + (8 if up < 0 else -4)), line(INK, 11))
            else:
                g = 1.18 if mood == 'oh' else 1; c.drawOval(oval(x, y, R * .115 * g, R * .155 * g * lid), fill('#1C1420')); c.drawCircle(x + R * .03, y - R * .06 * lid, R * .042, fill('#FFFFFF'))
            tl = {'sad': -.10, 'worry': -.12, 'smirk': .06 * q}.get(mood, 0) * R; by = y - R * (.32 if sp != 'frog' else .24)
            c.drawLine(x - q * R * .11, by + tl, x + q * R * .13, by - tl * .6, line(d.get('brow', dark(fur, .4)), 13 if big else 9))
            if d.get('glasses'):
                c.drawCircle(x, y, R * .27, line(INK, 9))
        if d.get('glasses'):
            c.drawLine(lx - R * .19, -R * .08, lx + R * .19, -R * .08, line(INK, 9))
        if sp != 'frog':
            c.drawPath(smooth([(lx - R * .13, R * .18), (lx + R * .13, R * .18), (lx, R * .33)], True), fill(d.get('nose', '#4A2C2A')))
        if sp in ('cat', 'rabbit'):
            for q in (-1, 1):
                for a in (-.03, .10):
                    c.drawLine(q * R * .72, R * (.40 + a), q * R * 1.16, R * (.36 + a * 2.6), line(INK, 5))
        mouth(c, mood, talk, t, lx, R * .54, R * (.30 if sp == 'frog' else .17), INK)
        if d.get('bow'):
            for q in (-1, 1):
                o(c, poly((R * .5, -hy * .84), (R * .5 + q * 52, -hy * .84 - 34), (R * .5 + q * 52, -hy * .84 + 34)), d['bow'], 7)
            c.drawCircle(R * .5, -hy * .84, 15, fill(d['bow'])); c.drawCircle(R * .5, -hy * .84, 15, line(INK, 6))
        c.restore()
    arms(c, hands, L, draw, pose, held, t, head, -sh * 1.02); c.restore()


# ---------------------------------------------------------------- 小头长腿
def tall(c, d, pose, before, k, t, seed, mood, turn, look, lid, walk, talk, lean, held, apron):
    man = d['tall']; R = 90 if man else 88; skin, top, un = d['skin'], d['color'], d['under']; o = lambda p, h, w=6: P.ol(c, p, h, w)
    leg, sh, sw, aw, L = (440, 730, 108, 48, 300) if man else (400, 630, 68, 32, 262)
    ph = t * 9 + seed; bob = 3 * SIN(t * 2.1 + seed) + walk * 8 * abs(SIN(ph)); skirt = d['bottom'] == 'skirt'
    c.save(); c.scale(turn, 1); c.drawOval(oval(0, 6, 130, 13), fill(INK, .22))
    for q in (-1, 1):
        x, f, l = q * (32 if man else 20), q * (44 if man else 24) + walk * 100 * SIN(ph) * q, walk * 26 * max(0, math.cos(ph) * q)
        a, b = (62, 44) if man else (38, 26) if skirt else (48, 32); h = skin if skirt else un
        o(poly((x - a / 2, -leg - 30), (x + a / 2, -leg - 30), (f + b / 2, -26 - l), (f - b / 2, -26 - l)), h)
        s = d.get('shoes', '#1E1A2C'); o(smooth([(f - 22, -34 - l), (f + 18, -34 - l), (f + 58, -8 - l), (f + 40, -l), (f - 24, -l)], True), s)
        if not man:
            c.drawLine(f - 17, -14 - l, f - 17, -l, line(s, 9))
    c.translate(0, bob * .5); c.rotate(lean + 1.1 * SIN(t * 1.5 + seed)); hy = -(sh + 46 + R * 1.12) - bob * .3
    c.save(); c.translate(0, hy); c.scale(.92, 1.10); P.hair_back(c, R, d, 9 * SIN(t * 1.8 + seed)); c.restore()
    c.drawRect(box(-17, -sh - 70, 17, -sh + 20), fill(dark(skin, .14)))
    waist = sw * (.86 if man else .66); hem = -leg + (30 if d['top'] != 'coat' else 190)
    b = skia.Path().moveTo(-sw, -sh + 20).quadTo(-sw + 8, -sh - 12, -22, -sh - 22).lineTo(22, -sh - 22).quadTo(sw - 8, -sh - 12, sw, -sh + 20).lineTo(waist, -leg - 90).lineTo(sw * (.98 if d['top'] != 'coat' else 1.2), hem).lineTo(-sw * (.98 if d['top'] != 'coat' else 1.2), hem).lineTo(-waist, -leg - 90).close()
    if skirt:
        s = 10 * SIN(t * 2.4 + seed) + walk * 18 * SIN(ph); o(poly((-waist, -leg - 70), (waist, -leg - 70), (sw * 1.55 + s, -leg + 150), (-sw * 1.55 + s, -leg + 150)), un)
    o(b, top); c.save(); c.clipPath(b, doAntiAlias=True); c.drawRect(box(sw * .35, -sh - 40, 300, 0), fill(dark(top, .2), .55))
    if d['top'] in ('coat', 'suit'):
        c.drawPath(poly((-26, -sh - 30), (26, -sh - 30), (0, -sh + 150)), fill(d.get('inner', '#FFFFFF')))
        for q in (-1, 1):
            o(poly((q * 26, -sh - 30), (q * 60, -sh + 40), (q * 40, -sh + 64), (0, -sh + 156)), light(top, .16), 5)
        c.drawLine(0, -sh + 156, 0, 0, line(INK, 5))
        if d.get('tie'):
            c.drawPath(poly((-9, -sh - 20), (9, -sh - 20), (15, -sh + 110), (0, -sh + 134), (-15, -sh + 110)), fill(d['tie']))
    if d['top'] == 'coat':
        c.drawRect(box(-300, -leg - 108, 300, -leg - 78), fill(dark(top, .35)))
    if apron:
        c.drawRRect(rr(-sw * .7, -sh + 90, sw * .7, 0, 12), fill('#FFF6E4'))
    c.restore()
    if d['top'] == 'turtle':
        c.drawRRect(rr(-24, -sh - 58, 24, -sh, 10), fill(light(top, .12))); c.drawRRect(rr(-24, -sh - 58, 24, -sh, 10), line(INK, 6))
    hands = reach(pose, before, k, t, seed, walk, (sw - 8, -sh + 16), L); bare = d['top'] == 'strap'

    def draw(q, S, E, H):
        p = skia.Path().moveTo(*S).quadTo(E[0] + (E[0] - (S[0] + H[0]) / 2) * .6, E[1] + (E[1] - (S[1] + H[1]) / 2) * .6, *H)
        c.drawCircle(*H, aw * .62 + 5, fill(INK)); c.drawCircle(*H, aw * .62, fill(skin)); c.drawPath(p, line(INK, aw + 11)); c.drawPath(p, line(skin if bare else top, aw)); c.drawCircle(*H, aw * .5, fill(skin))

    def head():
        c.save(); c.translate(0, hy); nod(c, t, seed, mood); lx = look * R * .14
        h = skia.Path().moveTo(0, -R * 1.12).cubicTo(R * 1.0, -R * 1.12, R * 1.0, R * .1, R * .78, R * .56).quadTo(R * .4, R * 1.18, 0, R * 1.20).quadTo(-R * .4, R * 1.18, -R * .78, R * .56).cubicTo(-R * 1.0, R * .1, -R * 1.0, -R * 1.12, 0, -R * 1.12).close(); o(h, skin); c.save(); c.clipPath(h, doAntiAlias=True)
        c.drawRect(box(R * .42, -R * 2, R * 2, R * 2), fill(dark(skin, .2), .35))
        if d.get('beard'):
            c.drawPath(skia.Path().moveTo(-R, R * .16).quadTo(-R * .6, R * .62, 0, R * .46).quadTo(R * .6, R * .62, R, R * .16).lineTo(R, R * 1.4).lineTo(-R, R * 1.4).close(), fill(d['hairColor'])); c.drawOval(oval(lx, R * .70, R * .24, R * .12), fill(skin))
        c.restore()
        for q in (-1, 1):
            x, y = q * R * .36 + lx, R * .02
            if mood in ('happy', 'laugh', 'sleep') or lid < .15:
                up = -1 if mood in ('happy', 'laugh') else 1; c.drawPath(skia.Path().moveTo(x - 15, y).quadTo(x, y + up * 15, x + 15, y), line(INK, 6))
            else:
                g = 1.2 if mood == 'oh' else 1; c.drawOval(oval(x, y, 15, 10 * g * lid), fill('#FFFFFF')); c.drawCircle(x + look * 5, y, 7.5 * lid + 1, fill('#1C1420')); c.drawLine(x - 17, y - 9 * lid * g, x + 17, y - 9 * lid * g, line(INK, 6))
                if not man:
                    c.drawLine(x + q * 15, y - 9 * lid, x + q * 26, y - 17 * lid, line(INK, 6))
            tl = {'sad': -7, 'worry': -8, 'smirk': 2 * q}.get(mood, 0); by = y - (36 if mood in ('oh', 'laugh') else 30); c.drawLine(x - q * 13, by + tl, x + q * 17, by - tl * .5, line(dark(d['hairColor'], .3), 8 if man else 5))
            if d.get('glasses'):
                c.drawRRect(rr(x - 25, y - 18, x + 25, y + 18, 9), line(d.get('frame', '#F2C14E'), 6))
        c.drawPath(skia.Path().moveTo(lx + 2, R * .06).lineTo(lx + 11, R * .36).lineTo(lx - 4, R * .38), line(dark(skin, .35), 5))
        mouth(c, mood, talk, t, lx, R * .70, R * .24, '#C23A4B' if not man else INK, 8 if not man else 6, '#B3263C')
        c.save(); c.scale(.92, 1.10); P.hair_front(c, R, d); c.restore()
        if d.get('earrings'):
            for q in (-1, 1):
                c.drawLine(q * R * .86, R * .40, q * R * .88, R * .74, line('#FFD25C', 9))
        c.restore()
    arms(c, hands, L, draw, pose, held, t, head, -sh - 20); c.restore()


# ---------------------------------------------------------------- 方块纸偶
def block(c, d, pose, before, k, t, seed, mood, turn, look, lid, walk, talk, lean, held, apron):
    man = d['tall']; skin, top, un, hair = d['skin'], d['color'], d['under'], d['hairColor']; dk = '#2A2230'
    w, leg, sh, hh, aw, L = (150, 150, 520, 280, 54, 260) if man else (128, 104, 372, 262, 44, 196)
    ph = t * 9 + seed; bob = 3 * SIN(t * 2.1 + seed) + walk * 10 * abs(SIN(ph)); shade = lambda r, h, a=.13: (c.save(), c.clipPath(r, doAntiAlias=True), c.drawRect(box(w * .30, -2000, 2000, 2000), fill('#1B0F2A', a)), c.restore())
    R = lambda x, y, x2, y2, r: skia.Path().addRRect(rr(x, y, x2, y2, r))
    c.save(); c.scale(turn, 1); c.drawRect(box(-w * 1.1, -4, w * 1.35, 14), fill('#1B0F2A', .22))
    for q in (-1, 1):
        f, l = q * w * .48 + walk * 46 * SIN(ph) * q, walk * 20 * max(0, math.cos(ph) * q); c.drawRect(box(f - w * .30, -leg - 30, f + w * .30, -24 - l), fill(un if q < 0 else dark(un, .14))); c.drawRRect(rr(f - w * .34, -34 - l, f + w * .46, -l, 6), fill(d.get('shoes', dk)))
    c.translate(0, bob * .4); c.rotate(lean + 1.0 * SIN(t * 1.7 + seed))
    b = poly((-w * .92, -sh), (w * .92, -sh), (w * (1.0 if d['bottom'] == 'pants' else 1.34), -leg + 14), (-w * (1.0 if d['bottom'] == 'pants' else 1.34), -leg + 14)); c.drawPath(b, fill(top)); c.save(); c.clipPath(b, doAntiAlias=True); m = d.get('wear', '')
    if m == 'stripes':
        for y in range(-sh + 40, 0, 72):
            c.drawRect(box(-400, y, 400, y + 34), fill(d['trim']))
    elif m == 'checks':
        for i in range(-6, 7):
            for j in range(9):
                if (i + j) % 2:
                    c.drawRect(box(i * 52, -sh + j * 52, i * 52 + 52, -sh + j * 52 + 52), fill(d['trim']))
    elif m == 'half':
        c.drawRect(box(-400, -sh * .56, 400, 0), fill(d['trim']))
    elif m == 'suns':
        for i in range(-3, 4):
            for j in range(6):
                x, y = i * 92 + 46 * (j % 2), -sh + 40 + j * 74; c.drawArc(oval(x, y + 14, 30, 30), 180, 180, True, fill(d['trim']))
    elif m == 'suit':
        c.drawPath(poly((-54, -sh), (54, -sh), (0, -sh + 190)), fill('#FFF3DC')); c.drawPath(poly((-14, -sh), (14, -sh), (20, -sh + 120), (0, -sh + 150), (-20, -sh + 120)), fill(d['trim']))
    if apron:
        c.drawRect(box(-w * .66, -sh * .7, w * .66, 0), fill('#FFF3DC'))
    c.restore(); shade(b, top)
    hands = reach(pose, before, k, t, seed, walk, (w * .86, -sh + 44), L)

    def draw(q, S, E, H):
        p = skia.Path().moveTo(*S).lineTo(*E).lineTo(*H); pen = line('#1B0F2A', aw, .20, cap=BUTT); c.save(); c.translate(7, 8); c.drawPath(p, pen); c.restore()
        pen = line(dark(top, .10 if q < 0 else .20), aw, cap=BUTT); c.drawPath(p, pen); c.drawCircle(*S, aw / 2, fill(dark(top, .10 if q < 0 else .20))); c.drawCircle(*H, aw * .60, fill(skin))

    def head():
        c.save(); c.translate(0, -sh - hh / 2 + 10 - bob * .3); nod(c, t, seed, mood); H, W = hh / 2, w * 1.06; k2 = d['hair']; lx = look * 14
        if k2 == 'bob':
            c.drawRect(box(-W - 34, -H - 26, W + 34, H * .74), fill(dark(hair, .16)))
        elif k2 == 'buns':
            for q in (-1, 1):
                c.drawRRect(rr(q * W * .72 - 46, -H - 96, q * W * .72 + 46, -H - 4, 16), fill(dark(hair, .10)))
        elif k2 == 'pony':
            c.save(); c.translate(-W, -H * .5); c.rotate(14 + 5 * SIN(t * 2 + seed)); c.drawRRect(rr(-70, -30, 30, 190, 16), fill(dark(hair, .16))); c.restore()
        h = R(-W, -H, W, H, 26); c.drawPath(h, fill(skin)); shade(h, skin, .10); c.save(); c.clipPath(h, doAntiAlias=True)
        if d.get('beard'):
            c.drawPath(poly((-W, H * .10), (-W * .52, H * .26), (W * .52, H * .26), (W, H * .10), (W, H), (-W, H)), fill(hair)); c.drawRRect(rr(lx - 44, H * .46, lx + 44, H * .80, 12), fill(skin))
        c.restore()
        if k2 == 'steps':
            c.drawPath(poly((-W - 10, -H * .34), (-W - 10, -H - 30), (-W * .4, -H - 30), (-W * .4, -H - 66), (W * .5, -H - 66), (W * .5, -H - 34), (W + 10, -H - 34), (W + 10, -H * .34), (W * .7, -H * .34), (W * .7, -H * .60), (-W * .7, -H * .60), (-W * .7, -H * .34)), fill(hair))
        elif k2 == 'zig':
            c.drawPath(poly((-W - 6, -H * .3), *[(-W - 6 + i * (2 * W + 12) / 8, -H - (84 if i % 2 else 22)) for i in range(9)], (W + 6, -H * .3), (W * .5, -H * .62), (0, -H * .4), (-W * .5, -H * .62)), fill(hair))
        elif k2 == 'flat':
            c.drawPath(poly((-W - 8, -H * .20), (-W - 8, -H - 22), (W + 8, -H - 48), (W + 8, -H * .20), (W * .78, -H * .20), (W * .78, -H * .52), (-W * .78, -H * .60), (-W * .78, -H * .20)), fill(hair))
        else:
            c.drawPath(poly((-W - 8, -H * .06), (-W - 8, -H - 26), (W + 8, -H - 26), (W + 8, -H * .06), (W * .76, -H * .06), (W * .76, -H * .46), (-W * .76, -H * .46), (-W * .76, -H * .06)) if k2 != 'pony' else poly((-W - 8, -H * .06), (-W - 8, -H - 26), (W + 8, -H - 26), (W + 8, -H * .30), (-W * .2, -H * .50)), fill(hair))
        if d.get('silver'):
            for q in (-1, 1):
                c.drawRect(box(q * W * .90 - 17, -H * .52, q * W * .90 + 17, -H * .10), fill('#D8D4DC'))
        for q in (-1, 1):
            x, y = q * W * .46 + lx, -H * .08; c.drawCircle(q * W * .70, H * .36, 21, fill('#F0675C', .55)) if d.get('blush') else 0
            if mood in ('happy', 'laugh', 'sleep') or lid < .15:
                up = -1 if mood in ('happy', 'laugh') else 1; c.drawPath(poly((x - 20, y - up * 8), (x, y + up * 12), (x + 20, y - up * 8), close=False), line(dk, 10))
            else:
                c.drawOval(oval(x, y, 13, (19 if mood == 'oh' else 14) * lid), fill(dk))
            tl = {'sad': -9, 'worry': -11, 'smirk': 7 * q}.get(mood, 0); by = y - (46 if mood in ('oh', 'laugh') else 38); c.drawLine(x - q * 18, by + tl, x + q * 20, by - tl * .5, line(dark(hair, .2), 13 if man else 9, cap=BUTT))
            if d.get('glasses'):
                c.drawRect(box(x - 38, y - 28, x + 38, y + 28), line(d['glasses'], 10))
        if d.get('glasses'):
            c.drawLine(lx - W * .46 + 38, -H * .08, lx + W * .46 - 38, -H * .08, line(d['glasses'], 10))
        c.drawPath(poly((lx - 4, -H * .04), (lx + 30, H * .30), (lx - 16, H * .30)), fill(dark(skin, .24))); mouth(c, mood, talk, t, lx, H * .60, 30, dk, 9, '#9E2B38'); c.restore()
    arms(c, hands, L, draw, pose, held, t, head, -sh + 6); c.restore()


BODIES = dict(animal=animal, tall=tall, block=block)
