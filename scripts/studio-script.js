// Rules of a studio script that both the factory and the local renderer rely on. Mirrors studio-engine/core/timing.py.

export function plain(word) {
  return String(word).toLowerCase().replace(/\u2019/g, "'").normalize('NFKD').replace(/[^\p{L}\p{N}']/gu, '');
}

export const spokenWords = (text) => String(text || '').split(/\s+/).filter((word) => plain(word));

/** Every "@word" moment in a value, apart from texts that are shown on screen. */
const LITERAL = new Set(['say', 'phrases', 'text', 'name', 'sub', 'label', 'lines', 'sign', 'clock', 'time']);
function moments(value, out = []) {
  if (Array.isArray(value)) value.forEach((item) => moments(item, out));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([key, item]) => { if (!LITERAL.has(key)) moments(item, out); });
  else if (typeof value === 'string') {
    const match = value.match(/^@(.+?)(?:#(\d+))?([+-]\d+(?:\.\d+)?)?$/);
    if (match) out.push({ raw: value, word: plain(match[1]), nth: Number(match[2] || 1) });
  }
  return out;
}

const isColor = (value) => value === undefined || value === null || value === '' || /^#[0-9a-f]{6}$/i.test(value);

/** Checks for templates whose shots hold `actors` and `items` (paper theatre, dolls). */
function theatreProblem(shot, template) {
  const places = new Set(Object.keys(template.places).flatMap((key) => key.split('/').map((name) => name.trim())));
  const list = (value) => (Array.isArray(value) ? value : []);
  if (template.sets && shot.set !== undefined && !Object.hasOwn(template.sets, shot.set)) return `用了模板没有的场景 ${shot.set}`;
  for (const actor of list(shot.actors)) {
    if (!actor?.id) return '有角色没写 id';
    if (!places.has(actor.place)) return `用了模板没有的位置 ${actor.place}`;
    for (const step of [actor, ...list(actor.do)]) {
      if (step !== actor && step?.at === undefined) return `的角色 ${actor.id} 有动作没写时间 at`;
      if (step.eyes !== undefined && !template.eyes.includes(step.eyes)) return `用了模板没有的表情 ${step.eyes}`;
      if (step.arms !== undefined && !template.arms.includes(step.arms)) return `用了模板没有的手势 ${step.arms}`;
      if (step.move && template.moves && !Object.hasOwn(template.moves, step.move)) return `用了模板没有的动作 ${step.move}`;
      if (step.go !== undefined && !places.has(step.go)) return `用了模板没有的位置 ${step.go}`;
    }
  }
  for (const item of list(shot.items)) {
    if (!Object.hasOwn(template.icons, item?.icon)) return `用了模板没有的图标 ${item?.icon}`;
    if (item.at === undefined) return `的图标 ${item.icon} 没写时间 at`;
    if (!isColor(item.color)) return `的颜色 ${item.color} 应写成 #RRGGBB`;
  }
  if (list(shot.items).filter((item) => item.icon !== 'yarn').length > 5) return '的图标超过 5 张';
  if (shot.phrases !== undefined && spokenWords(list(shot.phrases).join(' ')).map(plain).join(' ') !== spokenWords(shot.say).map(plain).join(' ')) return '的字幕断句 phrases 和旁白对不上';
  return '';
}

/** Checks for templates whose shots hold `actors`, `symbols` and ground `props` (silhouettes). */
function silhouetteProblem(shot, template) {
  const places = new Set(Object.keys(template.places).flatMap((key) => key.split('/').map((name) => name.trim())));
  const list = (value) => (Array.isArray(value) ? value : []), known = (table, name) => !name || (Array.isArray(table) ? table.includes(name) : Object.hasOwn(table, name));
  for (const actor of list(shot.actors)) {
    if (!actor?.id) return '有人物没写 id';
    if (!known([...places], actor.place)) return `用了模板没有的位置 ${actor.place}`;
    for (const step of [actor, ...list(actor.do)]) {
      if (step !== actor && step?.at === undefined) return `的人物 ${actor.id} 有动作没写时间 at`;
      if (!known(template.moves, step.move)) return `用了模板没有的动作 ${step.move}`;
      if (!known(template.tools, step.tool)) return `用了模板没有的手持物 ${step.tool}`;
      if (!known(template.fx, step.fx)) return `用了模板没有的效果 ${step.fx}`;
    }
  }
  for (const symbol of list(shot.symbols)) if (!symbol?.icon || !known(template.icons, symbol.icon)) return `用了模板没有的暗影 ${symbol?.icon}`;
  for (const prop of list(shot.props)) if (!prop?.kind || !known(template.props, prop.kind)) return `用了模板没有的道具 ${prop?.kind}`;
  return '';
}

/** Checks for templates whose shots have a `world`, posed `actors` and free `props` (emotion atlas). */
function atlasProblem(shot, template) {
  const list = (value) => (Array.isArray(value) ? value : []), known = (names, value) => value === undefined || names.includes(value);
  if (!known(template.worlds, shot.world)) return `用了模板没有的背景 ${shot.world}`;
  for (const [index, item] of [...list(shot.actors), ...list(shot.props)].entries()) {
    const actor = index < list(shot.actors).length;
    if (actor && !item?.id) return '有人物没写 id';
    if (!actor && !Object.hasOwn(template.props, item?.kind)) return `用了模板没有的道具 ${item?.kind}`;
    if (!known(template.looks, item.look) && actor) return `用了模板没有的人物 ${item.look}`;
    if (!known(template.looks, item.rider)) return `用了模板没有的人物 ${item.rider}`;
    if (item.icon && !template.icons.includes(item.icon)) return `用了模板没有的图标 ${item.icon}`;
    for (const step of [item, ...list(item.do)]) {
      if (step !== item && step?.at === undefined) return `的${actor ? `人物 ${item.id}` : `道具 ${item.kind}`} 有动作没写时间 at`;
      if (!known(template.poses, step.pose)) return `用了模板没有的动作 ${step.pose}`;
      if (!known(template.faces, step.face)) return `用了模板没有的表情 ${step.face}`;
    }
  }
  return '';
}

/** Checks for templates whose shots list people (`who`) and props (`kind`) together in `show`, from back to front. */
function showProblem(shot, template, board) {
  const list = (value) => (Array.isArray(value) ? value : []), known = (names, value) => value === undefined || !names || names.includes(value);
  const people = template.who || [...template.people, ...Object.keys(board.cast || {})], kinds = template.kinds || template.props;
  if (template.sets && !template.sets.includes(shot.set?.name)) return `用了模板没有的场景 ${shot.set?.name}`;
  if (!known(template.worlds, shot.world)) return `用了模板没有的背景 ${shot.world}`;
  for (const item of list(shot.show)) {
    const prop = item?.kind, name = prop ? `道具 ${prop}` : `人物 ${item?.who}`;
    if (prop ? !Object.hasOwn(kinds, prop) : !people.includes(item?.who)) return `用了模板没有的${name}`;
    const missing = prop && list(template.needs?.[prop]).find((key) => item[key] === undefined);
    if (missing) return `的${name} 没写 ${missing}`;
    // Slot machines and thought clouds hold people of their own.
    const inside = prop && list(item.who).map((who) => (Array.isArray(who) ? who[0] : who)).find((who) => !people.includes(who));
    if (inside) return `的${name} 里用了没有的人物 ${inside}`;
    for (const step of [item, ...list(item.do)]) {
      if (step !== item && step?.at === undefined) return `的${name} 有动作没写时间 at`;
      if (!prop && !known(template.poses, step.pose)) return `用了模板没有的动作 ${step.pose}`;
      if (!prop && !known(template.faces, step.face)) return `用了模板没有的表情 ${step.face}`;
      if (!prop && !known(template.moods, step.mood)) return `用了模板没有的表情 ${step.mood}`;
      if (!prop && step.hold && !known(template.holds || template.hold, step.hold)) return `用了模板没有的手持物 ${step.hold}`;
      if (prop && !known(template.hues, step.hue)) return `用了模板没有的颜色 ${step.hue}`;
      if (prop && step.icon !== undefined && !known(prop === 'sign' ? template.signs : template.icons, step.icon)) return `用了模板没有的图案 ${step.icon}`;
    }
  }
  if (template.kinds && shot.lines !== undefined && spokenWords(list(shot.lines).join(' ').replaceAll('|', ' ')).map(plain).join(' ') !== spokenWords(shot.say).map(plain).join(' ')) return '的字幕 lines 和旁白对不上';
  return '';
}

/** The values that the description of a sign lists for a parameter: "form：sine | jagged | flat". */
const listed = (about, key) => (about.match(new RegExp(`${key}：([^；。]*\\|[^；。]*)`))?.[1] || '').split('|').map((part) => part.trim().split(' ')[0]).filter(Boolean);

/** Checks for templates whose shots hold drawn `signs` with parameters and posed `people` (neon lines). */
function signProblem(shot, template) {
  const list = (value) => (Array.isArray(value) ? value : []);
  if (![undefined, 'field', 'floor', 'none'].includes(shot.back)) return `用了模板没有的背景 ${shot.back}`;
  for (const item of [...list(shot.signs), ...list(shot.people)]) {
    const person = list(shot.people).includes(item), sign = !person && Object.hasOwn(template.signs, item?.kind) && template.signs[item.kind];
    if (!person && !sign) return `用了模板没有的元素 ${item?.kind}`;
    const name = person ? '人物' : `元素 ${item.kind}`;
    for (const step of [item, ...list(item.do)]) {
      if (step !== item && step?.at === undefined) return `的${name} 有动作没写时间 at`;
      for (const key of ['role', 'hot', 'hue', 'hero']) if (step[key] !== undefined && !Object.hasOwn(template.roles, step[key])) return `的${name} 用了模板没有的颜色 ${step[key]}`;
      for (const key of ['pose', 'heropose']) if (step[key] && !template.poses.includes(step[key])) return `用了模板没有的动作 ${step[key]}`;
      if (person && !['', undefined, 'heart', 'knot', 'alarm'].includes(step.core)) return `的人物胸口用了模板没有的 ${step.core}`;
      for (const [key, usual] of Object.entries(sign?.params || {})) {
        const names = typeof usual === 'string' && step[key] !== undefined ? listed(sign.about, key) : [];
        if (names.length && !names.includes(step[key])) return `的${name} 用了没有的 ${key} ${step[key]}`;
      }
    }
  }
  return '';
}

/** Checks for templates whose shots hold posed `people` with free `things` (white figures) or a `scene` with `props` (level list). */
function figureProblem(shot, template) {
  const list = (value) => (Array.isArray(value) ? value : []), known = (names, value) => value === undefined || !names || names.includes(value);
  const kinds = template.things || template.props, items = list(template.things ? shot.things : shot.props);
  if (template.scenes && !Object.hasOwn(template.scenes, shot.scene)) return `用了模板没有的场景 ${shot.scene}`;
  for (const item of [...list(shot.people), ...items]) {
    const prop = items.includes(item) ? item?.kind : '', name = items.includes(item) ? `道具 ${prop}` : `人物 ${item?.id}`;
    if (items.includes(item) ? !Object.hasOwn(kinds, prop) : !item?.id) return prop === '' ? '有人物没写 id' : `用了模板没有的${name}`;
    for (const step of [item, ...list(item.do)]) {
      if (step !== item && step?.at === undefined) return `的${name} 有动作没写时间 at`;
      if (!prop && !known(template.poses, step.pose)) return `用了模板没有的动作 ${step.pose}`;
      if (!prop && !known(template.moods, step.mood)) return `用了模板没有的表情 ${step.mood}`;
      const icon = prop && [step.name, step.mark, ...list(step.icons)].find((value) => value && !template.icons.includes(value));
      if (icon) return `用了模板没有的图标 ${icon}`;
      const views = prop ? listed(kinds[prop].about, 'view') : [];
      if (views.length && !known(views, step.view)) return `的${name} 用了没有的 view ${step.view}`;
    }
  }
  if (shot.count && !(shot.count.label && Number.isFinite(shot.count.n))) return '的编号 count 要写 label 和 n';
  if (shot.level && !(Number.isInteger(shot.level.n) && shot.level.name)) return '的 level 要写 n 和 name';
  if (shot.level?.icon && !template.icons.includes(shot.level.icon)) return `用了模板没有的图标 ${shot.level.icon}`;
  return '';
}

/** The fixed headline, and scenes that need a level to have begun (level list). */
function levelProblem(board) {
  const lines = board.headline;
  if (!Array.isArray(lines) || !lines.length || lines.length > 2 || lines.some((text) => typeof text !== 'string' || !text.trim() || text.length > 28)) return '缺少固定大标题 headline：1 到 2 行，每行不超过 28 个字符';
  const early = board.shots.findIndex((shot, i) => ['level', 'board'].includes(shot?.scene) && !board.shots.slice(0, i + 1).some((one) => one?.level));
  return early < 0 ? '' : `第 ${early + 1} 个镜头用了 ${board.shots[early].scene} 场景，但还没有进入任何一级（level）`;
}

/** Checks for stick-figure shots: a prop needs its parameters, and the people it belongs to. */
function propProblem(shot, template) {
  const list = (value) => (Array.isArray(value) ? value : []), cast = list(shot.cast), props = list(shot.props), has = (type) => props.some((prop) => prop?.type === type);
  for (const item of [...cast, ...props]) if (['thought', 'story'].includes(item?.in) && !has(item.in)) return `的 ${item.who || item.type} 写了 in:'${item.in}'，但没有 ${item.in} 道具`;
  for (const prop of props) {
    const missing = list(template.needs[prop?.type]).find((key) => prop[key] === undefined);
    if (missing) return `的道具 ${prop.type} 没写 ${missing}`;
    if (['dots', 'bigcross'].includes(prop.type) && !has('thought')) return `的道具 ${prop.type} 要和 thought 一起用`;
    if (prop.type === 'crown' && !shot.shadow) return '的道具 crown 要和 shadow 一起用';
    for (const who of [prop.who, prop.from, prop.to, ...list(prop.between)].filter((name) => name !== undefined)) {
      const member = cast.find((one) => one?.who === who);
      if (!member) return `的道具 ${prop.type} 用了不在这个镜头里的人物 ${who}`;
      if (['thought', 'story'].includes(member.in) && prop.type !== 'phone') return `的道具 ${prop.type} 不能给想法或动态里的人物 ${who}`;
    }
  }
  return '';
}

/** The check that fits a template, by what its shots are made of. */
const checkFor = (template) => (template?.shot?.show ? showProblem : template?.things || template?.scenes ? figureProblem : template?.roles && template.signs ? signProblem : template?.arms ? theatreProblem : template?.moves ? silhouetteProblem : template?.worlds ? atlasProblem : null);

/** The first reason why these shots cannot be filmed for this narration, or ''. */
export function boardProblem(board, narration, template) {
  const shots = board?.shots;
  if (!Array.isArray(shots) || !shots.length) return '还没有分镜';
  if (!isColor(board.ink)) return '剪影颜色应写成 #RRGGBB';
  if (!isColor(board.accent)) return '强调色应写成 #RRGGBB';
  if (template?.options?.headline) {
    const flaw = levelProblem(board);
    if (flaw) return flaw;
  }
  if (template?.hair) {
    for (const [who, look] of Object.entries(board.cast || {})) {
      if (look?.hair !== undefined && !template.hair.includes(look.hair)) return `人物 ${who} 用了模板没有的发型 ${look.hair}`;
      if (look?.top !== undefined && !template.tops.includes(look.top)) return `人物 ${who} 用了模板没有的上衣 ${look.top}`;
      if (![look?.hairColor, look?.skin, look?.color, look?.under].every(isColor)) return `人物 ${who} 的颜色应写成 #RRGGBB`;
    }
  }
  if (template?.arms) {
    const colors = [board.accent, ...Object.values(board.cast || {}).flatMap((who) => [who?.color, who?.knit])];
    if (!colors.every(isColor)) return '角色颜色应写成 #RRGGBB';
  }
  // The sets of characters dress these people and their small doubles; anyone else needs an entry in the storyboard's own cast.
  const dressed = new Set([...Object.keys(template?.casts?.[0]?.cast || {}), ...(template?.doubles || [])]);
  const special = checkFor(template), text = spokenWords(narration).map(plain), said = [];
  for (const [index, shot] of shots.entries()) {
    const where = `第 ${index + 1} 个镜头`;
    if (!shot || typeof shot !== 'object' || Array.isArray(shot)) return `${where}格式无效`;
    const words = spokenWords(shot.say).map(plain);
    if (!words.length) return `${where}没有旁白`;
    for (const at of moments(shot)) {
      if (at.word === 'start' || at.word === 'end') continue;
      if (words.filter((word) => word === at.word).length < at.nth) return `${where}用到的时间点 ${at.raw} 不在这一句旁白里`;
    }
    const set = shot.set?.name;
    if (!special && set && template?.sets && !template.sets[set]) return `${where}用了模板没有的场景 ${set}`;
    for (const prop of Array.isArray(shot.props) ? shot.props : []) {
      if (!special && template?.props && !template.props[prop?.type]) return `${where}用了模板没有的道具 ${prop?.type}`;
    }
    const flaw = special ? special(shot, template, board) : '';
    if (flaw) return where + flaw;
    if (template?.poses && !special) {
      const known = new Set([...Object.keys(template.poses.turns), ...template.poses.faces, ...template.poses.bodies]);
      for (const member of Array.isArray(shot.cast) ? shot.cast : []) {
        if (!board.cast?.[member?.who] && !dressed.has(member?.who)) return `${where}的人物 ${member?.who} 没有在 cast 里定义`;
        for (const step of Array.isArray(member.do) ? member.do : []) {
          const strange = String(step?.[1] ?? '').split(/\s+/).find((token) => token && !known.has(token));
          if (strange) return `${where}用了模板没有的动作 ${strange}`;
        }
      }
      const wrong = template.needs ? propProblem(shot, template) : '';
      if (wrong) return where + wrong;
    }
    said.push(...words);
    if (said.some((word, i) => i >= said.length - words.length && word !== text[i])) return `${where}的旁白和文案对不上`;
  }
  return said.length === text.length ? '' : '分镜没有覆盖全部文案';
}
