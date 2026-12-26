// Has every AI program that is signed in on this PC write one storyboard and checks it. Nothing is sent to the factory.
//   node scripts/studio-writer-try.mjs [template] [proxy]
//   node scripts/studio-writer-try.mjs proof [proxy]      # proofreads words that were really misheard
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { boardRules, material } from '../factory-cloud/src/studio-boards.js';
import { readBoard, templateFor } from '../factory-cloud/src/studio-library.js';
import { correct, proofPrompt } from '../factory-cloud/src/studio-proof.js';
import { boardProblem } from './studio-script.js';
import { WRITERS, readReply } from './studio-writer.js';

const [id = 'doll-icons', proxy = ''] = process.argv.slice(2), proof = id === 'proof', template = templateFor(id);
const narration = 'When someone goes quiet after an argument, it is not always punishment. Some people shut down because their body reads conflict as danger. Their heart races, their mind goes blank, and words feel impossible. So do not chase them for an answer. Tell them you are not leaving, and that you can talk in an hour. That one sentence calms the alarm. Silence is not the end of love. Sometimes it is just someone trying to feel safe again.';
const HEARD = "Things people only do when they like you. Sully to break it to you. But if they're not doing at least one of these things, chances are they don't like you. Two, they're low-key stalking your social media. To find out if they're lurking, tap the arrow on the bottom light of this video and go to Instagram Direct. If you laugh a certain way, they start doing it. You still say hi in the hallway. And then, one day, you don't even do that. But U2 never let that happen. There's small details stick with you. them because they care and they want to prove they're really listening.";
const words = HEARD.split(' ').map((text, i) => ({ text, start: i / 2, end: i / 2 + 0.4 }));
const prompt = proof ? proofPrompt({ title: 'Signs', language: 'en' }, words) : `${boardRules(template)}\nNARRATION ${material({ title: 'Why they go quiet', language: 'en', narration })}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-writer-'));
for (const [key, writer] of Object.entries(WRITERS)) {
  const missing = await writer.check(dir);
  if (missing) { console.log(`${writer.name}：${missing}`); continue; }
  const started = Date.now();
  try {
    const { text, tokens } = await writer.write(prompt, dir, proxy), reply = readReply(text), file = path.join(dir, `${key}.json`);
    fs.writeFileSync(file, text);
    let problem = '返回的不是 JSON';
    if (reply && proof) try { const fixed = correct(words, reply.items); problem = ''; console.log(fixed.notes.join('\n')); } catch (error) { problem = error.message; }
    else if (reply) try { problem = boardProblem(readBoard(template, reply), narration, template); } catch (error) { problem = error.message; }
    console.log(`${writer.name}：${problem || '通过检查'}，${Math.round((Date.now() - started) / 1000)} 秒，读 ${tokens.read} / 写 ${tokens.wrote} tokens，${file}`);
  } catch (error) { console.log(`${writer.name}：${error.message}`); }
}
