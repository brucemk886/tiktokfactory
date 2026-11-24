import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {
 crc32,
 buildZipBytes,
 sanitizeFileName,
 resolveFrameDownloadUrl,
 downloadReadyMaterials
} from '../public/psychology-video-hit-download.js';
import {pageFileFor} from '../factory-cloud/src/pages.js';
import {publicSidebarModules} from '../factory-cloud/src/sidebar.js';

function readZipEntries(buf) {
 const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
 const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
 const dec = new TextDecoder();
 const entries = [];
 let offset = 0;
 while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
  const flags = view.getUint16(offset + 6, true);
  const method = view.getUint16(offset + 8, true);
  const crc = view.getUint32(offset + 14, true);
  const compSize = view.getUint32(offset + 18, true);
  const uncompSize = view.getUint32(offset + 22, true);
  const nameLen = view.getUint16(offset + 26, true);
  const extraLen = view.getUint16(offset + 28, true);
  const name = dec.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
  const dataStart = offset + 30 + nameLen + extraLen;
  const data = bytes.subarray(dataStart, dataStart + compSize);
  entries.push({name, flags, method, crc, compSize, uncompSize, data});
  offset = dataStart + compSize;
 }
 assert.equal(view.getUint32(offset, true), 0x02014b50, 'central directory signature must follow local entries');
 return entries;
}

test('crc32, filename sanitization, and UTF-8 ZIP archive compatibility', () => {
 assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
 assert.equal(sanitizeFileName('a<b>c:d/e\\f|g?h*i... '), 'a b c d e f g h i');
 assert.equal(sanitizeFileName('CON', 'fallback'), 'fallback');
 assert.equal(sanitizeFileName('   '), '素材');

 const outDir = fileURLToPath(new URL('../tmp/video-hit-download-unit/', import.meta.url));
 fs.rmSync(outDir, {recursive: true, force: true});
 fs.mkdirSync(outDir, {recursive: true});
 const zipPath = path.join(outDir, 'sample.zip');
 const zipBytes = buildZipBytes([
  {path: '01_中文标题_abc123-v1/文案.txt', bytes: new TextEncoder().encode('标题：中文测试\n发布文案：你好世界\n')},
  {path: '01_中文标题_abc123-v1/01.jpg', bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9])}
 ]);
 fs.writeFileSync(zipPath, zipBytes);
 const parsed = readZipEntries(zipBytes);
 assert.equal(parsed.length, 2);
 assert.equal(parsed[0].flags & 0x0800, 0x0800, 'UTF-8 bit 11 must be set');
 assert.equal(parsed[0].name, '01_中文标题_abc123-v1/文案.txt');
 assert.equal(parsed[0].crc, crc32(parsed[0].data));

 // Verify real Windows .NET ZipArchive extraction preserves UTF-8 Chinese paths and exact contents.
 const extracted = path.join(outDir, 'extracted');
 execFileSync('powershell', [
  '-NoProfile', '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replace(/'/g, "''")}', '${extracted.replace(/'/g, "''")}')`
 ]);
 assert.equal(fs.readFileSync(path.join(extracted, '01_中文标题_abc123-v1', '文案.txt'), 'utf8'), '标题：中文测试\n发布文案：你好世界\n');
 assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(extracted, '01_中文标题_abc123-v1', '01.jpg'))), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
});

test('downloadReadyMaterials handles mixed photo/video, external frame proxy, media filters, splitting, partial failure, and cancel', async () => {
 const sourceA = 'vh-' + 'a'.repeat(32);
 const sourceB = 'vh-' + 'b'.repeat(32);
 const sourceC = 'vh-' + 'c'.repeat(32);
 const photoItem = {
  ref: {sourceId: sourceA, version: 1, revision: 2},
  title: 'Healthy boundaries',
  caption: 'Set healthy boundaries #psychology',
  name: '二创 1',
  importSource: 'gpt-dot',
  ownerUsername: 'alice',
  createdAt: Date.parse('2026-10-10T08:00:00Z'),
  canPhoto: true,
  canVideo: true,
  previewUrl: '/api/psychology-video-hits/ready/media/vid-a/file',
  frames: [
   {index: 1, previewUrl: '/api/psychology-video-hits/assets/img-1/file', text: '第一页文字'},
   {index: 2, previewUrl: 'https://images.pexels.com/external.png', text: '第二页文字'}
  ]
 };
 const videoItem = {
  ref: {sourceId: sourceB, version: 3, revision: 1},
  title: 'ADHD dating tips',
  caption: 'Notice small habits',
  name: '二创 3',
  importSource: 'grokbot',
  ownerUsername: 'bob',
  createdAt: Date.parse('2026-10-11T08:00:00Z'),
  canPhoto: false,
  canVideo: true,
  previewUrl: '/api/psychology-video-hits/ready/media/vid-b/file',
  frames: []
 };
 const missingItem = {
  ref: {sourceId: sourceC, version: 2, revision: 1},
  title: 'Broken clip',
  caption: 'Missing',
  name: '二创 2',
  importSource: 'manual',
  ownerUsername: 'bob',
  canPhoto: false,
  canVideo: true,
  previewUrl: '/api/psychology-video-hits/ready/media/vid-missing/file',
  frames: []
 };

 assert.equal(resolveFrameDownloadUrl(photoItem, photoItem.frames[0]), '/api/psychology-video-hits/assets/img-1/file');
 assert.equal(resolveFrameDownloadUrl(photoItem, photoItem.frames[1]), `/api/psychology-video-hits/ready/frame/${sourceA}/1/2/file`);

 const fetchedUrls = [];
 const payloadMap = new Map([
  ['/api/psychology-video-hits/assets/img-1/file', {bytes: new Uint8Array([1, 2, 3, 4]), type: 'image/jpeg'}],
  [`/api/psychology-video-hits/ready/frame/${sourceA}/1/2/file`, {bytes: new Uint8Array([5, 6, 7, 8, 9]), type: 'image/png'}],
  ['/api/psychology-video-hits/ready/media/vid-a/file', {bytes: new Uint8Array(64).fill(7), type: 'video/mp4'}],
  ['/api/psychology-video-hits/ready/media/vid-b/file', {bytes: new Uint8Array(80).fill(9), type: 'video/quicktime'}]
 ]);
 const fetchImpl = async (url, {signal}) => {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  fetchedUrls.push(url);
  const hit = payloadMap.get(url);
  if (!hit) return new Response(JSON.stringify({error: '成片文件已失效。'}), {status: 404, headers: {'content-type': 'application/json'}});
  return new Response(hit.bytes, {status: 200, headers: {'content-type': hit.type}});
 };

 // 1. Mixed batch with partial failure produces one ZIP + 下载失败记录.txt
 const saved = [];
 const result = await downloadReadyMaterials([photoItem, videoItem, missingItem], {
  mediaFilter: 'all',
  fetchImpl,
  saveBlob: (blob, filename) => saved.push({blob, filename}),
  now: new Date('2026-11-24T09:30:00Z')
 });
 assert.equal(result.succeededItems, 2);
 assert.equal(result.failedItems, 1);
 assert.equal(result.filesFetched, 4);
 assert.equal(result.archivesSaved, 1);
 assert.equal(saved.length, 1);
 assert.match(saved[0].filename, /^爆款素材_20261124-1730_2条\.zip$/);
 const entries = readZipEntries(new Uint8Array(await saved[0].blob.arrayBuffer()));
 const names = entries.map(e => e.name);
 assert.ok(names.some(n => n.endsWith('/文案.txt') && n.startsWith('01_Healthy boundaries_')));
 assert.ok(names.some(n => n.endsWith('/01.jpg')));
 assert.ok(names.some(n => n.endsWith('/02.png')));
 assert.ok(names.some(n => n.endsWith('/01_Healthy boundaries_v1.mp4')));
 assert.ok(names.some(n => n.endsWith('/02_ADHD dating tips_v3.mov')));
 assert.ok(names.includes('下载失败记录.txt'));
 assert.match(new TextDecoder().decode(entries.find(e => e.name === '下载失败记录.txt').data), /成片文件已失效/);
 assert.ok(fetchedUrls.includes(`/api/psychology-video-hits/ready/frame/${sourceA}/1/2/file`));

 // 2. Photo-only filter skips video on dual-capability item
 const photoOnlySaved = [];
 await downloadReadyMaterials([photoItem], {
  mediaFilter: 'photo',
  fetchImpl,
  saveBlob: (blob, filename) => photoOnlySaved.push({blob, filename})
 });
 const photoEntries = readZipEntries(new Uint8Array(await photoOnlySaved[0].blob.arrayBuffer()));
 assert.equal(photoEntries.some(e => e.name.endsWith('.mp4')), false);
 assert.equal(photoEntries.filter(e => /\.(jpg|png)$/.test(e.name)).length, 2);

 // 3. Auto-chunking splits large batches into numbered volumes
 const splitSaved = [];
 const splitRes = await downloadReadyMaterials([photoItem, videoItem], {
  mediaFilter: 'all',
  maxArchiveBytes: 250,
  fetchImpl,
  saveBlob: (blob, filename) => splitSaved.push({blob, filename})
 });
 assert.equal(splitRes.archivesSaved, 2);
 assert.equal(splitSaved.length, 2);
 assert.match(splitSaved[0].filename, /第1卷\.zip$/);
 assert.match(splitSaved[1].filename, /第2卷\.zip$/);

 // 4. All failed throws error without saving an empty ZIP
 const noneSaved = [];
 await assert.rejects(
  downloadReadyMaterials([missingItem], {fetchImpl, saveBlob: (b, n) => noneSaved.push({b, n})}),
  /成片文件已失效/
 );
 assert.equal(noneSaved.length, 0);

 // 5. Abort cancels immediately
 const ac = new AbortController();
 ac.abort();
 await assert.rejects(
  downloadReadyMaterials([videoItem], {signal: ac.signal, fetchImpl, saveBlob: () => {}}),
  err => err.name === 'AbortError'
 );
});

test('desktop ready gallery batch-downloads cross-page photo + video selection as a valid ZIP and supports cancellation', async t => {
 const root = fileURLToPath(new URL('../public/', import.meta.url));
 const dlDir = fileURLToPath(new URL('../tmp/video-hit-download-qa/', import.meta.url));
 fs.rmSync(dlDir, {recursive: true, force: true});
 fs.mkdirSync(dlDir, {recursive: true});

 const sourceId = 'vh-' + 'd'.repeat(32);
 const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
 const mp4 = Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex');
 const rows = Array.from({length: 13}, (_, i) => i < 12 ? ({
  ref: {sourceId, version: i + 1, revision: 1},
  title: `Photo item ${i + 1}`,
  caption: `Photo caption ${i + 1}`,
  name: `二创 ${i + 1}`,
  importSource: 'gpt-dot',
  ownerUsername: 'creator',
  createdAt: Date.parse('2026-10-12T08:00:00Z'),
  canPhoto: true,
  canVideo: false,
  frames: [
   {index: 1, previewUrl: '/api/psychology-video-hits/assets/frame-1/file', text: '封面文字'},
   {index: 2, previewUrl: '/api/psychology-video-hits/assets/frame-2/file', text: '第二页文字'}
  ]
 }) : ({
  ref: {sourceId, version: 13, revision: 1},
  title: 'Page 2 Video Clip',
  caption: 'Video caption 13',
  name: '二创 13',
  importSource: 'grokbot',
  ownerUsername: 'creator',
  createdAt: Date.parse('2026-10-12T09:00:00Z'),
  canPhoto: false,
  canVideo: true,
  assetId: 'clip-13',
  previewUrl: '/api/psychology-video-hits/ready/media/clip-13/file',
  frames: []
 }));

 let slowMode = false;
 const errors = [];
 const server = http.createServer(async (req, res) => {
  try {
   const url = new URL(req.url, 'http://127.0.0.1');
   if (url.pathname === '/api/auth/me') {
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({
     user: {id: 'admin', username: 'admin', role: 'admin', sidebarModules: ['psychology-video-hits', 'psychology-publish']},
     sidebarModules: publicSidebarModules()
    }));
    return;
   }
   if (url.pathname === '/api/psychology-video-hits/ready') {
    const page = Number(url.searchParams.get('page') || 1);
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({
     items: rows.slice((page - 1) * 12, page * 12),
     total: rows.length,
     page,
     pageSize: 12,
     hasMore: page * 12 < rows.length,
     canPublish: true,
     counts: {total: 13, photos: 12, videos: 1}
    }));
    return;
   }
   if (url.pathname.startsWith('/api/psychology-video-hits/assets/')) {
    if (slowMode) await new Promise(r => setTimeout(r, 800));
    res.writeHead(200, {'Content-Type': 'image/jpeg'}).end(jpeg);
    return;
   }
   if (url.pathname === '/api/psychology-video-hits/ready/media/clip-13/file') {
    res.writeHead(200, {'Content-Type': 'video/mp4'}).end(mp4);
    return;
   }
   if (url.pathname.startsWith('/api/')) {
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({items: [], total: 0}));
    return;
   }
   const file = path.resolve(root, pageFileFor(url.pathname) || url.pathname.slice(1));
   if (!file.startsWith(root) || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
   }
   const ct = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html';
   res.writeHead(200, {'Content-Type': ct}).end(fs.readFileSync(file));
  } catch (e) {
   res.writeHead(500).end(JSON.stringify({error: e.message}));
  }
 });
 await new Promise(r => server.listen(0, '127.0.0.1', r));
 t.after(() => new Promise(r => {server.closeAllConnections(); server.close(r);}));

 const {default: puppeteer} = await import('puppeteer-core');
 const browser = await puppeteer.launch({executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true});
 t.after(() => browser.close());
 const p = await browser.newPage();
 const cdp = await p.createCDPSession();
 await cdp.send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: dlDir});
 const origin = 'http://127.0.0.1:' + server.address().port;
 p.on('pageerror', e => errors.push(e.message));
 await p.setViewport({width: 1600, height: 1100});
 await p.setRequestInterception(true);
 p.on('request', r => r.url().startsWith(origin) || r.url().startsWith('blob:') || r.url().startsWith('data:') ? r.continue() : r.abort());

 await p.goto(origin + '/psychology-video-hits', {waitUntil: 'networkidle0'});
 await p.waitForSelector('.vr-card');
 assert.equal(await p.$eval('#readyDownloadSelected', n => n.disabled), true);
 assert.equal(await p.$eval('#readyCancelDownload', n => n.hidden), true);

 // Select photo #1 on page 1 + video #13 on page 2
 await p.click('[data-select-material="0"]');
 assert.equal(await p.$eval('#readyDownloadSelected', n => n.disabled), false);
 await p.click('#readyNext');
 await p.waitForFunction(() => document.querySelector('#readyPage').textContent.includes('2 / 2'));
 await p.click('[data-select-material="0"]');
 assert.match(await p.$eval('#readySelectedCount', n => n.textContent), /已选 2 条/);
 assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 1600);

 // Click batch download and wait for ZIP file to land in dlDir
 await p.click('#readyDownloadSelected');
 await p.waitForFunction(() => document.querySelector('#readyDownloadStatus').textContent.includes('已完成下载：2 条素材'));
 let zipFile = '';
 for (let i = 0; i < 40; i++) {
  const files = fs.readdirSync(dlDir).filter(f => f.endsWith('.zip'));
  if (files.length) {zipFile = path.join(dlDir, files[0]); break;}
  await new Promise(r => setTimeout(r, 100));
 }
 assert.ok(zipFile, 'ZIP archive must be downloaded to disk');
 const downloadedEntries = readZipEntries(fs.readFileSync(zipFile));
 const downloadedNames = downloadedEntries.map(e => e.name);
 assert.equal(downloadedEntries.length, 5, '2 caption files + 2 images + 1 video');
 assert.ok(downloadedNames.some(n => n.endsWith('/01.jpg')));
 assert.ok(downloadedNames.some(n => n.endsWith('/02.jpg')));
 assert.ok(downloadedNames.some(n => n.endsWith('/02_Page 2 Video Clip_v13.mp4')));
 assert.match(await p.$eval('#readySelectedCount', n => n.textContent), /已选 2 条/, 'selection stays intact after download');

 // Verify cancel during slow download
 slowMode = true;
 await p.click('#readyDownloadSelected');
 await p.waitForSelector('#readyCancelDownload:not([hidden])');
 await p.click('#readyCancelDownload');
 await p.waitForFunction(() => document.querySelector('#readyDownloadStatus').textContent.includes('已取消批量下载'));
 assert.equal(await p.$eval('#readyCancelDownload', n => n.hidden), true);
 assert.equal(await p.$eval('#readyDownloadSelected', n => n.disabled), false);
 assert.deepEqual(errors, []);
});
