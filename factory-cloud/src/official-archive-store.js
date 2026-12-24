import {reportVideoFactWrite} from './psychology-report-facts.js';
import { projectReportVideos } from '../../scripts/official-report-videos.js';
import { loadArchiveSyncScope, loadFactoryArchiveScope } from "./factory-archive-scope.js";
import { filterFactoryArchiveAccounts } from "../../scripts/factory-archive-scope.js";
import {
  accountVideoObjectKey,
  buildAccountRow,
  packAccountVideos,
  unpackAccountVideos,
} from "../../scripts/official-archive-snapshot.js";
import { buildArchiveOperationSignals, mapArchiveVideoRow } from "../../scripts/official-archive-signals.js";
import { signalDesk } from "./signal-desk.js";
import { kvGet, kvSet } from "./kv.js";

const BATCH_SIZE = 40;
const R2_CONCURRENCY = 8;
const ARCHIVE_REFRESH_CURSOR_KEY = "official-archive-refresh-cursor";
const ARCHIVE_REFRESH_PAGES_PER_RUN = 20;
const ARCHIVE_REFRESH_TIME_BUDGET_MS = 20_000;

// A single run used to walk at most 20 pages × 20 accounts from the start, so
// with more than 400 accounts the tail never got refreshed. The cursor now
// survives between runs: each run continues where the previous one stopped
// and only rewinds to the beginning once the whole list has been covered.
export async function refreshOfficialArchive(env, db, { pagesPerRun = ARCHIVE_REFRESH_PAGES_PER_RUN, timeBudgetMs = ARCHIVE_REFRESH_TIME_BUDGET_MS } = {}) {
  const startedAt = Date.now();
  const saved = await kvGet(db, ARCHIVE_REFRESH_CURSOR_KEY, null);
  let cursor = typeof saved?.cursor === "string" ? saved.cursor : "";
  let pulled = 0;
  let completed = false;
  for (let page = 0; page < Math.max(1, pagesPerRun); page += 1) {
    const params = new URLSearchParams({ limit: "20", videosPerAccount: "100" });
    if (cursor) params.set("cursor", cursor);
    const data = await signalDesk(env, db, `/api/integrations/local-factory/archive?${params}`);
    const accounts = filterFactoryArchiveAccounts(data.accounts, await loadArchiveSyncScope(db));
    if (accounts.length) {
      await upsertOfficialAccounts(env, db, accounts);
      pulled += accounts.length;
    }
    if (!data.hasMore || !data.nextCursor || data.nextCursor === cursor) {
      completed = true;
      cursor = "";
      break;
    }
    cursor = data.nextCursor;
    if (Date.now() - startedAt > timeBudgetMs) break;
  }
  await kvSet(db, ARCHIVE_REFRESH_CURSOR_KEY, { cursor, updatedAt: Date.now(), completed });
  // Pushes bump the meta counters incrementally; a completed full walk is the
  // moment to recompute them exactly and clear any accumulated drift.
  if (completed && pulled) await recomputeArchiveMeta(db);
  if (!pulled && !cursor) {
    const existing = await readArchiveMeta(db);
    if (existing.accountCount) return { ...existing, pulled: 0 };
    await db.prepare(`
      INSERT INTO official_archive_meta (id, archive_date, archive_at, account_count, video_count, updated_at, error)
      VALUES ('latest', '', ?, 0, 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, error = excluded.error
    `).bind(Date.now(), Date.now(), "主站归档没有返回账号。").run();
  }
  return { ...(await readArchiveMeta(db)), pulled, completed, resumeCursor: cursor };
}

export async function applyOfficialArchivePush(env, db, payload = {}) {
  const accounts = filterFactoryArchiveAccounts(payload.accounts, await loadArchiveSyncScope(db));
  const deleteAccountKeys = uniqueAccountKeys(payload.deleteAccountKeys);
  if (accounts.length) await upsertOfficialAccounts(env, db, accounts);
  if (deleteAccountKeys.length) await deleteOfficialAccounts(env, db, deleteAccountKeys);
  return { ...(await readArchiveMeta(db)), upserted: accounts.length };
}

export async function getOfficialOperationSignals(env, db, options = {}) {
  const meta = await readArchiveMeta(db);
  const accountRows = await listLatestArchiveAccounts(db);
  const requested = Array.isArray(options.accountKeys) ? options.accountKeys.filter(Boolean) : null;
  const scopedRows = requested?.length
    ? [
      ...accountRows.filter((row) => requested.includes(row.account_key)),
      ...requested
        .filter((key) => !accountRows.some((row) => row.account_key === key))
        .map((key) => ({
          account_key: key,
          label: String(key).startsWith("tiktok:") ? key.slice("tiktok:".length) : key,
          profile_json: "{}",
        })),
    ]
    : accountRows;
  const safeVideos = Math.max(1, Math.min(100, Math.floor(Number(options.videosPerAccount) || 100)));
  const videosByAccount = await loadVideosForAccounts(env, db, scopedRows.map((row) => row.account_key), safeVideos);
  return buildArchiveOperationSignals({
    accountRows: scopedRows,
    videosForAccount: (accountKey) => videosByAccount.get(accountKey) || [],
    archiveDate: meta.archiveDate,
    archiveAt: meta.archiveAt,
    ...options,
  });
}

export async function loadArchiveViewsByVideoIds(db, videoIds = []) {
  const ids = [...new Set((Array.isArray(videoIds) ? videoIds : []).map((id) => String(id || "").trim()).filter(Boolean))];
  const views = new Map();
  if (!ids.length) return views;
  for (const slice of chunk(ids, 80)) {
    const placeholders = slice.map(() => "?").join(", ");
    const { results } = await db.prepare(
      `SELECT video_id, views FROM official_videos_latest WHERE video_id IN (${placeholders})`
    ).bind(...slice).all();
    for (const row of results || []) {
      views.set(String(row.video_id), Number(row.views) || 0);
    }
  }
  return views;
}

// One row per authorized account; the cap is a safety net well above the
// 1000-account target so a bug elsewhere cannot turn these into full scans.
export const LATEST_ACCOUNTS_LIMIT = 5000;

export async function listLatestArchiveAccounts(db) {
  const allowed = new Set(await loadFactoryArchiveScope(db));
  return ((await db.prepare("SELECT * FROM official_accounts_latest ORDER BY label COLLATE NOCASE LIMIT ?").bind(LATEST_ACCOUNTS_LIMIT).all()).results || []).filter(row => allowed.has(row.account_key));
}

export async function listAccountDirectory(db) {
  const allowed = new Set(await loadFactoryArchiveScope(db));
  const rows = (await db.prepare(`
    SELECT account_key, label, synced_at, video_count, views
    FROM official_accounts_latest
    ORDER BY label COLLATE NOCASE
    LIMIT ?
  `).bind(LATEST_ACCOUNTS_LIMIT).all()).results || [];
  return rows.filter(row => allowed.has(row.account_key));
}

export function directoryUsername(row = {}) {
  const username = String(row.username || "").trim();
  if (username) return username;
  const label = String(row.label || "").trim();
  return label.startsWith("@") ? label.slice(1) : label;
}

export function directoryAccountsFromRows(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const username = directoryUsername(row);
    return {
      accountKey: row.account_key,
      schema: row.account_key,
      id: row.account_key,
      connectionId: row.account_key,
      label: row.label,
      username,
      profile: {
        username,
        displayName: String(row.displayName || username || "")
      },
      videoCount: Number(row.video_count || 0),
      syncedVideoCount: Number(row.video_count || 0),
      syncedAt: Number(row.synced_at || 0),
      updatedAt: Number(row.synced_at || 0),
      views: Number(row.views || 0)
    };
  });
}

export async function loadLatestArchiveVideosByAccount(env, db, videosPerAccount = 80) {
  const rows = await listLatestArchiveAccounts(db);
  return loadVideosForAccounts(env, db, rows.map((row) => row.account_key), videosPerAccount);
}

export async function loadVideosForAccounts(env, db, accountKeys = [], videosPerAccount = 80, options = {}) {
  const allowed = new Set(await loadFactoryArchiveScope(db));
  const keys = Array.from(new Set((accountKeys || []).map((key) => String(key || "").trim()).filter(key => allowed.has(key))));
  const videosByAccount = new Map();
  const missing = [];
  // A bounded pool lets fast accounts proceed without waiting for a slow wave.
  const concurrency=Math.max(1,Math.min(24,Number(options.concurrency)||R2_CONCURRENCY));
  let next=0;
  await Promise.all(Array.from({length:Math.min(concurrency,keys.length)},async()=>{
    while(next<keys.length){
      const accountKey=keys[next++],pack=await readAccountVideos(env,accountKey);
      if(pack)videosByAccount.set(accountKey,unpackAccountVideos(pack,videosPerAccount));
      else missing.push(accountKey);
    }
  }));
  if (missing.length) {
    const fromD1 = await loadVideosFromD1(db, missing, videosPerAccount);
    for (const [accountKey, videos] of fromD1.entries()) {
      videosByAccount.set(accountKey, videos);
      if(options.repair === false)continue; // Interactive reports remain read-only.
      const row = (await db.prepare("SELECT snapshot_date, synced_at FROM official_accounts_latest WHERE account_key = ?").bind(accountKey).first()) || {};
      await writeAccountVideos(env, accountKey, videos, row);
    }
  }
  return videosByAccount;
}

export function accountsFromLatestArchive(accountRows = [], videosByAccount = new Map()) {
  return accountRows.map((row) => {
    let profile = {};
    try {
      profile = JSON.parse(row.profile_json || "{}") || {};
    } catch {
      profile = {};
    }
    const syncedAt = Number(row.synced_at || 0);
    return {
      schema: row.account_key,
      accountKey: row.account_key,
      label: row.label,
      username: profile.username || row.label,
      profile,
      snapshotDate: row.snapshot_date || "",
      latestSyncAt: syncedAt,
      archiveFetchedAt: syncedAt,
      videoCount: Number(row.video_count || 0),
      views: Number(row.views || 0),
      likes: Number(row.likes || 0),
      comments: Number(row.comments || 0),
      shares: Number(row.shares || 0),
      reach: Number(row.reach || 0),
      videos: videosByAccount.get(row.account_key) || [],
      error: row.error || "",
    };
  });
}

export async function readArchiveMeta(db) {
  const row = await db.prepare("SELECT * FROM official_archive_meta WHERE id = 'latest'").first();
  return {
    archiveDate: String(row?.archive_date || ""),
    archiveAt: Number(row?.archive_at || 0),
    accountCount: Number(row?.account_count || 0),
    videoCount: Number(row?.video_count || 0),
    updatedAt: Number(row?.updated_at || 0),
    error: String(row?.error || ""),
  };
}

export async function loadAccountAssignments(db) {
  const { results } = await db.prepare("SELECT account_key, group_id FROM official_account_assignments").all();
  const assignments = {};
  for (const row of results || []) {
    if (row.account_key && row.group_id) assignments[row.account_key] = row.group_id;
  }
  return assignments;
}

export async function saveAccountAssignments(db, assignments = {}) {
  const stamp = Date.now();
  const entries = Object.entries(assignments).filter(([key, groupId]) => key && groupId);
  const keep = new Set(entries.map(([key]) => key));
  const existing = (await db.prepare("SELECT account_key FROM official_account_assignments").all()).results || [];
  const statements = entries.map(([accountKey, groupId]) => db.prepare(`
    INSERT INTO official_account_assignments (account_key, group_id, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(account_key) DO UPDATE SET group_id = excluded.group_id, updated_at = excluded.updated_at
    WHERE official_account_assignments.group_id IS NOT excluded.group_id
  `).bind(accountKey, groupId, stamp));
  for (const row of existing) {
    if (!keep.has(row.account_key)) {
      statements.push(db.prepare("DELETE FROM official_account_assignments WHERE account_key = ?").bind(row.account_key));
    }
  }
  for (const slice of chunk(statements, BATCH_SIZE)) {
    await db.batch(slice);
  }
}

export async function upsertOfficialAccounts(env, db, accounts) {
  const stamp = Date.now();
  const rows = (accounts || []).map((account) => buildAccountRow(account, stamp)).filter((row) => row.account_key);
  if (!rows.length) return readArchiveMeta(db);
  const previous = await readAccountVideoCounts(db, rows.map((row) => row.account_key));
  const upserts = rows.map((row) => db.prepare(`
    INSERT INTO official_accounts_latest (
      account_key, snapshot_date, synced_at, label, profile_json, error,
      video_count, views, likes, comments, shares, reach
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_key) DO UPDATE SET
      snapshot_date = excluded.snapshot_date,
      synced_at = excluded.synced_at,
      label = excluded.label,
      profile_json = excluded.profile_json,
      error = excluded.error,
      video_count = excluded.video_count,
      views = excluded.views,
      likes = excluded.likes,
      comments = excluded.comments,
      shares = excluded.shares,
      reach = excluded.reach
  `).bind(
    row.account_key,
    row.snapshot_date,
    row.synced_at,
    row.label,
    row.profile_json,
    row.error,
    row.video_count,
    row.views,
    row.likes,
    row.comments,
    row.shares,
    row.reach
  ));
  // Commit the report projection with the account timestamp so normal report
  // reads never need to fetch hundreds of R2 objects.
  const statements=rows.flatMap((row,i)=>[upserts[i],reportVideoCacheWrite(db,row.account_key,row.synced_at,
    unpackAccountVideos(packAccountVideos(row.account_key,row.videos,row),100)),reportVideoFactWrite(db,row.account_key,row.synced_at,unpackAccountVideos(packAccountVideos(row.account_key,row.videos,row),100))]);
  for (const slice of chunk(statements, BATCH_SIZE)) {
    await db.batch(slice);
  }
  for (const slice of chunk(rows, R2_CONCURRENCY)) {
    await Promise.all(slice.map((row) => writeAccountVideos(env, row.account_key, row.videos, row)));
  }
  await deleteLeftoverVideos(db, rows.map((row) => row.account_key));
  return bumpArchiveMeta(db, archiveMetaDelta(rows, previous), stamp);
}

export async function deleteOfficialAccounts(env, db, accountKeys) {
  const keys = uniqueAccountKeys(accountKeys);
  if (!keys.length) return readArchiveMeta(db);
  const previous = await readAccountVideoCounts(db, keys);
  for (const slice of chunk(keys, BATCH_SIZE)) {
    await db.batch(slice.flatMap((accountKey) => [
      db.prepare("DELETE FROM official_accounts_latest WHERE account_key = ?").bind(accountKey),
      db.prepare("DELETE FROM official_account_assignments WHERE account_key = ?").bind(accountKey),
      db.prepare("DELETE FROM official_report_video_cache WHERE account_key = ?").bind(accountKey),
    ]));
    await Promise.all(slice.map((accountKey) => deleteAccountVideos(env, accountKey)));
  }
  await deleteLeftoverVideos(db, keys);
  let videoDelta = 0;
  for (const count of previous.values()) videoDelta -= count;
  return bumpArchiveMeta(db, { accountDelta: -previous.size, videoDelta, archiveDate: "", archiveAt: 0 });
}

async function readAccountVideoCounts(db, accountKeys) {
  const counts = new Map();
  for (const slice of chunk(uniqueAccountKeys(accountKeys), BATCH_SIZE)) {
    const placeholders = slice.map(() => "?").join(", ");
    const { results } = await db.prepare(
      `SELECT account_key, video_count FROM official_accounts_latest WHERE account_key IN (${placeholders})`
    ).bind(...slice).all();
    for (const row of results || []) counts.set(String(row.account_key), Number(row.video_count) || 0);
  }
  return counts;
}

// Pure: how one upsert batch moves the meta counters.
export function archiveMetaDelta(rows, previousCounts) {
  let accountDelta = 0;
  let videoDelta = 0;
  let archiveDate = "";
  let archiveAt = 0;
  for (const row of rows) {
    const key = String(row.account_key);
    if (!previousCounts.has(key)) accountDelta += 1;
    videoDelta += (Number(row.video_count) || 0) - (previousCounts.get(key) || 0);
    if (String(row.snapshot_date || "") > archiveDate) archiveDate = String(row.snapshot_date || "");
    archiveAt = Math.max(archiveAt, Number(row.synced_at) || 0);
  }
  return { accountDelta, videoDelta, archiveDate, archiveAt };
}

// Incremental meta update: one UPDATE instead of a COUNT/SUM over every
// account per push. The nightly walk recomputes exactly.
async function bumpArchiveMeta(db, delta, stamp = Date.now()) {
  const result = await db.prepare(`
    UPDATE official_archive_meta
    SET account_count = MAX(0, account_count + ?),
      video_count = MAX(0, video_count + ?),
      archive_date = CASE WHEN ? > archive_date THEN ? ELSE archive_date END,
      archive_at = MAX(archive_at, ?),
      updated_at = ?,
      error = ''
    WHERE id = 'latest'
  `).bind(
    Number(delta.accountDelta) || 0,
    Number(delta.videoDelta) || 0,
    String(delta.archiveDate || ""),
    String(delta.archiveDate || ""),
    Number(delta.archiveAt) || 0,
    stamp
  ).run();
  if (!Number(result?.meta?.changes || 0)) return refreshArchiveMeta(db, stamp);
  return readArchiveMeta(db);
}

export async function recomputeArchiveMeta(db, stamp = Date.now()) {
  return refreshArchiveMeta(db, stamp);
}

async function writeAccountVideos(env, accountKey, videos, extra = {}) {
  if (!env?.ARCHIVE) return;
  await env.ARCHIVE.put(accountVideoObjectKey(accountKey), JSON.stringify(packAccountVideos(accountKey, videos, extra)), {
    httpMetadata: { contentType: "application/json" },
  });
}

async function readAccountVideos(env, accountKey) {
  if (!env?.ARCHIVE) return null;
  const object = await env.ARCHIVE.get(accountVideoObjectKey(accountKey));
  if (!object) return null;
  try {
    return await object.json();
  } catch {
    return null;
  }
}

async function deleteAccountVideos(env, accountKey) {
  if (!env?.ARCHIVE) return;
  await env.ARCHIVE.delete(accountVideoObjectKey(accountKey)).catch(() => {});
}

async function refreshArchiveMeta(db, stamp = Date.now()) {
  const row = await db.prepare(`
    SELECT COUNT(*) AS account_count,
      COALESCE(SUM(video_count), 0) AS video_count,
      COALESCE(MAX(snapshot_date), '') AS archive_date,
      COALESCE(MAX(synced_at), 0) AS archive_at
    FROM official_accounts_latest
  `).first();
  await db.prepare(`
    INSERT INTO official_archive_meta (id, archive_date, archive_at, account_count, video_count, updated_at, error)
    VALUES ('latest', ?, ?, ?, ?, ?, '')
    ON CONFLICT(id) DO UPDATE SET
      archive_date = excluded.archive_date,
      archive_at = excluded.archive_at,
      account_count = excluded.account_count,
      video_count = excluded.video_count,
      updated_at = excluded.updated_at,
      error = ''
  `).bind(
    String(row?.archive_date || ""),
    Number(row?.archive_at || 0),
    Number(row?.account_count || 0),
    Number(row?.video_count || 0),
    stamp
  ).run();
  return readArchiveMeta(db);
}

async function deleteLeftoverVideos(db, accountKeys) {
  const keys = uniqueAccountKeys(accountKeys);
  for (const slice of chunk(keys, BATCH_SIZE)) {
    const placeholders = slice.map(() => "?").join(", ");
    await db.prepare(`DELETE FROM official_videos_latest WHERE account_key IN (${placeholders})`).bind(...slice).run();
  }
}

function uniqueAccountKeys(accountKeys = []) {
  return [...new Set((Array.isArray(accountKeys) ? accountKeys : []).map((key) => String(key || "").trim()).filter(Boolean))];
}

async function loadVideosFromD1(db, accountKeys, videosPerAccount) {
  const videosByAccount = new Map();
  if (!accountKeys.length) return videosByAccount;
  for (const slice of chunk(accountKeys, BATCH_SIZE)) {
    const placeholders = slice.map(() => "?").join(", ");
    const { results } = await db.prepare(`
      SELECT video_id, account_key, snapshot_date, synced_at, create_time, title, views, likes, comments, shares, reach, video_json
      FROM official_videos_latest
      WHERE account_key IN (${placeholders})
      ORDER BY create_time DESC, video_id
    `).bind(...slice).all();
    for (const row of results || []) {
      const list = videosByAccount.get(row.account_key) || [];
      if (list.length >= videosPerAccount) continue;
      list.push(mapArchiveVideoRow(row));
      videosByAccount.set(row.account_key, list);
    }
  }
  return videosByAccount;
}

function chunk(items, size) {
  const rows = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}


export const REPORT_VIDEO_CACHE_VERSION=1;
export function reportVideoCacheQuery(db,keys,window=null){
 // Filter before transferring cached JSON from D1, keeping the same first-80
 // window used by the shared overview. Unusable projections still fall back.
 if(Number.isFinite(window?.startAt)&&Number.isFinite(window?.endAt)){
  return db.prepare(`SELECT account_key,synced_at,version,
   CASE WHEN json_valid(videos_json) AND json_type(videos_json)='array' THEN
    (SELECT json_group_array(json(value)) FROM (
     SELECT value FROM json_each(videos_json) v
     WHERE CAST(v.key AS INTEGER)<80 AND
      (CASE WHEN CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL)<1e12
       THEN CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL)*1000
       ELSE CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL) END)>=?
     AND (CASE WHEN CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL)<1e12
       THEN CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL)*1000
       ELSE CAST(COALESCE(NULLIF(NULLIF(json_extract(v.value,'$.createdAt'),0),''),json_extract(v.value,'$.createTime')) AS REAL) END)<?
     ORDER BY CAST(v.key AS INTEGER)))
    ELSE videos_json END AS videos_json
   FROM official_report_video_cache WHERE account_key IN (SELECT value FROM json_each(?))`)
   .bind(window.startAt,window.endAt,JSON.stringify(keys));
 }
 return db.prepare('SELECT account_key,synced_at,version,videos_json FROM official_report_video_cache WHERE account_key IN (SELECT value FROM json_each(?))').bind(JSON.stringify(keys));
}
function reportVideoCacheWrite(db,key,stamp,videos,conditional=false){
 const payload=JSON.stringify(projectReportVideos(videos));
 return db.prepare(`INSERT INTO official_report_video_cache(account_key,synced_at,version,videos_json)
  SELECT ?,?,?,? ${conditional?'WHERE EXISTS (SELECT 1 FROM official_accounts_latest WHERE account_key=? AND synced_at=?)':'WHERE 1'}
  ON CONFLICT(account_key) DO UPDATE SET synced_at=excluded.synced_at,version=excluded.version,videos_json=excluded.videos_json
  WHERE official_report_video_cache.synced_at<=excluded.synced_at`)
  .bind(key,stamp,REPORT_VIDEO_CACHE_VERSION,payload,...(conditional?[key,stamp]:[]));
}
// Caller supplies freshly authorized accounts and cache rows from the same
// request. A timestamp/version mismatch falls back to the raw archive once.
export async function loadReportVideosForAccounts(env,db,accounts,cacheRows=[]){
 const cached=new Map(cacheRows.map(r=>[r.account_key,r])),result=new Map(),missing=[];
 for(const account of accounts){
  if(!Number(account.latestSyncAt))continue;
  const row=cached.get(account.schema);let videos;
  try{videos=JSON.parse(row?.videos_json||'null');}catch{}
  if(row?.version===REPORT_VIDEO_CACHE_VERSION&&Number(row.synced_at)===Number(account.latestSyncAt)&&Array.isArray(videos))result.set(account.schema,videos);
  else missing.push(account);
 }
 if(!missing.length)return result;
 // Recheck canonical archive scope for fallback/backfill; never revive a removed grant.
 const allowed=new Set(await loadFactoryArchiveScope(db)),writes=[],legacy=[];let next=0;
 await Promise.all(Array.from({length:Math.min(24,missing.length)},async()=>{
  while(next<missing.length){const a=missing[next++];if(!allowed.has(a.schema))continue;
   const pack=await readAccountVideos(env,a.schema);
   if(!pack){legacy.push(a.schema);continue;}
   const videos=projectReportVideos(unpackAccountVideos(pack,100));result.set(a.schema,videos);
   if(Number(pack.synced_at)===Number(a.latestSyncAt))writes.push(reportVideoCacheWrite(db,a.schema,Number(a.latestSyncAt),videos,true));
  }
 }));
 if(legacy.length)for(const [key,videos]of await loadVideosFromD1(db,legacy,100))result.set(key,projectReportVideos(videos));
 for(const batch of chunk(writes,BATCH_SIZE))await db.batch(batch);
 return result;
}
