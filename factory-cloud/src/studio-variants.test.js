import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_LAYOUTS, buildStudioStoryboard } from '../../scripts/psychology-studio-storyboard.js';
import { isCompatible, planVariant, rewriteVariants } from './studio-variants.js';

const options = Array.from({ length: 10 }, (_, id) => ({
  label: 'Choice ' + id, sub: 'Scene ' + id, imageUrl: 'https://assets.example.com/' + id,
}));
const topic = { title: '测试', hookEn: 'How would you spend a free day?', platforms: ['tiktok'], options };
const template = { layout: 'grid_elimination', enabled: true, ratio: '9:16' };
const base = { topic, template, goal: 'growth', platform: 'tiktok' };

test('compatibility uses active layouts and real card counts, not source channel hints', () => {
  assert.equal(isCompatible(topic, template, 'youtube_shorts'), true);
  assert.equal(isCompatible(topic, template, 'youtube_long'), false);
  assert.equal(isCompatible(topic, template, 'unknown'), false);
  assert.equal(isCompatible(topic, { ...template, enabled: false }, 'tiktok'), false);
  assert.equal(isCompatible(topic, { ...template, layout: 'unknown' }, 'tiktok'), false);
  assert.equal(isCompatible({ options: options.slice(0, 3) }, template, 'tiktok'), false);
  assert.throws(() => planVariant({ ...base, platform: 'youtube_long' }), { statusCode: 400 });
});

test('plans distinguish platform, version and look while maintaining the topic and card identities', () => {
  const original = structuredClone(base);
  const first = planVariant(base);
  const next = planVariant({ ...base, version: 2, angle: '价值选择', style: 'cinematic' });
  const short = planVariant({ ...base, platform: 'youtube_shorts' });
  assert.notEqual(first.hookEn, short.hookEn);
  assert.notEqual(first.caption, short.caption);
  assert.notEqual(first.options[0].imagePrompt, short.options[0].imagePrompt);
  assert.equal(next.angle, '价值选择');
  assert.match(next.options[0].imagePrompt, /Cinematic/);
  assert.match(next.options[0].imagePrompt, /Choice 1/);
  assert.equal(next.options[0].imageUrl, options[1].imageUrl);
  assert.equal(next.options.length, 5);
  assert.notEqual(next.hookEn, first.hookEn);
  const reroll = planVariant({ ...base, version: 2 });
  assert.equal(reroll.options[0].label, first.options[1].label);
  assert.notEqual(reroll.options[0].imagePrompt, first.options[1].imagePrompt);
  assert.deepEqual(base, original);
});

test('every layout renders real cards only at its minimum and maximum, with accurate rounds', () => {
  for (const layout of STUDIO_LAYOUTS) {
    for (const count of [layout.minOptions, 10]) {
      const input = {
        topic: { ...topic, options: options.slice(0, count) },
        template: { layout: layout.id, ratio: layout.defaultRatio, enabled: true },
        platform: layout.defaultPlatform, goal: layout.defaultMonetizationGoal,
      };
      const variant = planVariant(input);
      const spec = buildStudioStoryboard(
        { ...input.template, config: { ctaOverride: variant.ctaEn } }, [{ ...input.topic, ...variant }],
        { variant: true, monetizationGoal: input.goal, roundsOverride: variant.rounds });
      assert.ok(spec.totalSec > 0, layout.id);
      assert.equal(spec.ctaText, variant.ctaEn);
      assert.doesNotMatch(JSON.stringify(spec), /Option \d|undefined/);
      const score = spec.beats.filter(b => b.type === 'score_countdown' || b.type === 'vmf_countdown');
      if (score.length) {
        assert.equal(score.length, variant.rounds);
        assert.equal(new Set(score.flatMap(b => b.photos.map(p => p.label))).size, variant.options.length);
      }
      if (layout.id === 'yt_score_quiz') assert.equal(spec.beats[0].totalQuestionsLabel, score.length + ' Quick Photo Questions');
      if (layout.id === 'vertical_midform_quiz') assert.ok(spec.totalSec >= 61);
      if (layout.id === 'yt_card_cut') {
        const last = spec.beats.at(-1);
        assert.equal(last.cutIndices.length + last.winnerIndices.length, last.cards.length);
        assert.equal(last.cards.length, Math.min(count, 5));
      }
      if (layout.id === 'yt_this_or_that') {
        assert.equal(spec.beats.filter(b => b.type === 'tot_countdown').length, Math.ceil(count / 2));
      }
    }
  }
});

test('no links in draft captions, no description-link promise in vertical challenges', () => {
  const site = 'https://deeppersonaai.com/quiz/love-elimination';
  const short = planVariant({ ...base, platform: 'youtube_shorts', goal: 'site_traffic', site });
  assert.doesNotMatch(short.caption, /https:|description/i);
  const long = planVariant({ ...base, platform: 'youtube_long', goal: 'site_traffic', site,
    template: { layout: 'yt_card_cut', ratio: '16:9', enabled: true } });
  assert.match(long.ctaEn, /description/);
  assert.doesNotMatch(long.caption, /https:/);
});

test('one AI request, order-safe rewrite, no media URLs sent or accepted', async () => {
  const versions = [planVariant(base), planVariant({ ...base, platform: 'youtube_shorts' })];
  let calls = 0;
  const result = await rewriteVariants({
    KIE_API_KEY: 'test-only', fetch: async (url, request) => {
      calls++;
      assert.equal(new URL(url).hostname, 'api.kie.ai');
      assert.doesNotMatch(request.body, /assets\.example/);
      const variants = JSON.parse(JSON.parse(request.body).messages[1].content).reverse().map(v => ({
        id: v.id, hookEn: 'What if ' + v.id + '?', caption: 'Your choice', ctaEn: 'Override',
        options: v.options.reverse().map(c => ({
          id: c.id, imagePrompt: 'Art direction ' + c.id, imageUrl: 'https://example.net',
          reveal: 'How would you feel?', twist: 'What if it were tomorrow?', label: 'Overwrite',
        })),
      }));
      return Response.json({ choices: [{ message: { content: JSON.stringify({ variants }) } }] });
    },
  }, versions);
  assert.equal(calls, 1);
  assert.equal(result[0].hookEn, 'What if 0?');
  assert.ok(result[0].caption.endsWith(versions[0].ctaEn));
  assert.equal(result[1].options[0].imagePrompt, 'Art direction 0');
  assert.equal(result[1].options[0].label, options[0].label);
  assert.equal(result[0].options[0].imageUrl, options[0].imageUrl);
});

test('incomplete output and timeouts do not trigger retries', async () => {
  let calls = 0;
  const payload = [planVariant(base)];
  await assert.rejects(rewriteVariants({}, payload), { statusCode: 503 });
  for (const error of [false, true]) {
    await assert.rejects(rewriteVariants({ KIE_API_KEY: 'test-only', fetch: async () => {
      calls++;
      if (error) throw new Error('temporary');
      return Response.json({ choices: [{ message: { content: '{"variants":[]}' } }] });
    } }, payload), { statusCode: 502 });
  }
  assert.equal(calls, 2);
});
