const elements = {
  pageTitle: document.querySelector("#pageTitle"),
  pageLead: document.querySelector("#pageLead"),
  createButton: document.querySelector("#createBookBtn"),
  seedMissingButton: document.querySelector("#seedMissingBtn"),
  reloadVoicesButton: document.querySelector("#reloadVoicesBtn"),
  seedVoice: document.querySelector("#seedVoice"),
  seedVoiceId: document.querySelector("#seedVoiceId"),
  seedAudioDir: document.querySelector("#seedAudioDir"),
  pickSeedDirButton: document.querySelector("#pickSeedDirBtn"),
  autoSeedOnCreate: document.querySelector("#autoSeedOnCreate"),
  seedStatus: document.querySelector("#seedStatus"),
  autoSeedField: document.querySelector("#autoSeedField"),
  bookAutoSeed: document.querySelector("#bookAutoSeed"),
  catalogView: document.querySelector("#catalogView"),
  editorView: document.querySelector("#editorView"),
  form: document.querySelector("#bookForm"),
  bookId: document.querySelector("#bookId"),
  title: document.querySelector("#bookTitle"),
  platform: document.querySelector("#bookPlatform"),
  category: document.querySelector("#bookCategory"),
  promotionCode: document.querySelector("#bookPromotionCode"),
  featured: document.querySelector("#bookFeatured"),
  hitHint: document.querySelector("#hitHint"),
  promotionCopy: document.querySelector("#bookPromotionCopy"),
  chapters: document.querySelector("#bookChapters"),
  chapterCount: document.querySelector("#chapterCount"),
  editorTitle: document.querySelector("#editorTitle"),
  saveButton: document.querySelector("#saveBookBtn"),
  cancelButton: document.querySelector("#cancelEditBtn"),
  formStatus: document.querySelector("#formStatus"),
  search: document.querySelector("#searchInput"),
  listStatus: document.querySelector("#listStatus"),
  list: document.querySelector("#bookList")
};

const state = {
  novels: [],
  catalog: { platforms: [], totals: { novelCount: 0, featuredCount: 0, hitCount: 0 } },
  platform: "all",
  shelf: "library",
  searchTimer: null,
  seeding: false,
  voices: []
};

elements.form.addEventListener("submit", saveBook);
elements.cancelButton.addEventListener("click", showCatalog);
elements.createButton.addEventListener("click", () => openEditor());
elements.seedMissingButton.addEventListener("click", seedMissingNovels);
elements.reloadVoicesButton.addEventListener("click", () => loadSeedControls(true));
elements.pickSeedDirButton.addEventListener("click", pickSeedDirectory);
elements.seedVoice.addEventListener("change", persistSeedSettings);
elements.seedVoiceId.addEventListener("change", persistSeedSettings);
elements.seedAudioDir.addEventListener("change", persistSeedSettings);
elements.autoSeedOnCreate.addEventListener("change", persistSeedSettings);
elements.chapters.addEventListener("input", updateChapterCount);
elements.search.addEventListener("input", () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(loadBooks, 250);
});
document.querySelectorAll("[data-platform]").forEach((button) => {
  button.addEventListener("click", () => {
    state.platform = button.dataset.platform;
    document.querySelectorAll("[data-platform]").forEach((item) => item.classList.toggle("is-active", item === button));
    renderBooks();
  });
});
document.querySelectorAll("[data-shelf]").forEach((button) => {
  button.addEventListener("click", () => {
    state.shelf = button.dataset.shelf;
    document.querySelectorAll("[data-shelf]").forEach((item) => item.classList.toggle("is-active", item === button));
    renderBooks();
  });
});

loadBooks();
loadSeedControls();
updateChapterCount();

async function loadBooks() {
  elements.listStatus.className = "list-status";
  elements.listStatus.textContent = "正在读取小说书单...";
  try {
    const query = elements.search.value.trim();
    const data = await api(`/api/novel-content${query ? `?query=${encodeURIComponent(query)}` : ""}`);
    state.novels = data.novels || [];
    state.catalog = data.catalog || state.catalog;
    renderBooks();
  } catch (error) {
    elements.list.innerHTML = "";
    elements.listStatus.textContent = error.message;
    elements.listStatus.className = "list-status is-error";
  }
}

function visibleNovels() {
  return state.novels.filter((novel) => {
    if (state.platform !== "all" && novel.platform !== state.platform) return false;
    if (state.shelf === "featured") return Boolean(novel.featured);
    if (state.shelf === "hits") return Boolean(novel.hit);
    return true;
  }).sort((a, b) => {
    if (state.shelf === "hits") return (a.hitRank || 99) - (b.hitRank || 99);
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

function renderBooks() {
  const novels = visibleNovels();
  const counts = currentCounts();
  const scope = state.platform === "all" ? "全部平台" : state.platform;
  const shelfLabel = state.shelf === "featured" ? "重点书单" : state.shelf === "hits" ? "历史爆款" : "全书库";
  elements.listStatus.textContent = `${scope} · ${shelfLabel} ${novels.length} 本 · 全书库 ${counts.novelCount} · 重点 ${counts.featuredCount} · 爆款 ${counts.hitCount}`;
  if (!novels.length) {
    elements.list.innerHTML = `<tr><td colspan="10"><div class="empty-state">${emptyCopy()}</div></td></tr>`;
    return;
  }
  elements.list.innerHTML = novels.map((novel) => `
    <tr class="${novel.hit ? "is-hit" : ""}">
      <td>${escapeHtml(formatDate(novel.createdAt))}</td>
      <td>
        <strong>${escapeHtml(novel.title)}</strong>
        <p>${escapeHtml(excerpt(novel.sourceContent, 90))}</p>
      </td>
      <td><span class="platform-chip">${escapeHtml(novel.platform || "未设置")}</span></td>
      <td>${novel.category ? `<span class="channel-chip">${escapeHtml(novel.category)}</span>` : "—"}</td>
      <td>${escapeHtml(novel.promotionCode || "未设置")}</td>
      <td>
        <b>${formatNumber(novel.performance?.totalViews || 0)}</b> 播放
        <small>${formatNumber(novel.performance?.videoCount || 0)} 条视频</small>
      </td>
      <td>${seedBadge(novel)}</td>
      <td>${novel.featured ? `<span class="mark-chip is-featured">重点</span>` : "—"}</td>
      <td>${novel.hit ? `<span class="mark-chip is-hit">${escapeHtml(novel.hitLabel || "爆款")}</span>` : "—"}</td>
      <td class="row-actions">
        <button class="edit-button" type="button" data-edit-id="${escapeHtml(novel.id)}">编辑</button>
        <a class="edit-button rewrite-link" href="/novel-rewrite?novel=${encodeURIComponent(novel.id)}" data-rewrite-id="${escapeHtml(novel.id)}">改写</a>
        ${seedCounts(novel).ready ? "" : `<button class="edit-button seed-link" type="button" data-seed-id="${escapeHtml(novel.id)}">配音</button>`}
      </td>
    </tr>`).join("");
  elements.list.querySelectorAll("[data-edit-id]").forEach((button) => {
    button.addEventListener("click", () => openEditor(button.dataset.editId));
  });
  elements.list.querySelectorAll("[data-rewrite-id]").forEach((link) => {
    link.addEventListener("click", () => stashRewriteNovel(link.dataset.rewriteId));
  });
  elements.list.querySelectorAll("[data-seed-id]").forEach((button) => {
    button.addEventListener("click", () => seedOneNovel(button.dataset.seedId));
  });
}

function stashRewriteNovel(id) {
  const novel = state.novels.find((item) => item.id === id);
  if (!novel) return;
  sessionStorage.setItem("lf-rewrite-novel", JSON.stringify({
    id: novel.id,
    title: novel.title,
    platform: novel.platform,
    category: novel.category,
    promotionCode: novel.promotionCode,
    featured: novel.featured,
    hit: novel.hit,
    hitLabel: novel.hitLabel,
    sourceContent: novel.sourceContent,
    scripts: (novel.scripts || []).map((script) => ({
      id: script.id,
      title: script.title,
      text: script.text,
      versionLabel: script.versionLabel,
      parentScriptId: script.parentScriptId,
      audioId: script.audioId || script.audio?.id || "",
      performance: script.performance || {}
    })),
    performance: novel.performance || {}
  }));
}

function currentCounts() {
  if (state.platform === "all") return state.catalog.totals || { novelCount: state.novels.length, featuredCount: 0, hitCount: 0 };
  return state.catalog.platforms?.find((item) => item.platform === state.platform) || { novelCount: 0, featuredCount: 0, hitCount: 0 };
}

function emptyCopy() {
  if (state.shelf === "featured") return "这个范围还没有重点书单。新增或编辑小说时勾选「加入该平台重点书单」。";
  if (state.shelf === "hits") return "这个范围还没有历史爆款。爆款按各平台已匹配视频的播放量自动排名，至少 200 播放才会进入该平台 Top 50。";
  return "还没有符合条件的小说，点击右上角新增一本。";
}

async function saveBook(event) {
  event.preventDefault();
  const id = elements.bookId.value;
  const payload = {
    title: elements.title.value.trim(),
    platform: elements.platform.value.trim(),
    category: elements.category.value.trim(),
    promotionCode: elements.promotionCode.value.trim(),
    promotionCopy: elements.promotionCopy.value.trim(),
    featured: elements.featured.checked,
    sourceContent: elements.chapters.value.trim()
  };
  if (!payload.title) return setFormStatus("请填写小说名称。", "error");
  if (!payload.platform) return setFormStatus("请选择小说平台。", "error");
  if (payload.sourceContent.length < 20) return setFormStatus("免费章节至少需要 20 个字符。", "error");
  const creating = !id;
  const shouldSeed = creating && elements.bookAutoSeed.checked;
  if (shouldSeed && !currentSeedPayload().voiceId) return setFormStatus("请先在书单页选择 ElevenLabs 声音。", "error");
  if (shouldSeed && !currentSeedPayload().targetAudioDir) return setFormStatus("请先在书单页选择种子音频保存目录。", "error");
  if (creating) {
    payload.seedAudio = shouldSeed;
    payload.voiceId = currentSeedPayload().voiceId;
    payload.targetAudioDir = currentSeedPayload().targetAudioDir;
  }
  elements.saveButton.disabled = true;
  elements.saveButton.textContent = shouldSeed ? "保存并生成 3 版音频..." : "保存中...";
  try {
    const result = await api(id ? `/api/novel-content/novels/${encodeURIComponent(id)}` : "/api/novel-content/novels", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(payload)
    });
    showCatalog();
    await loadBooks();
    if (result?.seedError) setSeedStatus(result.seedError, "error");
    else if (result?.seed?.ready) setSeedStatus(`《${result.novel?.title || payload.title}》已生成 ${result.seed.audioCount}/3 条种子音频。`, "success");
  } catch (error) {
    setFormStatus(error.message, "error");
  } finally {
    elements.saveButton.disabled = false;
    elements.saveButton.textContent = elements.bookId.value ? "保存修改" : "保存小说";
  }
}

function openEditor(id = "") {
  const novel = id ? state.novels.find((item) => item.id === id) : null;
  if (id && !novel) return;
  elements.form.reset();
  elements.bookId.value = novel?.id || "";
  elements.title.value = novel?.title || "";
  elements.platform.value = novel?.platform || "";
  elements.category.value = novel?.category || "";
  elements.promotionCode.value = novel?.promotionCode || "";
  elements.promotionCopy.value = novel?.promotionCopy || "";
  elements.chapters.value = novel?.sourceContent || "";
  elements.featured.checked = Boolean(novel?.featured);
  elements.bookAutoSeed.checked = elements.autoSeedOnCreate.checked;
  elements.autoSeedField.hidden = Boolean(novel);
  elements.editorTitle.textContent = novel ? "编辑小说" : "新增小说";
  elements.saveButton.textContent = novel ? "保存修改" : "保存小说";
  elements.pageTitle.textContent = novel ? "编辑小说" : "新增小说";
  elements.pageLead.textContent = novel
    ? "修改书单信息。重点可在这里勾选；爆款仍由该平台播放数据自动标记。"
    : "填写小说后保存，会回到书单列表。重点是创建标记，爆款是数据标记。";
  elements.hitHint.textContent = novel?.hit
    ? `当前数据标记：${novel.hitLabel}。爆款按各平台播放排名自动计算，不在这里勾选。`
    : "爆款由该平台已匹配视频的播放数据自动标记，进入该平台「历史爆款」。";
  elements.hitHint.classList.toggle("is-hit", Boolean(novel?.hit));
  setFormStatus("");
  updateChapterCount();
  elements.catalogView.hidden = true;
  elements.editorView.hidden = false;
  elements.createButton.hidden = true;
  elements.title.focus();
}

function showCatalog() {
  elements.form.reset();
  elements.bookId.value = "";
  elements.featured.checked = false;
  elements.editorTitle.textContent = "新增小说";
  elements.saveButton.textContent = "保存小说";
  elements.pageTitle.textContent = "小说书单";
  elements.pageLead.textContent = "按平台查看全书库、重点书单和历史爆款。第一批种子：每本 3 个开头音频；新书保存后会自动生成。";
  setFormStatus("");
  updateChapterCount();
  elements.editorView.hidden = true;
  elements.catalogView.hidden = false;
  elements.createButton.hidden = false;
}

function updateChapterCount() {
  elements.chapterCount.textContent = `${formatNumber(elements.chapters.value.length)} / 200,000`;
}

function setFormStatus(message, tone = "") {
  elements.formStatus.textContent = message;
  elements.formStatus.className = tone ? `is-${tone}` : "";
}

function seedCounts(novel) {
  const scripts = novel?.scripts || [];
  const audioCount = scripts.filter((script) => script.audioId || script.audio).length;
  return { scriptCount: scripts.length, audioCount, ready: audioCount >= 3 };
}

function seedBadge(novel) {
  const counts = seedCounts(novel);
  const label = `${counts.audioCount}/3 音频`;
  return `<span class="mark-chip ${counts.ready ? "is-featured" : "is-seed-pending"}">${escapeHtml(label)}</span>`;
}

function currentSeedPayload() {
  return {
    voiceId: elements.seedVoice.value.trim() || elements.seedVoiceId.value.trim(),
    targetAudioDir: elements.seedAudioDir.value.trim(),
    autoSeedOnCreate: elements.autoSeedOnCreate.checked
  };
}

async function loadSeedControls(force = false) {
  try {
    if (force) {
      elements.seedVoice.innerHTML = `<option value="">正在读取声音...</option>`;
      setSeedStatus("正在重新读取 ElevenLabs 声音...");
    }
    const [settingsData, voicesData] = await Promise.all([
      api("/api/novel-content/seed-settings").catch(() => ({ settings: {} })),
      api("/api/elevenlabs/voices").catch((error) => ({ error: voiceErrorText(error.message), voices: [], defaultVoiceId: "" }))
    ]);
    const settings = settingsData.settings || {};
    state.voices = voicesData.voices || [];
    const selected = settings.voiceId || voicesData.defaultVoiceId || "";
    fillVoiceSelect(elements.seedVoice, state.voices, selected, voicesData.error);
    if (selected && !state.voices.some((voice) => voice.id === selected)) elements.seedVoiceId.value = selected;
    else if (!elements.seedVoice.value) elements.seedVoiceId.value = selected;
    if (!force || !elements.seedAudioDir.value.trim()) elements.seedAudioDir.value = settings.targetAudioDir || elements.seedAudioDir.value;
    elements.autoSeedOnCreate.checked = settings.autoSeedOnCreate !== false;
    elements.bookAutoSeed.checked = elements.autoSeedOnCreate.checked;
    if (voicesData.error) setSeedStatus(voicesData.error, "error");
    else if (voicesData.warning) setSeedStatus(voicesData.warning, "error");
    else if (!elements.seedAudioDir.value) setSeedStatus("先选声音和音频目录，再给缺少种子的小说逐本生成 3 版音频。");
    else setSeedStatus(force ? `已读取 ${state.voices.length} 个声音。种子目录已就绪。` : "种子目录已就绪。缺少种子的小说会按每本 3 条音频逐本生成。");
  } catch (error) {
    setSeedStatus(voiceErrorText(error.message), "error");
  }
}

function voiceErrorText(message) {
  const text = String(message || "").trim();
  if (/not found/i.test(text)) return "声音列表接口还没加载，请重启本地服务后刷新本页。";
  return text || "读取 ElevenLabs 声音失败。";
}

function fillVoiceSelect(select, voices, selectedId, error) {
  if (error && !voices.length) {
    select.innerHTML = `<option value="">${escapeHtml(error)}</option>`;
    return;
  }
  const options = [`<option value="">请选择声音</option>`, ...voices.map((voice) =>
    `<option value="${escapeHtml(voice.id)}">${escapeHtml(voice.name)}${voice.category ? ` · ${escapeHtml(voice.category)}` : ""}</option>`
  )];
  select.innerHTML = options.join("");
  if (selectedId && voices.some((voice) => voice.id === selectedId)) select.value = selectedId;
}

async function persistSeedSettings() {
  try {
    await api("/api/novel-content/seed-settings", {
      method: "PUT",
      body: JSON.stringify(currentSeedPayload())
    });
  } catch (error) {
    setSeedStatus(error.message, "error");
  }
}

async function pickSeedDirectory() {
  try {
    const data = await api("/api/select-directory", {
      method: "POST",
      body: JSON.stringify({ title: "选择种子音频保存目录", initialPath: elements.seedAudioDir.value.trim() })
    });
    if (!data.canceled && data.path) {
      elements.seedAudioDir.value = data.path;
      await persistSeedSettings();
    }
  } catch (error) {
    setSeedStatus(error.message, "error");
  }
}

async function seedOneNovel(id) {
  if (state.seeding) return;
  const novel = state.novels.find((item) => item.id === id);
  if (!novel) return;
  await runSeedBatch([novel]);
}

async function seedMissingNovels() {
  if (state.seeding) return;
  const missing = state.novels.filter((novel) => !seedCounts(novel).ready);
  if (!missing.length) return setSeedStatus("当前书单里的小说都已经有 3 条种子音频。", "success");
  await runSeedBatch(missing);
}

async function runSeedBatch(novels) {
  const payload = currentSeedPayload();
  if (!payload.voiceId) return setSeedStatus("请先选择 ElevenLabs 声音。", "error");
  if (!payload.targetAudioDir) return setSeedStatus("请先选择种子音频保存目录。", "error");
  state.seeding = true;
  elements.seedMissingButton.disabled = true;
  let failed = 0;
  try {
    await persistSeedSettings();
    for (let index = 0; index < novels.length; index += 1) {
      const novel = novels[index];
      setSeedStatus(`正在生成 ${index + 1}/${novels.length} 《${novel.title}》的 3 个音频版本...`);
      try {
        await api(`/api/novel-content/novels/${encodeURIComponent(novel.id)}/seed`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
      } catch (error) {
        failed += 1;
        setSeedStatus(`《${novel.title}》失败：${error.message}。继续处理剩余小说。`, "error");
      }
    }
    await loadBooks();
    const remaining = state.novels.filter((novel) => !seedCounts(novel).ready).length;
    if (failed) setSeedStatus(`本轮完成，${failed} 本失败，还剩 ${remaining} 本缺少种子。可点失败行的「配音」重试。`, "error");
    else setSeedStatus(remaining ? `已处理完本轮，还剩 ${remaining} 本缺少种子。` : "这批小说都已生成 3 条种子音频，可以开始测试。", "success");
  } finally {
    state.seeding = false;
    elements.seedMissingButton.disabled = false;
  }
}

function setSeedStatus(message, tone = "") {
  elements.seedStatus.textContent = message;
  elements.seedStatus.className = tone ? `seed-status is-${tone}` : "seed-status";
}

async function api(url, options = {}) {
  const response = await fetch(url, { cache: "no-store", headers: { "Content-Type": "application/json" }, ...options });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `请求失败：${response.status}`);
  return body;
}

function excerpt(value, limit = 150) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit)}...` : text || "暂无免费章节";
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatNumber(value) { return new Intl.NumberFormat("zh-CN").format(Number(value) || 0); }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char])); }
