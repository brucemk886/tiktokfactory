import { errorJson, json, now, readJson } from './http.js';
import { kvGet, kvSet } from './kv.js';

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
  { id: 'score_quiz', label: 'YT 3图积分连测', minOptions: 3, hint: 'YouTube 8分钟百万爆款：每题3张无字竖图 + 翻1/2/3分 + 末尾总分揭晓' },
  { id: 'this_or_that', label: '横版审美二选一', minOptions: 2, hint: 'YouTube This or That：左右双图轻松连刷，0算分最解压' },
  { id: 'scene_quiz', label: '横版多图直觉解读', minOptions: 4, hint: 'YouTube 16:9 同屏 4–6 格氛围卡 + 逐项心理揭晓' },
  { id: 'elimination', label: '竖版四宫格淘汰', minOptions: 4, hint: 'TikTok 9:16：每轮砍掉一项，制造损失厌恶与评论站队' },
  { id: 'versus', label: '竖版上下极限二选一', minOptions: 2, hint: 'TikTok / Shorts 9:16：两个极端诱惑对撞，短平快强争议' },
  { id: 'pick_one', label: '竖版四图潜意识', minOptions: 4, hint: 'TikTok / Shorts 9:16：3秒直觉选图 + 快节奏逐张放大揭晓' },
]);

export const STUDIO_PLATFORMS = Object.freeze([
  { id: 'youtube_long', label: 'YouTube 16:9' },
  { id: 'tiktok', label: 'TikTok 9:16' },
  { id: 'youtube_shorts', label: 'YT Shorts' },
]);

export const STUDIO_LAYOUTS = Object.freeze([
  { id: 'yt_score_quiz', label: 'H01 · YT 3图隐藏积分连测', defaultRatio: '16:9', defaultPlatform: 'youtube_long', minOptions: 3, summary: '对标 50万–110万播真爆款：3张无字竖图 + 倒计时 + 翻1/2/3分 + 末尾总分结果页 + 6图封面预览' },
  { id: 'yt_this_or_that', label: 'H02 · YT 横版 This or That', defaultRatio: '16:9', defaultPlatform: 'youtube_long', minOptions: 2, summary: '对标 Aarisu shi 18万播新爆款：左右超大高清双图 + 居中 OR 徽章 + 0算分轻松连刷' },
  { id: 'yt_linen_quiz', label: 'H03 · YT 4~6格多图直觉解读', defaultRatio: '16:9', defaultPlatform: 'youtube_long', minOptions: 4, summary: '16:9 暖纸/黑金同屏展示 4~6 张带复古标签卡片 + 聚光灯逐项心理揭晓' },
  { id: 'grid_elimination', label: 'V01 · 竖版四宫格连续淘汰', defaultRatio: '9:16', defaultPlatform: 'tiktok', minOptions: 4, summary: '2×2 满屏氛围卡片 + 3秒倒计时 + 红色 CUT 敲章淘汰 + 新卡入场' },
  { id: 'versus_duel', label: 'V02 · 竖版上下极限二选一', defaultRatio: '9:16', defaultPlatform: 'tiktok', minOptions: 2, summary: '上下双图满屏对撞 + 居中脉冲 VS 徽章 + 扎心反转代价揭晓' },
  { id: 'pick_card_reveal', label: 'V03 · 竖版四图第一眼潜意识', defaultRatio: '9:16', defaultPlatform: 'tiktok', minOptions: 4, summary: '01–04 编号四图速选 + 倒计时 + 逐张放大毒舌/扎心解读（强拉重播）' },
]);

export const STUDIO_THEMES = Object.freeze([
  { id: 'warm_linen', label: '暖纸杂志风', bg: '#F4EDE2', accent: '#B4532A', text: '#241B15' },
  { id: 'dark_gold', label: '黑金悬疑风', bg: '#111216', accent: '#E5B454', text: '#F8F5EE' },
  { id: 'cream_editorial', label: '奶油朱砂风', bg: '#FBF7F0', accent: '#C62828', text: '#1C1917' },
  { id: 'midnight_mood', label: '深夜情绪风', bg: '#0E1525', accent: '#7DD3FC', text: '#F1F5F9' },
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
  {
    builtinKey: 'h01-yt-score-quiz',
    name: 'H01 · YT 3图隐藏积分连测（16:9 横版）',
    description: '对标 Inside the mirror / Quizetta / Aarisu shi 50万–110万播主力模板：规则开场 → 3 张无字竖图 + 倒计时 → 底部弹出 1/2/3 分数牌 → 末尾总分区间结果页（支持一键切看 6 图高点击封面）。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_score_quiz',
    theme: 'warm_linen',
    config: {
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
    description: '对标 Aarisu shi 18万播新晋解压模板：左右两张超大高清美学图 + 居中 OR 徽章 + 倒计时连刷，不用算分、零门槛高完播、最快批产。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_this_or_that',
    theme: 'cream_editorial',
    config: {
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
    description: '16:9 暖亚麻同屏展示 4~6 张带复古胶囊标签的氛围卡片 + 倒计时选择 + 聚光灯逐项心理点评，适合单题深讲与多题合集。',
    platform: 'youtube_long',
    ratio: '16:9',
    layout: 'yt_linen_quiz',
    theme: 'warm_linen',
    config: {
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
    builtinKey: 'v01-grid-elimination',
    name: 'V01 · 竖版四宫格连续淘汰（TikTok 9:16）',
    description: '2×2 氛围写真卡片 + 3 秒倒计时 + 红色 CUT 敲章淘汰 + 新卡进场，专拉 TikTok / Shorts 完播与评论站队，后续无缝承接网站挂锚点。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'grid_elimination',
    theme: 'dark_gold',
    config: {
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
    description: '上下双图满屏对撞 + 居中脉冲 VS 徽章 + 3 秒倒计时 + 扎心反转字幕，15 秒强冲突高评论争议。',
    platform: 'tiktok',
    ratio: '9:16',
    layout: 'versus_duel',
    theme: 'midnight_mood',
    config: {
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
    description: '01–04 编号四图凭直觉秒选 + 3 秒心跳倒计时 + 逐张放大扎心解读（强迫观众暂停/重播找自己那条，拉爆完播率）。',
    platform: 'youtube_shorts',
    ratio: '9:16',
    layout: 'pick_card_reveal',
    theme: 'cream_editorial',
    config: {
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

export const DEFAULT_TOPICS = Object.freeze([
  ...YT_VIRAL_TOPICS,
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
  const layoutMeta = STUDIO_LAYOUTS.find((l) => l.id === layout) || STUDIO_LAYOUTS[0];
  const clampNum = (v, min, max, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
  };
  const isYt = ['yt_score_quiz', 'yt_this_or_that', 'yt_linen_quiz'].includes(layoutMeta.id);
  const defaultBadge = layoutMeta.id === 'yt_this_or_that' ? 'THIS OR THAT' : isYt ? 'PERSONALITY QUIZ' : 'ONE HAS TO GO';
  const defaultStamp = layoutMeta.id === 'versus_duel' ? 'VS' : layoutMeta.id === 'yt_this_or_that' ? 'OR' : layoutMeta.id === 'yt_score_quiz' ? 'POINTS' : 'CUT';
  return {
    badgeText: String(raw?.badgeText || defaultBadge).trim().slice(0, 40),
    hookSec: clampNum(raw?.hookSec, 1.0, 6.0, 2.2),
    countdownSec: clampNum(raw?.countdownSec, 1.5, 10.0, isYt ? 5.5 : 3.5),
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
  const seedKeyV2 = `psychology-studio-seeded:v2:${ownerId}`;
  const seededV2 = await kvGet(db, seedKeyV2, null);
  if (seededV2?.done) return;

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

  // Sync the 3 horizontal (H01–H03) + 3 vertical (V01–V03) built-in templates cleanly while preserving custom templates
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

  // Seed topics for fresh accounts, or append the 5 newly verified YouTube viral topics on v1 -> v2 upgrade
  const topicsToInsert = existingTopicTitles.size === 0
    ? DEFAULT_TOPICS
    : YT_VIRAL_TOPICS.filter((t) => !existingTopicTitles.has(t.title));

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
  await kvSet(db, seedKeyV2, { done: true, seededAt: stamp });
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

  // Bootstrap: seed defaults once, return full studio catalog + user records
  if (method === 'GET' && (sub === '/' || sub === '/bootstrap')) {
    await ensureStudioSeeded(db, ownerId);
    const [topics, templates] = await Promise.all([listTopics(db, ownerId), listTemplates(db, ownerId)]);
    return json({
      topics,
      templates,
      categories: STUDIO_CATEGORIES,
      gameplays: STUDIO_GAMEPLAYS,
      platforms: STUDIO_PLATFORMS,
      layouts: STUDIO_LAYOUTS,
      themes: STUDIO_THEMES,
      cardLibrary: STUDIO_CARD_LIBRARY,
      aiConfigured: Boolean(String(env.KIE_API_KEY || '').trim()),
    });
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
