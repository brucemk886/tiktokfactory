// Makes the folder that turns any Windows computer into an extra film computer. Run it on the main computer:
//   node scripts/studio-node/make-folder.mjs [D:\ChuPian]
// Everything comes from this computer (Python, ffmpeg, the Kokoro voice, the factory key), so the other one installs nothing.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readConfig } from '../video-core.js';
import { resolveStorageDirs } from '../storage-paths.js';
import { resolveKokoroInstall } from '../kokoro-tts.js';
import { applyBundle } from './apply-bundle.js';
import { buildBundle } from './make-bundle.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(process.argv[2] || 'D:/ChuPian');
const MARK = '.studio-node'; // Written first, so a failed attempt can be repeated in the same folder.
const step = (text) => console.log(`\n==> ${text}`);
const VC_RUNTIME = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_2.dll', 'vcomp140.dll', 'concrt140.dll'];

/** A venv only works beside the Python it was made from. Base Python plus the packages of the venv works anywhere. */
function copyPython(python, target, leaveOut = []) {
  const venv = path.dirname(path.dirname(python)), config = path.join(venv, 'pyvenv.cfg'), isVenv = fs.existsSync(config);
  const base = isVenv ? fs.readFileSync(config, 'utf8').match(/^home\s*=\s*(.+)$/m)[1].trim() : path.dirname(python);
  const skip = new Set(['Doc', 'include', 'libs', 'tcl', 'Tools', 'Scripts', path.join('Lib', 'test'), path.join('Lib', 'idlelib'), ...(isVenv ? [path.join('Lib', 'site-packages')] : [])]);
  const copy = (from, to, skipped = new Set()) => fs.cpSync(from, to, { recursive: true, dereference: true, filter: (file) => path.basename(file) !== '__pycache__' && !skipped.has(path.relative(from, file)) });
  copy(base, target, skip);
  if (isVenv) copy(path.join(venv, 'Lib', 'site-packages'), path.join(target, 'Lib', 'site-packages'), new Set(leaveOut));
  // Computers without the Visual C++ runtime cannot load torch or skia otherwise.
  for (const name of VC_RUNTIME) {
    const from = path.join(process.env.SystemRoot || 'C:/Windows', 'System32', name);
    if (fs.existsSync(from) && !fs.existsSync(path.join(target, name))) fs.copyFileSync(from, path.join(target, name));
  }
}

/** The graphics card build of torch is over 4 GB and speech does not need it. Returns a folder with the small build, or '' to keep the installed one. */
function smallTorch(python, target) {
  const version = execFileSync(python, ['-c', "from importlib.metadata import version; print(version('torch'))"], { encoding: 'utf8', windowsHide: true }).trim();
  if (!version.includes('+cu')) return '';
  const wanted = `torch==${version.split('+')[0]}+cpu`;
  const run = spawnSync(python, ['-m', 'pip', 'install', '--no-deps', '--no-compile', '--timeout', '60', '--retries', '10', '--target', target, wanted, '--index-url', 'https://download.pytorch.org/whl/cpu'], { stdio: 'inherit', windowsHide: true });
  if (run.status === 0) return target;
  console.log('没下载到小体积的配音库，改用本机的显卡版，文件夹会大 4 GB 左右。');
  return '';
}

/** What the installed torch put into site-packages. */
function torchParts(python) {
  const packages = path.join(path.dirname(path.dirname(python)), 'Lib', 'site-packages');
  return fs.readdirSync(packages).filter((name) => name === 'torch' || name === 'torchgen' || name === 'functorch' || /^torch-.*\.dist-info$/.test(name));
}

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!response.ok) throw new Error(`下载失败 ${response.status}：${url}`);
  return response;
}

// Node 24 can use the proxy that is set in Windows; the Node on this computer may be older.
async function copyNode(target) {
  const release = (await (await get('https://nodejs.org/dist/index.json')).json()).find((item) => item.version.startsWith('v24.') && item.lts);
  const base = `https://nodejs.org/dist/${release.version}/`;
  const sums = await (await get(`${base}SHASUMS256.txt`)).text();
  const bytes = Buffer.from(await (await get(`${base}win-x64/node.exe`)).arrayBuffer());
  const wanted = sums.match(/^([0-9a-f]{64})\s+win-x64\/node\.exe$/m)?.[1];
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== wanted) throw new Error('下载的 Node 校验不一致');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'node.exe'), bytes);
  console.log(release.version);
}

function findTool(name) {
  const found = spawnSync('where.exe', [name], { encoding: 'utf8', windowsHide: true }).stdout?.split(/\r?\n/).find((line) => line.trim().endsWith('.exe'));
  if (found) return fs.realpathSync(found.trim());
  // winget installs ffmpeg here without always adding it to PATH.
  const packages = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  const inside = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).map((item) => path.join(dir, item)) : []);
  const file = inside(packages).filter((dir) => path.basename(dir).startsWith('Gyan.FFmpeg')).flatMap(inside).map((dir) => path.join(dir, 'bin', `${name}.exe`)).find((item) => fs.existsSync(item));
  if (!file) throw new Error(`这台电脑上找不到 ${name}`);
  return file;
}

const lines = (...text) => text.join('\r\n') + '\r\n';
const RUN = lines('@echo off', 'chcp 65001 >nul', 'title StudioNode', 'cd /d "%~dp0"', 'runtime\\node\\node.exe start.mjs', 'pause');
const AUTOSTART = lines('@echo off', 'chcp 65001 >nul', 'cd /d "%~dp0"',
  '> "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\StudioNode.cmd" echo start "" /min "%~dp0run.cmd"',
  'powercfg /change standby-timeout-ac 0', 'echo 好了：以后登录 Windows 就自动出片，插电时电脑不再自动睡眠。', 'pause');
const STOP_AUTOSTART = lines('@echo off', 'chcp 65001 >nul', 'del "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\StudioNode.cmd" 2>nul', 'echo 已取消开机自动运行。', 'pause');
const README = lines('出片文件夹', '',
  '1. 把整个文件夹拷到另一台 64 位 Windows 10 或 11 电脑，放在英文路径下，例如 D:\\ChuPian。',
  '2. 双击「开始出片.bat」。看到「已连上工厂，正在等任务」就好了。窗口要一直开着，关掉窗口就停止出片。',
  '3. 想开机自动运行，双击「设为开机自动运行.bat」。', '',
  '模板更新会自动下载，不用重新拷贝。',
  'settings.json 里有工厂的密钥，只放在自己的电脑上，不要发给别人。');

async function main() {
  if (process.platform !== 'win32') throw new Error('请在 Windows 主电脑上运行');
  if (/[^\x20-\x7e]/.test(out)) throw new Error('输出文件夹请用英文路径');
  if (fs.existsSync(out) && !fs.existsSync(path.join(out, MARK)) && fs.readdirSync(out).length) throw new Error(`${out} 里有别的文件，请换一个文件夹`);
  const config = readConfig(root), { workDir } = resolveStorageDirs(root, config), worker = JSON.parse(fs.readFileSync(path.join(workDir, 'factory-cloud-worker.json'), 'utf8'));
  if (!worker.url || !worker.token) throw new Error('这台电脑还没有连上工厂');
  const runtime = path.join(out, 'runtime');
  const tools = Object.fromEntries(['ffmpeg', 'ffprobe'].map((name) => [name, findTool(name)]));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, MARK), '');
  fs.rmSync(runtime, { recursive: true, force: true });
  step('Node'); await copyNode(path.join(runtime, 'node'));
  step('ffmpeg');
  fs.mkdirSync(path.join(runtime, 'ffmpeg'), { recursive: true });
  for (const [name, file] of Object.entries(tools)) fs.copyFileSync(file, path.join(runtime, 'ffmpeg', `${name}.exe`));
  step('画图程序');
  copyPython(config.studioPython || findTool('python'), path.join(runtime, 'python'));
  const clean = { ...process.env, PYTHONHOME: undefined, PYTHONPATH: undefined, PYTHONNOUSERSITE: '1', PYTHONIOENCODING: 'utf-8' };
  execFileSync(path.join(runtime, 'python', 'python.exe'), ['-c', 'import skia, numpy'], { env: clean, stdio: 'inherit' });

  const kokoro = resolveKokoroInstall(config);
  if (fs.existsSync(kokoro.python)) {
    step('AI 配音（最大的一部分，要几分钟）');
    const target = path.join(runtime, 'kokoro'), python = path.join(target, 'python', 'python.exe');
    const small = smallTorch(kokoro.python, path.join(out, 'torch-cpu'));
    copyPython(kokoro.python, path.join(target, 'python'), small ? torchParts(kokoro.python) : []);
    if (small) {
      fs.cpSync(small, path.join(target, 'python', 'Lib', 'site-packages'), { recursive: true });
      fs.rmSync(small, { recursive: true, force: true });
    }
    for (const name of fs.readdirSync(kokoro.root).filter((item) => item.startsWith('espeak'))) fs.cpSync(path.join(kokoro.root, name), path.join(target, name), { recursive: true });
    const env = { ...clean, HF_HOME: path.join(target, 'hf'), HF_HUB_DISABLE_SYMLINKS_WARNING: '1', KOKORO_ROOT: target };
    const cached = path.join(process.env.HF_HOME || path.join(os.homedir(), '.cache', 'huggingface'), 'hub', 'models--hexgrad--Kokoro-82M');
    if (fs.existsSync(cached)) fs.cpSync(cached, path.join(target, 'hf', 'hub', path.basename(cached)), { recursive: true, dereference: true });
    execFileSync(python, ['-c', "from huggingface_hub import snapshot_download as d; d('hexgrad/Kokoro-82M', allow_patterns=['config.json','*.pth','voices/a*.pt','voices/b*.pt'])"], { env, stdio: 'inherit' });
    const wav = path.join(out, 'test.wav');
    execFileSync(python, [path.join(root, 'scripts', 'kokoro-generate.py'), '--text', 'This voice works without the internet.', '--out', wav], { env: { ...env, HF_HUB_OFFLINE: '1' }, stdio: 'inherit' });
    fs.rmSync(wav);
  } else console.log('这台电脑没有 Kokoro，做出来的文件夹只接原声的片。');

  step('程序和设置');
  applyBundle(out, zlib.gzipSync(JSON.stringify(buildBundle(root))));
  fs.copyFileSync(path.join(root, 'scripts', 'studio-node', 'start.mjs'), path.join(out, 'start.mjs'));
  fs.writeFileSync(path.join(out, 'settings.json'), JSON.stringify({ url: worker.url.replace(/\/+$/, ''), token: worker.token }));
  for (const [name, text] of Object.entries({ 'run.cmd': RUN, '开始出片.bat': RUN, '设为开机自动运行.bat': AUTOSTART, '取消开机自动运行.bat': STOP_AUTOSTART })) fs.writeFileSync(path.join(out, name), text);
  fs.writeFileSync(path.join(out, '使用说明.txt'), '\ufeff' + README);
  fs.rmSync(path.join(out, 'work'), { recursive: true, force: true });
  step(`做好了：${out}`);
}

main().catch((error) => { console.error(`\n没做成：${error.message}`); process.exit(1); });
