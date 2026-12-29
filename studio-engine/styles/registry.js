// The styles for films whose pictures are drawn anew for every text. One account keeps one style for good: the same
// characters, colours, captions and way of telling. What is drawn differs in every film; the style never does.
//
// `form`, `fit` and `description` are shown to the owner, with the sample in public/studio-styles/<id>.mp4 and .webp. `telling` tells the writer how a text is reworked for this style.
// `voice` is used until the owner chooses another one. `ready` opens a style for orders: its drawing program must exist
// in this folder and the owner must have approved a sample. The first style is the one that is suggested. Styles of one `family` stand
// together on the page; each is still a style of its own, with its own record of used pictures. Keep them next to each other here.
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
  {
    id: 'stick-stage', code: 'F04', family: '火柴人', name: '黑底火柴人', form: '灯光舞台上的白色火柴人', fit: '适合情绪、关系、故事类', ratios: ['9:16'], voice: 'am_liam', ready: true,
    description: '黑暗舞台上的白色火柴人，暖色灯光，地上有倒影，每句话换一个小场景。适合情绪、关系和故事类文案。',
    telling: 'Tell it in short scenes from real life that two people could act out on a stage without words: what somebody does, how the other one reacts, how it turns. Prefer visible actions over explanations.',
  },
  {
    id: 'stick-dolls', code: 'F05', family: '火柴人', name: '黑底小人偶', form: '发光的彩色小人偶和大字', fit: '适合观点、对比类', ratios: ['9:16'], voice: 'bf_emma', ready: false,
    description: '黑底上发光的彩色小人偶和图标，上方是大字。一句话一个画面，一眼看懂。适合观点和对比类文案。',
    telling: 'Short, strong statements. Each sentence makes one point that fits a single simple image: more against less, one against many, full against empty. Contrast before and after, them and you.',
  },
  {
    id: 'stick-wine', code: 'F06', family: '火柴人', name: '酒红小人', form: '酒红底白色图标小人', fit: '适合清单、类型、数据类', ratios: ['9:16'], voice: 'bm_lewis', ready: false,
    description: '酒红底色上的白色图标小人，像会动的说明图：编号、刻度、天平和清单。适合类型、清单和数据类文案。',
    telling: 'Structured like a chart that comes to life: numbered types, levels, comparisons and quantities. Name the item first, then say in one sentence what it looks like in a person.',
  },
]);
