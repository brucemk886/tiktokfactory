// 角色管理: the sets of characters of a template, with what the owner changed: in use or not, name, colours and hair.
// What can be changed is written down in studio-engine/wardrobe.json; studio-engine/wardrobe.py makes it.
import { json } from './http.js';
import wardrobe from '../../studio-engine/wardrobe.json' with { type: 'json' };
import { check, line, q, templateFor, usable } from './studio-library.js';

const MOST = 3; // Sets in use per template.
const COLOR = /^#[0-9A-F]{6}$/;
const known = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Reads the owner's settings once and returns `(template) => sets`, those of the code first. */
export async function looksOf(db, owner) {
  const { results } = await q(db, 'SELECT * FROM psychology_studio_looks WHERE owner_id=?', owner).all();
  const saved = new Map(results.map((row) => [`${row.template} ${row.look}`, row]));
  return (template) => [...(template?.casts || []).map((look) => [look, true]), ...(template?.parked || []).map((look) => [look, false])].map(([look, used]) => {
    const row = saved.get(`${template.id} ${look.id}`);
    return { id: look.id, name: row?.name || look.name, on: row?.state ? row.state === 'on' : used, dress: JSON.parse(row?.dress_json || '{}'), before: row?.before_json ? JSON.parse(row.before_json) : null };
  });
}

/** What the page needs to show and change the sets of one template. */
export const lookSheets = (template) => wardrobe[template] || {};

/** Keeps known fields with valid values that differ from the code. */
function readDress(template, look, input) {
  check(known(input), 'dress 应为 {人物: {字段: 值}}');
  const people = wardrobe[template]?.[look]?.people || [], out = {};
  for (const [who, parts] of Object.entries(input)) {
    const person = people.find((row) => row.id === who);
    check(person && known(parts), `这套角色没有人物 ${line(who, 40)}`);
    for (const [key, given] of Object.entries(parts)) {
      const color = person.colors.find((row) => row.key === key), shape = person.shape?.key === key ? person.shape : null, value = color ? String(given).toUpperCase() : given;
      check(color ? COLOR.test(value) : shape?.options.some(([id]) => id === value), `${person.name}的 ${line(key, 40)} 不能改成 ${line(given, 40)}`);
      if (value !== (color || shape).value) (out[who] ||= {})[key] = value;
    }
  }
  return out;
}

/** Changes one set. `on` with a full template needs `replace`, the set that makes room. */
export async function changeLook(db, owner, templateId, lookId, body) {
  const template = templateFor(templateId);
  check(usable(template), '没有这个模板', 404);
  const looks = (await looksOf(db, owner))(template), look = looks.find((row) => row.id === lookId);
  check(look, '这个模板没有这套角色', 404);
  const next = { ...look }, using = looks.filter((row) => row.on), changed = [next];
  if (body.on !== undefined) {
    check(typeof body.on === 'boolean', 'on 只能是 true 或 false');
    if (!body.on && look.on) check(using.length > 1, '至少要留一套角色', 409);
    if (body.on && !look.on && using.length >= MOST) {
      const out = using.find((row) => row.id === body.replace);
      check(out, `一个模板最多用 ${MOST} 套角色，请选择换下哪一套`, 409);
      changed.push({ ...out, on: false });
    }
    next.on = body.on;
  }
  if (body.name !== undefined) {
    next.name = line(body.name, 20);
    check(next.name, '请填写角色名字');
  }
  if (body.back === true) {
    check(look.before, '没有上一版可以换回', 409);
    Object.assign(next, { dress: look.before, before: look.dress });
  } else if (body.dress !== undefined) {
    const dress = readDress(template.id, look.id, body.dress);
    if (JSON.stringify(dress) !== JSON.stringify(look.dress)) Object.assign(next, { dress, before: look.dress });
  }
  const own = (id) => [...(template.casts || []), ...(template.parked || [])].find((row) => row.id === id).name;
  await db.batch(changed.map((row) => q(db, `INSERT INTO psychology_studio_looks(owner_id,template,look,state,name,dress_json,before_json,updated_at) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(owner_id,template,look) DO UPDATE SET state=excluded.state,name=excluded.name,dress_json=excluded.dress_json,before_json=excluded.before_json,updated_at=excluded.updated_at`,
  owner, template.id, row.id, row.on ? 'on' : 'off', row.name === own(row.id) ? '' : row.name, JSON.stringify(row.dress), row.before ? JSON.stringify(row.before) : '', Date.now())));
  return json({ ok: true, looks: (await looksOf(db, owner))(template) });
}
