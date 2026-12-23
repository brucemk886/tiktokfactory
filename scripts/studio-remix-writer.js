// Writes remixes with the AI tools that are signed in on this PC (Claude Code, then Codex). No paid API is called.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Codex } from '@openai/codex-sdk';
import { createCodexSdkModelProvider } from './brain-model-provider.js';
import { resolveCodexExecutable } from './codex-brain.js';
import { REMIX_SCHEMA, parseRemix, remixProblem } from './studio-remix.js';

const TIME_LIMIT = 5 * 60 * 1000;
const NAMES = { claude: 'Claude', codex: 'GPT（Codex）' };

/** The program itself when it is in npm's usual place: the scheduled worker does not always have npm on its PATH. */
function claudePath() {
  const exe = path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
  return process.env.APPDATA && fs.existsSync(exe) ? exe : 'claude';
}

/** Runs a command line AI in an empty folder and without tools. The prompt goes to stdin. */
function runCli(command, args, prompt, cwd) {
  // With a key in the environment the tool would bill that key instead of the signed-in subscription.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC|CLAUDE)/i.test(key)));
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, windowsHide: true, timeout: TIME_LIMIT });
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { out += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { err += text; });
    child.on('error', (error) => reject(new Error(error.code === 'ENOENT' ? '没有安装' : error.message)));
    child.on('close', (code, signal) => { if (code === 0) resolve(out); else reject(new Error(signal ? '超过 5 分钟没有写完' : (err || out).trim().slice(-200) || `退出码 ${code}`)); });
    child.stdin.on('error', () => {}); // Reported by the exit code.
    child.stdin.end(prompt);
  });
}

const WRITERS = {
  claude: (prompt, cwd) => runCli(claudePath(), ['-p', '--output-format', 'text', '--tools', '', '--strict-mcp-config', '--no-session-persistence'], prompt, cwd),
  codex: async (prompt, cwd) => {
    const provider = createCodexSdkModelProvider({ CodexClass: Codex, codexPath: resolveCodexExecutable(), root: cwd });
    return (await provider.run({ prompt, outputSchema: REMIX_SCHEMA, signal: AbortSignal.timeout(TIME_LIMIT) })).finalResponse;
  },
};

/** Tries the writers in order. A reply that breaks the rules gets one correction before the next writer has a turn. */
export async function writeRemix({ spec, dir, config = {}, patch, writers = WRITERS }) {
  const order = (Array.isArray(config.remixWriters) ? config.remixWriters : Object.keys(writers)).filter((name) => writers[name]), failed = [];
  fs.mkdirSync(dir, { recursive: true });
  for (const name of order) {
    let prompt = spec.prompt, problem = '';
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        patch({ percent: 20 + attempt * 30, message: `${NAMES[name] || name} 正在写二创…` });
        const reply = await writers[name](prompt, dir), items = parseRemix(reply);
        problem = items ? remixProblem(spec.source, items, spec.amount) : '返回的不是 JSON';
        if (!problem) return { writer: name, items };
        prompt = `${spec.prompt}\n\nYour previous reply was rejected: ${problem}. Previous reply: ${JSON.stringify(String(reply).slice(0, 20000))}\nReply with the whole corrected JSON object.`;
      }
    } catch (error) { problem = error.message; }
    failed.push(`${NAMES[name] || name}：${problem}`);
  }
  throw new Error(`电脑上的 AI 没有写成。${failed.join('；')}`);
}
