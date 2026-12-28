// The styles for films whose pictures are drawn anew for every text. One account keeps one style for good: the same
// characters, colours, captions and way of telling. What is drawn differs in every film; the style never does.
//
// `form`, `fit` and `description` are shown to the owner, with the sample in public/studio-styles/<id>.mp4 and .webp. `telling` tells the writer how a text is reworked for this style.
// `voice` is used until the owner chooses another one. `ready` opens a style for orders: its drawing program must exist
// in this folder and the owner must have approved a sample. The first style is the one that is suggested.
export const STUDIO_STYLES = Object.freeze([
  {
    id: 'chubby-crew', code: 'F01', name: '彩色胖小人', form: '夸张比喻', fit: '适合清单、性格类', ratios: ['9:16'], voice: 'am_puck', ready: true,
    description: '一群颜色鲜艳的胖小人，把每句话演成一个夸张、好笑的比喻。节奏快，适合清单和性格类文案。',
    telling: 'Punchy and playful. Every sentence should be easy to turn into one exaggerated, funny visual metaphor. Prefer concrete verbs and things over abstract words.',
  },
  {
    id: 'duo-drama', code: 'F02', name: '双人剧情', form: '两个固定角色演小故事', fit: '适合恋爱、人际关系类', ratios: ['9:16'], voice: 'af_heart', ready: true,
    description: '固定的两个角色，把文案演成一个有起因、冲突和结尾的小故事。适合恋爱和人际关系类文案。',
    telling: 'Tell it as one small story about the same two people, with a beginning, a conflict and a turn. A narrator speaks in the third person; what the source explains must happen between the two of them.',
  },
  {
    id: 'sketch-notes', code: 'F03', name: '图解手绘', form: '边讲边画', fit: '适合知识、原理类', ratios: ['9:16'], voice: 'bm_george', ready: true,
    description: '像老师在纸上边讲边画：箭头、简图和关键词一笔一笔出现。适合知识和原理类文案。',
    telling: 'Explain it like a clear teacher who draws while talking: one idea at a time, cause before effect, each sentence something that a simple diagram, arrow or comparison can show.',
  },
]);
