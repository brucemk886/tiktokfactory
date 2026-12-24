// Unpacks a program bundle into <home>/app/<version> and makes it the current one.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export function applyBundle(home, packed) {
  const { version, files } = JSON.parse(zlib.gunzipSync(packed));
  const actual = crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16);
  if (version !== actual) throw new Error('下载的程序包不完整');
  const apps = path.join(home, 'app'), target = path.join(apps, version), fresh = `${target}.new`;
  if (!fs.existsSync(target)) {
    fs.rmSync(fresh, { recursive: true, force: true });
    for (const [name, data] of Object.entries(files)) {
      const file = path.resolve(fresh, name);
      if (!file.startsWith(path.resolve(fresh) + path.sep)) throw new Error('程序包里有不合法的路径');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    }
    fs.renameSync(fresh, target);
  }
  fs.writeFileSync(path.join(apps, 'current.txt'), version);
  for (const name of fs.readdirSync(apps)) if (name !== version && name !== 'current.txt') {
    try { fs.rmSync(path.join(apps, name), { recursive: true, force: true }); } catch { /* still open; removed next time */ }
  }
  return version;
}
