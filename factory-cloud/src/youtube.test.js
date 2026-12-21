import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./psychology-cloud-test-fixture.js";
import { canAccessPath } from "./sidebar.js";
import { youtube, plan, metadata, tickYoutube, checkYoutubeGrants, eraseYoutube } from "./youtube.js";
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
    { approved:true, asset: "a", title: "A", description: "a" },
    { approved:true, asset: "b", title: "B", description: "b" },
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
  assert.match(redirect.searchParams.get("scope"), /userinfo\.email/);
  const cb =
    "/oauth/callback?code=mock&state=" + redirect.searchParams.get("state");
  await assert.rejects(run(null, cb, { ...admin, id: "other" }), /过期/);
  let grantStatus = 200;
  const sessions = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.includes("oauth2.googleapis.com/revoke")) return new Response("");
    if (grantStatus !== 200) return Response.json({error: grantStatus===400?"invalid_grant":"unavailable"},{status:grantStatus});
    if (url.includes("oauth2.googleapis.com/token"))
      return Response.json({
        access_token: "dummy",
        refresh_token: "private-token",
        scope: redirect.searchParams.get("scope"),
      });
    if (url === "https://openidconnect.googleapis.com/v1/userinfo")
      return Response.json({email:"demo@example.com",email_verified:true});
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
  await assert.rejects(run({...batch,items:[batch.items[0],{...batch.items[1],approved:false}]}),/逐条/);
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
  assert.deepEqual(picker.channels, [{channel:"abc",title:"Demo",email:"demo@example.com"}]);
  assert.equal(picker.videos.length, 2);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].status.containsSyntheticMedia, true);
  await checkYoutubeGrants(env);
  assert.ok(sqlite.prepare("select next_check from yt_channels").get().next_check>Date.now());
  const original = sqlite.prepare("select * from yt_channels").get();
  await run({action:"disconnect",channel:"abc"});
  sqlite.prepare("INSERT INTO yt_channels(owner,channel,title,cipher,iv,verified_at) VALUES(?,?,?,?,?,?)")
    .run(original.owner,original.channel,original.title,original.cipher,original.iv,Date.now());
  assert.equal((await (await run()).json()).channels[0].email, "");
  grantStatus=503;
  await checkYoutubeGrants(env);
  assert.equal((await (await run()).json()).channels.length,1);
  grantStatus=400;
  await checkYoutubeGrants(env,Date.now()+3600001);
  assert.deepEqual((await (await run()).json()).channels,[]);
  assert.deepEqual((await (await run()).json()).jobs,[]);
  assert.equal((await (await run()).json()).videos.length,2);
});

test("YouTube erasure covers queued and completed jobs, is scoped, and blocks stale uploads",async t=>{
  const {env,sqlite}=await fixture(t);
  const now=Date.now();
  sqlite.exec(`INSERT INTO yt_states VALUES('state','admin',123);
    INSERT INTO yt_channels(owner,channel,title,cipher,iv,verified_at) VALUES
    ('admin','a','A','secret','iv',0),('admin','b','B','secret','iv',${now});
    INSERT INTO yt_uploads(id,owner,channel,asset,title,description,privacy,publish_at,kids,synthetic,created,updated)
    SELECT channel,owner,channel,'file','title','desc','private',0,0,0,0,0 FROM yt_channels;`);
  const count=table=>sqlite.prepare("SELECT count(*) n FROM "+table).get().n;
  await checkYoutubeGrants(env,now);
  assert.equal(count('yt_uploads'),1);
  assert.equal(count('yt_channels'),1);
  assert.equal(count('yt_states'),0);
  assert.throws(()=>sqlite.exec("INSERT INTO yt_uploads(id,owner,channel,asset,title,description,privacy,publish_at,kids,synthetic,created,updated) VALUES('stale','admin','a','f','t','','private',0,0,0,0,0)"),/disconnected/);
  await eraseYoutube(env,'admin');
  assert.equal(count('yt_uploads'),0);
  sqlite.exec("INSERT INTO yt_channels(owner,channel,title,cipher,iv) VALUES('admin','a','A','secret','iv'); DELETE FROM factory_users WHERE id='admin'");
  assert.equal(count('yt_channels'),0);
});
