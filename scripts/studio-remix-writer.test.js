import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copiedShare, remixPrompt } from './studio-remix.js';
import { writeRemix } from './studio-remix-writer.js';

const source = 'He lost you the day you stopped begging him to stay. You did not shout and you did not cry. You simply went quiet.';
const good = 'Nobody noticed the moment her heart closed. There was no fight that night. She folded the laundry, smiled, and never waited up again.';
const reply = (narration) => '```json\n' + JSON.stringify({ items: [{ title: 'T', narration, caption: '' }] }) + '\n```';

test('a writer that fails hands over to the next one, and a copied text is corrected once', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'remix-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const spec = { source, amount: 1, prompt: remixPrompt({ title: 'x', narration: source, depth: 'same', amount: 1 }) }, asked = [], patch = () => {};
  const writers = { claude: async () => { throw new Error('not signed in'); }, codex: async (prompt) => { asked.push(prompt); return reply(asked.length === 1 ? source : good); } };
  assert.deepEqual(await writeRemix({ spec, dir, patch, writers }), { writer: 'codex', items: [{ title: 'T', narration: good, caption: '' }] });
  assert.match(asked[1], /was rejected: .*太像/);
  await assert.rejects(writeRemix({ spec, dir, patch, writers, config: { remixWriters: ['claude'] } }), /Claude：not signed in/);
  assert.equal(copiedShare(source, source), 1);
  assert.equal(copiedShare(source, good), 0);
});
