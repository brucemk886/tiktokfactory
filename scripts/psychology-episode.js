// YouTube long-form episode: a narrated script, not a template variant.
// The narration sets the timing. Used by the Worker (validation, estimate) and the local renderer (real voice lengths).

export const EPISODE_LIMITS = Object.freeze({ minRounds: 5, maxRounds: 10, minSec: 240, maxSec: 540, wordsPerMinute: 150 });
const CHOOSE_SEC = 7;
const GAP = 0.6;
const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const fail = (message) => { throw Object.assign(new Error(message), { statusCode: 400 }); };

/** Clean and check a script. Throws a readable message for the first problem. */
export function normalizeEpisode(input) {
  const say = (value, where, max = 700) => {
    const line = text(value, max + 1);
    if (!line) fail(`${where}缺少旁白`);
    if (line.length > max) fail(`${where}旁白超过 ${max} 字符`);
    if (/[\u4e00-\u9fff]/.test(line)) fail(`${where}旁白应为英文`);
    return line;
  };
  const rounds = Array.isArray(input?.rounds) ? input.rounds : [];
  if (rounds.length < EPISODE_LIMITS.minRounds || rounds.length > EPISODE_LIMITS.maxRounds) fail(`每期需要 ${EPISODE_LIMITS.minRounds}–${EPISODE_LIMITS.maxRounds} 轮`);
  const script = {
    title: text(input.title, 95), description: String(input.description ?? '').trim().slice(0, 3000),
    open: { line: text(input.open?.line, 80), say: say(input.open?.say, '开场') },
    rounds: rounds.map((round, i) => {
      const where = `第 ${i + 1} 轮`;
      const cards = (Array.isArray(round.cards) ? round.cards : []).map((card, k) => {
        const label = text(card.label, 32), imageUrl = String(card.imageUrl || '').trim();
        if (!label) fail(`${where}第 ${k + 1} 张卡片缺少标题`);
        if (!/^(https:\/\/|\/api\/)/.test(imageUrl)) fail(`${where}「${label}」缺少配图`);
        return { label, imageUrl, say: say(card.say, `${where}「${label}」`, 420) };
      });
      if (cards.length < 2 || cards.length > 4) fail(`${where}需要 2–4 张卡片`);
      const prompt = text(round.prompt, 90);
      if (!prompt) fail(`${where}缺少题目`);
      return { prompt, say: say(round.say, where), cards };
    }),
    ending: { line: text(input.ending?.line, 80), say: say(input.ending?.say, '结尾') },
    cta: { line: text(input.cta?.line, 90), say: say(input.cta?.say, '引导语', 300) },
  };
  if (!script.title) fail('缺少视频标题');
  const prompts = script.rounds.map(r => r.prompt.toLowerCase());
  if (new Set(prompts).size !== prompts.length) fail('有重复的题目');
  return script;
}

/** Every narrated line in order, with a stable id. */
export function episodeLines(script) {
  const lines = [{ id: 'open', say: script.open.say }];
  script.rounds.forEach((round, i) => {
    lines.push({ id: `r${i}`, say: round.say });
    round.cards.forEach((card, k) => lines.push({ id: `r${i}c${k}`, say: card.say }));
  });
  lines.push({ id: 'ending', say: script.ending.say }, { id: 'cta', say: script.cta.say });
  return lines;
}

export const estimateSpeech = (say) => Math.max(1.2, say.split(/\s+/).length / EPISODE_LIMITS.wordsPerMinute * 60);

/** Timeline from the narration. `durations` maps line id to seconds; missing ones are estimated. */
export function buildEpisodeStoryboard(script, durations = {}) {
  const beats = [], voice = [];
  let cursor = 0;
  const length = (id, say) => Number(durations[id]) > 0 ? Number(durations[id]) : estimateSpeech(say);
  const push = (beat, id, say, { lead = 0.25, tail = GAP, min = 0 } = {}) => {
    const spoken = id ? length(id, say) : 0;
    const dur = Math.round(Math.max(min, (id ? lead : 0) + spoken + tail) * 100) / 100;
    if (id) voice.push({ id, start: Math.round((cursor + lead) * 100) / 100, dur: spoken });
    beats.push({ ...beat, start: Math.round(cursor * 100) / 100, dur, end: Math.round((cursor + dur) * 100) / 100, index: beats.length });
    cursor += dur;
  };
  const total = script.rounds.length;
  push({ type: 'ep_open', line: script.open.line || script.title, cards: script.rounds.slice(0, 4).map(r => r.cards[0]) }, 'open', script.open.say);
  script.rounds.forEach((round, i) => {
    const base = { round: i + 1, total, prompt: round.prompt, cards: round.cards };
    push({ ...base, type: 'ep_ask' }, `r${i}`, round.say, { tail: 0.2 });
    push({ ...base, type: 'ep_choose', countdown: true }, '', '', { tail: CHOOSE_SEC });
    round.cards.forEach((card, k) => push({ ...base, type: 'ep_card', focus: k }, `r${i}c${k}`, card.say));
  });
  push({ type: 'ep_ending', line: script.ending.line || 'What your picks have in common', cards: script.rounds.map(r => r.cards[0]) }, 'ending', script.ending.say, { tail: 1 });
  push({ type: 'ep_cta', line: script.cta.line }, 'cta', script.cta.say, { tail: 4 });
  return { beats, voice, totalSec: Math.round(cursor * 100) / 100, kind: 'episode' };
}
