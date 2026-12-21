import { errorJson, json, now, readJson } from './http.js';
import { kvGet, kvSet } from './kv.js';
import { cancelJob, enqueueJob } from './jobs.js';
import { handleVideoHitVideos } from './psychology-video-hit-videos.js';
import { guard, videoHitUser } from './psychology-video-hits.js';
import { assetPin } from './psychology-video-hit-cleanup.js';
import {
  STUDIO_INTERACTION_ORIGINS,
  STUDIO_LAYOUTS,
  STUDIO_MONETIZATION_GOALS,
  STUDIO_THEMES,
  buildStudioStoryboard,
  getGoalMeta,
  getLayoutMeta,
} from '../../scripts/psychology-studio-storyboard.js';

export { STUDIO_INTERACTION_ORIGINS, STUDIO_LAYOUTS, STUDIO_MONETIZATION_GOALS, STUDIO_THEMES };

export const STUDIO_API_BASE = '/api/psychology-studio';

export const STUDIO_CATEGORIES = Object.freeze([
  { id: 'love', label: '爱情关系' },
  { id: 'attachment', label: '依恋类型' },
  { id: 'life', label: '人生选择' },
  { id: 'personality', label: '人格探索' },
  { id: 'subconscious', label: '潜意识直觉' },
  { id: 'human_nature', label: '人性实验' },
  { id: 'emotion', label: '情绪探索' },
]);

export const STUDIO_GAMEPLAYS = Object.freeze([
  { id: 'score_quiz', label: '隐藏积分连测', minOptions: 3, hint: 'YouTube 8分钟 / TikTok 61s+：每题3张无字竖图 + 翻1/2/3分 + 末尾总分揭晓' },
  { id: 'this_or_that', label: '审美二选一', minOptions: 2, hint: '左右双图轻松连刷，0算分最解压、最快起号' },
  { id: 'scene_quiz', label: '多图直觉解读', minOptions: 4, hint: '同屏 4–6 格氛围卡 + 逐项心理揭晓' },
  { id: 'ranked_list', label: '深度榜单拆解', minOptions: 4, hint: '杂志风倒数排名 #04→#01，高 RPM 长视频主力' },
  { id: 'elimination', label: '连续卡牌淘汰', minOptions: 4, hint: 'DeepPersonaAI 同款：每轮敲章 CUT 淘汰，制造损失厌恶与网站引流' },
  { id: 'budget_auction', label: '100万预算/情境卡', minOptions: 4, hint: 'DeepPersonaAI 同款：实时扣减预算或情境反应卡，强钩子引流完整版' },
  { id: 'versus', label: '上下极限二选一', minOptions: 2, hint: '两个极端诱惑对撞，短平快强争议起号' },
  { id: 'pick_one', label: '四图第一眼潜意识', minOptions: 4, hint: '3秒直觉选图 + 快节奏逐张放大揭晓（强拉重播）' },
]);

export const STUDIO_PLATFORMS = Object.freeze([
  { id: 'youtube_long', label: 'YouTube 16:9' },
  { id: 'tiktok', label: 'TikTok 9:16' },
  { id: 'youtube_shorts', label: 'YT Shorts' },
]);

const CARD_HOST = 'https://deeppersonaai.com/cards/';
export const STUDIO_CARD_LIBRARY = Object.freeze([
  { id: 'love-loyalty', label: '绝对忠诚 · Loyalty', url: `${CARD_HOST}love-loyalty.webp`, tags: ['love', 'loyalty', 'trust', 'devotion', 'attachment'] },
  { id: 'love-spark', label: '强烈心动 · Chemistry', url: `${CARD_HOST}love-spark.webp`, tags: ['love', 'chemistry', 'spark', 'passion', 'romance'] },
  { id: 'love-depth', label: '灵魂共鸣 · Depth', url: `${CARD_HOST}love-depth.webp`, tags: ['love', 'attachment', 'safety', 'depth', 'intimacy'] },
  { id: 'love-freedom', label: '边界自由 · Freedom', url: `${CARD_HOST}love-freedom.webp`, tags: ['love', 'attachment', 'freedom', 'space', 'avoidant'] },
  { id: 'love-priority', label: '双向奔赴 · Priority', url: `${CARD_HOST}love-priority.webp`, tags: ['love', 'effort', 'care', 'consistency', 'relationship'] },
  { id: 'love-humor', label: '同频幽默 · Humor', url: `${CARD_HOST}love-humor.webp`, tags: ['love', 'personality', 'humor', 'charm', 'aura'] },
  { id: 'love-wealth', label: '物质底气 · Security', url: `${CARD_HOST}love-wealth.webp`, tags: ['love', 'life', 'wealth', 'money', 'luxury'] },
  { id: 'love-calm', label: '情绪稳定 · Peace', url: `${CARD_HOST}love-calm.webp`, tags: ['love', 'emotion', 'peace', 'calm', 'quiet'] },
  { id: 'love-public', label: '坚定偏爱 · Devotion', url: `${CARD_HOST}love-public.webp`, tags: ['love', 'devotion', 'attachment', 'loyalty', 'partner'] },
  { id: 'love-future', label: '坦诚清晰 · Clarity', url: `${CARD_HOST}love-future.webp`, tags: ['love', 'attachment', 'clarity', 'truth', 'signals'] },
  { id: 'life-freedom', label: '财富自由 · Wealth', url: `${CARD_HOST}life-freedom.webp`, tags: ['life', 'wealth', 'money', 'success', 'career'] },
  { id: 'life-health', label: '强健体魄 · Health', url: `${CARD_HOST}life-health.webp`, tags: ['life', 'health', 'years', 'energy', 'vitality'] },
  { id: 'life-love', label: '一生挚爱 · Soulmate', url: `${CARD_HOST}life-love.webp`, tags: ['life', 'love', 'partner', 'soulmate', 'devotion'] },
  { id: 'life-calm', label: '零凌晨焦虑 · Zero Anxiety', url: `${CARD_HOST}life-calm.webp`, tags: ['life', 'emotion', 'calm', 'anxiety', 'sleep', 'subconscious'] },
  { id: 'life-roam', label: '时间自由 · Time Freedom', url: `${CARD_HOST}life-roam.webp`, tags: ['life', 'freedom', 'travel', 'road', 'subconscious'] },
  { id: 'life-mastery', label: '顶级天赋 · Top Skill', url: `${CARD_HOST}life-mastery.webp`, tags: ['life', 'personality', 'skill', 'talent', 'career'] },
  { id: 'life-youth', label: '多活十年 · +10 Years', url: `${CARD_HOST}life-youth.webp`, tags: ['life', 'time', 'years', 'clock', 'human_nature'] },
  { id: 'life-reset', label: '重启人生 · Reset Life', url: `${CARD_HOST}life-reset.webp`, tags: ['life', 'reset', 'second-chance', 'regret', 'subconscious'] },
  { id: 'life-friends', label: '家人挚友 · Family', url: `${CARD_HOST}life-friends.webp`, tags: ['life', 'family', 'dinner', 'home', 'human_nature'] },
  { id: 'life-truth', label: '人生使命 · Purpose', url: `${CARD_HOST}life-truth.webp`, tags: ['life', 'personality', 'purpose', 'meaning', 'mission'] },
]);

export const DEFAULT_TEMPLATES = Object.freeze([
  // ==================== 5 HORIZONTAL YOUTUBE 16:9 TEMPLATES ====================
  {
    builtinKey: 'h01-yt-score-quiz',
    name: 'H01 · YT 3图隐藏积分连测（16:9 横版）',
    description: '平台原生 · 广告分成主力：规则开场 → 3 张无字竖图+倒计时 → 翻 1/2/3 隐藏分 → 末尾分段结果（支持 6 图高点击封面预览）。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_score_quiz',
    theme: 'warm_linen',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'ad_revenue',
      badgeText: 'PERSONALITY QUIZ',
      hookSec: 2.5,
      countdownSec: 6.0,
      revealSec: 2.8,
      ctaSec: 4.2,
      cardRadius: 18,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'POINTS',
      fontStyle: 'serif',
      ctaOverride: 'Comment your total score & result below ✨',
    },
  },
  {
    builtinKey: 'h02-yt-this-or-that',
    name: 'H02 · YT This or That 审美二选一（16:9 横版）',
    description: '平台原生 · 起号/分成双适：左右超大高清双图 + 居中 OR 徽章 + 0算分解压连刷，批产速度最快。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_this_or_that',
    theme: 'cream_editorial',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'growth',
      badgeText: 'THIS OR THAT',
      hookSec: 2.2,
      countdownSec: 5.0,
      revealSec: 2.6,
      ctaSec: 3.0,
      cardRadius: 20,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'OR',
      fontStyle: 'editorial',
      ctaOverride: 'Left or Right? Drop your picks in the comments ✨',
    },
  },
  {
    builtinKey: 'h03-yt-linen-quiz',
    name: 'H03 · YT 4~6格多图直觉解读（16:9 横版）',
    description: '平台原生 · 广告分成：暖亚麻纸底同屏 4~6 张复古标签氛围卡 + 聚光灯逐项心理点评，适合单题深讲与多题连播。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_linen_quiz',
    theme: 'warm_linen',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'ad_revenue',
      badgeText: 'PERSONALITY QUIZ',
      hookSec: 2.4,
      countdownSec: 5.0,
      revealSec: 3.2,
      ctaSec: 3.0,
      cardRadius: 16,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'YOUR PICK',
      fontStyle: 'serif',
      ctaOverride: 'Comment your pick below — next question coming up',
    },
  },
  {
    builtinKey: 'h04-yt-ranked-reveal',
    name: 'H04 · YT 深度榜单/心理拆解（16:9 横版）',
    description: '平台原生 · 高 RPM 分成：杂志风倒数排名（#04 → #01），左侧视觉锚点大图 + 右侧心理洞察条，适合职场/红旗/吸引力深度盘点。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_ranked_reveal',
    theme: 'dark_gold',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'ad_revenue',
      badgeText: 'PSYCHOLOGY RANKING',
      hookSec: 2.4,
      countdownSec: 4.5,
      revealSec: 3.8,
      ctaSec: 3.4,
      cardRadius: 18,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'TOP',
      fontStyle: 'editorial',
      ctaOverride: 'Which rank described you best? Subscribe for more ✨',
    },
  },
  {
    builtinKey: 'h05-yt-card-cut',
    name: 'H05 · YT 沉浸式人生卡牌淘汰（16:9 横版）',
    description: '网站同款交互 · 独立站引流/分成：横屏复刻 DeepPersonaAI 卡牌台，5张电影感卡牌展开 → 逐张敲章 CUT 淘汰 → 终局保留牌导流完整版。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_card_cut',
    theme: 'dark_gold',
    config: {
      interactionOrigin: 'website',
      monetizationGoal: 'site_traffic',
      badgeText: 'LIFE CUT CHALLENGE',
      hookSec: 2.4,
      countdownSec: 5.0,
      revealSec: 3.2,
      ctaSec: 3.6,
      cardRadius: 18,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'CUT',
      fontStyle: 'editorial',
      ctaOverride: 'Finish all 10 cards & unlock your profile → DeepPersonaAI',
    },
  },
  // ==================== 5 VERTICAL TIKTOK / SHORTS 9:16 TEMPLATES ====================
  {
    builtinKey: 'v01-grid-elimination',
    name: 'V01 · 竖版四宫格连续淘汰（TikTok 9:16）',
    description: '网站同款交互 · 引流/起号主力：复刻 DeepPersonaAI Love Cut，2×2 卡片 + 3s 倒计时 + 红色 CUT 敲章淘汰 + 新卡入场。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'grid_elimination',
    theme: 'dark_gold',
    config: {
      interactionOrigin: 'website',
      monetizationGoal: 'site_traffic',
      badgeText: 'ONE HAS TO GO',
      hookSec: 2.2,
      countdownSec: 3.5,
      revealSec: 3.2,
      ctaSec: 3.0,
      cardRadius: 16,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'CUT',
      fontStyle: 'editorial',
      ctaOverride: '',
    },
  },
  {
    builtinKey: 'v02-versus-duel',
    name: 'V02 · 竖版上下极限二选一（TikTok / Shorts 9:16）',
    description: '平台原生 · 极速起号：上下双图满屏对撞 + 居中脉冲 VS 徽章 + 扎心反转代价，15 秒强争议拉评论破千粉。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'versus_duel',
    theme: 'midnight_mood',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'growth',
      badgeText: 'IMPOSSIBLE CHOICE',
      hookSec: 2.0,
      countdownSec: 3.5,
      revealSec: 4.0,
      ctaSec: 2.8,
      cardRadius: 14,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'VS',
      fontStyle: 'bold_sans',
      ctaOverride: '',
    },
  },
  {
    builtinKey: 'v03-pick-card-reveal',
    name: 'V03 · 竖版四图第一眼潜意识（TikTok / Shorts 9:16）',
    description: '平台原生 · 起号/引流：01–04 编号四图秒选 + 3秒心跳倒计时 + 逐张放大扎心解读，强拉暂停与重播率。',
    platform: 'youtube_shorts',
    ratio: '9:16',
    layout: 'pick_card_reveal',
    theme: 'cream_editorial',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'growth',
      badgeText: 'SUBCONSCIOUS TEST',
      hookSec: 2.0,
      countdownSec: 3.5,
      revealSec: 2.6,
      ctaSec: 2.6,
      cardRadius: 16,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'PICKED',
      fontStyle: 'editorial',
      ctaOverride: 'Pause on your number — did it call you out?',
    },
  },
  {
    builtinKey: 'v04-vertical-midform-quiz',
    name: 'V04 · 竖版 61s+ 中视频多轮连测（TikTok 9:16）',
    description: '平台原生 · TikTok 61s+ 广告分成专用：6 轮连续 3 图隐藏积分测试 + 末尾总分原型揭晓，实渲自动稳过 62 秒 Creator Rewards 门槛。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'vertical_midform_quiz',
    theme: 'warm_linen',
    config: {
      interactionOrigin: 'native',
      monetizationGoal: 'ad_revenue',
      badgeText: '60s SCORE QUIZ',
      hookSec: 2.6,
      countdownSec: 5.5,
      revealSec: 2.8,
      ctaSec: 4.0,
      cardRadius: 16,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'PTS',
      fontStyle: 'serif',
      ctaOverride: 'Comment your total score & follow for Part 2 ✨',
    },
  },
  {
    builtinKey: 'v05-budget-auction-card',
    name: 'V05 · 竖版 100万预算拍卖/依恋卡（TikTok 9:16）',
    description: '网站同款交互 · 独立站引流主力：1:1 对齐 DeepPersonaAI 交互，顶部 $1,000,000 实时扣减预算槽 + 标价/情境卡勾选锁定 + 强钩子导流。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'budget_auction_card',
    theme: 'midnight_mood',
    config: {
      interactionOrigin: 'website',
      monetizationGoal: 'site_traffic',
      badgeText: '$1,000,000 LIFE AUCTION',
      hookSec: 2.2,
      countdownSec: 3.8,
      revealSec: 3.2,
      ctaSec: 3.4,
      cardRadius: 18,
      showProgressBar: true,
      showTickSound: true,
      stampText: 'CLAIMED',
      fontStyle: 'editorial',
      ctaOverride: 'Try the full $1M budget challenge → link in bio ✨',
    },
  },
]);

export const YT_VIRAL_TOPICS = Object.freeze([
  {
    title: '你到底是红旗还是绿旗？（YT 84万播母题）',
    hookEn: 'Are You a Red Flag or a Green Flag?',
    category: 'attachment',
    gameplay: 'score_quiz',
    platforms: ['youtube_long', 'tiktok', 'youtube_shorts'],
    conflictNote: 'YouTube 实测 84万/80万双爆款 · 3图积分连测，后续最易导流依恋/情感测试',
    ctaEn: 'Comment your score: Red Flag, Beige Flag, or Green Flag? 👇',
    options: [
      { label: 'GREEN FLAG', sub: 'Safe & Steady', zh: '顶级绿旗', imageUrl: `${CARD_HOST}love-loyalty.webp`, reveal: 'You communicate clearly, protect peace, and make people feel grounded without playing games.' },
      { label: 'BEIGE FLAG', sub: 'Guarded Charm', zh: '克制米旗', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'You mean well, but you pull back the second feelings get too intense—mystery is your armor.' },
      { label: 'RED FLAG', sub: 'Magnetic Chaos', zh: '危险红旗', imageUrl: `${CARD_HOST}love-spark.webp`, reveal: 'You bring unforgettable chemistry, yet your mixed signals keep everyone guessing.' },
      { label: 'SOFT GUARDED', sub: 'Slow to Trust', zh: '慢热防御', imageUrl: `${CARD_HOST}love-depth.webp`, reveal: 'Once someone earns your trust you are fiercely loyal—getting past your wall is the real test.' },
      { label: 'QUIET HEALER', sub: 'Calm Presence', zh: '治愈系恋人', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'People vent to you effortlessly because you listen without judgment or drama.' },
      { label: 'BOLD LOVER', sub: 'All In Energy', zh: '直球偏爱', imageUrl: `${CARD_HOST}love-public.webp`, reveal: 'You never hide how you feel—half-effort bores you instantly.' },
    ],
  },
  {
    title: '别人是喜欢你、讨厌你，还是暗中羡慕你？（YT 110万播母题）',
    hookEn: 'Are You Loved, Hated, or Secretly Admired?',
    category: 'personality',
    gameplay: 'score_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'YouTube 实测 110万播爆款母题 · 极强社交好奇心与评论报结果欲',
    ctaEn: 'What score bracket did you land in? Comment below ✨',
    options: [
      { label: 'SECRETLY ADMIRED', sub: 'Quiet Magnetism', zh: '被暗中羡慕', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'People rarely say it to your face, but they watch how effortlessly you hold your boundaries.' },
      { label: 'DEEPLY LOVED', sub: 'Warm Comfort', zh: '人人偏爱', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'Your warmth disarms rooms instantly—people feel safer simply sitting next to you.' },
      { label: 'INTIMIDATING', sub: 'High Standards', zh: '气场压人', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'Insecure people misread your calm independence as coldness, even when you are simply focused.' },
      { label: 'MISUNDERSTOOD', sub: 'Rare Depth', zh: '不被看懂', imageUrl: `${CARD_HOST}life-truth.webp`, reveal: 'You hate small talk and surface crowds—only the sharpest few ever see your real heart.' },
      { label: 'EFFORTLESS CHARM', sub: 'Natural Wit', zh: '松弛魅力', imageUrl: `${CARD_HOST}love-humor.webp`, reveal: 'You make hard things look light—people wish they had half of your easy confidence.' },
      { label: 'UNFORGETTABLE', sub: 'Rare Aura', zh: '难以忘怀', imageUrl: `${CARD_HOST}love-spark.webp`, reveal: 'Even after one conversation, people replay what you said days later.' },
    ],
  },
  {
    title: '哪种职业天生适合你的性格？（YT 65万/49万播母题）',
    hookEn: 'Which Career Actually Suits Your Personality?',
    category: 'life',
    gameplay: 'score_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'YouTube 常青搜索大词（2.8K小号也能跑28万播，高RPM）',
    ctaEn: 'Which career did your score match? Let us know below ✨',
    options: [
      { label: 'FOUNDER / CEO', sub: 'Systems & Leverage', zh: '创业操盘手', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'You hate rigid ceilings—you thrive when building your own vision and calling the shots.' },
      { label: 'WRITER', sub: 'Deep Observer', zh: '独立作家', imageUrl: `${CARD_HOST}life-truth.webp`, reveal: 'You notice subtle emotions everyone else misses and turn solitude into clarity.' },
      { label: 'CREATIVE DIRECTOR', sub: 'Taste & Vision', zh: '创意总监', imageUrl: `${CARD_HOST}life-mastery.webp`, reveal: 'Aesthetics matter deeply to you—ordinary work bores you faster than hard work.' },
      { label: 'PSYCHOLOGIST', sub: 'Human Insight', zh: '心理洞察师', imageUrl: `${CARD_HOST}love-depth.webp`, reveal: 'People open up to you within minutes because you see the motive behind every action.' },
      { label: 'GLOBAL NOMAD', sub: 'Freedom First', zh: '自由数字游民', imageUrl: `${CARD_HOST}life-roam.webp`, reveal: 'A 9-to-5 cubicle drains your spark—variety and new horizons keep you sharp.' },
      { label: 'STRATEGIST', sub: 'Calm Under Fire', zh: '冷静策略家', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'When everyone panics, your mind gets quieter and sharper.' },
    ],
  },
  {
    title: '你是内向、外向还是双面性格？（YT 110万播母题）',
    hookEn: 'Are You an Introvert, Extrovert, or Ambivert?',
    category: 'personality',
    gameplay: 'score_quiz',
    platforms: ['youtube_long', 'tiktok', 'youtube_shorts'],
    conflictNote: 'YouTube 实测 110万播常青大爆款 · 全年龄零门槛互动',
    ctaEn: 'Did your final score match what you expected? Comment below 👇',
    options: [
      { label: 'TRUE INTROVERT', sub: 'Solitude Recharges', zh: '深度内向者', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Quiet mornings and deep 1-on-1 talks restore you faster than any loud room ever could.' },
      { label: 'AMBIVERT', sub: 'Selective Energy', zh: '高能双面型', imageUrl: `${CARD_HOST}love-humor.webp`, reveal: 'You can light up a room when inspired—then disappear for 48 hours to recharge in peace.' },
      { label: 'SOCIAL EXTROVERT', sub: 'Room Lifter', zh: '热烈外向者', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'Connection fuels your momentum—you think out loud and turn strangers into friends fast.' },
      { label: 'EXTROVERTED INTROVERT', sub: 'Warm Yet Private', zh: '外热内冷型', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Everyone thinks you are outgoing, yet very few people actually know your inner world.' },
    ],
  },
  {
    title: '你的真实个人气场属于哪种风格？（YT 105万播母题）',
    hookEn: "What's Your True Aesthetic & Aura Style?",
    category: 'personality',
    gameplay: 'score_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'Quizetta 105万播头号爆款母题 · 视觉最吸睛、封面点击率极高',
    ctaEn: 'Which aesthetic matched your total score? Drop it in the comments ✨',
    options: [
      { label: 'OLD MONEY', sub: 'Timeless Quiet Luxury', zh: '老钱松弛风', imageUrl: `${CARD_HOST}love-wealth.webp`, reveal: 'Understated quality beats loud trends—you value poise, privacy, and lasting craft.' },
      { label: 'CLEAN MINIMAL', sub: 'Calm & Intentional', zh: '极简清爽风', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'Clutter stresses your mind—simplicity, light, and routine make you feel unstoppable.' },
      { label: 'ROMANTIC COQUETTE', sub: 'Soft & Dreamy', zh: '温柔浪漫风', imageUrl: `${CARD_HOST}love-public.webp`, reveal: 'You notice beauty in small rituals and carry a warm, nostalgic charm people adore.' },
      { label: 'DARK EDITORIAL', sub: 'Sharp & Mysterious', zh: '冷感杂志风', imageUrl: `${CARD_HOST}life-mastery.webp`, reveal: 'You prefer depth over noise—quiet confidence makes people curious the moment you arrive.' },
      { label: 'FREE BOHEMIAN', sub: 'Wild & Curious', zh: '自由漫游风', imageUrl: `${CARD_HOST}life-roam.webp`, reveal: 'You chase experiences over rules and bring fresh air everywhere you go.' },
      { label: 'GOLDEN HOUR', sub: 'Warm Sunlit Glow', zh: '暖阳治愈风', imageUrl: `${CARD_HOST}life-youth.webp`, reveal: 'Your optimism feels effortless—people leave your company lighter than they arrived.' },
    ],
  },
]);

export const V3_EXTRA_TOPICS = Object.freeze([
  {
    title: '$1,000,000 人生拍卖会：你先抢哪两张底牌？',
    hookEn: 'You have $1,000,000. You cannot buy it all.',
    category: 'life',
    gameplay: 'budget_auction',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: 'DeepPersonaAI 同款核心交互 · 预算稀缺锁死排他项，最适合挂锚点引流',
    ctaEn: 'What did you spend your $1M on? Comment your picks 👇',
    options: [
      { label: 'Financial Freedom', sub: '$250k/yr passive for life', zh: '财富自由', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'Autonomy beats luxury—you want your calendar back forever.' },
      { label: 'Unbreakable Health', sub: 'Vibrant past age 90', zh: '终身健康', imageUrl: `${CARD_HOST}life-health.webp`, reveal: 'You know every dream collapses the day your body gives out.' },
      { label: 'One Loyal Partner', sub: 'Chooses you fully', zh: '一生挚爱', imageUrl: `${CARD_HOST}life-love.webp`, reveal: 'Winning alone feels empty—you want one unshakable witness.' },
      { label: 'Zero 2AM Anxiety', sub: 'Permanent inner calm', zh: '零凌晨焦虑', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Your mind runs too loud—peace is rarer than gold to you.' },
      { label: 'Rewrite One Regret', sub: 'Undo one turning point', zh: '改写遗憾', imageUrl: `${CARD_HOST}life-reset.webp`, reveal: 'One unfinished chapter still quietly steers your choices.' },
      { label: 'Top 0.1% Mastery', sub: 'World-class craft', zh: '顶级天赋', imageUrl: `${CARD_HOST}life-mastery.webp`, reveal: 'You crave pride in building something unmistakably yours.' },
    ],
  },
  {
    title: '发消息已读 2 小时不回，你的第一反应暴露依恋型',
    hookEn: 'Left on read for 2 hours. Pick your first instinct.',
    category: 'attachment',
    gameplay: 'budget_auction',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '高转化依恋测试钩子 · 真实生活情境触发，极高付费报告需求',
    ctaEn: 'Which reaction is 100% you? Full Attachment Test in bio 👇',
    options: [
      { label: 'Double Text', sub: 'Check if something is wrong', zh: '再发一条确认', imageUrl: `${CARD_HOST}love-priority.webp`, reveal: 'Anxious radar: silence immediately sounds like abandonment to your nervous system.' },
      { label: 'Pull Back Cold', sub: 'Match their silence 2x', zh: '立刻冷下来疏远', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Avoidant armor: you detach first so nobody gets the chance to hurt you.' },
      { label: 'Re-read Everything', sub: 'Analyze every single word', zh: '反复翻聊天记录', imageUrl: `${CARD_HOST}love-depth.webp`, reveal: 'Hyper-vigilant pattern: you assume tension must be your fault before getting facts.' },
      { label: 'Stay Grounded', sub: 'Keep living your evening', zh: '安心做自己的事', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'Secure anchor: you separate a busy schedule from someone losing interest.' },
    ],
  },
  {
    title: '最让人悄悄上头的 4 种高阶吸引力（深度榜单）',
    hookEn: '4 Quiet Traits That Make People Secretly Obsessed With You',
    category: 'personality',
    gameplay: 'ranked_list',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'YouTube 高 RPM 榜单结构（#04→#01），完播率与收藏率双高',
    ctaEn: 'Which trait #04–#01 sounded most like you? Comment below ✨',
    options: [
      { label: 'UNSHAKABLE CALM', sub: 'Never chases chaos', zh: '稳如泰山的松弛感', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'When everyone reacts defensively, your quiet poise signals rare self-respect.' },
      { label: 'SELECTIVE WARMTH', sub: 'Kind, never desperate', zh: '克制而真诚的善意', imageUrl: `${CARD_HOST}love-public.webp`, reveal: 'You treat people warmly without begging for approval—scarcity turns warmth into magnetism.' },
      { label: 'SHARP LISTENING', sub: 'Remembers tiny details', zh: '精准记住细节', imageUrl: `${CARD_HOST}love-depth.webp`, reveal: 'Most people wait to talk; making someone feel genuinely seen is unforgettable.' },
      { label: 'CLEAR BOUNDARIES', sub: 'Walks away cleanly', zh: '干净利落的边界', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Saying no without guilt proves your presence is a privilege, not a default.' },
    ],
  },
]);

export const DEFAULT_TOPICS = Object.freeze([
  ...YT_VIRAL_TOPICS,
  ...V3_EXTRA_TOPICS,
  {
    title: '爱情里只能保留一项，你先删掉哪张？',
    hookEn: 'You can only keep ONE in love. Cut the rest.',
    category: 'love',
    gameplay: 'elimination',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '损失厌恶 · 忠诚 / 心动 / 安全感 / 自由的终极排序',
    ctaEn: 'Which ONE survived for you? Comment below 👇',
    options: [
      { label: 'Loyalty', sub: 'Never wavers', zh: '绝对忠诚', imageUrl: `${CARD_HOST}love-loyalty.webp`, reveal: 'Betrayal breaks you faster than boredom—safety is your non-negotiable.' },
      { label: 'Chemistry', sub: 'Electric spark', zh: '强烈心动', imageUrl: `${CARD_HOST}love-spark.webp`, reveal: 'A comfortable but flat love slowly starves you.' },
      { label: 'Peace', sub: 'Zero drama', zh: '情绪稳定', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'You have survived enough chaos to know calm is the real luxury.' },
      { label: 'Freedom', sub: 'Room to breathe', zh: '边界自由', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Closeness feels safe only when you never feel trapped.' },
      { label: 'Effort', sub: 'Shows up daily', zh: '双向奔赴', imageUrl: `${CARD_HOST}love-priority.webp`, reveal: 'Words mean nothing to you—consistency is how you feel loved.' },
      { label: 'Humor', sub: 'Laugh at 2AM', zh: '同频幽默', imageUrl: `${CARD_HOST}love-humor.webp`, reveal: 'Playfulness is how your nervous system knows it is home.' },
    ],
  },
  {
    title: '人生 6 张底牌每 3 秒删一张，最后留什么？',
    hookEn: 'One life upgrade has to go every 3 seconds.',
    category: 'life',
    gameplay: 'elimination',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '价值观冲突 · 财富自由 vs 健康 vs 挚爱 vs 零焦虑',
    ctaEn: 'What was your final card? Be brutally honest 👇',
    options: [
      { label: 'Financial Freedom', sub: '$250k/yr passive', zh: '财富自由', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'You equate money with autonomy—never asking permission again.' },
      { label: 'Unbreakable Health', sub: 'Strong past 90', zh: '强健体魄', imageUrl: `${CARD_HOST}life-health.webp`, reveal: 'You know every other dream collapses the day your body gives out.' },
      { label: 'One Loyal Partner', sub: 'Chooses you daily', zh: '一生挚爱', imageUrl: `${CARD_HOST}life-love.webp`, reveal: 'Success feels hollow to you if there is nobody to come home to.' },
      { label: 'Zero 2AM Anxiety', sub: 'Permanent calm', zh: '零凌晨焦虑', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Your heaviest battle is not external—it is the noise in your own head.' },
      { label: 'Time Freedom', sub: 'Own every hour', zh: '时间自由', imageUrl: `${CARD_HOST}life-roam.webp`, reveal: 'You do not want luxury—you want your calendar back.' },
      { label: 'Healthy Family', sub: 'All safe & close', zh: '家人安康', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'Your deepest anchor is protecting the people who shaped you.' },
    ],
  },
  {
    title: '1000 万美元现金 vs 永远不再精神内耗',
    hookEn: '$10,000,000 today OR never feel anxiety again?',
    category: 'life',
    gameplay: 'versus',
    platforms: ['tiktok', 'youtube_shorts'],
    conflictNote: '金钱诱惑 vs 精神解脱（美区高评论争议题）',
    ctaEn: 'A ($10M) or B (Zero Anxiety)? Comment why 👇',
    options: [
      { label: '$10,000,000 Cash', sub: 'Tax-free today', zh: '1000万现金', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: '80% say money cures their anxiety—until they realize wealth only upgrades what you worry about.' },
      { label: 'Zero Anxiety Ever', sub: 'Deep calm for life', zh: '永久零焦虑', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Choosing peace over $10M means your nervous system has carried way too much for too long.' },
    ],
  },
  {
    title: '别人暗中嫉妒你的真正特质是什么？',
    hookEn: 'What makes people secretly jealous of you?',
    category: 'personality',
    gameplay: 'scene_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'YouTube 40万+ 爆款母题：自我认同 + 社交隐形魅力',
    ctaEn: 'Pick the card that pulls your eye first — comment yours!',
    options: [
      { label: 'Quiet Aura', sub: 'Calm presence', zh: '松弛气场', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'You do not beg for attention, yet the whole room notices when you go silent.' },
      { label: 'Rare Skill', sub: 'Effortless mastery', zh: '稀缺天赋', imageUrl: `${CARD_HOST}life-mastery.webp`, reveal: 'People admire how easily you figure out things they struggle with for years.' },
      { label: 'Magnetic Humor', sub: 'Warm wit', zh: '迷人幽默', imageUrl: `${CARD_HOST}love-humor.webp`, reveal: 'You disarm tense rooms in one sentence—people wish they had your ease.' },
      { label: 'Clear Boundaries', sub: 'Unshakeable no', zh: '清醒边界', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'You walk away from disrespect without begging, and people secretly envy that power.' },
      { label: 'Self-Sufficiency', sub: 'Built your own life', zh: '独立底气', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'You never need rescuing—your independence makes insecure people uneasy.' },
      { label: 'Inner Purpose', sub: 'Knows their path', zh: '笃定目标', imageUrl: `${CARD_HOST}life-truth.webp`, reveal: 'While everyone chases trends, you move on your own timeline.' },
    ],
  },
  {
    title: '已读不回两小时，你第一秒的真实反应？',
    hookEn: 'Read 2 hours ago. No reply. Pick your instant instinct.',
    category: 'attachment',
    gameplay: 'pick_one',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '回避型 vs 焦虑型依恋核心触发瞬间',
    ctaEn: 'Which number called you out? Drop 01–04 below 👇',
    options: [
      { label: 'Pull Back First', sub: 'Mute & act cold', zh: '先冷淡撤退', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Avoidant reflex: you detach early so nobody gets the chance to disappoint you first.' },
      { label: 'Re-read Chat', sub: 'Check 12 times', zh: '反复翻聊天', imageUrl: `${CARD_HOST}love-future.webp`, reveal: 'Anxious spiral: silence feels like rejection until your brain gets proof you are still safe.' },
      { label: 'Overthink All Night', sub: 'Lose sleep', zh: '深夜内耗', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Fearful-avoidant loop: you crave closeness deeply, yet expect the floor to drop.' },
      { label: 'Keep Living', sub: 'Zero spiral', zh: '淡定做自己', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'Secure ground: a delayed text is just a busy day, never a verdict on your worth.' },
    ],
  },
  {
    title: '重启回 18 岁带记忆 vs 直接多活 10 年健康岁月',
    hookEn: 'Restart at 18 with today’s memory, OR +10 healthy years?',
    category: 'life',
    gameplay: 'versus',
    platforms: ['tiktok', 'youtube_shorts'],
    conflictNote: '遗憾执念 vs 当下珍惜（极易引发长评论讲故事）',
    ctaEn: 'Reset to 18 or +10 Healthy Years? Tell us why 👇',
    options: [
      { label: 'Reset to 18', sub: 'Keep all memories', zh: '带记忆回18岁', imageUrl: `${CARD_HOST}life-reset.webp`, reveal: 'Picking Reset usually means one specific choice—or one person—still lives rent-free in your mind.' },
      { label: '+10 Healthy Years', sub: 'Keep your life now', zh: '多活10年健康', imageUrl: `${CARD_HOST}life-youth.webp`, reveal: 'You refuse to erase who you became—you just want more sunrises with the people you love.' },
    ],
  },
  {
    title: '哪种人生剧本最匹配你的隐藏性格？',
    hookEn: 'Which life path actually matches your hidden personality?',
    category: 'personality',
    gameplay: 'scene_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: 'YouTube 高搜量人格职业/人生测试方向',
    ctaEn: 'Which card felt like your future? Write it in the comments!',
    options: [
      { label: 'Silent Builder', sub: 'Wealth & leverage', zh: '低调造富者', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'You hate performing for crowds—you prefer owning systems that pay you while you sleep.' },
      { label: 'Free Nomad', sub: 'Zero cages', zh: '自由漫游者', imageUrl: `${CARD_HOST}life-roam.webp`, reveal: 'A rigid routine kills your spirit faster than risk ever could.' },
      { label: 'Deep Craftsperson', sub: 'Top 0.1% skill', zh: '极致匠人', imageUrl: `${CARD_HOST}life-mastery.webp`, reveal: 'Mastery gives you peace—you lose track of time when creating something real.' },
      { label: 'Devoted Anchor', sub: 'Home & loyalty', zh: '深情守护者', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'Your highest achievement is building a warm table nobody ever wants to leave.' },
      { label: 'Calm Strategist', sub: 'Zero panic', zh: '冷静操盘手', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'When everyone panics, you slow down—that makes you a natural leader.' },
      { label: 'Meaning Seeker', sub: 'Leave a mark', zh: '使命探索者', imageUrl: `${CARD_HOST}life-truth.webp`, reveal: 'Money alone bores you—you need work that feels bigger than a paycheck.' },
    ],
  },
  {
    title: '第一眼最吸引你的画面，暴露你此刻最缺什么',
    hookEn: 'Pick the image your eyes hit FIRST—don’t overthink.',
    category: 'subconscious',
    gameplay: 'pick_one',
    platforms: ['tiktok', 'youtube_shorts'],
    conflictNote: '潜意识直觉选图 · 高完播重播机制',
    ctaEn: 'Pause on your card—was it painfully accurate? 👇',
    options: [
      { label: 'Warm Table', sub: 'Belonging', zh: '温暖餐桌', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'You look strong outside, but lately you are tired of carrying everything alone.' },
      { label: 'Open Horizon', sub: 'Escape', zh: '旷野远方', imageUrl: `${CARD_HOST}life-roam.webp`, reveal: 'You have outgrown an old routine or role—your nervous system is begging for a reset.' },
      { label: 'Still Water', sub: 'Relief', zh: '静谧时刻', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'You are not lazy—you are mentally overstimulated from staying hyper-alert.' },
      { label: 'Locked Hands', sub: 'Being chosen', zh: '坚定紧握', imageUrl: `${CARD_HOST}love-public.webp`, reveal: 'You are done with half-effort—you crave someone who shows up without games.' },
    ],
  },
  {
    title: '被疯狂偏爱 vs 拥有绝对自由，你选哪个？',
    hookEn: 'Be deeply worshipped by one person, OR total freedom forever?',
    category: 'love',
    gameplay: 'versus',
    platforms: ['tiktok', 'youtube_shorts'],
    conflictNote: '亲密渴望 vs 独立自由（男女观点极易对立）',
    ctaEn: 'Devotion or Freedom? Comment which side you’re on 👇',
    options: [
      { label: 'Total Devotion', sub: 'Chosen every day', zh: '极致偏爱', imageUrl: `${CARD_HOST}love-public.webp`, reveal: 'You are willing to risk vulnerability because being truly seen beats standing alone.' },
      { label: 'Complete Freedom', sub: 'Answer to nobody', zh: '绝对自由', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'Past compromises taught you that losing yourself is far scarier than being single.' },
    ],
  },
  {
    title: '感情里的 4 个底线，哪个最先让你彻底离开？',
    hookEn: 'Cut what you can forgive. Keep your #1 dealbreaker.',
    category: 'love',
    gameplay: 'elimination',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '恋爱雷区排序 · 极易引发共鸣转发',
    ctaEn: 'Which dealbreaker stayed last for you? 👇',
    options: [
      { label: 'Mixed Signals', sub: 'Hot then cold', zh: '忽冷忽热', imageUrl: `${CARD_HOST}love-future.webp`, reveal: 'Confusion is your biggest turn-off—you respect honesty even when it hurts.' },
      { label: 'Zero Effort', sub: 'All words, no action', zh: '光说不做', imageUrl: `${CARD_HOST}love-priority.webp`, reveal: 'You stop loving the moment you realize you are carrying the relationship solo.' },
      { label: 'Broken Loyalty', sub: 'Secret crosses', zh: '背叛隐瞒', imageUrl: `${CARD_HOST}love-loyalty.webp`, reveal: 'Once trust cracks, your heart locks the door permanently.' },
      { label: 'Constant Chaos', sub: 'No emotional peace', zh: '情绪内耗', imageUrl: `${CARD_HOST}love-calm.webp`, reveal: 'You want a partner, not a daily battlefield.' },
    ],
  },
  {
    title: '如果只剩最后 12 个月，先放弃哪一项？',
    hookEn: 'You have 12 months left. One must go right now.',
    category: 'human_nature',
    gameplay: 'elimination',
    platforms: ['tiktok', 'youtube_shorts', 'youtube_long'],
    conflictNote: '生命倒计时人性实验 · 瞬间击穿世俗焦虑',
    ctaEn: 'What stayed until the very end? 👇',
    options: [
      { label: 'Status & Money', sub: 'Dream wealth', zh: '名利财富', imageUrl: `${CARD_HOST}life-freedom.webp`, reveal: 'Notice how fast status drops when time becomes scarce.' },
      { label: 'Family Nights', sub: 'Every dinner together', zh: '家人相聚', imageUrl: `${CARD_HOST}life-friends.webp`, reveal: 'In the end, ordinary dinners turn out to be the whole point.' },
      { label: 'One True Love', sub: 'Unspoken devotion', zh: '灵魂伴侣', imageUrl: `${CARD_HOST}life-love.webp`, reveal: 'Being held by someone who truly knows you outlives every trophy.' },
      { label: 'Inner Peace', sub: 'Zero regrets', zh: '内心平静', imageUrl: `${CARD_HOST}life-calm.webp`, reveal: 'Leaving without bitterness is the quietest victory in human life.' },
    ],
  },
  {
    title: '感情里最让你瞬间窒息的 4 种时刻',
    hookEn: 'Which relationship moment makes your chest tighten fastest?',
    category: 'attachment',
    gameplay: 'scene_quiz',
    platforms: ['youtube_long', 'tiktok'],
    conflictNote: '依恋防御机制可视化（YouTube 情绪共鸣长片好题）',
    ctaEn: 'Which one hit closest to home? Comment 01–04 below.',
    options: [
      { label: 'Feeling Controlled', sub: 'Zero breathing room', zh: '被紧紧掌控', imageUrl: `${CARD_HOST}love-freedom.webp`, reveal: 'You equate micromanagement with losing yourself—autonomy keeps your love alive.' },
      { label: 'Sudden Silence', sub: 'Cold distance', zh: '突然冷暴力', imageUrl: `${CARD_HOST}love-future.webp`, reveal: 'Unexplained withdrawal triggers your alarm faster than an honest argument ever could.' },
      { label: 'Being Taken For Granted', sub: 'One-sided effort', zh: '付出被忽视', imageUrl: `${CARD_HOST}love-priority.webp`, reveal: 'You give generously until resentment quietly flips your switch off.' },
      { label: 'Opening Up Fully', sub: 'Being too seen', zh: '彻底敞开心扉', imageUrl: `${CARD_HOST}love-depth.webp`, reveal: 'You crave intimacy, yet letting someone see your unedited self feels terrifying.' },
    ],
  },
]);

const VALID_CATEGORIES = new Set(STUDIO_CATEGORIES.map((c) => c.id));
const VALID_GAMEPLAYS = new Set(STUDIO_GAMEPLAYS.map((g) => g.id));
const VALID_PLATFORMS = new Set(STUDIO_PLATFORMS.map((p) => p.id));
const VALID_LAYOUTS = new Set(STUDIO_LAYOUTS.map((l) => l.id));
const VALID_THEMES = new Set(STUDIO_THEMES.map((t) => t.id));
const VALID_MONETIZATION_GOALS = new Set(STUDIO_MONETIZATION_GOALS.map((g) => g.id));
const VALID_INTERACTION_ORIGINS = new Set(STUDIO_INTERACTION_ORIGINS.map((o) => o.id));
const VALID_RATIOS = new Set(['9:16', '16:9']);
const VALID_STATUSES = new Set(['draft', 'ready', 'archived']);
const VALID_SOURCES = new Set(['seed', 'manual', 'ai', 'benchmark']);
const VALID_FONTS = new Set(['editorial', 'bold_sans', 'serif']);

function check(ok, message = '参数无效', statusCode = 400) {
  if (!ok) throw Object.assign(new Error(message), { statusCode });
}

function isAllowedAdmin(user) {
  return Boolean(user && user.role === 'admin' && user.sidebarModules?.includes('psychology-studio'));
}

function assertSameOrigin(request, url) {
  const origin = request.headers.get('origin');
  const secFetchSite = request.headers.get('sec-fetch-site');
  check(!origin || origin === url.origin, '请求来源无效', 403);
  check(secFetchSite !== 'cross-site', '跨站请求被拒绝', 403);
}

function safeImageUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^https:\/\/[^\s"'<>]+$/i.test(value)) return value.slice(0, 600);
  if (/^\/[a-zA-Z0-9/_\-.]+$/.test(value)) return value.slice(0, 300);
  return '';
}

function pickLibraryImage(seedText, index = 0) {
  const text = String(seedText || '').toLowerCase();
  const match = STUDIO_CARD_LIBRARY.find((card) => card.tags.some((t) => text.includes(t)));
  if (match) return match.url;
  return STUDIO_CARD_LIBRARY[index % STUDIO_CARD_LIBRARY.length].url;
}

export function normalizeOptions(rawOptions, fallbackCategory = 'love') {
  check(Array.isArray(rawOptions) && rawOptions.length >= 2 && rawOptions.length <= 10, '每道选题需要 2 到 10 个选项卡片');
  return rawOptions.map((item, idx) => {
    const label = String(item?.label || '').trim().slice(0, 48);
    check(label.length >= 1, `第 ${idx + 1} 张卡片缺少英文短标题`);
    const sub = String(item?.sub || '').trim().slice(0, 64);
    const zh = String(item?.zh || '').trim().slice(0, 40);
    const reveal = String(item?.reveal || '').trim().slice(0, 260);
    const twist = String(item?.twist || '').trim().slice(0, 220);
    const imageUrl = safeImageUrl(item?.imageUrl) || pickLibraryImage(`${fallbackCategory} ${label} ${sub}`, idx);
    return { label, sub, zh, imageUrl, reveal, twist };
  });
}

function normalizePlatforms(raw) {
  const list = Array.isArray(raw) ? raw.map((p) => String(p || '').trim()).filter((p) => VALID_PLATFORMS.has(p)) : [];
  return list.length ? [...new Set(list)] : ['tiktok', 'youtube_shorts'];
}

export function normalizeTemplateConfig(raw = {}, layout = 'grid_elimination') {
  const layoutMeta = getLayoutMeta(layout);
  const clampNum = (v, min, max, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
  };
  const isYt = layoutMeta.defaultRatio === '16:9';
  const defaultBadgeMap = {
    yt_this_or_that: 'THIS OR THAT',
    yt_ranked_reveal: 'PSYCHOLOGY RANKING',
    yt_card_cut: 'LIFE CUT CHALLENGE',
    vertical_midform_quiz: '60s SCORE QUIZ',
    budget_auction_card: '$1,000,000 LIFE AUCTION',
  };
  const defaultStampMap = {
    versus_duel: 'VS',
    yt_this_or_that: 'OR',
    yt_score_quiz: 'POINTS',
    yt_ranked_reveal: 'TOP',
    vertical_midform_quiz: 'PTS',
    budget_auction_card: 'CLAIMED',
  };
  const defaultBadge = defaultBadgeMap[layoutMeta.id] || (isYt ? 'PERSONALITY QUIZ' : 'ONE HAS TO GO');
  const defaultStamp = defaultStampMap[layoutMeta.id] || 'CUT';
  const interactionOrigin = VALID_INTERACTION_ORIGINS.has(String(raw?.interactionOrigin || ''))
    ? String(raw.interactionOrigin)
    : (layoutMeta.interactionOrigin || 'native');
  const monetizationGoal = VALID_MONETIZATION_GOALS.has(String(raw?.monetizationGoal || ''))
    ? String(raw.monetizationGoal)
    : (layoutMeta.defaultMonetizationGoal || 'growth');
  return {
    interactionOrigin,
    monetizationGoal,
    badgeText: String(raw?.badgeText || defaultBadge).trim().slice(0, 40),
    hookSec: clampNum(raw?.hookSec, 1.0, 6.0, 2.2),
    countdownSec: clampNum(raw?.countdownSec, 1.5, 10.0, isYt ? 5.2 : 3.5),
    revealSec: clampNum(raw?.revealSec, 1.5, 8.0, 3.0),
    ctaSec: clampNum(raw?.ctaSec, 1.5, 6.0, 3.0),
    cardRadius: Math.round(clampNum(raw?.cardRadius, 0, 28, 16)),
    showProgressBar: raw?.showProgressBar !== false,
    showTickSound: raw?.showTickSound !== false,
    stampText: String(raw?.stampText || defaultStamp).trim().slice(0, 20),
    fontStyle: VALID_FONTS.has(String(raw?.fontStyle || '')) ? String(raw.fontStyle) : 'editorial',
    ctaOverride: String(raw?.ctaOverride || '').trim().slice(0, 120),
  };
}

function parseJsonSafe(raw, fallback) {
  try {
    return JSON.parse(String(raw || ''));
  } catch {
    return fallback;
  }
}

function formatTopicRow(row) {
  return {
    id: row.id,
    title: row.title,
    hookEn: row.hook_en,
    category: row.category,
    gameplay: row.gameplay,
    platforms: parseJsonSafe(row.platforms_json, ['tiktok']),
    conflictNote: row.conflict_note || '',
    options: parseJsonSafe(row.options_json, []),
    ctaEn: row.cta_en || '',
    source: row.source || 'manual',
    status: row.status || 'ready',
    usedCount: Number(row.used_count || 0),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  };
}

function formatTemplateRow(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    platform: row.platform || 'tiktok',
    ratio: row.ratio || '9:16',
    layout: row.layout || 'grid_elimination',
    theme: row.theme || 'warm_linen',
    config: normalizeTemplateConfig(parseJsonSafe(row.config_json, {}), row.layout),
    isBuiltin: Boolean(row.is_builtin),
    builtinKey: row.builtin_key || '',
    enabled: Boolean(row.enabled),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  };
}

export async function ensureStudioSeeded(db, ownerId) {
  const seedKeyV3 = `psychology-studio-seeded:v3:${ownerId}`;
  const seededV3 = await kvGet(db, seedKeyV3, null);
  if (seededV3?.done) return;

  const stamp = now();
  const stmts = [];
  const existingTemplates = await db
    .prepare('SELECT id, builtin_key, is_builtin FROM psychology_studio_templates WHERE owner_id = ? AND deleted_at = 0')
    .bind(ownerId)
    .all();
  const existingRows = existingTemplates.results || [];
  const existingTopics = await db
    .prepare('SELECT title FROM psychology_studio_topics WHERE owner_id = ? AND deleted_at = 0')
    .bind(ownerId)
    .all();
  const existingTopicTitles = new Set((existingTopics.results || []).map((r) => r.title));

  // Sync the 5 horizontal (H01–H05) + 5 vertical (V01–V05) built-in templates cleanly while preserving custom templates
  const legacyBuiltinMap = {
    't01-grid-elimination': 'v01-grid-elimination',
    't02-versus-duel': 'v02-versus-duel',
    't03-yt-linen-quiz': 'h03-yt-linen-quiz',
    't04-pick-card-reveal': 'v03-pick-card-reveal',
  };
  const builtinByKey = new Map();
  for (const row of existingRows) {
    if (!row.is_builtin) continue;
    const normalizedKey = legacyBuiltinMap[row.builtin_key] || row.builtin_key;
    builtinByKey.set(normalizedKey, row.id);
  }
  DEFAULT_TEMPLATES.forEach((tpl, idx) => {
    const ts = stamp - idx * 1000;
    const matchId = builtinByKey.get(tpl.builtinKey);
    if (matchId) {
      stmts.push(
        db.prepare(`
          UPDATE psychology_studio_templates
          SET name = ?, description = ?, platform = ?, ratio = ?, layout = ?, theme = ?, config_json = ?, builtin_key = ?, updated_at = ?
          WHERE id = ? AND owner_id = ?
        `).bind(tpl.name, tpl.description, tpl.platform, tpl.ratio, tpl.layout, tpl.theme, JSON.stringify(tpl.config), tpl.builtinKey, ts, matchId, ownerId)
      );
    } else {
      stmts.push(
        db.prepare(`
          INSERT INTO psychology_studio_templates
            (id, owner_id, name, description, platform, ratio, layout, theme, config_json, is_builtin, builtin_key, enabled, created_at, updated_at, deleted_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, 0)
        `).bind(
          `tpl-${crypto.randomUUID().slice(0, 12)}`,
          ownerId,
          tpl.name,
          tpl.description,
          tpl.platform,
          tpl.ratio,
          tpl.layout,
          tpl.theme,
          JSON.stringify(tpl.config),
          tpl.builtinKey,
          ts,
          ts,
        )
      );
    }
  });

  // Seed topics for fresh accounts, or append new v2/v3 showcase topics on upgrade without restoring deleted items
  const upgradeTopics = [...YT_VIRAL_TOPICS, ...V3_EXTRA_TOPICS];
  const topicsToInsert = existingTopicTitles.size === 0
    ? DEFAULT_TOPICS
    : upgradeTopics.filter((t) => !existingTopicTitles.has(t.title));

  topicsToInsert.forEach((topic, idx) => {
    const ts = stamp - idx * 1000;
    stmts.push(
      db.prepare(`
        INSERT INTO psychology_studio_topics
          (id, owner_id, title, hook_en, category, gameplay, platforms_json, conflict_note, options_json, cta_en, source, status, used_count, created_at, updated_at, deleted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', 'ready', 0, ?, ?, 0)
      `).bind(
        `top-${crypto.randomUUID().slice(0, 12)}`,
        ownerId,
        topic.title,
        topic.hookEn,
        topic.category,
        topic.gameplay,
        JSON.stringify(topic.platforms),
        topic.conflictNote,
        JSON.stringify(topic.options),
        topic.ctaEn,
        ts,
        ts,
      )
    );
  });

  if (stmts.length) await db.batch(stmts);
  await kvSet(db, seedKeyV3, { done: true, seededAt: stamp });
}

async function listTopics(db, ownerId) {
  const res = await db
    .prepare('SELECT * FROM psychology_studio_topics WHERE owner_id = ? AND deleted_at = 0 ORDER BY updated_at DESC, created_at DESC LIMIT 300')
    .bind(ownerId)
    .all();
  return (res.results || []).map(formatTopicRow);
}

async function listTemplates(db, ownerId) {
  const res = await db
    .prepare('SELECT * FROM psychology_studio_templates WHERE owner_id = ? AND deleted_at = 0 ORDER BY is_builtin DESC, updated_at DESC LIMIT 100')
    .bind(ownerId)
    .all();
  return (res.results || []).map(formatTemplateRow);
}

async function generateAiTopics(env, ownerId, body = {}) {
  const apiKey = String(env.KIE_API_KEY || '').trim();
  check(Boolean(apiKey), '未配置 KIE_API_KEY，暂无法调用 AI 批量出题（可先手动新建选题）。', 503);
  const category = VALID_CATEGORIES.has(body.category) ? body.category : 'love';
  const gameplay = VALID_GAMEPLAYS.has(body.gameplay) ? body.gameplay : 'elimination';
  const count = Math.max(1, Math.min(5, Number.parseInt(body.count, 10) || 3));
  const direction = String(body.direction || '').trim().slice(0, 240);
  const platforms = normalizePlatforms(body.platforms);
  const optionTarget = ['versus', 'this_or_that'].includes(gameplay) ? 2 : ['scene_quiz', 'score_quiz'].includes(gameplay) ? 6 : 4;
  const catLabel = STUDIO_CATEGORIES.find((c) => c.id === category)?.label || category;
  const gpLabel = STUDIO_GAMEPLAYS.find((g) => g.id === gameplay)?.label || gameplay;

  const system = [
    'You are a viral TikTok & YouTube psychology quiz producer for English-speaking US audiences.',
    'Return ONLY a valid JSON object: {"topics":[{ "title":"中文管理标题(20字内)", "hookEn":"Punchy English hook (<=75 chars)", "conflictNote":"中文核心冲突说明(35字内)", "ctaEn":"Short English comment CTA (<=65 chars)", "options":[{"label":"2-3 word English title","sub":"2-4 word subtitle","zh":"4字中文","reveal":"One sharp, relatable non-clinical English psychological insight (<=130 chars)"}] }]}.',
    'Rules: Pure entertainment & self-reflection framing. ZERO medical/clinical diagnosis claims. High emotional curiosity, loss aversion, and comment-section debate potential.',
    `Generate exactly ${count} distinct topics. Each topic must have exactly ${optionTarget} options.`,
  ].join('\n');

  const userPrompt = JSON.stringify({
    category: catLabel,
    gameplay: gpLabel,
    targetPlatforms: platforms,
    extraDirection: direction || 'US TikTok / YouTube viral psychology quiz angle',
    count,
    optionsPerTopic: optionTarget,
  });

  const response = await (env.fetch || fetch)('https://api.kie.ai/gemini-3-8-flash-openai/v1/chat/completions', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(120000),
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      stream: false,
      include_thoughts: false,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  check(response.ok, `AI 出题服务返回 HTTP ${response.status}，请稍后重试。`, 502);
  const data = await response.json().catch(() => ({}));
  const content = String(data?.choices?.[0]?.message?.content || '');
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  check(start >= 0 && end > start, 'AI 未返回有效 JSON 格式，请重试。', 502);

  let parsed;
  try {
    parsed = JSON.parse(content.slice(start, end + 1));
  } catch {
    throw Object.assign(new Error('AI 返回内容解析失败，请重试。'), { statusCode: 502 });
  }
  check(Array.isArray(parsed?.topics) && parsed.topics.length >= 1, 'AI 返回的选题列表为空。', 502);

  const stamp = now();
  const created = [];
  const stmts = [];
  for (let i = 0; i < Math.min(count, parsed.topics.length); i += 1) {
    const raw = parsed.topics[i] || {};
    const title = String(raw.title || raw.hookEn || '').trim().slice(0, 90);
    const hookEn = String(raw.hookEn || '').trim().slice(0, 140);
    if (!title || !hookEn || !Array.isArray(raw.options) || raw.options.length < 2) continue;
    const options = normalizeOptions(raw.options.slice(0, 10), category);
    const conflictNote = String(raw.conflictNote || '').trim().slice(0, 180);
    const ctaEn = String(raw.ctaEn || 'Comment your pick below 👇').trim().slice(0, 120);
    const id = `top-${crypto.randomUUID().slice(0, 12)}`;
    const ts = stamp + i;
    stmts.push(
      env.DB.prepare(`
        INSERT INTO psychology_studio_topics
          (id, owner_id, title, hook_en, category, gameplay, platforms_json, conflict_note, options_json, cta_en, source, status, used_count, created_at, updated_at, deleted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai', 'ready', 0, ?, ?, 0)
      `).bind(id, ownerId, title, hookEn, category, gameplay, JSON.stringify(platforms), conflictNote, JSON.stringify(options), ctaEn, ts, ts)
    );
    created.push({
      id,
      title,
      hookEn,
      category,
      gameplay,
      platforms,
      conflictNote,
      options,
      ctaEn,
      source: 'ai',
      status: 'ready',
      usedCount: 0,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  check(stmts.length > 0, 'AI 返回的选题结构不完整，请重试。', 502);
  await env.DB.batch(stmts);
  return created;
}

function formatRenderRow(row) {
  const ready = row.status === 'done' && Boolean(row.video_asset_id);
  const sourceId = row.video_source_id || '';
  const importSource = row.import_source || 'psych-studio-growth';
  return {
    id: row.id,
    topicId: row.topic_id,
    templateId: row.template_id,
    jobId: row.job_id,
    monetizationGoal: row.monetization_goal || 'growth',
    interactionOrigin: row.interaction_origin || 'native',
    platform: row.platform || 'tiktok',
    ratio: row.ratio || '9:16',
    width: Number(row.width || 1080),
    height: Number(row.height || 1920),
    durationSec: Number(row.duration_sec || 0),
    title: row.title || '',
    caption: row.caption || '',
    status: row.status || 'queued',
    percent: Number(row.percent || 0),
    message: row.message || '',
    error: row.error || '',
    videoAssetId: row.video_asset_id || '',
    videoSourceId: sourceId,
    importSource,
    previewUrl: ready ? `/api/psychology-video-hits/ready/media/${encodeURIComponent(row.video_asset_id)}/file` : '',
    publishLinks: ready ? {
      tiktokNormal: sourceId ? `/psychology-publish?create=normal&readySource=${encodeURIComponent(sourceId)}&readyVersion=1&readyRevision=1&readyType=video&trackId=${encodeURIComponent(importSource)}` : '/psychology-publish?create=normal',
      tiktokOne: sourceId ? `/tiktok-one?readySource=${encodeURIComponent(sourceId)}&readyVersion=1&readyRevision=1&readyType=video` : '/tiktok-one',
      youtube: `/youtube?asset=${encodeURIComponent(row.video_asset_id)}`,
      materialLibrary: `/psychology-video-hits?importSource=${encodeURIComponent(importSource)}`,
    } : null,
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  };
}

async function listRenders(db, ownerId) {
  try {
    const res = await db
      .prepare('SELECT * FROM psychology_studio_renders WHERE owner_id = ? ORDER BY created_at DESC LIMIT 80')
      .bind(ownerId)
      .all();
    return (res.results || []).map(formatRenderRow);
  } catch (err) {
    // Graceful degradation before 0104 migration runs in older fixtures
    if (/no such table/i.test(String(err?.message || err))) return [];
    throw err;
  }
}

async function getWorkerStatusSummary(db) {
  const status = await kvGet(db, 'factory-worker-status', null);
  const lastSeenAt = Number(status?.lastSeenAt || 0);
  const online = Boolean(lastSeenAt && Date.now() - lastSeenAt < 10 * 60 * 1000);
  return {
    online,
    workerId: String(status?.workerId || ''),
    lastSeenAt,
    message: online ? (status?.message || '本机渲染工人在线') : '未检测到在线渲染工人机（任务已排队，启动本机工人后会自动拉单出片）',
  };
}

function buildRenderCaption(topic, tpl, monetizationGoal, ctaText) {
  const tagsByGoal = {
    growth: '#psychologytest #personalityquiz #whichone #relatable #psychology',
    ad_revenue: '#personalityquiz #psychologyquiz #mindtest #selfdiscovery #quiztime',
    site_traffic: '#deeppersonaai #personalitytest #attachmentstyle #psychologytest #selfdiscovery',
  };
  const tags = tagsByGoal[monetizationGoal] || tagsByGoal.growth;
  return `${topic.hookEn}\n\n${ctaText}\n\n${tags}`.slice(0, 2000);
}

export async function syncStudioRenderFromJob(db, job) {
  if (!job || job.type !== 'psychology-studio-render') return;
  try {
    const existing = await db.prepare('SELECT id, status, video_asset_id FROM psychology_studio_renders WHERE job_id = ?').bind(job.id).first();
    if (!existing) return;
    // Once video_asset_id is committed via upload, never downgrade done back to running
    if (existing.status === 'done' && existing.video_asset_id) return;
    const status = String(job.status || 'running');
    const percent = Math.max(0, Math.min(100, Number(job.percent || 0)));
    const message = String(job.message || '').slice(0, 300);
    const error = String(job.error || '').slice(0, 500);
    await db.prepare(`
      UPDATE psychology_studio_renders
      SET status = ?, percent = ?, message = ?, error = ?, updated_at = ?
      WHERE id = ? AND (status <> 'done' OR video_asset_id = '')
    `).bind(status, percent, message, error, now(), existing.id).run();
  } catch (err) {
    if (!/no such table/i.test(String(err?.message || err))) {
      console.error('syncStudioRenderFromJob', err?.message || err);
    }
  }
}

export async function handleStudioWorkerUpload(request, env, url) {
  const match = url.pathname.match(/^\/api\/worker\/psychology-studio-renders\/([^/]+)\/upload$/);
  if (!match) return null;
  if (request.method !== 'PUT') return errorJson('请使用 PUT 上传成片 MP4。', 405);
  if (!env.ARCHIVE) return errorJson('成片 R2 存储尚未配置。', 503);

  const renderId = decodeURIComponent(match[1]);
  const db = env.DB;
  const renderRow = await db.prepare('SELECT * FROM psychology_studio_renders WHERE id = ?').bind(renderId).first();
  if (!renderRow) return errorJson('找不到对应的心理学渲染任务。', 404);
  if (renderRow.status === 'done' && renderRow.video_asset_id) {
    return json({ ok: true, duplicate: true, videoAssetId: renderRow.video_asset_id, videoSourceId: renderRow.video_source_id });
  }

  const user = await videoHitUser(db, { id: renderRow.owner_id });
  const size = Number(request.headers.get('X-File-Size') || request.headers.get('content-length') || 0);
  const digest = String(request.headers.get('X-Content-SHA256') || '').toLowerCase();
  const rawName = String(request.headers.get('X-File-Name') || `${renderRow.id}.mp4`);
  let fileName = rawName;
  try { fileName = decodeURIComponent(rawName); } catch {}
  if (!fileName.toLowerCase().endsWith('.mp4')) fileName = `${renderRow.id}.mp4`;
  const durationSec = Number(request.headers.get('X-Video-Duration') || renderRow.duration_sec || 0);
  const width = Math.max(0, Number(request.headers.get('X-Video-Width') || renderRow.width || 0));
  const height = Math.max(0, Number(request.headers.get('X-Video-Height') || renderRow.height || 0));

  const videoId = crypto.randomUUID();
  const putUrl = new URL(`${url.origin}/api/psychology-video-hits/videos/${videoId}`);
  const putReq = new Request(putUrl, {
    method: 'PUT',
    body: request.body,
    duplex: 'half',
    headers: {
      'Content-Type': 'video/mp4',
      'X-File-Size': String(size),
      'X-File-Name': encodeURIComponent(fileName),
      'X-Content-SHA256': digest,
    },
  });
  const putRes = await handleVideoHitVideos(putReq, env, putUrl, { user });
  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    return errorJson(errBody.error || '成片写入 R2 失败。', putRes.status || 502);
  }

  const stamp = now();
  const sourceId = `vh-${videoId.replaceAll('-', '')}`;
  const goalMeta = getGoalMeta(renderRow.monetization_goal);
  const importSource = renderRow.import_source || goalMeta.importSource;
  const versionName = `${renderRow.ratio} · ${goalMeta.shortLabel}`;
  const metaJson = JSON.stringify({
    studioRenderId: renderRow.id,
    topicId: renderRow.topic_id,
    templateId: renderRow.template_id,
    monetizationGoal: renderRow.monetization_goal,
    interactionOrigin: renderRow.interaction_origin,
    ratio: renderRow.ratio,
    width,
    height,
    durationSec,
  });

  await db.batch([
    db.prepare(`
      INSERT INTO psychology_video_hits
        (id, owner_id, external_id, video_url, title, caption, script, video_data_json, created_at, updated_at, import_source)
      VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)
    `).bind(sourceId, user.id, renderRow.id, `${putUrl.href}/file`, renderRow.title, renderRow.caption, metaJson, stamp, stamp, importSource),
    guard(db),
    db.prepare(`
      INSERT INTO psychology_video_hit_versions
        (source_id, version, name, title, caption, script, enabled, input_mode, video_asset_id, created_at, updated_at)
      VALUES (?, 1, ?, ?, ?, '', 1, 'video', ?, ?, ?)
    `).bind(sourceId, versionName, renderRow.title, renderRow.caption, videoId, stamp, stamp),
    guard(db),
    ...assetPin(db, user, videoId, 'video'),
    db.prepare(`
      UPDATE psychology_studio_renders
      SET status = 'done', percent = 100, message = ?, error = '', video_asset_id = ?, video_source_id = ?, duration_sec = ?, width = ?, height = ?, updated_at = ?
      WHERE id = ?
    `).bind('已渲染完成并入库，可直接发布到 TikTok / YouTube', videoId, sourceId, durationSec, width || renderRow.width, height || renderRow.height, stamp, renderRow.id),
  ]);

  return json({
    ok: true,
    renderId: renderRow.id,
    videoAssetId: videoId,
    videoSourceId: sourceId,
    importSource,
    previewUrl: `/api/psychology-video-hits/ready/media/${encodeURIComponent(videoId)}/file`,
  }, 201);
}

export async function handlePsychologyStudio(request, env, url, session) {
  const pathname = url.pathname;
  if (pathname !== STUDIO_API_BASE && !pathname.startsWith(`${STUDIO_API_BASE}/`)) return null;
  if (!session?.user) return errorJson('请先登录。', 401);
  if (!isAllowedAdmin(session.user)) return errorJson('需要管理员且已开启「心理学中心」权限。', 403);

  const db = env.DB;
  const ownerId = session.user.id;
  const method = request.method;
  const sub = pathname.slice(STUDIO_API_BASE.length) || '/';

  if (method !== 'GET' && method !== 'HEAD') {
    assertSameOrigin(request, url);
  }

  // Bootstrap: seed defaults once, return full studio catalog + user records + recent renders
  if (method === 'GET' && (sub === '/' || sub === '/bootstrap')) {
    await ensureStudioSeeded(db, ownerId);
    const [topics, templates, renders, workerStatus] = await Promise.all([
      listTopics(db, ownerId),
      listTemplates(db, ownerId),
      listRenders(db, ownerId),
      getWorkerStatusSummary(db),
    ]);
    return json({
      topics,
      templates,
      renders,
      workerStatus,
      categories: STUDIO_CATEGORIES,
      gameplays: STUDIO_GAMEPLAYS,
      platforms: STUDIO_PLATFORMS,
      layouts: STUDIO_LAYOUTS,
      themes: STUDIO_THEMES,
      monetizationGoals: STUDIO_MONETIZATION_GOALS,
      interactionOrigins: STUDIO_INTERACTION_ORIGINS,
      cardLibrary: STUDIO_CARD_LIBRARY,
      aiConfigured: Boolean(String(env.KIE_API_KEY || '').trim()),
    });
  }

  // List Render Queue
  if (method === 'GET' && sub === '/renders') {
    const [renders, workerStatus] = await Promise.all([listRenders(db, ownerId), getWorkerStatusSummary(db)]);
    return json({ renders, workerStatus });
  }

  // Enqueue 1 to 10 MP4 Renders (Topic × Template × Monetization Goal -> local Remotion worker -> Material Library)
  if (method === 'POST' && sub === '/renders') {
    const body = await readJson(request);
    const templateId = String(body.templateId || '').trim();
    check(Boolean(templateId), '请选择要用于渲染的视频模板');
    const tplRow = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(templateId, ownerId).first();
    check(Boolean(tplRow), '找不到指定的视频模板', 404);
    const tpl = formatTemplateRow(tplRow);

    const rawTopicIds = Array.isArray(body.topicIds) ? body.topicIds : (body.topicId ? [body.topicId] : []);
    const topicIds = [...new Set(rawTopicIds.map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 10);
    check(topicIds.length >= 1, '请至少选择 1 道选题');

    const monetizationGoal = VALID_MONETIZATION_GOALS.has(String(body.monetizationGoal || ''))
      ? String(body.monetizationGoal)
      : (tpl.config.monetizationGoal || getLayoutMeta(tpl.layout).defaultMonetizationGoal || 'growth');
    const goalMeta = getGoalMeta(monetizationGoal);
    const roundsOverride = Math.max(0, Math.min(12, Number.parseInt(body.rounds, 10) || 0));
    const ctaOverride = body.ctaOverride !== undefined ? String(body.ctaOverride || '').trim().slice(0, 120) : tpl.config.ctaOverride;
    const width = tpl.ratio === '16:9' ? 1920 : 1080;
    const height = tpl.ratio === '16:9' ? 1080 : 1920;

    const effectiveTpl = {
      ...tpl,
      config: { ...tpl.config, monetizationGoal, ctaOverride },
    };

    const createdRenders = [];
    for (const topicId of topicIds) {
      const topicRow = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(topicId, ownerId).first();
      check(Boolean(topicRow), `找不到选题 ${topicId}`, 404);
      const topic = formatTopicRow(topicRow);

      const sb = buildStudioStoryboard(effectiveTpl, [topic], {
        monetizationGoal,
        roundsOverride,
        cardLibrary: STUDIO_CARD_LIBRARY,
        previewMode: false,
      });

      const renderId = `psr-${crypto.randomUUID().slice(0, 12)}`;
      const title = `${topic.hookEn}`.slice(0, 120);
      const caption = buildRenderCaption(topic, effectiveTpl, monetizationGoal, sb.ctaText);
      const spec = {
        schema: 'psychology-studio-render-v2',
        renderId,
        monetizationGoal,
        interactionOrigin: effectiveTpl.config.interactionOrigin || 'native',
        importSource: goalMeta.importSource,
        platform: effectiveTpl.platform,
        ratio: effectiveTpl.ratio,
        resolution: { width, height, fps: 30 },
        template: {
          id: effectiveTpl.id,
          name: effectiveTpl.name,
          layout: effectiveTpl.layout,
          theme: effectiveTpl.theme,
          config: effectiveTpl.config,
        },
        topic: {
          id: topic.id,
          title: topic.title,
          hookEn: topic.hookEn,
          category: topic.category,
          ctaEn: sb.ctaText,
          options: topic.options,
        },
        storyboard: sb,
      };

      const job = await enqueueJob(db, {
        type: 'psychology-studio-render',
        title: `心理学出片 · ${topic.title.slice(0, 24)} (${effectiveTpl.ratio})`,
        payload: {
          renderId,
          topicId: topic.id,
          templateId: effectiveTpl.id,
          monetizationGoal,
          importSource: goalMeta.importSource,
          spec,
        },
        createdBy: session.user.username,
      });

      const stamp = now();
      await db.batch([
        db.prepare(`
          INSERT INTO psychology_studio_renders
            (id, owner_id, topic_id, template_id, job_id, monetization_goal, interaction_origin, platform, ratio, width, height, duration_sec, title, caption, spec_json, status, percent, message, error, video_asset_id, video_source_id, import_source, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 2, '已进入渲染队列，等待本机工人合成 MP4', '', '', '', ?, ?, ?)
        `).bind(
          renderId,
          ownerId,
          topic.id,
          effectiveTpl.id,
          job.id,
          monetizationGoal,
          effectiveTpl.config.interactionOrigin || 'native',
          effectiveTpl.platform,
          effectiveTpl.ratio,
          width,
          height,
          sb.totalSec,
          title,
          caption,
          JSON.stringify(spec),
          goalMeta.importSource,
          stamp,
          stamp,
        ),
        db.prepare('UPDATE psychology_studio_topics SET used_count = used_count + 1, updated_at = ? WHERE id = ? AND owner_id = ?').bind(stamp, topic.id, ownerId),
      ]);

      const saved = await db.prepare('SELECT * FROM psychology_studio_renders WHERE id = ?').bind(renderId).first();
      createdRenders.push(formatRenderRow(saved));
    }

    const workerStatus = await getWorkerStatusSummary(db);
    return json({ ok: true, renders: createdRenders, workerStatus }, 201);
  }

  // Cancel a queued/running render
  const cancelRenderMatch = sub.match(/^\/renders\/([^/]+)\/cancel$/);
  if (method === 'POST' && cancelRenderMatch) {
    const renderId = decodeURIComponent(cancelRenderMatch[1]);
    const existing = await db.prepare('SELECT * FROM psychology_studio_renders WHERE id = ? AND owner_id = ?').bind(renderId, ownerId).first();
    check(Boolean(existing), '找不到该渲染任务', 404);
    check(['queued', 'running'].includes(existing.status), '只有排队中或渲染中的任务可以取消', 409);
    await cancelJob(db, existing.job_id);
    await db.prepare("UPDATE psychology_studio_renders SET status = 'cancelled', message = '已手动取消', updated_at = ? WHERE id = ?").bind(now(), renderId).run();
    return json({ ok: true, id: renderId });
  }

  // AI Generate Topics
  if (method === 'POST' && sub === '/topics/generate') {
    const body = await readJson(request);
    const created = await generateAiTopics(env, ownerId, body);
    return json({ ok: true, topics: created }, 201);
  }

  // Create Topic
  if (method === 'POST' && sub === '/topics') {
    const body = await readJson(request);
    const title = String(body.title || '').trim().slice(0, 90);
    const hookEn = String(body.hookEn || '').trim().slice(0, 140);
    check(title.length >= 2, '请输入中文选题标题（至少 2 个字）');
    check(hookEn.length >= 4, '请输入英文开头钩子 Hook（至少 4 个字符）');
    const category = VALID_CATEGORIES.has(body.category) ? body.category : 'love';
    const gameplay = VALID_GAMEPLAYS.has(body.gameplay) ? body.gameplay : 'elimination';
    const platforms = normalizePlatforms(body.platforms);
    const conflictNote = String(body.conflictNote || '').trim().slice(0, 180);
    const ctaEn = String(body.ctaEn || 'Comment your pick below 👇').trim().slice(0, 120);
    const status = VALID_STATUSES.has(body.status) ? body.status : 'ready';
    const source = VALID_SOURCES.has(body.source) ? body.source : 'manual';
    const options = normalizeOptions(body.options, category);
    const id = `top-${crypto.randomUUID().slice(0, 12)}`;
    const stamp = now();
    await db.prepare(`
      INSERT INTO psychology_studio_topics
        (id, owner_id, title, hook_en, category, gameplay, platforms_json, conflict_note, options_json, cta_en, source, status, used_count, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0)
    `).bind(id, ownerId, title, hookEn, category, gameplay, JSON.stringify(platforms), conflictNote, JSON.stringify(options), ctaEn, source, status, stamp, stamp).run();
    const saved = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ?').bind(id, ownerId).first();
    return json({ ok: true, topic: formatTopicRow(saved) }, 201);
  }

  // Duplicate Topic
  const dupTopicMatch = sub.match(/^\/topics\/([^/]+)\/duplicate$/);
  if (method === 'POST' && dupTopicMatch) {
    const srcId = decodeURIComponent(dupTopicMatch[1]);
    const existing = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(srcId, ownerId).first();
    check(Boolean(existing), '找不到要复制的选题', 404);
    const id = `top-${crypto.randomUUID().slice(0, 12)}`;
    const stamp = now();
    const copyTitle = `${existing.title}（副本）`.slice(0, 90);
    await db.prepare(`
      INSERT INTO psychology_studio_topics
        (id, owner_id, title, hook_en, category, gameplay, platforms_json, conflict_note, options_json, cta_en, source, status, used_count, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'ready', 0, ?, ?, 0)
    `).bind(id, ownerId, copyTitle, existing.hook_en, existing.category, existing.gameplay, existing.platforms_json, existing.conflict_note, existing.options_json, existing.cta_en, stamp, stamp).run();
    const saved = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ?').bind(id, ownerId).first();
    return json({ ok: true, topic: formatTopicRow(saved) }, 201);
  }

  // Update / Delete Topic
  const topicMatch = sub.match(/^\/topics\/([^/]+)$/);
  if (topicMatch) {
    const topicId = decodeURIComponent(topicMatch[1]);
    const existing = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(topicId, ownerId).first();
    check(Boolean(existing), '找不到该选题', 404);

    if (method === 'DELETE') {
      await db.prepare('UPDATE psychology_studio_topics SET deleted_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?').bind(now(), now(), topicId, ownerId).run();
      return json({ ok: true, id: topicId });
    }
    if (method === 'PATCH') {
      const body = await readJson(request);
      const title = body.title !== undefined ? String(body.title).trim().slice(0, 90) : existing.title;
      const hookEn = body.hookEn !== undefined ? String(body.hookEn).trim().slice(0, 140) : existing.hook_en;
      check(title.length >= 2, '中文选题标题至少 2 个字');
      check(hookEn.length >= 4, '英文开头钩子至少 4 个字符');
      const category = body.category !== undefined && VALID_CATEGORIES.has(body.category) ? body.category : existing.category;
      const gameplay = body.gameplay !== undefined && VALID_GAMEPLAYS.has(body.gameplay) ? body.gameplay : existing.gameplay;
      const platforms = body.platforms !== undefined ? normalizePlatforms(body.platforms) : parseJsonSafe(existing.platforms_json, ['tiktok']);
      const conflictNote = body.conflictNote !== undefined ? String(body.conflictNote).trim().slice(0, 180) : existing.conflict_note;
      const ctaEn = body.ctaEn !== undefined ? String(body.ctaEn).trim().slice(0, 120) : existing.cta_en;
      const status = body.status !== undefined && VALID_STATUSES.has(body.status) ? body.status : existing.status;
      const options = body.options !== undefined ? normalizeOptions(body.options, category) : parseJsonSafe(existing.options_json, []);
      const stamp = now();
      await db.prepare(`
        UPDATE psychology_studio_topics
        SET title = ?, hook_en = ?, category = ?, gameplay = ?, platforms_json = ?, conflict_note = ?, options_json = ?, cta_en = ?, status = ?, updated_at = ?
        WHERE id = ? AND owner_id = ?
      `).bind(title, hookEn, category, gameplay, JSON.stringify(platforms), conflictNote, JSON.stringify(options), ctaEn, status, stamp, topicId, ownerId).run();
      const saved = await db.prepare('SELECT * FROM psychology_studio_topics WHERE id = ? AND owner_id = ?').bind(topicId, ownerId).first();
      return json({ ok: true, topic: formatTopicRow(saved) });
    }
  }

  // Create Template
  if (method === 'POST' && sub === '/templates') {
    const body = await readJson(request);
    const name = String(body.name || '').trim().slice(0, 72);
    check(name.length >= 2, '请输入模板名称（至少 2 个字）');
    const description = String(body.description || '').trim().slice(0, 240);
    const layout = VALID_LAYOUTS.has(body.layout) ? body.layout : 'grid_elimination';
    const layoutMeta = STUDIO_LAYOUTS.find((l) => l.id === layout) || STUDIO_LAYOUTS[0];
    const platform = VALID_PLATFORMS.has(body.platform) ? body.platform : layoutMeta.defaultPlatform;
    const ratio = VALID_RATIOS.has(body.ratio) ? body.ratio : layoutMeta.defaultRatio;
    const theme = VALID_THEMES.has(body.theme) ? body.theme : 'warm_linen';
    const config = normalizeTemplateConfig(body.config || {}, layout);
    const id = `tpl-${crypto.randomUUID().slice(0, 12)}`;
    const stamp = now();
    await db.prepare(`
      INSERT INTO psychology_studio_templates
        (id, owner_id, name, description, platform, ratio, layout, theme, config_json, is_builtin, builtin_key, enabled, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', 1, ?, ?, 0)
    `).bind(id, ownerId, name, description, platform, ratio, layout, theme, JSON.stringify(config), stamp, stamp).run();
    const saved = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ?').bind(id, ownerId).first();
    return json({ ok: true, template: formatTemplateRow(saved) }, 201);
  }

  // Duplicate Template
  const dupTplMatch = sub.match(/^\/templates\/([^/]+)\/duplicate$/);
  if (method === 'POST' && dupTplMatch) {
    const srcId = decodeURIComponent(dupTplMatch[1]);
    const existing = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(srcId, ownerId).first();
    check(Boolean(existing), '找不到要复制的模板', 404);
    const id = `tpl-${crypto.randomUUID().slice(0, 12)}`;
    const stamp = now();
    const copyName = `${existing.name}（自定义）`.slice(0, 72);
    await db.prepare(`
      INSERT INTO psychology_studio_templates
        (id, owner_id, name, description, platform, ratio, layout, theme, config_json, is_builtin, builtin_key, enabled, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', 1, ?, ?, 0)
    `).bind(id, ownerId, copyName, existing.description, existing.platform, existing.ratio, existing.layout, existing.theme, existing.config_json, stamp, stamp).run();
    const saved = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ?').bind(id, ownerId).first();
    return json({ ok: true, template: formatTemplateRow(saved) }, 201);
  }

  // Update / Delete Template
  const tplMatch = sub.match(/^\/templates\/([^/]+)$/);
  if (tplMatch) {
    const tplId = decodeURIComponent(tplMatch[1]);
    const existing = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ? AND deleted_at = 0').bind(tplId, ownerId).first();
    check(Boolean(existing), '找不到该模板', 404);

    if (method === 'DELETE') {
      check(!existing.is_builtin, '内置基础模板不可删除，你可以编辑参数或复制一份新模板。', 409);
      await db.prepare('UPDATE psychology_studio_templates SET deleted_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?').bind(now(), now(), tplId, ownerId).run();
      return json({ ok: true, id: tplId });
    }
    if (method === 'PATCH') {
      const body = await readJson(request);
      const name = body.name !== undefined ? String(body.name).trim().slice(0, 72) : existing.name;
      check(name.length >= 2, '模板名称至少 2 个字');
      const description = body.description !== undefined ? String(body.description).trim().slice(0, 240) : existing.description;
      const layout = body.layout !== undefined && VALID_LAYOUTS.has(body.layout) ? body.layout : existing.layout;
      const platform = body.platform !== undefined && VALID_PLATFORMS.has(body.platform) ? body.platform : existing.platform;
      const ratio = body.ratio !== undefined && VALID_RATIOS.has(body.ratio) ? body.ratio : existing.ratio;
      const theme = body.theme !== undefined && VALID_THEMES.has(body.theme) ? body.theme : existing.theme;
      const prevConfig = parseJsonSafe(existing.config_json, {});
      const config = normalizeTemplateConfig(body.config !== undefined ? { ...prevConfig, ...body.config } : prevConfig, layout);
      const enabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled;
      const stamp = now();
      await db.prepare(`
        UPDATE psychology_studio_templates
        SET name = ?, description = ?, platform = ?, ratio = ?, layout = ?, theme = ?, config_json = ?, enabled = ?, updated_at = ?
        WHERE id = ? AND owner_id = ?
      `).bind(name, description, platform, ratio, layout, theme, JSON.stringify(config), enabled, stamp, tplId, ownerId).run();
      const saved = await db.prepare('SELECT * FROM psychology_studio_templates WHERE id = ? AND owner_id = ?').bind(tplId, ownerId).first();
      return json({ ok: true, template: formatTemplateRow(saved) });
    }
  }

  return errorJson('不支持的心理学中心接口请求。', 404);
}
