// Packs everything an extra film computer needs from this repository into one file.
// It is built on every deployment and served by the factory, so a node always draws with the engine that is live.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPTS = ['studio-node/node.js', 'studio-node/film.js', 'studio-node/apply-bundle.js', 'psychology-film-render.js', 'studio-drawn-film.js', 'kokoro-tts.js', 'kokoro-voices.js', 'caption-cache.js', 'kokoro-generate.py'];

export function buildBundle(root = ROOT) {
  const engine = execFileSync('git', ['ls-files', '-z', 'studio-engine'], { cwd: root, encoding: 'utf8' }).split('\0').filter((file) => file && !file.startsWith('studio-engine/tests/'));
  const files = { 'package.json': Buffer.from('{"type":"module"}\n').toString('base64') };
  for (const file of [...engine, ...SCRIPTS.map((name) => `scripts/${name}`)].sort()) {
    let bytes = fs.readFileSync(path.join(root, file));
    // Windows checkouts may hold CRLF; the version must not depend on where the bundle was built.
    if (/\.(js|py|json|md|txt)$/.test(file)) bytes = Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'));
    files[file] = bytes.toString('base64');
  }
  const version = crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16);
  return { version, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(ROOT, 'public', 'studio-node'), bundle = buildBundle();
  fs.mkdirSync(out, { recursive: true });
  const packed = zlib.gzipSync(JSON.stringify(bundle));
  fs.writeFileSync(path.join(out, 'bundle.json.gz'), packed);
  fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ version: bundle.version }));
  console.log(`出片程序包 ${bundle.version}（${Object.keys(bundle.files).length} 个文件，${(packed.length / 1048576).toFixed(1)} MB）`);
}
