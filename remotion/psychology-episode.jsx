import React from 'react';
import { AbsoluteFill, Audio, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

const src = (value) => (!value || /^https?:|^data:/.test(value) ? value : staticFile(value));
const INK = '#1F1A17', PAPER = '#F5EFE6', ACCENT = '#B4532A', MUTED = '#75695F';
const SERIF = "'Georgia', 'Times New Roman', serif", SANS = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

function Photo({ card, active, dim, scale, label = true }) {
  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0, borderRadius: 24, overflow: 'hidden', opacity: dim ? 0.32 : 1, boxShadow: active ? `0 0 0 8px ${ACCENT}` : 'none' }}>
      <Img src={src(card.imageUrl)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` }} />
      {label ? <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '90px 30px 28px', background: 'linear-gradient(180deg,transparent,rgba(0,0,0,.82))', color: '#fff', fontFamily: SERIF, fontWeight: 700, fontSize: 50, lineHeight: 1.1 }}>{card.label}</div> : null}
    </div>
  );
}

// Narration as captions, a few words at a time, spread evenly over the spoken part of the beat.
function Captions({ text, progress, size = 44, align = 'center' }) {
  const words = String(text || '').split(/\s+/);
  const chunks = [];
  for (const word of words) {
    const last = chunks[chunks.length - 1];
    if (last && (last + ' ' + word).length <= 74 && !/[.?!]$/.test(last)) chunks[chunks.length - 1] = last + ' ' + word;
    else chunks.push(word);
  }
  const at = progress * words.length;
  let count = 0;
  const current = chunks.find((chunk) => { count += chunk.split(' ').length; return at < count; }) || chunks[chunks.length - 1];
  return <div style={{ minHeight: size * 2.6, display: 'flex', alignItems: 'center', justifyContent: align === 'left' ? 'flex-start' : 'center', textAlign: align, fontFamily: SANS, fontWeight: 600, fontSize: size, lineHeight: 1.28, color: INK, textWrap: 'balance' }}>{current}</div>;
}

export const PsychologyEpisode = ({ spec = {}, audioSrc = '' }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const beats = spec.storyboard?.beats || [];
  const beat = beats.find((b) => t >= b.start && t < b.end) || beats[beats.length - 1];
  if (!beat) return <AbsoluteFill style={{ background: PAPER }} />;
  const local = t - beat.start;
  const enter = spring({ frame: Math.round(local * fps), fps, config: { damping: 18, stiffness: 130 } });
  const line = (spec.storyboard.voice || []).find((v) => v.start >= beat.start - 0.01 && v.start < beat.end);
  const spoken = line ? Math.max(0, Math.min(0.999, (t - line.start) / line.dur)) : 0;
  const say = line ? spec.lines?.[line.id] : '';
  const drift = interpolate(local, [0, Math.max(4, beat.dur)], [1.02, 1.09]);
  const cards = beat.cards || [];

  let body;
  if (beat.type === 'ep_open' || beat.type === 'ep_ending') {
    body = (
      <>
        <div style={{ display: 'flex', gap: 20, height: 640 }}>
          {cards.map((card, i) => <Photo key={i} card={card} scale={drift} label={beat.type === 'ep_open' && cards.length <= 4} />)}
        </div>
        <h1 style={{ margin: '44px 0 6px', textAlign: 'center', fontFamily: SERIF, fontSize: 82, lineHeight: 1.08, color: INK, textWrap: 'balance', transform: `translateY(${(1 - enter) * 24}px)`, opacity: enter }}>{beat.line}</h1>
        <Captions text={say} progress={spoken} />
      </>
    );
  } else if (beat.type === 'ep_cta') {
    body = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <h1 style={{ margin: 0, maxWidth: 1400, textAlign: 'center', fontFamily: SERIF, fontSize: 96, lineHeight: 1.08, color: INK, textWrap: 'balance' }}>{beat.line}</h1>
        <div style={{ marginTop: 30, fontFamily: SANS, fontSize: 40, fontWeight: 700, color: ACCENT }}>Link in the description</div>
        <Captions text={say} progress={spoken} />
      </div>
    );
  } else {
    const reading = beat.type === 'ep_card';
    const focus = reading ? cards[beat.focus] : null;
    const left = Math.max(1, Math.ceil(beat.end - t));
    body = (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 34, minHeight: 120 }}>
          <div style={{ fontFamily: SANS, fontSize: 30, fontWeight: 700, color: ACCENT, whiteSpace: 'nowrap' }}>{beat.round} of {beat.total}</div>
          <h2 style={{ flex: 1, margin: 0, fontFamily: SERIF, fontSize: 60, lineHeight: 1.1, color: INK, textWrap: 'balance' }}>{beat.prompt}</h2>
          <div style={{ width: 104, height: 104, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SANS, fontSize: 54, fontWeight: 800, color: '#fff', background: ACCENT, opacity: beat.countdown ? 1 : 0 }}>{left}</div>
        </div>
        {reading ? (
          <div style={{ flex: 1, display: 'flex', gap: 60, marginTop: 34, minHeight: 0 }}>
            <div style={{ width: 760, display: 'flex' }}><Photo card={focus} scale={drift} label={false} /></div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', opacity: enter }}>
              <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 84, lineHeight: 1.05, color: INK }}>{focus.label}</div>
              <div style={{ marginTop: 26 }}><Captions text={say} progress={spoken} size={46} align="left" /></div>
              <div style={{ display: 'flex', gap: 14, marginTop: 30, height: 130 }}>
                {cards.map((card, i) => <div key={i} style={{ width: 130, display: 'flex' }}><Photo card={card} active={i === beat.focus} dim={i !== beat.focus} scale={1} label={false} /></div>)}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div style={{ flex: 1, display: 'flex', gap: 24, marginTop: 34, minHeight: 0 }}>
              {cards.map((card, i) => <Photo key={i} card={card} scale={drift} />)}
            </div>
            {beat.countdown
              ? <div style={{ height: 114, display: 'flex', alignItems: 'center' }}><div style={{ width: '100%', height: 14, borderRadius: 7, background: 'rgba(31,26,23,.12)' }}><div style={{ width: `${100 - Math.min(100, (local / beat.dur) * 100)}%`, height: '100%', borderRadius: 7, background: ACCENT }} /></div></div>
              : <Captions text={say} progress={spoken} />}
          </>
        )}
      </>
    );
  }
  return (
    <AbsoluteFill style={{ background: PAPER, padding: '56px 80px 40px', display: 'flex', flexDirection: 'column', color: MUTED }}>
      {audioSrc ? <Audio src={staticFile(audioSrc)} /> : null}
      {body}
    </AbsoluteFill>
  );
};
