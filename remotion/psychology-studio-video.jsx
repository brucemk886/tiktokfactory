import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { getThemeMeta } from '../scripts/psychology-studio-storyboard.js';

const FONT_FAMILIES = {
  editorial: "'Georgia', 'Times New Roman', serif",
  serif: "'Georgia', 'Cambria', serif",
  bold_sans: "'Segoe UI', 'Arial Black', 'Helvetica Neue', sans-serif",
};

const COUNTDOWN_TYPES = new Set([
  'elim_countdown',
  'versus_countdown',
  'yt_countdown',
  'pick_countdown',
  'score_countdown',
  'tot_countdown',
  'hcut_countdown',
  'vmf_countdown',
  'auc_countdown',
]);

function resolveMediaSrc(src) {
  if (!src) return '';
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return src;
  return staticFile(src);
}

function findBeatAt(beats, timeSec) {
  if (!Array.isArray(beats) || !beats.length) return null;
  for (const beat of beats) {
    if (timeSec >= beat.start && timeSec < beat.end) return beat;
  }
  return beats[beats.length - 1];
}

function ProgressBar({ pct, accent, trackBg }) {
  return (
    <div style={{ width: '100%', height: 10, borderRadius: 999, background: trackBg, overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', background: accent, borderRadius: 999 }} />
    </div>
  );
}

function TopBar({ badgeText, timerText, urgent, accent, textColor, isDark, isHoriz }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: isHoriz ? '10px 22px' : '12px 24px',
          borderRadius: 999,
          background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(36,27,21,0.08)',
          border: `1.5px solid ${accent}`,
          color: accent,
          fontSize: isHoriz ? 22 : 24,
          fontWeight: 800,
          letterSpacing: '0.09em',
          textTransform: 'uppercase',
        }}
      >
        {badgeText}
      </span>
      {timerText ? (
        <span
          style={{
            minWidth: isHoriz ? 68 : 74,
            height: isHoriz ? 68 : 74,
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: urgent ? '#DC2626' : accent,
            color: '#FFFFFF',
            fontSize: isHoriz ? 32 : 36,
            fontWeight: 900,
            boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
          }}
        >
          {timerText}
        </span>
      ) : null}
    </div>
  );
}

// Shared pieces of the vertical short formats (V01, V02).
function ShortHeadline({ text, font, color, timer, accent }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22, minHeight: 150 }}>
      <h1 style={{ flex: 1, margin: 0, fontFamily: font, fontSize: String(text || '').length > 46 ? 54 : 66, lineHeight: 1.12, fontWeight: 900, color, textWrap: 'balance' }}>{text}</h1>
      {timer ? <span style={{ width: 104, height: 104, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: timer <= 2 ? '#DC2626' : accent, color: '#fff', fontSize: 58, fontWeight: 900 }}>{timer}</span> : <span style={{ width: 104, flexShrink: 0 }} />}
    </div>
  );
}

function PhotoCard({ item, scale, radius, border, font, titleSize, subSize, note, noteLabel, noteIn = 1, badge, pop = 1, cut = 0 }) {
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, borderRadius: radius, overflow: 'hidden', border: `4px solid ${cut ? '#DC2626' : border}`, transform: `scale(${pop})` }}>
      <Img src={resolveMediaSrc(item?.imageUrl)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`, filter: cut ? 'grayscale(1) brightness(0.5)' : 'none' }} />
      <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '90px 26px 24px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.9))' }}>
        <div style={{ fontFamily: font, fontSize: titleSize, lineHeight: 1.05, fontWeight: 900, color: '#fff' }}>{item?.label}</div>
        {note ? (
          <div style={{ marginTop: 12, opacity: noteIn, fontSize: 36, lineHeight: 1.25, fontWeight: 700, color: '#fff' }}>
            {noteLabel ? <span style={{ display: 'block', fontSize: 24, letterSpacing: '0.08em', color: '#FCA5A5', marginBottom: 4 }}>{noteLabel}</span> : null}
            {note}
          </div>
        ) : <div style={{ fontSize: subSize, color: 'rgba(255,255,255,0.86)', marginTop: 6 }}>{item?.sub}</div>}
      </div>
      {badge ? <span style={{ position: 'absolute', top: 18, left: 18, padding: '8px 20px', borderRadius: 999, background: '#16A34A', color: '#fff', fontSize: 28, fontWeight: 900 }}>{badge}</span> : null}
      {cut ? <div style={{ position: 'absolute', top: '42%', left: '50%', transform: `translate(-50%, -50%) rotate(-12deg) scale(${cut})`, padding: '12px 34px', borderRadius: 14, border: '7px solid #EF4444', background: 'rgba(185,28,28,0.94)', color: '#fff', fontSize: 72, fontWeight: 900, letterSpacing: '0.08em' }}>GONE</div> : null}
    </div>
  );
}

function LostRow({ cards = [] }) {
  return (
    <div style={{ height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      {cards.map((card, i) => (
        <div key={i} style={{ position: 'relative', width: 84, height: 84, borderRadius: 14, overflow: 'hidden', border: '3px solid #DC2626' }}>
          <Img src={resolveMediaSrc(card.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'grayscale(1) brightness(0.6)' }} />
          <div style={{ position: 'absolute', left: '-10%', top: '47%', width: '120%', height: 6, background: '#DC2626', transform: 'rotate(-45deg)' }} />
        </div>
      ))}
    </div>
  );
}

function ShortCta({ text, accent }) {
  return <div style={{ width: '100%', padding: '22px 26px', borderRadius: 20, background: accent, color: '#111', fontSize: 38, lineHeight: 1.2, fontWeight: 900, textAlign: 'center' }}>{text}</div>;
}

export const PsychologyStudioVideo = ({
  spec = {},
  audioSrc = '',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeSec = frame / fps;
  const isHoriz = width > height;

  const tpl = spec.template || {};
  const cfg = tpl.config || {};
  const theme = getThemeMeta(tpl.theme || 'warm_linen');
  const isDark = tpl.theme === 'dark_gold' || tpl.theme === 'midnight_mood';
  const fontHeading = FONT_FAMILIES[cfg.fontStyle] || FONT_FAMILIES.editorial;
  const fontBody = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  const radius = Number(cfg.cardRadius ?? 18);
  const badgeText = cfg.badgeText || 'PSYCHOLOGY QUIZ';
  const stampText = cfg.stampText || 'CUT';

  const beats = spec.storyboard?.beats || [];
  const beat = findBeatAt(beats, timeSec);
  if (!beat) {
    return <AbsoluteFill style={{ background: theme.bg }} />;
  }

  const localSec = Math.max(0, timeSec - beat.start);
  const localFrame = Math.max(0, Math.round(localSec * fps));
  const progressPct = beat.dur > 0 ? Math.min(100, (localSec / beat.dur) * 100) : 0;
  const isCountdown = COUNTDOWN_TYPES.has(beat.type);
  const remainingInt = isCountdown ? Math.max(1, Math.ceil(beat.end - timeSec)) : 0;

  const enterSpring = spring({ frame: localFrame, fps, config: { damping: 16, stiffness: 150, mass: 0.8 } });
  const stampSpring = spring({ frame: localFrame, fps, config: { damping: 11, stiffness: 220, mass: 0.7 } });
  const kbScale = interpolate(localSec, [0, Math.max(1, beat.dur)], [1.0, 1.055], { extrapolateRight: 'clamp' });
  // TikTok and Shorts cover the top bar, the caption area and the lower right. Keep every word out of them.
  const pad = isHoriz ? 52 : '150px 48px 360px';
  const trackBg = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(36,27,21,0.1)';
  const softCardBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.88)';
  const cardBorder = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(36,27,21,0.12)';

  const renderBody = () => {
    // 1. Generic Hook Overlay
    if (beat.type === 'hook' || beat.type === 'yt_hook' || beat.type === 'rank_hook' || beat.type === 'hcut_hook' || beat.type === 'auc_hook') {
      const subBadge = beat.type === 'rank_hook'
        ? `COUNTDOWN · TOP ${beat.totalRanks || 4}`
        : beat.type === 'auc_hook' && !beat.isAttachment
          ? '$1,000,000 BUDGET · SPEND WISELY'
          : beat.type === 'auc_hook' && beat.isAttachment
            ? 'REAL-LIFE ATTACHMENT TRIGGER'
            : badgeText;
      return (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            padding: isHoriz ? '0 100px' : '0 36px',
            transform: `translateY(${(1 - enterSpring) * 32}px) scale(${0.95 + enterSpring * 0.05})`,
            opacity: enterSpring,
          }}
        >
          <span
            style={{
              padding: '12px 28px',
              borderRadius: 999,
              background: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(36,27,21,0.08)',
              border: `2px solid ${theme.accent}`,
              color: theme.accent,
              fontSize: isHoriz ? 26 : 26,
              fontWeight: 800,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: 34,
            }}
          >
            {subBadge}
          </span>
          <h1
            style={{
              margin: 0,
              fontFamily: fontHeading,
              fontSize: isHoriz ? 86 : 74,
              lineHeight: 1.14,
              fontWeight: 900,
              color: theme.text,
              maxWidth: isHoriz ? 1520 : 960,
            }}
          >
            {beat.topic?.hookEn}
          </h1>
          <div style={{ marginTop: 42, fontSize: isHoriz ? 28 : 30, color: theme.muted, fontWeight: 600 }}>
            Don&apos;t overthink — trust your first instinct ✨
          </div>
        </div>
      );
    }

    // 2. H01 (16:9) & V04 (9:16) Hidden Score Quiz
    if (tpl.layout === 'yt_score_quiz' || tpl.layout === 'vertical_midform_quiz') {
      if (beat.type === 'score_rules' || beat.type === 'vmf_rules') {
        const chips = [
          beat.totalQuestionsLabel || `① ${beat.roundCount || 6} Quick Photo Rounds`,
          '② Hidden 1–3 Points Per Photo',
          '③ Add Points For Your Final Archetype',
        ];
        return (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              textAlign: 'center',
              padding: isHoriz ? '0 90px' : '0 32px',
              opacity: enterSpring,
              transform: `scale(${0.95 + enterSpring * 0.05})`,
            }}
          >
            <span style={{ color: theme.accent, fontSize: 26, fontWeight: 800, letterSpacing: '0.12em', marginBottom: 24 }}>
              RULES TO PLAY · {badgeText}
            </span>
            <h1 style={{ margin: '0 0 42px', fontFamily: fontHeading, fontSize: isHoriz ? 78 : 68, lineHeight: 1.15, color: theme.text }}>
              {beat.topic?.hookEn}
            </h1>
            <div style={{ display: 'flex', flexDirection: isHoriz ? 'row' : 'column', gap: 20, flexWrap: 'wrap', justifyContent: 'center' }}>
              {chips.map((c, idx) => (
                <span
                  key={idx}
                  style={{
                    padding: '18px 30px',
                    borderRadius: 999,
                    background: softCardBg,
                    border: `2px solid ${cardBorder}`,
                    color: theme.text,
                    fontSize: isHoriz ? 26 : 28,
                    fontWeight: 700,
                    boxShadow: '0 10px 26px rgba(0,0,0,0.08)',
                  }}
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        );
      }
      if (beat.type === 'score_result' || beat.type === 'vmf_result') {
        const arch = beat.archetype || {};
        return (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: isHoriz ? 'row' : 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: isHoriz ? 68 : 34,
              maxWidth: isHoriz ? 1560 : '100%',
              margin: '0 auto',
              width: '100%',
              opacity: enterSpring,
              transform: `translateY(${(1 - enterSpring) * 28}px)`,
            }}
          >
            <div
              style={{
                width: isHoriz ? 640 : 760,
                height: isHoriz ? 760 : 820,
                borderRadius: radius + 6,
                overflow: 'hidden',
                border: `4px solid ${theme.accent}`,
                boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
                flexShrink: 0,
              }}
            >
              <Img src={resolveMediaSrc(arch.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 20, textAlign: isHoriz ? 'left' : 'center', alignItems: isHoriz ? 'flex-start' : 'center' }}>
              <span style={{ padding: '12px 26px', borderRadius: 999, background: theme.accent, color: '#fff', fontSize: 26, fontWeight: 900, letterSpacing: '0.08em' }}>
                SCORE {beat.scoreRange || '14 – 18'}
              </span>
              <h2 style={{ margin: 0, fontFamily: fontHeading, fontSize: isHoriz ? 74 : 66, lineHeight: 1.1, color: theme.text }}>
                {arch.label || 'YOUR RESULT'}
              </h2>
              <p style={{ margin: 0, fontSize: isHoriz ? 34 : 34, lineHeight: 1.45, color: theme.muted, maxWidth: 820 }}>
                {arch.reveal || arch.sub}
              </p>
              <div style={{ marginTop: 18, padding: '18px 28px', borderRadius: 18, background: softCardBg, border: `2px solid ${theme.accent}`, fontSize: 26, fontWeight: 700, color: theme.text }}>
                {beat.ctaText}
              </div>
            </div>
          </div>
        );
      }

      const showPts = beat.type === 'score_points' || beat.type === 'vmf_points';
      const photos = beat.photos || [];
      const pts = beat.points || [3, 1, 2];
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: isHoriz ? 26 : 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
            <span style={{ padding: '12px 24px', borderRadius: 999, background: theme.accent, color: '#fff', fontSize: 28, fontWeight: 900 }}>
              Q{String(beat.qNum || 1).padStart(2, '0')}{beat.qTotal ? ` / ${beat.qTotal}` : ''}
            </span>
            <div style={{ flex: 1, fontFamily: fontHeading, fontSize: isHoriz ? 44 : 40, fontWeight: 800, color: theme.text, textAlign: 'center', lineHeight: 1.2 }}>
              {beat.promptText || beat.topic?.hookEn}
            </div>
            <span
              style={{
                width: 78,
                height: 78,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: showPts ? '#16A34A' : remainingInt <= 2 ? '#DC2626' : theme.accent,
                color: '#fff',
                fontSize: 36,
                fontWeight: 900,
              }}
            >
              {showPts ? '✓' : remainingInt}
            </span>
          </div>
          {cfg.showProgressBar !== false ? <ProgressBar pct={showPts ? 100 : progressPct} accent={theme.accent} trackBg={trackBg} /> : null}
          <div
            style={{
              flex: 1,
              display: 'grid',
              gridTemplateColumns: isHoriz ? 'repeat(3, 1fr)' : '1fr',
              gridTemplateRows: isHoriz ? '1fr' : 'repeat(3, 1fr)',
              gap: isHoriz ? 30 : 22,
              minHeight: 0,
            }}
          >
            {photos.slice(0, 3).map((p, idx) => (
              <div
                key={idx}
                style={{
                  position: 'relative',
                  borderRadius: radius,
                  overflow: 'hidden',
                  border: `3px solid ${showPts ? theme.accent : cardBorder}`,
                  boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
                }}
              >
                <Img src={resolveMediaSrc(p.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                {showPts ? (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: isHoriz ? 26 : 18,
                      left: '50%',
                      transform: `translateX(-50%) scale(${stampSpring})`,
                      width: isHoriz ? 104 : 96,
                      height: isHoriz ? 104 : 96,
                      borderRadius: '50%',
                      background: theme.accent,
                      color: '#fff',
                      border: '5px solid #fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 48,
                      fontWeight: 900,
                      boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
                    }}
                  >
                    +{pts[idx]}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', fontSize: 28, fontWeight: 700, color: theme.muted }}>
            {showPts ? 'Add your hidden points — keep your total ready ✨' : 'Pick with your gut before the timer hits zero'}
          </div>
        </div>
      );
    }

    // 3. H02 YouTube Horizontal This or That
    if (tpl.layout === 'yt_this_or_that') {
      const showNote = beat.type === 'tot_reveal' || beat.type === 'tot_cta';
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <TopBar
            badgeText={`${badgeText} · ROUND ${beat.roundNum || 1}`}
            timerText={isCountdown ? String(remainingInt) : '✓'}
            urgent={isCountdown && remainingInt <= 2}
            accent={theme.accent}
            textColor={theme.text}
            isDark={isDark}
            isHoriz={true}
          />
          {cfg.showProgressBar !== false ? <ProgressBar pct={showNote ? 100 : progressPct} accent={theme.accent} trackBg={trackBg} /> : null}
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 36, position: 'relative', minHeight: 0 }}>
            {[beat.left, beat.right].map((item, idx) => (
              <div key={idx} style={{ position: 'relative', borderRadius: radius + 4, overflow: 'hidden', border: `3px solid ${cardBorder}`, boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
                <Img src={resolveMediaSrc(item?.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '56px 32px 28px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.84))' }}>
                  <div style={{ fontFamily: fontHeading, fontSize: 48, fontWeight: 900, color: '#fff' }}>{item?.label}</div>
                  <div style={{ fontSize: 26, color: 'rgba(255,255,255,0.84)', marginTop: 6 }}>{item?.sub}</div>
                </div>
              </div>
            ))}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: `translate(-50%, -50%) scale(${0.92 + Math.sin(localSec * 5) * 0.08})`,
                width: 124,
                height: 124,
                borderRadius: '50%',
                background: theme.accent,
                color: '#fff',
                border: '6px solid #fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 44,
                fontWeight: 900,
                boxShadow: '0 16px 40px rgba(0,0,0,0.35)',
              }}
            >
              {stampText || 'OR'}
            </div>
          </div>
          {showNote ? (
            <div style={{ padding: '22px 32px', borderRadius: 20, background: softCardBg, border: `2px solid ${theme.accent}`, fontSize: 30, fontWeight: 700, color: theme.text, textAlign: 'center' }}>
              {beat.type === 'tot_cta' ? beat.ctaText : (beat.left?.reveal || beat.right?.reveal)}
            </div>
          ) : null}
        </div>
      );
    }

    // 4. H04 YouTube Ranked Magazine Countdown (#04 -> #01)
    if (tpl.layout === 'yt_ranked_reveal') {
      if (beat.type === 'rank_cta') {
        const list = beat.ranked || [];
        return (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 32 }}>
            <h2 style={{ margin: 0, textAlign: 'center', fontFamily: fontHeading, fontSize: 64, color: theme.text }}>{beat.topic?.hookEn}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, list.length)}, 1fr)`, gap: 24 }}>
              {list.slice(0, 4).map((item, idx) => (
                <div key={idx} style={{ borderRadius: radius, overflow: 'hidden', background: softCardBg, border: `2px solid ${idx === 0 ? theme.accent : cardBorder}` }}>
                  <div style={{ height: 340, overflow: 'hidden' }}>
                    <Img src={resolveMediaSrc(item.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ padding: '18px 20px' }}>
                    <span style={{ color: theme.accent, fontWeight: 900, fontSize: 24 }}>#0{idx + 1}</span>
                    <div style={{ fontFamily: fontHeading, fontSize: 30, fontWeight: 800, color: theme.text, marginTop: 4 }}>{item.label}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'center', padding: '20px 30px', borderRadius: 18, background: theme.accent, color: '#fff', fontSize: 30, fontWeight: 800 }}>
              {beat.ctaText}
            </div>
          </div>
        );
      }
      const item = beat.item || {};
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 28 }}>
          <TopBar badgeText={`${badgeText} · #0${beat.rankNum} OF ${beat.totalRanks}`} timerText={`#0${beat.rankNum}`} urgent={beat.isTopOne} accent={theme.accent} textColor={theme.text} isDark={isDark} isHoriz={true} />
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '0.95fr 1.15fr', gap: 48, alignItems: 'center', opacity: enterSpring, transform: `translateY(${(1 - enterSpring) * 28}px)` }}>
            <div style={{ height: 740, borderRadius: radius + 6, overflow: 'hidden', border: `4px solid ${beat.isTopOne ? theme.accent : cardBorder}`, boxShadow: '0 24px 60px rgba(0,0,0,0.3)' }}>
              <Img src={resolveMediaSrc(item.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <span style={{ fontSize: 92, fontWeight: 900, color: theme.accent, lineHeight: 0.9, fontFamily: fontHeading }}>
                #0{beat.rankNum}
              </span>
              <h2 style={{ margin: 0, fontFamily: fontHeading, fontSize: 68, lineHeight: 1.1, color: theme.text }}>
                {item.label}
              </h2>
              <div style={{ fontSize: 30, fontWeight: 700, color: theme.accent }}>{item.sub}</div>
              <p style={{ margin: 0, fontSize: 38, lineHeight: 1.48, color: theme.text, opacity: 0.92 }}>
                {item.reveal}
              </p>
            </div>
          </div>
        </div>
      );
    }

    // 5. H05 YouTube Horizontal DeepPersonaAI Card Cut (Website-Interactive)
    if (tpl.layout === 'yt_card_cut') {
      const cards = beat.cards || [];
      const cutSet = new Set(beat.cutIndices || []);
      const winSet = new Set(beat.winnerIndices || []);
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <TopBar
            badgeText={badgeText}
            timerText={isCountdown ? String(remainingInt) : ''}
            urgent={isCountdown && remainingInt <= 2}
            accent={theme.accent}
            textColor={theme.text}
            isDark={isDark}
            isHoriz={true}
          />
          <h2 style={{ margin: 0, textAlign: 'center', fontFamily: fontHeading, fontSize: 50, color: theme.text }}>{beat.topic?.hookEn}</h2>
          {cfg.showProgressBar !== false ? <ProgressBar pct={isCountdown ? progressPct : 100} accent={theme.accent} trackBg={trackBg} /> : null}
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${cards.length || 5}, 1fr)`, gap: 20, minHeight: 0 }}>
            {cards.map((c, idx) => {
              const isCut = cutSet.has(idx);
              const isWin = winSet.has(idx);
              return (
                <div
                  key={idx}
                  style={{
                    position: 'relative',
                    borderRadius: radius,
                    overflow: 'hidden',
                    border: `4px solid ${isWin ? theme.accent : isCut ? '#DC2626' : cardBorder}`,
                    opacity: isCut ? 0.36 : 1,
                    filter: isCut ? 'grayscale(0.85)' : 'none',
                    transform: isWin ? 'scale(1.03)' : 'scale(1)',
                  }}
                >
                  <Img src={resolveMediaSrc(c.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                  <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '44px 16px 20px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.88))' }}>
                    <div style={{ fontFamily: fontHeading, fontSize: 30, fontWeight: 900, color: '#fff', lineHeight: 1.15 }}>{c.label}</div>
                    <div style={{ fontSize: 19, color: 'rgba(255,255,255,0.82)', marginTop: 4 }}>{c.sub}</div>
                  </div>
                  {isCut ? (
                    <div
                      style={{
                        position: 'absolute',
                        top: '44%',
                        left: '50%',
                        transform: `translate(-50%, -50%) rotate(-13deg) scale(${stampSpring})`,
                        padding: '10px 26px',
                        borderRadius: 12,
                        border: '5px solid #EF4444',
                        background: 'rgba(185,28,28,0.9)',
                        color: '#fff',
                        fontSize: 40,
                        fontWeight: 900,
                        letterSpacing: '0.12em',
                      }}
                    >
                      {stampText}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {beat.type === 'hcut_final' ? (
            <div style={{ padding: '20px 30px', borderRadius: 18, background: theme.accent, color: isDark ? '#111' : '#fff', fontSize: 30, fontWeight: 900, textAlign: 'center' }}>
              {beat.ctaText}
            </div>
          ) : null}
        </div>
      );
    }

    // 6. H03 YouTube 4~6 Card Warm Linen Quiz
    if (tpl.layout === 'yt_linen_quiz') {
      const opts = beat.options || [];
      const focus = beat.type === 'yt_reveal' ? beat.focusIndex : -1;
      const cols = opts.length >= 5 ? 3 : 2;
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <TopBar badgeText={badgeText} timerText={isCountdown ? String(remainingInt) : ''} urgent={isCountdown && remainingInt <= 2} accent={theme.accent} textColor={theme.text} isDark={isDark} isHoriz={true} />
          <h2 style={{ margin: 0, textAlign: 'center', fontFamily: fontHeading, fontSize: 48, color: theme.text }}>{beat.topic?.hookEn}</h2>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 22, minHeight: 0 }}>
            {opts.map((c, idx) => {
              const dimmed = focus >= 0 && focus !== idx;
              const active = focus === idx;
              return (
                <div
                  key={idx}
                  style={{
                    position: 'relative',
                    borderRadius: radius,
                    overflow: 'hidden',
                    border: `4px solid ${active ? theme.accent : cardBorder}`,
                    opacity: dimmed ? 0.35 : 1,
                    transform: active ? 'scale(1.03)' : 'scale(1)',
                  }}
                >
                  <Img src={resolveMediaSrc(c.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                  <span style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', padding: '10px 24px', borderRadius: 999, background: theme.accent, color: '#fff', fontSize: 24, fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {c.label}
                  </span>
                </div>
              );
            })}
          </div>
          {focus >= 0 && opts[focus] ? (
            <div style={{ padding: '20px 30px', borderRadius: 18, background: softCardBg, border: `2px solid ${theme.accent}`, fontSize: 28, fontWeight: 700, color: theme.text, textAlign: 'center' }}>
              <b style={{ color: theme.accent }}>{opts[focus].label}:</b> {opts[focus].reveal}
            </div>
          ) : beat.type === 'yt_cta' ? (
            <div style={{ padding: '20px 30px', borderRadius: 18, background: theme.accent, color: '#fff', fontSize: 28, fontWeight: 800, textAlign: 'center' }}>
              {beat.ctaText}
            </div>
          ) : null}
        </div>
      );
    }

    // 7. V02 Vertical Versus Duel
    if (tpl.layout === 'versus_duel') {
      const pair = beat.pair || [];
      const revealed = beat.type !== 'versus_countdown';
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22, minHeight: 0 }}>
          <ShortHeadline text={beat.topic?.hookEn} font={fontHeading} color={theme.text} timer={isCountdown ? remainingInt : 0} accent={theme.accent} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 20, position: 'relative', minHeight: 0 }}>
            {pair.map((item, idx) => (
              <PhotoCard key={idx} item={item} scale={kbScale} radius={radius + 6} border={cardBorder} font={fontHeading} titleSize={66} subSize={34}
                note={revealed ? (beat.lossLines ? beat.lossLines[idx] : item?.reveal) : ''} noteLabel={beat.lossLines ? 'IF YOU LOSE IT' : ''} noteIn={enterSpring} />
            ))}
            <div style={{ position: 'absolute', left: '88%', top: '50%', transform: `translate(-50%, -50%) scale(${0.94 + Math.sin(localSec * 6) * 0.07})`, width: 118, height: 118, borderRadius: '50%', background: '#fff', color: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 46, fontWeight: 900, boxShadow: '0 10px 34px rgba(0,0,0,0.45)' }}>OR</div>
          </div>
          <div style={{ height: 138, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {beat.type === 'versus_cta' ? <ShortCta text={beat.ctaText} accent={theme.accent} /> : null}
          </div>
        </div>
      );
    }

    // 8. V03 Vertical Pick-Card Subconscious Reveal
    if (tpl.layout === 'pick_card_reveal') {
      const opts = beat.options || [];
      const focus = beat.type === 'pick_spotlight' ? beat.focusIndex : -1;
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <TopBar badgeText={badgeText} timerText={isCountdown ? String(remainingInt) : ''} urgent={isCountdown && remainingInt <= 2} accent={theme.accent} textColor={theme.text} isDark={isDark} isHoriz={false} />
          <h2 style={{ margin: 0, textAlign: 'center', fontFamily: fontHeading, fontSize: 48, lineHeight: 1.15, color: theme.text }}>{beat.topic?.hookEn}</h2>
          {cfg.showProgressBar !== false ? <ProgressBar pct={isCountdown ? progressPct : 100} accent={theme.accent} trackBg={trackBg} /> : null}
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 22, minHeight: 0 }}>
            {opts.slice(0, 4).map((c, idx) => {
              const active = focus === idx;
              const dimmed = focus >= 0 && focus !== idx;
              return (
                <div
                  key={idx}
                  style={{
                    position: 'relative',
                    borderRadius: radius,
                    overflow: 'hidden',
                    border: `4px solid ${active ? theme.accent : cardBorder}`,
                    opacity: dimmed ? 0.34 : 1,
                    transform: active ? 'scale(1.03)' : 'scale(1)',
                  }}
                >
                  <Img src={resolveMediaSrc(c.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                  <span style={{ position: 'absolute', top: 18, left: 18, padding: '8px 18px', borderRadius: 999, background: theme.accent, color: '#fff', fontSize: 28, fontWeight: 900 }}>
                    0{idx + 1}
                  </span>
                  <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '40px 20px 20px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.85))' }}>
                    <div style={{ fontFamily: fontHeading, fontSize: 34, fontWeight: 900, color: '#fff' }}>{c.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {focus >= 0 && opts[focus] ? (
            <div style={{ padding: '24px 28px', borderRadius: 20, background: softCardBg, border: `2.5px solid ${theme.accent}`, fontSize: 30, lineHeight: 1.4, fontWeight: 700, color: theme.text, textAlign: 'center' }}>
              <b style={{ color: theme.accent }}>#0{focus + 1} {opts[focus].label}:</b> {opts[focus].reveal}
            </div>
          ) : beat.type === 'pick_cta' ? (
            <div style={{ padding: '24px 28px', borderRadius: 20, background: theme.accent, color: '#fff', fontSize: 30, fontWeight: 900, textAlign: 'center' }}>
              {beat.ctaText}
            </div>
          ) : null}
        </div>
      );
    }

    // 9. V05 Vertical DeepPersonaAI $1,000,000 Budget Auction / Attachment Trigger Card
    if (tpl.layout === 'budget_auction_card') {
      const items = beat.items || [];
      const pickedSet = new Set(beat.pickedIndices || []);
      const lockedSet = new Set(beat.lockedIndices || []);
      const isAttach = Boolean(beat.isAttachment);
      const budgetRem = Number(beat.budgetRemaining ?? 1000000);
      const budgetTotal = Number(beat.budgetTotal ?? 1000000);
      const budgetPct = Math.max(0, Math.min(100, (budgetRem / Math.max(1, budgetTotal)) * 100));
      const focusCard = Number.isInteger(beat.focusIndex) ? items[beat.focusIndex] : null;

      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <TopBar badgeText={badgeText} timerText={isCountdown ? String(remainingInt) : ''} urgent={isCountdown && remainingInt <= 2} accent={theme.accent} textColor={theme.text} isDark={isDark} isHoriz={false} />
          <h2 style={{ margin: 0, textAlign: 'center', fontFamily: fontHeading, fontSize: 48, lineHeight: 1.15, color: theme.text }}>{beat.topic?.hookEn}</h2>

          {/* DeepPersonaAI Signature Remaining Budget / Trigger Meter */}
          <div style={{ padding: '20px 26px', borderRadius: 20, background: softCardBg, border: `2px solid ${theme.accent}`, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: '0.1em', color: theme.muted }}>
                {isAttach ? 'EMOTIONAL DEFENSE METER' : 'REMAINING BUDGET'}
              </span>
              <span style={{ fontSize: 40, fontWeight: 900, color: theme.accent, fontFamily: fontHeading }}>
                {isAttach ? `${pickedSet.size} / 2 SELECTED` : `$${budgetRem.toLocaleString('en-US')}`}
              </span>
            </div>
            <ProgressBar pct={isAttach ? Math.max(20, pickedSet.size * 50) : budgetPct} accent={theme.accent} trackBg={trackBg} />
          </div>

          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 20, minHeight: 0 }}>
            {items.slice(0, 4).map((c, idx) => {
              const isPicked = pickedSet.has(idx);
              const isLocked = lockedSet.has(idx);
              return (
                <div
                  key={idx}
                  style={{
                    position: 'relative',
                    borderRadius: radius,
                    overflow: 'hidden',
                    border: `4px solid ${isPicked ? '#22C55E' : isLocked ? '#64748B' : cardBorder}`,
                    opacity: isLocked ? 0.34 : 1,
                    filter: isLocked ? 'grayscale(0.9)' : 'none',
                    transform: isPicked ? `scale(${1 + stampSpring * 0.03})` : 'scale(1)',
                  }}
                >
                  <Img src={resolveMediaSrc(c.imageUrl)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${kbScale})` }} />
                  <span style={{ position: 'absolute', top: 16, right: 16, padding: '8px 18px', borderRadius: 999, background: isPicked ? '#16A34A' : theme.accent, color: isDark && !isPicked ? '#111' : '#fff', fontSize: 24, fontWeight: 900 }}>
                    {isPicked ? '✓ CLAIMED' : isLocked ? 'LOCKED' : c.priceLabel}
                  </span>
                  <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '44px 20px 20px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.88))' }}>
                    <div style={{ fontFamily: fontHeading, fontSize: 34, fontWeight: 900, color: '#fff', lineHeight: 1.12 }}>{c.label}</div>
                    <div style={{ fontSize: 22, color: 'rgba(255,255,255,0.84)', marginTop: 4 }}>{c.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {beat.type === 'auc_cta' ? (
            <div style={{ padding: '24px 28px', borderRadius: 20, background: theme.accent, color: isDark ? '#111' : '#fff', fontSize: 30, fontWeight: 900, textAlign: 'center' }}>
              {beat.ctaText}
            </div>
          ) : focusCard ? (
            <div style={{ padding: '22px 26px', borderRadius: 20, background: softCardBg, border: `2px solid ${theme.accent}`, fontSize: 28, lineHeight: 1.38, fontWeight: 700, color: theme.text, textAlign: 'center' }}>
              <b style={{ color: theme.accent }}>{focusCard.label}:</b> {focusCard.reveal}
            </div>
          ) : null}
        </div>
      );
    }

    // 10. V01 Card Cut: one card goes each round until a single one is left.
    const gone = new Set(beat.cutIndices || []);
    if (beat.type === 'elim_final') {
      const kept = beat.survivor || {};
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22, minHeight: 0 }}>
          <ShortHeadline text="Only one left." font={fontHeading} color={theme.text} accent={theme.accent} />
          <PhotoCard item={kept} scale={kbScale} radius={radius + 6} border={theme.accent} font={fontHeading} titleSize={84} subSize={38} note={kept.reveal} noteIn={enterSpring} pop={0.95 + enterSpring * 0.05} />
          <LostRow cards={beat.lost} />
          <ShortCta text={beat.ctaText} accent={theme.accent} />
        </div>
      );
    }
    // In the last round the two remaining cards take over the screen.
    const shown = (beat.cards || []).map((card, idx) => ({ card, idx })).filter(({ idx }) => !beat.duel || !gone.has(idx) || idx === beat.cutIndex);
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 22, minHeight: 0 }}>
        <ShortHeadline text={beat.duel ? 'Last two. One goes.' : beat.topic?.hookEn} font={fontHeading} color={theme.text} timer={isCountdown ? remainingInt : 0} accent={theme.accent} />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: beat.duel ? '1fr' : '1fr 1fr', gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20, minHeight: 0 }}>
          {shown.map(({ card, idx }) => {
            const isCutNow = beat.cutIndex === idx && beat.type === 'elim_cut';
            // The slot stays as a hole, so the loss remains visible.
            if (gone.has(idx) && !isCutNow) {
              return <div key={idx} style={{ borderRadius: radius, border: `4px dashed ${cardBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.muted, fontSize: 40, fontWeight: 900, letterSpacing: '0.12em' }}>GONE</div>;
            }
            const isNew = beat.newIndex === idx;
            return (
              <PhotoCard key={idx} item={card} scale={kbScale} radius={radius} border={isNew ? '#22C55E' : cardBorder} font={fontHeading} titleSize={beat.duel ? 72 : 48} subSize={beat.duel ? 36 : 28}
                badge={isNew ? 'NEW' : ''} pop={isNew ? 0.86 + enterSpring * 0.14 : 1} cut={isCutNow ? stampSpring : 0} />
            );
          })}
        </div>
        <LostRow cards={beat.lost} />
        <div style={{ minHeight: 96, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: beat.costLine ? 44 : 36, lineHeight: 1.2, fontWeight: 800, color: beat.costLine ? theme.text : theme.muted, opacity: beat.costLine ? enterSpring : 1 }}>
          {beat.costLine || `${beat.left} left. Pick what goes.`}
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 20% 15%, ${theme.bgAlt}, ${theme.bg})`,
        fontFamily: fontBody,
        padding: pad,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {audioSrc ? <Audio src={staticFile(audioSrc)} /> : null}
      {renderBody()}
    </AbsoluteFill>
  );
};
