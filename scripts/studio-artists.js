// The AI programs that can design and draw a film: they answer in one conversation and can look at pictures.
// When one is used up or signed out, the next one goes on with the same film. To add an AI, add an entry to ARTISTS.
import path from 'node:path';
import { Codex } from '@openai/codex-sdk';
import { resolveCodexExecutable } from './codex-brain.js';
import { check as checkAntigravity, work as startAntigravity } from './studio-antigravity.js';
import { WRITERS, pauseReason, subscriptionEnv } from './studio-writer.js';

const GEMINI_OPEN = false; // Until its pictures have been approved.
const TURN = 25 * 60 * 1000;
export const PAUSE = { limit: 30 * 60 * 1000, login: 10 * 60 * 1000, network: 5 * 60 * 1000 };
/** Seconds to wait when the network is gone, before the same step is asked for again in the same conversation. */
const WAITS = [20, 60, 180, 300];
const dropped = (error) => { const message = String(error.message || error), why = pauseReason(message); return !error.crossed && (why === 'network' || (!why && /network|socket|unavailable|\b50[234]\b/i.test(message))); };
const PAUSED = { limit: '额度用完或太忙', login: '登录失效', network: '连不上它的服务器' };

/** Each artist: `check` says why it cannot be used, or ''. Then one of two ways to work:
 * `ask(prompt, images, thread, { dir, proxy, model, effort })` answers one step with { text, thread }, in the conversation `thread` or a new
 * one. `images` are files in `dir`. The factory leads through the film step by step.
 * `make({ folder, message, thread, proxy, model })` reads TASK.md in the folder and writes its files there, and returns { thread,
 * denied }, where `denied` are actions that were refused and ended its work. It
 * runs nothing: the factory runs the drawing program and puts errors and frames into the next TASK.md. Its files are checked
 * like every other reply.
 * `check` may also return { note, until }: the reason, and the time at which it is worth asking again. With `every`, an artist
 * who can work is checked again after that time, before the next film. */
export const ARTISTS = {
  codex: {
    name: WRITERS.codex.name, check: WRITERS.codex.check,
    async ask(prompt, images, id, { dir, proxy, model, effort = 'high' }) {
      const command = resolveCodexExecutable(), codex = new Codex({ env: subscriptionEnv(proxy), ...(command ? { codexPathOverride: command } : {}) });
      const options = { workingDirectory: dir, skipGitRepoCheck: true, sandboxMode: 'read-only', approvalPolicy: 'never', networkAccessEnabled: false, webSearchMode: 'disabled', modelReasoningEffort: effort, ...(model ? { model } : {}) };
      const thread = id ? codex.resumeThread(id, options) : codex.startThread(options);
      const reply = await thread.run([{ type: 'text', text: prompt }, ...images.map((image) => ({ type: 'local_image', path: path.join(dir, image) }))], { signal: AbortSignal.timeout(TURN) });
      return { text: reply.finalResponse, thread: thread.id };
    },
  },
  gemini: {
    // Google allows its own program to be started unattended, but not to be used as a plain model behind another program.
    // So it works on files in a task folder.
    name: 'Gemini（Antigravity）', check: async (dir, proxy) => (GEMINI_OPEN ? checkAntigravity(dir, proxy) : '还在测试，没有开放'),
    make: startAntigravity, every: 5 * 60 * 1000,
  },
};

export function createArtists({ ids = Object.keys(ARTISTS), artists = ARTISTS, proxy = '', options = {}, dir, log = console.log, clock = Date.now, wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)) }) {
  const tools = ids.filter((id) => artists[id]).map((id) => ({ ...artists[id], id, note: '还没检查', until: 0 }));
  const notes = () => tools.map((tool) => `${tool.name}：${tool.note}`).join('；') || '没有可用的 AI';

  /** Why no artist can work now, or ''. */
  async function check() {
    for (const tool of tools) {
      if ((!tool.note && !tool.every) || clock() < tool.until) continue;
      const answer = await tool.check(dir, proxy).catch((error) => error.message), { note, until } = typeof answer === 'string' ? { note: answer } : answer;
      tool.note = note;
      tool.until = note ? until || clock() + PAUSE.login : clock() + (tool.every || 0);
    }
    return tools.some((tool) => !tool.note) ? '' : notes();
  }

  /** Works through a lost connection. `run` gets the conversation that the lost attempt had begun, if any. */
  async function connected(tool, thread, run) {
    for (let again = 0; ; again += 1) {
      try { return await run(thread); } catch (error) {
        if (again >= WAITS.length || !dropped(error)) throw error;
        log(`${tool.name}断网，${WAITS[again]} 秒后重试：${String(error.message).slice(0, 120)}`);
        thread = error.thread || thread;
        await wait(WAITS[again]);
      }
    }
  }

  /** What went wrong pauses the artist, or is an error of this film alone. Returns that error, or null. */
  function failed(tool, error) {
    const message = String(error.message || error), why = error.crossed ? '' : pauseReason(message); // A file name may sound like a reason.
    if (why) { tool.until = clock() + PAUSE[why]; tool.note = PAUSED[why]; }
    log(`${tool.name}${why ? `暂停（${tool.note}）` : '没有完成这一步'}：${message.slice(0, 200)}`);
    return why ? null : new Error(`${tool.name}：${message}`);
  }

  /** One step of a film. `who` and `thread` name the artist who has it so far; anyone else first gets `story`, everything that
   * was said and drawn. `skip` names artists who already failed at this film. Returns { text, thread, who }, or { make, who }
   * when the next artist works on files. Throws an error with `later` when the film has to wait for an artist. */
  async function ask({ prompt, images = [], who = '', thread = '', story = '', skip = [], folder }) {
    const mine = tools.filter((tool) => !skip.includes(tool.id)).sort((a, b) => (b.id === who) - (a.id === who));
    // With one AI that failed already, waiting for a closed or empty one could last for ever: a person has to look.
    let last = skip.length ? Object.assign(new Error('能用的 AI 都没有画成这条'), { alone: true }) : null;
    for (const tool of mine) {
      if (tool.note) continue;
      if (tool.make) return { who: tool.id, make: async (job) => { try { return await connected(tool, job.thread, (thread) => tool.make({ ...job, thread, proxy, ...options[tool.id] })) || {}; } catch (error) { return { out: failed(tool, error) ? 'failed' : 'paused' }; } } };
      const known = tool.id === who && thread, first = known || !story;
      try {
        const reply = await connected(tool, known ? thread : '', (id) => tool.ask(first ? prompt : `${story}\n\n${prompt}`, first ? images : [...new Set(['poses.jpg', ...images])], id, { dir: folder, proxy, ...options[tool.id] }));
        if (!String(reply.text || '').trim()) throw new Error('没有回答');
        return { text: reply.text, thread: reply.thread || '', who: tool.id };
      } catch (error) { last = failed(tool, error) || last; }
    }
    throw last || Object.assign(new Error(notes()), { later: notes() });
  }
  return { check, ask, name: (id) => artists[id]?.name || '' };
}
