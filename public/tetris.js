const $ = (selector) => document.querySelector(selector);
const SETTINGS_KEY = "localFactory.tetris.settings.v2";
const PALETTES = ["brick", "gold", "wood"];
const PALETTE_LABELS = {brick: "水泥红砖", gold: "埃及金砂岩", wood: "木箱橡木"};
let selectedPalette = "brick";
let currentJobId = "";
let pollTimer = null;

loadSettings();
selectPalette(selectedPalette);
updateGenerateLabel();

document.querySelectorAll("[data-palette]").forEach((button) => button.addEventListener("click", () => selectPalette(button.dataset.palette)));
$("#randomSeedBtn").addEventListener("click", () => {
  $("#seed").value = String(Math.floor(1 + Math.random() * 999999));
  saveSettings(false);
});
$("#saveSettingsBtn").addEventListener("click", () => saveSettings(true));
$("#sampleCount").addEventListener("input", updateGenerateLabel);
$("#generateBtn").addEventListener("click", startRender);

async function startRender() {
  if (currentJobId) return;
  const settings = collectSettings();
  saveSettings(false);
  setBusy(true);
  setStatus("正在把俄罗斯方块任务加入本地渲染队列...");
  setProgress(3);
  try {
    const response = await fetch("/api/tetris/start", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(settings)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "创建任务失败。");
    currentJobId = data.jobId;
    pollTimer = window.setInterval(pollProgress, 1500);
    await pollProgress();
  } catch (error) {
    setBusy(false);
    setStatus(error.message || "创建任务失败。", true);
  }
}

async function pollProgress() {
  if (!currentJobId) return;
  try {
    const response = await fetch(`/api/tetris/progress/${encodeURIComponent(currentJobId)}`, {cache: "no-store"});
    const job = await response.json();
    if (!response.ok) throw new Error(job.error || "读取任务进度失败。");
    setProgress(job.percent || 0);
    setStatus(job.message || "正在渲染...");
    if (job.status === "done") {
      stopPolling();
      const results = Array.isArray(job.results) && job.results.length ? job.results : job.result ? [job.result] : [];
      renderResults(results);
      if (results[0]) showPreview(results[0]);
      setProgress(100);
      setStatus(results.length > 1 ? `已生成 ${results.length} 条俄罗斯方块视频。` : "俄罗斯方块样片生成完成。");
      setBusy(false);
    } else if (job.status === "failed") {
      throw new Error(job.error || "渲染失败。");
    }
  } catch (error) {
    stopPolling();
    setBusy(false);
    setStatus(error.message || "渲染失败。", true);
  }
}

function renderResults(results) {
  const list = $("#resultList");
  list.replaceChildren();
  if (!results.length) {
    const empty = document.createElement("div");
    empty.className = "tetris-empty";
    empty.textContent = "没有可用的生成结果。";
    list.append(empty);
    return;
  }
  results.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "tetris-result-card";
    const title = document.createElement("strong");
    title.textContent = item.fileName || `俄罗斯方块样片 ${index + 1}`;
    const meta = document.createElement("div");
    meta.className = "tetris-result-meta";
    [item.paletteLabel || PALETTE_LABELS[item.palette] || "俄罗斯方块", `${item.durationSeconds || 60} 秒`, `${item.speed || 1}×`, `种子 ${item.seed || "-"}`].forEach((text) => {
      const chip = document.createElement("span");
      chip.textContent = text;
      meta.append(chip);
    });
    const link = document.createElement("a");
    link.href = item.videoUrl;
    link.download = item.fileName || "";
    link.textContent = "下载 MP4";
    card.append(title, meta, link);
    list.append(card);
  });
}

function showPreview(item) {
  const video = $("#previewVideo");
  video.src = item.videoUrl;
  video.classList.remove("is-hidden");
  $("#previewEmpty").classList.add("is-hidden");
  $("#previewMeta").textContent = `${item.paletteLabel || PALETTE_LABELS[item.palette] || "俄罗斯方块"} · ${item.durationSeconds} 秒 · ${item.speed}× · 种子 ${item.seed}`;
  const download = $("#downloadLink");
  download.href = item.videoUrl;
  download.download = item.fileName || "俄罗斯方块.mp4";
  download.classList.remove("is-hidden");
  video.load();
}

function collectSettings() {
  return {
    durationSeconds: clamp($("#durationSeconds").value, 12, 180, 60),
    speed: clamp($("#speed").value, 0.6, 2.5, 1.4),
    startLevel: clamp($("#startLevel").value, 1, 20, 1),
    seed: clamp($("#seed").value, 1, 999999, 42817),
    sampleCount: clamp($("#sampleCount").value, 1, 10, 1),
    palette: selectedPalette,
    headline: $("#headline").value.trim() || "挑战极限 · 预测下一次坍塌",
    banner: $("#banner").value.trim() || "自动生成的砖块物理模拟",
    cta: $("#cta").value.trim() || "你能猜中下一块会落在哪里吗？",
    backgroundMusicEnabled: $("#backgroundMusicEnabled").checked,
    backgroundMusicVolume: clamp($("#backgroundMusicVolume").value, 0, 1, 0.1),
    soundEffectsEnabled: $("#soundEffectsEnabled").checked,
    soundEffectsVolume: clamp($("#soundEffectsVolume").value, 0, 1, 0.9)
  };
}

function saveSettings(showMessage) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(collectSettings()));
  if (showMessage) setStatus("模板设置已保存到当前浏览器。");
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    for (const id of ["durationSeconds", "speed", "startLevel", "seed", "sampleCount", "headline", "banner", "cta", "backgroundMusicVolume", "soundEffectsVolume"]) {
      const field = $("#" + id);
      if (saved[id] !== undefined && field) field.value = String(saved[id]);
    }
    if (saved.backgroundMusicEnabled !== undefined) $("#backgroundMusicEnabled").checked = saved.backgroundMusicEnabled !== false;
    if (saved.soundEffectsEnabled !== undefined) $("#soundEffectsEnabled").checked = saved.soundEffectsEnabled !== false;
    if (PALETTES.includes(saved.palette)) selectedPalette = saved.palette;
  } catch {
    // Invalid browser settings fall back to the production defaults.
  }
}

function selectPalette(palette) {
  selectedPalette = PALETTES.includes(palette) ? palette : "brick";
  document.querySelectorAll("[data-palette]").forEach((button) => {
    const active = button.dataset.palette === selectedPalette;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-checked", String(active));
  });
  saveSettings(false);
}

function updateGenerateLabel() {
  const count = Math.round(clamp($("#sampleCount").value, 1, 10, 1));
  $("#generateBtn").textContent = count > 1 ? `生成 ${count} 条样片` : "生成一条样片";
}

function setBusy(busy) {
  $("#generateBtn").disabled = busy;
  $("#randomSeedBtn").disabled = busy;
  if (!busy) currentJobId = "";
}

function setStatus(message, error = false) {
  const node = $("#statusText");
  node.textContent = message;
  node.classList.toggle("error", error);
}

function setProgress(percent) {
  $("#progressBar").style.width = `${Math.max(0, Math.min(100, Number(percent) || 0))}%`;
}

function stopPolling() {
  if (pollTimer) window.clearInterval(pollTimer);
  pollTimer = null;
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}
