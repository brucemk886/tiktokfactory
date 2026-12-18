import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./psychology-cloud-test-fixture.js";
import { canAccessPath } from "./sidebar.js";
import { youtube, plan, metadata, tickYoutube } from "./youtube.js";
const root = "https://factory.tiktokaitool.com";
const admin = {
  id: "admin",
  role: "admin",
  sidebarModules: ["youtube", "psychology-video-hits"],
};
const batch = {
  action: "submit",
  channel: "abc",
  privacy: "scheduled",
  start: Math.ceil(Date.now() / 60000) * 60000 + 3600000,
  interval: 30,
  kids: false,
  synthetic: true,
  items: [
    { asset: "a", title: "A", description: "a" },
    { asset: "b", title: "B", description: "b" },
  ],
};
test("explicit visibility and per-item timing", () => {
  const rows = plan(batch);
  assert.equal(rows[1].at - rows[0].at, 1800000);
  assert.equal(rows[1].description, "b");
  assert.equal(
    metadata({ publish_at: batch.start }).status.privacyStatus,
    "private",
  );
  assert.throws(() => plan({ ...batch, kids: null }));
  assert.throws(() => plan({ ...batch, start: 0 }));
  assert.throws(() =>
    plan({ ...batch, items: [batch.items[0], batch.items[0]] }),
  );
  assert.ok(canAccessPath(admin, "/youtube"));
  for (const path of ["/youtube-records", "/youtube-records.html", "/youtube-records/"]) {
    assert.ok(canAccessPath(admin, path));
    assert.ok(!canAccessPath({...admin,role:"operator"},path));
    assert.ok(!canAccessPath({...admin,sidebarModules:["youtube"]},path));
  }
  assert.ok(!canAccessPath({ ...admin, role: "operator" }, "/youtube"));
});
test("OAuth state bound to admin and used once, batch dedupe and recovery", async (t) => {
  const { env, sqlite } = await fixture(t),
    pending = [];
  sqlite
    .prepare("update factory_users set sidebar_modules_json=?")
    .run(JSON.stringify(admin.sidebarModules));
  Object.assign(env, {
    YOUTUBE_CLIENT_ID: "client",
    YOUTUBE_CLIENT_SECRET: "dummy",
    IMAGE_KEY_MASTER: Buffer.alloc(32, 1).toString("base64"),
    ARCHIVE: {
      head: async () => ({ size: 5 }),
      get: async () => ({ body: "hello" }),
    },
  });
  const run = (body, path = "", user = admin) =>
    youtube(
      new Request(
        root + "/api/youtube" + path,
        body
          ? {
              method: "POST",
              headers: { "content-type": "application/json", origin: root },
              body: JSON.stringify(body),
            }
          : {},
      ),
      env,
      user,
      { waitUntil: (p) => pending.push(p) },
    );
  await assert.rejects(run(null, "", { ...admin, role: "operator" }), /权限/);
  const redirect = new URL(
    (await (await run({ action: "connect" })).json()).url,
  );
  const cb =
    "/oauth/callback?code=mock&state=" + redirect.searchParams.get("state");
  await assert.rejects(run(null, cb, { ...admin, id: "other" }), /过期/);
  const sessions = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.includes("oauth2.googleapis.com/token"))
      return Response.json({
        access_token: "dummy",
        refresh_token: "private-token",
        scope: redirect.searchParams.get("scope"),
      });
    if (url.includes("/channels?"))
      return Response.json({
        items: [{ id: "abc", snippet: { title: "Demo" } }],
      });
    if (init.method === "POST" && url.includes("resumable")) {
      sessions.push(JSON.parse(init.body));
      return new Response(null, {
        headers: { Location: "https://www.googleapis.com/" + sessions.length },
      });
    }
    if (url.endsWith("/1") && init.body === "hello")
      throw Error("lost connection");
    if (init.method === "PUT")
      return Response.json({
        id: "result",
        status: sessions[Number(url.at(-1)) - 1].status,
      });
    throw Error("unexpected request");
  });
  assert.equal(
    (await run(null, cb)).headers.get("location"),
    root + "/youtube?auth=ok",
  );
  await assert.rejects(run(null, cb), /过期/);
  for (const id of ["a", "b"]) {
    sqlite
      .prepare(
        "INSERT INTO psychology_video_assets(id,owner,file_name,r2_key,status,created_at,updated_at) VALUES(?,'admin','v.mp4',?,'ready',0,0)",
      )
      .run(id, id);
    sqlite
      .prepare(
        "INSERT INTO psychology_video_hit_videos(id,owner_id,digest,file_name,content_type,size,r2_key,created_at) VALUES(?,'admin','digest','v.mp4','video/mp4',5,?,0)",
      )
      .run(id, id);
  }
  const state = await (await run()).json();
  assert.equal(state.videos.length, 2);
  assert.ok(!JSON.stringify(state).includes("private-token"));
  await run(batch);
  await Promise.all(pending);
  await assert.rejects(run(batch), /提交过/);
  sqlite.exec("UPDATE yt_uploads SET updated=0 WHERE state='queued'");
  await tickYoutube(env);
  const jobs = (await (await run()).json()).jobs;
  assert.deepEqual(
    jobs.map((x) => x.state),
    ["scheduled", "scheduled"],
    JSON.stringify(jobs),
  );
  const records = await (await run(null,"?jobs=1")).json();
  const picker = await (await run(null,"?picker=1")).json();
  assert.deepEqual(records.jobs, jobs);
  assert.deepEqual(records.videos, []);
  assert.deepEqual(picker.jobs, []);
  assert.equal(picker.videos.length, 2);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].status.containsSyntheticMedia, true);
});
