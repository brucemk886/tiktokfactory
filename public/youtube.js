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
if ($("jobs")) initRecords();
else initPublisher();
function initPublisher() {
  const previews = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const v = entry.target;
        if (!entry.isIntersecting || !v.isConnected) continue;
        previews.unobserve(v);
        v.src = v.dataset.src;
      }
    },
    { root: $("list"), rootMargin: "140px" },
  );
  function renderList(videos) {
    previews.disconnect();
    for (const v of $("list").querySelectorAll("video")) v.pause();
    $("list").replaceChildren();
    for (const v of videos) {
      const n = node("label", "", "choice"),
        c = node("input"),
        video = node("video");
      video.dataset.src =
        "/api/psychology-video-hits/ready/media/" +
        encodeURIComponent(v.id) +
        "/file#t=0.5";
      video.preload = "metadata";
      const preview = node("div", "", "preview"),
        badge = node("span", "加载中");
      preview.append(video, badge);
      video.onloadedmetadata = () => {
        if (!video.controls)
          video.currentTime = Math.min(0.5, video.duration / 2 || 0);
      };
      video.onloadeddata = () => {
        if (!video.controls) badge.textContent = "▶";
      };
      video.onerror = () => {
        badge.hidden = false;
        badge.textContent = "无法预览";
      };
      video.tabIndex = 0;
      video.setAttribute("aria-label", "预览 " + v.title);
      video.onclick = (event) => {
        event.stopPropagation();
        if (video.controls) return;
        event.preventDefault();
        video.controls = true;
        badge.hidden = true;
        video.play().catch(() => {
          video.controls = false;
          badge.hidden = false;
          badge.textContent = "点击重试";
        });
      };
      video.onkeydown = (e) => {
        if (!video.controls && ["Enter", " "].includes(e.key)) {
          e.preventDefault();
          video.click();
        }
      };
      previews.observe(video);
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
      n.append(c, preview, node("span", v.title));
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
                ? "预计公开 " +
                  fmt(at + i * 60000 * Number($("interval").value))
                : "请设置起始时间"
              : $("privacy").selectedOptions[0].textContent)),
      );
    $("submit").disabled =
      uploading ||
      locked ||
      !data?.configured ||
      !selected.size ||
      !$("channel").value;
  }
  async function load() {
    const asset = params.get("asset") || "";
    data = await request(null, "?picker=1&asset=" + encodeURIComponent(asset));
    $("channel").replaceChildren(
      new Option("请选择已授权频道", ""),
      ...data.channels.map(
        (c, i, list) => {
          const label = c.title + " · " + (c.email || "重新连接以显示邮箱");
          const same = list.filter(x => x.title === c.title && x.email === c.email);
          return new Option(same.length > 1 ? label + "（" + (same.indexOf(c) + 1) + "）" : label, c.channel);
        },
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
  }
  let uploading = false;
  $("localUpload").onclick = () => $("localFiles").click();
  $("localFiles").onchange = run(async () => {
    const files = Array.from($("localFiles").files);
    $("localFiles").value = "";
    if (!files.length || locked || uploading || !data) return;
    const status = $("uploadStatus");
    if (files.length + selected.size > 20) {
      status.textContent =
        "本批最多 20 条，还可添加 " + (20 - selected.size) + " 条。";
      return;
    }
    uploading = true;
    const buttons = ["localUpload", "find", "connect", "disconnect"];
    const previous = buttons.map((k) => $(k).disabled);
    buttons.forEach((k) => ($(k).disabled = true));
    $("list").inert = true;
    times();
    const added = [],
      errors = [];
    try {
      for (const file of files) {
        try {
          const type = {
            mp4: "video/mp4",
            mov: "video/quicktime",
            webm: "video/webm",
          }[file.name.split(".").pop().toLowerCase()];
          if (
            !type ||
            file.size < 12 ||
            file.size > 95 * 1024 * 1024 ||
            file.name.length > 180
          )
            throw Error("仅支持 95 MB 内 MP4、MOV、WebM，文件名最多 180 字符");
          status.textContent =
            "上传到成片库 " +
            (added.length + errors.length + 1) +
            "/" +
            files.length +
            " · " +
            file.name;
          const hash = Array.from(
            new Uint8Array(
              await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
            ),
            (b) => b.toString(16).padStart(2, "0"),
          ).join("");
          const res = await fetch(
            "/api/psychology-video-hits/videos/" + crypto.randomUUID(),
            {
              method: "PUT",
              headers: {
                "Content-Type": type,
                "X-File-Name": encodeURIComponent(file.name),
                "X-File-Size": String(file.size),
                "X-Content-SHA256": hash,
              },
              body: file,
            },
          );
          const r = await res.json().catch(() => ({}));
          if (!res.ok || !r.videoAssetId)
            throw Error(r.error || "上传未确认，请先核对成片库");
          const v = {
            id: r.videoAssetId,
            title: file.name.replace(/\.[^.]+$/, "") || file.name,
            description: "",
          };
          added.push(v);
          selected.set(v.id, {
            asset: v.id,
            title: v.title.slice(0, 100),
            description: "",
          });
        } catch (e) {
          errors.push(file.name + " · " + e.message);
        }
      }
      if (added.length) {
        data.videos = [...added, ...data.videos].slice(0, 100);
        renderList(data.videos);
        $("list").scrollTop = 0;
        edit();
      }
      status.textContent = [
        "已加入本批 " + added.length + " 条，尚未发布。",
        ...errors,
      ].join("\n");
    } finally {
      uploading = false;
      buttons.forEach((k, i) => ($(k).disabled = previous[i]));
      $("list").inert = false;
      times();
    }
  });
  $("connect").onclick = run(async () =>
    location.assign((await request({ action: "connect" })).url),
  );
  $("disconnect").onclick = run(async () => {
    if ($("channel").value && confirm("解绑会清除该频道的授权、待上传任务和发布记录，并向 Google 撤销授权，可能影响同一 Google 账号下的其他连接。已上传和已交给 YouTube 的排期请在 Studio 管理。确认解绑？")) {
      await request({ action: "disconnect", channel: $("channel").value });
      location.assign("/youtube");
    }
  });
  $("find").onclick = run(async () => {
    data.videos = (
      await request(null, "?picker=1&q=" + encodeURIComponent($("search").value.trim()))
    ).videos;
    renderList(data.videos);
  });
  $("zone").textContent =
    "当地时间 · " + Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const id of ["channel", "privacy", "interval", "start"])
    $(id).oninput = times;

  $("submit").onclick = run(async () => {
    if (locked || uploading) return;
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
    const schedule = [...document.querySelectorAll("#edit .time")];
    for (const [i,item] of b.items.entries()) {
      const review = [
        "确认上传此视频？  " + (i+1) + " / " + b.items.length,
        "频道：" + $("channel").selectedOptions[0].textContent,
        "视频：" + item.title,
        "可见性：" + $("privacy").selectedOptions[0].textContent,
        schedule[i].textContent,
        "儿童内容：" + (b.kids ? "是" : "否") + "  合成内容：" + (b.synthetic ? "是" : "否"),
        "全部确认后才提交，取消则整批不上传。",
        "描述：" + item.description,
      ];
      if (!confirm(review.join("\n"))) return;
      item.approved = true;
    }
    locked = true;
    times();
    try {
      await request(b);
      location.replace("/youtube-records");
    } catch(error) {
      locked = false;
      times();
      throw error;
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
}
function initRecords() {
  let busy = false;
  function draw() {
    const list = data.jobs;
    const active = list.filter((j) =>
      ["queued", "sending"].includes(j.state),
    ).length;
    const attention = list.filter((j) =>
      ["failed", "review"].includes(j.state),
    ).length;
    $("summary").textContent =
      "最近 " +
      list.length +
      " 条 · 进行中 " +
      active +
      " · 需处理 " +
      attention;
    jobs(
      list.filter((j) => !$("filter").value || j.state === $("filter").value),
    );
  }
  async function refresh() {
    if (busy) return;
    busy = true;
    $("refresh").disabled = true;
    try {
      data = await request(null, "?jobs=1");
      draw();
      $("stamp").textContent =
        "更新于 " +
        fmt(Date.now()) +
        " · 每 20 秒自动刷新 · 最多显示最近 100 条";
      note("");
    } finally {
      busy = false;
      $("refresh").disabled = false;
    }
  }
  $("filter").onchange = () => {
    if (data) draw();
  };
  $("refresh").onclick = run(refresh);
  const sync = run(refresh);
  sync();
  setInterval(() => {
    if (!document.hidden) sync();
  }, 20000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  function jobs(list) {
    $("jobs").replaceChildren();
    if (!list.length)
      $("jobs").append(
        node("p", data.jobs.length ? "没有符合当前状态的记录" : "暂无发布记录"),
      );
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
      row.querySelector("b").dataset.state = j.state;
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
          if (confirm("确认按原设置重试上传 "+j.title+" 到频道 "+j.channel+"？")) await request({ action: "retry", id: j.id, approved: true });
          await refresh();
        });
        const release = node("button", "移除失败任务");
        release.onclick = run(async () => {
          if (
            confirm("仅移除尚未开始上传的失败记录，保留原素材。可重新排期。")
          ) {
            await request({ action: "release", id: j.id });
            await refresh();
          }
        });
        row.append(b, release);
      }
      $("jobs").append(n);
    }
  }
}
