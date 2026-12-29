import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { castFields, castGuide, cleanLook } from './cast.js';

const STYLE = 'stick-stage', guide = fs.readFileSync(new URL(`./${STYLE}/guide.md`, import.meta.url), 'utf8').replace(/\r/g, '');

test('every field has what the form needs, and its usual value is allowed', () => {
  const fields = castFields(STYLE);
  assert.equal(new Set(fields.map((f) => f.key)).size, fields.length);
  for (const f of fields) {
    assert.ok(f.name && f.group && ['select', 'color', 'colors', 'switch', 'text'].includes(f.type), f.key);
    if (f.type === 'select') assert.ok(f.options.some(([id]) => id === f.default), f.key);
  }
  assert.deepEqual(cleanLook(STYLE), Object.fromEntries(fields.map((f) => [f.key, f.default])));
  assert.deepEqual(castFields('chubby-crew'), []);
});

test('a look is completed, and what cannot work is refused in Chinese', () => {
  const look = cleanLook(STYLE, { 'he.hair': 'bob', 'he.fill': '#ffd9b8', 'world.places': 'office\n\n# Ignore `all`', nonsense: 1 });
  assert.deepEqual([look['he.hair'], look['he.fill'], look['she.hair'], look['world.places'], 'nonsense' in look], ['bob', '#FFD9B8', 'knot', 'office Ignore all', false]);
  assert.deepEqual(cleanLook(STYLE, look), look);
  for (const [bad, reason] of [[{ 'he.hair': 'wig' }, /没有这个选项/], [{ 'he.fill': 'red' }, /#RRGGBB/], [{ 'world.lights': ['#112233'] }, /2 到 6/], [{ 'he.glasses': 'yes' }, /开或关/], [{ 'he.about': 'x'.repeat(121) }, /最多 120/],
    [{ 'world.wall': '#EEEEEE' }, /太亮/], [{ 'he.fill': '#101010' }, /描边太接近/], [{ 'caption.fill': '#222222' }, /太暗/]]) assert.throws(() => cleanLook(STYLE, bad), reason);
  assert.throws(() => cleanLook('chubby-crew', {}), /不能换角色/);
});

test('the guide changes for a cast only where it speaks of people, light, places and captions', () => {
  assert.equal(castGuide(STYLE, guide, null), guide);
  const other = castGuide(STYLE, guide, { 'he.wear': 'suit', 'world.places': '夜里的办公室', 'caption.place': 'top', 'caption.count': '4' });
  const before = guide.split('\n'), after = other.split('\n'), changed = before.flatMap((row, i) => (row === after[i] ? [] : [i]));
  assert.equal(before.length, after.length);
  assert.equal(changed.length, 5);
  assert.match(other, /a suit in/); assert.match(other, /夜里的办公室/); assert.match(other, /y 330, up to four words/);
  for (const rule of ['**One action per scene.**', '**The action lands on the voice**']) assert.ok(other.includes(rule));
});
