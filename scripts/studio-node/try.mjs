// Draws a short film with a finished folder, without the factory: node try.mjs D:\StudioNode [film.mp4]
// A small local server plays the factory, so nothing is claimed or uploaded.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = path.resolve(process.argv[2]), film = path.resolve(process.argv[3] || 'studio-node-try.mp4');
const version = fs.readFileSync(path.join(home, 'app', 'current.txt'), 'utf8').trim(), root = path.join(home, 'app', version);
const { createNode, runtimePaths } = await import(pathToFileURL(path.join(root, 'scripts/studio-node/node.js')));
const script = JSON.parse(fs.readFileSync(path.join(root, 'studio-engine/templates/dating_you/sample.json'), 'utf8'));
script.shots = script.shots.slice(0, 3);
script.audio = { mode: 'tts', voice: 'am_michael', speed: 1 };
const paths = runtimePaths(home);
if (!paths.voice) throw new Error('这个文件夹没有配音程序，试片需要它');

let answer = '没有收到结果', uploaded = false;
const server = http.createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (request.url.endsWith('/upload')) { fs.writeFileSync(film, Buffer.concat(chunks)); uploaded = true; }
  if (request.url.endsWith('/complete')) answer = JSON.parse(Buffer.concat(chunks)).error || '';
  response.end(JSON.stringify(request.url.endsWith('/claim') ? { job: { id: 'try', payload: { renderId: 'try', spec: { ratio: '9:16', template: { name: '试片' }, script } } } } : {}));
}).listen(0, '127.0.0.1', async () => {
  const node = createNode({ home, root, version, paths, settings: { url: `http://127.0.0.1:${server.address().port}`, token: 'try' } });
  await node.turn();
  server.close();
  if (answer || !uploaded) { console.error(`试片失败：${answer}`); process.exitCode = 1; } else console.log(`试片成功：${film}`);
});
