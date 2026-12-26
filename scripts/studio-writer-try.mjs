// Has every AI program that is signed in on this PC write one storyboard and checks it. Nothing is sent to the factory.
//   node scripts/studio-writer-try.mjs [template] [proxy]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { boardRules, material } from '../factory-cloud/src/studio-boards.js';
import { readBoard, templateFor } from '../factory-cloud/src/studio-library.js';
import { boardProblem } from './studio-script.js';
import { WRITERS, readReply } from './studio-writer.js';

const [id = 'doll-icons', proxy = ''] = process.argv.slice(2), template = templateFor(id);
const narration = 'When someone goes quiet after an argument, it is not always punishment. Some people shut down because their body reads conflict as danger. Their heart races, their mind goes blank, and words feel impossible. So do not chase them for an answer. Tell them you are not leaving, and that you can talk in an hour. That one sentence calms the alarm. Silence is not the end of love. Sometimes it is just someone trying to feel safe again.';
const prompt = `${boardRules(template)}\nNARRATION ${material({ title: 'Why they go quiet', language: 'en', narration })}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-writer-'));
for (const [key, writer] of Object.entries(WRITERS)) {
  const missing = await writer.check(dir);
  if (missing) { console.log(`${writer.name}：${missing}`); continue; }
  const started = Date.now();
  try {
    const { text, tokens } = await writer.write(prompt, dir, proxy), reply = readReply(text), file = path.join(dir, `${key}.json`);
    fs.writeFileSync(file, text);
    let problem = '返回的不是 JSON';
    if (reply) try { problem = boardProblem(readBoard(template, reply), narration, template); } catch (error) { problem = error.message; }
    console.log(`${writer.name}：${problem || '通过检查'}，${Math.round((Date.now() - started) / 1000)} 秒，读 ${tokens.read} / 写 ${tokens.wrote} tokens，${file}`);
  } catch (error) { console.log(`${writer.name}：${error.message}`); }
}
