"""大头火柴小人：脸、发型、围巾，身体是白色细线。描边由 sticker() 统一加。"""
import math

import skia

from ..scene_kit import box, dark, fill, light, line, mix, oval, poly, pose_at, rr, smooth, solve

from . import styles

INK = '#1B1622'
BONE = '#F4F1EA'
BODY = dict(torso=158, neck=10, headr=112, uarm=92, farm=86, thigh=112, shin=104, shw=24, hipw=15, foot=14)
# 皮肤、头发颜色、发型、围巾颜色（空字符串就不戴）
LOOKS = {
    'you': ('#FFD3B0', '#E2632F', 'mop', '#F6B93B'), 'nova': ('#C98A5E', '#2C2230', 'puffs', '#5AC8B0'), 'finn': ('#FFE0C4', '#F2C14E', 'mohawk', '#6C7BE8'),
    'mei': ('#FFDCC0', '#2A2438', 'bob', '#EF6F8E'), 'omar': ('#A9704A', '#241C24', 'fade', '#F28C38'), 'rosa': ('#F2BC94', '#7A3B2E', 'long', '#9B6BE0'),
    'gus': ('#FFD9BD', '#C9CDD6', 'beard', '#4E9FE0'), 'lia': ('#8F5B3C', '#3A2530', 'wrap', '#F2C14E'),
}
NAMES = list(LOOKS)
BASE = dict(LOOKS)
FIELDS = ('skin', 'hairColor', 'hair', 'scarf')
_K = {}


def _filter(sigma, color):
    if (sigma, color) not in _K:
        r, g, b = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
        m = [0, 0, 0, 0, r, 0, 0, 0, 0, g, 0, 0, 0, 0, b, 0, 0, 0, 14, -.45]
        p = skia.Paint()
        p.setImageFilter(skia.ImageFilters.ColorFilter(skia.ColorFilters.Matrix(m), skia.ImageFilters.Blur(sigma, sigma)))
        _K[(sigma, color)] = p
    return _K[(sigma, color)]


def sticker(c, bounds, paint, black=4.2, white=7.4):
    """贴纸描边：外圈白、内圈黑，再画本体。"""
    if styles.bare():                                            # 白底上不需要白边
        paint(c)
        return
    r = skia.PictureRecorder()
    paint(r.beginRecording(bounds))
    pic = r.finishRecordingAsPicture()
    if white:
        c.saveLayer(bounds, _filter(white, '#FFFFFF')); c.drawPicture(pic); c.restore()
    if black:
        c.saveLayer(bounds, _filter(black, INK)); c.drawPicture(pic); c.restore()
    c.drawPicture(pic)


def head(c, look, face, t, gray=0.0, blink=1.0, gaze=(0, 0)):
    """头中心在原点，半径约 112。"""
    if styles.bare():
        styles.head(c, look, face, t, gray, blink, gaze)
        return
    skin, hair, style, _ = LOOKS[look]
    skin, hair = mix(skin, '#B9B9C2', gray), mix(hair, '#77777F', gray)
    k = line(INK, 6)
    if style == 'long':
        p = skia.Path().moveTo(-104, -40).cubicTo(-150, 60, -140, 130, -118, 160).lineTo(118, 160).cubicTo(140, 130, 150, 60, 104, -40).close(); c.drawPath(p, fill(hair)); c.drawPath(p, k)
    if style == 'puffs':
        for s in (-1, 1):
            c.drawCircle(s * 100, -84, 50, fill(hair)); c.drawCircle(s * 100, -84, 50, k)
    if style == 'bob':
        p = skia.Path().addRRect(rr(-130, -110, 130, 78, 90)); c.drawPath(p, fill(hair)); c.drawPath(p, k)
    for s in (-1, 1):
        c.drawOval(oval(s * 112, 12, 19, 25), fill(skin)); c.drawOval(oval(s * 112, 12, 19, 25), k)
    face_ = skia.Path().moveTo(-112, -6).cubicTo(-112, -74, -66, -116, 0, -116).cubicTo(66, -116, 112, -74, 112, -6).cubicTo(112, 62, 70, 110, 0, 110).cubicTo(-70, 110, -112, 62, -112, -6).close()
    c.drawPath(face_, fill(skin)); c.save(); c.clipPath(face_, doAntiAlias=True)
    c.drawOval(oval(-14, -22, 128, 118), fill(light(skin, .22), .55))
    if style == 'beard':
        c.drawPath(skia.Path().moveTo(-130, 6).cubicTo(-70, 26, -60, 34, -40, 28).cubicTo(-16, 18, 16, 18, 40, 28).cubicTo(60, 34, 70, 26, 130, 6).lineTo(130, 140).lineTo(-130, 140).close(), fill(hair))
    c.restore(); c.drawPath(face_, k)
    top = {'mop': skia.Path().moveTo(-116, -8).cubicTo(-140, -90, -70, -150, 6, -138).cubicTo(70, -160, 140, -90, 116, -14).cubicTo(104, -48, 84, -62, 66, -70).cubicTo(46, -44, 16, -44, 2, -66).cubicTo(-20, -36, -56, -38, -66, -58).cubicTo(-92, -46, -108, -30, -116, -8).close(),
           'puffs': skia.Path().moveTo(-108, -30).cubicTo(-100, -130, 100, -130, 108, -30).cubicTo(60, -78, -60, -78, -108, -30).close(),
           'mohawk': skia.Path().moveTo(-38, -98).lineTo(-46, -150).lineTo(-16, -126).lineTo(0, -172).lineTo(20, -128).lineTo(50, -152).lineTo(40, -98).quadTo(0, -112, -38, -98).close(),
           'bob': skia.Path().moveTo(-116, 4).cubicTo(-124, -130, 124, -130, 116, 4).lineTo(104, -40).lineTo(-104, -40).close(),
           'fade': skia.Path().moveTo(-98, -58).lineTo(-92, -128).cubicTo(-40, -150, 40, -150, 92, -128).lineTo(98, -58).cubicTo(50, -80, -50, -80, -98, -58).close(),
           'long': skia.Path().moveTo(-114, -2).cubicTo(-120, -134, 120, -134, 114, -2).cubicTo(96, -66, 40, -78, 12, -92).cubicTo(-20, -70, -90, -60, -114, -2).close(),
           'beard': skia.Path().moveTo(-114, -14).cubicTo(-122, -96, -80, -116, -70, -100).cubicTo(-84, -70, -96, -50, -114, -14).close(),
           'wrap': skia.Path().moveTo(-114, -22).cubicTo(-120, -140, 120, -140, 114, -22).cubicTo(60, -70, -60, -70, -114, -22).close()}[style]
    h = mix(LOOKS[look][3], '#8A8A92', gray) if style == 'wrap' else hair
    c.drawPath(top, fill(h)); pen = line(INK, 6); pen.setStrokeJoin(skia.Paint.kRound_Join); c.drawPath(top, pen)
    if style == 'beard':
        p = skia.Path().addPath(top); c.save(); c.scale(-1, 1); c.drawPath(top, fill(h)); c.drawPath(top, pen); c.restore()
    if style == 'wrap':
        c.drawCircle(0, -132, 34, fill(h)); c.drawCircle(0, -132, 34, k)
        for y in (-104, -80):
            c.drawPath(skia.Path().moveTo(-84, y + 28).quadTo(0, y - 14, 84, y + 28), line(INK, 4, .6))
    if look == 'you' and not gray:
        for s in (-1, 1):
            for dx, dy in ((-9, 0), (4, 7), (10, -4)):
                c.drawCircle(s * 66 + dx, 38 + dy, 3.4, fill('#C9753F', .75))
    _face(c, face, t, blink, gaze, gray, style == 'beard')


def _face(c, f, t, blink, gaze, gray, beard):
    gx, gy = gaze
    big = f == 'wow'
    for s in (-1, 1):
        x, y = s * 42, -8
        c.drawOval(oval(s * 74, 40, 19, 11), fill('#FF7C7C', .42 * (1 - gray)))
        if f in ('happy', 'laugh', 'sing'):
            c.drawPath(skia.Path().moveTo(x - 22, y + 6).quadTo(x, y - 24, x + 22, y + 6), line(INK, 8))
        elif f == 'sleep':
            c.drawPath(skia.Path().moveTo(x - 22, y).quadTo(x, y + 18, x + 22, y), line(INK, 8))
        else:
            rx, ry = (35, 41) if big else (27, 33)
            ry = max(4, ry * blink)
            c.drawOval(oval(x, y, rx, ry), fill('#FFFFFF')); c.drawOval(oval(x, y, rx, ry), line(INK, 5))
            if blink > .4:
                r = 13 if big else 15
                px, py = x + gx * 11 + s * -2, y + gy * 12
                c.drawCircle(px, py, r, fill(INK)); c.drawCircle(px + 5, py - 6, 5, fill('#FFFFFF'))
        up = {'wow': -62, 'sad': -50, 'worry': -52, 'smug': -46}.get(f, -50)
        tilt = {'sad': -11, 'worry': -11, 'mad': 14}.get(f, 0)
        c.drawPath(skia.Path().moveTo(x - 20, up + s * tilt).quadTo(x, up - 9, x + 20, up - s * tilt), line(INK, 7))
    c.drawPath(skia.Path().moveTo(-6, 26).quadTo(2, 34, 9, 27), line(INK, 5, .8))
    m = 58
    if f == 'wow':
        c.drawOval(oval(0, m + 8, 17, 24), fill(INK)); c.drawOval(oval(0, m + 20, 10, 9), fill('#E4576B'))
    elif f in ('happy', 'laugh'):
        p = skia.Path().moveTo(-34, m - 8).quadTo(0, m + 2, 34, m - 8).quadTo(26, m + 34, 0, m + 34).quadTo(-26, m + 34, -34, m - 8).close()
        c.drawPath(p, fill(INK)); c.drawOval(oval(0, m + 22, 14, 8), fill('#E4576B'))
    elif f == 'sing':
        r = 15 + 9 * math.sin(t * 13) * math.sin(t * 4.3)
        c.drawOval(oval(0, m + 8, 21, r + 5), fill(INK)); c.drawOval(oval(0, m + 8 + r * .5, 12, r * .4), fill('#E4576B'))
    elif f == 'mad':                                 # 吼人
        r = 20 + 6 * math.sin(t * 15); q = rr(-28, m - 6, 28, m + 2 + r, 13); c.drawRRect(q, fill(INK)); c.drawRRect(rr(-20, m - 4, 20, m + 5, 4), fill('#FFFFFF'))
    elif f in ('sad',):
        c.drawPath(skia.Path().moveTo(-24, m + 16).quadTo(0, m - 8, 24, m + 16), line(INK, 8))
    elif f == 'worry':
        c.drawPath(smooth([(-26 + i * 13, m + 6 + (6 if i % 2 else -4)) for i in range(5)]), line(INK, 7))
    elif f == 'flat':
        c.drawLine(-20, m + 4, 20, m + 4, line(INK, 8))
    elif f == 'smug':
        c.drawPath(skia.Path().moveTo(-20, m + 6).quadTo(8, m + 14, 26, m - 8), line(INK, 8))
    else:
        c.drawPath(skia.Path().moveTo(-24, m - 4).quadTo(0, m + 20, 24, m - 4), line(INK, 8))


def kid(c, pose, look='you', face='calm', t=0.0, turn=1, gray=0.0, blink=1.0, gaze=(0, 0), outline=True, hold=None):
    """原点在脚下，高约 620。hold 是手里拿的东西 (c, 关节)。"""
    if styles.bare():
        return styles.body(c, pose, look, face, t, turn, gray, blink, gaze, hold)
    j = solve(pose, BODY)
    scarf = mix(LOOKS[look][3], '#8A8A92', gray)
    bone = mix(BONE, '#A9A9B2', gray)

    def draw(c):
        c.save(); c.scale(turn, 1)
        def limb(*pts):
            p = skia.Path().moveTo(*pts[0])
            for q in pts[1:]:
                p.lineTo(*q)
            c.drawPath(p, line(INK, 26)); c.drawPath(p, line(bone, 15))
        def hand(p):
            c.drawCircle(*p, 17, fill(INK)); c.drawCircle(*p, 12.5, fill(mix(LOOKS[look][0], '#B9B9C2', gray)))
        limb(j['shL'], j['elL'], j['haL']); hand(j['haL'])
        for s in 'LR':
            f = j['ft' + s]
            limb(j['hp' + s], j['kn' + s], f)
            c.drawRRect(rr(f[0] - 17, f[1] - 14, f[0] + 36, f[1] + 14, 13), fill(INK)); c.drawRRect(rr(f[0] - 12, f[1] - 9, f[0] + 31, f[1] + 9, 9), fill(scarf))
        limb(j['chest'], j['hip'])
        high = j['haR'][1] < j['chest'][1] - 20 or j['elR'][1] < j['chest'][1] - 20
        if high and not hold:
            limb(j['shR'], j['elR'], j['haR'])
        c.save(); c.translate(*j['neck'])
        w = 7 * math.sin(t * 2.6)
        tail = skia.Path().moveTo(8, -4).lineTo(40, 0).lineTo(46 + w, 82).lineTo(12 + w, 86).close()
        c.drawPath(tail, line(INK, 9)); c.drawPath(tail, fill(scarf)); c.drawLine(14 + w * .8, 62, 44 + w * .8, 58, line('#FFFFFF', 6, .7))
        c.drawRRect(rr(-48, -20, 48, 18, 18), line(INK, 9)); c.drawRRect(rr(-48, -20, 48, 18, 18), fill(scarf)); c.restore()
        c.save(); c.translate(*j['head']); c.rotate(j['tilt']); c.scale(1, 1)
        if turn < 0:
            c.scale(-1, 1); head(c, look, face, t, gray, blink, gaze)
        else:
            head(c, look, face, t, gray, blink, gaze)
        c.restore()
        if hold:
            hold(c, j)
        if not high or hold:
            limb(j['shR'], j['elR'], j['haR'])
        hand(j['haR'])
        c.restore()
    if outline:
        sticker(c, skia.Rect(-330, -760, 330, 60), draw, 0, 5.5)
    else:
        draw(c)
    return j
