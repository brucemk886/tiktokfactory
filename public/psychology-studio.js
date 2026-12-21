(() => {
  const API = "/api/psychology-studio";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const state = {
    tab: location.pathname.includes("templates") ? "templates" : "topics",
    topics: [],
    templates: [],
    renders: [],
    workerStatus: null,
    categories: [],
    gameplays: [],
    platforms: [],
    layouts: [],
    themes: [],
    monetizationGoals: [],
    interactionOrigins: [],
    cardLibrary: [],
    aiConfigured: false,
    // Filters
    filterCat: "all",
    filterGameplay: "all",
    filterPlatform: "all",
    filterStatus: "all",
    filterSearch: "",
    tplRatioFilter: "all",
    tplOriginFilter: "all",
    renderGoalChoice: "growth",
    queuePollTimer: 0,
    // Active selections
    selectedTopicId: "",
    selectedTemplateId: "",
    multiTopicCount: 1,
    // Live draft for template tuner
    draftTemplate: null,
    // Card picker callback target
    pickerRowIndex: -1,
    // Player playback state
    playing: false,
    soundOn: true,
    coverMode: false,
    currentTime: 0,
    activePlayerMountId: "",
    rafId: 0,
    lastRafTs: 0,
    lastBeatKey: "",
    lastCountdownInt: -1,
    audioCtx: null,
  };

  const workflow=window.studioWorkflow({state,esc,apiFetch,showGlobalStatus,renderTopicsList,openQueueDialog,openAiDialog,
    preview(story) {
      state.versionStory=story;
      state.coverMode=false;
      state.lastBeatKey="";
      openTheaterModal();
    }
  });
  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showGlobalStatus(text, isError = false) {
    const el = $("#psGlobalStatus");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", Boolean(isError));
    el.hidden = !text;
    clearTimeout(showGlobalStatus._t);
    if (text && !isError) {
      showGlobalStatus._t = setTimeout(() => { el.hidden = true; }, 3800);
    }
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(API + path, {
      credentials: "same-origin",
      headers: options.body ? { "Content-Type": "application/json", ...(options.headers || {}) } : options.headers,
      ...options,
      body: options.body && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
    return data;
  }

  function labelOf(list, id, fallback = id) {
    return list.find((item) => item.id === id)?.label || fallback;
  }

  function getSelectedTopic() {
    return state.topics.find((t) => t.id === state.selectedTopicId) || state.topics[0] || null;
  }

  function getSelectedTemplate() {
    if (state.tab === "templates" && state.draftTemplate) return state.draftTemplate;
    return state.templates.find((t) => t.id === state.selectedTemplateId) || state.templates[0] || null;
  }

  function getPreviewTopics(tpl) {
    const primary = getSelectedTopic();
    if (!primary) return [];
    if (["yt_linen_quiz", "yt_score_quiz", "yt_this_or_that"].includes(tpl?.layout) && state.tab === "templates" && state.multiTopicCount > 1) {
      const others = state.topics.filter((t) => t.id !== primary.id && (t.options?.length || 0) >= 2);
      return [primary, ...others.slice(0, state.multiTopicCount - 1)];
    }
    return [primary];
  }

  // ==================== WEB AUDIO SYNTHESIZED SFX ====================
  function ensureAudio() {
    if (!state.soundOn) return null;
    try {
      if (!state.audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) state.audioCtx = new Ctx();
      }
      if (state.audioCtx && state.audioCtx.state === "suspended") {
        state.audioCtx.resume().catch(() => {});
      }
      return state.audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration = 0.08, type = "sine", gainVal = 0.08, endFreq = null) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
      gain.gain.setValueAtTime(gainVal, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {}
  }

  function playTickSfx(urgent = false) {
    playTone(urgent ? 980 : 760, 0.045, "triangle", 0.07);
  }
  function playStampSfx() {
    playTone(150, 0.16, "sawtooth", 0.12, 48);
  }
  function playChimeSfx() {
    playTone(587.33, 0.16, "sine", 0.07, 880);
  }

  // ==================== STORYBOARD TIMELINE COMPILER ====================
  function padOptions(options, minCount) {
    const list = Array.isArray(options) ? [...options] : [];
    while (list.length < minCount) {
      const idx = list.length;
      const fallbackCard = state.cardLibrary[idx % Math.max(1, state.cardLibrary.length)];
      list.push({
        label: `Option ${idx + 1}`,
        sub: "Pick intuitively",
        zh: `选项 ${idx + 1}`,
        imageUrl: fallbackCard?.url || "",
        reveal: "Add your custom psychological insight in the topic editor.",
      });
    }
    return list;
  }

  function buildStoryboard(tpl, topicsList) {
    if (!tpl || !topicsList.length) return { beats: [], totalSec: 0 };
    const cfg = tpl.config || {};
    const hookSec = Number(cfg.hookSec) || 2.2;
    const countdownSec = Number(cfg.countdownSec) || 3.5;
    const revealSec = Number(cfg.revealSec) || 3.2;
    const ctaSec = Number(cfg.ctaSec) || 2.8;
    const beats = [];
    let cursor = 0;

    const pushBeat = (beat) => {
      const start = Math.round(cursor * 100) / 100;
      const end = Math.round((cursor + beat.dur) * 100) / 100;
      beats.push({ ...beat, start, end, index: beats.length });
      cursor = end;
    };

    const topic = topicsList[0];
    const goalMeta = state.monetizationGoals.find((g) => g.id === cfg.monetizationGoal);
    const ctaText = (cfg.ctaOverride || "").trim()
      || (cfg.monetizationGoal === "site_traffic" && goalMeta?.defaultCtaEn)
      || (tpl.layout === "versus_duel" && topic.options?.length > 2 && "A or B? Tell us why.")
      || topic.ctaEn
      || goalMeta?.defaultCtaEn
      || "Comment your pick below 👇";

    if (tpl.layout === "yt_score_quiz") {
      // Real YouTube 500K-1.1M views formula: Rules -> 3 unlabeled vertical photos + timer -> 1/2/3 hidden point pop -> Score Bracket Archetype Result
      const archetypes = padOptions(topic.options, 4);
      const roundPrompts = [
        "Choose your ideal morning aesthetic:",
        "Pick a weekend escape that feels like home:",
        "Which vibe pulls your eyes first?",
      ];
      const pointSets = [[3, 1, 2], [2, 3, 1], [1, 2, 3]];
      const roundCount = state.tab === "templates" && state.multiTopicCount > 1 ? 3 : 2;
      pushBeat({
        key: "score-rules",
        label: "01 规则开场（Rules）",
        summary: `${topic.hookEn} · 25题 · 选图累计1–3分`,
        dur: hookSec,
        type: "score_rules",
        topic,
        archetypes,
      });
      for (let r = 0; r < roundCount; r += 1) {
        const photos = [0, 1, 2].map((k) => {
          const src = archetypes[(r * 2 + k) % archetypes.length];
          return src || state.cardLibrary[(r * 3 + k) % Math.max(1, state.cardLibrary.length)];
        });
        const promptText = roundPrompts[r % roundPrompts.length];
        const pts = pointSets[r % pointSets.length];
        pushBeat({
          key: `score-q-${r}`,
          label: `0${r * 2 + 2} 第 ${r + 1} 题 · 3图无字倒计时`,
          summary: `${promptText}（${countdownSec}s）`,
          dur: countdownSec,
          type: "score_countdown",
          topic,
          qNum: r + 1,
          promptText,
          photos,
          points: pts,
        });
        pushBeat({
          key: `score-pts-${r}`,
          label: `0${r * 2 + 3} 翻出隐藏积分 1/2/3`,
          summary: `底部弹出分数牌：${pts.join(" / ")} 分`,
          dur: Math.max(2.0, revealSec),
          type: "score_points",
          topic,
          qNum: r + 1,
          promptText,
          photos,
          points: pts,
        });
      }
      const resCount = Math.min(2, archetypes.length);
      const ranges = ["56 – 75", "38 – 55", "25 – 37"];
      for (let i = 0; i < resCount; i += 1) {
        pushBeat({
          key: `score-res-${i}`,
          label: `末尾结果揭晓 · ${ranges[i]} 分`,
          summary: `${archetypes[i].label}: ${archetypes[i].reveal || ""}`,
          dur: Math.max(2.8, ctaSec),
          type: "score_result",
          topic,
          archetype: archetypes[i],
          scoreRange: ranges[i],
          ctaText,
        });
      }
    } else if (tpl.layout === "yt_this_or_that") {
      // Real YouTube 180K views aesthetic This or That split-screen rounds
      const allOpts = padOptions(topic.options, 2);
      const roundCount = Math.min(Math.ceil(allOpts.length / 2), state.tab === "templates" && state.multiTopicCount > 1 ? 3 : 2);
      pushBeat({
        key: "tot-hook",
        label: "01 开场主题卡",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
      });
      for (let r = 0; r < roundCount; r += 1) {
        const left = allOpts[(r * 2) % allOpts.length];
        const right = allOpts[(r * 2 + 1) % allOpts.length];
        pushBeat({
          key: `tot-cd-${r}`,
          label: `Round 0${r + 1} · 左右双图选择`,
          summary: `${left.label} OR ${right.label}`,
          dur: countdownSec,
          type: "tot_countdown",
          topic,
          roundNum: r + 1,
          roundTotal: roundCount,
          left,
          right,
        });
        pushBeat({
          key: `tot-rev-${r}`,
          label: `Round 0${r + 1} · 心理反差标签`,
          summary: left.reveal || `${left.label} vs ${right.label}`,
          dur: Math.max(2.0, revealSec),
          type: "tot_reveal",
          topic,
          roundNum: r + 1,
          roundTotal: roundCount,
          left,
          right,
        });
      }
      pushBeat({
        key: "tot-cta",
        label: "结尾评论区站队",
        summary: ctaText,
        dur: ctaSec,
        type: "tot_cta",
        topic,
        roundNum: roundCount,
        roundTotal: roundCount,
        left: allOpts[0],
        right: allOpts[1],
        ctaText,
      });
    } else if (tpl.layout === "yt_ranked_reveal") {
      const opts = padOptions(topic.options, 4).slice(0, 6);
      const totalRanks = Math.min(4, opts.length);
      const ranked = opts.slice(0, totalRanks);
      pushBeat({
        key: "rank-hook",
        label: "01 榜单悬念开场",
        summary: `${topic.hookEn} · 倒数 TOP ${totalRanks}`,
        dur: hookSec,
        type: "hook",
        topic,
      });
      for (let i = totalRanks - 1; i >= 0; i -= 1) {
        const rankNum = i + 1;
        const item = ranked[i];
        pushBeat({
          key: `rank-item-${rankNum}`,
          label: `第 #0${rankNum} 名 · ${item.label}`,
          summary: item.reveal || item.sub,
          dur: Math.max(2.6, revealSec + (rankNum === 1 ? 0.8 : 0.2)),
          type: "rank_item",
          topic,
          item,
          rankNum,
          totalRanks,
          isTopOne: rankNum === 1,
        });
      }
      pushBeat({
        key: "rank-cta",
        label: "榜单总结 + 引导互动",
        summary: ctaText,
        dur: ctaSec,
        type: "rank_cta",
        topic,
        ranked,
        ctaText,
      });
    } else if (tpl.layout === "yt_card_cut") {
      const board = padOptions(topic.options, 5).slice(0, 5);
      pushBeat({
        key: "hcut-hook",
        label: "01 网站同款卡牌台开场",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
        cards: board,
      });
      pushBeat({
        key: "hcut-cd1",
        label: "02 5卡展开倒计时",
        summary: board.map((c) => c.label).join(" · "),
        dur: countdownSec,
        type: "hcut_countdown",
        topic,
        cards: board,
        cutIndices: [],
      });
      pushBeat({
        key: "hcut-cut1",
        label: `03 敲章淘汰 ${board[0].label} & ${board[3].label}`,
        summary: `${cfg.stampText || "CUT"} → 留下 3 张核心底牌`,
        dur: revealSec,
        type: "hcut_cut",
        topic,
        cards: board,
        cutIndices: [0, 3],
      });
      pushBeat({
        key: "hcut-cut2",
        label: `04 再淘汰 ${board[4].label}`,
        summary: `终局 2 选 1：${board[1].label} vs ${board[2].label}`,
        dur: revealSec,
        type: "hcut_cut",
        topic,
        cards: board,
        cutIndices: [0, 3, 4],
      });
      pushBeat({
        key: "hcut-final",
        label: "05 终局保留牌 + 独立站完整测试引导",
        summary: ctaText,
        dur: ctaSec,
        type: "hcut_final",
        topic,
        cards: board,
        cutIndices: [0, 3, 4],
        winnerIndices: [1, 2],
        ctaText,
      });
    } else if (tpl.layout === "vertical_midform_quiz") {
      const archetypes = padOptions(topic.options, 4);
      const roundPrompts = [
        "Choose your ideal morning aesthetic:",
        "Pick the weekend escape that feels like home:",
        "Which vibe pulls your eyes first?",
      ];
      const pointSets = [[3, 1, 2], [2, 3, 1], [1, 2, 3]];
      const roundCount = 3;
      pushBeat({
        key: "vmf-rules",
        label: "01 61s+ 中视频规则开场",
        summary: `${topic.hookEn}（实渲自动排满 6 轮 ≥ 62 秒吃分成）`,
        dur: hookSec,
        type: "vmf_rules",
        topic,
        roundCount: 6,
      });
      for (let r = 0; r < roundCount; r += 1) {
        const photos = [0, 1, 2].map((k) => archetypes[(r * 2 + k) % archetypes.length]);
        const pts = pointSets[r % pointSets.length];
        pushBeat({
          key: `vmf-q-${r}`,
          label: `Round ${r + 1}/6 · 3卡直觉倒计时`,
          summary: `${roundPrompts[r % roundPrompts.length]}（${countdownSec}s）`,
          dur: Math.min(4.0, countdownSec),
          type: "vmf_countdown",
          topic,
          qNum: r + 1,
          qTotal: 6,
          promptText: roundPrompts[r % roundPrompts.length],
          photos,
          points: pts,
        });
        pushBeat({
          key: `vmf-pts-${r}`,
          label: `Round ${r + 1}/6 · 翻出隐藏分`,
          summary: `积分弹出：${pts.join(" / ")} 分`,
          dur: Math.max(2.0, revealSec * 0.75),
          type: "vmf_points",
          topic,
          qNum: r + 1,
          qTotal: 6,
          promptText: roundPrompts[r % roundPrompts.length],
          photos,
          points: pts,
        });
      }
      const ranges = ["14 – 18", "10 – 13"];
      for (let i = 0; i < 2; i += 1) {
        pushBeat({
          key: `vmf-res-${i}`,
          label: `末尾总分揭晓 · ${ranges[i]} 分`,
          summary: `${archetypes[i].label}: ${archetypes[i].reveal || ""}`,
          dur: Math.max(2.6, ctaSec),
          type: "vmf_result",
          topic,
          archetype: archetypes[i],
          scoreRange: ranges[i],
          ctaText,
        });
      }
    } else if (tpl.layout === "budget_auction_card") {
      const prices = [450000, 400000, 350000, 300000];
      const isAttach = topic.category === "attachment";
      const items = padOptions(topic.options, 4).slice(0, 4).map((opt, idx) => ({
        ...opt,
        price: prices[idx],
        priceLabel: isAttach ? `STAGE 0${idx + 1}` : `$${(prices[idx] / 1000).toFixed(0)}K`,
      }));
      const after1 = 1000000 - items[0].price;
      const after2 = Math.max(0, after1 - items[1].price);
      pushBeat({
        key: "auc-hook",
        label: isAttach ? "01 依恋触发情境开场" : "01 $1,000,000 预算开场",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
      });
      pushBeat({
        key: "auc-cd",
        label: isAttach ? "02 第一反应选择倒计时" : "02 百万预算下注倒计时",
        summary: items.map((c) => `${c.label} (${c.priceLabel})`).join(" · "),
        dur: countdownSec,
        type: "auc_countdown",
        topic,
        items,
        isAttachment: isAttach,
        budgetRemaining: 1000000,
        pickedIndices: [],
        lockedIndices: [],
      });
      pushBeat({
        key: "auc-claim1",
        label: isAttach ? `03 选中反应：${items[0].label}` : `03 拍下 ${items[0].label} · 余额 $${(after1 / 1000).toFixed(0)}K`,
        summary: items[0].reveal || items[0].sub,
        dur: Math.max(2.2, revealSec * 0.8),
        type: "auc_claim",
        topic,
        items,
        isAttachment: isAttach,
        budgetRemaining: after1,
        pickedIndices: [0],
        lockedIndices: [],
        focusIndex: 0,
      });
      pushBeat({
        key: "auc-claim2",
        label: isAttach ? `04 防御模式揭晓：${items[1].label}` : `04 再买 ${items[1].label} · 其余永久锁定`,
        summary: items[1].reveal || items[1].sub,
        dur: revealSec,
        type: "auc_claim",
        topic,
        items,
        isAttachment: isAttach,
        budgetRemaining: after2,
        pickedIndices: [0, 1],
        lockedIndices: [2, 3],
        focusIndex: 1,
      });
      pushBeat({
        key: "auc-cta",
        label: "05 网站同款完整版强钩子",
        summary: ctaText,
        dur: ctaSec,
        type: "auc_cta",
        topic,
        items,
        isAttachment: isAttach,
        budgetRemaining: after2,
        pickedIndices: [0, 1],
        lockedIndices: [2, 3],
        ctaText,
      });
    } else if (tpl.layout === "versus_duel") {
      const opts = padOptions(topic.options, 2).slice(0, 2);
      pushBeat({
        key: "vs-hook",
        label: "01 冲突钩子",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
        options: opts,
      });
      pushBeat({
        key: "vs-countdown",
        label: "02 上下对决倒计时",
        summary: `${opts[0].label} VS ${opts[1].label}`,
        dur: countdownSec,
        type: "versus_countdown",
        topic,
        options: opts,
      });
      pushBeat({
        key: "vs-reveal",
        label: "03 心理反转揭晓",
        summary: opts[0].reveal || opts[1].reveal || "Reveal insight",
        dur: revealSec,
        type: "versus_reveal",
        topic,
        options: opts,
      });
      pushBeat({
        key: "vs-cta",
        label: "04 结尾互动站队",
        summary: ctaText,
        dur: ctaSec,
        type: "versus_cta",
        topic,
        options: opts,
        ctaText,
      });
    } else if (tpl.layout === "yt_linen_quiz") {
      topicsList.forEach((item, qIdx) => {
        const useCount = (item.options?.length || 0) >= 6 ? 6 : 4;
        const opts = padOptions(item.options, useCount).slice(0, useCount);
        const qPrefix = topicsList.length > 1 ? `Q${qIdx + 1} · ` : "";
        pushBeat({
          key: `yt-hook-${qIdx}`,
          label: `${qPrefix}开场题卡`,
          summary: item.hookEn,
          dur: hookSec,
          type: "hook",
          topic: item,
          qIdx,
          qTotal: topicsList.length,
          options: opts,
        });
        pushBeat({
          key: `yt-choose-${qIdx}`,
          label: `${qPrefix}${countdownSec}s 看图选择`,
          summary: `${opts.length} 张氛围卡片同屏展示 + 倒计时`,
          dur: countdownSec,
          type: "yt_countdown",
          topic: item,
          qIdx,
          qTotal: topicsList.length,
          options: opts,
        });
        const focusCount = Math.min(opts.length, topicsList.length > 1 ? 2 : 4);
        for (let i = 0; i < focusCount; i += 1) {
          pushBeat({
            key: `yt-reveal-${qIdx}-${i}`,
            label: `${qPrefix}解读 ${i + 1}/${focusCount}`,
            summary: `${opts[i].label}: ${opts[i].reveal || ""}`,
            dur: Math.max(2.0, Math.round((revealSec * 0.78) * 10) / 10),
            type: "yt_reveal",
            topic: item,
            qIdx,
            qTotal: topicsList.length,
            options: opts,
            focusIndex: i,
          });
        }
      });
      pushBeat({
        key: "yt-cta",
        label: "结尾引导订阅/评论",
        summary: ctaText,
        dur: ctaSec,
        type: "yt_cta",
        topic: topicsList[topicsList.length - 1],
        qIdx: topicsList.length - 1,
        qTotal: topicsList.length,
        options: padOptions(topicsList[topicsList.length - 1].options, 4).slice(0, 4),
        ctaText,
      });
    } else if (tpl.layout === "pick_card_reveal") {
      const opts = padOptions(topic.options, 4).slice(0, 4);
      pushBeat({
        key: "pick-hook",
        label: "01 直觉开场",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
        options: opts,
      });
      pushBeat({
        key: "pick-choose",
        label: "02 四图秒选倒计时",
        summary: "01–04 编号卡片呼吸缩放 + 心跳倒计时",
        dur: countdownSec,
        type: "pick_countdown",
        topic,
        options: opts,
      });
      opts.forEach((opt, i) => {
        pushBeat({
          key: `pick-spot-${i}`,
          label: `0${i + 3} 揭晓 #0${i + 1} ${opt.label}`,
          summary: opt.reveal || opt.sub,
          dur: Math.max(1.8, Math.round(revealSec * 0.85 * 10) / 10),
          type: "pick_spotlight",
          topic,
          options: opts,
          focusIndex: i,
        });
      });
      pushBeat({
        key: "pick-cta",
        label: "结尾重播引导",
        summary: ctaText,
        dur: ctaSec,
        type: "pick_cta",
        topic,
        options: opts,
        ctaText,
      });
    } else {
      // Default: grid_elimination (T01)
      const allOpts = padOptions(topic.options, 4);
      const board1 = allOpts.slice(0, 4);
      const hasChallenger = allOpts.length >= 5;
      const board2 = hasChallenger ? [allOpts[4], board1[1], board1[2], board1[3]] : board1;
      pushBeat({
        key: "elim-hook",
        label: "01 钩子开场",
        summary: topic.hookEn,
        dur: hookSec,
        type: "hook",
        topic,
        cards: board1,
      });
      pushBeat({
        key: "elim-round1-cd",
        label: "02 首轮四宫格倒计时",
        summary: board1.map((c) => c.label).join(" · "),
        dur: countdownSec,
        type: "elim_countdown",
        round: 1,
        topic,
        cards: board1,
        cutIndices: [],
      });
      pushBeat({
        key: "elim-round1-cut",
        label: "03 敲章淘汰第 1 张",
        summary: `${cfg.stampText || "CUT"} → ${board1[0].label}`,
        dur: Math.max(1.8, Math.round(revealSec * 0.65 * 10) / 10),
        type: "elim_cut",
        round: 1,
        topic,
        cards: board1,
        cutIndices: [0],
        newIndex: -1,
      });
      pushBeat({
        key: "elim-round2-cut",
        label: hasChallenger ? "04 新卡进场 & 再淘汰" : "04 淘汰第 2 张",
        summary: hasChallenger
          ? `新卡 ${allOpts[4].label} 入场，淘汰 ${board2[2].label}`
          : `${cfg.stampText || "CUT"} → ${board1[2].label}`,
        dur: revealSec,
        type: "elim_cut",
        round: 2,
        topic,
        cards: board2,
        cutIndices: hasChallenger ? [2] : [0, 2],
        newIndex: hasChallenger ? 0 : -1,
      });
      pushBeat({
        key: "elim-final",
        label: "05 终局二选一 + 引导评论",
        summary: ctaText,
        dur: ctaSec,
        type: "elim_final",
        topic,
        cards: board2,
        cutIndices: hasChallenger ? [2, 3] : [0, 2],
        winnerIndices: hasChallenger ? [0, 1] : [1, 3],
        ctaText,
      });
    }

    return { beats, totalSec: Math.round(cursor * 100) / 100 };
  }

  function findBeatAt(sb, t) {
    if (!sb.beats.length) return null;
    for (const beat of sb.beats) {
      if (t >= beat.start && t < beat.end) return beat;
    }
    return sb.beats[sb.beats.length - 1];
  }

  // ==================== VIDEO FRAME DOM RENDERER ====================
  function renderCanvasHtml(tpl, beat, timeSec) {
    const cfg = tpl.config || {};
    const radius = Number(cfg.cardRadius ?? 16);
    const badgeText = cfg.badgeText || "PSYCHOLOGY";
    const stampText = cfg.stampText || "CUT";
    const progressPct = beat && beat.dur > 0
      ? Math.max(0, Math.min(100, ((timeSec - beat.start) / beat.dur) * 100))
      : 0;
    const isCountdownBeat = ["elim_countdown", "versus_countdown", "yt_countdown", "pick_countdown", "score_countdown", "tot_countdown", "hcut_countdown", "vmf_countdown", "auc_countdown"].includes(beat.type);
    const remainingInt = isCountdownBeat ? Math.max(1, Math.ceil(beat.end - timeSec)) : 0;
    const qLabel = beat.qTotal > 1 ? `Q${beat.qIdx + 1}/${beat.qTotal} · ` : "";

    // 1-Click YouTube High-CTR Thumbnail Cover Preview (16:9 templates)
    if (state.coverMode && tpl.ratio === "16:9") {
      const topic = beat.topic || getSelectedTopic();
      const cards = (topic?.options || []).slice(0, 6);
      const count = cards.length;
      const colsClass = count >= 5 ? "cols-6" : `cols-${count}`;
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-headline" style="margin-bottom:1.6cqw">${esc(topic?.hookEn || "PERSONALITY QUIZ")}</div>
          <div class="ps-v-yt-grid ${colsClass}">
            ${cards.map((c) => `
              <div class="ps-v-yt-card">
                <div class="ps-v-yt-photo"><img src="${esc(c.imageUrl)}" alt="${esc(c.label)}"></div>
                <span class="ps-v-yt-pill">${esc(c.label)}</span>
              </div>
            `).join("")}
          </div>
          <span class="ps-v-cover-tag">YouTube 高点击封面预览</span>
          <span class="ps-v-cover-dur">${formatTime(currentStoryboard().sb.totalSec).split(".")[0]}</span>
        </div>
      `;
    }

    // Layout 5: H01 YouTube 3-Photo Hidden Score Quiz
    if (tpl.layout === "yt_score_quiz") {
      if (beat.type === "score_rules") {
        return `
          <div class="ps-video-canvas" style="--v-radius:${radius}px">
            <div class="ps-v-hook-overlay">
              <span class="ps-v-kicker">RULES TO PLAY · ${esc(badgeText)}</span>
              <h3>${esc(beat.topic.hookEn)}</h3>
              <div class="ps-v-rules-list">
                <span class="ps-v-rules-chip">① 25 Quick Photo Questions</span>
                <span class="ps-v-rules-chip">② Hidden 1–3 Points Per Photo</span>
                <span class="ps-v-rules-chip">③ Add Points For Final Result</span>
              </div>
            </div>
          </div>
        `;
      }
      if (beat.type === "score_result") {
        const arch = beat.archetype || {};
        return `
          <div class="ps-video-canvas" style="--v-radius:${radius}px">
            <div class="ps-v-score-result">
              <div class="ps-v-score-res-photo">
                <img src="${esc(arch.imageUrl || "")}" alt="${esc(arch.label || "")}">
              </div>
              <div class="ps-v-score-res-copy">
                <span class="ps-v-score-range">IF YOUR SCORE IS BETWEEN ${esc(beat.scoreRange || "56 – 75")}</span>
                <h4>${esc(arch.label || "YOUR RESULT")}</h4>
                <p>${esc(arch.reveal || arch.sub || "")}</p>
                <div class="ps-v-cta-bar" style="margin-top:0.8cqw">${esc(beat.ctaText || "")}</div>
              </div>
            </div>
          </div>
        `;
      }
      const showPts = beat.type === "score_points";
      const photos = beat.photos || [];
      const pts = beat.points || [3, 1, 2];
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-score-head">
            <span class="ps-v-qnum">0${beat.qNum || 1}</span>
            <div class="ps-v-score-prompt">${esc(beat.promptText || beat.topic.hookEn)}</div>
            ${showPts
              ? `<span class="ps-v-circle-timer" data-ps-timer>✓</span>`
              : `<span class="ps-v-circle-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>${remainingInt}</span>`}
          </div>
          ${cfg.showProgressBar !== false ? `<div class="ps-v-progress"><i data-ps-pbar style="width:${progressPct.toFixed(1)}%"></i></div>` : ""}
          <div class="ps-v-score-grid3">
            ${photos.map((p, i) => `
              <div class="ps-v-score-photo${!showPts ? " is-breathing" : ""}">
                <img src="${esc(p.imageUrl || p.url || "")}" alt="">
                ${showPts ? `<span class="ps-v-pt-badge">${pts[i]}</span>` : ""}
              </div>
            `).join("")}
          </div>
          <div class="ps-v-score-foot">${showPts ? "Add your hidden points — next question coming up ✨" : "Don't overthink — go with your first instinct"}</div>
        </div>
      `;
    }

    // Layout 6: H02 YouTube Horizontal This or That
    if (tpl.layout === "yt_this_or_that" && beat.type !== "hook") {
      const showNote = beat.type === "tot_reveal" || beat.type === "tot_cta";
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-score-head">
            <span class="ps-v-qnum">0${beat.roundNum || 1}</span>
            <div class="ps-v-score-prompt">${esc(beat.topic.hookEn)}</div>
            ${beat.type === "tot_countdown"
              ? `<span class="ps-v-circle-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>${remainingInt}</span>`
              : `<span class="ps-v-circle-timer" data-ps-timer>${esc(tpl.ratio)}</span>`}
          </div>
          ${cfg.showProgressBar !== false ? `<div class="ps-v-progress"><i data-ps-pbar style="width:${progressPct.toFixed(1)}%"></i></div>` : ""}
          <div class="ps-v-tot-wrap">
            <div class="ps-v-tot-card${beat.type === "tot_countdown" ? " is-breathing" : ""}">
              <img src="${esc(beat.left?.imageUrl || "")}" alt="${esc(beat.left?.label || "")}">
              <div class="ps-v-tot-label">
                <strong>${esc(beat.left?.label || "THIS")}</strong>
                ${beat.left?.sub ? `<small>${esc(beat.left.sub)}</small>` : ""}
              </div>
            </div>
            <div class="ps-v-or-badge">${esc(stampText || "OR")}</div>
            <div class="ps-v-tot-card${beat.type === "tot_countdown" ? " is-breathing" : ""}">
              <img src="${esc(beat.right?.imageUrl || "")}" alt="${esc(beat.right?.label || "")}">
              <div class="ps-v-tot-label">
                <strong>${esc(beat.right?.label || "THAT")}</strong>
                ${beat.right?.sub ? `<small>${esc(beat.right.sub)}</small>` : ""}
              </div>
            </div>
          </div>
          ${beat.type === "tot_cta"
            ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>`
            : showNote && beat.left?.reveal
              ? `<div class="ps-v-yt-reading"><b>${esc(beat.left.label)}</b><span>${esc(beat.left.reveal)}</span></div>`
              : ""}
        </div>
      `;
    }

    // Layout 7: H04 Magazine Ranked Countdown (#04 -> #01)
    if (tpl.layout === "yt_ranked_reveal" && beat.type !== "hook") {
      if (beat.type === "rank_cta") {
        const list = (beat.ranked || []).slice(0, 4);
        return `
          <div class="ps-video-canvas" style="--v-radius:${radius}px">
            <div class="ps-v-headline" style="margin-bottom:1.2cqw">${esc(beat.topic.hookEn)}</div>
            <div class="ps-v-yt-grid cols-4">
              ${list.map((c, idx) => `
                <div class="ps-v-yt-card">
                  <div class="ps-v-yt-photo"><img src="${esc(c.imageUrl)}" alt="${esc(c.label)}"></div>
                  <span class="ps-v-yt-pill">#0${idx + 1} ${esc(c.label)}</span>
                </div>
              `).join("")}
            </div>
            <div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>
          </div>
        `;
      }
      const item = beat.item || {};
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-score-head">
            <span class="ps-v-qnum">#0${beat.rankNum}</span>
            <div class="ps-v-score-prompt">${esc(badgeText)} · TOP ${beat.totalRanks || 4}</div>
            <span class="ps-v-circle-timer${beat.isTopOne ? " is-urgent" : ""}">${beat.isTopOne ? "★" : beat.rankNum}</span>
          </div>
          <div class="ps-v-rank-stage">
            <div class="ps-v-rank-photo"><img src="${esc(item.imageUrl || "")}" alt="${esc(item.label || "")}"></div>
            <div class="ps-v-rank-copy">
              <span class="ps-v-rank-num">#0${beat.rankNum}</span>
              <h4>${esc(item.label || "")}</h4>
              ${item.sub ? `<em>${esc(item.sub)}</em>` : ""}
              <p>${esc(item.reveal || "")}</p>
            </div>
          </div>
        </div>
      `;
    }

    // Layout 8: H05 Horizontal 5-Card DeepPersonaAI Cut
    if (tpl.layout === "yt_card_cut" && beat.type !== "hook") {
      const cards = beat.cards || [];
      const cutSet = new Set(beat.cutIndices || []);
      const winSet = new Set(beat.winnerIndices || []);
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-top">
            <span class="ps-v-kicker">${esc(badgeText)}</span>
            ${isCountdownBeat ? `<span class="ps-v-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>⏱ 0${remainingInt}</span>` : `<span class="ps-v-timer">16:9</span>`}
          </div>
          <div class="ps-v-headline">${esc(beat.topic.hookEn)}</div>
          ${cfg.showProgressBar !== false ? `<div class="ps-v-progress"><i data-ps-pbar style="width:${progressPct.toFixed(1)}%"></i></div>` : ""}
          <div class="ps-v-hcut-row">
            ${cards.map((card, i) => {
              const isCut = cutSet.has(i);
              const isWin = winSet.has(i);
              return `
                <div class="ps-v-card${isCut ? " is-cut" : ""}${isWin ? " is-winner" : ""}${isCountdownBeat ? " is-breathing" : ""}">
                  <img src="${esc(card.imageUrl)}" alt="${esc(card.label)}">
                  ${isCut ? `<span class="ps-v-stamp">${esc(stampText)}</span>` : ""}
                  <div class="ps-v-card-copy">
                    <strong>${esc(card.label)}</strong>
                    ${card.sub ? `<small>${esc(card.sub)}</small>` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
          ${beat.type === "hcut_final" ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>` : ""}
        </div>
      `;
    }

    // Layout 9: V04 Vertical 61s+ Mid-Form Score Quiz
    if (tpl.layout === "vertical_midform_quiz") {
      if (beat.type === "vmf_rules") {
        return `
          <div class="ps-video-canvas" style="--v-radius:${radius}px">
            <div class="ps-v-hook-overlay">
              <span class="ps-v-kicker">${esc(badgeText)} · 61s+ 中视频分成版</span>
              <h3>${esc(beat.topic.hookEn)}</h3>
              <div class="ps-v-rules-list">
                <span class="ps-v-rules-chip">① 6 Quick Photo Rounds (62s+)</span>
                <span class="ps-v-rules-chip">② Hidden 1–3 Points Per Card</span>
                <span class="ps-v-rules-chip">③ Add Points For Final Result</span>
              </div>
            </div>
          </div>
        `;
      }
      if (beat.type === "vmf_result") {
        const arch = beat.archetype || {};
        return `
          <div class="ps-video-canvas" style="--v-radius:${radius}px">
            <div class="ps-v-spotlight">
              <div class="ps-v-spot-photo">
                <img src="${esc(arch.imageUrl || "")}" alt="${esc(arch.label || "")}">
                <span class="ps-v-spot-badge">SCORE ${esc(beat.scoreRange || "14 – 18")}</span>
              </div>
              <div class="ps-v-spot-card">
                <strong>${esc(arch.label || "YOUR RESULT")}</strong>
                <p>${esc(arch.reveal || arch.sub || "")}</p>
              </div>
            </div>
            <div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>
          </div>
        `;
      }
      const showPts = beat.type === "vmf_points";
      const photos = beat.photos || [];
      const pts = beat.points || [3, 1, 2];
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-top">
            <span class="ps-v-kicker">ROUND 0${beat.qNum || 1} / 0${beat.qTotal || 6}</span>
            ${showPts
              ? `<span class="ps-v-timer" data-ps-timer>✓ PTS</span>`
              : `<span class="ps-v-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>⏱ 0${remainingInt}</span>`}
          </div>
          <div class="ps-v-headline">${esc(beat.promptText || beat.topic.hookEn)}</div>
          ${cfg.showProgressBar !== false ? `<div class="ps-v-progress"><i data-ps-pbar style="width:${progressPct.toFixed(1)}%"></i></div>` : ""}
          <div class="ps-v-vmf-stack">
            ${photos.map((p, i) => `
              <div class="ps-v-vmf-card${!showPts ? " is-breathing" : ""}">
                <img src="${esc(p.imageUrl || "")}" alt="">
                ${showPts ? `<span class="ps-v-pt-badge">+${pts[i]}</span>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    // Layout 10: V05 DeepPersonaAI $1,000,000 Budget Auction / Attachment Trigger Card
    if (tpl.layout === "budget_auction_card" && beat.type !== "hook") {
      const items = beat.items || [];
      const pickedSet = new Set(beat.pickedIndices || []);
      const lockedSet = new Set(beat.lockedIndices || []);
      const isAttach = Boolean(beat.isAttachment);
      const budgetRem = Number(beat.budgetRemaining ?? 1000000);
      const budgetPct = Math.max(0, Math.min(100, (budgetRem / 1000000) * 100));
      const focusItem = Number.isInteger(beat.focusIndex) ? items[beat.focusIndex] : null;
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-top">
            <span class="ps-v-kicker">${esc(badgeText)}</span>
            ${isCountdownBeat ? `<span class="ps-v-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>⏱ 0${remainingInt}</span>` : `<span class="ps-v-timer">DEEPPERSONA</span>`}
          </div>
          <div class="ps-v-headline">${esc(beat.topic.hookEn)}</div>
          <div class="ps-v-budget-box">
            <div class="ps-v-budget-top">
              <span>${isAttach ? "EMOTIONAL DEFENSE METER" : "REMAINING BUDGET"}</span>
              <strong>${isAttach ? `${pickedSet.size} / 2 PICKED` : `$${budgetRem.toLocaleString("en-US")}`}</strong>
            </div>
            <div class="ps-v-progress"><i data-ps-pbar style="width:${(isAttach ? Math.max(20, pickedSet.size * 50) : budgetPct).toFixed(1)}%"></i></div>
          </div>
          <div class="ps-v-grid2">
            ${items.map((c, i) => {
              const isPicked = pickedSet.has(i);
              const isLocked = lockedSet.has(i);
              return `
                <div class="ps-v-card${isPicked ? " is-picked" : ""}${isLocked ? " is-locked" : ""}${isCountdownBeat ? " is-breathing" : ""}">
                  <span class="ps-v-price-tag">${isPicked ? "✓ CLAIMED" : isLocked ? "LOCKED" : esc(c.priceLabel)}</span>
                  <img src="${esc(c.imageUrl)}" alt="${esc(c.label)}">
                  <div class="ps-v-card-copy">
                    <strong>${esc(c.label)}</strong>
                    ${c.sub ? `<small>${esc(c.sub)}</small>` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
          ${beat.type === "auc_cta"
            ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>`
            : focusItem
              ? `<div class="ps-v-yt-reading"><b>${esc(focusItem.label)}</b><span>${esc(focusItem.reveal || "")}</span></div>`
              : ""}
        </div>
      `;
    }

    if (beat.type === "hook") {
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          <div class="ps-v-hook-overlay">
            <span class="ps-v-kicker">${esc(qLabel + badgeText)}</span>
            <h3>${esc(beat.topic.hookEn)}</h3>
            <p>${esc(beat.topic.conflictNote || "Pick intuitively before the timer runs out")}</p>
          </div>
        </div>
      `;
    }

    const topBar = `
      <div class="ps-v-top">
        <span class="ps-v-kicker">${esc(qLabel + badgeText)}</span>
        ${isCountdownBeat
          ? `<span class="ps-v-timer${remainingInt <= 2 ? " is-urgent" : ""}" data-ps-timer>⏱ 0${remainingInt}</span>`
          : `<span class="ps-v-timer" data-ps-timer>${esc(tpl.ratio)}</span>`}
      </div>
      <div class="ps-v-headline">${esc(beat.topic.hookEn)}</div>
      ${cfg.showProgressBar !== false ? `<div class="ps-v-progress"><i data-ps-pbar style="width:${progressPct.toFixed(1)}%"></i></div>` : ""}
    `;

    // Layout 1: Grid Elimination
    if (tpl.layout === "grid_elimination") {
      const cards = beat.cards || [];
      const cutSet = new Set(beat.cutIndices || []);
      const winSet = new Set(beat.winnerIndices || []);
      const cardsHtml = cards.map((card, i) => {
        const isCut = cutSet.has(i);
        const isWin = winSet.has(i);
        const isNew = beat.newIndex === i;
        return `
          <div class="ps-v-card${isCut ? " is-cut" : ""}${isWin ? " is-winner" : ""}${isNew ? " is-entering" : ""}${isCountdownBeat ? " is-breathing" : ""}">
            <img src="${esc(card.imageUrl)}" alt="${esc(card.label)}">
            ${isCut ? `<span class="ps-v-stamp">${esc(stampText)}</span>` : ""}
            <div class="ps-v-card-copy">
              <strong>${esc(card.label)}</strong>
              ${card.sub ? `<small>${esc(card.sub)}</small>` : ""}
            </div>
          </div>
        `;
      }).join("");
      const ctaHtml = beat.type === "elim_final"
        ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>`
        : "";
      return `<div class="ps-video-canvas" style="--v-radius:${radius}px">${topBar}<div class="ps-v-grid2">${cardsHtml}</div>${ctaHtml}</div>`;
    }

    // Layout 2: Versus Duel
    if (tpl.layout === "versus_duel") {
      const [optA, optB] = beat.options || [];
      const showReveal = beat.type === "versus_reveal" || beat.type === "versus_cta";
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          ${topBar}
          <div class="ps-v-versus">
            <div class="ps-v-vs-card">
              <img src="${esc(optA?.imageUrl || "")}" alt="${esc(optA?.label || "")}">
              <div class="ps-v-vs-copy">
                <em>OPTION A</em>
                <strong>${esc(optA?.label || "Option A")}</strong>
                ${optA?.sub ? `<small>${esc(optA.sub)}</small>` : ""}
                ${showReveal && optA?.reveal ? `<div class="ps-v-vs-reveal">${esc(optA.reveal)}</div>` : ""}
              </div>
            </div>
            <div class="ps-v-vs-badge">${esc(stampText || "VS")}</div>
            <div class="ps-v-vs-card">
              <img src="${esc(optB?.imageUrl || "")}" alt="${esc(optB?.label || "")}">
              <div class="ps-v-vs-copy">
                <em>OPTION B</em>
                <strong>${esc(optB?.label || "Option B")}</strong>
                ${optB?.sub ? `<small>${esc(optB.sub)}</small>` : ""}
                ${showReveal && optB?.reveal ? `<div class="ps-v-vs-reveal">${esc(optB.reveal)}</div>` : ""}
              </div>
            </div>
          </div>
          ${beat.type === "versus_cta" ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>` : ""}
        </div>
      `;
    }

    // Layout 3: YouTube 16:9 Warm Linen Quiz
    if (tpl.layout === "yt_linen_quiz") {
      const opts = beat.options || [];
      const colsClass = opts.length >= 5 ? "cols-6" : "cols-4";
      const focusIdx = beat.type === "yt_reveal" ? beat.focusIndex : -1;
      const cardsHtml = opts.map((opt, i) => {
        const cls = focusIdx >= 0 ? (focusIdx === i ? " is-focus" : " is-dim") : "";
        return `
          <div class="ps-v-yt-card${cls}">
            <div class="ps-v-yt-photo"><img src="${esc(opt.imageUrl)}" alt="${esc(opt.label)}"></div>
            <span class="ps-v-yt-pill">${esc(opt.label)}</span>
          </div>
        `;
      }).join("");
      const focusCard = focusIdx >= 0 ? opts[focusIdx] : null;
      const footerHtml = focusCard
        ? `<div class="ps-v-yt-reading"><b>${esc(focusCard.label)}</b><span>${esc(focusCard.reveal || focusCard.sub || "")}</span></div>`
        : beat.type === "yt_cta"
          ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>`
          : "";
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          ${topBar}
          <div class="ps-v-yt-grid ${colsClass}">${cardsHtml}</div>
          ${footerHtml}
        </div>
      `;
    }

    // Layout 4: Pick Card Subconscious Reveal
    const opts = beat.options || [];
    if (beat.type === "pick_spotlight") {
      const opt = opts[beat.focusIndex] || opts[0];
      return `
        <div class="ps-video-canvas" style="--v-radius:${radius}px">
          ${topBar}
          <div class="ps-v-spotlight">
            <div class="ps-v-spot-photo">
              <img src="${esc(opt.imageUrl)}" alt="${esc(opt.label)}">
              <span class="ps-v-spot-badge">CARD 0${(beat.focusIndex || 0) + 1} / 0${opts.length}</span>
            </div>
            <div class="ps-v-spot-card">
              <strong>${esc(opt.label)}</strong>
              <p>${esc(opt.reveal || opt.sub || "")}</p>
            </div>
          </div>
        </div>
      `;
    }
    const gridCards = opts.map((opt, i) => `
      <div class="ps-v-card${isCountdownBeat ? " is-breathing" : ""}">
        <span class="ps-v-num">0${i + 1}</span>
        <img src="${esc(opt.imageUrl)}" alt="${esc(opt.label)}">
        <div class="ps-v-card-copy">
          <strong>${esc(opt.label)}</strong>
          ${opt.sub ? `<small>${esc(opt.sub)}</small>` : ""}
        </div>
      </div>
    `).join("");
    return `
      <div class="ps-video-canvas" style="--v-radius:${radius}px">
        ${topBar}
        <div class="ps-v-grid2">${gridCards}</div>
        ${beat.type === "pick_cta" ? `<div class="ps-v-cta-bar">${esc(beat.ctaText || "")}</div>` : ""}
      </div>
    `;
  }

  // ==================== PLAYER ENGINE ====================
  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = (s % 60).toFixed(1).padStart(4, "0");
    return `${String(m).padStart(2, "0")}:${rem}`;
  }

  function ensurePlayerChrome(mountId) {
    const mount = document.getElementById(mountId);
    if (!mount) return null;
    if (!mount.dataset.initialized) {
      mount.dataset.initialized = "1";
      mount.innerHTML = `
        <div class="ps-stage-shell">
          <div class="ps-video-frame is-9-16" data-ps-frame data-theme="warm_linen" data-font="editorial"></div>
        </div>
        <div class="ps-controls">
          <button type="button" class="is-primary" data-ps-play>▶ 播放预览</button>
          <button type="button" data-ps-restart title="从头重播">↺ 重播</button>
          <button type="button" data-ps-prev title="上一分镜">⏮</button>
          <button type="button" data-ps-next title="下一分镜">⏭</button>
          <input type="range" class="ps-scrubber" data-ps-scrub min="0" max="100" step="0.05" value="0">
          <span class="ps-timecode" data-ps-time>00:00.0 / 00:00.0</span>
          <button type="button" data-ps-cover hidden title="切换 YouTube 高点击封面预览">🖼 封面</button>
          <button type="button" data-ps-mute title="切换预览音效">🔊 音效</button>
        </div>
      `;
      $("[data-ps-play]", mount).addEventListener("click", () => {
        state.activePlayerMountId = mountId;
        togglePlay();
      });
      $("[data-ps-restart]", mount).addEventListener("click", () => {
        state.activePlayerMountId = mountId;
        seekTo(0, true);
      });
      $("[data-ps-prev]", mount).addEventListener("click", () => {
        state.activePlayerMountId = mountId;
        stepBeat(-1);
      });
      $("[data-ps-next]", mount).addEventListener("click", () => {
        state.activePlayerMountId = mountId;
        stepBeat(1);
      });
      $("[data-ps-scrub]", mount).addEventListener("input", (e) => {
        state.activePlayerMountId = mountId;
        state.playing = false;
        stopRaf();
        state.currentTime = Number(e.target.value) || 0;
        syncPlayerFrame(true);
      });
      $("[data-ps-cover]", mount).addEventListener("click", () => {
        state.coverMode = !state.coverMode;
        if (state.coverMode) {
          state.playing = false;
          stopRaf();
          syncPlayButtons();
        }
        syncCoverButtons();
        syncPlayerFrame(true);
      });
      $("[data-ps-mute]", mount).addEventListener("click", () => {
        state.soundOn = !state.soundOn;
        syncMuteButtons();
      });
    }
    return mount;
  }

  function syncCoverButtons() {
    const tpl = getSelectedTemplate();
    const allowCover = (state.versionStory?.tpl||tpl)?.ratio === "16:9";
    if (!allowCover) state.coverMode = false;
    $$("[data-ps-cover]").forEach((btn) => {
      btn.hidden = !allowCover;
      btn.classList.toggle("is-primary", state.coverMode);
      btn.textContent = state.coverMode ? "🎬 看正片" : "🖼 封面预览";
    });
  }

  function syncMuteButtons() {
    $$("[data-ps-mute]").forEach((btn) => {
      btn.textContent = state.soundOn ? "🔊 音效" : "🔇 静音";
    });
  }

  function currentStoryboard() {
    if(state.versionStory) return state.versionStory;
    const tpl = getSelectedTemplate();
    const topics = getPreviewTopics(tpl);
    return { tpl, topics, sb: buildStoryboard(tpl, topics) };
  }

  function stopRaf() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastRafTs = 0;
  }

  function togglePlay() {
    const { sb } = currentStoryboard();
    if (!sb.totalSec) return;
    if (state.coverMode) {
      state.coverMode = false;
      syncCoverButtons();
    }
    if (state.playing) {
      state.playing = false;
      stopRaf();
      syncPlayButtons();
      return;
    }
    if (state.currentTime >= sb.totalSec - 0.08) {
      state.currentTime = 0;
      state.lastBeatKey = "";
    }
    ensureAudio();
    state.playing = true;
    state.lastRafTs = performance.now();
    syncPlayButtons();
    tickRaf(state.lastRafTs);
  }

  function seekTo(sec, autoplay = false) {
    const { sb } = currentStoryboard();
    if (state.coverMode) {
      state.coverMode = false;
      syncCoverButtons();
    }
    state.currentTime = Math.max(0, Math.min(sb.totalSec, Number(sec) || 0));
    state.lastBeatKey = "";
    state.lastCountdownInt = -1;
    if (autoplay) {
      ensureAudio();
      state.playing = true;
      state.lastRafTs = performance.now();
      syncPlayButtons();
      syncPlayerFrame(true);
      if (!state.rafId) tickRaf(state.lastRafTs);
    } else {
      syncPlayButtons();
      syncPlayerFrame(true);
    }
  }

  function stepBeat(delta) {
    const { sb } = currentStoryboard();
    if (!sb.beats.length) return;
    const cur = findBeatAt(sb, state.currentTime);
    const nextIdx = Math.max(0, Math.min(sb.beats.length - 1, (cur?.index || 0) + delta));
    seekTo(sb.beats[nextIdx].start + 0.02, false);
  }

  function syncPlayButtons() {
    $$("[data-ps-play]").forEach((btn) => {
      btn.textContent = state.playing ? "⏸ 暂停" : "▶ 播放预览";
    });
  }

  function tickRaf(nowTs) {
    if (!state.playing) return;
    const dt = Math.min(0.12, Math.max(0, (nowTs - (state.lastRafTs || nowTs)) / 1000));
    state.lastRafTs = nowTs;
    const { sb } = currentStoryboard();
    state.currentTime += dt;
    if (state.currentTime >= sb.totalSec) {
      state.currentTime = 0;
      state.lastBeatKey = "";
      state.lastCountdownInt = -1;
    }
    syncPlayerFrame(false);
    state.rafId = requestAnimationFrame(tickRaf);
  }

  function syncPlayerFrame(forceBeatDom = false) {
    const mountId = state.activePlayerMountId;
    const mount = ensurePlayerChrome(mountId);
    if (!mount) return;
    const { tpl, sb } = currentStoryboard();
    const frame = $("[data-ps-frame]", mount);
    if (!tpl || !sb.beats.length) {
      frame.innerHTML = `<div class="ps-video-canvas"><div class="ps-v-hook-overlay"><h3>请先选择或创建选题</h3></div></div>`;
      return;
    }

    const ratioClass = tpl.ratio === "16:9" ? "is-16-9" : "is-9-16";
    frame.className = `ps-video-frame ${ratioClass}`;
    frame.dataset.theme = tpl.theme || "warm_linen";
    frame.dataset.font = tpl.config?.fontStyle || "editorial";

    const beat = findBeatAt(sb, state.currentTime);
    const beatSig = `${tpl.id}:${tpl.layout}:${tpl.theme}:${tpl.ratio}:${state.coverMode ? "cover" : beat.key}`;
    syncCoverButtons();

    if (forceBeatDom || state.lastBeatKey !== beatSig) {
      state.lastBeatKey = beatSig;
      frame.innerHTML = renderCanvasHtml(tpl, beat, state.currentTime);
      if (state.playing && !state.coverMode && tpl.config?.showTickSound !== false) {
        if (["elim_cut", "hcut_cut", "auc_claim"].includes(beat.type)) playStampSfx();
        else if (["versus_reveal", "yt_reveal", "pick_spotlight", "elim_final", "hcut_final", "score_points", "score_result", "vmf_points", "vmf_result", "tot_reveal", "rank_item", "auc_cta"].includes(beat.type)) playChimeSfx();
      }
    } else if (!state.coverMode) {
      // Smooth incremental updates without restarting animations
      const pbar = $("[data-ps-pbar]", frame);
      if (pbar && beat.dur > 0 && tpl.layout !== "budget_auction_card") {
        const pct = Math.max(0, Math.min(100, ((state.currentTime - beat.start) / beat.dur) * 100));
        pbar.style.width = `${pct.toFixed(1)}%`;
      }
      const isCountdown = ["elim_countdown", "versus_countdown", "yt_countdown", "pick_countdown", "score_countdown", "tot_countdown", "hcut_countdown", "vmf_countdown", "auc_countdown"].includes(beat.type);
      if (isCountdown) {
        const rem = Math.max(1, Math.ceil(beat.end - state.currentTime));
        if (rem !== state.lastCountdownInt) {
          state.lastCountdownInt = rem;
          const timerEl = $("[data-ps-timer]", frame);
          if (timerEl) {
            timerEl.textContent = ["score_countdown", "tot_countdown"].includes(beat.type) ? String(rem) : `⏱ 0${rem}`;
            timerEl.classList.toggle("is-urgent", rem <= 2);
          }
          if (state.playing && tpl.config?.showTickSound !== false) {
            playTickSfx(rem <= 2);
          }
        }
      }
    }

    const scrub = $("[data-ps-scrub]", mount);
    if (scrub) {
      scrub.max = String(sb.totalSec);
      scrub.value = String(Math.min(sb.totalSec, state.currentTime));
    }
    const timeEl = $("[data-ps-time]", mount);
    if (timeEl) {
      timeEl.textContent = `${formatTime(state.currentTime)} / ${formatTime(sb.totalSec)}`;
    }
    syncBeatHighlight(beat.index);
  }

  function syncBeatHighlight(activeIndex) {
    $$(".ps-beat-btn").forEach((btn) => {
      btn.classList.toggle("is-current", Number(btn.dataset.beatIndex) === activeIndex);
    });
  }

  function renderStoryboards() {
    const { tpl, sb } = currentStoryboard();
    const totalLabel = `预计总时长 ${sb.totalSec.toFixed(1)}s · ${sb.beats.length} 个分镜`;
    const beatsHtml = sb.beats.map((b) => `
      <button type="button" class="ps-beat-btn" data-beat-index="${b.index}" data-beat-start="${b.start}">
        <b><span>${esc(b.label)}</span><em>${b.start.toFixed(1)}s–${b.end.toFixed(1)}s</em></b>
        <small>${esc(b.summary)}</small>
      </button>
    `).join("");

    const studioBadge = $("#psStudioDurationBadge");
    const theaterBadge = $("#psTheaterDurationBadge");
    if (studioBadge) studioBadge.textContent = totalLabel;
    if (theaterBadge) theaterBadge.textContent = totalLabel;

    const studioBeats = $("#psStudioBeats");
    const theaterBeats = $("#psTheaterBeats");
    if (studioBeats) studioBeats.innerHTML = beatsHtml;
    if (theaterBeats) theaterBeats.innerHTML = beatsHtml;

    $$(".ps-beat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const start = Number(btn.dataset.beatStart) || 0;
        seekTo(start + 0.02, false);
      });
    });

    const topic = state.versionStory?.topics[0] || getSelectedTopic();
    const comboEl = $("#psKpiCombo");
    const comboSub = $("#psKpiComboSub");
    if (comboEl) comboEl.textContent = tpl ? tpl.name : "—";
    if (comboSub) comboSub.textContent = topic ? `当前示例题：${topic.title}` : "请下拉选择示例选题";
    if ($("#psTheaterDialog")?.open) {
      $("#psTheaterTitle").textContent = topic ? `试播预览：${topic.title}` : "大屏试播预览";
      $("#psTheaterSub").textContent = theaterSubtitle(tpl);
    }
  }

  // ==================== RENDER PAGE SECTIONS ====================
  function renderKpis() {
    const readyCount = state.topics.filter((t) => t.status === "ready").length;
    const draftCount = state.topics.filter((t) => t.status === "draft").length;
    const stats=workflow.stats();
    const catCount = new Set(state.topics.map((t) => t.category)).size;

    if ($("#psKpiTopics")) $("#psKpiTopics").textContent = String(state.topics.length);
    if ($("#psKpiTopicsSub")) $("#psKpiTopicsSub").textContent = `覆盖 ${catCount} 个心理学细分方向`;
    if ($("#psKpiReady")) $("#psKpiReady").textContent = String(readyCount);
    if ($("#psKpiDraft")) $("#psKpiDraft").textContent = String(draftCount);
    if ($("#psKpiSources")) $("#psKpiSources").textContent = stats.total;
    if ($("#psKpiSourcesSub")) $("#psKpiSourcesSub").textContent = `待审版本 ${stats.drafts} · 已提交 ${stats.total-stats.drafts}`;

    const vCount = state.templates.filter((t) => t.ratio === "9:16").length;
    const hCount = state.templates.filter((t) => t.ratio === "16:9").length;
    const customCount = state.templates.filter((t) => !t.isBuiltin).length;
    if ($("#psKpiTemplates")) $("#psKpiTemplates").textContent = String(state.templates.length);
    if ($("#psKpiTemplatesSub")) $("#psKpiTemplatesSub").textContent = `内置 ${state.templates.length - customCount} 套 · 自定义 ${customCount} 套`;
    if ($("#psKpiHoriz")) $("#psKpiHoriz").textContent = String(hCount);
    if ($("#psKpiVert")) $("#psKpiVert").textContent = String(vCount);
  }

  function renderCategoryPills() {
    const counts = { all: state.topics.length };
    state.topics.forEach(t=>{const k=workflow.line(t); counts[k]=(counts[k]||0)+1;});
    const items=[{id:"all",label:"全部主线"}, ...workflow.lines];
    $("#psCategoryPills").innerHTML = items.map((cat) => `
      <button type="button" data-cat="${esc(cat.id)}" aria-pressed="${state.filterCat === cat.id}">
        ${esc(cat.label)} <span>${counts[cat.id] || 0}</span>
      </button>
    `).join("");
    $$("#psCategoryPills button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterCat = btn.dataset.cat;
        workflow.syncCategory();
        renderCategoryPills();
        renderTopicsList();
      });
    });
  }

  function filteredTopics() {
    const q = state.filterSearch.trim().toLowerCase();
    return state.topics.filter((t) => {
      if (state.filterCat !== "all" && workflow.line(t) !== state.filterCat) return false;
      if ($("#wfCategory").value && $("#wfCategory").value !== t.category) return false;
      if (state.filterGameplay !== "all" && t.gameplay !== state.filterGameplay) return false;
      if (state.filterPlatform !== "all" && !(t.platforms || []).includes(state.filterPlatform)) return false;
      if (state.filterStatus !== "all" && t.status !== state.filterStatus) return false;
      if (q) {
        const hay = [t.title, t.hookEn, t.conflictNote, ...(t.options || []).map((o) => `${o.label} ${o.zh}`)].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function topicTemplates(topic) {
    return window.studioWorkflow.previewTemplates(topic, state.templates, state.layouts, state.filterPlatform);
  }

  function unavailableTemplate() {
    showGlobalStatus("没有适配当前玩法、平台和卡片数的可用模板，请调整选题或在视频模板页启用对应模板。", true);
  }

  function renderTopicsList() {
    const list = filteredTopics();
    $("#psTopicsCount").textContent = `当前显示 ${list.length} / 共 ${state.topics.length} 道选题 · 勾选后可跨渠道批量创作`;
    const container = $("#psTopicsList");
    if (!list.length) {
      container.innerHTML = `<div class="ps-subtle-line" style="padding:28px;text-align:center;grid-column:1/-1">暂无匹配选题，可切换筛选条件或点击右上角「✨ AI 批量出题」/「＋ 新增选题」。</div>`;
      return;
    }
    const sourceLabels = { seed: "内置精选", ai: "AI 生成", manual: "手动录入", benchmark: "对标提取" };
    const statusLabels = { ready: "可生产", draft: "待审核", archived: "已归档" };

    container.innerHTML = list.map((topic) => {
      const selected = topic.id === state.selectedTopicId;
      const thumbs = (topic.options || []).slice(0, 6).map((opt) => `
        <div class="ps-mini-card" title="${esc(opt.label)} · ${esc(opt.reveal || "")}">
          <img src="${esc(opt.imageUrl)}" alt="${esc(opt.label)}" loading="lazy">
          <span>${esc(opt.label)}</span>
        </div>
      `).join("");
      const platformBadges = (topic.platforms || []).map((p) => `
        <span class="ps-badge ${p.startsWith("youtube") ? "is-yt" : "is-tk"}">${esc(labelOf(state.platforms, p))}</span>
      `).join("");
      return `
        <article class="ps-topic-card${selected ? " is-selected" : ""}" data-topic-id="${esc(topic.id)}">
          <div class="ps-topic-top">
            ${workflow.checkbox(topic)}
            <div class="ps-topic-titles">
              <strong>${esc(topic.title)}</strong>
              <span class="ps-topic-hook">“${esc(topic.hookEn)}”</span>
              ${topic.conflictNote ? `<span class="ps-topic-conflict">${esc(topic.conflictNote)}</span>` : ""}
            </div>
            <div class="ps-topic-badges">
              <span class="ps-badge is-cat">${esc(labelOf(state.categories, topic.category))}</span>
              <span class="ps-badge is-gp">${esc(labelOf(state.gameplays, topic.gameplay))}</span>
              ${topic.source === "ai" ? `<span class="ps-badge is-ai">✨ AI 生成</span>` : `<span class="ps-badge">${esc(sourceLabels[topic.source] || topic.source)}</span>`}
            </div>
          </div>
          <div class="ps-topic-thumbs">${thumbs}</div>
          ${workflow.identity(topic)}
          <div class="ps-topic-foot">
            <div class="ps-topic-badges">
              ${platformBadges}
              <span class="ps-badge is-${esc(topic.status)}">${esc(statusLabels[topic.status] || topic.status)}</span>
              <span class="ps-badge">${(topic.options || []).length} 张卡片</span>
            </div>
            <div class="ps-row-actions">
              <button type="button" class="is-play" data-act="create" data-id="${esc(topic.id)}" ${topic.status==="ready"?"":"disabled"}>生成版本</button>
              <button type="button" data-act="preview" data-id="${esc(topic.id)}">试播</button>
              <button type="button" class="is-render" data-act="render" data-id="${esc(topic.id)}" ${topic.status==="ready"?"":"disabled"}>直接出片</button>
              <button type="button" data-act="edit" data-id="${esc(topic.id)}">编辑</button>
              <button type="button" data-act="dup" data-id="${esc(topic.id)}">复制</button>
              <button type="button" class="is-danger" data-act="del" data-id="${esc(topic.id)}">删除</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    $$("button[data-act]", container).forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        if (act === "create") return workflow.create([id]);
        if (act === "preview") {
          const topic = state.topics.find((t) => t.id === id);
          const recommended = topicTemplates(topic)[0];
          if (!recommended) return unavailableTemplate();
          state.selectedTopicId = id;
          state.selectedTemplateId = recommended.id;
          state.coverMode = false;
          renderTopicsList();
          openTheaterModal();
          return;
        }
        if (act === "render") {
          const topic = state.topics.find((t) => t.id === id);
          return openRenderDialog(id);
        }
        if (act === "edit") return openTopicDialog(state.topics.find((t) => t.id === id));
        if (act === "dup") return duplicateTopic(id);
        if (act === "del") return deleteTopic(id);
      });
    });
  }

  function theaterChoices() {
    if (state.versionStory) return [];
    if (state.tab === "templates") return state.templates;
    return topicTemplates(getSelectedTopic());
  }

  function setTemplatePicker(open) {
    const toggle = $("#psTheaterSwitch");
    const strip = $("#psTheaterTplStrip");
    const others = theaterChoices().filter(t => t.id !== state.selectedTemplateId);
    const expanded = open && others.length > 0;
    toggle.hidden = !others.length;
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? "收起模板" : "更换模板";
    strip.hidden = !expanded;
    strip.replaceChildren();
    if (!expanded) return;
    for (const tpl of others) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.theaterTpl = tpl.id;
      button.textContent = previewTemplateLabel(tpl);
      button.onclick = () => {
        state.coverMode = false;
        state.selectedTemplateId = tpl.id;
        if (state.tab === "templates") syncTunerFromTemplate(tpl);
        setTemplatePicker(false);
        toggle.focus({preventScroll:true});
        refreshLivePreview(true);
      };
      strip.append(button);
    }
  }

  function previewTemplateLabel(tpl) {
    const name = tpl.name.includes(tpl.ratio) ? tpl.name : tpl.name + "（" + tpl.ratio + "）";
    return !state.versionStory && state.tab === "topics" && tpl.layout === "versus_duel" && getSelectedTopic()?.options.length > 2
      ? name + " · 取前 2 张" : name;
  }

  function theaterSubtitle(tpl) {
    if (!tpl) return "";
    const recommended = state.tab === "topics" && !state.versionStory &&
      topicTemplates(getSelectedTopic())[0]?.id === tpl.id;
    return `${recommended ? "推荐模板" : "当前模板"} · ${previewTemplateLabel(tpl)}`;
  }

  function renderTemplateGrid() {
    const list = state.templates.filter((t) => {
      if (state.tplRatioFilter !== "all" && t.ratio !== state.tplRatioFilter) return false;
      const origin = t.config?.interactionOrigin || "native";
      if (state.tplOriginFilter !== "all" && origin !== state.tplOriginFilter) return false;
      return true;
    });
    const grid = $("#psTemplateGrid");
    const goalShortMap = Object.fromEntries(state.monetizationGoals.map((g) => [g.id, g.shortLabel]));
    grid.innerHTML = list.map((tpl) => {
      const theme = state.themes.find((th) => th.id === tpl.theme) || state.themes[0];
      const layoutLabel = labelOf(state.layouts, tpl.layout);
      const origin = tpl.config?.interactionOrigin || "native";
      const goal = tpl.config?.monetizationGoal || "growth";
      const isSelected = tpl.id === state.selectedTemplateId;
      return `
        <article class="ps-tpl-card${isSelected ? " is-selected" : ""}" data-tpl-id="${esc(tpl.id)}">
          <div class="ps-tpl-card-top">
            <div style="display:flex;gap:10px;align-items:flex-start;min-width:0">
              <div class="ps-tpl-swatch" style="background:${esc(theme?.bg || "#eee")};color:${esc(theme?.accent || "#333")}">${esc(tpl.ratio)}</div>
              <div style="min-width:0">
                <h3>${esc(tpl.name)}</h3>
                <div class="ps-tpl-meta" style="margin-top:4px">
                  <span class="ps-badge ${origin === "website" ? "is-website" : "is-native"}">${origin === "website" ? "网站同款交互" : "平台原生"}</span>
                  <span class="ps-badge is-goal-${esc(goal)}">${esc(goalShortMap[goal] || goal)}</span>
                  <span class="ps-badge is-cat">${esc(layoutLabel.split("·")[0].trim())}</span>
                </div>
              </div>
            </div>
          </div>
          <p>${esc(tpl.description || "可自由绑定任意心理学选题并实时调参预览。")}</p>
          <div class="ps-tpl-foot">
            <span class="ps-badge">钩子 ${tpl.config.hookSec}s · 倒计时 ${tpl.config.countdownSec}s</span>
            <div class="ps-row-actions">
              <button type="button" class="is-play" data-tpl-act="use" data-id="${esc(tpl.id)}">▶ 调参试播</button>
              <button type="button" class="is-render" data-tpl-act="render" data-id="${esc(tpl.id)}">🎬 渲染</button>
              <button type="button" data-tpl-act="dup" data-id="${esc(tpl.id)}">复制</button>
              ${tpl.isBuiltin ? "" : `<button type="button" class="is-danger" data-tpl-act="del" data-id="${esc(tpl.id)}">删除</button>`}
            </div>
          </div>
        </article>
      `;
    }).join("");

    $$(".ps-tpl-card", grid).forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        selectTemplate(card.dataset.tplId, false);
      });
    });
    $$("button[data-tpl-act]", grid).forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        if (btn.dataset.tplAct === "use") selectTemplate(id, true);
        if (btn.dataset.tplAct === "render") openRenderDialog(state.selectedTopicId || state.topics[0]?.id, id);
        if (btn.dataset.tplAct === "dup") duplicateTemplate(id);
        if (btn.dataset.tplAct === "del") deleteTemplate(id);
      });
    });
  }

  function renderStudioTopicSelect() {
    const sel = $("#psStudioTopicSelect");
    if (!sel) return;
    sel.innerHTML = state.topics.map((t) => `
      <option value="${esc(t.id)}"${t.id === state.selectedTopicId ? " selected" : ""}>
        [${esc(labelOf(state.categories, t.category))}] ${esc(t.title)} (${(t.options || []).length}卡)
      </option>
    `).join("");
  }

  function syncTunerFromTemplate(tpl) {
    if (!tpl) return;
    state.draftTemplate = JSON.parse(JSON.stringify(tpl));
    $("#psTunerHeading").textContent = `调优：${tpl.name}`;
    $("#psTunerSub").textContent = tpl.isBuiltin
      ? "这是内置基础模板：直接改参数可保存覆盖，或点「另存为新模板」保留原版。"
      : "自定义模板：修改任意参数后右侧实时刷新，满意后点保存。";
    $("#psTplName").value = tpl.name || "";
    $("#psTplDesc").value = tpl.description || "";
    $("#psTplLayout").value = tpl.layout || "grid_elimination";
    $("#psTplPlatform").value = tpl.platform || "tiktok";
    $("#psTplRatio").value = tpl.ratio || "9:16";

    const cfg = tpl.config || {};
    if ($("#psCfgOrigin")) $("#psCfgOrigin").value = cfg.interactionOrigin || "native";
    if ($("#psCfgGoal")) $("#psCfgGoal").value = cfg.monetizationGoal || "growth";
    $("#psCfgBadge").value = cfg.badgeText || "";
    $("#psCfgStamp").value = cfg.stampText || "";
    $("#psCfgFont").value = cfg.fontStyle || "editorial";
    $("#psCfgHookSec").value = String(cfg.hookSec ?? 2.2);
    $("#psCfgCountdownSec").value = String(cfg.countdownSec ?? 3.5);
    $("#psCfgRevealSec").value = String(cfg.revealSec ?? 3.2);
    $("#psCfgCtaSec").value = String(cfg.ctaSec ?? 2.8);
    $("#psCfgRadius").value = String(cfg.cardRadius ?? 16);
    $("#psCfgRadiusVal").textContent = String(cfg.cardRadius ?? 16);
    $("#psCfgProgress").checked = cfg.showProgressBar !== false;
    $("#psCfgSound").checked = cfg.showTickSound !== false;
    $("#psCfgCtaOverride").value = cfg.ctaOverride || "";

    renderThemeSwatches(tpl.theme);
    $("#psMultiTopicWrap").hidden = !["yt_linen_quiz", "yt_score_quiz", "yt_this_or_that"].includes(tpl.layout);
    $("#psTunerStatus").textContent = "";
  }

  function renderThemeSwatches(activeThemeId) {
    $("#psThemeSwatches").innerHTML = state.themes.map((th) => `
      <button type="button" class="ps-theme-btn" data-theme-pick="${esc(th.id)}" aria-pressed="${th.id === activeThemeId}">
        <span class="ps-theme-dot" style="background:${esc(th.bg)}"><i style="background:${esc(th.accent)}"></i></span>
        <span>${esc(th.label)}</span>
      </button>
    `).join("");
    $$("#psThemeSwatches button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.draftTemplate) return;
        state.draftTemplate.theme = btn.dataset.themePick;
        renderThemeSwatches(state.draftTemplate.theme);
        refreshLivePreview(false);
      });
    });
  }

  function readTunerIntoDraft() {
    if (!state.draftTemplate) return null;
    const d = state.draftTemplate;
    d.name = $("#psTplName").value.trim() || d.name;
    d.description = $("#psTplDesc").value.trim();
    d.layout = $("#psTplLayout").value;
    d.platform = $("#psTplPlatform").value;
    d.ratio = $("#psTplRatio").value;
    d.config = {
      interactionOrigin: $("#psCfgOrigin")?.value || d.config?.interactionOrigin || "native",
      monetizationGoal: $("#psCfgGoal")?.value || d.config?.monetizationGoal || "growth",
      badgeText: $("#psCfgBadge").value.trim() || "PSYCHOLOGY",
      stampText: $("#psCfgStamp").value.trim() || "CUT",
      fontStyle: $("#psCfgFont").value,
      hookSec: Number($("#psCfgHookSec").value) || 2.2,
      countdownSec: Number($("#psCfgCountdownSec").value) || 3.5,
      revealSec: Number($("#psCfgRevealSec").value) || 3.2,
      ctaSec: Number($("#psCfgCtaSec").value) || 2.8,
      cardRadius: Number($("#psCfgRadius").value) || 16,
      showProgressBar: $("#psCfgProgress").checked,
      showTickSound: $("#psCfgSound").checked,
      ctaOverride: $("#psCfgCtaOverride").value.trim(),
    };
    $("#psCfgRadiusVal").textContent = String(d.config.cardRadius);
    $("#psMultiTopicWrap").hidden = !["yt_linen_quiz", "yt_score_quiz", "yt_this_or_that"].includes(d.layout);
    return d;
  }

  function refreshLivePreview(autoplay = false) {
    state.lastBeatKey = "";
    state.lastCountdownInt = -1;
    renderStoryboards();
    if (autoplay) {
      seekTo(0, true);
    } else {
      const { sb } = currentStoryboard();
      if (state.currentTime > sb.totalSec) state.currentTime = 0;
      syncPlayerFrame(true);
    }
  }

  function selectTopic(id, autoplay = false) {
    state.selectedTopicId = id;
    renderTopicsList();
    renderStudioTopicSelect();
    refreshLivePreview(autoplay);
  }

  function selectTemplate(id, autoplay = false) {
    state.selectedTemplateId = id;
    const tpl = state.templates.find((t) => t.id === id);
    if (tpl) syncTunerFromTemplate(tpl);
    renderTemplateGrid();
    refreshLivePreview(autoplay);
  }

  function applyRouteMode(nextTab) {
    state.tab = nextTab === "templates" ? "templates" : "topics";
    state.playing = false;
    stopRaf();
    syncPlayButtons();

    const isTemplates = state.tab === "templates";
    document.title = isTemplates ? "视频模板 · 心理学中心" : "选题库 · 心理学中心";
    $("#psPageTitle").textContent = isTemplates ? "视频模板" : "心理学选题库";
    $("#psPageLead").textContent = isTemplates
      ? "调试画面、玩法和节奏。版本创建时保存模板快照，后续改动不影响已有草稿。"
      : "选题保留核心问题和备选卡片。为不同渠道创建版本，分别换图、改脚本和出片。";

    $("#psTopicsActions").hidden = isTemplates;
    $("#psTemplatesActions").hidden = !isTemplates;
    $("#psTopicsKpis").hidden = isTemplates;
    $("#psTemplatesKpis").hidden = !isTemplates;
    $("#psTopicsPanel").hidden = isTemplates;
    $("#psTemplatesPanel").hidden = !isTemplates;

    const targetPath = isTemplates ? "/psychology-studio-templates" : "/psychology-studio";
    $$(".side-tabs a").forEach((a) => {
      const href = a.getAttribute("href");
      if (href === "/psychology-studio" || href === "/psychology-studio-templates") {
        a.classList.toggle("is-active", href === targetPath);
      }
    });

    if (isTemplates) {
      state.activePlayerMountId = "psStudioPlayerMount";
      const tpl = state.templates.find((t) => t.id === state.selectedTemplateId) || state.templates[0];
      if (tpl) syncTunerFromTemplate(tpl);
      renderTemplateGrid();
      renderStudioTopicSelect();
      state.currentTime = 0;
      refreshLivePreview(false);
    } else {
      state.activePlayerMountId = "";
      state.draftTemplate = null;
      renderTopicsList();
    }
  }

  // ==================== TOPIC CRUD & EDITOR MODAL ====================
  function openTopicDialog(topic = null) {
    const dlg = $("#psTopicDialog");
    $("#psTopicDialogTitle").textContent = topic ? "编辑心理学选题" : "新增心理学选题";
    $("#psTopicId").value = topic?.id || "";
    $("#psTopicTitle").value = topic?.title || "";
    $("#psTopicHookEn").value = topic?.hookEn || "";
    $("#psTopicCategory").value = topic?.category || "love";
    $("#psTopicGameplay").value = topic?.gameplay || "elimination";
    $("#psTopicStatus").value = topic?.status || "ready";
    $("#psTopicConflict").value = topic?.conflictNote || "";
    $("#psTopicCtaEn").value = topic?.ctaEn || "Which ONE survived for you? Comment below 👇";
    $("#psTopicFormError").hidden = true;

    const selectedPlatforms = new Set(topic?.platforms || ["tiktok", "youtube_shorts", "youtube_long"]);
    $("#psTopicPlatforms").innerHTML = state.platforms.map((p) => `
      <label class="ps-check">
        <input type="checkbox" value="${esc(p.id)}"${selectedPlatforms.has(p.id) ? " checked" : ""}> ${esc(p.label)}
      </label>
    `).join("");

    const defaultOpts = topic?.options?.length
      ? topic.options
      : [
          { label: "Loyalty", sub: "Never wavers", zh: "绝对忠诚", imageUrl: state.cardLibrary[0]?.url || "", reveal: "You crave deep safety over short sparks." },
          { label: "Chemistry", sub: "Electric spark", zh: "强烈心动", imageUrl: state.cardLibrary[1]?.url || "", reveal: "A flat relationship slowly drains your soul." },
          { label: "Peace", sub: "Zero drama", zh: "情绪稳定", imageUrl: state.cardLibrary[7]?.url || "", reveal: "Calm feels like the ultimate luxury to you." },
          { label: "Freedom", sub: "Room to breathe", zh: "边界自由", imageUrl: state.cardLibrary[3]?.url || "", reveal: "You love deeply only when you never feel caged." },
        ];
    renderOptionsEditor(defaultOpts);
    dlg.showModal();
  }

  function renderOptionsEditor(options) {
    const container = $("#psOptionsEditor");
    container.innerHTML = options.map((opt, idx) => `
      <div class="ps-opt-row" data-opt-idx="${idx}">
        <img class="ps-opt-thumb" src="${esc(opt.imageUrl || state.cardLibrary[idx % Math.max(1, state.cardLibrary.length)]?.url || "")}" alt="">
        <div class="ps-opt-fields">
          <div class="ps-opt-fields-top">
            <input type="text" data-k="label" value="${esc(opt.label || "")}" placeholder="英文短标题 * (如 Loyalty)" maxlength="48" required>
            <input type="text" data-k="sub" value="${esc(opt.sub || "")}" placeholder="英文副标 (如 Never wavers)" maxlength="64">
            <input type="text" data-k="zh" value="${esc(opt.zh || "")}" placeholder="中文简称" maxlength="40">
          </div>
          <div class="ps-opt-fields-bot">
            <input type="text" data-k="reveal" value="${esc(opt.reveal || "")}" placeholder="英文心理揭晓 / 解读句" maxlength="260">
            <input type="url" data-k="imageUrl" value="${esc(opt.imageUrl || "")}" placeholder="https://... 图片地址" maxlength="600">
          </div>
        </div>
        <div class="ps-opt-btns">
          <button type="button" data-pick-img="${idx}">🖼 选图库</button>
          <button type="button" data-del-opt="${idx}">移除</button>
        </div>
      </div>
    `).join("");

    $$("[data-k='imageUrl']", container).forEach((input) => {
      input.addEventListener("input", () => {
        const row = input.closest(".ps-opt-row");
        const img = $(".ps-opt-thumb", row);
        if (img && input.value.trim()) img.src = input.value.trim();
      });
    });
    $$("[data-pick-img]", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pickerRowIndex = Number(btn.dataset.pickImg);
        $("#psCardPickerDialog").showModal();
      });
    });
    $$("[data-del-opt]", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        const cur = collectOptionsFromEditor();
        if (cur.length <= 2) return;
        cur.splice(Number(btn.dataset.delOpt), 1);
        renderOptionsEditor(cur);
      });
    });
  }

  function collectOptionsFromEditor() {
    return $$("#psOptionsEditor .ps-opt-row").map((row) => ({
      label: $("[data-k='label']", row).value.trim(),
      sub: $("[data-k='sub']", row).value.trim(),
      zh: $("[data-k='zh']", row).value.trim(),
      reveal: $("[data-k='reveal']", row).value.trim(),
      imageUrl: $("[data-k='imageUrl']", row).value.trim(),
    }));
  }

  async function saveTopicForm(e) {
    e.preventDefault();
    const errEl = $("#psTopicFormError");
    errEl.hidden = true;
    const btn = $("#psSaveTopicBtn");
    btn.disabled = true;
    try {
      const id = $("#psTopicId").value.trim();
      const platforms = $$("#psTopicPlatforms input:checked").map((el) => el.value);
      const payload = {
        title: $("#psTopicTitle").value.trim(),
        hookEn: $("#psTopicHookEn").value.trim(),
        category: $("#psTopicCategory").value,
        gameplay: $("#psTopicGameplay").value,
        status: $("#psTopicStatus").value,
        conflictNote: $("#psTopicConflict").value.trim(),
        ctaEn: $("#psTopicCtaEn").value.trim(),
        platforms,
        options: collectOptionsFromEditor(),
      };
      const res = id
        ? await apiFetch(`/topics/${encodeURIComponent(id)}`, { method: "PATCH", body: payload })
        : await apiFetch("/topics", { method: "POST", body: payload });
      if (id) {
        const idx = state.topics.findIndex((t) => t.id === id);
        if (idx >= 0) state.topics[idx] = res.topic;
      } else {
        state.topics.unshift(res.topic);
      }
      state.selectedTopicId = res.topic.id;
      $("#psTopicDialog").close();
      renderAll();
      showGlobalStatus(id ? `已保存选题「${res.topic.title}」` : `已新增选题「${res.topic.title}」，点击卡片上的「▶ 试播预览」即可随时看效果`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  async function duplicateTopic(id) {
    try {
      const res = await apiFetch(`/topics/${encodeURIComponent(id)}/duplicate`, { method: "POST" });
      state.topics.unshift(res.topic);
      state.selectedTopicId = res.topic.id;
      renderAll();
      refreshLivePreview(false);
      showGlobalStatus(`已复制选题「${res.topic.title}」`);
    } catch (err) {
      showGlobalStatus(err.message, true);
    }
  }

  async function deleteTopic(id) {
    const topic = state.topics.find((t) => t.id === id);
    if (!topic || !confirm(`确认删除选题「${topic.title}」？`)) return;
    try {
      await apiFetch(`/topics/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.topics = state.topics.filter((t) => t.id !== id);
      if (state.selectedTopicId === id) state.selectedTopicId = state.topics[0]?.id || "";
      renderAll();
      refreshLivePreview(false);
      showGlobalStatus("选题已删除");
    } catch (err) {
      showGlobalStatus(err.message, true);
    }
  }

  // ==================== AI GENERATE TOPICS ====================
  function openAiDialog(reference = {}) {
    $("#psAiDirection").value=reference.direction||"";
    $("#refHint").textContent=reference.url||"";
    $("#refHint").hidden=!reference.url;
    $("#psAiError").hidden = true;
    $("#psAiPlatforms").innerHTML = state.platforms.map((p) => `
      <label class="ps-check">
        <input type="checkbox" value="${esc(p.id)}" checked> ${esc(p.label)}
      </label>
    `).join("");
    $("#psAiHint").textContent = state.aiConfigured
      ? "调用一次 AI 生成原创问题、选项和解读，按量计费。入库后待审核，配图可在版本中重做。"
      : "当前环境未配置文案服务，建议在生产环境使用或先用「＋ 新增选题」手动录入。";
    $("#psAiDialog").showModal();
  }

  async function submitAiGenerate(e) {
    e.preventDefault();
    const errEl = $("#psAiError");
    errEl.hidden = true;
    const btn = $("#psAiSubmitBtn");
    btn.disabled = true;
    btn.textContent = "正在生成选题（约 5–12 秒）…";
    try {
      const payload = {
        category: $("#psAiCategory").value,
        gameplay: $("#psAiGameplay").value,
        count: Number($("#psAiCount").value) || 3,
        platforms: $$("#psAiPlatforms input:checked").map((el) => el.value),
        referenceUrl: $("#refHint").textContent,
        direction: $("#psAiDirection").value.trim(),
      };
      const res = await apiFetch("/topics/generate", { method: "POST", body: payload });
      const created = res.topics || [];
      state.topics = [...created, ...state.topics];
      if (created[0]) state.selectedTopicId = created[0].id;
      $("#psAiDialog").close();
      renderAll();
      showGlobalStatus(`✨ AI 已成功生成 ${created.length} 道待审核选题，核对后请在编辑中设为可生产`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "开始生成选题";
    }
  }

  // ==================== TEMPLATE CRUD & TUNER ====================
  let newTplLayoutChoice = "grid_elimination";
  function openNewTemplateDialog() {
    $("#psNewTplError").hidden = true;
    $("#psNewTplName").value = "";
    $("#psNewTplDesc").value = "";
    newTplLayoutChoice = "grid_elimination";
    renderNewTplLayoutCards();
    const meta = state.layouts[0];
    if (meta) {
      $("#psNewTplPlatform").value = meta.defaultPlatform;
      $("#psNewTplRatio").value = meta.defaultRatio;
    }
    $("#psNewTplTheme").value = "warm_linen";
    $("#psNewTplDialog").showModal();
  }

  function renderNewTplLayoutCards() {
    $("#psNewTplLayoutCards").innerHTML = state.layouts.map((l) => `
      <button type="button" class="ps-layout-opt" data-pick-layout="${esc(l.id)}" aria-pressed="${l.id === newTplLayoutChoice}">
        <strong>${esc(l.label)}（${esc(l.defaultRatio)}）</strong>
        <small>${esc(l.summary)}</small>
      </button>
    `).join("");
    $$("#psNewTplLayoutCards button").forEach((btn) => {
      btn.addEventListener("click", () => {
        newTplLayoutChoice = btn.dataset.pickLayout;
        const meta = state.layouts.find((l) => l.id === newTplLayoutChoice);
        if (meta) {
          $("#psNewTplPlatform").value = meta.defaultPlatform;
          $("#psNewTplRatio").value = meta.defaultRatio;
        }
        renderNewTplLayoutCards();
      });
    });
  }

  async function submitNewTemplate(e) {
    e.preventDefault();
    const errEl = $("#psNewTplError");
    errEl.hidden = true;
    const btn = $("#psNewTplSubmitBtn");
    btn.disabled = true;
    try {
      const payload = {
        name: $("#psNewTplName").value.trim(),
        description: $("#psNewTplDesc").value.trim(),
        layout: newTplLayoutChoice,
        platform: $("#psNewTplPlatform").value,
        ratio: $("#psNewTplRatio").value,
        theme: $("#psNewTplTheme").value,
      };
      const res = await apiFetch("/templates", { method: "POST", body: payload });
      state.templates.unshift(res.template);
      state.selectedTemplateId = res.template.id;
      $("#psNewTplDialog").close();
      applyRouteMode("templates");
      renderKpis();
      refreshLivePreview(true);
      showGlobalStatus(`已新建视频模板「${res.template.name}」，可实时微调并试播！`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  async function saveCurrentTemplate(e) {
    e.preventDefault();
    const draft = readTunerIntoDraft();
    if (!draft) return;
    const statusEl = $("#psTunerStatus");
    const btn = $("#psSaveTplBtn");
    btn.disabled = true;
    statusEl.textContent = "正在保存模板…";
    try {
      const res = await apiFetch(`/templates/${encodeURIComponent(draft.id)}`, {
        method: "PATCH",
        body: {
          name: draft.name,
          description: draft.description,
          layout: draft.layout,
          platform: draft.platform,
          ratio: draft.ratio,
          theme: draft.theme,
          config: draft.config,
        },
      });
      const idx = state.templates.findIndex((t) => t.id === draft.id);
      if (idx >= 0) state.templates[idx] = res.template;
      syncTunerFromTemplate(res.template);
      renderTemplateGrid();
      renderKpis();
      statusEl.textContent = `✓ 已保存模板「${res.template.name}」`;
      showGlobalStatus(`模板「${res.template.name}」已保存`);
    } catch (err) {
      statusEl.textContent = `保存失败：${err.message}`;
    } finally {
      btn.disabled = false;
    }
  }

  async function saveAsNewTemplate() {
    const draft = readTunerIntoDraft();
    if (!draft) return;
    const statusEl = $("#psTunerStatus");
    try {
      const res = await apiFetch("/templates", {
        method: "POST",
        body: {
          name: `${draft.name}（新版本）`.slice(0, 72),
          description: draft.description,
          layout: draft.layout,
          platform: draft.platform,
          ratio: draft.ratio,
          theme: draft.theme,
          config: draft.config,
        },
      });
      state.templates.unshift(res.template);
      state.selectedTemplateId = res.template.id;
      syncTunerFromTemplate(res.template);
      renderTemplateGrid();
      renderKpis();
      statusEl.textContent = `✓ 已另存为新模板「${res.template.name}」`;
      showGlobalStatus(`已另存为新模板「${res.template.name}」`);
    } catch (err) {
      statusEl.textContent = `另存失败：${err.message}`;
    }
  }

  async function duplicateTemplate(id) {
    try {
      const res = await apiFetch(`/templates/${encodeURIComponent(id)}/duplicate`, { method: "POST" });
      state.templates.unshift(res.template);
      selectTemplate(res.template.id, false);
      renderKpis();
      showGlobalStatus(`已复制新模板「${res.template.name}」`);
    } catch (err) {
      showGlobalStatus(err.message, true);
    }
  }

  async function deleteTemplate(id) {
    const tpl = state.templates.find((t) => t.id === id);
    if (!tpl || !confirm(`确认删除自定义模板「${tpl.name}」？`)) return;
    try {
      await apiFetch(`/templates/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.templates = state.templates.filter((t) => t.id !== id);
      if (state.selectedTemplateId === id) state.selectedTemplateId = state.templates[0]?.id || "";
      renderAll();
      if (state.tab === "templates" && state.templates[0]) syncTunerFromTemplate(state.templates[0]);
      refreshLivePreview(false);
      showGlobalStatus("模板已删除");
    } catch (err) {
      showGlobalStatus(err.message, true);
    }
  }

  function copyRenderJson() {
    const { tpl, topics, sb } = currentStoryboard();
    const spec = {
      schema: "psychology-studio-render-v1",
      template: tpl,
      topics,
      totalSeconds: sb.totalSec,
      beats: sb.beats.map((b) => ({
        index: b.index,
        label: b.label,
        type: b.type,
        startSec: b.start,
        endSec: b.end,
        summary: b.summary,
      })),
    };
    const jsonText = JSON.stringify(spec, null, 2);
    navigator.clipboard?.writeText(jsonText)
      .then(() => showGlobalStatus("已复制完整 Remotion 渲染配置 JSON 到剪贴板"))
      .catch(() => {
        prompt("请复制以下渲染配置 JSON：", jsonText);
      });
  }

  // ==================== 1-CLICK MP4 RENDER & QUEUE ====================
  function updateRenderQueueBadges() {
    const active = state.renders.filter((r) => ["queued", "running"].includes(r.status)).length;
    const total = state.renders.length;
    const text = active > 0 ? `${active} 运行中` : String(total);
    if ($("#psRenderQueueBadge")) $("#psRenderQueueBadge").textContent = text;
    if ($("#psRenderQueueBadgeTpl")) $("#psRenderQueueBadgeTpl").textContent = text;
  }

  function renderGoalCards() {
    const host = $("#psRenderGoalCards");
    if (!host) return;
    host.innerHTML = state.monetizationGoals.map((g) => `
      <button type="button" class="ps-goal-card" data-pick-goal="${esc(g.id)}" aria-pressed="${g.id === state.renderGoalChoice}">
        <strong>${esc(g.label)}</strong>
        <small>${esc(g.targetSummary)}</small>
      </button>
    `).join("");
    $$("[data-pick-goal]", host).forEach((btn) => {
      btn.addEventListener("click", () => {
        state.renderGoalChoice = btn.dataset.pickGoal;
        renderGoalCards();
        updateRenderEstimate();
      });
    });
  }

  function updateRenderEstimate() {
    const tplId = $("#psRenderTplSelect")?.value;
    const tpl = state.templates.find((t) => t.id === tplId);
    const goal = state.monetizationGoals.find((g) => g.id === state.renderGoalChoice);
    const topic = state.topics.find(t => t.id === $("#psRenderTopicId").value);
    const fixedPair = tpl?.layout === "yt_this_or_that" && topic?.options.length < 4;
    const roundsEl = $("#psRenderRounds");
    roundsEl.disabled = fixedPair;
    if (fixedPair) roundsEl.value = "0";
    const rounds = Number(roundsEl.value) || 0;
    const estEl = $("#psRenderEstLine");
    if (!estEl || !tpl) return;
    const resLabel = tpl.ratio === "16:9" ? "1920×1080 (YouTube 横版)" : "1080×1920 (TikTok/Shorts 竖版)";
    const originLabel = tpl.config?.interactionOrigin === "website" ? "网站同款交互" : "平台原生";
    const durHint = fixedPair ? "按现有卡片生成 " + Math.ceil(topic.options.length / 2) + " 轮"
      : tpl.layout === "vertical_midform_quiz" && !rounds
      ? "自动排满 6 轮 · 约 62–68 秒（稳过 TikTok 61s+ 分成门槛）"
      : rounds
        ? `自定义 ${rounds} 轮渲染`
        : "按模板与变现目标自动配时";
    estEl.textContent = `输出：${resLabel} · ${originLabel} · 入库赛道「${goal?.importSource || "psych-studio"}」 · ${durHint}`;
  }

  function openRenderDialog(topicId, templateId) {
    const topic = state.topics.find((t) => t.id === topicId) || getSelectedTopic();
    const choices = state.tab === "templates" ? state.templates : topicTemplates(topic);
    const tpl = choices.find((t) => t.id === templateId) || choices[0];
    if (!topic || !tpl) return unavailableTemplate();

    $("#psRenderError").hidden = true;
    $("#psRenderTopicId").value = topic.id;
    $("#psRenderTopicTitle").textContent = `${topic.title} — “${topic.hookEn}”`;

    const hList = choices.filter((t) => t.ratio === "16:9");
    const vList = choices.filter((t) => t.ratio !== "16:9");
    $("#psRenderTplSelect").innerHTML =
      `<optgroup label="16:9 横版（YouTube）">${hList.map((t) => `<option value="${esc(t.id)}"${t.id === tpl.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</optgroup>` +
      `<optgroup label="9:16 竖版（TikTok / Shorts）">${vList.map((t) => `<option value="${esc(t.id)}"${t.id === tpl.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</optgroup>`;

    $$("#psRenderTplSelect optgroup:empty").forEach(group => group.remove());
    state.renderGoalChoice = tpl.config?.monetizationGoal || "growth";
    $("#psRenderRounds").value = "0";
    const cta = $("#psRenderCtaInput");
    cta.value = cta.defaultValue = tpl.config?.ctaOverride || "";

    const banner = $("#psRenderWorkerBanner");
    const online = Boolean(state.workerStatus?.online);
    banner.className = `ps-worker-banner ${online ? "is-online" : "is-offline"}`;
    banner.textContent = online
      ? `● 本机渲染工人在线（${state.workerStatus.workerId || "local"}）：提交后立即自动 Remotion 出片并入素材库`
      : "○ 本机渲染工人暂未在线：提交后任务会安全排队，启动本机工人（node scripts/server.js）后自动拉单合成 MP4 并入库";

    renderGoalCards();
    updateRenderEstimate();
    $("#psRenderDialog").showModal();
  }

  async function submitRenderForm(e) {
    e.preventDefault();
    const errEl = $("#psRenderError");
    errEl.hidden = true;
    const btn = $("#psRenderSubmitBtn");
    btn.disabled = true;
    btn.textContent = "正在提交渲染队列…";
    try {
      const payload = {
        topicIds: [$("#psRenderTopicId").value],
        templateId: $("#psRenderTplSelect").value,
        monetizationGoal: state.renderGoalChoice,
        rounds: Number($("#psRenderRounds").value) || 0,
        ctaOverride: $("#psRenderCtaInput").value.trim(),
      };
      const res = await apiFetch("/renders", { method: "POST", body: payload });
      const created = res.renders || [];
      state.renders = [...created, ...state.renders];
      if (res.workerStatus) state.workerStatus = res.workerStatus;
      updateRenderQueueBadges();
      $("#psRenderDialog").close();
      openQueueDialog();
      showGlobalStatus(`🎬 已排队渲染 ${created.length} 条 MP4 成片，完成后自动入库并解锁 TikTok / YouTube 一键发布`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "🎬 立即排队渲染 MP4";
    }
  }

  function renderQueueList() {
    const host = $("#psQueueList");
    if (!host) return;
    const sub = $("#psQueueWorkerSub");
    if (sub) {
      sub.textContent = state.workerStatus?.online
        ? `● 本机渲染工人在线（${state.workerStatus.workerId}）· 完成后自动写入素材库，可直接发 TikTok / TikTok One / YouTube`
        : "○ 工人暂未在线（任务安全排队中；在本机启动工厂工人后自动拉单渲染并回传 R2）";
    }
    if (!state.renders.length) {
      host.innerHTML = `<div class="ps-subtle-line" style="padding:36px;text-align:center">暂无渲染记录。点击任意选题卡片上的「🎬 渲染 MP4」即可一键合成真视频并自动入素材库。</div>`;
      return;
    }
    const statusMap = { queued: "排队等待工人", running: "Remotion 渲染中", done: "已入库可发布", failed: "渲染失败", cancelled: "已取消" };
    const goalMap = Object.fromEntries(state.monetizationGoals.map((g) => [g.id, g.shortLabel]));
    host.innerHTML = state.renders.map((r) => {
      const isDone = r.status === "done" && r.previewUrl;
      const isActive = ["queued", "running"].includes(r.status);
      const timeStr = r.createdAt ? new Date(r.createdAt).toLocaleString("zh-CN", { hour12: false }) : "";
      return `
        <article class="ps-queue-item">
          <div class="ps-queue-preview">
            ${isDone
              ? `<video controls playsinline preload="metadata" src="${esc(r.previewUrl)}"></video>`
              : `<span>${esc(statusMap[r.status] || r.status)}<br>${r.percent}%</span>`}
          </div>
          <div class="ps-queue-info">
            <div class="ps-queue-top">
              <strong title="${esc(r.title)}">${esc(r.title)}</strong>
              <span class="ps-badge is-${r.status === "done" ? "ready" : r.status === "failed" ? "draft" : "cat"}">${esc(statusMap[r.status] || r.status)}</span>
            </div>
            <div class="ps-queue-meta">
              <span class="ps-badge">${esc(r.ratio)} · ${r.width}×${r.height}</span>
              <span class="ps-badge">${Number(r.durationSec || 0).toFixed(1)}s</span>
              <span class="ps-badge is-goal-${esc(r.monetizationGoal)}">${esc(goalMap[r.monetizationGoal] || r.monetizationGoal)}</span>
              <span class="ps-badge ${r.interactionOrigin === "website" ? "is-website" : "is-native"}">${r.interactionOrigin === "website" ? "网站同款交互" : "平台原生"}</span>
              <span class="ps-subtle-line">${esc(timeStr)}</span>
            </div>
            ${isActive ? `<div class="ps-queue-bar"><i style="width:${Math.max(4, r.percent)}%"></i></div>` : ""}
            <div class="ps-subtle-line">${esc(r.error || r.message || "")}</div>
            <div class="ps-queue-actions">
              ${isDone && r.publishLinks ? `
                <a class="is-primary" href="${esc(r.publishLinks.tiktokNormal)}">发 TikTok →</a>
                <a class="is-one" href="${esc(r.publishLinks.tiktokOne)}">TikTok One 锚点 →</a>
                <a class="is-yt" href="${esc(r.publishLinks.youtube)}">发 YouTube →</a>
                <a href="${esc(r.publishLinks.materialLibrary)}">查看素材库</a>
              ` : ""}
              ${isActive ? `<button type="button" data-cancel-render="${esc(r.id)}">取消任务</button>` : ""}
            </div>
          </div>
        </article>
      `;
    }).join("");

    $$("[data-cancel-render]", host).forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await apiFetch(`/renders/${encodeURIComponent(btn.dataset.cancelRender)}/cancel`, { method: "POST" });
          await refreshRenders();
          showGlobalStatus("已取消渲染任务");
        } catch (err) {
          showGlobalStatus(err.message, true);
        }
      });
    });
  }

  async function refreshRenders() {
    try {
      const data = await apiFetch("/renders");
      state.renders = data.renders || [];
      state.workerStatus = data.workerStatus || null;
      updateRenderQueueBadges();
      renderQueueList();
    } catch {}
  }

  function openQueueDialog() {
    renderQueueList();
    $("#psQueueDialog").showModal();
    refreshRenders();
    clearInterval(state.queuePollTimer);
    state.queuePollTimer = setInterval(() => {
      if (!$("#psQueueDialog")?.open) {
        clearInterval(state.queuePollTimer);
        return;
      }
      if (state.renders.some((r) => ["queued", "running"].includes(r.status))) {
        refreshRenders();
      }
    }, 4000);
  }

  // ==================== ON-DEMAND PREVIEW THEATER ====================
  function openTheaterModal() {
    const dlg = $("#psTheaterDialog");
    const { tpl, topics } = currentStoryboard();
    const isFromTopics = state.tab === "topics";
    $("#psTheaterTitle").textContent = topics[0] ? `试播预览：${topics[0].title}` : "大屏模板预览";
    $("#psTheaterSub").textContent = theaterSubtitle(tpl);
    const editLink = $("#psTheaterEditTplLink");
    if (editLink) editLink.hidden = !isFromTopics || !!state.versionStory;
    $("#psTheaterRenderBtn").hidden=!!state.versionStory;
    setTemplatePicker(false);
    $(".ps-theater-body", dlg).scrollTop = 0;
    state.activePlayerMountId = "psTheaterPlayerMount";
    renderStoryboards();
    dlg.showModal();
    seekTo(0, true);
  }

  // ==================== INIT & BOOTSTRAP ====================
  function populateSelect(el, items, includeAll = null) {
    if (!el) return;
    el.innerHTML = (includeAll ? `<option value="all">${esc(includeAll)}</option>` : "") +
      items.map((item) => `<option value="${esc(item.id)}">${esc(item.label)}</option>`).join("");
  }

  function renderCardPickerGrid() {
    $("#psCardPickerGrid").innerHTML = state.cardLibrary.map((card) => `
      <button type="button" class="ps-pick-card-btn" data-card-url="${esc(card.url)}">
        <img src="${esc(card.url)}" alt="${esc(card.label)}" loading="lazy">
        <span>${esc(card.label)}</span>
      </button>
    `).join("");
    $$("#psCardPickerGrid button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = $(`#psOptionsEditor .ps-opt-row[data-opt-idx="${state.pickerRowIndex}"]`);
        if (row) {
          const urlInput = $("[data-k='imageUrl']", row);
          const thumb = $(".ps-opt-thumb", row);
          urlInput.value = btn.dataset.cardUrl;
          thumb.src = btn.dataset.cardUrl;
        }
        $("#psCardPickerDialog").close();
      });
    });
  }

  function renderAll() {
    workflow.syncMulti();
    renderKpis();
    renderCategoryPills();
    renderTopicsList();
    renderTemplateGrid();
    renderStudioTopicSelect();
    if (state.activePlayerMountId) renderStoryboards();
  }

  async function loadBootstrap() {
    try {
      const data = await apiFetch("/bootstrap");
      state.topics = data.topics || [];
      state.templates = data.templates || [];
      state.renders = data.renders || [];
      state.workerStatus = data.workerStatus || null;
      state.categories = data.categories || [];
      state.gameplays = data.gameplays || [];
      state.platforms = data.platforms || [];
      state.layouts = data.layouts || [];
      state.themes = data.themes || [];
      state.monetizationGoals = data.monetizationGoals || [];
      state.interactionOrigins = data.interactionOrigins || [];
      state.cardLibrary = data.cardLibrary || [];
      state.aiConfigured = Boolean(data.aiConfigured);
      updateRenderQueueBadges();

      populateSelect($("#psFilterGameplay"), state.gameplays, "全部玩法");
      populateSelect($("#psFilterPlatform"), state.platforms, "全部平台");
      populateSelect($("#psTopicCategory"), state.categories);
      populateSelect($("#psTopicGameplay"), state.gameplays);
      populateSelect($("#psAiCategory"), state.categories);
      populateSelect($("#psAiGameplay"), state.gameplays);
      populateSelect($("#psTplLayout"), state.layouts);
      populateSelect($("#psTplPlatform"), state.platforms);
      populateSelect($("#psNewTplPlatform"), state.platforms);
      populateSelect($("#psNewTplTheme"), state.themes);
      renderCardPickerGrid();

      if (!state.selectedTopicId || !state.topics.some((t) => t.id === state.selectedTopicId)) {
        state.selectedTopicId = state.topics[0]?.id || "";
      }
      if (!state.selectedTemplateId || !state.templates.some((t) => t.id === state.selectedTemplateId)) {
        state.selectedTemplateId = state.templates[0]?.id || "";
      }

      await workflow.load();
      renderAll();
      applyRouteMode(state.tab);
      await workflow.show();
    } catch (err) {
      showGlobalStatus(`加载失败：${err.message}`, true);
    }
  }

  function bindEvents() {
    $("#psOpenNewTopicBtn")?.addEventListener("click", () => openTopicDialog(null));
    $("#psOpenAiBtn")?.addEventListener("click", openAiDialog);
    $("#psOpenNewTplBtn")?.addEventListener("click", openNewTemplateDialog);
    $("#psOpenQueueBtn")?.addEventListener("click", openQueueDialog);
    $("#psOpenQueueBtnTpl")?.addEventListener("click", openQueueDialog);
    $("#psQueueRefreshBtn")?.addEventListener("click", refreshRenders);
    $("#psTheaterSwitch").addEventListener("click", () => {
      setTemplatePicker($("#psTheaterTplStrip").hidden);
      $(".ps-theater-body", $("#psTheaterDialog")).scrollTop = 0;
    });
    $("#psTheaterRenderBtn")?.addEventListener("click", () => {
      const { tpl, topics } = currentStoryboard();
      $("#psTheaterDialog").close();
      openRenderDialog(topics[0]?.id, tpl?.id);
    });
    $("#psTunerRenderBtn")?.addEventListener("click", () => {
      const draft = readTunerIntoDraft();
      openRenderDialog(state.selectedTopicId, draft?.id || state.selectedTemplateId);
    });
    $("#psRenderForm")?.addEventListener("submit", submitRenderForm);
    $("#psRenderTplSelect")?.addEventListener("change", () => {
      const tpl = state.templates.find((t) => t.id === $("#psRenderTplSelect").value);
      const cta = $("#psRenderCtaInput");
      const keepEdited = cta.value !== cta.defaultValue;
      cta.defaultValue = tpl?.config?.ctaOverride || "";
      if (!keepEdited) cta.value = cta.defaultValue;
      if (tpl?.config?.monetizationGoal) {
        state.renderGoalChoice = tpl.config.monetizationGoal;
        renderGoalCards();
      }
      updateRenderEstimate();
    });
    $("#psRenderRounds")?.addEventListener("change", updateRenderEstimate);
    $("#psRefreshBtn")?.addEventListener("click", loadBootstrap);
    $("#psStudioTheaterBtn")?.addEventListener("click", openTheaterModal);

    $("#psFilterGameplay").addEventListener("change", (e) => { state.filterGameplay = e.target.value; renderTopicsList(); });
    $("#psFilterPlatform").addEventListener("change", (e) => { state.filterPlatform = e.target.value; renderTopicsList(); });
    $("#psFilterStatus").addEventListener("change", (e) => { state.filterStatus = e.target.value; renderTopicsList(); });
    $("#psFilterSearch").addEventListener("input", (e) => { state.filterSearch = e.target.value; renderTopicsList(); });

    $$("#psTplPlatformFilter button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tplRatioFilter = btn.dataset.tplPf;
        $$("#psTplPlatformFilter button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        renderTemplateGrid();
      });
    });
    $$("#psTplOriginFilter button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tplOriginFilter = btn.dataset.tplOrigin;
        $$("#psTplOriginFilter button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        renderTemplateGrid();
      });
    });

    $("#psStudioTopicSelect").addEventListener("change", (e) => {
      state.selectedTopicId = e.target.value;
      refreshLivePreview(false);
    });

    $$("#psMultiTopicWrap button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.multiTopicCount = Number(btn.dataset.multi) || 1;
        $$("#psMultiTopicWrap button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        refreshLivePreview(false);
      });
    });

    // Live template parameter tuning
    $("#psTunerForm").addEventListener("input", () => {
      readTunerIntoDraft();
      refreshLivePreview(false);
    });
    $("#psTplLayout").addEventListener("change", () => {
      const meta = state.layouts.find((l) => l.id === $("#psTplLayout").value);
      if (meta) {
        $("#psTplRatio").value = meta.defaultRatio;
        $("#psTplPlatform").value = meta.defaultPlatform;
        if ($("#psCfgOrigin") && meta.interactionOrigin) $("#psCfgOrigin").value = meta.interactionOrigin;
        if ($("#psCfgGoal") && meta.defaultMonetizationGoal) $("#psCfgGoal").value = meta.defaultMonetizationGoal;
      }
      readTunerIntoDraft();
      refreshLivePreview(false);
    });
    $("#psTunerForm").addEventListener("submit", saveCurrentTemplate);
    $("#psSaveAsNewTplBtn").addEventListener("click", saveAsNewTemplate);
    $("#psCopyRenderJsonBtn").addEventListener("click", copyRenderJson);

    // Topic editor modal
    $("#psTopicForm").addEventListener("submit", saveTopicForm);
    $("#psAddOptionBtn").addEventListener("click", () => {
      const cur = collectOptionsFromEditor();
      if (cur.length >= 10) return;
      const card = state.cardLibrary[cur.length % Math.max(1, state.cardLibrary.length)];
      cur.push({ label: "", sub: "", zh: "", imageUrl: card?.url || "", reveal: "" });
      renderOptionsEditor(cur);
    });

    // AI & New Template forms
    $("#psAiForm").addEventListener("submit", submitAiGenerate);
    $("#psNewTplForm").addEventListener("submit", submitNewTemplate);

    // Dialog close buttons & theater restore
    $$("dialog [data-close]").forEach((btn) => {
      btn.addEventListener("click", () => btn.closest("dialog")?.close());
    });
    $("#psTheaterDialog").addEventListener("close", () => {
      setTemplatePicker(false);
      state.versionStory=null;
      state.playing = false;
      stopRaf();
      syncPlayButtons();
      state.activePlayerMountId = state.tab === "templates" ? "psStudioPlayerMount" : "";
      if (state.activePlayerMountId) refreshLivePreview(false);
    });
  }

  bindEvents();
  loadBootstrap();
})();
