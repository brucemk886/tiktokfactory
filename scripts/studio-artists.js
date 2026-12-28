// The AI programs that can design and draw a film: they answer in one conversation and can look at pictures.
// When one is used up or signed out, the next one goes on with the same film. To add an AI, add an entry to ARTISTS.
import path from 'node:path';
import { Codex } from '@openai/codex-sdk';
import { resolveCodexExecutable } from './codex-brain.js';
import { WRITERS, pauseReason, subscriptionEnv } from './studio-writer.js';

const TURN = 25 * 60 * 1000;
export const PAUSE = { limit: 30 * 60 * 1000, login: 10 * 60 * 1000, network: 5 * 60 * 1000 };
const PAUSED = { limit: '额度用完或太忙', login: '登录失效', network: '连不上它的服务器' };

/** Each artist: `check` says why it cannot be used, or ''. Then one of two ways to work:
 * `ask(prompt, images, thread, { dir, proxy })` answers one step with { text, thread }, in the conversation `thread` or a new
 * one. `images` are files in `dir`. The factory leads through the film step by step.
 * `make({ folder, proxy })` gets a folder with TASK.md and does the whole film by itself: it returns when plan.json and
 * scenes.py are in the folder. Nothing in there is trusted: the factory checks it like every other reply. */
export const ARTISTS = {
  codex: {
    name: WRITERS.codex.name, check: WRITERS.codex.check,
    async ask(prompt, images, id, { dir, proxy }) {
      const command = resolveCodexExecutable(), codex = new Codex({ env: subscriptionEnv(proxy), ...(command ? { codexPathOverride: command } : {}) });
      const options = { workingDirectory: dir, skipGitRepoCheck: true, sandboxMode: 'read-only', approvalPolicy: 'never', networkAccessEnabled: false, webSearchMode: 'disabled', modelReasoningEffort: 'high' };
      const thread = id ? codex.resumeThread(id, options) : codex.startThread(options);
      const reply = await thread.run([{ type: 'text', text: prompt }, ...images.map((image) => ({ type: 'local_image', path: path.join(dir, image) }))], { signal: AbortSignal.timeout(TURN) });
      return { text: reply.finalResponse, thread: thread.id };
    },
  },
  gemini: {
    // Google allows its own program to be started unattended, but not to be used as a plain model behind another program.
    // So it will get whole films (`make`) instead of single questions. Closed until test films have reached the quality.
    name: 'Gemini（Antigravity）', check: async () => '还在测试，没有开放',
    make: async () => { throw new Error('还在测试，没有开放'); },
  },
};

export function createArtists({ ids = Object.keys(ARTISTS), artists = ARTISTS, proxy = '', dir, log = console.log, clock = Date.now }) {
  const tools = ids.filter((id) => artists[id]).map((id) => ({ ...artists[id], id, note: '还没检查', until: 0 }));
  const notes = () => tools.map((tool) => `${tool.name}：${tool.note}`).join('；') || '没有可用的 AI';

  /** Why no artist can work now, or ''. */
  async function check() {
    for (const tool of tools) {
      if (!tool.note || clock() < tool.until) continue;
      tool.note = await tool.check(dir, proxy).catch((error) => error.message);
      tool.until = tool.note ? clock() + PAUSE.login : 0;
    }
    return tools.some((tool) => !tool.note) ? '' : notes();
  }

  /** What went wrong pauses the artist, or is an error of this film alone. Returns that error, or null. */
  function failed(tool, error) {
    const message = String(error.message || error), why = pauseReason(message);
    if (why) { tool.until = clock() + PAUSE[why]; tool.note = PAUSED[why]; }
    log(`${tool.name}${why ? `暂停（${tool.note}）` : '没有完成这一步'}：${message.slice(0, 200)}`);
    return why ? null : new Error(`${tool.name}：${message}`);
  }

  /** One step of a film. `who` and `thread` name the artist who has it so far; anyone else first gets `story`, everything that
   * was said and drawn. `skip` names artists who already failed at this film. Returns { text, thread, who }, or { make, who }
   * when the next artist wants the whole film. Throws an error with `later` when the film has to wait for an artist. */
  async function ask({ prompt, images = [], who = '', thread = '', story = '', skip = [], folder }) {
    const mine = tools.filter((tool) => !skip.includes(tool.id)).sort((a, b) => (b.id === who) - (a.id === who));
    let last = mine.length ? null : new Error('能用的 AI 都没有画成这条');
    for (const tool of mine) {
      if (tool.note) continue;
      if (tool.make) return { who: tool.id, make: async (dir) => { try { await tool.make({ folder: dir, proxy }); return true; } catch (error) { failed(tool, error); return false; } } };
      const known = tool.id === who && thread, first = known || !story;
      try {
        const reply = await tool.ask(first ? prompt : `${story}\n\n${prompt}`, first ? images : [...new Set(['poses.jpg', ...images])], known ? thread : '', { dir: folder, proxy });
        if (!String(reply.text || '').trim()) throw new Error('没有回答');
        return { text: reply.text, thread: reply.thread || '', who: tool.id };
      } catch (error) { last = failed(tool, error) || last; }
    }
    throw last || Object.assign(new Error(notes()), { later: notes() });
  }
  return { check, ask, name: (id) => artists[id]?.name || '' };
}
