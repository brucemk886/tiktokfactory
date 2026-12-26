"""Prepares 角色管理: what can be changed on every character, and pictures from which a browser shows a change at once.

    python wardrobe.py            # all templates
    python wardrobe.py doll-icons

Run it after a character or a template with characters was changed. It writes
    wardrobe.json                                   {template: {look: {people: [...]}}}, read by the factory and by its page
    ../public/studio-looks/<template>-<look>.webp   the picture tiles
    ../public/studio-looks/<template>-<look>-1.webp to -3.webp   scenes of the template's sample film
A template without an entry in TEMPLATES gets the scenes; its characters can be switched and renamed, but not recoloured.

How the page draws a colour: people are drawn with plain fills, and every shade is mixed from the chosen colour, so a pixel depends
on that colour in a straight line. A person is drawn once as it is, and per field once with black and once with white. The difference
is how strongly the field shows in each pixel. A field that shows nowhere is not offered; one that is not linear is reported.
"""
import importlib
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
TILE = (180, 270)          # width and height of one tile
HEX = re.compile(r'#[0-9A-Fa-f]{6}$')
COLORS = {'skin': '皮肤', 'hairColor': '头发', 'color': '上衣', 'top': '上衣', 'under': '下装', 'legs': '下装', 'pants': '裤子', 'skirt': '裙子', 'ink': '颜色',
          'trim': '点缀', 'band': '发箍', 'belly': '肚皮', 'bow': '蝴蝶结', 'tie': '领带', 'inner': '里衣', 'spot': '斑点', 'iris': '眼睛', 'eyes': '眼睛', 'shoes': '鞋',
          'scarf': '围巾', 'hatColor': '帽子', 'tip': '头顶', 'screen': '屏幕', 'flower': '花', 'glasses': '眼镜', 'brow': '眉毛'}
SHAPES = {'bob': '波波头', 'long': '长发', 'bun': '丸子头', 'buns': '双丸子', 'pony': '马尾', 'swept': '侧分', 'curly': '卷发', 'spiky': '刺头', 'short': '短发', 'wavy': '大波浪',
          'afro': '爆炸头', 'braids': '辫子', 'quiff': '飞机头', 'part': '中分', 'waves': '大波浪', 'thick': '浓密短发', 'puffs': '双球', 'side': '侧分', 'crop': '碎短发',
          'steps': '阶梯头', 'zig': '锯齿头', 'flat': '平头', 'mop': '蓬松短发', 'mohawk': '莫西干', 'fade': '寸头', 'beard': '光头胡子', 'wrap': '头巾', 'wisps': '三根毛', 'tuft': '一撮毛',
          'curl': '卷毛', 'old': '两侧白发', 'cap': '帽子', 'flow': '长发', 'cloud': '云朵头', 'swoop': '斜刘海', 'scribble': '乱发', 'curls': '小卷', 'bulb': '灯泡', 'flower': '花朵',
          'clock': '闹钟', 'heart': '爱心', 'spikes': '尖刺', 'horn': '独角', 'horns': '犄角', 'sprout': '小芽', 'ears': '耳朵', 'leaf': '叶子', 'bow': '蝴蝶结', 'stalks': '触角', 'grey': '白发', '': '没有'}
DATING_HAIR = ['bob', 'long', 'bun', 'pony', 'wavy', 'braids', 'swept', 'short', 'curly', 'spiky', 'quiff', 'afro']


def dating(who):
    return {'set': {'name': 'plain', 'color': '#FFD9E3', 'pattern': 'dots'}, 'show': [{'who': who, 'x': 540}]}


# people: names; shot: a shot with one person; crop: left, top, right, bottom; shape: field and label of the choice of hair or head;
# labels: other words for a colour; shapes: the choices when they are more than what the look itself uses.
TEMPLATES = {
    'stickman-story': dict(people={'boy': '男主', 'girl': '女主', 'guy': '另一个男生', 'pal1': '朋友 1', 'pal2': '朋友 2'},
                           shot=lambda who: {'set': {'name': 'void'}, 'zoom': 1.5, 'push': 0, 'cast': [{'who': who, 'x': 0}]}, crop=(240, 520, 840, 1420),
                           shape={'things': ('head', '头部'), 'gummy': ('head', '头顶'), 'chalk': ('hair', '发型')},
                           labels={'things': {'color': '头部'}, 'gummy': {'color': '身体'}, 'chalk': {'color': '线条'}}),
    'doll-icons': dict(people={'a': '主角 1', 'b': '主角 2', 'g1': '路人 1', 'g2': '路人 2', 'expert': '专家'}, shot=lambda who: {'phrases': ['HELLO'], 'actors': [{'id': who, 'place': 'solo'}]},
                       crop=(230, 780, 850, 1710), shape={'mint': ('top', '头顶')}, shapes={'mint': ['', 'tuft', 'leaf']}, labels={'*': {'color': '身体'}}),
    'red-silhouette': dict(people={'me': '主角', 'b': '对方'}, shot=lambda who: {'actors': [{'id': who}]}, crop=(280, 740, 800, 1520)),
    'emotion-atlas': dict(people={'you': '主角', 'nova': '诺娃', 'finn': '芬恩', 'mei': '小美', 'omar': '奥马', 'rosa': '罗莎', 'gus': '老爷爷', 'lia': '莉亚'},
                          shot=lambda who: {'world': 'teal', 'caption': False, 'actors': [{'look': who, 'y': 1290}]}, crop=(240, 560, 840, 1460),
                          shape={'classic': ('hair', '发型'), 'marker': ('hair', '发型'), 'puffs': ('top', '头顶')},
                          labels={'puffs': {'color': '身体', 'band': '肚子'}, 'critters': {'color': '毛色', 'band': '肚皮'}}),
    'dating-you': dict(people={'you': '女主', 'adrian': '年长男生', 'jay': '活泼男生', 'mia': '女生朋友', 'leo': '男生朋友'}, shot=dating, crop=(200, 500, 880, 1520),
                       shape={'classic': ('hair', '发型'), 'city': ('hair', '发型'), 'paper': ('hair', '发型')}, shapes={'classic': DATING_HAIR, 'city': DATING_HAIR}, skip={'town': ('hairColor',)}),
    'color-personality': dict(people={'vera': '女主', 'leo': '男生', 'ana': '女生', 'omar': '年长男生', 'kai': '年轻男生'}, shot=lambda who: {'world': 'blue', 'show': [{'who': who}]}, crop=(140, 380, 940, 1580),
                              shape={'classic': ('style', '发型'), 'monster': ('top', '头顶'), 'giant': ('style', '发型')},
                              shapes={'classic': ['waves', 'long', 'bob', 'pony', 'bun', 'braids', 'puffs', 'side', 'crop', 'thick', 'afro', 'quiff']},
                              labels={'classic': {'hair': '头发'}, 'giant': {'hair': '头发'}, 'monster': {'color': '毛色'}, 'fruit': {'color': '果皮'}}),
}


# Moments of the sample films that show the characters well, as shares of the length.
SCENES = {'stickman-story': (.02, .33, .89), 'doll-icons': (.09, .33, .81), 'red-silhouette': (.17, .73, .41), 'emotion-atlas': (.33, .65, .17), 'neon-lines': (.09, .81, .73),
          'dating-you': (.89, .33, .41), 'color-personality': (.33, .41, .02)}


def scenes(job):
    from core import fast_skia
    fast_skia.use()
    import skia
    from PIL import Image

    from core.timing import align
    template, look, folder = job
    home = HERE / 'templates' / template.replace('-', '_')
    script, words = (json.loads((home / f'{name}.json').read_text('utf-8')) for name in ('sample', 'sample.words'))
    script['look'], length = look, words[-1]['end'] + .6
    made = importlib.import_module(f'templates.{home.name}.film').Film(script, align(script['shots'], words), length, '9:16')
    for i, share in enumerate(SCENES.get(template, (.1, .4, .8)), 1):
        image = Image.fromarray(made.at(share * length).toarray(colorType=skia.kRGBA_8888_ColorType)[..., :3])
        image.resize((432, 768), Image.LANCZOS).save(Path(folder) / f'{template}-{look}-{i}.webp', quality=82, method=4)


def film(template, look, who, dress):
    """One person of a look, before the first word is spoken."""
    script = {'schema': 'studio-script/1', 'template': template, 'look': look, 'shots': [{'say': 'Hello', **TEMPLATES[template]['shot'](who)}], 'dress': {who: dress} if dress else {}}
    return importlib.import_module(f'templates.{template.replace("-", "_")}.film').Film(script, [{'text': 'Hello', 'start': 5.0, 'end': 5.4}], 6.0, '9:16')


def draw(template, look, who, dress):
    import skia
    left, top, right, bottom = TEMPLATES[template]['crop']
    surface = skia.Surface(*TILE)
    scale = max(TILE[0] / (right - left), TILE[1] / (bottom - top))
    canvas = surface.getCanvas()
    canvas.translate(TILE[0] / 2, TILE[1])
    canvas.scale(scale, scale)
    canvas.translate(-(left + right) / 2, -bottom)
    canvas.drawImage(film(template, look, who, dress).at(2.0), 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    return surface.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[..., :3].astype(np.int16)


def wearing(template, look, who):
    """What a person of a look wears, with the values that the template fills in."""
    made = film(template, look, who, {})
    if template == 'stickman-story':
        return made.shots[0].cast[0].look
    if template == 'emotion-atlas':
        from templates.emotion_atlas import kid
        return made.pack['cast'].get(who) or dict(zip(kid.FIELDS, kid.LOOKS[who]))
    if template == 'color-personality':
        return made.folk[who] if made.world else dict(zip(importlib.import_module('templates.color_personality.persona').FIELDS, made.looks[who]))
    return {**({'skin': '#FFE4D2'} if template == 'dating-you' else {}), **made.cast.get(who, {})}


def person(job):
    """Fields and tiles of one person: per shape a picture and one tile per colour."""
    from core import fast_skia
    fast_skia.use()
    template, look, who, shapes = job
    rules, worn = TEMPLATES[template], wearing(template, look, who)
    labels = {**COLORS, **rules.get('labels', {}).get('*', {}), **rules.get('labels', {}).get(look, {})}
    key = rules.get('shape', {}).get(look, ('', ''))[0]
    colors = [k for k, v in worn.items() if k in labels and isinstance(v, str) and HEX.match(v) and k not in rules.get('skip', {}).get(look, ())]
    choices = list(dict.fromkeys([worn[key], *shapes])) if key in worn else [None]
    tiles, off = {}, 0
    for shape in choices:
        own = {} if shape is None else {key: shape}
        tiles[shape, None] = draw(template, look, who, own)
        for field in colors:
            tiles[shape, field] = draw(template, look, who, {**own, field: '#FFFFFF'}) - draw(template, look, who, {**own, field: '#000000'})
    if len(choices) > 1:            # Shapes that look the same are one choice.
        kept = []
        for shape in choices:
            if all(np.abs(tiles[shape, None] - tiles[k, None]).max() > 24 for k in kept):
                kept.append(shape)
        choices = kept
    colors = [f for f in colors if max(tiles[s, f].max() for s in choices) > 40 and max((tiles[s, f].max(-1) > 40).sum() for s in choices) > 12]
    tried = {f: c for f, c in zip(colors, ['#2F62B5', '#A23A4B', '#D99A2B', '#3F7F5F', '#F2F2F2', '#40304F', '#7FD0F5', '#E8705F'])}
    guess = tiles[choices[-1], None].astype(float)
    for f, c in tried.items():
        guess += np.clip(tiles[choices[-1], f], 0, 255) / 255 * (np.array([int(c[i:i + 2], 16) - int(worn[f][i:i + 2], 16) for i in (1, 3, 5)]))
    true = draw(template, look, who, {**({} if choices[-1] is None else {key: choices[-1]}), **tried})
    off = float(np.percentile(np.abs(np.clip(guess, 0, 255) - true).max(-1), 99.5))
    info = {'id': who, 'name': rules['people'][who], 'colors': [{'key': f, 'label': labels[f], 'value': worn[f].upper()} for f in colors]}
    if len(choices) > 1:
        info['shape'] = {'key': key, 'label': rules['shape'][look][1], 'value': worn[key], 'options': [[s, SHAPES[s]] for s in choices]}
    return template, look, info, [np.clip(tiles[s, f], 0, 255).astype(np.uint8) for s in choices for f in (None, *colors)], off


def main():
    from PIL import Image
    found = {json.loads(f.read_text('utf-8'))['id'] for f in (HERE / 'templates').glob('*/template.json') if (f.parent / 'sample.words.json').exists()}
    wanted, out = sys.argv[1:] or sorted(found), HERE / 'wardrobe.json'
    made = json.loads(out.read_text('utf-8')) if out.exists() else {}
    folder = HERE.parent / 'public' / 'studio-looks'
    folder.mkdir(exist_ok=True)
    jobs, shows = [], []
    for template in wanted:
        data = json.loads((HERE / 'templates' / template.replace('-', '_') / 'template.json').read_text('utf-8'))
        looks = [*data.get('casts', []), *data.get('parked', [])]
        shows += [(template, look['id'], str(folder)) for look in looks]
        if template not in TEMPLATES:
            continue
        rules, made[template] = TEMPLATES[template], {}
        for look in looks:
            key = rules.get('shape', {}).get(look['id'], ('', ''))[0]
            shapes = rules.get('shapes', {}).get(look['id']) or [v[key] for v in look['cast'].values() if key in v]
            if template == 'emotion-atlas' and look['id'] == 'classic':
                shapes = ['mop', 'puffs', 'mohawk', 'bob', 'fade', 'long', 'beard', 'wrap']
            jobs += [(template, look['id'], who, shapes) for who in rules['people']]
    sheets = {}
    with ProcessPoolExecutor() as pool:
        pictures = pool.map(scenes, shows)
        for template, look, info, tiles, off in pool.map(person, jobs):
            made[template].setdefault(look, {'people': []})['people'].append(info)
            sheet = sheets.setdefault((template, look), [])
            info['tile'] = len(sheet)
            sheet += tiles
            if off > 14:
                print(f'not linear: {template} {look} {info["id"]}: {off:.0f}/255')
        list(pictures)
    across, (w, h) = 20, TILE
    for (template, look), tiles in sheets.items():
        image = np.zeros(((len(tiles) + across - 1) // across * h, across * w, 3), np.uint8)
        for i, tile in enumerate(tiles):
            image[i // across * h:i // across * h + h, i % across * w:i % across * w + w] = tile
        file = folder / f'{template}-{look}.webp'
        Image.fromarray(image).save(file, quality=86, method=4)
        print(f'{file.name}: {len(tiles)} tiles, {file.stat().st_size // 1024} KB')
    out.write_text(json.dumps(made, ensure_ascii=False, indent=1) + '\n', 'utf-8')


if __name__ == '__main__':
    main()
