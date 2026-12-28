import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { around, check, quota, rules, trespass, work } from './studio-antigravity.js';

function place(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-')), folder = path.join(root, 'film', 'task');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(folder, { recursive: true });
  fs.mkdirSync(path.join(root, 'other (x)'));
  fs.writeFileSync(path.join(root, 'film', 'state.json'), '{}');
  return { root, folder };
}

test('only the task folder is open', (t) => {
  const { root, folder } = place(t), found = around(folder), slashes = (name) => name.replaceAll('\\', '/');
  for (const name of ['other (x)', 'film/state.json']) assert.ok(found.includes(slashes(path.join(root, name))), name);
  assert.ok(!found.some((name) => `${slashes(folder)}/`.startsWith(`${name}/`)), 'no way to the folder is closed');
  const { permissions, useG1Credits } = rules(folder);
  assert.equal(useG1Credits, false);
  assert.deepEqual(permissions.allow, [`read_file(${slashes(folder)})`, `write_file(${slashes(folder)})`]);
  for (const rule of ['command(*)', 'read_url(*)', 'execute_url(*)', 'mcp(*)', `write_file(${slashes(root)}/other (x))`]) assert.ok(permissions.deny.includes(rule), rule);

  const did = (name, parameters) => trespass({ name, parameters }, folder);
  assert.equal(did('view_file', { AbsolutePath: path.join(folder, 'look1-1.jpg') }), '');
  assert.equal(did('view_file', { path: 'TASK.md' }), '');
  assert.equal(did('write_file', { path: path.join(folder, 'plan.json'), content: '/etc/passwd' }), '');
  for (const wrong of ['../state.json', `${folder}2/a`, root]) assert.ok(did('view_file', { path: wrong }), wrong);
  assert.ok(did('run_command', {}));
});

test('its quota', async (t) => {
  const usage = (...groups) => JSON.stringify({ command: { data: { groups } } }), bucket = (window, left, time) => ({ id: `gemini-${window}`, window, remaining_fraction: left, reset_time: time });
  assert.equal(quota(usage({ name: 'Gemini Models', buckets: [bucket('weekly', 0.1), bucket('5h', 0.25)] }, { name: 'Claude and GPT models', description: 'Not Gemini', buckets: [{ window: '5h', remaining_fraction: 0 }] })), '');
  assert.deepEqual(quota(usage({ name: 'Gemini Models', buckets: [bucket('weekly', 0.9, '2027-01-01T00:00:00Z'), bucket('5h', 0.15, '2026-12-28T05:00:00Z')] })), { note: '剩下的额度不够画一条', until: Date.parse('2026-12-28T05:00:00Z') });
  assert.match(quota('please sign in'), /没有登录/);
  assert.equal(await check('/x', '', path.join(place(t).root, 'none.exe')), '没有安装');
  assert.match(await check(os.tmpdir(), '', process.execPath), /临时文件夹/);
});

test('one start', { skip: process.platform === 'win32' && 'the stand-in is a script' }, async (t) => {
  const { root, folder } = place(t), program = path.join(root, 'agy');
  fs.writeFileSync(program, `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2), at = (name) => args[args.indexOf(name) + 1];
const say = (event, data) => fs.writeSync(1, JSON.stringify({ event, [event]: data }) + '\\n');
fs.writeFileSync('seen.json', JSON.stringify({ args, rules: JSON.parse(fs.readFileSync(at('--settings'))), secret: process.env.MY_SECRET || '' }));
say('init', { conversation_id: 'c1' });
const tool = (state, path) => say('step_update', { step_type: 'tool', state, tool_name: 'view_file', tool_info: { parameters: { path } } });
if (at('-p') === 'refused') { tool('ERROR', '../state.json'); say('result', { status: 'SUCCESS', denied_actions: [{ action: 'write_file' }] }); }
else if (at('-p') === 'out') { tool('DONE', '../credentials.json'); setTimeout(() => {}, 60000); }
else if (at('-p') === 'empty') { say('result', { status: 'ERROR', error: 'quota exceeded' }); process.exit(1); }
`, { mode: 0o755 });
  process.env.MY_SECRET = 'x';
  t.after(() => { delete process.env.MY_SECRET; });
  const start = (message, thread) => work({ folder, message, thread, program });
  assert.deepEqual(await start('refused', 'c0'), { thread: 'c1', denied: ['write_file'] });
  const seen = JSON.parse(fs.readFileSync(path.join(folder, 'seen.json'), 'utf8'));
  assert.equal(seen.secret, '');
  assert.deepEqual(seen.args.slice(-2), ['--conversation', 'c0']);
  assert.ok(seen.args.includes('gemini-helium-high'));
  await assert.rejects(start('out'), (error) => error.crossed && /credentials\.json/.test(error.message));
  await assert.rejects(start('empty'), /quota exceeded/);
  await assert.rejects(start('nothing'), /没有结果/);
  assert.deepEqual(fs.readdirSync(path.dirname(folder)).sort(), ['state.json', 'task'], 'the rules are gone');
});
