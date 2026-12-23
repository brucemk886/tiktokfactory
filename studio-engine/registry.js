// The templates the factory offers. A finished template is one import and one entry; everything else is read from its
// template.json. `number` is the number the owner knows the style by. An entry without `sample` is still being made.
import stickmanStory from './templates/stickman_story/template.json' with { type: 'json' };
import stickmanStorySample from './templates/stickman_story/sample.json' with { type: 'json' };
import dollIcons from './templates/doll_icons/template.json' with { type: 'json' };
import dollIconsSample from './templates/doll_icons/sample.json' with { type: 'json' };
import redSilhouette from './templates/red_silhouette/template.json' with { type: 'json' };
import redSilhouetteSample from './templates/red_silhouette/sample.json' with { type: 'json' };
import emotionAtlas from './templates/emotion_atlas/template.json' with { type: 'json' };
import emotionAtlasSample from './templates/emotion_atlas/sample.json' with { type: 'json' };

/** `sample` is shown to the writing model as the example to follow. */
export const STUDIO_TEMPLATES = Object.freeze([
  { ...stickmanStory, number: 1, sample: stickmanStorySample },
  { ...dollIcons, number: 2, sample: dollIconsSample },
  { ...redSilhouette, number: 3, sample: redSilhouetteSample },
  { ...emotionAtlas, number: 4, sample: emotionAtlasSample },
  { id: 'candy-people', number: 5, code: 'S05', name: '糖果色扁平小人' },
  { id: 'dating-you', number: 13, code: 'S13', name: '假如你和 TA 恋爱' },
  { id: 'color-personality', number: 14, code: 'S14', name: '颜色性格测试' },
  { id: 'wireframe-data', number: 18, code: 'S18', name: '线框 + 数据' },
  { id: 'animal-fable', number: 20, code: 'S20', name: '动物寓言' },
]);
