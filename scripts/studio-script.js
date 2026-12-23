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

/** The first reason why these shots cannot be filmed for this narration, or ''. */
export function boardProblem(board, narration, template) {
  const shots = board?.shots;
  if (!Array.isArray(shots) || !shots.length) return '还没有分镜';
  const text = spokenWords(narration).map(plain), said = [];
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
    if (set && template?.sets && !template.sets[set]) return `${where}用了模板没有的场景 ${set}`;
    for (const prop of Array.isArray(shot.props) ? shot.props : []) {
      if (template?.props && !template.props[prop?.type]) return `${where}用了模板没有的道具 ${prop?.type}`;
    }
    if (template?.poses) {
      const known = new Set([...Object.keys(template.poses.turns), ...template.poses.faces, ...template.poses.bodies]);
      for (const member of Array.isArray(shot.cast) ? shot.cast : []) {
        if (!board.cast?.[member?.who]) return `${where}的人物 ${member?.who} 没有在 cast 里定义`;
        for (const step of Array.isArray(member.do) ? member.do : []) {
          const strange = String(step?.[1] ?? '').split(/\s+/).find((token) => token && !known.has(token));
          if (strange) return `${where}用了模板没有的动作 ${strange}`;
        }
      }
    }
    said.push(...words);
    if (said.some((word, i) => i >= said.length - words.length && word !== text[i])) return `${where}的旁白和文案对不上`;
  }
  return said.length === text.length ? '' : '分镜没有覆盖全部文案';
}
