// Shared pure ESM storyboard compiler, theme palette, monetization presets & 10-template metadata.
// Used identically by Cloudflare Worker (spec validation), browser live preview, and Remotion MP4 rendering.

export const STUDIO_MONETIZATION_GOALS = Object.freeze([
  {
    id: 'growth',
    label: '起号拉流（评论破千粉）',
    shortLabel: '起号拉流',
    importSource: 'psych-studio-growth',
    targetSummary: '竖版 16–28s / 横版 3–5min · 强争议评论站队，绝不挂外链降权',
    defaultCtaEn: 'Which one did you pick? Drop your honest answer below 👇',
    defaultRoundsVert: 2,
    defaultRoundsHoriz: 3,
  },
  {
    id: 'ad_revenue',
    label: '平台广告分成（TK 61s+ / YT 8min+）',
    shortLabel: '广告分成',
    importSource: 'psych-studio-ad',
    targetSummary: 'TikTok 自动拉满 62s+ 吃中视频 RPM / YouTube 多轮隐藏积分拉停留',
    defaultCtaEn: 'Comment your total score & subscribe for Part 2 ✨',
    defaultRoundsVert: 6,
    defaultRoundsHoriz: 5,
  },
  {
    id: 'site_traffic',
    label: '独立站引流（DeepPersonaAI 变现）',
    shortLabel: '独立站引流',
    importSource: 'psych-studio-site',
    targetSummary: '网站同款交互演前 2 轮抛悬念钩子 + 结尾强导流挂锚点/主页测完整版',
    defaultCtaEn: 'Finish all 10 cards & unlock your full profile → link in bio ✨',
    defaultRoundsVert: 2,
    defaultRoundsHoriz: 3,
  },
]);

export const STUDIO_INTERACTION_ORIGINS = Object.freeze([
  {
    id: 'native',
    label: '平台原生型（不参考网站）',
    shortLabel: '平台原生',
    hint: '专为 TikTok / YouTube 算法点击率、完播率与时长分成设计，零门槛连刷',
  },
  {
    id: 'website',
    label: '网站同款交互（DeepPersonaAI）',
    shortLabel: '网站同款交互',
    hint: '复刻独立站核心玩法（连续淘汰 / 100万预算拍卖 / 依恋触发卡），最适合挂锚点导流付费',
  },
]);

export const STUDIO_THEMES = Object.freeze([
  { id: 'warm_linen', label: '暖纸杂志风', bg: '#F4EDE2', bgAlt: '#E9DFCE', accent: '#B4532A', text: '#241B15', muted: '#7A6759', cardBg: '#FFFDF9' },
  { id: 'dark_gold', label: '黑金悬疑风', bg: '#101218', bgAlt: '#1B2030', accent: '#E5B454', text: '#F8F5EE', muted: '#9FA8BE', cardBg: '#181C26' },
  { id: 'cream_editorial', label: '奶油朱砂风', bg: '#FBF7F0', bgAlt: '#F3E9DA', accent: '#C62828', text: '#1C1917', muted: '#70635B', cardBg: '#FFFFFF' },
  { id: 'midnight_mood', label: '深夜情绪风', bg: '#0D1526', bgAlt: '#172542', accent: '#7DD3FC', text: '#F1F5F9', muted: '#94A3B8', cardBg: '#152038' },
]);

export const STUDIO_LAYOUTS = Object.freeze([
  // ==================== 5 HORIZONTAL YOUTUBE 16:9 TEMPLATES (H01 - H05) ====================
  {
    id: 'yt_score_quiz',
    code: 'H01',
    label: 'H01 · YT 3图隐藏积分连测',
    defaultRatio: '16:9',
    defaultPlatform: 'youtube_long',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'ad_revenue',
    supportedGoals: ['ad_revenue', 'growth'],
    minOptions: 3,
    summary: '对标 50万–110万播爆款：规则卡 → 3张无字竖图+倒计时 → 翻1/2/3隐藏分 → 末尾分段结果 + 6图封面预览',
  },
  {
    id: 'yt_this_or_that',
    code: 'H02',
    label: 'H02 · YT This or That 审美二选一',
    defaultRatio: '16:9',
    defaultPlatform: 'youtube_long',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'growth',
    supportedGoals: ['growth', 'ad_revenue'],
    minOptions: 2,
    summary: '对标 18万播新爆款：左右全幅高清双图 + 居中 OR 徽章 + 0算分轻松连刷，起号极快',
  },
  {
    id: 'yt_linen_quiz',
    code: 'H03',
    label: 'H03 · YT 4~6格多图直觉解读',
    defaultRatio: '16:9',
    defaultPlatform: 'youtube_long',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'ad_revenue',
    supportedGoals: ['ad_revenue', 'growth'],
    minOptions: 4,
    summary: '16:9 暖亚麻同屏展示 4~6 张复古胶囊标签卡 + 倒计时 + 聚光灯逐项深度心理点评',
  },
  {
    id: 'yt_ranked_reveal',
    code: 'H04',
    label: 'H04 · YT 深度榜单/心理拆解',
    defaultRatio: '16:9',
    defaultPlatform: 'youtube_long',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'ad_revenue',
    supportedGoals: ['ad_revenue', 'growth'],
    minOptions: 4,
    summary: '杂志风倒数排名（#04 → #01）左侧高清视觉锚点 + 右侧深度洞察条，高 RPM 职场/性格/红旗盘点主力',
  },
  {
    id: 'yt_card_cut',
    code: 'H05',
    label: 'H05 · YT 沉浸式人生卡牌淘汰',
    defaultRatio: '16:9',
    defaultPlatform: 'youtube_long',
    interactionOrigin: 'website',
    defaultMonetizationGoal: 'site_traffic',
    supportedGoals: ['site_traffic', 'ad_revenue', 'growth'],
    minOptions: 4,
    summary: '横屏复刻 DeepPersonaAI 卡牌台：横向 4–5 张电影感卡牌展开 → 逐张敲章 CUT 淘汰 → 终局保留牌导流完整版',
  },
  // ==================== 5 VERTICAL TIKTOK / SHORTS 9:16 TEMPLATES (V01 - V05) ====================
  {
    id: 'grid_elimination',
    code: 'V01',
    label: 'V01 · 竖版四宫格连续淘汰',
    defaultRatio: '9:16',
    defaultPlatform: 'tiktok',
    interactionOrigin: 'website',
    defaultMonetizationGoal: 'site_traffic',
    supportedGoals: ['site_traffic', 'growth'],
    minOptions: 4,
    summary: 'DeepPersonaAI Love Cut 同款：2×2 满屏卡片 + 3s 倒计时 + 红色 CUT 敲章淘汰 + 新卡入场',
  },
  {
    id: 'versus_duel',
    code: 'V02',
    label: 'V02 · 竖版上下极限二选一',
    defaultRatio: '9:16',
    defaultPlatform: 'tiktok',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'growth',
    supportedGoals: ['growth', 'site_traffic'],
    minOptions: 2,
    summary: '上下双图满屏对撞 + 居中脉冲 VS 徽章 + 扎心反转代价揭晓，15 秒强冲突起号利器',
  },
  {
    id: 'pick_card_reveal',
    code: 'V03',
    label: 'V03 · 竖版四图第一眼潜意识',
    defaultRatio: '9:16',
    defaultPlatform: 'youtube_shorts',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'growth',
    supportedGoals: ['growth', 'site_traffic'],
    minOptions: 4,
    summary: '01–04 编号四图凭直觉秒选 + 3秒心跳倒计时 + 逐张放大扎心解读（强迫暂停/重播拉爆完播率）',
  },
  {
    id: 'vertical_midform_quiz',
    code: 'V04',
    label: 'V04 · 竖版 61s+ 中视频多轮连测',
    defaultRatio: '9:16',
    defaultPlatform: 'tiktok',
    interactionOrigin: 'native',
    defaultMonetizationGoal: 'ad_revenue',
    supportedGoals: ['ad_revenue'],
    minOptions: 3,
    summary: '专为 TikTok Creator Rewards 61s+ 分成设计：顶部 Round 进度 + 每轮 3 卡倒计时翻 1/2/3 隐藏分 + 结尾总分揭晓（自动凑足 62–72 秒）',
  },
  {
    id: 'budget_auction_card',
    code: 'V05',
    label: 'V05 · 竖版 100万预算拍卖/情境卡',
    defaultRatio: '9:16',
    defaultPlatform: 'tiktok',
    interactionOrigin: 'website',
    defaultMonetizationGoal: 'site_traffic',
    supportedGoals: ['site_traffic', 'growth'],
    minOptions: 4,
    summary: '1:1 对齐 DeepPersonaAI 爆款交互：顶部 $1,000,000 实时扣减预算槽 + 标价卡牌逐项勾选与排他锁定 + 强悬念引流完整报告',
  },
]);

export function getGoalMeta(goalId) {
  return STUDIO_MONETIZATION_GOALS.find((g) => g.id === goalId) || STUDIO_MONETIZATION_GOALS[0];
}

export function getLayoutMeta(layoutId) {
  return STUDIO_LAYOUTS.find((l) => l.id === layoutId) || STUDIO_LAYOUTS[0];
}

export function getThemeMeta(themeId) {
  return STUDIO_THEMES.find((t) => t.id === themeId) || STUDIO_THEMES[0];
}

export function padStudioOptions(options, minCount, cardLibrary = []) {
  const list = Array.isArray(options) ? options.map((item) => ({ ...item })) : [];
  while (list.length < minCount) {
    const idx = list.length;
    const fallbackCard = cardLibrary[idx % Math.max(1, cardLibrary.length)];
    list.push({
      label: `Option ${idx + 1}`,
      sub: 'Pick intuitively',
      zh: `选项 ${idx + 1}`,
      imageUrl: fallbackCard?.url || '',
      reveal: 'Every choice exposes what your nervous system protects first.',
      twist: '',
    });
  }
  return list;
}

const SCORE_ROUND_PROMPTS = [
  'Choose your ideal morning aesthetic:',
  'Pick the weekend escape that feels like home:',
  'Which vibe pulls your eyes first?',
  'Choose the energy you secretly crave most:',
  'Which moment makes you feel truly safe?',
  'Pick the room where you can finally exhale:',
];

// Studio variants reuse a single topic's actual cards, so every question
// must apply to those cards, even when they are actions rather than places.
const VARIANT_SCORE_PROMPTS = [
  'Which picture catches your eye first?',
  'Which feels most familiar?',
  'Which would you pick on a good day?',
  'Which would you share with a friend?',
  'Which would stay on your mind?',
  'One last choice. Which feels most like you?',
];

const SCORE_POINT_SETS = [
  [3, 1, 2],
  [2, 3, 1],
  [1, 2, 3],
  [3, 2, 1],
  [2, 1, 3],
  [1, 3, 2],
];

const AUCTION_PRICES = [450000, 400000, 350000, 300000, 250000, 200000];

export function resolveCtaForGoal(tpl, topic, monetizationGoal) {
  const cfg = tpl?.config || {};
  const explicit = String(cfg.ctaOverride || '').trim();
  if (explicit) return explicit;
  const goal = monetizationGoal || cfg.monetizationGoal || getLayoutMeta(tpl?.layout).defaultMonetizationGoal || 'growth';
  if (goal === 'site_traffic') {
    return getGoalMeta('site_traffic').defaultCtaEn;
  }
  if (goal === 'ad_revenue') {
    return topic?.ctaEn && /score|part|sub/i.test(topic.ctaEn)
      ? topic.ctaEn
      : getGoalMeta('ad_revenue').defaultCtaEn;
  }
  if (tpl?.layout === 'versus_duel' && topic?.options?.length > 2) return 'A or B? Tell us why.';
  return String(topic?.ctaEn || '').trim() || getGoalMeta('growth').defaultCtaEn;
}

/**
 * Compiles a deterministic storyboard for any of the 10 layouts + monetization goal.
 * Identical structure is consumed by the live browser player AND Remotion MP4 renderer.
 */
export function buildStudioStoryboard(tpl, topicsList, options = {}) {
  if (!tpl || !Array.isArray(topicsList) || !topicsList.length) {
    return { beats: [], totalSec: 0, monetizationGoal: 'growth' };
  }
  const cfg = tpl.config || {};
  const layoutMeta = getLayoutMeta(tpl.layout);
  const monetizationGoal = options.monetizationGoal || cfg.monetizationGoal || layoutMeta.defaultMonetizationGoal || 'growth';
  const variant = options.variant === true;
  const scorePrompts = variant ? VARIANT_SCORE_PROMPTS : SCORE_ROUND_PROMPTS;
  const previewMode = Boolean(options.previewMode);
  const multiTopicCount = Math.max(1, Number(options.multiTopicCount) || 1);
  const cardLibrary = Array.isArray(options.cardLibrary) ? options.cardLibrary : [];
  const requestedRounds = Number(options.roundsOverride) || 0;

  const hookSec = Number(cfg.hookSec) || 2.2;
  const countdownSec = Number(cfg.countdownSec) || (tpl.ratio === '16:9' ? 5.0 : 3.5);
  const revealSec = Number(cfg.revealSec) || 3.0;
  const ctaSec = Number(cfg.ctaSec) || 3.0;

  const beats = [];
  let cursor = 0;
  const pushBeat = (beat) => {
    const dur = Math.max(0.8, Math.round(Number(beat.dur || 2) * 100) / 100);
    const start = Math.round(cursor * 100) / 100;
    const end = Math.round((cursor + dur) * 100) / 100;
    beats.push({ ...beat, dur, start, end, index: beats.length });
    cursor = end;
  };

  const topic = topicsList[0];
  const ctaText = resolveCtaForGoal(tpl, topic, monetizationGoal);

  if (tpl.layout === 'yt_score_quiz') {
    const archetypes = padStudioOptions(topic.options, variant ? 3 : 4, cardLibrary);
    const roundCount = requestedRounds > 0
      ? Math.min(12, Math.max(2, requestedRounds))
      : previewMode
        ? (multiTopicCount > 1 ? 3 : 2)
        : (monetizationGoal === 'ad_revenue' ? 6 : 3);
    const totalQuestionsLabel = `${roundCount} Quick Photo Questions`;

    pushBeat({
      key: 'score-rules',
      label: '01 规则开场（Rules）',
      summary: `${topic.hookEn} · 选图累计 1–3 隐藏分`,
      dur: hookSec,
      type: 'score_rules',
      topic,
      archetypes,
      totalQuestionsLabel,
    });
    for (let r = 0; r < roundCount; r += 1) {
      const photos = [0, 1, 2].map((k) => archetypes[(r * 2 + k) % archetypes.length]);
      const promptText = scorePrompts[r % scorePrompts.length];
      const pts = SCORE_POINT_SETS[r % SCORE_POINT_SETS.length];
      pushBeat({
        key: `score-q-${r}`,
        label: `第 ${r + 1} 题 · 3图无字倒计时`,
        summary: `${promptText}（${countdownSec}s）`,
        dur: countdownSec,
        type: 'score_countdown',
        topic,
        qNum: r + 1,
        qTotal: roundCount,
        promptText,
        photos,
        points: pts,
      });
      pushBeat({
        key: `score-pts-${r}`,
        label: `第 ${r + 1} 题 · 翻出隐藏积分`,
        summary: `底部弹出分数牌：${pts.join(' / ')} 分`,
        dur: Math.max(2.0, revealSec),
        type: 'score_points',
        topic,
        qNum: r + 1,
        qTotal: roundCount,
        promptText,
        photos,
        points: pts,
      });
    }
    const resCount = Math.min(3, archetypes.length);
    const maxPts = roundCount * 3;
    const midHi = Math.round(maxPts * 0.72);
    const midLo = Math.round(maxPts * 0.48);
    const ranges = [`${midHi + 1} – ${maxPts}`, `${midLo + 1} – ${midHi}`, `${roundCount} – ${midLo}`];
    for (let i = 0; i < resCount; i += 1) {
      pushBeat({
        key: `score-res-${i}`,
        label: `末尾结果揭晓 · ${ranges[i]} 分`,
        summary: `${archetypes[i].label}: ${archetypes[i].reveal || ''}`,
        dur: Math.max(2.8, ctaSec),
        type: 'score_result',
        topic,
        archetype: archetypes[i],
        scoreRange: ranges[i],
        ctaText,
      });
    }
  } else if (tpl.layout === 'yt_this_or_that') {
    const allOpts = padStudioOptions(topic.options, 2, cardLibrary);
    const roundCount = !variant && allOpts.length < 4 ? Math.ceil(allOpts.length / 2) : requestedRounds > 0
      ? Math.min(8, Math.max(variant ? 1 : 2, requestedRounds))
      : previewMode
        ? (multiTopicCount > 1 ? 3 : 2)
        : (monetizationGoal === 'ad_revenue' ? 5 : 3);
    pushBeat({
      key: 'tot-hook',
      label: '01 开场主题卡',
      summary: topic.hookEn,
      dur: hookSec,
      type: 'hook',
      topic,
    });
    for (let r = 0; r < roundCount; r += 1) {
      const left = allOpts[(r * 2) % allOpts.length];
      const right = allOpts[(r * 2 + 1) % allOpts.length];
      pushBeat({
        key: `tot-cd-${r}`,
        label: `第 ${r + 1} 轮 · ${left.label} OR ${right.label}`,
        summary: `左右超大高清双图对撞（${countdownSec}s）`,
        dur: countdownSec,
        type: 'tot_countdown',
        topic,
        roundNum: r + 1,
        roundTotal: roundCount,
        left,
        right,
      });
      pushBeat({
        key: `tot-rev-${r}`,
        label: `第 ${r + 1} 轮 · 偏好点评`,
        summary: left.reveal || right.reveal || ctaText,
        dur: Math.max(2.0, revealSec),
        type: 'tot_reveal',
        topic,
        roundNum: r + 1,
        roundTotal: roundCount,
        left,
        right,
      });
    }
    pushBeat({
      key: 'tot-cta',
      label: '结尾评论互动',
      summary: ctaText,
      dur: ctaSec,
      type: 'tot_cta',
      topic,
      left: allOpts[0],
      right: allOpts[1],
      ctaText,
    });
  } else if (tpl.layout === 'yt_linen_quiz') {
    topicsList.forEach((tItem, qIdx) => {
      const opts = padStudioOptions(tItem.options, 4, cardLibrary).slice(0, 6);
      pushBeat({
        key: `yt-q${qIdx}-hook`,
        label: `${topicsList.length > 1 ? `Q${qIdx + 1} ` : ''}开场提问`,
        summary: tItem.hookEn,
        dur: hookSec,
        type: 'yt_hook',
        topic: tItem,
        options: opts,
        qIdx,
        qTotal: topicsList.length,
      });
      pushBeat({
        key: `yt-q${qIdx}-choose`,
        label: `${topicsList.length > 1 ? `Q${qIdx + 1} ` : ''}${opts.length} 格直觉选图`,
        summary: `同屏展示 ${opts.length} 张氛围卡，${countdownSec}s 倒计时`,
        dur: countdownSec,
        type: 'yt_countdown',
        topic: tItem,
        options: opts,
        qIdx,
        qTotal: topicsList.length,
      });
      const spotlightCount = Math.min(opts.length, topicsList.length > 1 ? 2 : 4);
      for (let i = 0; i < spotlightCount; i += 1) {
        pushBeat({
          key: `yt-q${qIdx}-rev-${i}`,
          label: `${topicsList.length > 1 ? `Q${qIdx + 1} ` : ''}解析 ${opts[i].label}`,
          summary: opts[i].reveal || opts[i].sub,
          dur: Math.max(2.0, Math.round(revealSec * 0.9 * 10) / 10),
          type: 'yt_reveal',
          topic: tItem,
          options: opts,
          focusIndex: i,
          qIdx,
          qTotal: topicsList.length,
        });
      }
    });
    pushBeat({
      key: 'yt-cta',
      label: '结尾引导',
      summary: ctaText,
      dur: ctaSec,
      type: 'yt_cta',
      topic: topicsList[topicsList.length - 1],
      options: padStudioOptions(topicsList[topicsList.length - 1].options, 4, cardLibrary).slice(0, 6),
      ctaText,
    });
  } else if (tpl.layout === 'yt_ranked_reveal') {
    // H04: Magazine Countdown Ranked Reveal (#04 -> #01)
    const opts = padStudioOptions(topic.options, 4, cardLibrary).slice(0, 6);
    const totalRanks = Math.min(opts.length, monetizationGoal === 'ad_revenue' && !previewMode ? 6 : 4);
    const ranked = opts.slice(0, totalRanks);
    pushBeat({
      key: 'rank-hook',
      label: '01 榜单悬念开场',
      summary: `${topic.hookEn} · 倒数 TOP ${totalRanks}`,
      dur: hookSec,
      type: 'rank_hook',
      topic,
      ranked,
      totalRanks,
    });
    for (let i = totalRanks - 1; i >= 0; i -= 1) {
      const rankNum = i + 1;
      const item = ranked[i];
      pushBeat({
        key: `rank-item-${rankNum}`,
        label: `第 #0${rankNum} 名 · ${item.label}`,
        summary: item.reveal || item.sub,
        dur: Math.max(3.2, revealSec + (rankNum === 1 ? 1.2 : 0.6)),
        type: 'rank_item',
        topic,
        item,
        rankNum,
        totalRanks,
        isTopOne: rankNum === 1,
      });
    }
    pushBeat({
      key: 'rank-cta',
      label: '榜单总结 + 引导互动',
      summary: ctaText,
      dur: ctaSec,
      type: 'rank_cta',
      topic,
      ranked,
      ctaText,
    });
  } else if (tpl.layout === 'yt_card_cut') {
    // H05: Horizontal DeepPersonaAI Immersive Card-Cut Showcase (Website-Interactive)
    const allOpts = padStudioOptions(topic.options, variant ? 4 : 5, cardLibrary);
    const board = allOpts.slice(0, 5);
    const firstCut = board.length === 4 ? [0] : [0, 3];
    const lastCut = board.length - 1;
    const cuts = [...firstCut, lastCut];
    pushBeat({
      key: 'hcut-hook',
      label: '01 沉浸式卡牌台开场',
      summary: `${topic.hookEn} · 网站同款连续淘汰`,
      dur: hookSec,
      type: 'hcut_hook',
      topic,
      cards: board,
    });
    pushBeat({
      key: 'hcut-cd1',
      label: `02 ${board.length}卡展开 · 第一轮倒计时`,
      summary: board.map((c) => c.label).join(' · '),
      dur: countdownSec,
      type: 'hcut_countdown',
      topic,
      round: 1,
      cards: board,
      cutIndices: [],
    });
    pushBeat({
      key: 'hcut-cut1',
      label: `03 敲章淘汰 ${board[0].label}`,
      summary: `CUT → ${firstCut.map(i => board[i].label).join(' & ')}`,
      dur: revealSec,
      type: 'hcut_cut',
      topic,
      round: 1,
      cards: board,
      cutIndices: firstCut,
    });
    pushBeat({
      key: 'hcut-cut2',
      label: `04 决胜淘汰 ${board[lastCut].label}`,
      summary: `只剩最后 2 张底牌：${board[1].label} vs ${board[2].label}`,
      dur: revealSec,
      type: 'hcut_cut',
      topic,
      round: 2,
      cards: board,
      cutIndices: cuts,
    });
    pushBeat({
      key: 'hcut-final',
      label: '05 终局保留牌 + 独立站完整测试引导',
      summary: ctaText,
      dur: Math.max(3.2, ctaSec),
      type: 'hcut_final',
      topic,
      cards: board,
      cutIndices: cuts,
      winnerIndices: [1, 2],
      ctaText,
    });
  } else if (tpl.layout === 'versus_duel') {
    const opts = padStudioOptions(topic.options, 2, cardLibrary);
    const a = opts[0];
    const b = opts[1];
    pushBeat({
      key: 'vs-hook',
      label: '01 冲突开场',
      summary: topic.hookEn,
      dur: hookSec,
      type: 'hook',
      topic,
      pair: [a, b],
    });
    pushBeat({
      key: 'vs-choose',
      label: '02 上下对决倒计时',
      summary: `${a.label} VS ${b.label}（${countdownSec}s）`,
      dur: countdownSec,
      type: 'versus_countdown',
      topic,
      pair: [a, b],
    });
    pushBeat({
      key: 'vs-twist',
      label: '03 扎心反转揭示',
      summary: a.twist || b.twist || a.reveal || 'Both choices reveal what you fear losing most.',
      dur: revealSec,
      type: 'versus_reveal',
      topic,
      pair: [a, b],
    });
    pushBeat({
      key: 'vs-cta',
      label: '04 结尾站队引导',
      summary: ctaText,
      dur: ctaSec,
      type: 'versus_cta',
      topic,
      pair: [a, b],
      ctaText,
    });
  } else if (tpl.layout === 'pick_card_reveal') {
    const opts = padStudioOptions(topic.options, 4, cardLibrary).slice(0, 4);
    pushBeat({
      key: 'pick-hook',
      label: '01 直觉开场',
      summary: topic.hookEn,
      dur: hookSec,
      type: 'hook',
      topic,
      options: opts,
    });
    pushBeat({
      key: 'pick-choose',
      label: '02 四图秒选倒计时',
      summary: '01–04 编号卡片呼吸缩放 + 心跳倒计时',
      dur: countdownSec,
      type: 'pick_countdown',
      topic,
      options: opts,
    });
    opts.forEach((opt, i) => {
      pushBeat({
        key: `pick-spot-${i}`,
        label: `0${i + 3} 揭晓 #0${i + 1} ${opt.label}`,
        summary: opt.reveal || opt.sub,
        dur: Math.max(1.8, Math.round(revealSec * 0.85 * 10) / 10),
        type: 'pick_spotlight',
        topic,
        options: opts,
        focusIndex: i,
      });
    });
    pushBeat({
      key: 'pick-cta',
      label: '结尾重播引导',
      summary: ctaText,
      dur: ctaSec,
      type: 'pick_cta',
      topic,
      options: opts,
      ctaText,
    });
  } else if (tpl.layout === 'vertical_midform_quiz') {
    // V04: TikTok 61s+ Creator Rewards Mid-Form Multi-Round Score Quiz
    const archetypes = padStudioOptions(topic.options, variant ? 3 : 4, cardLibrary);
    // In real render mode (or ad_revenue), guarantee >= 62s total runtime for TikTok 1-minute+ RPM!
    const roundCount = requestedRounds > 0
      ? Math.min(8, Math.max(2, requestedRounds))
      : previewMode
        ? 3
        : 6;
    const qCdSec = previewMode ? Math.min(4.0, countdownSec) : Math.max(5.5, countdownSec);
    const qPtsSec = previewMode ? Math.max(2.0, revealSec * 0.7) : Math.max(2.8, revealSec);
    pushBeat({
      key: 'vmf-rules',
      label: '01 中视频规则开场',
      summary: `${topic.hookEn} · ${roundCount} 轮连测累计隐藏积分`,
      dur: Math.max(2.6, hookSec),
      type: 'vmf_rules',
      topic,
      roundCount,
      archetypes,
    });
    for (let r = 0; r < roundCount; r += 1) {
      const photos = [0, 1, 2].map((k) => archetypes[(r * 2 + k) % archetypes.length]);
      const promptText = scorePrompts[r % scorePrompts.length];
      const pts = SCORE_POINT_SETS[r % SCORE_POINT_SETS.length];
      pushBeat({
        key: `vmf-q-${r}`,
        label: `Round ${r + 1}/${roundCount} · 3卡直觉倒计时`,
        summary: `${promptText}（${qCdSec}s）`,
        dur: qCdSec,
        type: 'vmf_countdown',
        topic,
        qNum: r + 1,
        qTotal: roundCount,
        promptText,
        photos,
        points: pts,
      });
      pushBeat({
        key: `vmf-pts-${r}`,
        label: `Round ${r + 1}/${roundCount} · 揭晓隐藏分`,
        summary: `积分弹出：${pts.join(' / ')} 分`,
        dur: qPtsSec,
        type: 'vmf_points',
        topic,
        qNum: r + 1,
        qTotal: roundCount,
        promptText,
        photos,
        points: pts,
      });
    }
    const maxPts = roundCount * 3;
    const midHi = Math.round(maxPts * 0.72);
    const midLo = Math.round(maxPts * 0.48);
    const ranges = [`${midHi + 1} – ${maxPts}`, `${midLo + 1} – ${midHi}`, `${roundCount} – ${midLo}`];
    const resultCount = Math.min(3, archetypes.length);
    for (let i = 0; i < resultCount; i += 1) {
      pushBeat({
        key: `vmf-res-${i}`,
        label: `总分揭晓 · ${ranges[i]} 分`,
        summary: `${archetypes[i].label}: ${archetypes[i].reveal || ''}`,
        dur: previewMode ? 2.8 : 4.0,
        type: 'vmf_result',
        topic,
        archetype: archetypes[i],
        scoreRange: ranges[i],
        ctaText,
      });
    }
  } else if (tpl.layout === 'budget_auction_card') {
    // V05: DeepPersonaAI Website-Interactive $1,000,000 Life Auction / Attachment Trigger Card
    const rawOpts = padStudioOptions(topic.options, 4, cardLibrary).slice(0, 4);
    const isAttachment = topic.category === 'attachment';
    const items = rawOpts.map((opt, idx) => ({
      ...opt,
      price: AUCTION_PRICES[idx % AUCTION_PRICES.length],
      priceLabel: isAttachment ? `STAGE 0${idx + 1}` : `$${(AUCTION_PRICES[idx % AUCTION_PRICES.length] / 1000).toFixed(0)}K`,
    }));
    const startBudget = 1000000;
    const afterPick1 = startBudget - items[0].price;
    const afterPick2 = Math.max(0, afterPick1 - items[1].price);

    pushBeat({
      key: 'auc-hook',
      label: isAttachment ? '01 依恋触发情境开场' : '01 百万预算拍卖开场',
      summary: topic.hookEn,
      dur: hookSec,
      type: 'auc_hook',
      topic,
      items,
      isAttachment,
      budgetRemaining: startBudget,
      budgetTotal: startBudget,
      pickedIndices: [],
      lockedIndices: [],
    });
    pushBeat({
      key: 'auc-pick1',
      label: isAttachment ? '02 第一反应选择倒计时' : '02 首笔下注 · $1,000,000 预算倒计时',
      summary: items.map((c) => `${c.label} (${c.priceLabel})`).join(' · '),
      dur: countdownSec,
      type: 'auc_countdown',
      topic,
      items,
      isAttachment,
      budgetRemaining: startBudget,
      budgetTotal: startBudget,
      pickedIndices: [],
      lockedIndices: [],
    });
    pushBeat({
      key: 'auc-claim1',
      label: isAttachment ? `03 选中反应：${items[0].label}` : `03 拍下 ${items[0].label} · 余额 $${(afterPick1 / 1000).toFixed(0)}K`,
      summary: items[0].reveal || `Claimed ${items[0].label}`,
      dur: Math.max(2.2, revealSec * 0.8),
      type: 'auc_claim',
      topic,
      items,
      isAttachment,
      budgetRemaining: afterPick1,
      budgetTotal: startBudget,
      pickedIndices: [0],
      lockedIndices: [],
      focusIndex: 0,
    });
    pushBeat({
      key: 'auc-claim2',
      label: isAttachment ? `04 隐藏防御揭晓：${items[1].label}` : `04 再买 ${items[1].label} · 其余永久锁定`,
      summary: items[1].reveal || `Locked out ${items[2].label} & ${items[3].label}`,
      dur: revealSec,
      type: 'auc_claim',
      topic,
      items,
      isAttachment,
      budgetRemaining: afterPick2,
      budgetTotal: startBudget,
      pickedIndices: [0, 1],
      lockedIndices: [2, 3],
      focusIndex: 1,
    });
    pushBeat({
      key: 'auc-cta',
      label: '05 网站同款完整版强钩子',
      summary: ctaText,
      dur: Math.max(3.0, ctaSec),
      type: 'auc_cta',
      topic,
      items,
      isAttachment,
      budgetRemaining: afterPick2,
      budgetTotal: startBudget,
      pickedIndices: [0, 1],
      lockedIndices: [2, 3],
      ctaText,
    });
  } else {
    // V01: grid_elimination (Website Love Cut 2x2)
    const allOpts = padStudioOptions(topic.options, 4, cardLibrary);
    const board1 = allOpts.slice(0, 4);
    const hasChallenger = allOpts.length >= 5;
    const board2 = hasChallenger ? [allOpts[4], board1[1], board1[2], board1[3]] : board1;
    pushBeat({
      key: 'elim-hook',
      label: '01 钩子开场',
      summary: topic.hookEn,
      dur: hookSec,
      type: 'hook',
      topic,
      cards: board1,
    });
    pushBeat({
      key: 'elim-round1-cd',
      label: '02 首轮四宫格倒计时',
      summary: board1.map((c) => c.label).join(' · '),
      dur: countdownSec,
      type: 'elim_countdown',
      round: 1,
      topic,
      cards: board1,
      cutIndices: [],
    });
    pushBeat({
      key: 'elim-round1-cut',
      label: '03 敲章淘汰第 1 张',
      summary: `${cfg.stampText || 'CUT'} → ${board1[0].label}`,
      dur: Math.max(1.8, Math.round(revealSec * 0.65 * 10) / 10),
      type: 'elim_cut',
      round: 1,
      topic,
      cards: board1,
      cutIndices: [0],
      newIndex: -1,
    });
    pushBeat({
      key: 'elim-round2-cut',
      label: hasChallenger ? '04 新卡进场 & 再淘汰' : '04 淘汰第 2 张',
      summary: hasChallenger
        ? `新卡 ${allOpts[4].label} 入场，淘汰 ${board2[2].label}`
        : `${cfg.stampText || 'CUT'} → ${board1[2].label}`,
      dur: revealSec,
      type: 'elim_cut',
      round: 2,
      topic,
      cards: board2,
      cutIndices: hasChallenger ? [2] : [0, 2],
      newIndex: hasChallenger ? 0 : -1,
    });
    pushBeat({
      key: 'elim-final',
      label: '05 终局二选一 + 引导转化',
      summary: ctaText,
      dur: ctaSec,
      type: 'elim_final',
      topic,
      cards: board2,
      cutIndices: hasChallenger ? [2, 3] : [0, 2],
      winnerIndices: hasChallenger ? [0, 1] : [1, 3],
      ctaText,
    });
  }

  return {
    beats,
    totalSec: Math.round(cursor * 100) / 100,
    monetizationGoal,
    ctaText,
  };
}
