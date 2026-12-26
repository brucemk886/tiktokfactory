"""一个模板的多套角色。template.json 的 casts 是列表 [{id, name, cast}]，第一项是默认；脚本顶层的 look 选用哪一套。
parked 是停用的造型：新片子不再选用，已经用过它的片子还能照原样重渲。"""
import json
from pathlib import Path


def _find(film, script):
    template = json.loads((Path(film).parent / 'template.json').read_text(encoding='utf-8'))
    casts = template.get('casts') or [{'id': '', 'cast': {}}]
    want = script.get('look')
    if not want:
        return casts[0]
    for one in casts + template.get('parked', []):
        if one['id'] == want:
            return one
    raise ValueError(f"unknown look {want!r}, use one of {[one['id'] for one in casts]}")


def dress(chosen, script):
    """工厂“角色管理”里改过的颜色和发型：脚本顶层的 dress 是 {人物 id: {字段: 值}}，盖在造型上，也盖在剧本自己写的外形上。"""
    for who, parts in (script.get('dress') or {}).items():
        chosen['cast'][who] = {**chosen['cast'].get(who, {}), **parts}
        if who in (script.get('cast') or {}):
            script['cast'][who] = {**script['cast'][who], **parts}
    return chosen


def pack(film, script):
    """film 是模板 film.py 的 __file__。返回整套造型：cast 是 {人物 id: 外形}，其余字段（world 场景、mirror 左右对调等）由各模板自己解释。"""
    return dress(_find(film, script), script)


def pick(film, script):
    """只要人物外形。脚本里 cast 明确写的外形由各模板再盖上去。"""
    return pack(film, script)['cast']


def recast(look, script, used, keep, alike=''):
    """换了物种或画法的造型（带 world）里，剧本的人物外形只保留 keep 里的几项，发型衣服这类写法在新画法里不适用。
    造型里没有的新角色（爸爸、同事……）从没出场的同伴里借一个外形；alike 是要对得上的那一项（比如高矮）。"""
    base, wanted = look['cast'], script.get('cast') or {}
    out = {k: {**v, **{q: w for q, w in wanted.get(k, {}).items() if q in keep}} for k, v in base.items()}
    free = [k for k in base if k not in used and k not in wanted] or list(base)
    for k in sorted({*wanted, *used} - {*base}):
        mine = {q: w for q, w in wanted.get(k, {}).items() if q in keep}
        fit = [q for q in free if not alike or base[q].get(alike) == wanted.get(k, {}).get(alike, base[q].get(alike))]
        fit = fit or [q for q in base if not alike or base[q].get(alike) == wanted.get(k, {}).get(alike)] or list(base)
        out[k] = {**{q: w for q, w in base[fit[0]].items() if q != 'glasses'}, **mine}      # 眼镜是原来那个角色的标记，不跟着借
        free = [q for q in free if q != fit[0]] or list(base)
    return out
