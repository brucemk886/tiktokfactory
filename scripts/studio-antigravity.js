// Starts Google's own program Antigravity (agy) once, so that it reads and writes files in one task folder. It gets no commands,
// no network tools and no paid credits, and nothing outside the folder. The rules are for this one start: the settings of the
// computer stay as they are, and agy uses its own sign-in.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32', MINUTES = 40;
// What has to be left to begin a film. Measured: 30 seconds of film took 4.8% of the 5 hours and 0.9% of the week; the longest film is four times that.
const NEEDED = { '5h': 0.25, weekly: 0.06 };
export const MODEL = 'gemini-helium-high';
// The full path: the factory's PATH does not always hold it.
const PROGRAM = path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe');
const slashes = (name) => path.resolve(name).replaceAll('\\', '/');
const inside = (folder, target) => { const way = path.relative(folder.toLowerCase(), target.toLowerCase()); return !way || !(way === '..' || way.startsWith(`..${path.sep}`) || path.isAbsolute(way)); };
const drives = () => (windows ? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => `${letter}:\\`).filter((drive) => fs.existsSync(drive)) : ['/']);

/** Everything outside the folder. In agy a ban wins over a permission and there is no "all but this folder", so on the way down
 * from the root all neighbours are listed. agy ignores the drive letter when it compares, so every drive is looked at. */
export function around(folder) {
  const home = path.resolve(folder), parts = home.slice(path.parse(home).root.length).split(path.sep), found = [];
  parts.forEach((part, depth) => drives().forEach((drive) => {
    const parent = path.join(drive, ...parts.slice(0, depth));
    let names = [];
    try { names = fs.readdirSync(parent); } catch { /* This drive has no such folder. */ }
    found.push(...names.filter((name) => name.toLowerCase() !== part.toLowerCase()).map((name) => slashes(path.join(parent, name))));
  }));
  return found;
}

export function rules(folder) {
  const both = (name) => [`read_file(${name})`, `write_file(${name})`];
  return {
    toolPermission: 'request-review', allowNonWorkspaceAccess: false, useG1Credits: false, trustedWorkspaces: [path.resolve(folder)],
    permissions: { allow: both(slashes(folder)), ask: [], deny: ['command(*)', 'read_url(*)', 'execute_url(*)', 'mcp(*)', ...around(folder).flatMap(both)] },
  };
}

/** The second guard: says what a finished tool did that it must not do, or ''. */
export function trespass({ name = '', parameters }, folder) {
  for (const [key, value] of Object.entries(parameters || {})) {
    if (typeof value !== 'string' || value.length > 1000 || !/path|dir|folder|file|uri|cwd/i.test(key)) continue;
    let target = value;
    if (/^file:/i.test(value)) { try { target = fileURLToPath(value); } catch { return `${name} ${value}`; } }
    if (!inside(path.resolve(folder), path.resolve(folder, target))) return `${name} ${value}`;
  }
  return /command|url|browser|mcp|web|subagent|workflow|schedule|execution|plugin|marketplace|message/i.test(name) && !/command_status/.test(name) ? name : '';
}

/** Without the keys of the factory. */
function plainEnv(proxy) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/KEY|TOKEN|SECRET|PASSW|CREDENTIAL|^(ANTHROPIC|CLAUDE|OPENAI|CODEX|GPT)/i.test(key)));
  return proxy ? { ...env, HTTP_PROXY: proxy, HTTPS_PROXY: proxy } : env;
}

/** One start. Returns { thread, denied }: an action that needs a question counts as refused and ends the work at once, although
 * the status is still SUCCESS. Throws when it could not work, with `crossed` when it left its folder. */
export async function work({ folder, message, thread, proxy, model = MODEL, program = PROGRAM }) {
  // Beside the task folder, and gone afterwards: it holds the names of the folders on this computer.
  const file = `${path.resolve(folder)}-rules.json`;
  fs.writeFileSync(file, JSON.stringify(rules(folder)));
  const args = ['-p', message, '--model', model, '--mode', 'accept-edits', '--settings', file, '--output-format', 'stream-json', '--print-timeout', `${MINUTES}m`, ...(thread ? ['--conversation', thread] : [])];
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(program, args, { cwd: folder, env: plainEnv(proxy), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let rest = '', notice = '', late = false, crossed = '', id = thread || '', result = {};
      const halt = () => { if (windows) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], () => {}); else child.kill('SIGKILL'); };
      const timer = setTimeout(() => { late = true; halt(); }, (MINUTES + 3) * 60000);
      // One event per line: {"event":"step_update","step_update":{…}}
      const take = (line) => {
        let row;
        try { row = JSON.parse(line); } catch { return; }
        const event = row?.[row.event] || {};
        id = event.conversation_id || id;
        if (row.event === 'result') result = event;
        if (row.event !== 'step_update' || event.step_type !== 'tool' || event.state !== 'DONE' || crossed) return;
        crossed = trespass({ name: event.tool_name, ...event.tool_info }, folder);
        if (crossed) halt();
      };
      child.stdout.setEncoding('utf8').on('data', (data) => { const lines = (rest + data).split('\n'); rest = lines.pop(); lines.forEach(take); });
      child.stderr.setEncoding('utf8').on('data', (data) => { notice = (notice + data).slice(-2000); });
      child.on('error', (error) => { clearTimeout(timer); reject(error); });
      child.on('close', (code) => {
        clearTimeout(timer);
        take(rest);
        if (crossed) return reject(Object.assign(new Error(`碰了任务文件夹以外的东西，已停下：${crossed.slice(0, 200)}`), { crossed: true }));
        if (late) return reject(new Error('太久没有完成，已停下'));
        if (code !== 0 || result.status !== 'SUCCESS') return reject(Object.assign(new Error((typeof result.error === 'object' ? JSON.stringify(result.error) : result.error) || notice.trim().slice(-600) || `没有结果，退出码 ${code}`), { thread: id }));
        return resolve({ thread: id, denied: (result.denied_actions || []).map((item) => String(item.action || 'an action')) });
      });
    });
  } finally { fs.rmSync(file, { force: true }); }
}

/** Why there is not enough left for a film, from `agy usage --json`: '' or { note, until }. */
export function quota(text) {
  let buckets;
  try {
    const { groups } = JSON.parse(text).command.data, own = groups.filter((group) => /^gemini/i.test(group.name));
    buckets = (own.length ? own : groups).flatMap((group) => group.buckets);
  } catch { return '读不到额度，可能没有登录'; }
  const empty = buckets.filter((bucket) => bucket.remaining_fraction < (NEEDED[bucket.window] ?? 0.25));
  // Without a readable time the caller asks again after its usual pause.
  return empty.length ? { note: '剩下的额度不够画一条', until: Math.max(...empty.map((bucket) => Date.parse(bucket.reset_time) || 0)) } : '';
}

export async function check(dir, proxy, program = PROGRAM) {
  if (!fs.existsSync(program)) return '没有安装';
  // In a test agy once left a task folder that was in there without asking.
  if (inside(path.resolve(os.tmpdir()), path.resolve(dir))) return '工作目录在系统临时文件夹里，不能用';
  return quota(await new Promise((resolve) => { execFile(program, ['usage', '--json'], { env: plainEnv(proxy), windowsHide: true, timeout: 120000 }, (error, out) => resolve(out)); }));
}
