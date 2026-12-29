// Casts: other people, colours, places and captions for a style, filled in by the owner on the website. How a film is timed and
// how things move is the same for every cast. The fields of a style are in its cast.json; a style without that file has only its
// usual cast. A field that is added there appears in the form, is checked here and reaches the toolkit in common.look.
// Used by the website and by the PC, so there is no file access here.
import stage from './stick-stage/cast.json' with { type: 'json' };

const CASTS = { 'stick-stage': stage };
const HEX = /^#[0-9a-f]{6}$/i;

/** The fields of the form: { key, name, group, type, default } and, depending on the type, options, min, max and hint. Types: select, color, colors, switch, text. */
export const castFields = (style) => CASTS[style]?.fields || [];

const light = (color) => [[1, .3], [3, .59], [5, .11]].reduce((sum, [at, share]) => sum + parseInt(color.slice(at, at + 2), 16) / 255 * share, 0);
const spread = (a, b) => Math.max(...[1, 3, 5].map((at) => Math.abs(parseInt(a.slice(at, at + 2), 16) - parseInt(b.slice(at, at + 2), 16)))) / 255;

/** A whole look: what is missing gets its usual value, unknown keys are dropped. Throws an Error in Chinese for the owner. */
export function cleanLook(style, look = {}) {
  const fields = castFields(style), out = {};
  if (!fields.length) throw new Error('这款画风还不能换角色');
  if (!look || typeof look !== 'object' || Array.isArray(look)) throw new Error('角色内容不对，请刷新页面再试');
  for (const field of fields) {
    const value = look[field.key], label = `${field.group}的“${field.name}”`;
    if (value === undefined || value === null || value === '') { out[field.key] = field.default; continue; }
    if (field.type === 'select') {
      if (!field.options.some(([id]) => id === String(value))) throw new Error(`${label}没有这个选项`);
      out[field.key] = String(value);
    } else if (field.type === 'switch') {
      if (typeof value !== 'boolean') throw new Error(`${label}只能是开或关`);
      out[field.key] = value;
    } else if (field.type === 'color') {
      if (!HEX.test(value)) throw new Error(`${label}要写成 #RRGGBB 这样的颜色`);
      out[field.key] = value.toUpperCase();
    } else if (field.type === 'colors') {
      if (!Array.isArray(value) || value.length < field.min || value.length > field.max || !value.every((color) => HEX.test(color))) throw new Error(`${label}要选 ${field.min} 到 ${field.max} 个颜色`);
      out[field.key] = value.map((color) => color.toUpperCase());
    } else {
      const text = String(value).replace(/[\s`#<>{}]+/g, ' ').trim();
      if (text.length > field.max) throw new Error(`${label}最多 ${field.max} 个字`);
      out[field.key] = text;
    }
  }
  if (light(out['world.wall']) > .3) throw new Error('背景颜色太亮，这款画风要用深色背景');
  if (light(out['world.floor']) > .4) throw new Error('地面颜色太亮，请选深一点的');
  for (const who of ['he', 'she']) {
    const name = who === 'he' ? '角色一' : '角色二', fill = out[`${who}.fill`];
    if (spread(fill, out['world.ink']) < .3) throw new Error(`${name}的身体颜色和人物描边太接近，看不清轮廓`);
    if (Math.max(spread(fill, out['world.wall']), spread(out['world.ink'], out['world.wall'])) < .3) throw new Error(`${name}和背景颜色太接近，人物会看不见`);
  }
  if (light(out['caption.fill']) < .55) throw new Error('字幕文字颜色太暗，在深色画面上看不清');
  if (!out['caption.plate'] && light(out['caption.mark']) < .3) throw new Error('正在说的词颜色太暗，请选亮一点的，或者打开底色');
  return out;
}

const HAIR = { swoosh: 'a swoosh of hair', knot: 'a knot of hair', side: 'short parted hair', bob: 'a bob', ponytail: 'a ponytail', long: 'long hair', curls: 'curls', bald: 'no hair' };
const WEAR = { plain: '', dress: 'a dress', suit: 'a suit', shirt: 'a T-shirt' }, EXTRA = { none: '', ribbon: 'a ribbon on the head', scarf: 'a scarf', tie: 'a tie', cap: 'a cap' };

function person(look, who) {
  const get = (key) => look[`${who}.${key}`];
  const parts = [HAIR[get('hair')], WEAR[get('wear')] && `${WEAR[get('wear')]} in ${get('wearFill')}`, EXTRA[get('extra')] && `${EXTRA[get('extra')]} in ${get('accent')}`, get('glasses') && 'round glasses'].filter(Boolean);
  return `\`${who === 'he' ? 'boy' : 'girl'}\` draws a person in ${get('fill')} with ${parts.join(', ')}${get('about') ? ` (the owner's words: "${get('about')}")` : ''}`;
}

/** The guide of a style for a cast: the lines about people, light, places and captions are replaced, the rules stay word for word. Without a look, the guide as it is. */
export function castGuide(style, guide, look) {
  if (!look) return guide;
  const full = cleanLook(style, look), high = full['caption.place'] === 'top', count = Number(full['caption.count']);
  const lines = [
    ['A dark theatre: ', 'A dark stage: stick people with big round heads, short thick limbs and clear outlines, lit from above, with their reflection on a shiny floor. Everything that is not a person is a coloured prop, and one glow fills the room. This account has its own two people, colours, places and captions. They are described here and hold for the whole film; the example at the end was drawn for another account, so take its quality and never its colours, places or things.'],
    ['- **The picture is dark at its edges', `- **The picture is dark at its edges and bright in the middle.** This replaces the rule about bright backgrounds. Every scene has one large glow (\`room\`) in a colour of this account: ${full['world.lights'].join(', ')}, or a shade of one of them. No other light, also not in \`lamp\` and \`halo\`. Neighbouring scenes have glows of clearly different colours. Leave out \`wall\` and \`top\` of \`room\` and the colours of \`floor\`: they are already those of this account. Never plain black: something lit fills at least half of the picture.`],
    ['- **The people are white', `- **The people are always the same two**: ${person(full, 'he')}; ${person(full, 'she')}. The program draws their hair, clothes and colours, so never draw these yourself and never write that they look different. Say "they" for both where you do not know better. So the rule about changing the main person means here: change who acts, the place and the light. Extra people are the same two again; \`fill\` makes somebody grey who is left out or a shadow, otherwise leave \`fill\` and \`glasses\` out.`],
    ['- **Every scene is a place', `- **Every scene is a place on this stage**, made of two to four props.${full['world.places'] ? ` The world of this account, in the owner's words: "${full['world.places']}". Take the places from there and invent more that belong to the same world.` : ' For example a night window, a street in the rain, a couch in front of a screen, a door, a scale.'} Not a person on an empty floor.`],
    ['- The captions are ', `- The captions are capital letters at y ${high ? 330 : 1580}, ${count === 1 ? 'one word' : count === 2 ? 'two words' : 'up to four words'} at a time. Keep y ${high ? '230 to 430' : '1480 to 1680'} free of props, and of bright things in general: bright letters on a bright body cannot be read, and a program measures it. ${high ? 'So heads, raised hands and what they hold stay below y 460; in a close-up too, where the factory lets the picture fade to black from y 560 up. Things for the background such as `garland` and `window` belong lower too.' : 'In a close-up the light ends above the captions: the factory lets the picture fade to black from y 1400 down, so the face, the hands and what they hold belong above that line.'}`],
  ];
  const rows = guide.split('\n');
  for (const [start, line] of lines) {
    const at = rows.findIndex((row) => row.startsWith(start));
    if (at < 0) throw new Error(`the guide of ${style} has no line that starts with "${start}"`);
    rows[at] = line;
  }
  return rows.join('\n');
}
