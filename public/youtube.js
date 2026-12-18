const $ = (id) => document.getElementById(id),
  selected = new Map(),
  params = new URLSearchParams(location.search);
const node = (tag, text = "", cls = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
};
const fmt = (t) => new Date(t).toLocaleString("zh-CN", { hour12: false });
const note = (s) => ($("msg").textContent = s);
let data,
  locked = false;
async function request(b, path = "", file) {
  const res = await fetch(
    "/api/youtube" + path,
    b
      ? {
          method: "POST",
          headers: { "Content-Type": file?.type || "application/json" },
          body: file || JSON.stringify(b),
        }
      : { cache: "no-store" },
  );
  const r = await res.json();
  if (!res.ok) throw Error(r.error || "请求失败");
  return r;
}
const run = (fun) => async () => {
  try {
    await fun();
  } catch (e) {
    note(e.message);
    $("msg").scrollIntoView({ block: "center" });
  }
};
function renderList(videos) {
  $("list").replaceChildren();
  for (const v of videos) {
    const n = node("label", "", "choice"),
      c = node("input"),
      video = node("video");
    video.src =
      "/api/psychology-video-hits/ready/media/" +
      encodeURIComponent(v.id) +
      "/file";
    video.preload = "none";
    video.controls = true;
    c.type = "checkbox";
    c.checked = selected.has(v.id);
    c.onchange = () => {
      if (c.checked && selected.size >= 20) {
        c.checked = false;
        note("每批最多 20 条");
        return;
      }
      if (c.checked)
        selected.set(v.id, {
          asset: v.id,
          title: v.title.slice(0, 100),
          description: v.description,
        });
      else selected.delete(v.id);
      edit();
    };
    n.append(c, video, node("span", v.title));
    $("list").append(n);
  }
  if (!videos.length) $("list").textContent = "未找到可用成片";
}
function edit() {
  $("edit").replaceChildren();
  $("count").textContent = "本批视频 · " + selected.size;
  for (const v of selected.values()) {
    const n = node("article"),
      row = node("div", "", "line"),
      remove = node("button", "移除");
    remove.onclick = () => {
      selected.delete(v.asset);
      edit();
      renderList(data.videos);
    };
    row.append(node("span", "", "time"), remove);
    n.append(row);
    for (const key of ["title", "description"]) {
      const input = node(key === "title" ? "input" : "textarea");
      input.value = v[key];
      input.placeholder = key === "title" ? "视频标题" : "视频描述";
      input.maxLength = key === "title" ? 100 : 5000;
      input.rows = 3;
      input.oninput = () => (v[key] = input.value);
      n.append(input);
    }
    $("edit").append(n);
  }
  if (!selected.size) $("edit").textContent = "从左侧勾选要发布的视频。";
  times();
}
function times() {
  const scheduled = $("privacy").value === "scheduled";
  $("timing").hidden = !scheduled;
  const at = Date.parse($("start").value);
  document
    .querySelectorAll("#edit .time")
    .forEach(
      (e, i) =>
        (e.textContent =
          i +
          1 +
          " · " +
          (scheduled
            ? at
              ? "预计公开 " + fmt(at + i * 60000 * Number($("interval").value))
              : "请设置起始时间"
            : $("privacy").selectedOptions[0].textContent)),
    );
  $("submit").disabled =
    locked || !data?.configured || !selected.size || !$("channel").value;
}
function jobs(list) {
  $("jobs").replaceChildren();
  for (const j of list) {
    const n = node("article"),
      row = node("div", "", "line");
    const status = {
      queued: "排队中",
      sending: "上传中",
      uploaded: "已上传",
      scheduled: "已排期",
      review: "待核对",
      failed: "失败",
    }[j.state];
    row.append(
      node(
        "span",
        j.title +
          " · " +
          (data.channels.find((c) => c.channel === j.channel)?.title ||
            j.channel),
      ),
      node("b", status),
    );
    n.append(
      row,
      node(
        "small",
        (j.publish_at
          ? "预计公开 " + fmt(j.publish_at)
          : fmt(j.created) +
            " · " +
            { public: "公开", private: "私享", unlisted: "不公开" }[
              j.privacy
            ]) +
          "　" +
          j.note,
      ),
    );
    if (j.video) {
      const a = node("a", "查看视频 ↗");
      a.href = "https://youtu.be/" + encodeURIComponent(j.video);
      a.target = "_blank";
      a.rel = "noopener";
      const b = node("button", "设置封面"),
        file = node("input");
      file.type = "file";
      file.accept = "image/jpeg,image/png";
      b.onclick = () => file.click();
      file.onchange = run(async () => {
        if (file.files[0]) {
          await request(
            true,
            "/thumbnail?id=" + encodeURIComponent(j.id),
            file.files[0],
          );
          b.textContent = "已设置";
        }
      });
      row.append(a, b);
    } else if (j.state === "failed") {
      const b = node("button", "重试");
      b.onclick = run(async () => {
        await request({ action: "retry", id: j.id });
        await refresh();
      });
      const release = node("button", "移除失败任务");
      release.onclick = run(async () => {
        if (confirm("仅移除尚未开始上传的失败记录，保留原素材。可重新排期。")) {
          await request({ action: "release", id: j.id });
          await refresh();
        }
      });
      row.append(b, release);
    }
    $("jobs").append(n);
  }
}
async function refresh() {
  jobs((await request(null, "?jobs=1")).jobs);
}
async function load() {
  const asset = params.get("asset") || "";
  data = await request(null, "?asset=" + encodeURIComponent(asset));
  $("channel").replaceChildren(
    new Option("请选择已授权频道", ""),
    ...data.channels.map(
      (c) => new Option(c.title + " · " + c.channel, c.channel),
    ),
  );
  $("connect").disabled = !data.configured;
  if (!data.configured) note("待管理员配置 YouTube 客户端和加密密钥。");
  if (asset) {
    const v = data.videos.find((v) => v.id === asset);
    if (v)
      selected.set(asset, {
        asset,
        title: v.title.slice(0, 100),
        description: v.description,
      });
    else note("所选成片不可用。");
  }
  renderList(data.videos);
  edit();
  jobs(data.jobs);
}
$("connect").onclick = run(async () =>
  location.assign((await request({ action: "connect" })).url),
);
$("disconnect").onclick = run(async () => {
  if ($("channel").value && confirm("从工厂移除该频道的授权凭证？")) {
    await request({ action: "disconnect", channel: $("channel").value });
    location.assign("/youtube");
  }
});
$("find").onclick = run(async () => {
  data.videos = (
    await request(null, "?q=" + encodeURIComponent($("search").value.trim()))
  ).videos;
  renderList(data.videos);
});
$("zone").textContent =
  "当地时间 · " + Intl.DateTimeFormat().resolvedOptions().timeZone;
for (const id of ["channel", "privacy", "interval", "start"])
  $(id).oninput = times;
$("refresh").onclick = run(refresh);
$("submit").onclick = run(async () => {
  if (locked) return;
  const link = $("url").value.trim();
  if (link && (!/^https?:\/\//i.test(link) || !$("url").checkValidity()))
    throw Error("请填写完整网址");
  if (!$("kids").value || !$("synthetic").value)
    throw Error("请确认受众及合成内容声明");
  const b = {
    action: "submit",
    channel: $("channel").value,
    privacy: $("privacy").value,
    kids: $("kids").value === "1",
    synthetic: $("synthetic").value === "1",
    start: Date.parse($("start").value),
    interval: Number($("interval").value),
    items: [...selected.values()].map((v) => ({
      ...v,
      description: [link, v.description].filter(Boolean).join("\n\n"),
    })),
  };
  if (
    !confirm(
      "确认向 " +
        $("channel").selectedOptions[0].textContent +
        " 上传 " +
        b.items.length +
        " 条视频？\n" +
        [...document.querySelectorAll("#edit .time")]
          .map((e) => e.textContent)
          .join("\n"),
    )
  )
    return;
  locked = true;
  times();
  try {
    await request(b);
    selected.clear();
    renderList(data.videos);
    edit();
    note("已进入上传队列。");
    history.replaceState(null, "", "/youtube");
    await refresh();
  } finally {
    locked = false;
    times();
  }
});
note(
  {
    ok: "频道已连接，请选择发布频道。",
    scope: "请允许读取频道和上传权限并重新授权。",
    channel: "未取得频道，请检查 API 和所选频道。",
    cancel: "已取消授权。",
    failed: "授权失败，请核对重定向地址与密钥。",
  }[params.get("auth")] || "",
);
run(load)();
setInterval(() => {
  if (data && !document.hidden) refresh().catch(() => {});
}, 20000);
