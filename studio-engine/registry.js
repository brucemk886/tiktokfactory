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
import datingYou from './templates/dating_you/template.json' with { type: 'json' };
import datingYouSample from './templates/dating_you/sample.json' with { type: 'json' };
import colorPersonality from './templates/color_personality/template.json' with { type: 'json' };
import colorPersonalitySample from './templates/color_personality/sample.json' with { type: 'json' };
import wireframeData from './templates/wireframe_data/template.json' with { type: 'json' };
import wireframeDataSample from './templates/wireframe_data/sample.json' with { type: 'json' };

/** `sample` is shown to the writing model as the example to follow. */
export const STUDIO_TEMPLATES = Object.freeze([
  { ...stickmanStory, number: 1, sample: stickmanStorySample },
  { ...dollIcons, number: 2, sample: dollIconsSample },
  { ...redSilhouette, number: 3, sample: redSilhouetteSample },
  { ...emotionAtlas, number: 4, sample: emotionAtlasSample },
  { id: 'candy-people', number: 5, code: 'S05', name: '糖果色扁平小人' },
  { ...datingYou, number: 13, sample: datingYouSample },
  { ...colorPersonality, number: 14, sample: colorPersonalitySample },
  { ...wireframeData, number: 18, sample: wireframeDataSample },
]);
