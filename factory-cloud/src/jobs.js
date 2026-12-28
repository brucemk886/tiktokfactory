import {hasPsychologyModule} from './psychology-permissions.js';
import { temporaryAccessError } from './psychology-account-access.js';
import { failureItems, storePsychologyFailures, publishDiagnostic } from './psychology-publish-retries.js';
import { serveTopicImage, topicImageObjectKey } from './psychology-topic-bank.js';
import { finishPsychologyPublishAttempt, isPsychologyPublishAttempt } from './psychology-publish-retries.js';
import { handleAutoVideoStage } from './psychology-publish-groups.js';
import { assertAutoJobAccess, enqueueAutoVideoPublish } from './psychology-auto-publish.js';
import { handleAutoPhotoWorker } from './psychology-auto-photo.js';
import { psychologyPublishPayload } from "../../scripts/psychology-publish-policy.js";
import { compactProduction } from '../../scripts/production-timeline.js';
import { psychologyImagePayload } from "../../scripts/psychology-image-policy.js";
import { assertOfficialPublishAccess } from "./official.js";
import { errorJson, json, now, randomToken, readJson, safeId } from "./http.js";
import { kvGet, kvSet } from "./kv.js";
import { acceptTranscriptQueueTick, attachAudioGenerateResults, backfillMissingAudioDurations, buildAudioGeneratePayload, buildWorkerAudioHitWeights, compactNovelContentTranscripts, enqueueImportedTranscriptPass, mergeImportedNovelStore, persistOpeningVariantScripts, repairOverwrittenPeerAudios, requeueStaleImportedTranscripts, resetRunningImportedTranscripts, transcriptQueueStatus } from "./novels.js";
import { putNovelAudio, serveNovelAudio } from "./novel-audio-archive.js";
import { refreshOfficialArchive } from "./official-archive-store.js";
import { mergeAndStorePublishRecords } from "./publish-records-store.js";
import { handlePublishRecordsSyncV2 } from "./publish-records-sync-v2.js";
import { ensurePublishWebhookLazily } from "./publish-webhook.js";
import { getAutoTask, saveAutoTask, saveAutoTasks } from "./auto-tasks-store.js";
import { ingestWorkerNovelExceptionEvents, projectJobException } from "./novel-exceptions.js";

const FFMPEG_START_ROUTES = [
  { method: "POST", pattern: /^\/api\/generate\/start$/, type: "generate", title: "生成视频" },
  { method: "POST", pattern: /^\/api\/reddit-mix\/start$/, type: "reddit-mix", title: "Reddit 混剪" },
  { method: "POST", pattern: /^\/api\/schulte\/start$/, type: "schulte", title: "舒尔特出片" },
  { method: "POST", pattern: /^\/api\/psychology-collage\/start$/, type: "psychology-collage", title: "心理学目标1出片" },
  { method: "POST", pattern: /^\/api\/psychology-narrative\/start$/, type: "psychology-target-2", title: "心理学目标2出片" },
  { method: "POST", pattern: /^\/api\/quiz\/start$/, type: "quiz", title: "测试题出片" },
  { method: "POST", pattern: /^\/api\/asset-groups\/preprocess\/start$/, type: "asset-preprocess", title: "素材预处理" },
  { method: "POST", pattern: /^\/api\/folder-classify\/start$/, type: "folder-classify", title: "文件夹分类" },
  { method: "POST", pattern: /^\/api\/images\/unsplash\/start$/, type: "unsplash", title: "Unsplash 拉图" },
  { method: "POST", pattern: /^\/api\/official-tiktok\/publish$/, type: "official-publish", title: "官方发布上传" },
  { method: "POST", pattern: /^\/api\/geelark\/publish$/, type: "geelark-publish", title: "GeeLark 发布" }
];

const PROGRESS_ROUTES = [
  { pattern: /^\/api\/generate\/progress\/([^/]+)$/, type: "generate" },
  { pattern: /^\/api\/reddit-mix\/progress\/([^/]+)$/, type: "reddit-mix" },
  { pattern: /^\/api\/schulte\/progress\/([^/]+)$/, type: "schulte" },
  { pattern: /^\/api\/psychology-collage\/progress\/([^/]+)$/, type: "psychology-collage" },
  { pattern: /^\/api\/psychology-narrative\/progress\/([^/]+)$/, type: "psychology-target-2" },
  { pattern: /^\/api\/quiz\/progress\/([^/]+)$/, type: "quiz" },
  { pattern: /^\/api\/asset-groups\/preprocess\/progress\/([^/]+)$/, type: "asset-preprocess" },
  { pattern: /^\/api\/folder-classify\/progress\/([^/]+)$/, type: "folder-classify" },
  { pattern: /^\/api\/images\/unsplash\/progress\/([^/]+)$/, type: "unsplash" }
];

const CANCEL_ROUTES = [
  { pattern: /^\/api\/generate\/cancel\/([^/]+)$/ },
  { pattern: /^\/api\/reddit-mix\/cancel\/([^/]+)$/ },
  { pattern: /^\/api\/asset-groups\/preprocess\/cancel\/([^/]+)$/ },
  { pattern: /^\/api\/folder-classify\/cancel\/([^/]+)$/ },
  { pattern: /^\/api\/images\/unsplash\/cancel\/([^/]+)$/ }
];

export async function handleJobs(request, env, url, session, ctx) {
  const method = request.method;
  const pathname = url.pathname;

  if (pathname.startsWith("/api/worker/")) {
    return handleWorkerApi(request, env, url, ctx);
  }

  if (!session) return null;

  if (method === "GET" && pathname === "/api/factory/recent-videos") {
    return json({ videos: await listRecentVideos(env.DB, session.user, url.searchParams.get("module") || "") });
  }

  for (const route of FFMPEG_START_ROUTES) {
    if (method === route.method && route.pattern.test(pathname)) {
      const payload = psychologyPublishPayload(route.type, await readJson(request));
      const templateGrant=route.type==='psychology-collage'?'psychology-collage':route.type==='psychology-target-2'?'psychology-narrative':payload.module==='psychology'&&route.type==='generate'?'psychology':null;
      if(templateGrant&&session.user.role==='operator'&&!hasPsychologyModule(session.user,templateGrant))return errorJson('没有这个心理学模板的权限。',403);
      const publish = payload.publish && typeof payload.publish === "object" ? payload.publish : {};
      const automaticOfficialPublish = publish.provider === "official" && publish.autoPublish !== false;
      if (route.type === "official-publish" || automaticOfficialPublish) {
        try {
          const scoped = await assertOfficialPublishAccess(env, session.user, route.type === "official-publish" ? payload : {
            module: payload.module || moduleForJobType(route.type),
            connectionIds: publish.connectionIds
          });
          if (automaticOfficialPublish) {
            const requested = new Set((publish.connectionIds || []).map(String));
            payload.publish = {
              ...publish,
              connectionIds: Array.from(requested),
              officialAccounts: (scoped.accounts || [])
                .filter((account) => requested.has(String(account.connectionId || account.id || "")))
                .map((account) => ({
                  connectionId: String(account.connectionId || account.id || ""),
                  name: account.displayName || account.label || account.username || account.connectionId || account.id || "",
                  username: account.username || "",
                  ownerEmail: account.ownerEmail || "",
                  groupName: account.groupName || ""
                })),
              envIds: [],
              accounts: []
            };
          }
        } catch (error) {
          return errorJson(error.message || "没有这些账号的发布权限。", error.statusCode || 403);
        }
      }
      const job = await enqueueJob(env.DB, {
        type: route.type,
        title: route.title,
        payload,
        createdBy: session.user.username
      });
      return json({
        jobId: job.id,
        accepted: true,
        queued: true,
        message: "已下发给工人机，本机或其他服务器会拉单执行 ffmpeg。"
      });
    }
  }

  if (method === "GET") {
    for (const route of PROGRESS_ROUTES) {
      const match = pathname.match(route.pattern);
      if (match) return json(await jobProgress(env.DB, decodeURIComponent(match[1])));
    }
  }

  if (method === "POST") {
    for (const route of CANCEL_ROUTES) {
      const match = pathname.match(route.pattern);
      if (match) {
        await cancelJob(env.DB, decodeURIComponent(match[1]));
        return json({ ok: true });
      }
    }
  }

  return null;
}

export async function getJob(db, jobId) {
  return db.prepare("SELECT * FROM factory_jobs WHERE id = ?").bind(safeId(jobId)).first();
}

export async function getJobsByIds(db, jobIds = []) {
  const ids = [...new Set((Array.isArray(jobIds) ? jobIds : []).map((id) => safeId(id)).filter(Boolean))];
  const jobs = new Map();
  for (let index = 0; index < ids.length; index += 90) {
    const slice = ids.slice(index, index + 90);
    const { results } = await db.prepare(
      `SELECT * FROM factory_jobs WHERE id IN (${slice.map(() => "?").join(", ")})`
    ).bind(...slice).all();
    for (const row of results || []) jobs.set(String(row.id), row);
  }
  return jobs;
}

export async function findLatestOpeningVariantsJob(db, { novelId, createdBy, maxAgeMs = 24 * 60 * 60 * 1000 } = {}) {
  const targetNovelId = String(novelId || "").trim();
  const username = String(createdBy || "").trim();
  if (!targetNovelId || !username) return null;
  const { results } = await db.prepare(`
    SELECT * FROM factory_jobs
    WHERE type = 'opening-variants' AND created_by = ? AND created_at >= ?
    ORDER BY created_at DESC
    LIMIT 20
  `).bind(username, now() - Math.max(60_000, Number(maxAgeMs) || 0)).all();
  return (results || []).find((row) => {
    const payload = parseJson(row.payload_json, {});
    return String(payload.novelId || "") === targetNovelId;
  }) || null;
}

export async function listRecentJobs(db, limit = 80) {
  const { results } = await db.prepare("SELECT * FROM factory_jobs ORDER BY created_at DESC LIMIT ?").bind(limit).all();
  return results || [];
}

async function listRecentVideos(db, user, moduleKey = "") {
  const rows = await listRecentJobs(db, 40);
  const scopedRows = rows.filter((row) => isJobInModule(row.type, moduleKey));
  const mine = user?.role === "admin" ? scopedRows : scopedRows.filter((row) => row.created_by === user?.username);
  const videos = [];
  for (const row of mine) {
    let result = {};
    try { result = JSON.parse(row.result_json || "{}"); } catch { result = {}; }
    const items = Array.isArray(result.results) ? result.results : (Array.isArray(result.generatedVideos) ? result.generatedVideos : []);
    for (const item of items) {
      const fileName = String(item.fileName || item.name || "").trim();
      if (!fileName) continue;
      videos.push({
        fileName,
        title: item.title || row.title || fileName,
        jobId: row.id,
        createdAt: Number(row.created_at || 0),
        createdBy: row.created_by || "",
      });
    }
  }
  return videos.slice(0, 60);
}

export function moduleForJobType(type) {
  const value = String(type || "").trim();
  if (["generate", "schulte", "quiz"].includes(value)) return "mid-video";
  if (["psychology-video-remix", "psychology", "psychology-narrative", "psychology-collage", "psychology-target-2", "psychology-photo-story", "psychology-studio-render"].includes(value)) return "psychology";
  return "";
}

export function isJobInModule(type, moduleKey = "") {
  const requested = String(moduleKey || "").trim();
  return !requested || moduleForJobType(type) === requested;
}

export async function enqueueJob(db, params) {
  const {statement, ...job} = prepareQueuedJob(db, params);
  await statement.run();
  return job;
}

export function prepareQueuedJob(db, { type, title, payload, createdBy }) {
  payload = psychologyPublishPayload(type, psychologyImagePayload(type, payload));
  const id = safeId(`${type}-${Date.now()}-${randomToken(4)}`);
  const stamp = now();
  const statement = db.prepare(`
    INSERT INTO factory_jobs (
      id, type, status, title, percent, message, payload_json, result_json, error,
      created_by, worker_id, claimed_at, completed_at, created_at, updated_at
    ) VALUES (?, ?, 'queued', ?, 1, ?, ?, '{}', '', ?, '', 0, 0, ?, ?)
  `).bind(id, type, title || type, "已加入工人队列，等待本机或其他服务器拉取。", JSON.stringify(payload || {}), createdBy || "", stamp, stamp);
  return { id, type, status: "queued", statement };
}

async function jobProgress(db, jobId) {
  const job = await db.prepare("SELECT * FROM factory_jobs WHERE id = ?").bind(safeId(jobId)).first();
  if (!job) return { jobId, status: "missing", percent: 0, message: "任务不存在。" };
  return publicJob(job);
}

export function isCancelledJob(job) {
  return ["cancelled", "canceled"].includes(String(job?.status || "").toLowerCase());
}

export function isOrphanRunningJob(job, workerId) {
  const id = String(workerId || "").trim();
  return Boolean(id)
    && String(job?.status || "") === "running"
    && String(job?.worker_id || "") === id
    && !isCancelledJob(job);
}

export function completeJobNextStatus({ existingStatus, cancelled, failed } = {}) {
  if (isCancelledJob({ status: existingStatus }) || cancelled) return "cancelled";
  return failed ? "failed" : "done";
}

export function shouldWriteOfficialPublishRecords({ existingStatus, cancelled, records } = {}) {
  return !isCancelledJob({ status: existingStatus }) && !cancelled && Array.isArray(records) && records.length > 0;
}

export async function cancelJob(db, jobId) {
  const stamp = now();
  await db.prepare(`
    UPDATE factory_jobs SET status = 'cancelled', message = '已取消', updated_at = ?, completed_at = ?
    WHERE id = ? AND status IN ('queued', 'running')
  `).bind(stamp, stamp, safeId(jobId)).run();
}

async function handleWorkerApi(request, env, url, ctx) {
  const expected = String(env.WORKER_TOKEN || "").trim();
  if (!expected) return errorJson("工人密钥未配置。", 501);
  const supplied = bearer(request);
  if (supplied !== expected) return errorJson("工人密钥不正确。", 401);
  if(url.pathname==='/api/worker/psychology-cloud-photo/probe')return (await import('./psychology-cloud-probe.js')).handleCloudPhotoProbe(request,env,url);
  const studioUpload = await (await import('./psychology-studio.js')).handleStudioWorkerUpload(request, env, url);
  if (studioUpload) return studioUpload;
  const written = await (await import('./studio-pc-writer.js')).handlePcWriter(request, env, url);
  if (written) return written;
  const drawn = await (await import('./studio-drawer.js')).handleDrawer(request, env, url);
  if (drawn) return drawn;
  if(url.pathname.startsWith('/api/worker/studio-comparisons/'))return (await import('./studio-comparisons.js')).comparisons(request,env,url);
  const covers = await (await import('./studio-covers.js')).handleWorkerCovers(request, env, url);
  if (covers) return covers;
  const cleanup=await (await import('./psychology-video-hit-cleanup.js')).handleVideoHitWorkerCleanup(request,env,url);
  if(cleanup)return cleanup;
  const remixAsset=await (await import('./psychology-video-hit-assets.js')).handleVideoHitWorkerAsset(request,env,url);
  if(remixAsset)return remixAsset;
  const transfer=await (await import('./psychology-video-library.js')).handleVideoTransfer(request,env,url);
  if(transfer)return transfer;
  const autoVideo=await handleAutoVideoStage(request,env,url);
  if(autoVideo)return autoVideo;
  const autoPhoto = await handleAutoPhotoWorker(request, env, url);
  if (autoPhoto) return autoPhoto;

  const method = request.method;
  const pathname = url.pathname;
  const topicImage = pathname.match(/^\/api\/worker\/psychology-topic-images\/([0-9a-f-]{36})\.(jpe?g|png|webp)$/i);
  if (method === "GET" && topicImage) {
    const ext = topicImage[2].toLowerCase() === "jpeg" ? "jpg" : topicImage[2].toLowerCase();
    return serveTopicImage(env, topicImageObjectKey(topicImage[1], ext));
  }

  const audioUpload = pathname.match(/^\/api\/worker\/audio\/([^/]+)$/);
  if (method === "GET" && audioUpload) {
    const audioId = decodeURIComponent(audioUpload[1] || "");
    const response = await serveNovelAudio(env, audioId, request);
    if (!response) return errorJson("没有这份音频。", 404);
    return response;
  }
  if ((method === "PUT" || method === "POST") && audioUpload) {
    const audioId = decodeURIComponent(audioUpload[1] || "");
    const contentType = request.headers.get("content-type") || "audio/mpeg";
    if (!/^audio\//i.test(contentType) && contentType !== "application/octet-stream") {
      return errorJson("只接受音频文件。", 415);
    }
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 20 * 1024 * 1024) return errorJson("音频文件太大。", 413);
    try {
      return json(await putNovelAudio(env, audioId, request.body, contentType));
    } catch (error) {
      return errorJson(error.message || "上传试听文件失败。", error.statusCode || 502);
    }
  }

  if (method === "POST" && pathname === "/api/worker/tasks/sync") {
    const body = await readJson(request);
    const patches = Array.isArray(body.tasks) ? body.tasks : (body.taskId || body.id ? [body] : []);
    if (!patches.length) return json({ ok: true, updated: 0 });
    const changed = [];
    for (const patch of patches) {
      const taskId = String(patch.taskId || patch.id || "").trim();
      const task = taskId ? await getAutoTask(env.DB, taskId) : null;
      if (!task || isDeletedTask(task)) continue;
      const incoming = Array.isArray(patch.generatedVideos) ? patch.generatedVideos : [];
      const generatedVideos = mergeGeneratedVideos(task.generatedVideos, incoming);
      const expectedVideoCount = expectedTaskVideoCount({
        ...task,
        expectedVideoCount: patch.expectedVideoCount || task.expectedVideoCount
      }, { progressTotal: patch.progressTotal }, generatedVideos);
      changed.push({
        ...task,
        expectedVideoCount,
        generatedVideos,
        failedVideoCount: Number(patch.failedVideoCount || task.failedVideoCount || 0),
        progress: {
          current: Math.max(Number(task.progress?.current) || 0, generatedVideos.length),
          total: expectedVideoCount,
          percent: Number(patch.percent || task.progress?.percent || 0)
        },
        updatedAt: now()
      });
    }
    if (changed.length) await saveAutoTasks(env.DB, changed);
    return json({ ok: true, updated: changed.length });
  }

  if (method === "POST" && pathname === "/api/worker/publish-records/sync") {
    return handlePublishRecordsSyncV2(env, await readJson(request), ctx, request);
  }

  if (method === "POST" && pathname === "/api/worker/sync") {
    const body = await readJson(request);
    const stamp = now();
    const syncWorkerId = String(body.workerId || request.headers.get("x-factory-worker") || "worker").slice(0, 80);
    if (Array.isArray(body.assetGroups)) {
      await kvSet(env.DB, "asset-groups", mergeWorkerCatalog(await kvGet(env.DB, "asset-groups", []), body.assetGroups, syncWorkerId));
    }
    if (Array.isArray(body.audioGroups)) {
      await kvSet(env.DB, "audio-groups", mergeWorkerCatalog(await kvGet(env.DB, "audio-groups", []), body.audioGroups, syncWorkerId));
    }
    // A freshly set-up worker has no local reddit-mix-settings.json and sends {};
    // that must not wipe the settings another worker already synced.
    if (hasOwnKeys(body.redditMixSettings)) await kvSet(env.DB, "reddit-mix-settings", body.redditMixSettings);
    let novelImport = null;
    if (body.novelContent && typeof body.novelContent === "object") {
      novelImport = await mergeImportedNovelStore(env.DB, body.novelContent);
    }
    if (Array.isArray(body.officialPublishRecords)) {
      await mergeAndStorePublishRecords(env.DB, body.officialPublishRecords);
      const registration = ensurePublishWebhookLazily(env, env.DB, { requestUrl: request.url });
      if (ctx?.waitUntil) ctx.waitUntil(registration);
      else await registration;
    }
    let archive = null;
    if (body.refreshOfficialArchive) {
      archive = await refreshOfficialArchive(env, env.DB);
    }
    await kvSet(env.DB, "factory-worker-status", {
      running: true,
      cloud: false,
      workerId: syncWorkerId,
      retentionHours: Number(body.retentionHours || 48),
      lastSeenAt: stamp,
      message: "本机工人在线，混剪任务会在 Local Factory 执行。"
    });
    await upsertWorkerRecord(env.DB, syncWorkerId, {});
    return json({ ok: true, novelImport, archive });
  }

  if (method === "POST" && pathname === "/api/worker/backfill-audio-durations") {
    try {
      return json(await backfillMissingAudioDurations(env, env.DB, await readJson(request).catch(() => ({}))));
    } catch (error) {
      return errorJson(error.message || "回填音频时长失败。", error.statusCode || 400);
    }
  }

  if (method === "POST" && pathname === "/api/worker/enqueue-imported-transcripts") {
    try {
      const importedPass = await enqueueImportedTranscriptPass(env.DB, await readJson(request).catch(() => ({})));
      await requeueStaleImportedTranscripts(env.DB);
      return json({ importedPass, kicked: true });
    } catch (error) {
      return errorJson(error.message || "排队已导入音频失败。", error.statusCode || 400);
    }
  }

  if (method === "POST" && pathname === "/api/worker/reset-running-transcripts") {
    try {
      return json(await resetRunningImportedTranscripts(env.DB));
    } catch (error) {
      return errorJson(error.message || "清理卡住的识别失败。", error.statusCode || 400);
    }
  }

  if (method === "POST" && pathname === "/api/worker/compact-transcripts") {
    try {
      return json(await compactNovelContentTranscripts(env.DB, await readJson(request).catch(() => ({}))));
    } catch (error) {
      return errorJson(error.message || "压缩书单识别结果失败。", error.statusCode || 400);
    }
  }

  if (method === "GET" && pathname === "/api/worker/transcribe-status") {
    try {
      return json(await transcriptQueueStatus(env.DB));
    } catch (error) {
      return errorJson(error.message || "读取识别队列失败。", error.statusCode || 400);
    }
  }

  if (method === "POST" && pathname === "/api/worker/transcribe-next") {
    try {
      return json(await acceptTranscriptQueueTick(env, env.DB));
    } catch (error) {
      return errorJson(error.message || "识别下一条失败。", error.statusCode || 400);
    }
  }

  if (method === "POST" && pathname === "/api/worker/repair-peer-audios") {
    try {
      return json(await repairOverwrittenPeerAudios(env, env.DB, await readJson(request).catch(() => ({}))));
    } catch (error) {
      return errorJson(error.message || "修复同行音频失败。", error.statusCode || 400);
    }
  }

  // A fresh worker machine needs the shared service credentials the factory
  // already holds (desk bridge key, ElevenLabs key) so nothing has to be copied
  // from another machine. Worker-token protected like every /api/worker route.
  if (method === "GET" && pathname === "/api/worker/bootstrap") {
    const official = await kvGet(env.DB, "official-settings", {});
    const psychology = await kvGet(env.DB, "psychology-settings", {});
    return json({
      signalDesk: {
        baseUrl: String(official.baseUrl || env.SIGNAL_DESK_BASE_URL || "https://tiktokaitool.com").replace(/\/+$/, ""),
        apiKey: String(official.apiKey || env.SIGNAL_DESK_BRIDGE_KEY || "").trim()
      },
      elevenLabsApiKey: String(env.ELEVENLABS_API_KEY || psychology.elevenLabsApiKey || "").trim(),
      redditMixSettings: await kvGet(env.DB, "reddit-mix-settings", {})
    });
  }

  if (method === "POST" && pathname === "/api/worker/hello") {
    const payload = await readJson(request).catch(() => ({}));
    const workerId = String(payload.workerId || request.headers.get("x-factory-worker") || "worker").slice(0, 80);
    const stamp = now();
    // One worker holds at most a handful of running jobs (render + publish
    // lanes); the cap only guards against a runaway table.
    const rows = await env.DB.prepare(`
      SELECT * FROM factory_jobs WHERE status = 'running' AND worker_id = ? ORDER BY claimed_at LIMIT 200
    `).bind(workerId).all();
    let requeued = 0;
    for (const job of rows.results || []) {
      if (!isOrphanRunningJob(job, workerId)) continue;
      const changed = await env.DB.prepare(`
        UPDATE factory_jobs
        SET status = 'queued', worker_id = '', claimed_at = 0, message = ?, updated_at = ?
        WHERE id = ? AND status = 'running' AND worker_id = ?
      `).bind("工人重启，已重新排队", stamp, job.id, workerId).run();
      if (!changed.meta?.changes) continue;
      await syncAutoTaskFromJob(env.DB, { ...job, status: "queued", message: "工人重启，已重新排队", percent: 0 }).catch((error) => {
        console.error("syncAutoTaskFromJob", error?.message || error);
      });
      requeued += 1;
    }
    await kvSet(env.DB, "factory-worker-status", {
      running: true,
      cloud: false,
      workerId,
      lastSeenAt: stamp,
      message: requeued ? `本机工人已上线，${requeued} 条中断任务已重新排队。` : "本机工人在线，混剪任务会在 Local Factory 执行。"
    });
    await upsertWorkerRecord(env.DB, workerId, {
      psychologyBatchUpload: payload.psychologyBatchUpload === true,
      psychologyPublishRetry: payload.psychologyPublishRetry === true,
      label: String(payload.label || "").slice(0, 80),
      hostname: String(payload.hostname || "").slice(0, 80),
      assignedOnly: payload.assignedOnly === true,
      renderConcurrency: Math.max(0, Number(payload.renderConcurrency) || 0),
      publishConcurrency: Math.max(0, Number(payload.publishConcurrency) || 0),
      renderJobTypes: Array.isArray(payload.renderJobTypes) ? payload.renderJobTypes.map((item) => String(item || "").slice(0, 40)).filter(Boolean).slice(0, 20) : [],
      lastHelloAt: stamp
    });
    // splitPublish tells the worker it may finish a render job with
    // publishPending and let the cloud enqueue the official-publish follow-up.
    return json({ ok: true, requeued, splitPublish: true });
  }

  if (method === "POST" && pathname === "/api/worker/claim") {
    const payload = await readJson(request).catch(() => ({}));
    const workerId = String(payload.workerId || request.headers.get("x-factory-worker") || "worker").slice(0, 80);
    if (payload.studioNode === true) {
      // A node draws with a copy of the engine. An outdated copy gets no film, only the version to fetch.
      const engine = await studioBundleVersion(env);
      if (!engine || payload.studioVersion !== engine) return json({ job: null, studioVersion: engine });
    }
    if (payload.studioEngine === true && payload.lane !== "publish") await requeueLostStudioFilms(env.DB);
    const filter = claimTypeFilter(payload);
    const job = await env.DB.prepare(`
      SELECT * FROM factory_jobs WHERE status = 'queued' AND available_at <= ?${filter.sql} ORDER BY created_at LIMIT 1
    `).bind(now(),...filter.binds).first();
    if (!job) return json({ job: null });
    try { await assertAutoJobAccess(env, job, {fresh:false}); }
    catch (error) {
      const transient=temporaryAccessError(error), count=Number(job.auto_retry_count)||0;
      const retry=transient&&count<2, nextAt=retry?now()+[30000,60000][count]:0;
      const diagnostic=publishDiagnostic(error,'account-access');
      const changed=await env.DB.prepare("UPDATE factory_jobs SET status=?,error=?,message=?,updated_at=?,available_at=?,auto_retry_count=?,retry_history_json=? WHERE id=? AND status='queued'")
        .bind(retry?'queued':'failed',diagnostic.message,retry?'账号服务暂不可用，等待自动重试':transient?'账号查询失败，已重试 2 次':'发布权限已变更',now(),nextAt,retry?count+1:count,JSON.stringify([...JSON.parse(job.retry_history_json||'[]'),diagnostic].slice(-10)),job.id).run();
      if(changed.meta?.changes)await storePsychologyFailures(env.DB,await failureItems(env.DB,job),diagnostic,retry?count+1:count,nextAt);
      return json({ job: null });
    }
    const workerCopy = workerJob({ ...job, status: 'running' });
    const studioKind = job.type === 'psychology-studio-render' ? workerCopy.payload.spec?.kind || '' : '';
    if (studioKind === 'episode' || (job.type === 'psychology-studio-render' && (workerCopy.payload.spec?.versionId || workerCopy.payload.spec?.mediaId))) {
      const render = await env.DB.prepare('SELECT owner_id FROM psychology_studio_renders WHERE job_id=?1 UNION ALL SELECT owner_id FROM psychology_studio_scripts WHERE listen_job_id=?1').bind(job.id).first();
      try {
        if (!render) throw Object.assign(new Error('任务对应的文案已不存在'), {statusCode:409});
        if (['film','listen'].includes(studioKind)) workerCopy.payload = await (await import('./studio-library.js')).prepareFilmPayload(env,render.owner_id,workerCopy.payload);
        else {
        const {prepareStudioPayload} = await import('./studio-variant-images.js');
        workerCopy.payload = await prepareStudioPayload(env,render.owner_id,workerCopy.payload);
        }
      } catch (error) {
        if (![400,409].includes(error.statusCode)) throw error;
        const fail = await env.DB.prepare("UPDATE factory_jobs SET status='failed',error=?,updated_at=? WHERE id=? AND status='queued'").bind(error.message,now(),job.id).run();
        if(fail.meta.changes) await (await import('./psychology-studio.js')).syncStudioRenderFromJob(env.DB,{...job,status:'failed',error:error.message});
        return json({job:null});
      }
    }
    const stamp = now();
    const changed = await env.DB.prepare(`
      UPDATE factory_jobs
      SET status = 'running', worker_id = ?, claimed_at = ?, updated_at = ?, message = '工人机已接单'
      WHERE id = ? AND status = 'queued'
    `).bind(workerId, stamp, stamp, job.id).run();
    if (!changed.meta?.changes) return json({ job: null });
    await syncAutoTaskFromJob(env.DB, { ...job, status: "running", message: "工人机已接单", percent: 2 });
    if (job.type === "psychology-studio-render") {
      await (await import('./psychology-studio.js')).syncStudioRenderFromJob(env.DB, { ...job, status: "running", message: "工人机已接单", percent: 2 });
    }
    return json({ job: workerCopy });
  }

  if (method === "GET" && pathname === "/api/worker/studio-engine") {
    const bundle = await env.ASSETS?.fetch(new Request(new URL("/studio-node/bundle.json.gz", url)));
    if (!bundle?.ok) return errorJson("出片程序包还没有随工厂一起部署。", 503);
    return new Response(bundle.body, { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
  }

  const jobMatch = pathname.match(/^\/api\/worker\/jobs\/([^/]+)$/);
  if (method === "GET" && jobMatch) {
    const job = await getJob(env.DB, decodeURIComponent(jobMatch[1]));
    if (!job) return errorJson("任务不存在。", 404);
    return json({ job: workerJob(job), cancelled: isCancelledJob(job) });
  }

  const progressMatch = pathname.match(/^\/api\/worker\/jobs\/([^/]+)\/progress$/);
  if (method === "POST" && progressMatch) {
    const jobId = safeId(decodeURIComponent(progressMatch[1]));
    const current = await getJob(env.DB, jobId);
    if (!current) return errorJson("任务不存在。", 404);
    if (isCancelledJob(current)) return json({ ok: true, cancelled: true });
    if (takenFromStudioNode(current, request)) return json({ ok: true, cancelled: true });
    const body = await readJson(request);
    const stamp = now();
    await env.DB.prepare(`
      UPDATE factory_jobs SET percent = ?, message = ?, result_json = ?, updated_at = ?
      WHERE id = ? AND status = 'running'
    `).bind(
      Math.max(0, Math.min(100, Number(body.percent) || 0)),
      String(body.message || "").slice(0, 500),
      JSON.stringify(slimJobResult(body.result)),
      stamp,
      jobId
    ).run();
    const job = await getJob(env.DB, jobId);
    if (isCancelledJob(job)) return json({ ok: true, cancelled: true });
    if (job) await syncAutoTaskFromJob(env.DB, job).catch((error) => {
      console.error("syncAutoTaskFromJob", error?.message || error);
    });
    if (job?.type === "psychology-studio-render") {
      await (await import('./psychology-studio.js')).syncStudioRenderFromJob(env.DB, job);
    }
    return json({ ok: true, cancelled: false });
  }

  const completeMatch = pathname.match(/^\/api\/worker\/jobs\/([^/]+)\/complete$/);
  if (method === "POST" && completeMatch) {
    const jobId = safeId(decodeURIComponent(completeMatch[1]));
    const current = await getJob(env.DB, jobId);
    if (!current) return errorJson("任务不存在。", 404);
    if (takenFromStudioNode(current, request)) return json({ ok: true, duplicate: true });
    const psychologyAttempt=isPsychologyPublishAttempt(current)||current.type==='psychology-video-cleanup';
    if(psychologyAttempt && current.status!=='running')return json({ok:true,duplicate:true});
    if(psychologyAttempt && current.worker_id!==request.headers.get('x-factory-worker'))return errorJson('只能由接单工人完成任务。',409);
    const body = await readJson(request);
    if (body.retry === true && current.status !== "running") return json({ ok: true, duplicate: true });
    if(current.type==='psychology-video-cleanup'&&!body.error&&!body.cancelled){const file=await env.DB.prepare('SELECT cleaned_at FROM psychology_video_hit_local_files WHERE cleanup_job_id=?').bind(jobId).first();if(!file?.cleaned_at)return errorJson('清理尚未确认，不能完成任务。',409);}
    const stamp = now();
    const rawResult = body.result && typeof body.result === "object" ? body.result : {};
    const cancelled = Boolean(body.cancelled) || isCancelledJob(current);
    const nextStatus = completeJobNextStatus({
      existingStatus: current.status,
      cancelled,
      failed: Boolean(body.error)
    });
    const completed=await env.DB.prepare(`
      UPDATE factory_jobs
      SET status = ?, percent = ?, message = ?, result_json = ?, error = ?, completed_at = ?, updated_at = ?
      WHERE id = ? AND (?=0 OR status='running')
    `).bind(
      nextStatus,
      nextStatus === "cancelled" ? Number(current.percent || body.percent || 0) : (Boolean(body.error) ? Number(body.percent || 0) : 100),
      String(nextStatus === "cancelled" ? (body.message || current.message || "已取消") : (body.message || (body.error ? body.error : "完成"))).slice(0, 500),
      JSON.stringify(persistableJobResult(rawResult)),
      nextStatus === "cancelled" ? "" : String(body.error || ""),
      stamp,
      stamp,
      jobId,psychologyAttempt?1:0
    ).run();
    if(psychologyAttempt&&!completed.meta?.changes)return json({ok:true,duplicate:true});
    const job = await getJob(env.DB, jobId);
    if (job) {
      await syncAutoTaskFromJob(env.DB, job).catch((error) => {
        console.error("syncAutoTaskFromJob", error?.message || error);
      });
      if (job.type === "psychology-studio-render") {
        await (await import('./psychology-studio.js')).syncStudioRenderFromJob(env.DB, job, rawResult.heard);
      }
      await projectJobException(env.DB, job).catch((error) => {
        console.error("novel-exception-project-job", error?.message || error);
      });
    }
    if(job && !cancelled)await finishPsychologyPublishAttempt(env.DB,job,body.error||rawResult.publishError);
    const result = persistableJobResult(rawResult);
    if (job && nextStatus === "done" && rawResult.publishPending) {
      await enqueueOfficialPublishFollowup(env.DB, job, rawResult).catch(async (error) => {
        console.error("official-publish-followup", error?.message || error);
        if (JSON.parse(job.payload_json || '{}').psychologyAutomation) {
          await env.DB.prepare("UPDATE factory_jobs SET status='failed',error=?,message='自动发布排队失败，请重试' WHERE id=?").bind(error.message || '自动发布排队失败',job.id).run();
        }
      });
    }
    let incoming = Array.isArray(rawResult.officialPublishRecords) ? rawResult.officialPublishRecords : [];
    const automation=parseJson(current.payload_json,{}).psychologyAutomation;
    if(automation&&incoming.length===1)incoming=incoming.map(r=>({...r,id:'psychology:'+automation.id,autoTaskId:automation.id,autoBatchId:automation.batchId}));
    if (shouldWriteOfficialPublishRecords({ existingStatus: nextStatus, cancelled, records: incoming })) {
      try {
        await mergeAndStorePublishRecords(env.DB, incoming);
      } catch (error) {
        console.error("official-publish-records", error?.message || error);
      }
    }
    if (job?.type === "audio-generate" || job?.type === "audio-import") {
      if (nextStatus !== "cancelled" && Array.isArray(result.items) && result.items.length) {
        await attachAudioGenerateResults(env.DB, result.items);
      }
    }
    if (job?.type === "opening-variants" && nextStatus === "done") {
      await autoKeepAndVoiceOpeningJob(env.DB, job, result).catch((error) => {
        console.error("autoKeepAndVoiceOpeningJob", error?.message || error);
      });
    }
    return json({ ok: true, cancelled: nextStatus === "cancelled" });
  }

  if (method === "GET" && pathname === "/api/worker/jobs") {
    const { results } = await env.DB.prepare("SELECT * FROM factory_jobs ORDER BY created_at DESC LIMIT 50").all();
    return json({ jobs: (results || []).map(publicJob) });
  }

  if (method === "GET" && pathname === "/api/worker/audio-hit-weights") {
    return json(await buildWorkerAudioHitWeights(env.DB));
  }

  if (method === "POST" && pathname === "/api/worker/novel-exceptions/events") {
    try {
      return json(await ingestWorkerNovelExceptionEvents(
        env.DB,
        await readJson(request),
        request.headers.get("x-factory-worker") || "",
        env
      ));
    } catch (error) {
      return errorJson(error.message || "上报异常失败。", error.statusCode || 400);
    }
  }

  return errorJson("未知工人接口。", 404);
}

export function publicJob(job) {
  const result = parseJson(job.result_json, {});
  return {
    ...result,
    jobId: job.id,
    id: job.id,
    type: job.type,
    status: job.status,
    percent: Number(job.percent || 0),
    message: job.message || "",
    error: job.error || "",
    workerId: String(job.worker_id || ""),
    result,
    createdAt: Number(job.created_at || 0),
    updatedAt: Number(job.updated_at || 0)
  };
}

function workerJob(job) {
  return {
    ...publicJob(job),
    payload: psychologyPublishPayload(job.type, psychologyImagePayload(job.type, parseJson(job.payload_json, {})))
  };
}

function bearer(request) {
  const authorization = request.headers.get("authorization") || "";
  if (authorization.toLowerCase().startsWith("bearer ")) return authorization.slice(7).trim();
  return String(request.headers.get("x-factory-worker-token") || "").trim();
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function hasOwnKeys(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;
}

// Studio nodes are extra computers that only draw films (scripts/studio-node). Their ids start with this.
const STUDIO_NODE_PREFIX = "studio-";
// A node reports every 20 seconds while it works, so this long without a word means it was switched off.
export const STUDIO_NODE_LOST_MS = 10 * 60 * 1000;

async function studioBundleVersion(env) {
  const response = await env.ASSETS?.fetch(new Request("https://assets.local/studio-node/version.json"));
  return response?.ok ? String((await response.json()).version || "") : "";
}

async function requeueLostStudioFilms(db) {
  const { results } = await db.prepare(`
    SELECT * FROM factory_jobs WHERE type = 'psychology-studio-render' AND status = 'running' AND worker_id LIKE '${STUDIO_NODE_PREFIX}%' AND updated_at < ? LIMIT 20
  `).bind(now() - STUDIO_NODE_LOST_MS).all();
  for (const job of results || []) {
    const message = "出片电脑断线，已重新排队";
    const changed = await db.prepare(`
      UPDATE factory_jobs SET status = 'queued', worker_id = '', claimed_at = 0, percent = 1, message = ?, updated_at = ?
      WHERE id = ? AND status = 'running' AND worker_id = ? AND updated_at = ?
    `).bind(message, now(), job.id, job.worker_id, job.updated_at).run();
    if (changed.meta?.changes) await (await import('./psychology-studio.js')).syncStudioRenderFromJob(db, { ...job, status: "queued", percent: 1, message });
  }
}

// True for a node that comes back after its film was given to another computer.
function takenFromStudioNode(job, request) {
  const worker = String(request.headers.get("x-factory-worker") || "");
  return job.type === "psychology-studio-render" && worker.startsWith(STUDIO_NODE_PREFIX) && worker !== job.worker_id;
}

const CLAIM_TYPE_LIMIT = 20;
const OFFICIAL_PUBLISH_TYPE = "official-publish";

// Workers run separate lanes (render vs. publish); each lane claims only its
// own job types so a long upload never blocks a render slot and vice versa.
//
// Jobs can be pinned to one machine: payload.targetWorkerId is set when the
// task is created for a specific worker (its assets live only there), and
// payload.renderWorkerId is set on official-publish follow-ups (the files sit
// on the disk of the worker that rendered them). A worker only claims jobs
// pinned to itself or not pinned at all; with assignedOnly it skips the
// unpinned ones too, which is how a secondary machine avoids grabbing tasks
// whose material it does not have.
const JOB_WORKER_SQL = "COALESCE(NULLIF(json_extract(payload_json, '$.targetWorkerId'), ''), NULLIF(json_extract(payload_json, '$.renderWorkerId'), ''), '')";

export function claimTypeFilter(payload = {}) {
  const clean = (list) => [...new Set((Array.isArray(list) ? list : [])
    .map((value) => String(value || "").trim().slice(0, 40))
    .filter(Boolean))].slice(0, CLAIM_TYPE_LIMIT);
  const types = clean(payload.types);
  const excludeTypes = clean(payload.excludeTypes);
  // These job types belong exclusively to Cloudflare Workflows, never local workers.
  if ((!types.length || types.includes('psychology-photo-story')) && !excludeTypes.includes('psychology-photo-story')) excludeTypes.push('psychology-photo-story');
  if ((!types.length || types.includes('psychology-recreation')) && !excludeTypes.includes('psychology-recreation')) excludeTypes.push('psychology-recreation');
  const workerId = String(payload.workerId || "").trim().slice(0, 80);
  let sql = " AND COALESCE(json_extract(payload_json, '$.cloudPhotoRender'),0)<>1";
  if(payload.psychologyBatchUpload!==true)sql += " AND COALESCE(json_extract(payload_json, '$.psychologyAutomation.submissionMode'), '')<>'grouped'";
  if(payload.psychologyVideoCleanup!==true)sql += " AND type<>'psychology-video-cleanup'";
  if(payload.psychologyVideoRemix!==true)sql += " AND type<>'psychology-video-remix'";
  if(payload.psychologyVideoTransfer!==true)sql += " AND type NOT IN ('psychology-selected-video','psychology-video-archive')";
  if(payload.psychologyStudioRender!==true)sql += " AND type<>'psychology-studio-render'";
  // Older renderers cannot run the Python studio engine.
  if(payload.studioEngine!==true)sql += " AND NOT (type='psychology-studio-render' AND COALESCE(json_extract(payload_json,'$.spec.kind'),'') IN ('film','listen'))";
  // Studio nodes only draw films, and only those with an AI voice when they carry the voice program.
  if(payload.studioNode===true){
    sql += " AND type='psychology-studio-render' AND json_extract(payload_json,'$.spec.kind')='film'";
    if(payload.studioVoice!==true)sql += " AND COALESCE(json_extract(payload_json,'$.spec.script.audio.mode'),'')='original'";
  }
  if(payload.psychologyPublishRetry!==true)sql += " AND type<>'psychology-publish-submit'";
  const binds = [];
  if (types.length) {
    sql += ` AND type IN (${types.map(() => "?").join(", ")})`;
    binds.push(...types);
  }
  if (excludeTypes.length) {
    sql += ` AND type NOT IN (${excludeTypes.map(() => "?").join(", ")})`;
    binds.push(...excludeTypes);
  }
  if (workerId) {
    sql += payload.assignedOnly ? ` AND ${JOB_WORKER_SQL} = ?` : ` AND ${JOB_WORKER_SQL} IN ('', ?)`;
    binds.push(workerId);
  }
  return { sql, binds, types, excludeTypes };
}

const WORKERS_KEY = "factory-workers";
export const WORKER_ONLINE_WINDOW_MS = 10 * 60 * 1000;

// One row per worker machine, kept in kv so the task form can offer "run on
// which machine" and show who is online. hello writes the static bits, every
// sync bumps lastSeenAt.
export async function upsertWorkerRecord(db, workerId, patch = {}) {
  const id = String(workerId || "").trim().slice(0, 80);
  if (!id) return null;
  const all = await kvGet(db, WORKERS_KEY, {});
  const current = all && typeof all === "object" && all[id] && typeof all[id] === "object" ? all[id] : {};
  const next = { ...current, ...patch, workerId: id, lastSeenAt: now() };
  await kvSet(db, WORKERS_KEY, { ...(all && typeof all === "object" ? all : {}), [id]: next });
  return next;
}

export async function listWorkerRecords(db, at = now()) {
  const all = await kvGet(db, WORKERS_KEY, {});
  return Object.values(all && typeof all === "object" ? all : {})
    .filter((item) => item && item.workerId)
    .map((item) => ({ ...item, online: at - Number(item.lastSeenAt || 0) <= WORKER_ONLINE_WINDOW_MS }))
    .sort((left, right) => String(left.workerId).localeCompare(String(right.workerId)));
}

// Asset/audio catalogs are pushed per machine; keep every machine's entries
// side by side (tagged with workerId) instead of letting the last push win.
// Untagged entries predate multi-worker and are replaced once a push carries
// the same id.
export function mergeWorkerCatalog(existing, incoming, workerId) {
  const id = String(workerId || "").trim();
  const list = Array.isArray(incoming) ? incoming.filter((item) => item && typeof item === "object") : [];
  const tagged = list.map((item) => ({ ...item, workerId: id }));
  const incomingIds = new Set(tagged.map((item) => String(item.id || "")));
  const kept = (Array.isArray(existing) ? existing : []).filter((item) => {
    if (!item || typeof item !== "object") return false;
    const owner = String(item.workerId || "");
    if (owner === id) return false;
    if (!owner && incomingIds.has(String(item.id || ""))) return false;
    return true;
  });
  return [...kept, ...tagged];
}

export function officialPublishFollowupPayload(job, rawResult = {}) {
  const payload = parseJson(job?.payload_json, {});
  const publish = payload.publish && typeof payload.publish === "object" ? payload.publish : {};
  const videos = (Array.isArray(rawResult.results) ? rawResult.results : []).filter((video) => String(video?.fileName || "").trim());
  if (payload.publishOnly || !videos.length) return null;
  if (String(publish.provider || "").trim().toLowerCase() !== "official" || publish.autoPublish === false) return null;
  const taskId = String(payload.taskId || "").trim();
  return {
    taskId,
    taskName: String(payload.taskName || job.title || ""),
    taskType: OFFICIAL_PUBLISH_TYPE,
    publishOnly: true,
    publish,
    generation: payload.generation && typeof payload.generation === "object" ? payload.generation : payload,
    videos,
    generatedVideos: videos,
    renderJobId: String(job.id || ""),
    renderWorkerId: String(job.worker_id || "")
  };
}

async function enqueueOfficialPublishFollowup(db, job, rawResult) {
  const payload = officialPublishFollowupPayload(job, rawResult);
  if (!payload) return null;
  const automated = await enqueueAutoVideoPublish(db, job, payload);
  if (automated) return automated;
  const publishJob = await enqueueJob(db, {
    type: "official-publish",
    title: `${payload.taskName || job.title || "任务"} · 官方发布`,
    payload,
    createdBy: job.created_by
  });
  if (payload.taskId) {
    const task = await getAutoTask(db, payload.taskId);
    if (task && !isDeletedTask(task)) {
      await saveAutoTask(db, {
        ...task,
        generationJobId: publishJob.id,
        status: "queued",
        phase: "publish-queued",
        message: `已出片 ${payload.videos.length} 条，等待本机工人提交官方发布。`,
        updatedAt: now()
      });
    }
  }
  return publishJob;
}

export function isDeletedTask(task) {
  return Boolean(task) && (Number(task.deleted) === 1 || task.status === "deleted");
}

export function videosForOfficialRetry(task = {}, job = null) {
  const live = job ? applyJobToTask({ ...task }, job) : task;
  const videos = Array.isArray(live?.generatedVideos) ? live.generatedVideos.filter((item) => String(item?.fileName || "").trim()) : [];
  if (videos.length) return videos;
  const results = Array.isArray(task?.publishResults) ? task.publishResults : [];
  const names = [...new Set(results.map((item) => String(item?.fileName || "").trim()).filter(Boolean))];
  return names.map((fileName) => ({ fileName }));
}

export function mergeGeneratedVideos(existing, incoming) {
  const current = Array.isArray(existing) ? existing.filter(Boolean) : [];
  const next = Array.isArray(incoming) ? incoming.filter(Boolean) : [];
  if (!next.length) return current;
  if (!current.length || next.length >= current.length) return next;
  const seen = new Set(current.map((video) => String(video.fileName || video.outputPath || "").trim()).filter(Boolean));
  const extras = next.filter((video) => {
    const key = String(video.fileName || video.outputPath || "").trim();
    return key && !seen.has(key);
  });
  return extras.length ? current.concat(extras) : current;
}

export function expectedTaskVideoCount(task = {}, result = {}, videos = []) {
  return Math.max(
    Number(task.expectedVideoCount) || 0,
    Number(task.generation?.totalVideos) || 0,
    Number(result.progressTotal) || 0,
    Number(task.progress?.total) || 0,
    Array.isArray(videos) ? videos.length : 0
  );
}

export function applyJobToTask(task, job) {
  if (!task || !job) return task;
  if (isDeletedTask(task)) {
    return { ...task, deleted: 1, status: "deleted" };
  }
  const result = parseJson(job.result_json, {});
  const sameJob = !task.generationJobId || String(task.generationJobId) === String(job.id || "");
  const cancelled = isCancelledJob(job) || (sameJob && String(task.status || "") === "canceled");
  const publishOnly = Boolean(result.publishOnly) || job.type === "official-publish";
  const incomingVideos = Array.isArray(result.results) ? result.results : [];
  const generatedVideos = mergeGeneratedVideos(task.generatedVideos, incomingVideos);
  const publishResults = cancelled
    ? (Array.isArray(task.publishResults) ? task.publishResults : [])
    : (Array.isArray(result.publishResults) ? result.publishResults : (task.publishResults || []));
  const expectedVideoCount = expectedTaskVideoCount(task, result, generatedVideos);
  const generatedCount = Math.max(Number(result.progressCurrent) || 0, generatedVideos.length);
  const publishFailed = Boolean(result.publishFailed);
  const generationFailed = (job.status === "failed" || Boolean(job.error)) && !generatedVideos.length && !publishOnly;
  const done = job.status === "done" && !publishFailed;
  const publishing = Boolean(result.publishProgress) && !done && !cancelled && !generationFailed;
  const status = cancelled
    ? "canceled"
    : generationFailed
      ? "failed"
      : publishFailed
        ? "needs_attention"
        : done
          ? "done"
          : "running";
  const phase = cancelled
    ? "canceled"
    : generationFailed
      ? "failed"
      : publishing
        ? "publishing"
        : publishFailed
          ? "needs_attention"
          : done
            ? (publishResults.length ? "done" : "generated")
            : publishOnly
              ? "publishing"
              : "generating";
  return {
    ...task,
    generationJobId: job.id,
    expectedVideoCount,
    status,
    phase,
    message: job.message || task.message || "",
    error: generationFailed ? (job.error || "") : "",
    publishError: result.publishError || (publishFailed ? job.error : "") || "",
    progress: {
      current: generatedCount,
      total: expectedVideoCount,
      percent: Number(job.percent || 0)
    },
    publishProgress: result.publishProgress || task.publishProgress || null,
    generatedVideos,
    publishResults,
    publishSummary: result.publishSummary || task.publishSummary || null,
    generationWarnings: Array.isArray(result.warnings) ? result.warnings : (task.generationWarnings || []),
    updatedAt: Number(job.updated_at || task.updatedAt || 0),
    generationCompletedAt: generatedVideos.length || done || publishFailed
      ? Number(job.completed_at || task.generationCompletedAt || Date.now())
      : task.generationCompletedAt || null
  };
}

async function syncAutoTaskFromJob(db, job) {
  const payload = parseJson(job.payload_json, {});
  const taskId = String(payload.taskId || "").trim();
  if (!taskId) return;
  const task = await getAutoTask(db, taskId);
  if (!task || isDeletedTask(task)) return;
  await saveAutoTask(db, applyJobToTask(task, job));
}

function publicPhotoPage(video) {
  const imageModel = String(video?.imageModel || "").slice(0, 40);
  const template = String(video?.template || "").slice(0, 80);
  const isPhoto = template === "psychology-photo-story" || ["z-image", "stock", "text-card"].includes(imageModel);
  if (!isPhoto) return {};
  const imageUrl = String(video.imageUrl || "");
  const fileUrl = String(video.fileUrl || "");
  return {
    imageUrl: /^https:\/\//i.test(imageUrl) || imageUrl.startsWith("/api/") ? imageUrl.slice(0, 4000) : "",
    fileUrl: fileUrl.startsWith("/api/") || /^https:\/\//i.test(fileUrl) ? fileUrl.slice(0, 4000) : "",
    imageModel: imageModel || (template === "psychology-photo-story" ? "z-image" : ""),
    sceneIndex: Number(video.sceneIndex),
    visualPrompt: String(video.visualPrompt || "").slice(0, 2000),
    subtitle: String(video.subtitle || "").slice(0, 200),
    body: String(video.body || "").slice(0, 800),
    text: String(video.text || "").slice(0, 800),
    textKind: String(video.textKind || "").slice(0, 20),
    stockQuery: String(video.stockQuery || "").slice(0, 200),
  };
}

function slimJobResult(value) {
  const result = value && typeof value === "object" ? value : {};
  const videos = Array.isArray(result.results) ? result.results : [];
  const slim = {
    publishOnly: Boolean(result.publishOnly),
    progressCurrent: Number(result.progressCurrent || videos.length || 0),
    progressTotal: Number(result.progressTotal || 0),
    publishProgress: result.publishProgress || null,
    publishFailed: Boolean(result.publishFailed),
    publishError: String(result.publishError || "").slice(0, 400),
    results: videos.slice(0, 80).map((video) => ({
      fileName: String(video?.fileName || ""),
      outputPath: String(video?.outputPath || video?.path || ""),
      videoUrl: String(video?.videoUrl || "").slice(0, 500),
      ...publicPhotoPage(video),
      contactSheetFileName: String(video?.contactSheetFileName || ""),
      contactSheetUrl: String(video?.contactSheetUrl || "").slice(0, 500),
      title: String(video?.title || "").slice(0, 160),
      template: String(video?.template || "").slice(0, 80),
      templateLabel: String(video?.templateLabel || "").slice(0, 120),
      quizType: String(video?.quizType || "").slice(0, 80),
      layout: String(video?.layout || "").slice(0, 40),
      language: String(video?.language || "").slice(0, 20),
      ttsProvider: String(video?.ttsProvider || "").slice(0, 40),
      duration: Math.max(0, Number(video?.duration) || 0),
      score: Math.max(0, Number(video?.score) || 0),
    }))
  };
  if (result.score && typeof result.score === "object") slim.score = result.score;
  if (result.plan && typeof result.plan === "object") slim.plan = result.plan;
  if (result.production) slim.production = compactProduction(result.production);
  if (Array.isArray(result.captionTimings)) slim.captionTimings = result.captionTimings.slice(0, 12);
  return slim;
}

async function autoKeepAndVoiceOpeningJob(db, job, result) {
  const payload = parseJson(job.payload_json, {});
  if (!payload.autoKeep || payload.autoKeptDone) return;
  const scripts = await persistOpeningVariantScripts(db, payload, result);
  if (!scripts.length) return;
  let audioJobId = "";
  if (payload.autoVoice) {
    const audioPayload = await buildAudioGeneratePayload(db, {
      novelId: payload.novelId,
      novelTitle: payload.title,
      voiceId: payload.voiceId,
      ttsProvider: payload.ttsProvider,
      speechSpeed: payload.speechSpeed,
      speakOpeningTitle: payload.speakOpeningTitle === true,
      items: scripts.map((script) => ({
        novelId: script.novelId,
        novelTitle: payload.title,
        scriptId: script.id,
        title: script.title,
        script: script.text,
        openingTitle: script.openingTitle,
        speakOpeningTitle: script.speakOpeningTitle === true,
        voiceId: payload.voiceId,
        speechSpeed: payload.speechSpeed,
        sourceType: script.sourceType
      }))
    });
    const audioJob = await enqueueJob(db, {
      type: "audio-generate",
      title: `${payload.title || "小说"} · 配音 ${audioPayload.items.length} 条`,
      payload: audioPayload,
      createdBy: job.created_by || ""
    });
    audioJobId = audioJob.id;
  }
  const existing = parseJson(job.result_json, {});
  const nextPayload = { ...payload, autoKeptDone: true };
  await db.prepare("UPDATE factory_jobs SET payload_json = ?, result_json = ?, updated_at = ? WHERE id = ?")
    .bind(
      JSON.stringify(nextPayload),
      JSON.stringify({
        ...existing,
        autoKeptScriptIds: scripts.map((script) => script.id),
        audioJobId
      }),
      now(),
      job.id
    )
    .run();
}

export function persistableJobResult(value) {
  const result = value && typeof value === "object" ? value : {};
  const slim = slimJobResult(result);
  const rendered = result.result && typeof result.result === "object" ? result.result : result;
  if (rendered.fileName) {
    slim.renderedArtifact = {
      fileName: String(rendered.fileName).slice(0, 240),
      videoUrl: String(rendered.videoUrl || "").slice(0, 500),
      language: rendered.language === "zh" ? "zh" : "en",
      questionCount: Math.max(0, Math.min(20, Number(rendered.questionCount) || 0)),
      durationSeconds: Math.max(0, Number(rendered.durationSeconds) || 0),
      seed: Math.max(0, Number(rendered.seed) || 0),
      backgroundMusic: String(rendered.backgroundMusic || "").slice(0, 120)
    };
  }
  if (Array.isArray(result.items)) slim.items = result.items;
  if (Array.isArray(result.publishResults)) slim.publishResults = result.publishResults.slice(0, 80);
  if (result.publishSummary) slim.publishSummary = result.publishSummary;
  if (Array.isArray(result.warnings)) slim.warnings = result.warnings.slice(0, 12);
  if (Array.isArray(result.variants)) {
    slim.variants = result.variants.slice(0, 10).map((variant, index) => compactOpeningVariant(variant, index)).filter((variant) => variant.script);
    slim.model = String(result.model || "").slice(0, 120);
    slim.reasoningEffort = String(result.reasoningEffort || "").slice(0, 40);
  }
  if (Array.isArray(result.autoKeptScriptIds)) {
    slim.autoKeptScriptIds = result.autoKeptScriptIds.map((id) => String(id || "").trim()).filter(Boolean).slice(0, 10);
  }
  if (result.audioJobId) slim.audioJobId = String(result.audioJobId).slice(0, 120);
  if (Array.isArray(result.titles)) {
    slim.titles = result.titles.slice(0, 10).map((item) => ({
      id: String(item?.id || "").slice(0, 120),
      openingTitle: String(item?.openingTitle || "").slice(0, 120),
      openingTitleZh: String(item?.openingTitleZh || "").slice(0, 120)
    })).filter((item) => item.id && item.openingTitle);
    slim.model = String(result.model || slim.model || "").slice(0, 120);
    slim.reasoningEffort = String(result.reasoningEffort || slim.reasoningEffort || "").slice(0, 40);
  }
  slim.failedVideoCount = Number(result.failedVideoCount || 0);
  return slim;
}

function compactOpeningVariant(value, index) {
  const variant = value && typeof value === "object" ? value : {};
  return {
    id: String(variant.id || `variant-${index + 1}`).slice(0, 120),
    style: String(variant.style || "").slice(0, 80),
    styleLabel: String(variant.styleLabel || "").slice(0, 80),
    title: String(variant.title || "").slice(0, 240),
    openingTitle: String(variant.openingTitle || "").slice(0, 120),
    script: String(variant.script || "").slice(0, 20000),
    titleZh: String(variant.titleZh || "").slice(0, 240),
    openingTitleZh: String(variant.openingTitleZh || "").slice(0, 120),
    scriptZh: String(variant.scriptZh || "").slice(0, 20000)
  };
}

export async function pruneFactoryJobs(db, keepDays = 30) {
  const cutoff = Date.now() - Math.max(1, Number(keepDays) || 30) * 86_400_000;
  await db.prepare(`
    DELETE FROM factory_jobs
    WHERE status IN ('done', 'failed', 'cancelled') AND updated_at < ?
  `).bind(cutoff).run();
}
