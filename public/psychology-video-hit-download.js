import {materialId} from './psychology-video-hit-delete.js';

const ENCODER = new TextEncoder();
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const DEFAULT_MAX_ARCHIVE_BYTES = 300 * 1024 * 1024;
const MIME_EXT = {
 'image/jpeg': 'jpg',
 'image/jpg': 'jpg',
 'image/png': 'png',
 'image/webp': 'webp',
 'image/gif': 'gif',
 'image/svg+xml': 'svg',
 'video/mp4': 'mp4',
 'video/quicktime': 'mov',
 'video/webm': 'webm'
};
const KNOWN_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'mp4', 'mov', 'webm']);

const CRC_TABLE = (() => {
 const table = new Uint32Array(256);
 for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  table[i] = c >>> 0;
 }
 return table;
})();

export function crc32(bytes) {
 let crc = 0xffffffff;
 for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
 return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
 const year = Math.min(2107, Math.max(1980, date.getFullYear()));
 const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
 const dosDate = (((year - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
 return {dosTime, dosDate};
}

function uniquePath(rawPath, used) {
 const normalized = String(rawPath || 'file').replace(/\\/g, '/').replace(/^\/+/, '');
 if (!used.has(normalized)) {
  used.add(normalized);
  return normalized;
 }
 const slash = normalized.lastIndexOf('/');
 const dir = slash >= 0 ? normalized.slice(0, slash + 1) : '';
 const file = slash >= 0 ? normalized.slice(slash + 1) : normalized;
 const dot = file.lastIndexOf('.');
 const base = dot > 0 ? file.slice(0, dot) : file;
 const ext = dot > 0 ? file.slice(dot) : '';
 let n = 2;
 while (used.has(`${dir}${base}_${n}${ext}`)) n++;
 const next = `${dir}${base}_${n}${ext}`;
 used.add(next);
 return next;
}

export function buildZipParts(entries) {
 const localParts = [];
 const centralParts = [];
 const used = new Set();
 let offset = 0;
 let centralSize = 0;
 for (const entry of entries) {
  const bytes = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes || 0);
  const nameBytes = ENCODER.encode(uniquePath(entry.path, used));
  const checksum = crc32(bytes);
  const {dosTime, dosDate} = dosDateTime(entry.mtime);
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(6, 0x0800, true);
  lv.setUint16(8, 0, true);
  lv.setUint16(10, dosTime, true);
  lv.setUint16(12, dosDate, true);
  lv.setUint32(14, checksum, true);
  lv.setUint32(18, bytes.byteLength, true);
  lv.setUint32(22, bytes.byteLength, true);
  lv.setUint16(26, nameBytes.length, true);
  lv.setUint16(28, 0, true);
  local.set(nameBytes, 30);
  localParts.push(local, bytes);

  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true);
  cv.setUint16(10, 0, true);
  cv.setUint16(12, dosTime, true);
  cv.setUint16(14, dosDate, true);
  cv.setUint32(16, checksum, true);
  cv.setUint32(20, bytes.byteLength, true);
  cv.setUint32(24, bytes.byteLength, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint16(30, 0, true);
  cv.setUint16(32, 0, true);
  cv.setUint16(34, 0, true);
  cv.setUint16(36, 0, true);
  cv.setUint32(38, 0, true);
  cv.setUint32(42, offset, true);
  central.set(nameBytes, 46);
  centralParts.push(central);

  offset += local.byteLength + bytes.byteLength;
  centralSize += central.byteLength;
 }

 const eocd = new Uint8Array(22);
 const ev = new DataView(eocd.buffer);
 ev.setUint32(0, 0x06054b50, true);
 ev.setUint16(4, 0, true);
 ev.setUint16(6, 0, true);
 ev.setUint16(8, entries.length, true);
 ev.setUint16(10, entries.length, true);
 ev.setUint32(12, centralSize, true);
 ev.setUint32(16, offset, true);
 ev.setUint16(20, 0, true);
 return [...localParts, ...centralParts, eocd];
}

export function buildZipBlob(entries) {
 return new Blob(buildZipParts(entries), {type: 'application/zip'});
}

export function buildZipBytes(entries) {
 const parts = buildZipParts(entries);
 const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
 const out = new Uint8Array(total);
 let offset = 0;
 for (const part of parts) {
  out.set(part, offset);
  offset += part.byteLength;
 }
 return out;
}

export function sanitizeFileName(value, fallback = '素材', maxLen = 40) {
 let clean = String(value ?? '')
  .replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ')
  .replace(/\s+/g, ' ')
  .replace(/^[.\s]+|[.\s]+$/g, '');
 if (clean.length > maxLen) clean = clean.slice(0, maxLen).replace(/[.\s]+$/g, '');
 if (!clean || RESERVED_NAMES.test(clean)) return fallback;
 return clean;
}

export function materialFolderName(row, index, total = 1) {
 const width = total >= 100 ? 3 : 2;
 const prefix = String(index + 1).padStart(width, '0');
 const title = sanitizeFileName(row.title || row.name, '素材', 36);
 const sourceSuffix = String(row.ref?.sourceId || '').slice(-6) || 'item';
 const version = row.ref?.version ?? 1;
 return `${prefix}_${title}_${sourceSuffix}-v${version}`;
}

export function resolveExtension(contentType, url, kind = 'photo') {
 const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
 if (MIME_EXT[mime]) return MIME_EXT[mime];
 try {
  const pathname = new URL(String(url || ''), 'https://local.invalid').pathname;
  const match = pathname.match(/\.([a-z0-9]{2,5})$/i);
  if (match && KNOWN_EXT.has(match[1].toLowerCase())) {
   const ext = match[1].toLowerCase();
   return ext === 'jpeg' ? 'jpg' : ext;
  }
 } catch {}
 return kind === 'video' ? 'mp4' : 'jpg';
}

export function resolveFrameDownloadUrl(row, frame) {
 const preview = String(frame?.previewUrl || '');
 if (preview.startsWith('/')) return preview;
 return `/api/psychology-video-hits/ready/frame/${encodeURIComponent(row.ref.sourceId)}/${row.ref.version}/${frame.index}/file`;
}

function formatCreatedTime(value) {
 const n = Number(value);
 return Number.isFinite(n) && n > 0 ? new Date(n).toLocaleString('zh-CN', {timeZone: 'Asia/Shanghai', hour12: false}) : '—';
}

export function formatCaptionFile(row, includePhoto = false) {
 const lines = [
  `标题：${row.title || ''}`,
  `素材 ID：${materialId(row.ref)}`,
  `版本名称：${row.name || ''}`,
  `导入来源：${row.importSource || ''}`,
  `创建用户：${row.ownerUsername || '未知用户'}`,
  `创建时间：${formatCreatedTime(row.createdAt)}`,
  '',
  '发布文案：',
  row.caption || ''
 ];
 if (includePhoto && Array.isArray(row.frames) && row.frames.some(f => String(f.text || '').trim())) {
  lines.push('', '逐页画面文字：');
  for (const frame of row.frames) {
   lines.push(`[${String(frame.index).padStart(2, '0')}] ${frame.text || ''}`);
  }
 }
 return lines.join('\n') + '\n';
}

export function formatBytes(bytes) {
 const n = Number(bytes) || 0;
 if (n < 1024) return `${n} B`;
 if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
 return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function timestampSlug(date = new Date()) {
 const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
 }).formatToParts(date).reduce((acc, part) => (acc[part.type] = part.value, acc), {});
 return `${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}`;
}

export function triggerBlobDownload(blob, filename) {
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.href = url;
 link.download = filename;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function fetchBinary(url, fetchImpl, signal) {
 const response = await fetchImpl(url, {cache: 'no-store', signal});
 if (!response.ok) {
  let detail = `HTTP ${response.status}`;
  try {
   const text = await response.text();
   const parsed = JSON.parse(text);
   if (parsed?.error) detail = parsed.error;
  } catch {}
  throw new Error(detail);
 }
 const buffer = await response.arrayBuffer();
 return {bytes: new Uint8Array(buffer), contentType: response.headers.get('content-type') || ''};
}

async function runPool(tasks, concurrency, worker, signal) {
 const results = new Array(tasks.length);
 let cursor = 0;
 const count = Math.max(1, Math.min(concurrency, tasks.length));
 await Promise.all(Array.from({length: count}, async () => {
  while (cursor < tasks.length) {
   if (signal?.aborted) throw new DOMException('已取消下载', 'AbortError');
   const current = cursor++;
   results[current] = await worker(tasks[current], current);
  }
 }));
 return results;
}

export async function downloadReadyMaterials(items, options = {}) {
 const {
  mediaFilter = 'all',
  signal,
  concurrency = 3,
  maxArchiveBytes = DEFAULT_MAX_ARCHIVE_BYTES,
  fetchImpl = (...args) => globalThis.fetch(...args),
  saveBlob = triggerBlobDownload,
  onProgress = () => {},
  now = new Date()
 } = options;
 if (!Array.isArray(items) || !items.length) throw new Error('请先选择要下载的素材。');
 const stamp = timestampSlug(now);
 const totalItems = items.length;
 const failures = [];
 let currentEntries = [];
 let currentBytes = 0;
 let currentItemCount = 0;
 let archivesSaved = 0;
 let succeededItems = 0;
 let failedItems = 0;
 let filesFetched = 0;
 let totalBytes = 0;

 const flushArchive = (isFinal) => {
  if (!currentEntries.length) return;
  archivesSaved++;
  const filename = (isFinal && archivesSaved === 1)
   ? `爆款素材_${stamp}_${succeededItems}条.zip`
   : `爆款素材_${stamp}_第${archivesSaved}卷.zip`;
  onProgress({stage: 'packaging', completedItems: succeededItems + failedItems, totalItems, filesFetched, bytesFetched: totalBytes, archivesSaved, failedCount: failedItems});
  saveBlob(buildZipBlob(currentEntries), filename);
  currentEntries = [];
  currentBytes = 0;
  currentItemCount = 0;
 };

 onProgress({stage: 'downloading', completedItems: 0, totalItems, filesFetched: 0, bytesFetched: 0, archivesSaved: 0, failedCount: 0});

 for (let i = 0; i < items.length; i++) {
  if (signal?.aborted) throw new DOMException('已取消下载', 'AbortError');
  const row = items[i];
  const folder = materialFolderName(row, i, totalItems);
  const includePhoto = Boolean(row.canPhoto && Array.isArray(row.frames) && row.frames.length && mediaFilter !== 'video');
  const includeVideo = Boolean(row.canVideo && row.previewUrl && mediaFilter !== 'photo');
  const fileTasks = [];
  if (includePhoto) {
   for (const frame of row.frames) {
    fileTasks.push({
     kind: 'photo',
     label: `第 ${frame.index} 张图片`,
     url: resolveFrameDownloadUrl(row, frame),
     buildName: ext => `${String(frame.index).padStart(2, '0')}.${ext}`
    });
   }
  }
  if (includeVideo) {
   const videoBase = `${String(i + 1).padStart(totalItems >= 100 ? 3 : 2, '0')}_${sanitizeFileName(row.title || row.name, '视频', 32)}_v${row.ref?.version ?? 1}`;
   fileTasks.push({
    kind: 'video',
    label: '视频成片',
    url: row.previewUrl,
    buildName: ext => `${videoBase}.${ext}`
   });
  }

  const itemEntries = [];
  let itemBytes = 0;
  let itemMediaSuccess = 0;
  const itemFailures = [];

  if (fileTasks.length) {
   const settled = await runPool(fileTasks, concurrency, async task => {
    try {
     const fetched = await fetchBinary(task.url, fetchImpl, signal);
     const ext = resolveExtension(fetched.contentType, task.url, task.kind);
     return {ok: true, path: `${folder}/${task.buildName(ext)}`, bytes: fetched.bytes};
    } catch (error) {
     if (error?.name === 'AbortError' || signal?.aborted) throw error;
     return {ok: false, label: task.label, reason: error?.message || '文件读取失败'};
    }
   }, signal);
   for (const res of settled) {
    if (res.ok) {
     itemEntries.push({path: res.path, bytes: res.bytes, mtime: now});
     itemBytes += res.bytes.byteLength;
     totalBytes += res.bytes.byteLength;
     filesFetched++;
     itemMediaSuccess++;
    } else {
     itemFailures.push(`${res.label}：${res.reason}`);
    }
   }
  }

  if (!fileTasks.length || itemMediaSuccess === 0) {
   failedItems++;
   failures.push({
    materialId: materialId(row.ref),
    title: row.title || '',
    reason: itemFailures.join('；') || '该素材暂无可下载的媒体文件'
   });
  } else {
   const captionBytes = ENCODER.encode(formatCaptionFile(row, includePhoto));
   itemEntries.unshift({path: `${folder}/文案.txt`, bytes: captionBytes, mtime: now});
   itemBytes += captionBytes.byteLength;
   if (itemFailures.length) {
    failures.push({
     materialId: materialId(row.ref),
     title: row.title || '',
     reason: `部分文件失败：${itemFailures.join('；')}`
    });
   }
   if (currentItemCount > 0 && currentBytes + itemBytes > maxArchiveBytes) {
    flushArchive(false);
   }
   currentEntries.push(...itemEntries);
   currentBytes += itemBytes;
   currentItemCount++;
   succeededItems++;
  }

  onProgress({
   stage: 'downloading',
   completedItems: i + 1,
   totalItems,
   filesFetched,
   bytesFetched: totalBytes,
   archivesSaved,
   failedCount: failedItems
  });
 }

 if (succeededItems === 0) {
  throw new Error(`下载失败：${failures[0]?.reason || '所选素材均无法读取'}`);
 }

 if (failures.length) {
  const logText = [
   '以下素材在批量下载过程中存在读取失败：',
   '',
   ...failures.map((f, idx) => `${idx + 1}. [${f.materialId}] ${f.title} — ${f.reason}`)
  ].join('\n') + '\n';
  currentEntries.push({path: '下载失败记录.txt', bytes: ENCODER.encode(logText), mtime: now});
 }

 flushArchive(true);

 return {
  totalItems,
  succeededItems,
  failedItems,
  filesFetched,
  totalBytes,
  archivesSaved,
  failures
 };
}
