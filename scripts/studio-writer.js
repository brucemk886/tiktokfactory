// Writes waiting storyboards and remixes with the AI programs that are signed in on this PC. No paid API is called.
// The cloud hands out the task with its complete prompt and checks what comes back, so this file knows no template.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Codex } from '@openai/codex-sdk';
import { resolveCodexExecutable } from './codex-brain.js';
import { secondListening } from './studio-second-listening.js';

const TIME_LIMIT = 10 * 60 * 1000, POLL = 20 * 1000, CORRECTIONS = 2;
const PAUSE = { limit: 30 * 60 * 1000, login: 10 * 60 * 1000, network: 5 * 60 * 1000 };
const PAUSED = { limit: '额度用完或太忙', login: '登录失效', network: '连不上它的服务器' };
const SYSTEM = 'You are a writing service. Do exactly what the message asks and reply with the one JSON object it describes, without comments or code fences.';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** With a key in the environment a program would bill that key instead of the signed-in subscription. */
function subscriptionEnv(proxy) {
  const keep = new Set(['CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_GIT_BASH_PATH', 'CODEX_HOME', 'CODEX_PATH']);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => keep.has(key.toUpperCase()) || !/^(ANTHROPIC|CLAUDE|OPENAI|CODEX)/i.test(key)));
  return proxy ? { ...env, HTTP_PROXY: proxy, HTTPS_PROXY: proxy } : env;
}

/** The program itself: the factory's PATH does not always hold it, and .cmd files need a shell. */
function claudePath() {
  const { APPDATA = '', USERPROFILE = os.homedir(), PATH = '' } = process.env, name = process.platform === 'win32' ? 'claude.exe' : 'claude';
  return [path.join(USERPROFILE, '.local', 'bin', name), APPDATA && path.join(APPDATA, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', name), ...PATH.split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, name))]
    .find((file) => file && fs.existsSync(file)) || '';
}

function run(command, args, { input = '', cwd, proxy, limit = TIME_LIMIT }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: subscriptionEnv(proxy), windowsHide: true, timeout: limit });
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { err += text; });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal, out, err }));
    child.stdin.on('error', () => {}); // Reported by the exit code.
    child.stdin.end(input);
  });
}

/** Each writer: `check` says why it cannot be used at all, or ''. `write` returns the reply and the tokens it took. */
export const WRITERS = {
  claude: {
    name: 'Claude',
    async check(cwd) {
      const command = claudePath();
      if (!command) return '没有安装';
      const { out } = await run(command, ['auth', 'status'], { cwd, limit: 30000 });
      try { return JSON.parse(out).loggedIn ? '' : '没有登录'; } catch { return '读不到登录状态，请更新 Claude Code'; }
    },
    async write(prompt, cwd, proxy) {
      const { out, err, code, signal } = await run(claudePath(), ['-p', '--output-format', 'json', '--system-prompt', SYSTEM, '--tools', '', '--strict-mcp-config', '--safe-mode', '--no-session-persistence'], { input: prompt, cwd, proxy });
      if (signal) throw new Error('超过 10 分钟没有写完');
      let reply;
      try { reply = JSON.parse(out); } catch { throw new Error((err || out).trim().slice(-200) || `退出码 ${code}`); }
      if (reply.is_error) throw new Error(String(reply.result || reply.subtype));
      const { input_tokens: read = 0, cache_creation_input_tokens: fresh = 0, cache_read_input_tokens: cached = 0, output_tokens: wrote = 0 } = reply.usage || {};
      return { text: reply.result, tokens: { read: read + fresh + cached, wrote } };
    },
  },
  codex: {
    name: 'GPT（Codex）',
    async check() {
      return fs.existsSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'auth.json')) ? '' : '没有登录';
    },
    async write(prompt, cwd, proxy) {
      const command = resolveCodexExecutable(); // The desktop app's program is newer than the one that comes with the SDK.
      const thread = new Codex({ env: subscriptionEnv(proxy), ...(command ? { codexPathOverride: command } : {}) }).startThread({ workingDirectory: cwd, skipGitRepoCheck: true, sandboxMode: 'read-only', approvalPolicy: 'never', networkAccessEnabled: false, webSearchMode: 'disabled' });
      const { finalResponse, usage } = await thread.run(`${SYSTEM} Use no tools.\n\n${prompt}`, { signal: AbortSignal.timeout(TIME_LIMIT) });
      return { text: finalResponse, tokens: { read: usage?.input_tokens || 0, wrote: usage?.output_tokens || 0 } };
    },
  },
};

/** A key of PAUSED when the program itself cannot work now; '' when only this reply went wrong. */
export function pauseReason(message) {
  if (/usage limit|session limit|weekly limit|rate.?limit|hit your .*limit|out of (extra )?(usage|credits)|quota|too many requests|\b429\b|overloaded|\b529\b/i.test(message)) return 'limit';
  if (/not (signed|logged) in|log ?in|sign in|authenticat|unauthori[sz]ed|\b401\b|credential|expired/i.test(message)) return 'login';
  if (/ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|fetch failed|stream disconnected|error sending request|connection (error|refused|reset|failed)|unable to connect|unsupported.?country|\b403\b/i.test(message)) return 'network';
  return '';
}

export function readReply(text) {
  const value = String(text || '');
  try { return JSON.parse(value.slice(value.indexOf('{'), value.lastIndexOf('}') + 1)); } catch { return null; }
}

/** `post(path, body)` talks to the cloud and throws errors with a statusCode. `hear(recording)` returns the timed words that it says. */
export function createStudioWriter({ post, hear, dir, proxy = '', order = Object.keys(WRITERS), writers = WRITERS, log = console.log, clock = Date.now }) {
  const tools = order.filter((id) => writers[id]).map((id) => ({ ...writers[id], id, note: '还没检查', until: 0 }));
  let fresh = true;
  const ready = (tool) => !tool.note;
  const pause = (tool, why, message) => {
    tool.until = clock() + PAUSE[why];
    tool.note = `${PAUSED[why]}，${new Date(tool.until).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 再试`;
    log(`${tool.name} 暂停：${tool.note}（${message.slice(0, 200)}）`);
  };

  /** Looks again at the programs that were not usable. */
  async function refresh() {
    for (const tool of tools) {
      if (ready(tool) || clock() < tool.until) continue;
      tool.note = await tool.check(dir).catch((error) => line(error.message));
      tool.until = tool.note ? clock() + PAUSE.login : 0;
    }
  }

  async function hand(work, body) {
    // Only an answer of the cloud counts: a storyboard must not get lost because the connection dropped.
    for (let attempt = 0; ; attempt += 1) {
      try { await post('/api/worker/studio-writer/finish', { kind: work.kind, id: work.id, ...body }); return ''; } catch (error) {
        if (error.statusCode === 400) return error.message;
        if (error.statusCode && error.statusCode < 500) { log(`《${work.title}》没有交回：${error.message}`); return ''; }
        if (attempt === 4) throw Object.assign(error, { cloud: true }); // The claim runs out and the task is free again.
        await sleep(attempt * 3000);
      }
    }
  }

  /** A text to proofread comes with its recording: a second listening shows where the first one went wrong. */
  async function listenAgain(work) {
    if (!work.listen || !hear) return null;
    const started = clock();
    try {
      const words = await hear(work.listen);
      log(`再听一遍《${work.title}》：${Math.round((clock() - started) / 1000)} 秒，${words.length} 个词`);
      return words.length ? words : null;
    } catch (error) { log(`《${work.title}》没能再听一遍，只按文字校对：${line(error.message)}`); return null; }
  }

  async function write(work) {
    const failed = [], heard = await listenAgain(work);
    const task = heard ? `${work.prompt}\n${secondListening(work.listen, heard)}` : work.prompt;
    for (const tool of tools.filter(ready)) {
      let prompt = task, problem = '';
      try {
        for (let attempt = 0; attempt <= CORRECTIONS; attempt += 1) {
          const started = clock(), { text, tokens } = await tool.write(prompt, dir, proxy), reply = readReply(text);
          log(`${tool.name} 写《${work.title}》第 ${attempt + 1} 稿：${Math.round((clock() - started) / 1000)} 秒，读 ${tokens?.read || 0} / 写 ${tokens?.wrote || 0} tokens`);
          problem = reply ? await hand(work, { writer: tool.name, ...(work.kind === 'board' ? { board: reply } : { items: reply.items, ...(heard ? { heard } : {}) }) }) : '返回的不是 JSON';
          if (!problem) return;
          prompt = `${task}\n\nYour previous reply was rejected: ${problem}\nPrevious reply: ${String(text).slice(0, 60000)}\nReply with the whole corrected JSON object.`;
        }
      } catch (error) {
        if (error.cloud) throw error;
        problem = String(error.message);
        const why = pauseReason(problem);
        if (why) { pause(tool, why, problem); continue; }
      }
      failed.push(`${tool.name}：${line(problem)}`);
    }
    // Nobody tried in earnest: the task waits until a program can work again. Otherwise a person has to look.
    await hand(work, failed.length ? { error: `本机 AI 没有写成。${failed.join('；')}` } : { later: tools.map((tool) => `${tool.name}：${tool.note}`).join('；') });
  }

  /** One round. Returns whether there was work. */
  async function step() {
    await refresh();
    const { work } = await post('/api/worker/studio-writer/claim', { fresh, writers: tools.map((tool) => ({ name: tool.name, ready: ready(tool), note: tool.note })) });
    fresh = false;
    if (work) await write(work);
    return Boolean(work);
  }
  return { step };
}
const line = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 90);

/** Runs beside rendering for as long as the factory program runs. In config.json `studioWriters: []` turns it off,
 * and `studioWriterProxy` is the address of a proxy for the AI programs alone. */
export async function runStudioWriter({ post, hear, workDir, order, proxy }) {
  if (order?.length === 0) return;
  const dir = path.join(workDir, 'studio-writer'); // Empty, so that the programs find no project of ours to read.
  fs.mkdirSync(dir, { recursive: true });
  const writer = createStudioWriter({ post, hear, dir, order, proxy });
  while (true) {
    let busy = false;
    try { busy = await writer.step(); } catch (error) { console.error('本机 AI 写作：', error.message || error); }
    if (!busy) await sleep(POLL);
  }
}
