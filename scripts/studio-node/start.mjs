// Lives in the portable folder and stays the same there. Runs the current program and starts it again after an update or a crash.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const home = path.dirname(fileURLToPath(import.meta.url));

// Node ignores the proxy that is set in Windows, so pass it on.
function systemProxy() {
  if (process.platform !== 'win32' || process.env.HTTPS_PROXY) return {};
  const read = (name) => spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', '/v', name], { encoding: 'utf8', windowsHide: true }).stdout?.match(/REG_\w+\s+(.+)/)?.[1].trim() || '';
  if (read('ProxyEnable') !== '0x1') return {};
  const server = read('ProxyServer'), address = server.includes('=') ? server.match(/https=([^;]+)/)?.[1] : server;
  return address ? { NODE_USE_ENV_PROXY: '1', HTTPS_PROXY: address.includes('://') ? address : `http://${address}` } : {};
}

// Holding a local port keeps a second copy from starting.
const lock = net.createServer().on('error', () => {
  console.log('出片程序已经在这台电脑上运行，不用再开一个。');
  setTimeout(() => process.exit(0), 5000);
});
lock.listen(38219, '127.0.0.1', async () => {
  while (true) {
    const version = fs.readFileSync(path.join(home, 'app', 'current.txt'), 'utf8').trim();
    const { status } = spawnSync(process.execPath, [path.join(home, 'app', version, 'scripts', 'studio-node', 'node.js')], { stdio: 'inherit', env: { ...process.env, ...systemProxy() } });
    if (status !== 75) {
      console.log('出片程序停了，10 秒后自动重开。要停止请直接关掉这个窗口。');
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    }
  }
});
