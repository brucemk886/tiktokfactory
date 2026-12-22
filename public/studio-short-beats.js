// Timelines for the two vertical TikTok/Shorts formats: V01 card cut and V02 duel.
// One source for the browser preview (classic script), the Worker and the Remotion render, so all three always match.
// No blank title card: the cards and the question are on screen from the first frame.
(() => {
  // What a viewer gives up with each card. A topic's own `cutCost` always wins.
  const CUT_COSTS = {
    loyalty: 'Now every late reply makes you wonder.',
    chemistry: 'Good on paper. Nothing when they walk in.',
    peace: 'You never know which mood is coming home.',
    freedom: 'You have to explain every night out.',
    effort: 'You plan every date. Every single one.',
    humor: 'Nobody gets your jokes at 2AM.',
    'financial freedom': 'You check your balance before every yes.',
    'unbreakable health': 'You have it all, and no energy to use it.',
    'one loyal partner': 'Good news, and nobody to call first.',
    'zero 2am anxiety': '3AM. Same thought. Again.',
    'time freedom': 'Someone else owns your Tuesdays.',
    'healthy family': 'You dread every late-night phone call.',
    'status & money': 'Nobody remembers your title.',
    'family nights': 'One empty chair at every dinner.',
    'one true love': 'Nobody knows the real you.',
    'inner peace': 'You replay every regret.',
  };
  const costOf = (card) => String(card?.cutCost || '').trim() || CUT_COSTS[String(card?.label || '').trim().toLowerCase()] || '';
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const seconds = (value, fallback) => Number(value) > 0 ? Number(value) : fallback;

  // Cuts one card per round until a single card is left. Four cards on the board, extras enter as challengers.
  function cutBeats({ topic, cards, config = {}, ctaText }) {
    const deck = cards.slice(0, 6);
    const board = deck.slice(0, 4);
    const queue = deck.slice(4);
    const gone = new Set();
    const lost = [];
    const beats = [];
    const countdown = seconds(config.countdownSec, 3.5);
    const totalCuts = deck.length - 1;
    const base = () => ({ topic, cards: [...board], cutIndices: [...gone], lost: [...lost], left: deck.length - lost.length });
    let newIndex = -1;
    for (let round = 1; round <= totalCuts; round += 1) {
      const live = board.map((_, i) => i).filter(i => !gone.has(i));
      const duel = live.length === 2 && !queue.length;
      beats.push({
        ...base(), key: `elim-choose-${round}`, type: 'elim_countdown', round, totalCuts, duel, newIndex, opening: round === 1,
        label: round === 1 ? '开场即选 · 四卡同屏' : duel ? '终局二选一' : `第 ${round} 轮倒计时`,
        summary: live.map(i => board[i].label).join(' · '),
        dur: round === 1 ? clamp(countdown, 2.6, 4) : duel ? 2.6 : clamp(countdown * 0.55, 1.6, 2.4),
      });
      // Never cut the card that just arrived; viewers need a moment to want it.
      const target = live.find(i => i !== newIndex) ?? live[0];
      gone.add(target);
      lost.push(board[target]);
      const cost = costOf(board[target]);
      beats.push({
        ...base(), key: `elim-cut-${round}`, type: 'elim_cut', round, totalCuts, duel, newIndex: -1, cutIndex: target, costLine: cost,
        label: `第 ${round} 刀 · ${board[target].label}`,
        summary: cost || `GONE → ${board[target].label}`,
        dur: cost ? 1.9 : 1.3,
      });
      newIndex = -1;
      if (queue.length) {
        board[target] = queue.shift();
        gone.delete(target);
        newIndex = target;
      }
    }
    const keptIndex = board.findIndex((_, i) => !gone.has(i));
    beats.push({
      ...base(), key: 'elim-final', type: 'elim_final', newIndex: -1, winnerIndices: [keptIndex], survivor: board[keptIndex], ctaText,
      label: '只剩一张 · 解读与引导', summary: ctaText, dur: Math.max(3.4, seconds(config.ctaSec, 3)),
    });
    return beats;
  }

  function duelBeats({ topic, cards, config = {}, ctaText }) {
    const [a, b] = cards;
    const shared = { topic, pair: [a, b], options: [a, b] };
    const lossLines = [a, b].map(costOf);
    const showLoss = lossLines.every(Boolean);
    const twist = a.twist || b.twist || '';
    return [
      { ...shared, key: 'vs-choose', type: 'versus_countdown', opening: true, label: '开场即选 · 上下对决', summary: `${a.label} VS ${b.label}`, dur: clamp(seconds(config.countdownSec, 3.5), 3, 5) },
      { ...shared, key: 'vs-twist', type: 'versus_reveal', lossLines: showLoss ? lossLines : null, twist, label: '亮出失去的代价',
        summary: showLoss ? lossLines.join(' / ') : (twist || a.reveal || b.reveal), dur: clamp(seconds(config.revealSec, 3.6), 3.2, 5) },
      { ...shared, key: 'vs-cta', type: 'versus_cta', lossLines: showLoss ? lossLines : null, twist, ctaText, label: '站队与引导', summary: ctaText, dur: Math.max(2.8, seconds(config.ctaSec, 2.8)) },
    ];
  }

  globalThis.StudioShortBeats = Object.freeze({ cutBeats, duelBeats, costOf });
})();
