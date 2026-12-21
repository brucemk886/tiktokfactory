import { json, readJson, sha256Hex } from "./http.js";
import { crypt } from "./image-settings.js";
import { videoHitUser } from "./psychology-video-hits.js";

const origin = "https://factory.tiktokaitool.com";
const callback = origin + "/api/youtube/oauth/callback";
const api = "https://www.googleapis.com/youtube/v3/";
const scopes = ["youtube.readonly", "youtube.upload"].map(
  (s) => "https://www.googleapis.com/auth/" + s,
);
const emailScope = "https://www.googleapis.com/auth/userinfo.email";
const q = (db, s, ...v) => db.prepare(s).bind(...v);
const one = (...args) => q(...args).first();
const all = async (...args) => (await q(...args).all()).results;
const check = (ok, message, statusCode = 400) => {
  if (!ok) throw Object.assign(Error(message), { statusCode });
};
const configured = (e) =>
  !!(e.YOUTUBE_CLIENT_ID && e.YOUTUBE_CLIENT_SECRET && e.IMAGE_KEY_MASTER);
const allowed = (u) =>
  u?.role === "admin" &&
  ["youtube", "psychology-video-hits"].every((s) =>
    u.sidebarModules?.includes(s),
  );
const channelKey = (owner, id) => "youtube:" + owner + ":" + id;
const validAsset =
  " FROM psychology_video_assets a WHERE a.status='ready' AND a.cleanup_state='active' AND (EXISTS(SELECT 1 FROM psychology_video_hit_videos d WHERE d.id=a.id AND d.cleanup_state='active') OR EXISTS(SELECT 1 FROM psychology_video_hit_render_assets r WHERE r.asset_id=a.id))";
const asset = (db, id) =>
  one(db, "SELECT a.*" + validAsset + " AND a.id=?", id);
const google = async (url, init = {}) =>
  fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(60000),
    ...init,
  });
async function token(env, params) {
  const r = await google("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: env.YOUTUBE_CLIENT_ID,
      client_secret: env.YOUTUBE_CLIENT_SECRET,
      ...params,
    }),
  });
  const data = await r.json();
  if (!r.ok && data.error === "invalid_grant")
    throw Object.assign(Error("Google 授权已失效，请重新连接"), {invalidGrant:true,statusCode:401});
  check(
    r.ok && data.access_token,
    "Google 授权失效或配置不匹配，请重新连接频道。",
  );
  return data;
}
async function authResult(env, u, url) {
  const state = url.searchParams.get("state") || "";
  const used = await one(
    env.DB,
    "DELETE FROM yt_states WHERE state=? AND owner=? AND expires>? RETURNING state",
    await sha256Hex(state),
    u.id,
    Date.now(),
  );
  check(used, "授权请求过期或已使用，请重新连接。");
  const back = (result) =>
    new Response(null, {
      status: 303,
      headers: {
        location: origin + "/youtube?auth=" + result,
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
      },
    });
  const code = url.searchParams.get("code");
  if (!code) return back("cancel");
  try {
    const data = await token(env, {
      code,
      grant_type: "authorization_code",
      redirect_uri: callback,
    });
    if (
      !data.refresh_token ||
      !scopes.every((s) => data.scope?.split(" ").includes(s))
    )
      return back("scope");
    const response = await google(api + "channels?part=snippet&mine=true", {
      headers: { Authorization: "Bearer " + data.access_token },
    });
    const { items } = await response.json();
    if (!response.ok || items?.length !== 1) return back("channel");
    let email = "";
    if (data.scope.split(" ").some(s => s === emailScope || s === "email")) {
      try {
        const info = await google("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: "Bearer " + data.access_token },
          signal: AbortSignal.timeout(5000),
        });
        const profile = info.ok && await info.json();
        if (profile?.email_verified === true && typeof profile.email === "string")
          email = profile.email.trim();
      } catch {
        // Missing optional profile data must not block a valid channel grant.
      }
    }
    const c = items[0],
      secret = await crypt(
        env,
        { id: channelKey(u.id, c.id) },
        data.refresh_token,
      );
    await q(
      env.DB,
      "INSERT INTO yt_channels(owner,channel,title,email,iv,cipher,verified_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,channel) DO UPDATE SET title=excluded.title,email=excluded.email,iv=excluded.iv,cipher=excluded.cipher,verified_at=excluded.verified_at,next_check=0",
      u.id,
      c.id,
      c.snippet.title,
      email,
      secret.iv,
      secret.cipher,
      Date.now(),
    ).run();
    return back("ok");
  } catch {
    return back("failed");
  }
}
export function plan(b, now = Date.now()) {
  check(
    Array.isArray(b.items) && b.items.length > 0 && b.items.length <= 20,
    "每批选择 1 至 20 条视频",
  );
  check(
    ["private", "unlisted", "public", "scheduled"].includes(b.privacy),
    "请选择可见性",
  );
  check(
    typeof b.kids === "boolean" && typeof b.synthetic === "boolean",
    "请确认受众和合成内容声明",
  );
  const scheduled = b.privacy === "scheduled";
  if (scheduled)
    check(
      Number.isSafeInteger(b.start) &&
        b.start > now + 60000 &&
        Number.isInteger(b.interval) &&
        b.interval >= 1 &&
        b.interval <= 10080,
      "请选择至少一分钟后的时间和有效间隔",
    );
  const seen = new Set();
  return b.items.map((item, i) => {
    const { asset, title, description } = item;
    check(
      typeof asset === "string" && !seen.has(asset),
      "同一批次不能重复使用成片",
    );
    seen.add(asset);
    check(
      typeof title === "string" &&
        title.trim() &&
        title.length <= 100 &&
        !/[<>]/.test(title),
      "视频标题需为 1–100 个字符且不能含尖括号",
    );
    check(
      typeof description === "string" &&
        new TextEncoder().encode(description).length <= 5000 &&
        !/[<>]/.test(description),
      "描述不能超过 5000 字节或含尖括号",
    );
    return {
      asset,
      title: title.trim(),
      description,
      at: scheduled ? b.start + i * b.interval * 60000 : 0,
    };
  });
}
export async function youtube(req, env, u, ctx) {
  check(allowed(u), "需要管理员、YouTube 和素材库权限", 403);
  const db = env.DB,
    owner = u.id,
    url = new URL(req.url);
  if (url.pathname === "/api/youtube/thumbnail")
    return thumbnail(req, env, u, url);
  if (url.pathname === new URL(callback).pathname && req.method === "GET")
    return authResult(env, u, url);
  check(url.pathname === "/api/youtube", "页面不存在", 404);
  if (req.method === "GET") {
    const channels = await all(
      db,
      "SELECT channel,title,email FROM yt_channels WHERE owner=? ORDER BY title,email,channel",
      owner,
    );
    const jobs = !url.searchParams.has('picker') ? await all(
      db,
      "SELECT id,asset,channel,title,privacy,publish_at,state,note,video,created FROM yt_uploads WHERE owner=? ORDER BY created DESC LIMIT 100",
      owner,
    ) : [];
    const videos = url.searchParams.has("jobs")
      ? []
      : await all(
          db,
          "SELECT a.id,a.file_name,coalesce(j.title,a.file_name) title,coalesce(j.caption,'') description FROM psychology_video_assets a LEFT JOIN ai_video_jobs j ON j.id=a.id AND j.owner=? " +
            validAsset.slice(validAsset.indexOf("WHERE a.status")) +
            " AND (a.id=? OR a.file_name LIKE ? OR j.title LIKE ?) ORDER BY a.id=? DESC,a.created_at DESC LIMIT 100",
          owner,
          url.searchParams.get("asset") || "",
          "%" + (url.searchParams.get("q") || "") + "%",
          "%" + (url.searchParams.get("q") || "") + "%",
          url.searchParams.get("asset") || "",
        );
    // Deep links select an existing ready asset. Copy only the corresponding
    // owner's completed Studio metadata into its editable upload draft.
    const pickedId = url.searchParams.get("asset");
    if (pickedId && url.searchParams.has("picker") && u.sidebarModules.includes("psychology-studio")) {
      const picked = videos.find((v) => v.id === pickedId);
      if (picked) {
        const render = await one(
          db,
          "SELECT title,caption FROM psychology_studio_renders WHERE owner_id=? AND video_asset_id=? AND status='done' ORDER BY created_at DESC LIMIT 1",
          owner, pickedId,
        );
        if (render) {
          picked.title = render.title || picked.title;
          picked.description = render.caption;
        }
      }
    }
    return json({ channels, jobs, videos, configured: configured(env) });
  }
  check(
    req.method === "POST" &&
      req.headers.get("origin") === url.origin &&
      req.headers.get("content-type")?.startsWith("application/json"),
    "请求来源无效",
    403,
  );
  const b = await readJson(req),
    now = Date.now();
  if (b.action === "disconnect") {
    check(typeof b.channel === "string" && b.channel, "请选择要解绑的频道");
    await eraseYoutube(env,owner,b.channel);
    return json({ ok: true });
  }
  check(configured(env), "请先配置 YouTube 服务端密钥");
  if (b.action === "connect") {
    check(url.origin === origin, "请在工厂正式域名连接频道");
    const state = crypto.randomUUID() + crypto.randomUUID();
    await db.batch([
      q(db, "DELETE FROM yt_states WHERE expires<=?", now),
      q(
        db,
        "INSERT INTO yt_states VALUES(?,?,?)",
        await sha256Hex(state),
        owner,
        now + 600000,
      ),
    ]);
    return json({
      url:
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          state,
          client_id: env.YOUTUBE_CLIENT_ID,
          redirect_uri: callback,
          response_type: "code",
          scope: [...scopes, "openid", emailScope].join(" "),
          access_type: "offline",
          prompt: "select_account consent",
        }),
    });
  }
  if (b.action === "release") {
    const deleted = await one(
      db,
      "DELETE FROM yt_uploads WHERE owner=? AND id=? AND state='failed' AND session_cipher IS NULL AND video IS NULL RETURNING id",
      owner,
      b.id,
    );
    check(deleted, "任务正在处理或已创建上传会话，不能移除");
    return json({ ok: true });
  }
  if (b.action === "retry") {
    check(b.approved === true, "请确认重试该视频",403);
    check(
      await one(
        db,
        "UPDATE yt_uploads SET state='queued',updated=?,attempts=0,note='' WHERE owner=? AND id=? AND state='failed' AND (publish_at=0 OR publish_at>?) RETURNING id",
        now,
        owner,
        b.id,
        now + 60000,
      ),
      "任务不可重试或排期已过",
    );
  } else {
    check(
      b.action === "submit" &&
        typeof b.channel === "string" &&
        (await one(
          db,
          "SELECT channel FROM yt_channels WHERE owner=? AND channel=?",
          owner,
          b.channel,
        )),
      "请先连接频道",
    );
    check(Array.isArray(b.items) && b.items.every(item=>item.approved === true), "请逐条确认上传",403);
    const rows = plan(b, now),
      batch = [];
    for (const item of rows) {
      check(await asset(db, item.asset), "成片已失效或不存在");
      batch.push(
        q(
          db,
          "INSERT INTO yt_uploads(id,owner,channel,asset,title,description,privacy,publish_at,kids,synthetic,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
          crypto.randomUUID(),
          owner,
          b.channel,
          item.asset,
          item.title,
          item.description,
          b.privacy,
          item.at,
          +b.kids,
          +b.synthetic,
          now,
          now,
        ),
      );
    }
    try {
      await db.batch(batch);
    } catch (e) {
      if (String(e).includes("UNIQUE"))
        check(false, "本批未提交，已有成片在该频道提交过，请查发布记录。", 409);
      throw e;
    }
  }
  ctx.waitUntil(tickYoutube(env));
  return json({ ok: true });
}
export function metadata(j) {
  const status = {
    privacyStatus: j.publish_at ? "private" : j.privacy,
    selfDeclaredMadeForKids: !!j.kids,
    containsSyntheticMedia: !!j.synthetic,
  };
  if (j.publish_at) status.publishAt = new Date(j.publish_at).toISOString();
  return {
    snippet: { title: j.title, description: j.description, categoryId: "22" },
    status,
  };
}
async function bearer(env, owner, id) {
  const row = await one(
    env.DB,
    "SELECT * FROM yt_channels WHERE owner=? AND channel=?",
    owner,
    id,
  );
  check(row, "请重新连接原频道");
  const refresh_token = await crypt(env, { ...row, id: channelKey(owner, id) });
  try {
    const access = await token(env,{refresh_token,grant_type:"refresh_token"});
    return "Bearer " + access.access_token;
  } catch (error) {
    if (error.invalidGrant) await dropGrant(env.DB,row);
    throw error;
  }
}
async function thumbnail(req, env, u, url) {
  check(
    req.method === "POST" && req.headers.get("origin") === url.origin,
    "请求来源无效",
    403,
  );
  const j = await one(
    env.DB,
    "SELECT video,channel FROM yt_uploads WHERE id=? AND owner=?",
    url.searchParams.get("id") || "",
    u.id,
  );
  check(j?.video, "请先上传视频");
  const type = req.headers.get("content-type");
  check(
    ["image/png", "image/jpeg"].includes(type) &&
      Number(req.headers.get("content-length") || Infinity) <= 2097152,
    "请选择不超过 2 MB 的 PNG 或 JPG",
  );
  const res = await google(
    "https://www.googleapis.com/upload/youtube/v3/thumbnails/set?uploadType=media&videoId=" +
      encodeURIComponent(j.video),
    {
      method: "POST",
      headers: {
        Authorization: await bearer(env, u.id, j.channel),
        "Content-Type": type,
      },
      body: req.body,
    },
  );
  check(res.ok, "封面未设置，请检查频道权限和视频类型");
  return json({ ok: true });
}
async function upload(env, j) {
  const db = env.DB;
  let uncertain = !!j.session_cipher,
    session,
    phase = "授权";
  const save = (state, note = "", video = null) =>
    q(
      db,
      "UPDATE yt_uploads SET state=?,note=?,video=?,updated=? WHERE id=? AND updated=? AND state='sending'",
      state,
      note,
      video,
      Date.now(),
      j.id,
      j.updated,
    ).run();
  try {
    check(allowed(await videoHitUser(db, { id: j.owner })), "发布权限已变更");
    const Authorization = await bearer(env, j.owner, j.channel);
    phase = "读取成片";
    const a = await asset(db, j.asset);
    check(a, "成片不可用");
    const object = await env.ARCHIVE.head(a.r2_key);
    check(object?.size, "成片文件不存在");
    const size = object.size,
      type = a.content_type || "video/mp4";
    let pos = 0,
      res;
    const key = "yt-session:" + j.id;
    if (uncertain) {
      phase = "核对上传进度";
      session = await crypt(env, {
        id: key,
        iv: j.session_iv,
        cipher: j.session_cipher,
      });
      res = await google(session, {
        method: "PUT",
        headers: { Authorization, "Content-Range": "bytes */" + size },
        body: new Uint8Array(0),
      });
      if (res.status === 308) {
        const range = res.headers.get("range");
        pos = range ? Number(range.split("-")[1]) + 1 : 0;
        check(Number.isInteger(pos) && pos >= 0 && pos < size, "上传进度异常");
        res = null;
      }
    } else {
      phase = "创建上传";
      check(
        !j.publish_at || j.publish_at > Date.now() + 30000,
        "排期过近或已过期，未上传",
      );
      const r = await google(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        {
          method: "POST",
          headers: {
            Authorization,
            "Content-Type": "application/json",
            "X-Upload-Content-Type": type,
            "X-Upload-Content-Length": String(size),
          },
          body: JSON.stringify(metadata(j)),
        },
      );
      session = r.headers.get("location");
      if (!r.ok || !session) {
        const reason = (await r.json().catch(() => null))?.error?.errors?.[0]
          ?.reason;
        return save(
          "failed",
          "YouTube 拒绝上传 " +
            r.status +
            " " +
            (/^[A-Za-z]{1,50}$/.test(reason || "") ? reason : ""),
        );
      }
      check(
        [
          "https://www.googleapis.com",
          "https://youtube.googleapis.com",
        ].includes(new URL(session).origin),
        "上传地址异常",
      );
      const enc = await crypt(env, { id: key }, session);
      const lock = await q(
        db,
        "UPDATE yt_uploads SET session_iv=?,session_cipher=? WHERE id=? AND updated=? AND state='sending'",
        enc.iv,
        enc.cipher,
        j.id,
        j.updated,
      ).run();
      if (!lock.meta.changes) return;
      uncertain = true;
    }
    if (!res) {
      phase = "传输成片";
      if (j.publish_at && j.publish_at <= Date.now() + 30000)
        return save("review", "排期过近，已停止传输，请核查");
      const file = await env.ARCHIVE.get(a.r2_key, { range: { offset: pos } });
      check(file && file.etag === object.etag, "视频读取失败");
      if (!await one(db,"SELECT 1 FROM yt_uploads WHERE id=? AND state='sending' AND updated=?",j.id,j.updated)) return;
      res = await google(session, {
        method: "PUT",
        headers: {
          Authorization,
          "Content-Type": type,
          "Content-Range": "bytes " + pos + "-" + (size - 1) + "/" + size,
        },
        body: file.body,
      });
    }
    if (res.status === 308 || res.status >= 500 || res.status === 429)
      throw Error();
    if (!res.ok)
      return save(
        "review",
        "上传状态待核对 " + res.status + "，请检查 YouTube Studio，未重复上传",
      );
    const data = await res.json();
    if (!data.id) return save("review", "未获得视频 ID，请核对频道");
    const expected = metadata(j).status;
    const match =
      data.status?.privacyStatus === expected.privacyStatus &&
      (!j.publish_at || Date.parse(data.status.publishAt) === j.publish_at);
    await save(
      match ? (j.publish_at ? "scheduled" : "uploaded") : "review",
      match
        ? "已上传，处理结果请在 YouTube Studio 确认"
        : "可见性或排期与预期不一致，请核查",
      data.id,
    );
  } catch (e) {
    const note = e.statusCode ? e.message : phase + "时连接异常";
    if (uncertain && j.attempts < 3 && !e.statusCode)
      return save("queued", note + "，将续传同一任务");
    await save(uncertain ? "review" : "failed", note);
  }
}
export async function tickYoutube(env) {
  if (!configured(env)) return;
  for (let i = 0; i < 3; i++) {
    const now = Date.now();
    const j = await one(
      env.DB,
      `UPDATE yt_uploads SET state='sending',updated=?,attempts=attempts+1 WHERE id=(
   SELECT id FROM yt_uploads WHERE (state='queued' AND (attempts=0 OR updated<?)) OR (state='sending' AND updated<?)
   ORDER BY created,publish_at LIMIT 1) RETURNING *`,
      now,
      now - 30000,
      now - 300000,
    );
    if (!j) break;
    await upload(env, j);
  }
}

const day = 86400000;
const dropGrant = (db,row) => q(db,
  "DELETE FROM yt_channels WHERE owner=? AND channel=? AND cipher=?",
  row.owner,row.channel,row.cipher).run();

// Local deletion must not depend on the availability of Google's revocation endpoint.
export async function eraseYoutube(env,owner,channel=null) {
  const db = env.DB;
  const args = channel===null ? [owner] : [owner,channel];
  const where = channel===null ? "owner=?" : "owner=? AND channel=?";
  const [removed] = await db.batch([
    q(db,"DELETE FROM yt_channels WHERE "+where+" RETURNING owner,channel,cipher,iv",...args),
    q(db,"DELETE FROM yt_uploads WHERE "+where,...args),
    q(db,"DELETE FROM yt_states WHERE owner=?",owner),
  ]);
  await Promise.all(removed.results.map(async row=>{
    try {
      const refresh = await crypt(env,{...row,id:channelKey(owner,row.channel)});
      const response = await google("https://oauth2.googleapis.com/revoke",{
        method:"POST",body:new URLSearchParams({token:refresh}),signal:AbortSignal.timeout(5000),
      });
      if (!response.ok) console.warn("YouTube revoke HTTP",response.status);
    } catch { console.warn("YouTube remote revocation unavailable"); }
  }));
}

// Every five minutes claim a bounded subset. A temporary outage never resets verified_at.
export async function checkYoutubeGrants(env,now=Date.now()) {
  const db=env.DB;
  await q(db,"DELETE FROM yt_states WHERE expires<=?",now).run();
  await q(db,"DELETE FROM yt_channels WHERE verified_at<?",now-27*day).run();
  if(!configured(env)) return;
  const rows=await all(db,`UPDATE yt_channels SET next_check=? WHERE rowid IN (
    SELECT rowid FROM yt_channels WHERE next_check<=? ORDER BY next_check LIMIT 10
  ) RETURNING *`,now+3600000,now);
  for(const row of rows){
    try {
      const refresh_token=await crypt(env,{...row,id:channelKey(row.owner,row.channel)});
      await token(env,{refresh_token,grant_type:"refresh_token"});
      await q(db,"UPDATE yt_channels SET verified_at=?,next_check=? WHERE owner=? AND channel=? AND cipher=?",
        now,now+day,row.owner,row.channel,row.cipher).run();
    } catch(error){
      if(error.invalidGrant) await dropGrant(db,row);
      else console.warn("YouTube grant verification deferred");
    }
  }
}
