import { manageResearch } from './viral-categories.js';
import { dailyMonitor } from './viral-daily.js';
import { viralVideos } from './viral-videos.js';
import { viralTracks, WATCH, recordWatch, watchViral } from './viral-tracks.js';
import { hasPsychologyModule } from './psychology-permissions.js';
import { toPublicUser } from './auth.js';
import { json, readJson } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { fetchTikHubSecUid, fetchTikHubUserPosts } from './tikhub-video-source.js';
import { importSource as normalizeImportSource, fail } from '../../scripts/psychology-video-hit-contract.js';

export const BENCHMARKS_BASE = '/api/psychology-benchmarks';
const TRACKS_KV_KEY = 'psychology-content-tracks';
const AUTOMATION_KV_KEY = 'psychology-benchmarks-automation';
const BINDINGS_KV_KEY = 'psychology-benchmark-bindings';
const SECUID_CACHE_KEY = 'benchmark-tikhub-secuids';
const ACCOUNT_DIRECTORY_KEY = 'official-account-directory';

export const STYLE_PRESET_CATALOG = [
  { id: 'warm-chibi-1', label: 'Q漫暖纸风1（宝蓝卫衣男 + 珊瑚粉裙女）', fixedCharacter: true },
  { id: 'warm-chibi-2', label: 'Q漫暖纸风2（反戴帽橘夹克男 + 墨镜淡紫女）', fixedCharacter: true },
  { id: 'warm-chibi-3', label: 'Q漫暖纸风3（毛线帽姜黄外套男 + 丸子头酒红女）', fixedCharacter: true },
  { id: 'stickman-dialogue', label: '极简抽象火柴人（情景对话）', fixedCharacter: false },
  { id: 'suspense-25d', label: '2.5D暗黑悬疑（胶囊人/电影光影）', fixedCharacter: false },
  { id: 'follow-source', label: '无固定角色（跟随原片风格）', fixedCharacter: false },
];
const PLATFORMS = new Set(['tiktok', 'youtube']);
const RATIOS = new Set(['9:16', '16:9']);
const TRACK_RATIOS = new Set(['auto', '9:16', '16:9']);
const TASK_STATUSES = new Set(['pending', 'claimed', 'done', 'failed', 'skipped']);
const CLAIM_TTL_MS = 30 * 60 * 1000;

function normalizeAccountId(raw) {
  return String(raw || '').trim().replace(/^tiktok:/i, '').trim();
}

function normalizeAutomation(raw = {}) {
  return {
    autoScanEnabled: Boolean(raw?.autoScanEnabled),
    autoRemakeEnabled: Boolean(raw?.autoRemakeEnabled),
    updatedAt: Number(raw?.updatedAt || 0),
  };
}

async function loadAutomation(db) {
  return normalizeAutomation(await kvGet(db, AUTOMATION_KV_KEY, null));
}

async function saveAutomation(db, next) {
  const clean = normalizeAutomation({ ...next, updatedAt: Date.now() });
  await kvSet(db, AUTOMATION_KV_KEY, clean);
  return clean;
}

function normalizeBindingStore(raw = {}) {
  const bindings = {};
  if (raw?.bindings && typeof raw.bindings === 'object') {
    for (const [k, v] of Object.entries(raw.bindings)) {
      const bid = String(k || '').trim();
      const tid = normalizeAccountId(v);
      if (bid && tid) bindings[bid] = tid;
    }
  }
  const fetchConfigs = {};
  if (raw?.fetchConfigs && typeof raw.fetchConfigs === 'object') {
    for (const [k, v] of Object.entries(raw.fetchConfigs)) {
      const bid = String(k || '').trim();
      if (!bid || !v || typeof v !== 'object') continue;
      const fetchMode = v.fetchMode === 'once' ? 'once' : 'daily';
      const maxPages = Math.max(1, Math.min(20, Number(v.maxPages) || (fetchMode === 'once' ? 5 : 1)));
      const audioMode = v.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
      fetchConfigs[bid] = { fetchMode, maxPages, audioMode };
    }
  }
  const retiredAccountIds = [...new Set((Array.isArray(raw?.retiredAccountIds) ? raw.retiredAccountIds : []).map(normalizeAccountId).filter(Boolean))];
  return { bindings, fetchConfigs, retiredAccountIds, updatedAt: Number(raw?.updatedAt || 0) };
}

async function loadBindings(db) {
  return normalizeBindingStore(await kvGet(db, BINDINGS_KV_KEY, null));
}

async function saveBindings(db, next) {
  const clean = normalizeBindingStore({ ...next, updatedAt: Date.now() });
  await kvSet(db, BINDINGS_KV_KEY, clean);
  return clean;
}

function normalizeTrack(item = {}) {
  const id = normalizeImportSource(item.id || item.importSource || 'track');
  const name = String(item.name || id).trim().slice(0, 60) || id;
  const styleNote = String(item.styleNote || '').trim().slice(0, 300);
  const aspectRatio = TRACK_RATIOS.has(String(item.aspectRatio || 'auto')) ? String(item.aspectRatio || 'auto') : 'auto';
  const accountIds = [...new Set((Array.isArray(item.accountIds) ? item.accountIds : []).map(normalizeAccountId).filter(Boolean))];
  const enabled = item.enabled === false ? false : true;
  return {
    id,
    name,
    styleNote,
    aspectRatio,
    accountIds,
    enabled,
    createdAt: Number(item.createdAt || 0),
    updatedAt: Number(item.updatedAt || 0),
  };
}

async function loadTracks(db) {
  const saved = await kvGet(db, TRACKS_KV_KEY, null);
  const list = Array.isArray(saved?.tracks) ? saved.tracks : [];
  return list.map(normalizeTrack);
}

async function saveTracks(db, tracks) {
  const clean = tracks.map(normalizeTrack);
  await kvSet(db, TRACKS_KV_KEY, { version: 1, tracks: clean, updatedAt: Date.now() });
  return clean;
}

async function listDirectoryTikTokAccounts(db) {
  const saved = await kvGet(db, ACCOUNT_DIRECTORY_KEY, null);
  const rows = Array.isArray(saved?.accounts) ? saved.accounts : [];
  return rows.map((a) => {
    const id = normalizeAccountId(a.connectionId || a.id || a.schema || a.accountKey);
    const profile = a.profile || {};
    const username = String(profile.username || a.username || '').trim().replace(/^@/, '');
    const displayName = String(profile.displayName || a.displayName || '').trim();
    const avatarUrl = String(profile.avatarUrl || profile.profileImage || '').trim();
    const followers = a.followers ?? profile.followers ?? profile.followerCount ?? null;
    return {
      id,
      schema: a.schema || (id ? `tiktok:${id}` : ''),
      username,
      label: username ? `@${username}` : (a.label || displayName || id),
      displayName,
      avatarUrl,
      followers: typeof followers === 'number' && Number.isFinite(followers) ? followers : null,
    };
  }).filter((a) => a.id);
}

function makeTrackSlug(name, explicitId, existingIds) {
  if (explicitId) return normalizeImportSource(explicitId);
  const ascii = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
  const base = ascii && /^[a-z0-9]/.test(ascii) ? `track-${ascii}` : `track-${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}`;
  if (!existingIds.has(base)) return normalizeImportSource(base);
  return normalizeImportSource(`${base.slice(0, 48)}-${crypto.randomUUID().replaceAll('-', '').slice(0, 4)}`);
}

async function benchmarkUser(db, actor) {
  const row = actor?.id && await db.prepare('SELECT * FROM factory_users WHERE id=? AND active=1').bind(actor.id).first();
  const user = row && toPublicUser(row);
  if (!hasPsychologyModule(user, 'psychology-benchmarks', 'psychology-video-hits')) {
    fail('没有对标账号与复刻队列权限。', 403);
  }
  return user;
}

const isAdmin = (user) => user?.role === 'admin';

function cleanPlatform(value) {
  const platform = String(value || 'tiktok').trim().toLowerCase();
  if (!PLATFORMS.has(platform)) fail('仅支持 tiktok 或 youtube 平台。');
  return platform;
}

function cleanRatio(value) {
  const ratio = String(value || '9:16').trim();
  if (!RATIOS.has(ratio)) fail('画幅仅支持 9:16 或 16:9。');
  return ratio;
}

function cleanStylePreset(value, fallback = 'warm-chibi-1') {
  const preset = String(value ?? fallback).trim().slice(0, 64);
  if (!preset || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(preset)) {
    fail('风格预设仅支持 1–64 位英文、数字、点、下划线或短横线。');
  }
  return preset;
}

function normalizeHandle(rawHandle, rawUrl, platform) {
  let handle = String(rawHandle || '').trim();
  const profileUrl = String(rawUrl || '').trim();
  if (!handle && profileUrl) {
    try {
      const parsed = new URL(profileUrl);
      const tiktokMatch = parsed.pathname.match(/\/@([A-Za-z0-9._-]+)/);
      const ytMatch = parsed.pathname.match(/\/(?:@([A-Za-z0-9._-]+)|channel\/([A-Za-z0-9_-]+)|c\/([A-Za-z0-9._-]+))/);
      if (platform === 'tiktok' && tiktokMatch) handle = '@' + tiktokMatch[1];
      else if (platform === 'youtube' && ytMatch) handle = ytMatch[1] ? '@' + ytMatch[1] : (ytMatch[2] || ytMatch[3]);
    } catch {
      // handled below
    }
  }
  if (/^https?:\/\//i.test(handle)) {
    try {
      const parsed = new URL(handle);
      const m = parsed.pathname.match(/\/@([A-Za-z0-9._-]+)/) || parsed.pathname.match(/\/channel\/([A-Za-z0-9_-]+)/);
      if (m) handle = (parsed.pathname.includes('/@') ? '@' : '') + m[1];
    } catch {
      // handled below
    }
  }
  handle = handle.replace(/\s+/g, '').toLowerCase();
  if (!handle || handle.length > 80) fail('请输入有效的对标账号（如 @example）。');
  if (platform === 'tiktok' && !handle.startsWith('@')) handle = '@' + handle;
  const canonicalUrl = profileUrl || (platform === 'tiktok'
    ? `https://www.tiktok.com/${handle.startsWith('@') ? handle : '@' + handle}`
    : `https://www.youtube.com/${handle.startsWith('@') ? handle : '@' + handle}`);
  try {
    const parsed = new URL(canonicalUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) fail('主页链接必须是 http/https 地址。');
  } catch {
    fail('主页链接格式无效。');
  }
  return { handle, profileUrl: canonicalUrl.slice(0, 500) };
}

function cleanInt(value, fallback, min, max, label) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < min || num > max) {
    fail(`${label}须为 ${min}–${max} 的整数。`);
  }
  return num;
}

export function extractVideoIdentity(rawUrl, fallbackPlatform = 'tiktok') {
  const text = String(rawUrl || '').trim();
  if (!text) fail('请输入对标视频链接。');
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    fail('视频链接格式无效：' + text.slice(0, 80));
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail('视频链接必须是 http/https 地址。');
  const host = parsed.hostname.toLowerCase();
  if (host.includes('tiktok.com')) {
    const m = parsed.pathname.match(/\/(?:video|photo)\/(\d{6,30})/);
    const externalId = m ? `tt-${m[1]}` : `tt-${parsed.pathname.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'item'}`;
    return { platform: 'tiktok', externalId, videoUrl: parsed.href.slice(0, 1000) };
  }
  if (host.includes('youtube.com') || host === 'youtu.be') {
    const v = parsed.searchParams.get('v')
      || (host === 'youtu.be' ? parsed.pathname.slice(1).split('/')[0] : '')
      || (parsed.pathname.match(/\/shorts\/([A-Za-z0-9_-]{6,20})/)?.[1] || '');
    const externalId = v ? `yt-${v}` : `yt-${parsed.pathname.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'item'}`;
    return { platform: 'youtube', externalId, videoUrl: parsed.href.slice(0, 1000) };
  }
  const externalId = `${fallbackPlatform}-${parsed.pathname.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || Date.now()}`;
  return { platform: fallbackPlatform, externalId, videoUrl: parsed.href.slice(0, 1000) };
}

function publicAccount(row, bindingMap = {}, fetchConfigMap = {}) {
  const fc = fetchConfigMap[row.id] || {};
  const fetchMode = fc.fetchMode === 'once' ? 'once' : 'daily';
  const maxPages = Math.max(1, Math.min(20, Number(fc.maxPages) || (fetchMode === 'once' ? 5 : 1)));
  const audioMode = fc.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerUsername: row.owner_username || '',
    platform: row.platform,
    handle: row.handle,
    displayName: row.display_name || '',
    profileUrl: row.profile_url || '',
    importSource: row.import_source,
    stylePreset: row.style_preset,
    targetAccountId: bindingMap[row.id] || '',
    fetchMode,
    maxPages,
    audioMode,
    aspectRatio: row.aspect_ratio,
    minViews: Number(row.min_views || 0),
    minDurationSec: Number(row.min_duration_sec || 0),
    maxDailyItems: Number(row.max_daily_items || 5),
    autoEnableReady: Boolean(row.auto_enable_ready),
    enabled: Boolean(row.enabled),
    notes: row.notes || '',
    lastSyncedAt: Number(row.last_synced_at || 0),
    pendingCount: Number(row.pending_count || 0),
    claimedCount: Number(row.claimed_count || 0),
    doneCount: Number(row.done_count || 0),
    failedCount: Number(row.failed_count || 0),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

function publicTask(row, bindingMap = {}, fetchConfigMap = {}) {
  const fc = row.benchmark_account_id ? (fetchConfigMap[row.benchmark_account_id] || {}) : {};
  const audioMode = fc.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerUsername: row.owner_username || '',
    benchmarkAccountId: row.benchmark_account_id || '',
    benchmarkHandle: row.benchmark_handle || '',
    targetAccountId: row.benchmark_account_id ? (bindingMap[row.benchmark_account_id] || '') : '',
    audioMode,
    platform: row.platform,
    externalId: row.external_id,
    videoUrl: row.video_url,
    title: row.title || '',
    caption: row.caption || '',
    playCount: Number(row.play_count || 0),
    durationSec: Number(row.duration_sec || 0),
    importSource: row.import_source,
    stylePreset: row.style_preset,
    aspectRatio: row.aspect_ratio,
    autoEnableReady: Boolean(row.auto_enable_ready),
    status: row.status,
    claimedBy: row.claimed_by || '',
    claimedAt: Number(row.claimed_at || 0),
    videoHitSourceId: row.video_hit_source_id || '',
    videoHitVersion: Number(row.video_hit_version || 0),
    error: row.error || '',
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0)
  };
}

async function loadOwnedAccount(db, id, user) {
  const row = await db.prepare('SELECT * FROM psychology_benchmark_accounts WHERE id=? AND (owner_id=? OR ?=1)')
    .bind(id, user.id, Number(isAdmin(user))).first();
  if (!row) fail('对标账号不存在或无权操作。', 404);
  return row;
}

async function loadOwnedTask(db, id, user) {
  const row = await db.prepare('SELECT * FROM psychology_remake_tasks WHERE id=? AND (owner_id=? OR ?=1)')
    .bind(id, user.id, Number(isAdmin(user))).first();
  if (!row) fail('待复刻任务不存在或无权操作。', 404);
  return row;
}

export async function handlePsychologyBenchmarks(request, env, url, session) {
  if (!url.pathname.startsWith(BENCHMARKS_BASE)) return null;
  const user = await benchmarkUser(env.DB, session?.user);
  if (!['GET', 'HEAD'].includes(request.method)
    && ((request.headers.get('origin') && request.headers.get('origin') !== url.origin)
      || request.headers.get('sec-fetch-site') === 'cross-site')) {
    fail('不允许跨站修改。', 403);
  }
  const db = env.DB;
  const path = url.pathname.slice(BENCHMARKS_BASE.length);
  if (path.startsWith('/viral/manage/')) return manageResearch(request,db,user,path.slice('/viral/manage/'.length));
  if (path.startsWith('/viral/daily/')) return dailyMonitor(request,db,user,path.slice('/viral/daily/'.length));
  if (path === '/viral/videos') return viralVideos(request, env.DB, user, url);
  if (path === '/viral/watch') return watchViral(request, db, user);
  if (path === '/viral') return viralTracks(request, db, user, (await loadAutomation(db)).autoScanEnabled);
  const adminFlag = Number(isAdmin(user));

  // GET /api/psychology-benchmarks — overview of accounts, facets, summary & remake queue
  if (path === '' && request.method === 'GET') {
    const statusFilter = String(url.searchParams.get('status') || 'all').trim();
    if (statusFilter !== 'all' && !TASK_STATUSES.has(statusFilter)) fail('任务状态筛选无效。');
    const importer = url.searchParams.get('importSource') ? normalizeImportSource(url.searchParams.get('importSource')) : '';
    const accountFilter = String(url.searchParams.get('benchmarkAccountId') || '').trim();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 100);
    const enabledOnly = url.searchParams.get('enabledOnly') === '1';

    const [accountsRes, tasksRes, summaryRow, facetsRes] = await Promise.all([
      db.prepare(`
        SELECT a.*,
          (SELECT username FROM factory_users u WHERE u.id=a.owner_id) owner_username,
          (SELECT COUNT(*) FROM psychology_remake_tasks t WHERE t.benchmark_account_id=a.id AND t.status='pending') pending_count,
          (SELECT COUNT(*) FROM psychology_remake_tasks t WHERE t.benchmark_account_id=a.id AND t.status='claimed') claimed_count,
          (SELECT COUNT(*) FROM psychology_remake_tasks t WHERE t.benchmark_account_id=a.id AND t.status='done') done_count,
          (SELECT COUNT(*) FROM psychology_remake_tasks t WHERE t.benchmark_account_id=a.id AND t.status='failed') failed_count
        FROM psychology_benchmark_accounts a
        WHERE (a.owner_id=? OR ?=1)
          AND (?=0 OR a.enabled=1)
          AND (?='' OR a.import_source=?)
        ORDER BY a.enabled DESC, a.updated_at DESC, a.id
      `).bind(user.id, adminFlag, Number(enabledOnly), importer, importer).all(),
      db.prepare(`
        SELECT t.*,
          (SELECT username FROM factory_users u WHERE u.id=t.owner_id) owner_username,
          (SELECT handle FROM psychology_benchmark_accounts a WHERE a.id=t.benchmark_account_id) benchmark_handle
        FROM psychology_remake_tasks t
        WHERE (t.owner_id=? OR ?=1)
          AND (?='all' OR t.status=?)
          AND (?='' OR t.import_source=?)
          AND (?='' OR t.benchmark_account_id=?)
          AND (?='' OR t.title LIKE ? OR t.video_url LIKE ? OR t.external_id LIKE ?)
        ORDER BY CASE t.status WHEN 'pending' THEN 0 WHEN 'claimed' THEN 1 WHEN 'failed' THEN 2 WHEN 'done' THEN 3 ELSE 4 END, t.created_at DESC
        LIMIT 100
      `).bind(user.id, adminFlag, statusFilter, statusFilter, importer, importer, accountFilter, accountFilter, q, `%${q}%`, `%${q}%`, `%${q}%`).all(),
      db.prepare(`
        SELECT
          (SELECT COUNT(*) FROM psychology_benchmark_accounts a WHERE (a.owner_id=? OR ?=1) AND a.enabled=1) enabled_accounts,
          (SELECT COUNT(*) FROM psychology_benchmark_accounts a WHERE (a.owner_id=? OR ?=1)) total_accounts,
          SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) pending,
          SUM(CASE WHEN status='claimed' THEN 1 ELSE 0 END) claimed,
          SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) done,
          SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) failed
        FROM psychology_remake_tasks
        WHERE (owner_id=? OR ?=1)
      `).bind(user.id, adminFlag, user.id, adminFlag, user.id, adminFlag).first(),
      db.prepare(`
        SELECT import_source value, COUNT(*) total
        FROM (
          SELECT import_source FROM psychology_benchmark_accounts WHERE (owner_id=? OR ?=1)
          UNION ALL
          SELECT import_source FROM psychology_remake_tasks WHERE (owner_id=? OR ?=1)
        )
        GROUP BY import_source
        ORDER BY total DESC, import_source ASC
      `).bind(user.id, adminFlag, user.id, adminFlag).all()
    ]);

    const [tracks, automation, bindingStore, tiktokAccounts] = await Promise.all([
      loadTracks(db),
      loadAutomation(db),
      loadBindings(db),
      listDirectoryTikTokAccounts(db),
    ]);
    const bindingMap = bindingStore.bindings || {};
    const fetchConfigMap = bindingStore.fetchConfigs || {};
    const retiredSet = new Set(bindingStore.retiredAccountIds || []);
    const publicAccounts = (accountsRes.results || []).map((r) => publicAccount(r, bindingMap, fetchConfigMap));
    const publicTasks = (tasksRes.results || []).map((r) => publicTask(r, bindingMap, bindingStore.fetchConfigs));
    const sourceRouting = {};
    for (const t of publicTasks) {
      if (t.videoHitSourceId && !sourceRouting[t.videoHitSourceId]) {
        sourceRouting[t.videoHitSourceId] = {
          benchmarkAccountId: t.benchmarkAccountId,
          benchmarkHandle: t.benchmarkHandle,
          targetAccountId: t.targetAccountId,
          stylePreset: t.stylePreset,
        };
      }
    }
    return json({
      summary: {
        enabledAccounts: Number(summaryRow?.enabled_accounts || 0),
        totalAccounts: Number(summaryRow?.total_accounts || 0),
        pending: Number(summaryRow?.pending || 0),
        claimed: Number(summaryRow?.claimed || 0),
        done: Number(summaryRow?.done || 0),
        failed: Number(summaryRow?.failed || 0)
      },
      automation,
      tracks,
      stylePresets: STYLE_PRESET_CATALOG,
      retiredAccountIds: bindingStore.retiredAccountIds || [],
      tiktokAccounts: tiktokAccounts.map((a) => ({ ...a, retired: retiredSet.has(a.id) })),
      sourceRouting,
      importSources: (facetsRes.results || []).map((r) => ({ value: r.value, total: Number(r.total || 0) })),
      accounts: publicAccounts,
      tasks: publicTasks
    });
  }

  // GET / PATCH /api/psychology-benchmarks/automation — global automation master switches (default OFF)
  if (path === '/automation') {
    if (request.method === 'GET') return json({ ok: true, automation: await loadAutomation(db) });
    if (request.method === 'PATCH') {
      const current = await loadAutomation(db);
      const body = await readJson(request);
      const next = await saveAutomation(db, {
        autoScanEnabled: body.autoScanEnabled !== undefined ? Boolean(body.autoScanEnabled) : current.autoScanEnabled,
        autoRemakeEnabled: body.autoRemakeEnabled !== undefined ? Boolean(body.autoRemakeEnabled) : current.autoRemakeEnabled,
      });
      return json({ ok: true, automation: next });
    }
    fail('请求方法无效。', 405);
  }

  // GET / POST /api/psychology-benchmarks/tracks — Content Tracks + 1-to-1 bindings & style presets
  if (path === '/tracks' && request.method === 'GET') {
    const [tracks, tiktokAccounts, bindingStore, linkedTasksRes, linkedAccsRes] = await Promise.all([
      loadTracks(db),
      listDirectoryTikTokAccounts(db),
      loadBindings(db),
      db.prepare(`
        SELECT t.video_hit_source_id, t.benchmark_account_id, t.style_preset,
          (SELECT handle FROM psychology_benchmark_accounts a WHERE a.id=t.benchmark_account_id) benchmark_handle
        FROM psychology_remake_tasks t
        WHERE (t.owner_id=? OR ?=1) AND t.video_hit_source_id!=''
        ORDER BY t.updated_at DESC
        LIMIT 300
      `).bind(user.id, adminFlag).all(),
      db.prepare(`
        SELECT id, handle, import_source, style_preset
        FROM psychology_benchmark_accounts
        WHERE (owner_id=? OR ?=1)
      `).bind(user.id, adminFlag).all(),
    ]);
    const bindingMap = bindingStore.bindings || {};
    const retiredSet = new Set(bindingStore.retiredAccountIds || []);
    const sourceRouting = {};
    for (const r of (linkedTasksRes.results || [])) {
      if (r.video_hit_source_id && !sourceRouting[r.video_hit_source_id]) {
        sourceRouting[r.video_hit_source_id] = {
          benchmarkAccountId: r.benchmark_account_id || '',
          benchmarkHandle: r.benchmark_handle || '',
          targetAccountId: r.benchmark_account_id ? (bindingMap[r.benchmark_account_id] || '') : '',
          stylePreset: r.style_preset || '',
        };
      }
    }
    const trackPrimaryTarget = {};
    for (const a of (linkedAccsRes.results || [])) {
      const tid = bindingMap[a.id] || '';
      if (tid && !trackPrimaryTarget[a.import_source]) {
        trackPrimaryTarget[a.import_source] = {
          benchmarkAccountId: a.id,
          benchmarkHandle: a.handle,
          targetAccountId: tid,
          stylePreset: a.style_preset || '',
        };
      }
    }
    return json({
      tracks,
      accounts: tiktokAccounts.map((a) => ({ ...a, retired: retiredSet.has(a.id) })),
      stylePresets: STYLE_PRESET_CATALOG,
      bindings: bindingMap,
      retiredAccountIds: bindingStore.retiredAccountIds || [],
      sourceRouting,
      trackPrimaryTarget,
    });
  }
  if (path === '/tracks' && request.method === 'POST') {
    const body = await readJson(request);
    const name = String(body.name || '').trim().slice(0, 60);
    if (!name) fail('请输入赛道名称（例如：2D悬疑赛道）。');
    const tracks = await loadTracks(db);
    if (tracks.some((t) => t.name.toLowerCase() === name.toLowerCase())) fail('已存在同名赛道，请换一个名称。', 409);
    const existingIds = new Set(tracks.map((t) => t.id));
    const id = makeTrackSlug(name, body.id, existingIds);
    if (existingIds.has(id)) fail('赛道标识已存在。', 409);
    const now = Date.now();
    const created = normalizeTrack({
      id,
      name,
      styleNote: body.styleNote || '',
      aspectRatio: body.aspectRatio || 'auto',
      accountIds: Array.isArray(body.accountIds) ? body.accountIds : [],
      createdAt: now,
      updatedAt: now,
    });
    const next = await saveTracks(db, [created, ...tracks]);
    return json({ ok: true, track: created, tracks: next }, 201);
  }
  const trackMatch = path.match(/^\/tracks\/([a-zA-Z0-9._-]+)$/);
  if (trackMatch) {
    const trackId = decodeURIComponent(trackMatch[1]);
    const tracks = await loadTracks(db);
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx < 0) fail('赛道不存在。', 404);
    if (request.method === 'PATCH') {
      const body = await readJson(request);
      const current = tracks[idx];
      const nextName = body.name !== undefined ? String(body.name || '').trim().slice(0, 60) : current.name;
      if (!nextName) fail('赛道名称不能为空。');
      if (tracks.some((t, i) => i !== idx && t.name.toLowerCase() === nextName.toLowerCase())) fail('已存在同名赛道。', 409);
      const updated = normalizeTrack({
        ...current,
        name: nextName,
        styleNote: body.styleNote !== undefined ? body.styleNote : current.styleNote,
        aspectRatio: body.aspectRatio !== undefined ? body.aspectRatio : current.aspectRatio,
        accountIds: Array.isArray(body.accountIds) ? body.accountIds : current.accountIds,
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
        updatedAt: Date.now(),
      });
      tracks[idx] = updated;
      const next = await saveTracks(db, tracks);
      return json({ ok: true, track: updated, tracks: next });
    }
    if (request.method === 'DELETE') {
      const next = await saveTracks(db, tracks.filter((t) => t.id !== trackId));
      return json({ ok: true, id: trackId, deleted: true, tracks: next });
    }
    fail('请求方法无效。', 405);
  }

  // POST /api/psychology-benchmarks/tasks/batch — bulk enqueue viral video URLs into a Track
  if (path === '/tasks/batch' && request.method === 'POST') {
    const body = await readJson(request);
    const importSource = normalizeImportSource(body.importSource || 'warm-chibi-1');
    const rawUrls = Array.isArray(body.urls)
      ? body.urls
      : String(body.urlsText || '').split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean);
    const uniqueUrls = [...new Set(rawUrls.map((u) => String(u || '').trim()).filter(Boolean))].slice(0, 50);
    if (!uniqueUrls.length) fail('请至少粘贴一条视频链接。');
    const tracks = await loadTracks(db);
    const track = tracks.find((t) => t.id === importSource);
    const defaultRatio = body.aspectRatio && RATIOS.has(body.aspectRatio)
      ? body.aspectRatio
      : (track && RATIOS.has(track.aspectRatio) ? track.aspectRatio : '16:9');
    const stylePreset = cleanStylePreset(body.stylePreset, importSource);
    const now = Date.now();
    let created = 0;
    let skipped = 0;
    const errors = [];
    for (const rawUrl of uniqueUrls) {
      try {
        const { platform, externalId, videoUrl } = extractVideoIdentity(rawUrl, 'tiktok');
        const id = 'rt-' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
        await db.prepare(`
          INSERT INTO psychology_remake_tasks (
            id, owner_id, benchmark_account_id, platform, import_source, style_preset, aspect_ratio,
            external_id, video_url, title, play_count, duration_sec, status, claimed_by, claimed_at,
            video_hit_source_id, video_hit_version, error, created_at, updated_at
          ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, '', 0, 0, 'pending', '', 0, '', 0, '', ?, ?)
        `).bind(id, user.id, platform, importSource, stylePreset, defaultRatio, externalId, videoUrl, now, now).run();
        created += 1;
      } catch (err) {
        if (/UNIQUE constraint/i.test(String(err.message))) skipped += 1;
        else errors.push(`${rawUrl.slice(0, 60)}: ${err.message}`);
      }
    }
    return json({ ok: true, created, skipped, errors }, created ? 201 : 200);
  }

  // POST /api/psychology-benchmarks/accounts
  if (path === '/accounts' && request.method === 'POST') {
    const body = await readJson(request);
    const platform = cleanPlatform(body.platform);
    const { handle, profileUrl } = normalizeHandle(body.handle, body.profileUrl, platform);
    const importSource = normalizeImportSource(body.importSource || 'warm-chibi-1');
    const stylePreset = cleanStylePreset(body.stylePreset, importSource);
    const aspectRatio = cleanRatio(body.aspectRatio);
    const minViews = cleanInt(body.minViews, 100000, 0, 1000000000, '最低播放量');
    const minDurationSec = cleanInt(body.minDurationSec, 0, 0, 7200, '最小时长');
    const maxDailyItems = cleanInt(body.maxDailyItems, 5, 1, 100, '每日抓取上限');
    const autoEnableReady = body.autoEnableReady ? 1 : 0;
    const enabled = body.enabled === false ? 0 : 1;
    const displayName = String(body.displayName || '').trim().slice(0, 80);
    const notes = String(body.notes || '').trim().slice(0, 300);
    const targetAccountId = normalizeAccountId(body.targetAccountId || '');
    const now = Date.now();
    const id = 'bm-' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
    try {
      await db.prepare(`
        INSERT INTO psychology_benchmark_accounts (
          id, owner_id, platform, handle, display_name, profile_url, import_source, style_preset,
          aspect_ratio, min_views, min_duration_sec, max_daily_items, auto_enable_ready, enabled,
          notes, last_synced_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).bind(
        id, user.id, platform, handle, displayName, profileUrl, importSource, stylePreset,
        aspectRatio, minViews, minDurationSec, maxDailyItems, autoEnableReady, enabled, notes, now, now
      ).run();
    } catch (error) {
      if (/UNIQUE constraint/i.test(String(error.message))) {
        fail('同一赛道下已添加过该对标账号，请直接编辑原记录。', 409);
      }
      throw error;
    }
    const bindingStore = await loadBindings(db);
    let bindingDirty = false;
    if (targetAccountId) {
      bindingStore.bindings[id] = targetAccountId;
      bindingStore.retiredAccountIds = bindingStore.retiredAccountIds.filter((x) => x !== targetAccountId);
      bindingDirty = true;
    }
    const fetchMode = body.fetchMode === 'once' ? 'once' : 'daily';
    const maxPages = cleanInt(body.maxPages, fetchMode === 'once' ? 5 : 1, 1, 20, '请求页数');
    const audioMode = body.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original';
    bindingStore.fetchConfigs[id] = { fetchMode, maxPages, audioMode };
    bindingDirty = true;
    if (bindingDirty) await saveBindings(db, bindingStore);
    const created = await db.prepare('SELECT * FROM psychology_benchmark_accounts WHERE id=?').bind(id).first();
    return json({ ok: true, account: publicAccount(created, bindingStore.bindings, bindingStore.fetchConfigs) }, 201);
  }

  const accountMatch = path.match(/^\/accounts\/(bm-[a-f0-9]{24})$/);
  if (accountMatch) {
    const existing = await loadOwnedAccount(db, accountMatch[1], user);
    if (request.method === 'PATCH') {
      const body = await readJson(request);
      const platform = body.platform !== undefined ? cleanPlatform(body.platform) : existing.platform;
      const normalized = (body.handle !== undefined || body.profileUrl !== undefined)
        ? normalizeHandle(body.handle ?? existing.handle, body.profileUrl ?? existing.profile_url, platform)
        : { handle: existing.handle, profileUrl: existing.profile_url };
      const importSource = body.importSource !== undefined ? normalizeImportSource(body.importSource) : existing.import_source;
      const stylePreset = body.stylePreset !== undefined ? cleanStylePreset(body.stylePreset, importSource) : existing.style_preset;
      const aspectRatio = body.aspectRatio !== undefined ? cleanRatio(body.aspectRatio) : existing.aspect_ratio;
      const minViews = body.minViews !== undefined ? cleanInt(body.minViews, existing.min_views, 0, 1000000000, '最低播放量') : existing.min_views;
      const minDurationSec = body.minDurationSec !== undefined ? cleanInt(body.minDurationSec, existing.min_duration_sec, 0, 7200, '最小时长') : existing.min_duration_sec;
      const maxDailyItems = body.maxDailyItems !== undefined ? cleanInt(body.maxDailyItems, existing.max_daily_items, 1, 100, '每日抓取上限') : existing.max_daily_items;
      const autoEnableReady = body.autoEnableReady !== undefined ? (body.autoEnableReady ? 1 : 0) : existing.auto_enable_ready;
      const enabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled;
      const displayName = body.displayName !== undefined ? String(body.displayName || '').trim().slice(0, 80) : existing.display_name;
      const notes = body.notes !== undefined ? String(body.notes || '').trim().slice(0, 300) : existing.notes;
      const lastSyncedAt = body.markSynced ? Date.now() : existing.last_synced_at;
      const now = Date.now();
      try {
        await db.prepare(`
          UPDATE psychology_benchmark_accounts
          SET platform=?, handle=?, display_name=?, profile_url=?, import_source=?, style_preset=?,
              aspect_ratio=?, min_views=?, min_duration_sec=?, max_daily_items=?, auto_enable_ready=?,
              enabled=?, notes=?, last_synced_at=?, updated_at=?
          WHERE id=?
        `).bind(
          platform, normalized.handle, displayName, normalized.profileUrl, importSource, stylePreset,
          aspectRatio, minViews, minDurationSec, maxDailyItems, autoEnableReady, enabled, notes, lastSyncedAt, now, existing.id
        ).run();
      } catch (error) {
        if (/UNIQUE constraint/i.test(String(error.message))) {
          fail('同一赛道下已存在相同对标账号。', 409);
        }
        throw error;
      }
      const bindingStore = await loadBindings(db);
      let bindingDirty = false;
      if (body.targetAccountId !== undefined) {
        const prevTarget = bindingStore.bindings[existing.id] || '';
        const nextTarget = normalizeAccountId(body.targetAccountId || '');
        if (nextTarget) {
          bindingStore.bindings[existing.id] = nextTarget;
          bindingStore.retiredAccountIds = bindingStore.retiredAccountIds.filter((x) => x !== nextTarget);
        } else {
          delete bindingStore.bindings[existing.id];
        }
        if (body.retirePreviousAccount && prevTarget && prevTarget !== nextTarget) {
          bindingStore.retiredAccountIds = [...new Set([...bindingStore.retiredAccountIds, prevTarget])];
        }
        bindingDirty = true;
      }
      if (body.fetchMode !== undefined || body.maxPages !== undefined || body.audioMode !== undefined) {
        const prevFc = bindingStore.fetchConfigs[existing.id] || { fetchMode: 'daily', maxPages: 1, audioMode: 'keep_original' };
        const nextMode = body.fetchMode !== undefined ? (body.fetchMode === 'once' ? 'once' : 'daily') : prevFc.fetchMode;
        const nextPages = body.maxPages !== undefined
          ? cleanInt(body.maxPages, nextMode === 'once' ? 5 : 1, 1, 20, '请求页数')
          : prevFc.maxPages;
        const nextAudioMode = body.audioMode !== undefined
          ? (body.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original')
          : (prevFc.audioMode === 'elevenlabs_en' ? 'elevenlabs_en' : 'keep_original');
        bindingStore.fetchConfigs[existing.id] = { fetchMode: nextMode, maxPages: nextPages, audioMode: nextAudioMode };
        bindingDirty = true;
      }
      if (bindingDirty) await saveBindings(db, bindingStore);
      const updated = await db.prepare('SELECT * FROM psychology_benchmark_accounts WHERE id=?').bind(existing.id).first();
      return json({ ok: true, account: publicAccount(updated, bindingStore.bindings, bindingStore.fetchConfigs) });
    }
    if (request.method === 'DELETE') {
      const bindingStore = await loadBindings(db);
      if (bindingStore.bindings[existing.id] || bindingStore.fetchConfigs[existing.id]) {
        delete bindingStore.bindings[existing.id];
        delete bindingStore.fetchConfigs[existing.id];
        await saveBindings(db, bindingStore);
      }
      await db.batch([
        db.prepare("UPDATE psychology_remake_tasks SET benchmark_account_id='' WHERE benchmark_account_id=?").bind(existing.id),
        db.prepare('DELETE FROM psychology_benchmark_accounts WHERE id=?').bind(existing.id)
      ]);
      return json({ ok: true, id: existing.id, deleted: true });
    }
    fail('请求方法无效。', 405);
  }

  // POST /api/psychology-benchmarks/tasks — enqueue 1–50 benchmark videos (manual paste or scraper batch)
  if (path === '/tasks' && request.method === 'POST') {
    const body = await readJson(request);
    const rawItems = Array.isArray(body.items) ? body.items : [body];
    if (!rawItems.length || rawItems.length > 50) fail('每次请录入 1–50 条对标视频。');

    let defaultAccount = null;
    if (body.benchmarkAccountId) {
      defaultAccount = await loadOwnedAccount(db, String(body.benchmarkAccountId).trim(), user);
    }

    const now = Date.now();
    const created = [];
    const duplicates = [];
    for (const item of rawItems) {
      const account = item.benchmarkAccountId && item.benchmarkAccountId !== defaultAccount?.id
        ? await loadOwnedAccount(db, String(item.benchmarkAccountId).trim(), user)
        : defaultAccount;
      const fallbackPlatform = item.platform ? cleanPlatform(item.platform) : (account?.platform || 'tiktok');
      const identity = extractVideoIdentity(item.videoUrl || item.url, fallbackPlatform);
      const externalId = String(item.externalId || identity.externalId).trim().slice(0, 100);
      const importSource = normalizeImportSource(item.importSource || account?.import_source || body.importSource || 'warm-chibi-1');
      const stylePreset = cleanStylePreset(item.stylePreset ?? account?.style_preset ?? body.stylePreset, importSource);
      const aspectRatio = cleanRatio(item.aspectRatio || account?.aspect_ratio || body.aspectRatio || '9:16');
      const autoEnableReady = item.autoEnableReady !== undefined
        ? (item.autoEnableReady ? 1 : 0)
        : (account ? Number(account.auto_enable_ready) : (body.autoEnableReady ? 1 : 0));
      const title = String(item.title || '').trim().slice(0, 200);
      const caption = String(item.caption || '').trim().slice(0, 2200);
      const playCount = cleanInt(item.playCount, 0, 0, 2000000000, '播放量');
      const durationSec = cleanInt(item.durationSec, 0, 0, 14400, '时长');
      const taskOwnerId = account?.owner_id || user.id;
      const id = 'rt-' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
      const res = await db.prepare(`
        INSERT OR IGNORE INTO psychology_remake_tasks (
          id, owner_id, benchmark_account_id, platform, external_id, video_url, title, caption,
          play_count, duration_sec, import_source, style_preset, aspect_ratio, auto_enable_ready,
          status, claimed_by, claimed_at, video_hit_source_id, video_hit_version, error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', 0, '', 0, '', ?, ?)
      `).bind(
        id, taskOwnerId, account?.id || '', identity.platform, externalId, identity.videoUrl,
        title, caption, playCount, durationSec, importSource, stylePreset, aspectRatio, autoEnableReady, now, now
      ).run();
      if (res.meta?.changes) {
        const row = await db.prepare('SELECT * FROM psychology_remake_tasks WHERE id=?').bind(id).first();
        created.push(publicTask(row));
      } else {
        duplicates.push({ externalId, importSource, videoUrl: identity.videoUrl });
      }
    }
    if (defaultAccount && body.markSynced) {
      await db.prepare('UPDATE psychology_benchmark_accounts SET last_synced_at=?, updated_at=? WHERE id=?')
        .bind(now, now, defaultAccount.id).run();
    }
    return json({ ok: true, createdCount: created.length, duplicateCount: duplicates.length, tasks: created, duplicates }, created.length ? 201 : 200);
  }

  // POST /api/psychology-benchmarks/tasks/claim — atomically claim next pending task for local worker
  if (path === '/tasks/claim' && request.method === 'POST') {
    const body = await readJson(request);
    const workerId = String(body.workerId || user.username || 'local-worker').trim().slice(0, 80);
    const importer = body.importSource ? normalizeImportSource(body.importSource) : '';
    const stylePreset = body.stylePreset ? cleanStylePreset(body.stylePreset) : '';
    const aspectRatio = body.aspectRatio ? cleanRatio(body.aspectRatio) : '';
    const now = Date.now();
    const staleBefore = now - CLAIM_TTL_MS;

    // Release stale claims older than 30 minutes back to pending
    await db.prepare(`
      UPDATE psychology_remake_tasks
      SET status='pending', claimed_by='', claimed_at=0, updated_at=?
      WHERE status='claimed' AND claimed_at>0 AND claimed_at<=?
    `).bind(now, staleBefore).run();

    const tracks = await loadTracks(db);
    const disabledTrackIds = new Set(tracks.filter((t) => !t.enabled).map((t) => t.id));
    const candidatesRes = await db.prepare(`
      SELECT id, import_source FROM psychology_remake_tasks
      WHERE (owner_id=? OR ?=1)
        AND status='pending'
        AND (?='' OR import_source=?)
        AND (?='' OR style_preset=?)
        AND (?='' OR aspect_ratio=?)
      ORDER BY play_count DESC, created_at ASC
      LIMIT 30
    `).bind(user.id, adminFlag, importer, importer, stylePreset, stylePreset, aspectRatio, aspectRatio).all();
    const candidate = (candidatesRes.results || []).find((r) => !disabledTrackIds.has(r.import_source)) || null;

    if (!candidate) return json({ ok: true, task: null });

    const claimed = await db.prepare(`
      UPDATE psychology_remake_tasks
      SET status='claimed', claimed_by=?, claimed_at=?, error='', updated_at=?
      WHERE id=? AND status='pending'
    `).bind(workerId, now, now, candidate.id).run();

    if (!claimed.meta?.changes) return json({ ok: true, task: null });
    const row = await db.prepare(`
      SELECT t.*, (SELECT handle FROM psychology_benchmark_accounts a WHERE a.id=t.benchmark_account_id) benchmark_handle
      FROM psychology_remake_tasks t WHERE t.id=?
    `).bind(candidate.id).first();
    const bindingStore = await loadBindings(db);
    return json({ ok: true, task: publicTask(row, bindingStore.bindings, bindingStore.fetchConfigs) });
  }

  // POST /api/psychology-benchmarks/tasks/:id/complete — worker marks task done or failed
  const completeMatch = path.match(/^\/tasks\/(rt-[a-f0-9]{24})\/complete$/);
  if (completeMatch && request.method === 'POST') {
    const task = await loadOwnedTask(db, completeMatch[1], user);
    const body = await readJson(request);
    const nextStatus = String(body.status || 'done').trim();
    if (!['done', 'failed', 'pending'].includes(nextStatus)) fail('完成状态仅支持 done、failed 或 pending。');
    const videoHitSourceId = String(body.videoHitSourceId || task.video_hit_source_id || '').trim().slice(0, 64);
    const videoHitVersion = body.videoHitVersion !== undefined ? cleanInt(body.videoHitVersion, 0, 0, 2147483647, '版本号') : task.video_hit_version;
    const error = nextStatus === 'failed' ? String(body.error || '本地复刻失败').trim().slice(0, 500) : '';
    const now = Date.now();
    await db.prepare(`
      UPDATE psychology_remake_tasks
      SET status=?, video_hit_source_id=?, video_hit_version=?, error=?,
          claimed_by=CASE WHEN ?='pending' THEN '' ELSE claimed_by END,
          claimed_at=CASE WHEN ?='pending' THEN 0 ELSE claimed_at END,
          updated_at=?
      WHERE id=?
    `).bind(nextStatus, videoHitSourceId, videoHitVersion, error, nextStatus, nextStatus, now, task.id).run();
    const updated = await db.prepare('SELECT * FROM psychology_remake_tasks WHERE id=?').bind(task.id).first();
    return json({ ok: true, task: publicTask(updated) });
  }

  // POST /api/psychology-benchmarks/sync — scan enabled TikTok benchmark accounts via TikHub
  if (path === '/sync' && request.method === 'POST') {
    const body = await readJson(request).catch(() => ({}));
    const importer = body.importSource ? normalizeImportSource(body.importSource) : '';
    const mode = body.mode === 'history' ? 'history' : 'recent';
    const result = await syncAllBenchmarkAccounts(env, { ownerId: user.id, admin: isAdmin(user), importSource: importer, mode });
    return json(result);
  }

  // POST /api/psychology-benchmarks/accounts/:id/sync — scan a single benchmark account via TikHub
  const syncAccMatch = path.match(/^\/accounts\/(bm-[a-f0-9]{24})\/sync$/);
  if (syncAccMatch && request.method === 'POST') {
    const account = await loadOwnedAccount(db, syncAccMatch[1], user);
    const body = await readJson(request).catch(() => ({}));
    const mode = body.mode === 'history' ? 'history' : (body.mode === 'recent' ? 'recent' : 'auto');
    const maxPages = body.maxPages ? cleanInt(body.maxPages, 5, 1, 20, '请求页数') : 0;
    const result = await syncAllBenchmarkAccounts(env, { ownerId: user.id, admin: isAdmin(user), accountId: account.id, mode, maxPages });
    return json(result);
  }

  // POST /api/psychology-benchmarks/tasks/requeue-by-source — reject rendered video and requeue original task for remake
  if (path === '/tasks/requeue-by-source' && request.method === 'POST') {
    const body = await readJson(request).catch(() => ({}));
    const sourceId = String(body.sourceId || '').trim().slice(0, 64);
    const reason = String(body.reason || '人工审核不满意，打回重新生成').trim().slice(0, 300);
    if (!sourceId) fail('缺少 sourceId。');
    const now = Date.now();
    const existing = await db.prepare(
      'SELECT * FROM psychology_remake_tasks WHERE video_hit_source_id=? AND (owner_id=? OR ?=1) ORDER BY updated_at DESC LIMIT 1'
    ).bind(sourceId, user.id, adminFlag).first();
    if (existing) {
      await db.prepare(`
        UPDATE psychology_remake_tasks
        SET status='pending', claimed_by='', claimed_at=0, error=?, updated_at=?
        WHERE id=?
      `).bind(reason, now, existing.id).run();
      return json({ ok: true, requeued: true, taskId: existing.id });
    }
    // Fallback: look up source in psychology_video_hits and create a fresh pending remake task
    const src = await db.prepare('SELECT id, import_source, external_id, video_url, title FROM psychology_video_hits WHERE id=?').bind(sourceId).first();
    if (!src || !src.video_url) return json({ ok: true, requeued: false, message: '未找到关联的原视频任务。' });
    const { platform, externalId, videoUrl } = extractVideoIdentity(src.video_url, 'tiktok');
    const id = 'rt-' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
    await db.prepare(`
      INSERT INTO psychology_remake_tasks (
        id, owner_id, benchmark_account_id, platform, import_source, style_preset, aspect_ratio,
        external_id, video_url, title, play_count, duration_sec, status, claimed_by, claimed_at,
        video_hit_source_id, video_hit_version, error, created_at, updated_at
      ) VALUES (?, ?, '', ?, ?, ?, '16:9', ?, ?, ?, 0, 0, 'pending', '', 0, ?, 0, ?, ?, ?)
      ON CONFLICT(owner_id, import_source, external_id) DO UPDATE SET
        status='pending', claimed_by='', claimed_at=0, error=excluded.error, updated_at=excluded.updated_at
    `).bind(id, user.id, platform, src.import_source || 'manual', src.import_source || 'manual', externalId, videoUrl, src.title || '', sourceId, reason, now, now).run();
    return json({ ok: true, requeued: true, taskId: id });
  }

  // PATCH / DELETE /api/psychology-benchmarks/tasks/:id
  const taskMatch = path.match(/^\/tasks\/(rt-[a-f0-9]{24})$/);
  if (taskMatch) {
    const task = await loadOwnedTask(db, taskMatch[1], user);
    if (request.method === 'PATCH') {
      const body = await readJson(request);
      const nextStatus = String(body.status || '').trim();
      if (!['pending', 'skipped'].includes(nextStatus)) fail('仅支持设为 pending（重试）或 skipped（跳过）。');
      const now = Date.now();
      await db.prepare(`
        UPDATE psychology_remake_tasks
        SET status=?, claimed_by='', claimed_at=0, error=CASE WHEN ?='pending' THEN '' ELSE error END, updated_at=?
        WHERE id=?
      `).bind(nextStatus, nextStatus, now, task.id).run();
      const updated = await db.prepare('SELECT * FROM psychology_remake_tasks WHERE id=?').bind(task.id).first();
      return json({ ok: true, task: publicTask(updated) });
    }
    if (request.method === 'DELETE') {
      await db.prepare('DELETE FROM psychology_remake_tasks WHERE id=?').bind(task.id).run();
      return json({ ok: true, id: task.id, deleted: true });
    }
    fail('请求方法无效。', 405);
  }

  fail('接口或请求方法不存在。', 404);
}

export async function syncAllBenchmarkAccounts(env, { ownerId = '', admin = true, importSource = '', accountId = '', mode = 'auto', maxPages = 0, scheduled = false } = {}) {
  const db = env.DB;
  if (scheduled) {
    const auto = await loadAutomation(db);
    if (!auto.autoScanEnabled) {
      return { ok: true, skipped: 'auto-scan-disabled', scannedAccounts: 0, createdCount: 0, duplicateCount: 0, skippedThreshold: 0, errors: [] };
    }
  }
  if (!String(env.TIKHUB_API_KEY || '').trim()) {
    fail('尚未配置 TIKHUB_API_KEY，无法自动抓取 TikTok 对标爆款。', 503);
  }
  const [tracks, bindingStore] = await Promise.all([loadTracks(db), loadBindings(db)]);
  const fetchConfigMap = bindingStore.fetchConfigs || {};
  const disabledTrackIds = new Set(tracks.filter((t) => !t.enabled).map((t) => t.id));
  const rowsRes = accountId
    ? await db.prepare('SELECT * FROM psychology_benchmark_accounts WHERE id=?').bind(accountId).all()
    : await db.prepare(`
        SELECT * FROM psychology_benchmark_accounts
        WHERE platform='tiktok' AND enabled=1
          AND (?=1 OR owner_id=?)
          AND (?='' OR import_source=?)
        ORDER BY last_synced_at ASC, updated_at DESC
        LIMIT 30
      `).bind(Number(Boolean(admin)), ownerId, importSource, importSource).all();
  const targets = (rowsRes.results || []).filter((r) => {
    if (r.platform !== 'tiktok') return false;
    if (!accountId && disabledTrackIds.has(r.import_source)) return false;
    if (scheduled && fetchConfigMap[r.id]?.fetchMode === 'once') return false;
    return true;
  });
  if (!targets.length) {
    return { ok: true, scannedAccounts: 0, createdCount: 0, duplicateCount: 0, skippedThreshold: 0, errors: [] };
  }
  const secCache = (await kvGet(db, SECUID_CACHE_KEY, {})) || {};
  let secCacheDirty = false;
  let scannedAccounts = 0;
  let createdCount = 0;
  let duplicateCount = 0;
  let skippedThreshold = 0;
  const errors = [];

  for (const acc of targets) {
    const cleanHandle = String(acc.handle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!cleanHandle) continue;
    const fc = fetchConfigMap[acc.id] || { fetchMode: 'daily', maxPages: 1 };
    const useOnce = mode === 'history' || (mode === 'auto' && fc.fetchMode === 'once');
    const pagesToFetch = maxPages > 0 ? maxPages : (useOnce ? Math.max(1, Math.min(20, Number(fc.maxPages) || 5)) : 1);
    try {
      let secUid = secCache[cleanHandle];
      if (!secUid) {
        secUid = await fetchTikHubSecUid(env, cleanHandle);
        secCache[cleanHandle] = secUid;
        secCacheDirty = true;
      }
      const posts = await fetchTikHubUserPosts(env, secUid, { count: 35, maxPages: pagesToFetch, username: cleanHandle });
      if (acc.import_source === WATCH && acc.style_preset === WATCH) {
        const now = Date.now();
        await recordWatch(db,acc.id,posts,now);
        await db.prepare('UPDATE psychology_benchmark_accounts SET last_synced_at=?, updated_at=? WHERE id=?')
          .bind(now,now,acc.id).run();
        scannedAccounts++;
        continue;
      }
      const minViews = Number(acc.min_views || 0);
      const minDur = Number(acc.min_duration_sec || 0);
      const maxTake = Math.max(1, Number(acc.max_daily_items || 5));
      const qualified = posts.filter((p) => {
        if (minViews > 0 && p.playCount < minViews) return false;
        if (minDur > 0 && p.durationSec > 0 && p.durationSec < minDur) return false;
        return true;
      }).sort((a, b) => b.playCount - a.playCount);
      skippedThreshold += Math.max(0, posts.length - qualified.length);

      let addedForAcc = 0;
      const now = Date.now();
      for (const post of qualified) {
        if (addedForAcc >= maxTake) break;
        const { externalId, videoUrl } = extractVideoIdentity(post.videoUrl, 'tiktok');
        const id = 'rt-' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
        try {
          await db.prepare(`
            INSERT INTO psychology_remake_tasks (
              id, owner_id, benchmark_account_id, platform, import_source, style_preset, aspect_ratio,
              external_id, video_url, title, play_count, duration_sec, status, claimed_by, claimed_at,
              video_hit_source_id, video_hit_version, error, created_at, updated_at
            ) VALUES (?, ?, ?, 'tiktok', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', 0, '', 0, '', ?, ?)
          `).bind(
            id, acc.owner_id, acc.id, acc.import_source, acc.style_preset, acc.aspect_ratio,
            externalId, videoUrl, post.title, post.playCount, post.durationSec, now, now
          ).run();
          createdCount += 1;
          addedForAcc += 1;
        } catch (err) {
          if (/UNIQUE constraint/i.test(String(err.message))) duplicateCount += 1;
          else throw err;
        }
      }
      await db.prepare('UPDATE psychology_benchmark_accounts SET last_synced_at=?, updated_at=? WHERE id=?')
        .bind(now, now, acc.id).run();
      scannedAccounts += 1;
    } catch (err) {
      errors.push(`@${cleanHandle}: ${err.message || err}`);
    }
  }
  if (secCacheDirty) {
    await kvSet(db, SECUID_CACHE_KEY, secCache);
  }
  return { ok: true, scannedAccounts, createdCount, duplicateCount, skippedThreshold, errors };
}
